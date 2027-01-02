/* The three dashboards. Loaded as a module on dashboard-instructor.html,
   dashboard-student.html and dashboard-personal.html only.

   What the security rules allow is narrower than what the document first
   described, and this file is written to the live rules, not to the document:
   an instructor may read the courses collection and may read an enrolment only
   for a course in his own staff document. There is no read of users/{uid} for
   an instructor, no submissions and no registrations, so the learner's name
   comes from the enrolment, then from profiles/{uid}.displayName, then from the
   local part of the email. Nothing here queries without its course. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where, updateDoc, setDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var auth = getAuth(app);
var db = getFirestore(app);

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}
function say(english, hindiText) {
  return hindi() ? hindiText : english;
}
function byId(id) { return document.getElementById(id); }
function show(element) { if (element) { element.hidden = false; } }
function hide(element) { if (element) { element.hidden = true; } }
function text(node, value) { if (node) { node.textContent = value; } }

var statusLine = byId('dash-status');

/* Whether this account is an admin, by the one document the rules read for the
   word: admins/{uid}. The owner appoints the admin once, in the app, and the
   dashboard reads the same document. */
var isAdmin = false;

function readAdminFlag(uid) {
  return getDoc(doc(db, 'admins', uid)).then(function (snapshot) {
    return snapshot.exists();
  }).catch(function () { return false; });
}
function announce(message) { text(statusLine, message); }

function make(tag, className, content) {
  var node = document.createElement(tag);
  if (className) { node.className = className; }
  if (content !== undefined && content !== null) { node.textContent = content; }
  return node;
}

function formatDate(value) {
  if (!value) { return ''; }
  var date = value && value.toDate ? value.toDate() : new Date(value);
  if (isNaN(date.getTime())) { return ''; }
  return date.toLocaleDateString(hindi() ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatRupees(amount) {
  if (amount === null || amount === undefined || amount === '') { return ''; }
  return say('Rs ' + Number(amount).toLocaleString('en-IN'), 'रु ' + Number(amount).toLocaleString('en-IN'));
}

var gates = {
  signedOut: byId('dash-signed-out'),
  wrongDoor: byId('dash-wrong-door'),
  pending: byId('dash-pending'),
  noCourses: byId('dash-no-courses'),
  content: byId('dash-content')
};

function closeAllGates() {
  Object.keys(gates).forEach(function (key) { hide(gates[key]); });
}

var heading = document.querySelector('[data-dashboard]');
var pageKind = heading ? heading.getAttribute('data-dashboard') : '';

/* The page names and the type rule live in site-auth.js, which every page
   loads, so the menu link and this door can never drift apart. If that file
   somehow did not run, the personal dashboard is the safe page: it carries the
   wrong-door sentence for everyone else. */
function dashboardFor(type) {
  var shared = window.ASH && window.ASH.dashboardFor;
  return shared ? shared(type) : 'dashboard-personal.html';
}

function dashboardName(type) {
  if (type === 'instructor') { return say('instructor dashboard', 'प्रशिक्षक डैशबोर्ड'); }
  if (type === 'student') { return say('student dashboard', 'विद्यार्थी डैशबोर्ड'); }
  return say('personal dashboard', 'व्यक्तिगत डैशबोर्ड');
}

function thisDashboardName() {
  if (pageKind === 'instructor') { return say('instructor dashboard', 'प्रशिक्षक डैशबोर्ड'); }
  if (pageKind === 'student') { return say('student dashboard', 'विद्यार्थी डैशबोर्ड'); }
  return say('personal dashboard', 'व्यक्तिगत डैशबोर्ड');
}

/* The wrong door: said plainly, with the right page linked, and no data from
   this page's collections is ever fetched first. */
function showWrongDoor(type) {
  closeAllGates();
  var sentence = say(
    'This is the ' + thisDashboardName() + '. Your dashboard is the ' + dashboardName(type) + '.',
    'यह ' + thisDashboardName() + ' है। आपका डैशबोर्ड ' + dashboardName(type) + ' है।');
  text(byId('dash-wrong-door-text'), sentence);
  var link = byId('dash-wrong-door-link');
  if (link) { link.setAttribute('href', dashboardFor(type)); }
  show(gates.wrongDoor);
  if (heading) { heading.focus(); }
  announce(sentence);
}

function readAccount(uid) {
  return getDoc(doc(db, 'users', uid)).then(function (snapshot) {
    return snapshot.exists() ? (snapshot.data() || {}) : {};
  });
}

function readStaff(uid) {
  return getDoc(doc(db, 'staff', uid)).then(function (snapshot) {
    return snapshot.exists() ? (snapshot.data() || {}) : null;
  }).catch(function (error) {
    /* A pending instructor may not read a staff document that does not exist
       yet; that is not an error worth showing, it is the no-courses state. */
    if (error && error.code === 'permission-denied') { return null; }
    throw error;
  });
}

onAuthStateChanged(auth, function (user) {
  if (!user) {
    closeAllGates();
    show(gates.signedOut);
    announce(say('You are signed out.', 'आप साइन आउट हैं।'));
    return;
  }
  announce(say('Loading the dashboard.', 'डैशबोर्ड तैयार हो रहा है।'));
  Promise.all([readAccount(user.uid), readStaff(user.uid), readAdminFlag(user.uid)]).then(function (results) {
    var account = results[0] || {};
    var staff = results[1];
    isAdmin = results[2] === true;
    var shared = window.ASH && window.ASH.resolveAccountType;
    var type = shared ? shared(account, staff) : (account.accountType || 'personal');
    var expected = (type === 'instructor') ? 'instructor' : ((type === 'student' || type === 'volunteer_scribe') ? 'student' : 'personal');
    if (pageKind !== expected) { showWrongDoor(type); return; }
    if (pageKind === 'instructor') { showInstructor(user, account, staff); return; }
    showMember(user, account);
  }).catch(function (error) {
    announce(say('The dashboard could not be loaded. Please reload the page.',
                 'डैशबोर्ड खुल नहीं सका। पेज फिर से खोलिए।'));
    if (window.console && console.warn) { console.warn('dashboard load failed', error && error.code ? error.code : error); }
  });
});

/* ---------------------------------------------------------------- instructor */

var instructorCourses = [];
var instructorEnrolments = [];
var courseTitlesBySlug = {};

function showInstructor(user, account, staff) {
  closeAllGates();
  /* Only an active account may use the dashboard. Anything else - pending,
     rejected, or a value this page has never heard of - keeps it shut, so an
     account can never fall through to the dashboard by being set to a state
     the page does not know. Each state says its own sentence. */
  var status = account.accountStatus || 'active';
  if (status !== 'active') {
    show(gates.pending);
    var gateTitle = byId('dash-pending-title');
    var gateText = gateTitle && gateTitle.nextElementSibling ? gateTitle.nextElementSibling : null;
    if (status === 'rejected') {
      var reason = account.approvalReason || '';
      if (gateTitle) {
        gateTitle.textContent = say('Your instructor account was not approved', 'आपका प्रशिक्षक खाता मंज़ूर नहीं हुआ');
        gateTitle.setAttribute('data-hi', 'आपका प्रशिक्षक खाता मंज़ूर नहीं हुआ');
      }
      if (gateText) {
        gateText.textContent = reason
          ? say('Reason given: ' + reason, 'कारण बताया गया: ' + reason)
          : say('Write to accessiblestudyhub@gmail.com if you think this is wrong.',
                'अगर आपको लगता है कि यह ग़लत है, तो accessiblestudyhub@gmail.com पर लिखिए।');
      }
      announce(say('Your instructor account was not approved.', 'आपका प्रशिक्षक खाता मंज़ूर नहीं हुआ।'));
    } else {
      announce(say('Your instructor account is waiting for approval.', 'आपका प्रशिक्षक खाता मंज़ूरी का इंतज़ार कर रहा है।'));
    }
    if (heading) { heading.focus(); }
    return;
  }
  /* An approved instructor sees every course on the site, so the assigned
     list is a hint about who teaches what, not the list they may open. */
  var assigned = staff && staff.courses ? staff.courses : [];
  show(gates.content);
  show(byId('requests-panel'));
  show(byId('enrolments-panel'));
  loadCourses(user, assigned).then(function () {
    var slugs = instructorCourses.map(function (course) { return course.slug; });
    return loadEnrolments(user, slugs.length ? slugs : assigned);
  }).then(function () {
    return loadRequests(user);
    announce(say('Dashboard loaded.', 'डैशबोर्ड खुल गया।'));
  }).catch(function (error) {
    announce(say('The courses could not be loaded. Please reload the page.',
                 'कोर्स खुल नहीं सके। पेज फिर से खोलिए।'));
    if (window.console && console.warn) { console.warn('courses failed', error && error.code ? error.code : error); }
  });
}

function loadCourses(user, assigned) {
  return getDocs(collection(db, 'courses')).then(function (snapshot) {
    var rows = [];
    snapshot.forEach(function (item) {
      rows.push(Object.assign({ slug: item.id }, item.data() || {}));
    });
    rows.sort(function (a, b) { return String(a.title || a.slug).localeCompare(String(b.title || b.slug)); });
    instructorCourses = rows;
    renderCourses();
    fillCourseChooser();
  });
}

function renderCourses() {
  var body = byId('courses-body');
  if (!body) { return; }
  body.innerHTML = '';
  var listed = 0;
  instructorCourses.forEach(function (course) {
    if (course.listed !== false) { listed += 1; }
    var row = document.createElement('tr');
    var title = make('th', null, course.title || course.slug);
    title.setAttribute('scope', 'row');
    row.appendChild(title);
    row.appendChild(make('td', null, course.group || ''));
    row.appendChild(make('td', null, course.level || ''));
    row.appendChild(make('td', null, formatRupees(course.livePrice)));
    row.appendChild(make('td', null, formatRupees(course.recordedPrice)));
    row.appendChild(make('td', null, course.listed === false
      ? say('Not listed', 'सूची में नहीं') : say('Listed', 'सूची में')));
    var actions = make('td');
    /* The visible label is one short word so the actions column stays narrow on
       a phone. The accessible name still says which course, and it begins with
       the visible word, so saying "click Edit" still finds the button. */
    var actionName = course.title || course.slug;
    var edit = make('button', 'button', say('Edit', 'बदलिए'));
    edit.setAttribute('aria-label', say('Edit ' + actionName, 'बदलिए ' + actionName));
    edit.type = 'button';
    edit.addEventListener('click', function () { openEdit(course); });
    var del = make('button', 'button button-danger', say('Delete', 'हटाइए'));
    del.setAttribute('aria-label', say('Delete ' + actionName, 'हटाइए ' + actionName));
    del.type = 'button';
    del.addEventListener('click', function () { openDelete(course); });
    actions.appendChild(edit);
    actions.appendChild(document.createTextNode(' '));
    actions.appendChild(del);
    row.appendChild(actions);
    body.appendChild(row);
    courseTitlesBySlug[course.slug] = course.title || course.slug;
  });
  var total = instructorCourses.length;
  text(byId('courses-summary'), say(
    total + (total === 1 ? ' course. ' : ' courses. ') + listed + ' listed, ' + (total - listed) + ' not listed.',
    total + ' कोर्स। ' + listed + ' सूची में, ' + (total - listed) + ' सूची में नहीं।'));
}

function fillCourseChooser() {
  var select = byId('enrol-course');
  if (!select) { return; }
  var current = select.value;
  while (select.options.length > 1) { select.remove(1); }
  instructorCourses.forEach(function (course) {
    var option = document.createElement('option');
    option.value = course.slug;
    option.textContent = course.title || course.slug;
    select.appendChild(option);
  });
  select.value = current && instructorCourses.some(function (c) { return c.slug === current; }) ? current : '';
}

function loadEnrolments(user, slugs) {
  return Promise.all(slugs.map(function (slug) {
    return getDocs(query(collection(db, 'enrollments'), where('course', '==', slug)))
      .then(function (snapshot) {
        var rows = [];
        snapshot.forEach(function (item) { rows.push(Object.assign({ id: item.id }, item.data())); });
        return rows;
      });
  })).then(function (groups) {
    var rows = [];
    groups.forEach(function (group) { rows = rows.concat(group); });
    instructorEnrolments = rows;
    return addDisplayNames(rows);
  }).then(function () {
    renderEnrolments();
  });
}

/* profiles/{uid}.displayName is readable by any signed-in account. Most
   learners have none, so the fall back is the email's local part, which is
   recognisable to the person reading the table. */
function addDisplayNames(rows) {
  var wanted = {};
  rows.forEach(function (row) { if (!row.name && row.uid) { wanted[row.uid] = true; } });
  var uids = Object.keys(wanted);
  return Promise.all(uids.map(function (uid) {
    return getDoc(doc(db, 'profiles', uid)).then(function (snapshot) {
      if (!snapshot.exists()) { return null; }
      var data = snapshot.data() || {};
      return data.displayName || null;
    }).catch(function () { return null; });
  })).then(function (names) {
    var byUid = {};
    uids.forEach(function (uid, index) { byUid[uid] = names[index]; });
    rows.forEach(function (row) {
      if (!row.name && row.uid && byUid[row.uid]) { row.name = byUid[row.uid]; }
      if (!row.name && row.email) { row.name = String(row.email).split('@')[0]; }
    });
  });
}

function renderEnrolments() {
  var body = byId('enrolments-body');
  if (!body) { return; }
  var chosen = byId('enrol-course') ? byId('enrol-course').value : '';
  var rows = instructorEnrolments.filter(function (row) {
    return !chosen || row.course === chosen;
  });
  rows.sort(function (a, b) {
    var left = a.grantedAt || a.updatedAt;
    var right = b.grantedAt || b.updatedAt;
    var leftTime = left && left.toDate ? left.toDate().getTime() : 0;
    var rightTime = right && right.toDate ? right.toDate().getTime() : 0;
    return rightTime - leftTime;
  });
  body.innerHTML = '';
  rows.forEach(function (row) {
    var tr = document.createElement('tr');
    tr.appendChild(make('td', null, row.name || row.email || row.uid || ''));
    tr.appendChild(make('td', null, row.email || ''));
    tr.appendChild(make('td', null, courseTitlesBySlug[row.course] || row.course || ''));
    tr.appendChild(make('td', null, row.mode === 'recorded'
      ? say('recorded', 'रिकॉर्डेड') : say('live', 'लाइव')));
    tr.appendChild(make('td', null, row.paid === true ? say('paid', 'भुगतान हुआ') : say('not paid', 'भुगतान नहीं')));
    tr.appendChild(make('td', null, formatDate(row.grantedAt || row.updatedAt)));
    body.appendChild(tr);
  });
  var courses = {};
  rows.forEach(function (row) { if (row.course) { courses[row.course] = true; } });
  var courseCount = Object.keys(courses).length;
  text(byId('enrolments-summary'), rows.length
    ? say(rows.length + (rows.length === 1 ? ' enrolment' : ' enrolments') + ' across ' + courseCount + (courseCount === 1 ? ' course.' : ' courses.'),
          rows.length + ' दाख़िले, ' + courseCount + ' कोर्स में।')
    : say('No enrolments yet.', 'अभी कोई दाख़िला नहीं।'));
  var notPaid = rows.filter(function (row) { return row.paid !== true; }).length;
  text(byId('enrolments-not-paid'), notPaid
    ? say(notPaid + (notPaid === 1 ? ' enrolment is' : ' enrolments are') + ' marked not paid.',
          notPaid + ' दाख़िलों का भुगतान नहीं हुआ।')
    : '');
}

var pendingDelete = null;
var lastDeleteButton = null;

function openDelete(course) {
  var dialog = byId('delete-dialog');
  if (!dialog) { return; }
  pendingDelete = course;
  var learners = instructorEnrolments.filter(function (row) { return row.course === course.slug; }).length;
  var name = course.title || course.slug;
  var sentence = say('Delete ' + name + ' from the Courses page? The record stays, and the learners already enrolled keep their access.',
                     name + ' को कोर्स पेज से हटाएँ? रिकॉर्ड रहेगा, और दाख़िला ले चुके सीखने वालों का दाख़िला बना रहेगा।');
  if (learners) {
    sentence += ' ' + say(learners + (learners === 1 ? ' learner is' : ' learners are') + ' enrolled in this course. They keep their access.',
                          'इस कोर्स में ' + learners + ' सीखने वाले दाख़िल हैं। उनका दाख़िला बना रहेगा।');
  }
  text(byId('delete-dialog-text'), sentence);
  show(dialog);
  if (dialog.showModal) { dialog.showModal(); }
  var cancel = byId('delete-cancel');
  if (cancel) { cancel.focus(); }
}

function closeDelete() {
  var dialog = byId('delete-dialog');
  if (!dialog) { return; }
  if (dialog.close) { dialog.close(); }
  hide(dialog);
  pendingDelete = null;
  if (lastDeleteButton && document.body.contains(lastDeleteButton)) { lastDeleteButton.focus(); }
  else if (byId('panel-courses-title')) { byId('panel-courses-title').setAttribute('tabindex', '-1'); byId('panel-courses-title').focus(); }
}

function confirmDelete() {
  var course = pendingDelete;
  if (!course) { return; }
  var name = course.title || course.slug;
  updateDoc(doc(db, 'courses', course.slug), {
    listed: false,
    archived: true,
    updatedAt: serverTimestamp()
  }).then(function () {
    closeDelete();
    course.listed = false;
    renderCourses();
    announce(say(name + ' is no longer listed.', name + ' अब सूची में नहीं है।'));
    var panel = byId('panel-courses-title');
    if (panel) { panel.setAttribute('tabindex', '-1'); panel.focus(); }
  }).catch(function (error) {
    announce(say('That course could not be deleted. Please try again.',
                 'वह कोर्स हटाया नहीं जा सका। फिर कोशिश कीजिए।'));
    if (window.console && console.warn) { console.warn('delete failed', error && error.code ? error.code : error); }
  });
}

var editingCourse = null;

function openEdit(course) {
  editingCourse = course;
  var panel = byId('edit-panel');
  if (!panel) { return; }
  byId('edit-title').value = course.title || '';
  byId('edit-group').value = course.group || '';
  byId('edit-level').value = course.level || '';
  byId('edit-length').value = course.length || '';
  text(byId('edit-live-text'), formatRupees(course.livePrice));
  text(byId('edit-recorded-text'), formatRupees(course.recordedPrice));
  text(byId('edit-self-text'), formatRupees(course.selfPrice));
  byId('edit-live').value = course.livePrice == null ? '' : course.livePrice;
  byId('edit-recorded').value = course.recordedPrice == null ? '' : course.recordedPrice;
  byId('edit-self').value = course.selfPrice == null ? '' : course.selfPrice;
  byId('edit-prices').hidden = isAdmin;
  byId('edit-prices-admin').hidden = !isAdmin;
  byId('edit-price-note').hidden = isAdmin;
  /* The rest are the admin's: shown, never offered for editing. An empty one
     says so in words, because a dash tells a screen reader nothing. */
  var notSet = say('Not set', 'तय नहीं');
  text(byId('edit-titlehi-text'), course.titleHi || notSet);
  text(byId('edit-status-text'), course.status || notSet);
  text(byId('edit-pack-text'), course.pack ? say('Yes', 'हाँ') : say('No', 'नहीं'));
  text(byId('edit-bundle-text'), course.bundleNote || notSet);
  byId('edit-url').value = course.syllabusUrl || '';
  byId('edit-listed').checked = course.listed !== false;
  hide(byId('edit-error'));
  show(panel);
  announce(say('Editing ' + (course.title || course.slug) + '.', (course.title || course.slug) + ' बदला जा रहा है।'));
  byId('edit-title').focus();
}

function saveEdit(event) {
  if (event) { event.preventDefault(); }
  if (!editingCourse) { return; }
  var title = byId('edit-title').value.trim();
  var errors = [];
  if (!title) { errors.push(say('A title is needed.', 'कोर्स का नाम ज़रूरी है।')); }
  if (errors.length) {
    var box = byId('edit-error');
    box.textContent = errors.join(' ');
    show(box);
    box.focus();
    return;
  }
  var patch = {
    title: title,
    group: byId('edit-group').value,
    level: byId('edit-level').value,
    length: byId('edit-length').value.trim(),
    listed: byId('edit-listed').checked,
    /* Ticking Listed on a course that was soft-deleted puts it back on the
       Courses page. Without this the document keeps archived: true and the
       course stays hidden however many times the box is ticked, which makes the
       undo of a delete impossible from the page that did the delete. */
    archived: byId('edit-listed').checked ? false : (editingCourse.archived === true),
    updatedAt: serverTimestamp()
  };
  /* The three prices are the admin's, and the database rule refuses them from
     anyone else, so the page only sends them when the account is an admin. */
  if (isAdmin) {
    patch.livePrice = Number(byId('edit-live').value);
    patch.recordedPrice = Number(byId('edit-recorded').value);
    patch.selfPrice = Number(byId('edit-self').value);
    patch.syllabusUrl = byId('edit-url').value.trim();
  }
  updateDoc(doc(db, 'courses', editingCourse.slug), patch).then(function () {
    editingCourse.title = title;
    editingCourse.listed = byId('edit-listed').checked;
    renderCourses();
    hide(byId('edit-panel'));
    announce(say(title + ' saved.', title + ' सहेजा गया।'));
    var panel = byId('panel-courses-title');
    if (panel) { panel.setAttribute('tabindex', '-1'); panel.focus(); }
  }).catch(function (error) {
    var box = byId('edit-error');
    box.textContent = say('That change could not be saved. Please try again.',
                          'वह बदलाव सहेजा नहीं जा सका। फिर कोशिश कीजिए।');
    show(box);
    box.focus();
    if (window.console && console.warn) { console.warn('save failed', error && error.code ? error.code : error); }
  });
  editingCourse = null;
}

/* -------------------------------------------------------------------- member */

function showMember(user, account) {
  closeAllGates();
  show(gates.content);
  var type = account.accountType || 'personal';
  var accountLine = byId('panel-account-type');
  if (accountLine) {
    var label = say('This account is a ', 'यह खाता है: ');
    var names = {
      personal: say('personal account.', 'व्यक्तिगत खाता।'),
      student: say('student account.', 'विद्यार्थी खाता।'),
      organization: say('organisation account.', 'संस्था खाता।'),
      volunteer_scribe: say('volunteer account.', 'स्वयंसेवक खाता।')
    };
    accountLine.textContent = label + (names[type] || names.personal);
  }
  if (type === 'organization') { showOrganisationPanel(user, account); }
  fillProfile(user, account);

  var enrolments = getDocs(query(collection(db, 'enrollments'), where('uid', '==', user.uid)))
    .then(function (snapshot) {
      var rows = [];
      snapshot.forEach(function (item) { rows.push(item.data()); });
      return rows;
    });
  var submissions = getDocs(query(collection(db, 'submissions'), where('userId', '==', user.uid)))
    .then(function (snapshot) {
      var rows = [];
      snapshot.forEach(function (item) { rows.push(item.data()); });
      return rows;
    }).catch(function () { return []; });
  var registrations = getDocs(query(collection(db, 'website_registrations'), where('uid', '==', user.uid)))
    .then(function (snapshot) {
      var rows = [];
      snapshot.forEach(function (item) { rows.push(item.data()); });
      return rows;
    }).catch(function () { return []; });

  Promise.all([enrolments, submissions, registrations]).then(function (results) {
    renderMemberCourses(results[0]);
    renderMemberSubmissions(results[1], type);
    renderMemberRegistrations(results[2]);
    announce(say('Dashboard loaded.', 'डैशबोर्ड खुल गया।'));
  }).catch(function (error) {
    announce(say('The dashboard could not be loaded. Please reload the page.',
                 'डैशबोर्ड खुल नहीं सका। पेज फिर से खोलिए।'));
    if (window.console && console.warn) { console.warn('member load failed', error && error.code ? error.code : error); }
  });
}

function renderMemberCourses(rows) {
  var list = byId('panel-courses-list');
  var empty = byId('panel-courses-empty');
  if (!list) { return; }
  list.innerHTML = '';
  if (!rows.length) { show(empty); return; }
  hide(empty);
  rows.forEach(function (row) {
    var item = document.createElement('li');
    var title = row.courseTitle || courseTitlesBySlug[row.course] || row.course || '';
    var link = make('a', null, title);
    link.setAttribute('href', row.course ? 'course-' + row.course + '.html' : 'courses.html');
    item.appendChild(link);
    item.appendChild(document.createTextNode(', '));
    item.appendChild(document.createTextNode(row.mode === 'recorded' ? say('recorded', 'रिकॉर्डेड') : say('live', 'लाइव')));
    item.appendChild(document.createTextNode(', '));
    item.appendChild(document.createTextNode(row.paid === true ? say('paid', 'भुगतान हुआ') : say('not paid yet', 'भुगतान अभी नहीं')));
    list.appendChild(item);
  });
}

function renderMemberSubmissions(rows, type) {
  var list = byId(type === 'student' ? 'panel-work-list' : 'panel-payments-list');
  var empty = byId(type === 'student' ? 'panel-work-empty' : 'panel-payments-empty');
  if (!list) { return; }
  list.innerHTML = '';
  if (!rows.length) { show(empty); return; }
  hide(empty);
  rows.forEach(function (row) {
    var item = document.createElement('li');
    var kind = row.kind || say('sent', 'भेजा गया');
    var date = formatDate(row.createdAt || row.submittedAt || row.updatedAt);
    item.textContent = kind + (date ? ', ' + date : '');
    list.appendChild(item);
  });
}

function renderMemberRegistrations(rows) {
  var list = byId('panel-regs-list');
  var empty = byId('panel-regs-empty');
  if (!list) { return; }
  list.innerHTML = '';
  if (!rows.length) { show(empty); return; }
  hide(empty);
  rows.forEach(function (row) {
    var item = document.createElement('li');
    var parts = [row.kind || say('registration', 'रजिस्ट्रेशन')];
    if (row.courseTitle) { parts.push(row.courseTitle); }
    var date = formatDate(row.submittedAt || row.createdAt);
    if (date) { parts.push(date); }
    item.textContent = parts.join(', ');
    list.appendChild(item);
  });
}

function showOrganisationPanel(user, account) {
  var panel = byId('panel-organisation');
  if (!panel) { return; }
  show(panel);
  var nameLine = byId('panel-organisation-name');
  var name = account.organisationName || '';
  if (nameLine) {
    nameLine.textContent = name
      ? say('Organisation: ' + name, 'संस्था: ' + name)
      : say('No organisation name is saved on this account yet.',
            'इस खाते में अभी संस्था का नाम दर्ज नहीं है।');
  }
}

/* ------------------------------------------------------------ course requests */

var requestRows = [];

var STATUS_WORDS = {
  pending: ['Pending', 'बाक़ी'],
  approved: ['Approved', 'मंज़ूर'],
  rejected: ['Rejected', 'नामंज़ूर']
};

function statusWords(status) {
  var pair = STATUS_WORDS[status] || [String(status || ''), String(status || '')];
  return say(pair[0], pair[1]);
}

function loadRequests(user) {
  var body = byId('requests-body');
  if (!body || !user) { return Promise.resolve(); }
  return getDocs(query(collection(db, 'course_requests'), where('requestedBy', '==', user.uid)))
    .then(function (snapshot) {
      requestRows = [];
      snapshot.forEach(function (item) { requestRows.push(Object.assign({ id: item.id }, item.data() || {})); });
      requestRows.sort(function (a, b) {
        var ta = a.requestedAt && a.requestedAt.toMillis ? a.requestedAt.toMillis() : 0;
        var tb = b.requestedAt && b.requestedAt.toMillis ? b.requestedAt.toMillis() : 0;
        return tb - ta;
      });
      renderRequests();
    })
    .catch(function (error) {
      text(byId('requests-summary'), say('Your requests could not be read just now.',
                                        'आपके अनुरोध अभी पढ़े नहीं जा सके।'));
      if (window.console && console.warn) { console.warn('requests failed', error && error.code ? error.code : error); }
    });
}

function renderRequests() {
  var body = byId('requests-body');
  if (!body) { return; }
  body.innerHTML = '';
  requestRows.forEach(function (row) {
    var tr = document.createElement('tr');
    var title = make('th', null, row.title || row.slug || '');
    title.setAttribute('scope', 'row');
    tr.appendChild(title);
    tr.appendChild(make('td', null, formatDate(row.requestedAt)));
    tr.appendChild(make('td', null, statusWords(row.status)));
    tr.appendChild(make('td', null, row.status === 'rejected' ? (row.reason || '') : ''));
    body.appendChild(tr);
  });
  var empty = byId('requests-empty');
  if (empty) { empty.hidden = requestRows.length > 0; }
  var total = requestRows.length;
  text(byId('requests-summary'), total === 0
    ? say('No requests yet.', 'अभी कोई अनुरोध नहीं।')
    : say(total === 1 ? '1 request.' : total + ' requests.',
          total === 1 ? '1 अनुरोध।' : total + ' अनुरोध।'));
}

function openRequest() {
  var panel = byId('request-panel');
  if (!panel) { return; }
  hide(byId('request-error'));
  show(panel);
  announce(say('Request a new course.', 'नया कोर्स माँगिए।'));
  var first = byId('request-title');
  if (first) { first.focus(); }
}

function closeRequest() {
  hide(byId('request-panel'));
  var button = byId('request-course-open');
  if (button) { button.focus(); }
}

function sendRequest(event) {
  if (event) { event.preventDefault(); }
  var user = auth.currentUser;
  if (!user) { return; }
  var title = byId('request-title').value.trim();
  var slug = byId('request-slug').value.trim().toLowerCase();
  var errors = [];
  if (!title) { errors.push(say('A course name is needed.', 'कोर्स का नाम ज़रूरी है।')); }
  if (!slug) { errors.push(say('A page name is needed.', 'पेज का नाम ज़रूरी है।')); }
  else if (!/^[a-z0-9-]+$/.test(slug)) {
    errors.push(say('The page name uses lower case letters, numbers and hyphens only.',
                    'पेज के नाम में सिर्फ़ छोटे अक्षर, अंक और हाइफ़न चलेंगे।'));
  }
  if (errors.length) {
    var box = byId('request-error');
    box.textContent = errors.join(' ');
    show(box);
    box.focus();
    return;
  }
  var data = {
    title: title,
    slug: slug,
    group: byId('request-group').value,
    level: byId('request-level').value,
    length: byId('request-length').value.trim(),
    syllabusUrl: byId('request-url').value.trim(),
    note: byId('request-note').value.trim(),
    status: 'pending',
    requestedBy: user.uid,
    requestedByName: user.displayName || String(user.email || '').split('@')[0],
    requestedAt: serverTimestamp()
  };
  setDoc(doc(db, 'course_requests', user.uid + '-' + slug + '-' + Date.now()), data).then(function () {
    byId('request-form').reset();
    hide(byId('request-panel'));
    announce(say('Request sent. The admin will review it.', 'अनुरोध भेज दिया गया। एडमिन उसे देखेगा।'));
    var line = byId('dash-status');
    if (line) { line.focus(); }
    return loadRequests(user);
  }).catch(function (error) {
    var box = byId('request-error');
    box.textContent = say('The request could not be sent. Please try again.',
                          'अनुरोध भेजा नहीं जा सका। फिर कोशिश कीजिए।');
    show(box);
    box.focus();
    if (window.console && console.warn) { console.warn('request failed', error && error.code ? error.code : error); }
  });
}

/* ---------------------------------------------------------------- the wiring */

(function wire() {
  var refresh = byId('courses-refresh');
  if (refresh) {
    refresh.addEventListener('click', function () {
      announce(say('Loading the courses.', 'कोर्स पढ़े जा रहे हैं।'));
      loadCourses(auth.currentUser, []).then(function () {
        var slugs = instructorCourses.map(function (course) { return course.slug; });
        return loadEnrolments(auth.currentUser, slugs);
      }).then(function () { return loadRequests(auth.currentUser); })
        .then(function () { announce(say('The courses are up to date.', 'कोर्स ताज़ा हैं।')); });
    });
  }
  var chooser = byId('enrol-course');
  if (chooser) {
    chooser.addEventListener('change', function () {
      renderEnrolments();
      announce(byId('enrolments-summary').textContent);
    });
  }
  var cancel = byId('delete-cancel');
  if (cancel) { cancel.addEventListener('click', closeDelete); }
  var confirm = byId('delete-confirm');
  if (confirm) { confirm.addEventListener('click', confirmDelete); }
  var dialog = byId('delete-dialog');
  if (dialog) {
    dialog.addEventListener('close', function () { pendingDelete = null; });
  }
  var editForm = byId('edit-form');
  if (editForm) { editForm.addEventListener('submit', saveEdit); }
  var requestOpen = byId('request-course-open');
  if (requestOpen) { requestOpen.addEventListener('click', openRequest); }
  var requestCancel = byId('request-cancel');
  if (requestCancel) { requestCancel.addEventListener('click', closeRequest); }
  var requestForm = byId('request-form');
  if (requestForm) { requestForm.addEventListener('submit', sendRequest); }
  var editCancel = byId('edit-cancel');
  if (editCancel) {
    editCancel.addEventListener('click', function () {
      hide(byId('edit-panel'));
      var panel = byId('panel-courses-title');
      if (panel) { panel.setAttribute('tabindex', '-1'); panel.focus(); }
    });
  }
})();

/* ---------------------------------------------------------------- the app shell

   Doc 4 turns the two member dashboards into a sidebar-and-tabs workspace. The
   panels are already in the page; this code decides which one is shown, keeps
   the address bar in step, and counts what the lists actually hold.

   Rules this file keeps:
   - The panels are hidden with the `hidden` attribute, never with a class, so an
     inactive panel is out of the browse order for NVDA and JAWS, not just off
     the screen.
   - The tab buttons carry aria-current="page" for the one that is open, and the
     heading in the top bar says that tab's own name.
   - Nothing here counts a course, a payment or a registration that is not in
     the list. The counters are read from the rendered list itself, so a number
     on screen is always a number of real items, and it updates whenever the
     data finishes loading.
   - The page keeps ONE h1, the page title. The tab name is an h2 in the top
     bar, because a second h1 on one page is a document-outline fault. */

var TAB_NAMES = {
  overview: ['Dashboard', 'डैशबोर्ड'],
  enrolments: ['Enrolments', 'दाख़िले'],
  requests: ['Course requests', 'कोर्स अनुरोध'],
  courses: ['My courses', 'मेरे कोर्स'],
  assignments: ['Assignments', 'असाइनमेंट'],
  payments: ['Payments and requests', 'भुगतान और अनुरोध'],
  registrations: ['Registrations', 'रजिस्ट्रेशन'],
  certificates: ['Certificates', 'प्रमाणपत्र'],
  schedule: ['Schedule and notices', 'क्लास और सूचनाएँ'],
  organisation: ['Organisation', 'संस्था'],
  profile: ['Profile', 'प्रोफ़ाइल'],
  settings: ['Settings', 'सेटिंग']
};

function tabButtons() {
  return Array.prototype.slice.call(document.querySelectorAll('[data-tab-button]'));
}
function tabPanels() {
  return Array.prototype.slice.call(document.querySelectorAll('[data-tab-panel]'));
}

function tabName(id) {
  var pair = TAB_NAMES[id];
  return pair ? say(pair[0], pair[1]) : id;
}

function activateTab(id, moveFocus) {
  var panels = tabPanels();
  if (!panels.length) { return; }
  var known = panels.some(function (panel) { return panel.getAttribute('data-tab-panel') === id; });
  if (!known) { id = panels[0].getAttribute('data-tab-panel'); }
  panels.forEach(function (panel) {
    if (panel.getAttribute('data-tab-panel') === id) { panel.removeAttribute('hidden'); }
    else { panel.setAttribute('hidden', ''); }
  });
  tabButtons().forEach(function (button) {
    var on = button.getAttribute('data-tab-button') === id;
    if (on) { button.setAttribute('aria-current', 'page'); }
    else { button.removeAttribute('aria-current'); }
  });
  text(byId('dash-active-title'), tabName(id));
  var heading = document.getElementById('dash-active-title');
  if (heading) {
    var hindiNow = document.documentElement.getAttribute('data-lang') === 'hi';
    var pair = TAB_NAMES[id];
    if (pair) { heading.setAttribute('data-hi', pair[1]); }
  }
  var panel = document.querySelector('[data-tab-panel="' + id + '"]');
  var panelHeading = panel ? panel.querySelector('h2') : null;
  if (moveFocus && panelHeading) {
    panelHeading.setAttribute('tabindex', '-1');
    panelHeading.focus();
  }
  announce(tabName(id) + say(' shown.', ' खुल गया।'));
  closeDrawer(false);
}

function tabFromHash() {
  var raw = (window.location.hash || '').replace('#', '');
  if (!raw) { return ''; }
  var found = tabPanels().some(function (panel) { return panel.getAttribute('data-tab-panel') === raw; });
  return found ? raw : '';
}

/* The drawer. It is a real button that opens and closes the sidebar below the
   top bar on a phone; Escape closes it and puts focus back on the button. The
   sidebar is only hidden once this script has said so, so a page whose script
   did not run still shows its tabs. */
var drawerButton = byId('dash-drawer-toggle');
var sidebar = byId('dash-sidebar');

function drawerOpen() {
  return !sidebar || sidebar.getAttribute('data-open') !== 'false';
}
function setDrawer(open, moveFocus) {
  if (!sidebar || !drawerButton) { return; }
  sidebar.setAttribute('data-open', open ? 'true' : 'false');
  drawerButton.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (moveFocus) {
    if (open) {
      var first = sidebar.querySelector('[data-tab-button]');
      if (first) { first.focus(); }
    } else {
      drawerButton.focus();
    }
  }
}
function closeDrawer(moveFocus) {
  if (window.matchMedia && window.matchMedia('(max-width: 56rem)').matches) {
    setDrawer(false, moveFocus);
  }
}

/* The four counters are read off the rendered lists, so they cannot disagree
   with what is on the page. */
function countItems(id) {
  var list = byId(id);
  return list ? list.querySelectorAll('li').length : 0;
}

function firstCourseLink() {
  var list = byId('panel-courses-list');
  if (!list) { return null; }
  return list.querySelector('li a');
}

function countRows(id) {
  var body = byId(id);
  return body ? body.querySelectorAll('tr').length : 0;
}

function updateCounts() {
  // The instructor and admin pages hold tables, not lists: a course, an
  // enrolment or a request is a row there. Whichever shape the page has, the
  // number on screen is the number of real rows, read from the page itself.
  if (byId('courses-body')) { text(byId('kpi-courses'), String(countRows('courses-body'))); }
  if (byId('enrolments-body')) { text(byId('kpi-enrolments'), String(countRows('enrolments-body'))); }
  if (byId('requests-body')) { text(byId('kpi-requests'), String(countRows('requests-body'))); }
  var courses = countItems('panel-courses-list');
  var work = countItems('panel-work-list');
  var payments = countItems('panel-payments-list');
  var regs = countItems('panel-regs-list');
  // A page has either lists or tables, never both. Writing the list count on a
  // table page would put a zero over a real number, so it is written only where
  // the list exists.
  if (byId('panel-courses-list')) { text(byId('kpi-courses'), String(courses)); }
  text(byId('kpi-work'), String(work));
  text(byId('kpi-payments'), String(payments));
  text(byId('kpi-regs'), String(regs));

  var link = firstCourseLink();
  var line = byId('dash-continue-line');
  var button = byId('dash-continue-link');
  if (link && line && button) {
    line.textContent = say('Your first course is ' + link.textContent + '.',
                           'आपका पहला कोर्स है ' + link.textContent + '।');
    button.setAttribute('href', link.getAttribute('href') || 'courses.html');
    button.textContent = say('Continue this course', 'यह कोर्स जारी रखें');
    button.setAttribute('data-hi', 'यह कोर्स जारी रखें');
  }
}

/* The profile tab shows what the account document holds and nothing else: no
   invented name, no invented phone. A field the account has not filled says so
   in its own line rather than showing a blank. */
function fillProfile(user, account) {
  var nameLine = byId('panel-profile-name');
  var emailLine = byId('panel-profile-email');
  var data = account || {};
  var name = data.displayName || data.name || '';
  if (nameLine) {
    nameLine.textContent = name
      ? say('Name: ' + name, 'नाम: ' + name)
      : say('Name: not filled in yet', 'नाम: अभी भरा नहीं है');
  }
  if (emailLine) {
    var email = (user && user.email) || '';
    emailLine.textContent = email
      ? say('Email: ' + email, 'ईमेल: ' + email)
      : say('Email: not shown for this account', 'ईमेल: इस खाते के लिए नहीं दिखता');
  }
  var avatar = byId('dash-avatar');
  var who = byId('dash-who');
  var source = name || email || '';
  if (avatar && source) {
    avatar.textContent = source.trim().charAt(0).toUpperCase();
  }
  if (who && source) {
    who.textContent = say('Signed in as ' + source, 'साइन इन: ' + source);
  }
  var greeting = byId('dash-greeting');
  if (greeting && name) {
    greeting.textContent = say('Welcome back, ' + name, 'वापसी पर स्वागत है, ' + name);
  }
}

/* Sign out is the site's own sign-out button in the header: pressing it here
   presses that one, so there is one sign-out path, not two. */
function wireSignOut() {
  Array.prototype.forEach.call(document.querySelectorAll('#dash-signout, #dash-signout-2'), function (button) {
    button.addEventListener('click', function () {
      var real = byId('account-signout');
      if (real) { real.click(); return; }
      window.location.href = 'account.html';
    });
  });
}

/* The language buttons press the header's own selector rather than keeping a
   second copy of the language logic. */
function wireLanguageButtons() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-set-lang]'), function (button) {
    button.addEventListener('click', function () {
      var select = byId('lang-select');
      var wanted = button.getAttribute('data-set-lang');
      if (!select) { return; }
      select.value = wanted;
      select.dispatchEvent(new Event('change'));
    });
  });
}

function initShell() {
  var panels = tabPanels();
  if (!panels.length) { return; }
  tabButtons().forEach(function (button) {
    button.addEventListener('click', function () {
      var id = button.getAttribute('data-tab-button');
      if (window.location.hash !== '#' + id) { window.location.hash = id; }
      activateTab(id, true);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-tab-link]'), function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      var id = link.getAttribute('data-tab-link');
      window.location.hash = id;
      activateTab(id, true);
    });
  });
  window.addEventListener('hashchange', function () {
    var id = tabFromHash();
    activateTab(id || panels[0].getAttribute('data-tab-panel'), false);
  });
  activateTab(tabFromHash() || panels[0].getAttribute('data-tab-panel'), false);

  if (drawerButton && sidebar) {
    if (window.matchMedia && window.matchMedia('(max-width: 56rem)').matches) {
      setDrawer(false, false);
    }
    drawerButton.addEventListener('click', function () { setDrawer(!drawerOpen(), true); });
    sidebar.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !drawerOpen() === false) { setDrawer(false, true); }
    });
  }

  wireSignOut();
  wireLanguageButtons();

  ['panel-courses-list', 'panel-work-list', 'panel-payments-list', 'panel-regs-list',
   'courses-body', 'enrolments-body', 'requests-body'].forEach(function (id) {
    var list = byId(id);
    if (!list) { return; }
    if (window.MutationObserver) {
      new MutationObserver(updateCounts).observe(list, { childList: true });
    }
  });
  updateCounts();

  /* The language switch rewrites the page in place; the counters and the
     profile lines are written by this file, so they are written again. */
  document.addEventListener('ash:language', function () {
    updateCounts();
    var id = tabFromHash() || panels[0].getAttribute('data-tab-panel');
    activateTab(id, false);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShell);
} else {
  initShell();
}
