/* The blog list.
 *
 * Posts live in the app's database, collection blog_posts, one document per
 * post with the slug as its id. Nothing is written into the page at build time,
 * so a post written today shows today without a deploy.
 *
 * The list is quiet: it says how many posts there are, or says plainly that
 * there are none yet. It never shows a post that is not published, and it never
 * shows the English of a post that has no Hindi on the Hindi page without also
 * being readable.
 */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore, collection, getDocs, query, where
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { mayWritePosts } from './blog-roles.js';

var MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
                 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}

function say(element, english, hindiText) {
  element.setAttribute('data-en', english);
  element.setAttribute('data-hi', hindiText);
  element.textContent = hindi() ? hindiText : english;
}

function status(messageEn, messageHi) {
  var line = document.getElementById('blog-status');
  if (line) { say(line, messageEn, messageHi); }
}

function when(value) {
  var date = null;
  if (value && typeof value.toDate === 'function') { date = value.toDate(); }
  else if (value instanceof Date) { date = value; }
  else if (typeof value === 'string' || typeof value === 'number') { date = new Date(value); }
  if (!date || isNaN(date.getTime())) { return { en: '', hi: '' }; }
  return {
    en: date.getDate() + ' ' + date.toLocaleString('en-GB', { month: 'long' }) + ' ' + date.getFullYear(),
    hi: date.getDate() + ' ' + MONTHS_HI[date.getMonth()] + ' ' + date.getFullYear()
  };
}

/* A post is read in the language on screen when the writer gave both. When the
   Hindi is missing the English is shown, because a reader who chose Hindi is
   better served by an English paragraph than by an empty page. */
function field(post, name) {
  var hiName = name + 'Hi';
  if (hindi() && post[hiName]) { return String(post[hiName]); }
  return String(post[name] || '');
}

function paragraphs(text) {
  return String(text || '').split(/\n\s*\n/).map(function (part) { return part.trim(); })
    .filter(function (part) { return part.length > 0; });
}

function render(post) {
  var article = document.createElement('article');
  article.className = 'article';
  article.id = String(post.slug || post.id || '');

  var heading = document.createElement('h2');
  heading.textContent = field(post, 'title');
  article.appendChild(heading);

  var meta = document.createElement('p');
  meta.className = 'article-meta';
  var parts = [];
  var date = when(post.createdAt || post.date);
  if (date.en) { parts.push(hindi() ? date.hi : date.en); }
  if (post.category) { parts.push(String(post.category)); }
  if (post.authorName) { parts.push(String(post.authorName)); }
  meta.textContent = parts.join(' · ');
  article.appendChild(meta);

  if (post.summary) {
    var summary = document.createElement('p');
    summary.textContent = field(post, 'summary');
    article.appendChild(summary);
  }

  paragraphs(field(post, 'body')).forEach(function (part) {
    var para = document.createElement('p');
    para.textContent = part;
    article.appendChild(para);
  });

  var item = document.createElement('li');
  item.appendChild(article);
  return item;
}

function sortNewestFirst(posts) {
  function stamp(post) {
    var value = post.createdAt || post.date;
    if (value && typeof value.toDate === 'function') { return value.toDate().getTime(); }
    var date = new Date(value || 0);
    return isNaN(date.getTime()) ? 0 : date.getTime();
  }
  return posts.slice().sort(function (a, b) { return stamp(b) - stamp(a); });
}

async function loadPosts(db) {
  var list = document.getElementById('blog-list');
  if (!list) { return; }
  var posts = [];
  try {
    var snapshot = await getDocs(query(collection(db, 'blog_posts'), where('published', '==', true)));
    snapshot.forEach(function (item) {
      posts.push(Object.assign({ id: item.id }, item.data() || {}));
    });
  } catch (error) {
    status('The posts could not be loaded just now. Reload the page to try again.',
           'लेख अभी लाए नहीं जा सके। पेज फिर से खोलकर देखिए।');
    if (window.console && console.warn) { console.warn('blog load failed', error && error.code ? error.code : error); }
    return;
  }
  list.innerHTML = '';
  if (posts.length === 0) {
    status('No posts yet.', 'अभी कोई लेख नहीं है।');
    var none = document.getElementById('blog-empty');
    if (none) { none.hidden = false; }
    return;
  }
  sortNewestFirst(posts).forEach(function (post) { list.appendChild(render(post)); });
  status(posts.length === 1 ? '1 post.' : posts.length + ' posts.',
         posts.length === 1 ? '1 लेख।' : posts.length + ' लेख।');
  var empty = document.getElementById('blog-empty');
  if (empty) { empty.hidden = posts.length > 0; }
}

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var db = getFirestore(app);

onAuthStateChanged(getAuth(app), async function (user) {
  var slot = document.getElementById('blog-create');
  if (!slot) { return; }
  if (!user) { slot.hidden = true; return; }
  slot.hidden = !(await mayWritePosts(db, user.uid));
});

loadPosts(db);
