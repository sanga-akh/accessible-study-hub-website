/* The live class on a course page.
 *
 * A class is a state on the course's own record in the app's database, so the
 * website asks the same document the app writes. Nothing here is a second copy
 * of the class: if the app says a class is running, this page shows the button,
 * and when the teacher ends it the button goes away on the next visit.
 *
 * It is quiet by design. A visitor who is not signed in, a course with no class,
 * a member who is not enrolled, a member the teacher removed, and a failed read
 * all end the same way: nothing is added to the page and nothing is said. The
 * page a person came for is never disturbed by this.
 */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, collection, query, where, getDocs
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

var SECTION_ID = 'live-class-now';

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}

/* The site swaps every [data-hi] element's text when the language changes, so
 * both languages are carried on the element and one is shown now. */
function say(element, english, hindiText) {
  element.setAttribute('data-en', english);
  element.setAttribute('data-hi', hindiText);
  element.textContent = hindi() ? hindiText : english;
}

function courseSlugs() {
  var raw = (document.body && document.body.getAttribute('data-course')) || '';
  return raw.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
}

function removeSection() {
  var existing = document.getElementById(SECTION_ID);
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
}

function teacherName(email) {
  var address = (email || '').trim();
  if (!address) return '';
  var at = address.indexOf('@');
  return at > 0 ? address.slice(0, at) : address;
}

async function enrolled(db, uid, slug) {
  var found = false;
  try {
    var snapshot = await getDocs(query(collection(db, 'enrollments'), where('uid', '==', uid)));
    snapshot.forEach(function (item) {
      var data = item.data() || {};
      var course = String(data.course || data.courseSlug || data.slug || '').toLowerCase();
      if (course === slug.toLowerCase()) found = true;
    });
  } catch (error) {
    // A read that fails is not a reason to let somebody into a paid class.
    return false;
  }
  return found;
}

function render(live, url, slug) {
  removeSection();
  var host = document.querySelector('.syllabus') || document.querySelector('main .wrap');
  if (!host) return;

  var section = document.createElement('section');
  section.id = SECTION_ID;
  section.className = 'live-class';
  section.setAttribute('aria-labelledby', 'live-class-heading');

  var heading = document.createElement('h2');
  heading.id = 'live-class-heading';
  say(heading, 'Live now', 'अभी लाइव');
  section.appendChild(heading);

  if (live.liveTitle) {
    var title = document.createElement('p');
    title.className = 'live-class-title';
    // The teacher wrote this, so it goes in as text and never as markup.
    title.textContent = String(live.liveTitle);
    section.appendChild(title);
  }

  var teacher = teacherName(live.liveStartedByEmail);
  if (teacher) {
    var by = document.createElement('p');
    say(by, 'Teacher: ' + teacher, 'शिक्षक: ' + teacher);
    section.appendChild(by);
  }

  if (live.liveAudience !== 'all') {
    var forWhom = document.createElement('p');
    say(forWhom, 'This class is for the students of this course.', 'यह क्लास इस कोर्स के विद्यार्थियों के लिए है।');
    section.appendChild(forWhom);
  }

  var actions = document.createElement('p');
  var link = document.createElement('a');
  link.className = 'button';
  link.href = url;
  say(link, 'Join live class', 'लाइव क्लास से जुड़ें');
  actions.appendChild(link);
  section.appendChild(actions);

  var buy = host.querySelector('.course-buy');
  if (buy) host.insertBefore(section, buy);
  else host.insertBefore(section, host.firstChild);
}

async function look(app) {
  var slugs = courseSlugs();
  if (slugs.length === 0) return;

  var auth = getAuth(app);
  var user = auth.currentUser;
  if (!user) return;
  var db = getFirestore(app);

  for (var i = 0; i < slugs.length; i++) {
    var slug = slugs[i];
    var live;
    try {
      var snapshot = await getDoc(doc(db, 'course_overrides', slug));
      live = snapshot.exists() ? snapshot.data() : null;
    } catch (error) {
      return;
    }
    if (!live || live.liveActive !== true) continue;
    var url = String(live.liveUrl || '').trim();
    if (!url) continue;

    var removed = Array.isArray(live.liveRemoved) ? live.liveRemoved : [];
    if (removed.indexOf(user.uid) !== -1) continue;

    if (live.liveAudience !== 'all') {
      var allowed = await enrolled(db, user.uid, slug);
      if (!allowed) continue;
    }
    applyLive(live, url, slug);
    return;
  }
  applyLive(null, '', '');
}

/* What is on the page now. A poll that finds the same class does nothing at all:
   no section is rebuilt, nothing moves under a reader's cursor, and nothing is
   said. Only a real change touches the page, and only then does the live region
   speak, once. The first answer is not a change: someone who opens the page in
   the middle of a class sees the section without being told it just started. */
var shown = { known: false, key: '' };

/* READ, NOT WATCHED. The start and end announcements have been reasoned through
   and read line by line, but nobody has watched one happen: that needs a live
   class on a course record, which only the app or the admin console writes, and
   no test class was written just to see it. The first real class is the first
   real test. If you are here because an announcement did not arrive, check that
   the answer really changed, that the page was visible, and that the live
   region was in the document before you look for a bug in the comparison. */
function applyLive(live, url, slug) {
  var key = live ? (slug + '|' + url + '|' + String(live.liveTitle || '')) : '';
  if (shown.known && key === shown.key) { return; }
  var first = !shown.known;
  var wasLive = shown.key !== '';
  shown.known = true;
  shown.key = key;
  if (live) {
    render(live, url, slug);
    if (!first && !wasLive) {
      announce('The live class has started.', 'लाइव क्लास शुरू हो गई है।');
    }
    return;
  }
  removeSection();
  if (!first && wasLive) {
    announce('The live class has ended.', 'लाइव क्लास ख़त्म हो गई है।');
  }
}

/* A change is spoken once, through one live region of our own. The section
   itself is not a live region: rebuilding it would make a screen reader read
   the whole panel again every time the class state changed. */
var ANNOUNCER_ID = 'live-class-announcer';

function announce(english, hindiText) {
  var region = document.getElementById(ANNOUNCER_ID);
  if (!region) {
    region = document.createElement('p');
    region.id = ANNOUNCER_ID;
    region.className = 'visually-hidden';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  say(region, english, hindiText);
}

/* A member may open the page before the class starts, so the page checks again
 * while it is open. The check stops while the page is hidden, so a phone in a
 * pocket costs nothing, and it runs once as soon as the page is shown again.
 * Nothing is announced: the section simply appears when a class is running. */
var RECHECK_MS = 60000;
var recheck = null;

function startRecheck(app) {
  if (recheck) { return; }
  recheck = window.setInterval(function () {
    if (document.hidden) { return; }
    look(app);
  }, RECHECK_MS);
}

function stopRecheck() {
  if (recheck) { window.clearInterval(recheck); recheck = null; }
}

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
onAuthStateChanged(getAuth(app), function () { look(app); startRecheck(app); });

document.addEventListener('visibilitychange', function () {
  if (document.hidden) { stopRecheck(); }
  else { look(app); startRecheck(app); }
});
