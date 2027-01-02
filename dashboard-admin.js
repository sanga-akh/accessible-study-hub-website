/* The admin dashboard: the instructor's course requests, and the decision.
 *
 * One page, one job. An admin reads every pending request, approves one with
 * the three prices the site uses, or rejects it with a reason the instructor
 * sees. Only an admin may open this page; a moderator is for the blog and is
 * not an admin here, and an instructor is not one either.
 *
 * The database is the gate, not this file. isAdmin() makes the same two reads
 * the rules make, from the same place the blog page uses, so the page and the
 * rules cannot disagree about who an admin is.
 */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where,
  writeBatch, serverTimestamp, updateDoc
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { isAdmin } from './blog-roles.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var auth = getAuth(app);
var db = getFirestore(app);

function hindi() { return document.documentElement.getAttribute('data-lang') === 'hi'; }
function say(english, hindiText) { return hindi() ? hindiText : english; }
function byId(id) { return document.getElementById(id); }
function show(element) { if (element) { element.hidden = false; } }
function hide(element) { if (element) { element.hidden = true; } }
function text(node, value) { if (node) { node.textContent = value; } }

function make(tag, className, content) {
  var element = document.createElement(tag);
  if (className) { element.className = className; }
  if (content !== undefined && content !== null) { element.textContent = content; }
  return element;
}

function formatDate(value) {
  if (!value) { return ''; }
  var date = value.toDate ? value.toDate() : (value instanceof Date ? value : new Date(value));
  if (!date || isNaN(date.getTime())) { return ''; }
  return date.getDate() + ' ' + date.toLocaleString('en-GB', { month: 'long' }) + ' ' + date.getFullYear();
}

function formatRupees(amount) {
  if (amount === undefined || amount === null || amount === '') { return ''; }
  return 'Rs ' + Number(amount).toLocaleString('en-IN');
}

var statusLine = byId('dash-status');
function announce(message) { text(statusLine, message); }

function closeGates() {
  ['dash-signed-out', 'dash-wrong-door'].forEach(function (id) { hide(byId(id)); });
}

function wrongDoor() {
  closeGates();
  show(byId('dash-wrong-door'));
  announce(say('This is the admin dashboard. Your dashboard is a different one.',
               'यह एडमिन डैशबोर्ड है। आपका डैशबोर्ड दूसरा है।'));
  var heading = byId('dashboard-title');
  if (heading) { heading.focus(); }
}

var pending = [];
var approving = null;
var rejecting = null;

function loadRequests() {
  var body = byId('requests-body');
  if (!body) { return Promise.resolve(); }
  return getDocs(query(collection(db, 'course_requests'), where('status', '==', 'pending')))
    .then(function (snapshot) {
      pending = [];
      snapshot.forEach(function (item) { pending.push(Object.assign({ id: item.id }, item.data() || {})); });
      pending.sort(function (a, b) {
        var ta = a.requestedAt && a.requestedAt.toMillis ? a.requestedAt.toMillis() : 0;
        var tb = b.requestedAt && b.requestedAt.toMillis ? b.requestedAt.toMillis() : 0;
        return tb - ta;
      });
      renderRequests();
    })
    .catch(function (error) {
      text(byId('requests-summary'), say('The requests could not be read just now.',
                                        'अनुरोध अभी पढ़े नहीं जा सके।'));
      if (window.console && console.warn) { console.warn('requests failed', error && error.code ? error.code : error); }
    });
}

/* The same row, for a phone. A table is the right shape on a wide screen and
   the wrong one on a narrow screen, where the column holding Approve falls off
   the edge. Each row is rendered a second time as a stacked block with its own
   buttons, and the stylesheet shows one rendering or the other, never both. */
function buildCard(title, pairs, actions) {
  var card = document.createElement('section');
  card.className = 'dash-card';
  var heading = make('h3', null, title);
  card.appendChild(heading);
  var list = document.createElement('dl');
  pairs.forEach(function (pair) {
    list.appendChild(make('dt', null, pair[0]));
    list.appendChild(make('dd', null, pair[1]));
  });
  card.appendChild(list);
  actions.forEach(function (button) {
    card.appendChild(button);
    card.appendChild(document.createTextNode(' '));
  });
  return card;
}

function renderRequests() {
  var body = byId('requests-body');
  if (!body) { return; }
  body.innerHTML = '';
  pending.forEach(function (row) {
    var tr = document.createElement('tr');
    var title = make('th', null, row.title || row.slug || '');
    title.setAttribute('scope', 'row');
    tr.appendChild(title);
    tr.appendChild(make('td', null, row.requestedByName || ''));
    tr.appendChild(make('td', null, formatDate(row.requestedAt)));
    var cell = make('td');
    var approve = make('button', 'button', say('Approve', 'मंज़ूर कीजिए'));
    approve.type = 'button';
    approve.setAttribute('aria-label', say('Approve ' + (row.title || row.slug),
                                           'मंज़ूर कीजिए ' + (row.title || row.slug)));
    approve.addEventListener('click', function () { openApprove(row); });
    var reject = make('button', 'button button-danger', say('Reject', 'नामंज़ूर कीजिए'));
    reject.type = 'button';
    reject.setAttribute('aria-label', say('Reject ' + (row.title || row.slug),
                                          'नामंज़ूर कीजिए ' + (row.title || row.slug)));
    reject.addEventListener('click', function () { openReject(row); });
    cell.appendChild(approve);
    cell.appendChild(document.createTextNode(' '));
    cell.appendChild(reject);
    tr.appendChild(cell);
    body.appendChild(tr);
  });
  var cards = byId('requests-cards');
  if (cards) {
    cards.innerHTML = '';
    pending.forEach(function (row) {
      var approve = make('button', 'button', say('Approve', 'मंज़ूर कीजिए'));
      approve.type = 'button';
      approve.setAttribute('aria-label', say('Approve ' + (row.title || row.slug),
                                             'मंज़ूर कीजिए ' + (row.title || row.slug)));
      approve.addEventListener('click', function () { openApprove(row); });
      var reject = make('button', 'button button-danger', say('Reject', 'नामंज़ूर कीजिए'));
      reject.type = 'button';
      reject.setAttribute('aria-label', say('Reject ' + (row.title || row.slug),
                                            'नामंज़ूर कीजिए ' + (row.title || row.slug)));
      reject.addEventListener('click', function () { openReject(row); });
      cards.appendChild(buildCard(row.title || row.slug || '', [
        [say('Requested by', 'किसने माँगा'), row.requestedByName || ''],
        [say('Sent', 'भेजा'), formatDate(row.requestedAt)],
        [say('Page name', 'पेज का नाम'), row.slug || '']
      ], [approve, reject]));
    });
  }
  var empty = byId('requests-empty');
  if (empty) { empty.hidden = pending.length > 0; }
  var total = pending.length;
  text(byId('requests-summary'), total === 0
    ? say('No course requests are waiting.', 'अभी कोई अनुरोध नहीं है।')
    : say(total === 1 ? '1 request is waiting.' : total + ' requests are waiting.',
          total === 1 ? '1 अनुरोध इंतज़ार में है।' : total + ' अनुरोध इंतज़ार में हैं।'));
}

/* The approve and reject panels are modal dialogs: the browser keeps focus
   inside one, closes it on Escape and makes the page behind it inert. The
   functions below only open and close them; everything else about them, the
   details, the errors and the buttons, is unchanged. */
function openDrawer(id) {
  var panel = byId(id);
  if (!panel) { return; }
  if (typeof panel.showModal === 'function') {
    if (!panel.open) { panel.showModal(); }
    // Focus the first real control once the dialog has been laid out: an
    // explicit focus() in the same tick as showModal() can land before the
    // dialog is rendered and leave focus on the page behind it.
    window.requestAnimationFrame(function () {
      if (panel.contains(document.activeElement)) { return; }
      var first = panel.querySelector('input:not([type="hidden"]), select, textarea, button');
      if (first) { first.focus(); }
    });
  } else {
    show(panel);
  }
}

function closeDrawer(id) {
  var panel = byId(id);
  if (!panel) { return; }
  if (typeof panel.close === 'function' && panel.open) { panel.close(); }
  else { hide(panel); }
}

function openApprove(row) {
  approving = row;
  rejecting = null;
  closeDrawer('reject-panel');
  var details = byId('approve-details');
  details.innerHTML = '';
  [['Course', 'कोर्स', row.title || ''], ['Page name', 'पेज का नाम', row.slug || ''],
   ['Group', 'समूह', row.group || ''], ['Level', 'स्तर', row.level || ''],
   ['Length', 'अवधि', row.length || ''], ['Syllabus page', 'सिलेबस पेज का पता', row.syllabusUrl || ''],
   ['Requested by', 'किसने माँगा', row.requestedByName || ''], ['Why this course', 'यह कोर्स क्यों', row.note || '']
  ].forEach(function (pair) {
    details.appendChild(make('dt', null, say(pair[0], pair[1])));
    details.appendChild(make('dd', null, pair[2]));
  });
  hide(byId('approve-error'));
  openDrawer('approve-panel');
  announce(say('Approving ' + (row.title || row.slug) + '.', (row.title || row.slug) + ' मंज़ूर किया जा रहा है।'));
  byId('approve-live').focus();
}

['approve-panel', 'reject-panel'].forEach(function (id) {
  var panel = byId(id);
  if (!panel) { return; }
  panel.addEventListener('close', function () {
    if (id === 'approve-panel') { approving = null; } else { rejecting = null; }
    var heading = byId('panel-requests-title');
    if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
  });
});

function closeApprove() {
  closeDrawer('approve-panel');
  approving = null;
  var heading = byId('panel-requests-title');
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
}

function openReject(row) {
  rejecting = row;
  approving = null;
  closeDrawer('approve-panel');
  hide(byId('reject-error'));
  byId('reject-reason').value = '';
  openDrawer('reject-panel');
  announce(say('Rejecting ' + (row.title || row.slug) + '.', (row.title || row.slug) + ' नामंज़ूर किया जा रहा है।'));
  byId('reject-reason').focus();
}

function closeReject() {
  closeDrawer('reject-panel');
  rejecting = null;
  var heading = byId('panel-requests-title');
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
}

function fail(boxId, message, messageHi) {
  var box = byId(boxId);
  box.textContent = say(message, messageHi);
  show(box);
  box.focus();
}

function saveApprove(event) {
  if (event) { event.preventDefault(); }
  if (!approving) { return; }
  var live = byId('approve-live').value.trim();
  var recorded = byId('approve-recorded').value.trim();
  var self = byId('approve-self').value.trim();
  var errors = [];
  if (!live || !/^\d+$/.test(live)) { errors.push(say('A live price is needed, in whole rupees.', 'लाइव क़ीमत पूरे रुपयों में ज़रूरी है।')); }
  if (!recorded || !/^\d+$/.test(recorded)) { errors.push(say('A recorded price is needed, in whole rupees.', 'रिकॉर्डेड क़ीमत पूरे रुपयों में ज़रूरी है।')); }
  if (self && !/^\d+$/.test(self)) { errors.push(say('Prices are whole rupees.', 'क़ीमतें पूरे रुपयों में लिखिए।')); }
  if (errors.length) { fail('approve-error', errors.join(' '), errors.join(' ')); return; }
  var request = approving;
  var slug = request.slug || '';
  getDoc(doc(db, 'courses', slug)).then(function (existing) {
    if (existing.exists()) {
      fail('approve-error',
           'A course with that page name already exists. Change the page name first.',
           'इस पेज के नाम से कोर्स पहले से मौजूद है। पहले पेज का नाम बदलिए।');
      return null;
    }
    /* One batch: the course and the request change together or not at all, so a
       half-approved course cannot exist. */
    var batch = writeBatch(db);
    batch.set(doc(db, 'courses', slug), {
      title: request.title || '',
      group: request.group || '',
      level: request.level || '',
      length: request.length || '',
      syllabusUrl: request.syllabusUrl || '',
      livePrice: Number(live),
      recordedPrice: Number(recorded),
      selfPrice: self === '' ? null : Number(self),
      listed: byId('approve-listed').checked,
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    batch.update(doc(db, 'course_requests', request.id), {
      status: 'approved',
      reviewedBy: auth.currentUser ? auth.currentUser.uid : '',
      reviewedAt: serverTimestamp()
    });
    return batch.commit();
  }).then(function (done) {
    if (!done) { return; }
    closeDrawer('approve-panel');
    approving = null;
    announce(say((request.title || slug) + ' approved and published.',
                 (request.title || slug) + ' मंज़ूर हो गया और साइट पर आ गया।'));
    statusLine.focus();
    return loadRequests();
  }).catch(function (error) {
    fail('approve-error', 'That approval could not be saved. Please try again.',
         'यह मंज़ूरी सहेजी नहीं जा सकी। फिर कोशिश कीजिए।');
    if (window.console && console.warn) { console.warn('approve failed', error && error.code ? error.code : error); }
  });
}

function saveReject(event) {
  if (event) { event.preventDefault(); }
  if (!rejecting) { return; }
  var reason = byId('reject-reason').value.trim();
  if (!reason) { fail('reject-error', 'A reason is needed.', 'कारण ज़रूरी है।'); return; }
  var request = rejecting;
  var batch = writeBatch(db);
  batch.update(doc(db, 'course_requests', request.id), {
    status: 'rejected',
    reason: reason,
    reviewedBy: auth.currentUser ? auth.currentUser.uid : '',
    reviewedAt: serverTimestamp()
  });
  batch.commit().then(function () {
    closeDrawer('reject-panel');
    rejecting = null;
    announce(say('The request was rejected and the reason saved.',
                 'अनुरोध नामंज़ूर कर दिया गया और कारण सहेज दिया गया।'));
    statusLine.focus();
    return loadRequests();
  }).catch(function (error) {
    fail('reject-error', 'That rejection could not be saved. Please try again.',
         'यह फ़ैसला सहेजा नहीं जा सका। फिर कोशिश कीजिए।');
    if (window.console && console.warn) { console.warn('reject failed', error && error.code ? error.code : error); }
  });
}

/* ---- Reports: what people sent from the app about another person ---- */

/* The moderation queue had nowhere to be read on the website, so it lives
   here beside the course requests. A report is a record, not a message: this
   page reads it and marks it handled, and it never edits a word of what was
   sent. The reason is shown as the app's own word, and the state in words
   rather than colour. */

var reports = [];

var REASON_WORDS = {
  abuse: ['abuse', 'दुर्व्यवहार'],
  sexual: ['sexual content', 'यौन सामग्री'],
  spam: ['spam', 'स्पैम'],
  hate: ['hate', 'घृणा'],
  other: ['something else', 'कुछ और']
};

function reasonWord(reason) {
  var pair = REASON_WORDS[reason];
  if (!pair) { return reason || ''; }
  return say(pair[0], pair[1]);
}

function stateWord(status) {
  if (status === 'handled') { return say('Handled', 'निपटाई गई'); }
  if (status === 'dismissed') { return say('Dismissed', 'ख़ारिज'); }
  return say('Open', 'खुली');
}

function loadReports() {
  var body = byId('reports-body');
  if (!body) { return Promise.resolve(); }
  return getDocs(collection(db, 'reports')).then(function (snapshot) {
    reports = [];
    snapshot.forEach(function (item) { reports.push(Object.assign({ id: item.id }, item.data() || {})); });
    reports.sort(function (a, b) {
      var ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      var tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    renderReports();
  }).catch(function (error) {
    text(byId('reports-summary'), say('The reports could not be read just now.',
                                      'रिपोर्ट अभी पढ़ी नहीं जा सकीं।'));
    if (window.console && console.warn) { console.warn('reports failed', error && error.code ? error.code : error); }
  });
}

var pendingAccounts = [];
var rejectingUid = '';

function accountTypeWord(type) {
  if (type === 'instructor') { return say('Instructor', 'प्रशिक्षक'); }
  if (type === 'organization') { return say('Organisation', 'संस्था'); }
  if (type === 'volunteer_scribe') { return say('Volunteer', 'स्वयंसेवक'); }
  return say('Personal', 'व्यक्तिगत');
}

function renderPendingAccounts() {
  var body = byId('accounts-body');
  if (!body) { return; }
  body.innerHTML = '';
  pendingAccounts.forEach(function (row) {
    var tr = document.createElement('tr');
    var name = make('th');
    name.setAttribute('scope', 'row');
    var open = make('button', 'link-button', row.name || row.email || '');
    open.type = 'button';
    open.addEventListener('click', function () { openAccount(row.id); });
    name.appendChild(open);
    tr.appendChild(name);
    tr.appendChild(make('td', null, row.email || ''));
    tr.appendChild(make('td', null, row.mobile || ''));
    tr.appendChild(make('td', null, accountTypeWord(row.accountType)));
    tr.appendChild(make('td', null, formatDate(row.createdAt)));
    var cell = make('td');
    var approve = make('button', 'button', say('Approve', 'मंज़ूर कीजिए'));
    approve.type = 'button';
    approve.addEventListener('click', function () { approveAccount(row.id, row.name); });
    var reject = make('button', 'button secondary', say('Reject', 'नामंज़ूर कीजिए'));
    reject.type = 'button';
    reject.addEventListener('click', function () { openRejectAccount(row.id, row.name); });
    cell.appendChild(approve);
    cell.appendChild(document.createTextNode(' '));
    cell.appendChild(reject);
    tr.appendChild(cell);
    body.appendChild(tr);
  });
  var empty = byId('accounts-empty');
  if (empty) { empty.hidden = pendingAccounts.length > 0; }
  text(byId('accounts-summary'), pendingAccounts.length
    ? say(pendingAccounts.length + (pendingAccounts.length === 1 ? ' account waiting.' : ' accounts waiting.'),
          pendingAccounts.length + ' खाते इंतज़ार में।')
    : say('No account is waiting for approval.', 'अभी कोई खाता मंज़ूरी का इंतज़ार नहीं कर रहा।'));
}

function loadPendingAccounts() {
  var body = byId('accounts-body');
  if (!body) { return Promise.resolve(); }
  return getDocs(query(collection(db, 'users'), where('accountStatus', '==', 'pending'))).then(function (snapshot) {
    pendingAccounts = [];
    snapshot.forEach(function (item) { pendingAccounts.push(Object.assign({ id: item.id }, item.data() || {})); });
    pendingAccounts.sort(function (a, b) {
      var ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      var tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    renderPendingAccounts();
  }).catch(function (error) {
    text(byId('accounts-summary'), say('The accounts could not be read just now.',
                                       'खाते अभी पढ़े नहीं जा सके।'));
    if (window.console && console.warn) { console.warn('accounts failed', error && error.code ? error.code : error); }
  });
}

function approveAccount(uid, name) {
  return updateDoc(doc(db, 'users', uid), {
    accountStatus: 'active',
    approvedAt: serverTimestamp(),
    approvedBy: auth.currentUser ? auth.currentUser.uid : ''
  }).then(function () {
    announce(say('Approved: ' + (name || 'the account') + '.', 'मंज़ूर किया गया: ' + (name || 'खाता') + '।'));
    return loadPendingAccounts();
  }).catch(function (error) {
    announce(say('That account could not be approved just now. Try again in a minute.',
                 'यह खाता अभी मंज़ूर नहीं हो सका। एक मिनट बाद दोबारा कोशिश कीजिए।'));
    if (window.console && console.warn) { console.warn('approve failed', error && error.code ? error.code : error); }
  });
}

function openRejectAccount(uid, name) {
  rejectingUid = uid;
  var form = byId('account-reject-form');
  if (!form) { return; }
  text(byId('account-reject-who'), say('Reject this account: ' + (name || '') + '.', 'इस खाते को नामंज़ूर कीजिए: ' + (name || '') + '।'));
  hide(byId('account-reject-error'));
  var reason = byId('account-reject-reason');
  if (reason) { reason.value = ''; }
  form.hidden = false;
  if (reason) { reason.focus(); }
}

function closeRejectAccount() {
  rejectingUid = '';
  var form = byId('account-reject-form');
  if (form) { form.hidden = true; }
}

function saveRejectAccount(event) {
  event.preventDefault();
  if (!rejectingUid) { return; }
  var reason = byId('account-reject-reason');
  var why = reason ? reason.value.trim() : '';
  if (!why) {
    var box = byId('account-reject-error');
    if (box) { box.textContent = say('Type the reason, so the person knows why.', 'कारण लिखिए ताकि व्यक्ति को पता हो क्यों।'); box.hidden = false; box.focus(); }
    return;
  }
  updateDoc(doc(db, 'users', rejectingUid), {
    accountStatus: 'rejected',
    approvalReason: why,
    approvedAt: serverTimestamp(),
    approvedBy: auth.currentUser ? auth.currentUser.uid : ''
  }).then(function () {
    announce(say('Rejected, with the reason saved.', 'नामंज़ूर किया गया, कारण सहेजा गया।'));
    closeRejectAccount();
    return loadPendingAccounts();
  }).catch(function (error) {
    announce(say('That account could not be rejected just now. Try again in a minute.',
                 'यह खाता अभी नामंज़ूर नहीं हो सका। एक मिनट बाद दोबारा कोशिश कीजिए।'));
    if (window.console && console.warn) { console.warn('reject failed', error && error.code ? error.code : error); }
  });
}

var DELETE_ENDPOINT = 'https://ashub-otp.accessible-study-hub.workers.dev/delete-account';
var detailAccount = null;

function closeDeleteSteps() {
  ['account-delete-first', 'account-delete-second'].forEach(function (id) { hide(byId(id)); });
  var box = byId('account-delete-error');
  if (box) { box.hidden = true; box.textContent = ''; }
  var field = byId('account-delete-email');
  if (field) { field.value = ''; }
}

function startDelete() {
  if (!detailAccount) { return; }
  var me = auth.currentUser ? auth.currentUser.uid : '';
  if (detailAccount.id === me) { return; }
  closeDeleteSteps();
  var who = byId('account-delete-first-who');
  if (who) {
    who.textContent = say('Delete ' + (detailAccount.data.name || detailAccount.data.email || 'this account') + ' (' + (detailAccount.data.email || detailAccount.id) + ')?',
                          (detailAccount.data.name || detailAccount.data.email || 'यह खाता') + ' (' + (detailAccount.data.email || detailAccount.id) + ') मिटाना है?');
  }
  var first = byId('account-delete-first');
  if (first) { first.hidden = false; }
  var title = byId('account-delete-first-title');
  if (title) { title.focus(); }
}

function continueDelete() {
  hide(byId('account-delete-first'));
  var who = byId('account-delete-second-who');
  if (who && detailAccount) {
    who.textContent = say('You are about to delete ' + (detailAccount.data.email || detailAccount.id) + '. This cannot be undone.',
                          'आप ' + (detailAccount.data.email || detailAccount.id) + ' को मिटाने वाले हैं। यह वापस नहीं होगा।');
  }
  var second = byId('account-delete-second');
  if (second) { second.hidden = false; }
  var field = byId('account-delete-email');
  if (field) { field.focus(); }
}

function deleteError(message) {
  var box = byId('account-delete-error');
  if (box) { box.textContent = message; box.hidden = false; box.focus(); }
  announce(message);
}

function confirmDelete() {
  if (!detailAccount) { return; }
  var me = auth.currentUser ? auth.currentUser.uid : '';
  if (detailAccount.id === me) { deleteError(say('You cannot delete your own account here.', 'आप अपना खाता यहाँ से नहीं मिटा सकते।')); return; }
  var field = byId('account-delete-email');
  var typed = field ? field.value.trim().toLowerCase() : '';
  var expected = String(detailAccount.data.email || '').trim().toLowerCase();
  if (!expected || typed !== expected) {
    deleteError(say('Type the account\'s email address exactly as it is shown, then press the button.',
                    'इस खाते का ईमेल पता ठीक वैसा ही लिखिए जैसा दिख रहा है, फिर बटन दबाइए।'));
    if (field) { field.focus(); }
    return;
  }
  var button = byId('account-delete-confirm');
  if (button) { button.disabled = true; }
  var target = detailAccount.id;
  var email = detailAccount.data.email || '';
  auth.currentUser.getIdToken().then(function (token) {
    return fetch(DELETE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({ uid: target })
    });
  }).then(function (response) {
    return response.json().catch(function () { return {}; }).then(function (body) {
      if (response.ok && body && body.ok) {
        announce(say('The account ' + email + ' and its records are deleted.', 'खाता ' + email + ' और उसके रिकॉर्ड मिटा दिए गए।'));
        closeDeleteSteps();
        hide(byId('account-delete-area'));
        var list = byId('account-detail');
        if (list) { list.hidden = true; list.innerHTML = ''; }
        var status = byId('account-detail-status');
        if (status) { status.textContent = say('That account is deleted.', 'वह खाता मिटा दिया गया है।'); }
        detailAccount = null;
        var search = byId('account-search');
        if (search) { search.value = ''; }
        return loadPendingAccounts();
      }
      deleteError((body && body.error && body.error.message) || say('The account could not be deleted just now.', 'खाता अभी मिटाया नहीं जा सका।'));
    });
  }).catch(function () {
    deleteError(say('The account could not be deleted just now. Check your internet connection and try again.',
                    'खाता अभी मिटाया नहीं जा सका। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश कीजिए।'));
  }).then(function () {
    var b = byId('account-delete-confirm');
    if (b) { b.disabled = false; }
  });
}

var ACCOUNT_FIELDS = [
  ['name', 'Name', 'नाम'],
  ['email', 'Email', 'ईमेल'],
  ['mobile', 'Mobile', 'मोबाइल'],
  ['gender', 'Gender', 'लिंग'],
  ['dob', 'Date of birth', 'जन्म तिथि'],
  ['country', 'Country', 'देश'],
  ['countryName', 'Country name', 'देश का नाम'],
  ['state', 'State', 'राज्य'],
  ['accountType', 'Account type', 'खाते का प्रकार'],
  ['accountStatus', 'Account status', 'खाते की स्थिति'],
  ['createdAt', 'Signed up', 'कब जुड़े']
];

function showAccountDetail(record, id) {
  var list = byId('account-detail');
  var status = byId('account-detail-status');
  if (!list) { return; }
  detailAccount = { id: id, data: record };
  closeDeleteSteps();
  var area = byId('account-delete-area');
  var me = auth.currentUser ? auth.currentUser.uid : '';
  if (area) { area.hidden = (id === me); }
  list.innerHTML = '';
  var shown = 0;
  ACCOUNT_FIELDS.forEach(function (field) {
    var value = record[field[0]];
    if (value === undefined || value === null || value === '') { return; }
    var term = document.createElement('dt');
    term.textContent = say(field[1], field[2]);
    var def = document.createElement('dd');
    def.textContent = field[0] === 'createdAt' ? formatDate(value) : String(value);
    list.appendChild(term);
    list.appendChild(def);
    shown += 1;
  });
  list.hidden = shown === 0;
  if (status) {
    status.textContent = shown
      ? say('Showing the account ' + (record.name || record.email || id) + '.',
            'खाता दिख रहा है: ' + (record.name || record.email || id) + '।')
      : say('No details are saved against that account.', 'उस खाते के साथ कोई जानकारी सहेजी नहीं है।');
  }
}

function openAccount(uid) {
  return getDoc(doc(db, 'users', uid)).then(function (snap) {
    if (!snap.exists()) {
      var status = byId('account-detail-status');
      if (status) { status.textContent = say('That account has no details saved.', 'उस खाते की कोई जानकारी सहेजी नहीं है।'); }
      return;
    }
    showAccountDetail(snap.data() || {}, uid);
  }).catch(function (error) {
    var status = byId('account-detail-status');
    if (status) { status.textContent = say('That account could not be read just now.', 'वह खाता अभी पढ़ा नहीं जा सका।'); }
    if (window.console && console.warn) { console.warn('account detail failed', error && error.code ? error.code : error); }
  });
}

function findAccount(event) {
  event.preventDefault();
  var box = byId('account-search');
  var status = byId('account-detail-status');
  var term = box ? box.value.trim() : '';
  if (!term) {
    if (status) { status.textContent = say('Type an email address or a mobile number first.', 'पहले ईमेल पता या मोबाइल नंबर लिखिए।'); }
    return;
  }
  if (status) { status.textContent = say('Looking for that account.', 'वह खाता खोजा जा रहा है।'); }
  var byEmail = getDocs(query(collection(db, 'users'), where('email', '==', term)));
  var byMobile = getDocs(query(collection(db, 'users'), where('mobile', '==', term)));
  Promise.all([byEmail, byMobile]).then(function (results) {
    var hit = null;
    results.forEach(function (snapshot) { snapshot.forEach(function (item) { if (!hit) { hit = { id: item.id, data: item.data() || {} }; } }); });
    if (!hit) {
      if (status) { status.textContent = say('No account has that email address or mobile number.', 'उस ईमेल पते या मोबाइल नंबर से कोई खाता नहीं मिला।'); }
      var list = byId('account-detail');
      if (list) { list.hidden = true; list.innerHTML = ''; }
      return;
    }
    showAccountDetail(hit.data, hit.id);
  }).catch(function (error) {
    if (status) { status.textContent = say('The account could not be found just now.', 'खाता अभी नहीं मिला।'); }
    if (window.console && console.warn) { console.warn('account search failed', error && error.code ? error.code : error); }
  });
}

function loadMessages() {
  var body = byId('messages-body');
  if (!body) { return Promise.resolve(); }
  return getDocs(collection(db, 'website_messages')).then(function (snapshot) {
    var rows = [];
    snapshot.forEach(function (item) { rows.push(Object.assign({ id: item.id }, item.data() || {})); });
    rows.sort(function (a, b) {
      var ta = a.sentAt && a.sentAt.toMillis ? a.sentAt.toMillis() : 0;
      var tb = b.sentAt && b.sentAt.toMillis ? b.sentAt.toMillis() : 0;
      return tb - ta;
    });
    body.innerHTML = '';
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      var name = make('th', null, row.name || '');
      name.setAttribute('scope', 'row');
      tr.appendChild(name);
      tr.appendChild(make('td', null, row.mobile || ''));
      tr.appendChild(make('td', null, row.email || ''));
      tr.appendChild(make('td', null, row.message || ''));
      tr.appendChild(make('td', null, formatDate(row.sentAt)));
      body.appendChild(tr);
    });
    var empty = byId('messages-empty');
    if (empty) { empty.hidden = rows.length > 0; }
    text(byId('messages-summary'), rows.length
      ? say(rows.length + (rows.length === 1 ? ' message.' : ' messages.'), rows.length + ' संदेश।')
      : say('No messages have arrived.', 'अभी कोई संदेश नहीं आया है।'));
  }).catch(function (error) {
    text(byId('messages-summary'), say('The messages could not be read just now.',
                                       'संदेश अभी पढ़े नहीं जा सके।'));
    if (window.console && console.warn) { console.warn('messages failed', error && error.code ? error.code : error); }
  });
}

function renderReports() {
  var body = byId('reports-body');
  if (!body) { return; }
  body.innerHTML = '';
  reports.forEach(function (row) {
    var tr = document.createElement('tr');
    var about = make('th', null, row.reportedName || '');
    about.setAttribute('scope', 'row');
    tr.appendChild(about);
    tr.appendChild(make('td', null, reasonWord(row.reason)));
    tr.appendChild(make('td', null, row.text || ''));
    tr.appendChild(make('td', null, formatDate(row.createdAt)));
    tr.appendChild(make('td', null, stateWord(row.status)));
    var cell = make('td');
    if (row.status !== 'handled' && row.status !== 'dismissed') {
      var handled = make('button', 'button', say('Mark handled', 'निपटाई गई'));
      handled.type = 'button';
      /* The accessible name has to contain the words on the button, so a person
         who reads the label by voice can also say the button's name: "Mark
         handled" comes first, and the person's name follows it. */
      handled.setAttribute('aria-label', say('Mark handled, the report about ' + (row.reportedName || 'this person'),
                                             'निपटाई गई, ' + (row.reportedName || 'इस व्यक्ति') + ' के बारे में रिपोर्ट'));
      handled.addEventListener('click', function () { markHandled(row); });
      cell.appendChild(handled);
    }
    tr.appendChild(cell);
    body.appendChild(tr);
  });
  var cards = byId('reports-cards');
  if (cards) {
    cards.innerHTML = '';
    reports.forEach(function (row) {
      var actions = [];
      if (row.status !== 'handled' && row.status !== 'dismissed') {
        var handled = make('button', 'button', say('Mark handled', 'निपटाई गई'));
        handled.type = 'button';
        handled.setAttribute('aria-label', say('Mark handled, the report about ' + (row.reportedName || 'this person'),
                                               'निपटाई गई, ' + (row.reportedName || 'इस व्यक्ति') + ' के बारे में रिपोर्ट'));
        handled.addEventListener('click', function () { markHandled(row); });
        actions.push(handled);
      }
      cards.appendChild(buildCard(row.reportedName || say('A report', 'एक रिपोर्ट'), [
        [say('Reason', 'कारण'), reasonWord(row.reason)],
        [say('What was said', 'क्या कहा गया'), row.text || ''],
        [say('When', 'कब'), formatDate(row.createdAt)],
        [say('State', 'हाल'), stateWord(row.status)]
      ], actions));
    });
  }
  var empty = byId('reports-empty');
  if (empty) { empty.hidden = reports.length > 0; }
  var open = reports.filter(function (row) { return row.status !== 'handled' && row.status !== 'dismissed'; }).length;
  text(byId('reports-summary'), reports.length === 0
    ? say('No reports have been sent.', 'अभी कोई रिपोर्ट नहीं है।')
    : say(open === 0 ? 'No report is waiting.' : (open === 1 ? '1 report is waiting.' : open + ' reports are waiting.'),
          open === 0 ? 'कोई रिपोर्ट इंतज़ार में नहीं है।' : (open === 1 ? '1 रिपोर्ट इंतज़ार में है।' : open + ' रिपोर्ट इंतज़ार में हैं।')));
}

function markHandled(row) {
  var ref = doc(db, 'reports', row.id);
  updateDoc(ref, {
    status: 'handled',
    handledAt: serverTimestamp(),
    handledBy: auth.currentUser ? auth.currentUser.uid : ''
  }).then(function () {
    announce(say('The report was marked handled.', 'रिपोर्ट निपटाई गई चिह्नित कर दी गई।'));
    statusLine.focus();
    return loadReports();
  }).catch(function (error) {
    announce(say('That report could not be marked just now. Please try again.',
                 'यह रिपोर्ट अभी चिह्नित नहीं हो सकी। फिर कोशिश कीजिए।'));
    if (window.console && console.warn) { console.warn('report update failed', error && error.code ? error.code : error); }
  });
}

onAuthStateChanged(auth, function (user) {
  closeGates();
  if (!user) {
    show(byId('dash-signed-out'));
    announce(say('You are signed out.', 'आप साइन आउट हैं।'));
    return;
  }
  announce(say('Loading the dashboard.', 'डैशबोर्ड तैयार हो रहा है।'));
  isAdmin(db, user.uid).then(function (allowed) {
    if (!allowed) { wrongDoor(); return; }
    show(byId('dash-content'));
    return loadRequests().then(loadReports).then(loadMessages).then(loadPendingAccounts).then(function () {
      announce(say('Dashboard loaded.', 'डैशबोर्ड खुल गया।'));
    });
  }).catch(function (error) {
    announce(say('The dashboard could not be loaded. Please reload the page.',
                 'डैशबोर्ड खुल नहीं सका। पेज फिर से खोलिए।'));
    if (window.console && console.warn) { console.warn('dashboard load failed', error && error.code ? error.code : error); }
  });
});

(function wire() {
  var refresh = byId('requests-refresh');
  if (refresh) {
    refresh.addEventListener('click', function () {
      announce(say('Reading the requests.', 'अनुरोध पढ़े जा रहे हैं।'));
      loadRequests().then(function () { announce(say('The requests are up to date.', 'अनुरोध ताज़ा हैं।')); });
    });
  }
  var accountsRefresh = byId('accounts-refresh');
  if (accountsRefresh) {
    accountsRefresh.addEventListener('click', function () {
      announce(say('Reading the accounts.', 'खाते पढ़े जा रहे हैं।'));
      loadPendingAccounts().then(function () { announce(say('The accounts are up to date.', 'खाते ताज़ा हैं।')); });
    });
  }
  var deleteStart = byId('account-delete-start');
  if (deleteStart) { deleteStart.addEventListener('click', startDelete); }
  var deleteContinue = byId('account-delete-continue');
  if (deleteContinue) { deleteContinue.addEventListener('click', continueDelete); }
  var deleteCancel = byId('account-delete-cancel');
  if (deleteCancel) { deleteCancel.addEventListener('click', closeDeleteSteps); }
  var deleteCancelTwo = byId('account-delete-cancel-two');
  if (deleteCancelTwo) { deleteCancelTwo.addEventListener('click', closeDeleteSteps); }
  var deleteConfirm = byId('account-delete-confirm');
  if (deleteConfirm) { deleteConfirm.addEventListener('click', confirmDelete); }
  var accountSearch = byId('account-search-form');
  if (accountSearch) { accountSearch.addEventListener('submit', findAccount); }
  var rejectForm = byId('account-reject-form');
  if (rejectForm) { rejectForm.addEventListener('submit', saveRejectAccount); }
  var rejectCancel = byId('account-reject-cancel');
  if (rejectCancel) { rejectCancel.addEventListener('click', closeRejectAccount); }
  var messagesRefresh = byId('messages-refresh');
  if (messagesRefresh) {
    messagesRefresh.addEventListener('click', function () {
      announce(say('Reading the messages.', 'संदेश पढ़े जा रहे हैं।'));
      loadMessages().then(function () { announce(say('The messages are up to date.', 'संदेश ताज़ा हैं।')); });
    });
  }
  var reportsRefresh = byId('reports-refresh');
  if (reportsRefresh) {
    reportsRefresh.addEventListener('click', function () {
      announce(say('Reading the reports.', 'रिपोर्ट पढ़ी जा रही हैं।'));
      loadReports().then(function () { announce(say('The reports are up to date.', 'रिपोर्ट ताज़ा हैं।')); });
    });
  }
  var approveForm = byId('approve-form');
  if (approveForm) { approveForm.addEventListener('submit', saveApprove); }
  var approveCancel = byId('approve-cancel');
  if (approveCancel) { approveCancel.addEventListener('click', closeApprove); }
  var rejectForm = byId('reject-form');
  if (rejectForm) { rejectForm.addEventListener('submit', saveReject); }
  var rejectCancel = byId('reject-cancel');
  if (rejectCancel) { rejectCancel.addEventListener('click', closeReject); }
})();
