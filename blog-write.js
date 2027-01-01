/* Writing a blog post.
 *
 * The form is offered only to an admin, a moderator or the owner, and the
 * database refuses the write to everyone else whatever this page does. Both
 * checks come from blog-roles.js, which reads the same three documents the rule
 * reads.
 *
 * The post is saved into blog_posts with the slug as its id, so the app can
 * read the same post without being told about it separately.
 */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { mayWritePosts } from './blog-roles.js';

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}

function say(element, english, hindiText) {
  element.setAttribute('data-en', english);
  element.setAttribute('data-hi', hindiText);
  element.textContent = hindi() ? hindiText : english;
}

function status(english, hindiText, isError) {
  var line = document.getElementById('write-status');
  if (!line) { return; }
  say(line, english, hindiText);
  line.classList.toggle('field-error', !!isError);
}

function show(id) {
  ['write-checking', 'write-signed-out', 'write-not-allowed', 'write-form'].forEach(function (name) {
    var block = document.getElementById(name);
    if (block) { block.hidden = name !== id; }
  });
}

function slugFrom(title) {
  return String(title || '').toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
}

function value(id) {
  var field = document.getElementById(id);
  return field ? String(field.value || '').trim() : '';
}

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var db = getFirestore(app);
var currentUser = null;

onAuthStateChanged(getAuth(app), async function (user) {
  currentUser = user;
  if (!user) {
    status('Sign in to write a post.', 'लेख लिखने के लिए साइन इन कीजिए।');
    show('write-signed-out');
    return;
  }
  var allowed = await mayWritePosts(db, user.uid);
  if (!allowed) {
    status('This page is for the team.', 'यह पेज टीम के लिए है।');
    show('write-not-allowed');
    return;
  }
  status('Write the post, then save it. It appears on the Blog page straight away.',
         'लेख लिखिए और सहेजिए। वह तुरंत ब्लॉग पेज पर दिखने लगेगा।');
  show('write-form');
});

var form = document.getElementById('write-form');
if (form) {
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!currentUser) { return; }
    var title = value('write-title');
    var summary = value('write-summary');
    var body = value('write-body');
    if (!title || !summary || !body) {
      status('A post needs a title, a summary and some text.',
             'लेख के लिए शीर्षक, सार और कुछ पाठ ज़रूरी है।', true);
      var firstMissing = !title ? 'write-title' : (!summary ? 'write-summary' : 'write-body');
      var field = document.getElementById(firstMissing);
      if (field) { field.focus(); }
      return;
    }
    var base = slugFrom(title);
    if (!base) { base = 'post'; }
    var slug = base;
    var data = {
      title: title,
      summary: summary,
      body: body,
      category: value('write-category'),
      titleHi: value('write-title-hi'),
      summaryHi: value('write-summary-hi'),
      bodyHi: value('write-body-hi'),
      authorName: currentUser.displayName || String(currentUser.email || '').split('@')[0],
      authorUid: currentUser.uid,
      published: !!document.getElementById('write-published').checked,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    status('Saving.', 'सहेजा जा रहा है।');
    try {
      /* A slug that is taken would overwrite somebody else's post, so the id is
         walked forward until it is free. Nothing is ever replaced silently. */
      for (var attempt = 2; attempt < 30; attempt++) {
        var existing = await getDoc(doc(db, 'blog_posts', slug));
        if (!existing.exists()) { break; }
        slug = base + '-' + attempt;
      }
      /* The slug is written inside the document as well as used as its id: the
         rule refuses a create where the two disagree, and the app reads the
         field. It is set here because the id may have moved in the loop above. */
      data.slug = slug;
      await setDoc(doc(db, 'blog_posts', slug), data);
      form.reset();
      status('Saved. It is on the Blog page now.', 'सहेज दिया। अब वह ब्लॉग पेज पर है।');
      show('write-form');
    } catch (error) {
      if (error && error.code === 'permission-denied') {
        status('Your account is not allowed to write posts.', 'आपका खाता लेख नहीं लिख सकता।', true);
      } else {
        status('The post could not be saved just now. Try again in a few minutes.',
               'लेख अभी सहेजा नहीं जा सका। कुछ मिनट बाद दोबारा कोशिश कीजिए।', true);
      }
      if (window.console && console.warn) { console.warn('blog save failed', error && error.code ? error.code : error); }
    }
  });
}
