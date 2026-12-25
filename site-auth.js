/* Sign-in for the website, using the same Firebase project and the same
   account store as the Android app. Loaded as a module, on the Registrations
   page only. If it cannot load, the page keeps working: the registration
   forms do not depend on it. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getFirestore, collection, addDoc, serverTimestamp, doc, getDoc, setDoc, query, where, getDocs }
  from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { describeCourses, describeRegistrations, describeSubmissions } from './account-format.js';
import { courseTitles } from './course-titles.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

/* On a Hindi page the account line speaks Hindi too. */
function say2(english, hindi) {
  return document.documentElement.getAttribute('data-lang') === 'hi' ? hindi : english;
}
var auth = getAuth(app);
var db = getFirestore(app);

/* Writes one registration for the signed-in account. The field names below are
   the contract the database rules accept: any other name, or a missing uid,
   and the write is refused. */
window.ASH_SAVE = function (payload) {
  if (!auth.currentUser) {
    return Promise.reject(new Error('not-signed-in'));
  }
  var record = {
    uid: auth.currentUser.uid,
    kind: payload.kind,
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    source: 'website',
    submittedAt: serverTimestamp(),
    createdAt: serverTimestamp()
  };
  if (payload.course) { record.course = payload.course; }
  if (payload.courseSlug) { record.courseSlug = payload.courseSlug; }
  if (payload.courseTitle) { record.courseTitle = payload.courseTitle; }
  if (payload.mode) { record.mode = payload.mode; }
  if (payload.message) { record.message = payload.message; }

  return addDoc(collection(db, 'website_registrations'), record).then(function (ref) {
    return ref.id;
  });
};

var panel = document.getElementById('account-app');
var statusLine = document.getElementById('account-status');
var signedInBox = document.getElementById('account-signed-in');
var signedOutBox = document.getElementById('account-signed-out');
var emailLine = document.getElementById('account-email');
var signOutButton = document.getElementById('account-signout');

var signInForm = document.getElementById('signin-form');
var signInError = document.getElementById('signin-error');
var signInNote = document.getElementById('signin-note');
var resetButton = document.getElementById('reset-password');

var createForm = document.getElementById('create-form');
var createError = document.getElementById('create-error');
var createNote = document.getElementById('create-note');

var PREFILL = [
  ['enrol-name', 'name'], ['enrol-email', 'email'],
  ['workshop-name', 'name'], ['workshop-email', 'email'],
  ['intern-name', 'name'], ['intern-email', 'email']
];

function say(element, message) {
  element.textContent = message;
}

function showError(element, message) {
  element.textContent = '';
  var heading = document.createElement('h3');
  heading.textContent = 'There is a problem';
  var paragraph = document.createElement('p');
  paragraph.textContent = message;
  element.appendChild(heading);
  element.appendChild(paragraph);
  element.hidden = false;
  element.focus();
}

function clearError(element) {
  element.textContent = '';
  element.hidden = true;
}

function explain(code) {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email address and password do not match an account. Check both and try again.';
    case 'auth/invalid-email':
      return 'Enter a valid email address, for example name@example.com.';
    case 'auth/missing-password':
      return 'Enter your password.';
    case 'auth/too-many-requests':
      return 'There have been too many attempts. Wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'The sign-in could not reach the server. Check your internet connection and try again.';
    case 'auth/email-already-in-use':
      return 'There is already an account with this email address. Sign in instead, or use the password reset button.';
    case 'auth/weak-password':
      return 'Choose a password of at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Signing in with email and password is not switched on for this service. Please write to us.';
    default:
      return 'That did not work. Please try again, and if it keeps failing write to accessibleknowledgehub@gmail.com.';
  }
}


/* Creates the same users/{uid} document the app creates, for an account that
   has only ever been used on the website. An existing document is never
   overwritten: app users keep exactly what the app wrote. */
function ensureUserDocument(user) {
  if (!user) { return Promise.resolve(); }
  var ref = doc(db, 'users', user.uid);
  return getDoc(ref).then(function (snapshot) {
    if (snapshot.exists()) { return null; }
    return setDoc(ref, {
      name: user.displayName || '',
      email: user.email || '',
      accountType: 'personal',
      accountStatus: 'active',
      createdAt: serverTimestamp(),
      source: 'web'
    });
  }).catch(function () {
    return null;
  });
}

function prefill(account) {
  PREFILL.forEach(function (pair) {
    var field = document.getElementById(pair[0]);
    if (!field) { return; }
    var value = pair[1] === 'email' ? account.email : (account.name || '');
    if (field.value === '' && value) {
      field.value = value;
    }
  });
}

var ACCOUNT_KEY = 'ash-account-email';

function updateBar(account) {
  var barStatus = document.getElementById('account-bar-status');
  var barSignIn = document.getElementById('account-bar-signin');
  var barCreate = document.getElementById('account-bar-create');
  if (!barStatus) { return; }
  if (account) {
    barStatus.textContent = 'Signed in as ' + account.email + '.';
    barStatus.setAttribute('data-hi', account.email + ' से साइन इन हैं।');
    if (barSignIn) {
      barSignIn.textContent = 'Sign out';
      barSignIn.setAttribute('data-hi', 'साइन आउट करें');
      barSignIn.setAttribute('href', '#signout');
    }
    if (barCreate) { barCreate.parentNode.hidden = true; }
  } else {
    barStatus.textContent = 'Not signed in.';
    barStatus.setAttribute('data-hi', 'साइन इन नहीं हैं।');
    if (barSignIn) {
      barSignIn.textContent = 'Sign in';
      barSignIn.setAttribute('data-hi', 'साइन इन करें');
      barSignIn.setAttribute('href', '#account');
    }
    if (barCreate) { barCreate.parentNode.hidden = false; }
  }
}

function showSignedIn(user) {
  var account = { email: user.email || '', uid: user.uid, name: user.displayName || '' };
  window.ASH_ACCOUNT = account;
  try { window.localStorage.setItem(ACCOUNT_KEY, account.email); } catch (error) { /* ignore */ }
  updateBar(account);
  signedInBox.hidden = false;
  signedOutBox.hidden = true;
  emailLine.textContent = account.email;
  say(statusLine, say2('You are signed in.', 'आप साइन इन हैं।'));
  ensureUserDocument(user);
  prefill(account);
  loadAccountData(user);
}

function showSignedOut() {
  window.ASH_ACCOUNT = null;
  try { window.localStorage.removeItem(ACCOUNT_KEY); } catch (error) { /* ignore */ }
  updateBar(null);
  signedInBox.hidden = true;
  signedOutBox.hidden = false;
  say(statusLine, say2('You are not signed in. You can still register without an account.', 'आप साइन इन नहीं हैं। आप बिना खाते के भी रजिस्टर कर सकते हैं।'));
}

/* ---- the signed-in person's own data, read live from the app's collections ---- */

var PROFILE_LABELS = {
  name: 'Name', displayName: 'Name', fullName: 'Name',
  email: 'Email', phone: 'Phone', mobile: 'Phone', mobileNumber: 'Phone',
  state: 'State', country: 'Country', gender: 'Gender', dob: 'Date of birth',
  dateOfBirth: 'Date of birth', accountType: 'Account type', role: 'Role',
  language: 'Language'
};

var PROFILE_SKIP = ['uid', 'id', 'token', 'fcmToken', 'password', 'createdAt', 'updatedAt'];

function readField(value) {
  if (value === null || value === undefined) { return ''; }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value.toDate) { return value.toDate().toISOString().slice(0, 10); }
  if (value.seconds) { return new Date(value.seconds * 1000).toISOString().slice(0, 10); }
  if (Array.isArray(value)) { return value.join(', '); }
  return '';
}

function renderProfile(records) {
  var list = document.getElementById('account-profile');
  var empty = document.getElementById('account-profile-empty');
  if (!list) { return; }
  list.textContent = '';
  var shown = 0;
  var seen = {};

  records.forEach(function (record) {
    if (!record) { return; }
    Object.keys(record).forEach(function (key) {
      if (seen[key] || PROFILE_SKIP.indexOf(key) !== -1) { return; }
      var value = readField(record[key]);
      if (!value) { return; }
      seen[key] = true;
      var dt = document.createElement('dt');
      dt.textContent = PROFILE_LABELS[key] || key;
      var dd = document.createElement('dd');
      dd.textContent = value;
      list.appendChild(dt);
      list.appendChild(dd);
      shown = shown + 1;
    });
  });

  if (empty) { empty.hidden = shown > 0; }
}

function explainBlocked(element, what) {
  element.textContent = what + ' cannot be shown on the website yet: the database does not let the website read ' +
    'them for your account. Nothing is lost, and nothing has been copied: they are still on your account in the app.';
}

function loadAccountData(user) {
  var profileRecords = [];

  getDoc(doc(db, 'users', user.uid)).then(function (snapshot) {
    if (snapshot.exists()) { profileRecords.push(snapshot.data()); }
    return getDoc(doc(db, 'profiles', user.uid));
  }).then(function (snapshot) {
    if (snapshot && snapshot.exists()) { profileRecords.push(snapshot.data()); }
    renderProfile(profileRecords);
  }).catch(function () {
    renderProfile(profileRecords);
  });

  var coursesLine = document.getElementById('account-courses');
  if (coursesLine) {
    getDocs(query(collection(db, 'enrollments'), where('uid', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        coursesLine.textContent = 'You are not enrolled in any course yet. The courses are on the Courses page.';
        return;
      }
      coursesLine.textContent = 'Your courses: ' + describeCourses(docs, courseTitles).join('; ') + '.';
    }).catch(function () {
      explainBlocked(coursesLine, 'The courses you are enrolled in');
    });
  }

  var submissionsLine = document.getElementById('account-submissions');
  if (submissionsLine) {
    getDocs(query(collection(db, 'submissions'), where('userId', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        submissionsLine.textContent = 'You have not sent any payment reference, feedback or internship application yet.';
        return;
      }
      submissionsLine.textContent = 'Your submissions: ' + describeSubmissions(docs).join('; ') + '.';
    }).catch(function () {
      explainBlocked(submissionsLine, 'The submissions you have sent');
    });
  }

  var registrationsLine = document.getElementById('account-registrations');
  if (registrationsLine) {
    getDocs(query(collection(db, 'website_registrations'), where('uid', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        registrationsLine.textContent = 'You have not sent a registration from this website yet.';
        return;
      }
      registrationsLine.textContent = 'Your registrations: ' + describeRegistrations(docs).join('; ') + '.';
    }).catch(function () {
      explainBlocked(registrationsLine, 'The registrations you have sent');
    });
  }
}

function focusTarget() {
  if (window.location.hash === '#signout') {
    signOut(auth).then(function () {
      say(statusLine, say2('You are signed out.', 'आप साइन आउट हो गए हैं।'));
      var heading = document.getElementById('account-heading');
      if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
    });
    return;
  }
  if (window.location.hash === '#account') {
    var target = document.getElementById('signin-email') || document.getElementById('account-heading');
    if (target) {
      if (target.tagName === 'H2') { target.setAttribute('tabindex', '-1'); }
      target.focus();
    }
  }
}

onAuthStateChanged(auth, function (user) {
  if (user) {
    showSignedIn(user);
  } else {
    showSignedOut();
  }
  focusTarget();
});


/* ---- The account panel opens from the header line, on every page ---- */

function openPanel(focusId) {
  if (!panel) { return; }
  panel.hidden = false;
  var toggle = document.getElementById('account-bar-signin');
  if (toggle) { toggle.setAttribute('aria-expanded', 'true'); }
  var target = focusId ? document.getElementById(focusId) : null;
  if (target) {
    target.focus();
  } else {
    var heading = document.getElementById('account-panel-title');
    if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
  }
}

function closePanel() {
  if (!panel) { return; }
  panel.hidden = true;
  var toggle = document.getElementById('account-bar-signin');
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
}

var barSignIn = document.getElementById('account-bar-signin');
var barCreate = document.getElementById('account-bar-create');

if (barSignIn) {
  barSignIn.addEventListener('click', function () {
    if (window.ASH_ACCOUNT) {
      signOut(auth).then(function () {
        say(statusLine, say2('You are signed out.', 'आप साइन आउट हो गए हैं।'));
        closePanel();
      });
      return;
    }
    openPanel('signin-email');
  });
}

if (barCreate) {
  barCreate.addEventListener('click', function () {
    if (window.ASH_ACCOUNT) { return; }
    openPanel('create-name');
  });
}

if (panel) {
  panel.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closePanel();
    }
  });
}

if (signInForm) {
  signInForm.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError(signInError);
    say(signInNote, '');

    var email = document.getElementById('signin-email').value.trim();
    var password = document.getElementById('signin-password').value;

    if (email === '') { showError(signInError, 'Enter your email address.'); return; }
    if (password === '') { showError(signInError, 'Enter your password.'); return; }

    say(signInNote, 'Signing in.');
    signInWithEmailAndPassword(auth, email, password).then(function () {
      say(signInNote, 'You are signed in.');
      signInForm.reset();
    }).catch(function (error) {
      say(signInNote, '');
      showError(signInError, explain(error.code));
    });
  });
}

if (createForm) {
  createForm.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError(createError);
    say(createNote, '');

    var name = document.getElementById('create-name').value.trim();
    var email = document.getElementById('create-email').value.trim();
    var password = document.getElementById('create-password').value;

    if (name === '') { showError(createError, 'Enter your name.'); return; }
    if (email === '') { showError(createError, 'Enter your email address.'); return; }
    if (password.length < 6) { showError(createError, 'Choose a password of at least 6 characters.'); return; }

    say(createNote, 'Creating your account.');
    createUserWithEmailAndPassword(auth, email, password).then(function (result) {
      return updateProfile(result.user, { displayName: name }).then(function () {
        prefill({ email: email, name: name });
        say(createNote, 'Your account is created and you are signed in. The forms below will use your details.');
        createForm.reset();
      });
    }).catch(function (error) {
      say(createNote, '');
      showError(createError, explain(error.code));
    });
  });
}

if (resetButton) {
  resetButton.addEventListener('click', function () {
    clearError(signInError);
    var email = document.getElementById('signin-email').value.trim();
    if (email === '') {
      showError(signInError, 'Type your email address in the email field first, then ask for the reset link.');
      return;
    }
    say(signInNote, 'Asking for a reset link.');
    sendPasswordResetEmail(auth, email).then(function () {
      say(signInNote, 'A password reset email has been sent to ' + email + '. Open it and follow the link to choose a new password.');
    }).catch(function (error) {
      say(signInNote, '');
      showError(signInError, explain(error.code));
    });
  });
}

if (signOutButton) {
  signOutButton.addEventListener('click', function () {
    signOut(auth).then(function () {
      say(statusLine, say2('You are signed out.', 'आप साइन आउट हो गए हैं।'));
    });
  });
}

/* ---- Sign in with Google: the same Firebase project, so the same account ---- */

var googleButton = document.getElementById('google-signin');
var googleNote = document.getElementById('google-note');

function explainGoogle(code) {
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'The Google window was closed before sign-in finished. Choose Sign in with Google again when you are ready.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups for this site, or use your email address and password below.';
    case 'auth/operation-not-allowed':
      return 'Signing in with Google is not switched on for this website yet. Please write to accessibleknowledgehub@gmail.com and use your email address and password for now.';
    case 'auth/unauthorized-domain':
      return 'This website is not yet allowed to use Google sign-in. Please write to accessibleknowledgehub@gmail.com and use your email address and password for now.';
    case 'auth/network-request-failed':
      return 'The Google sign-in could not reach the server. Check your internet connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This email address already has an account with a password. Sign in with your email address and password below.';
    default:
      return 'Google sign-in did not work. Please try again, or use your email address and password below.';
  }
}

if (googleButton) {
  googleButton.addEventListener('click', function () {
    clearError(signInError);
    say(googleNote, 'Opening Google. Choose your account in the Google window and you will come back here.');
    googleButton.setAttribute('aria-disabled', 'true');
    var stuck = window.setTimeout(function () {
      googleButton.removeAttribute('aria-disabled');
      say(googleNote, 'The Google window is taking a long time. If it did not open, allow pop-ups for this site and choose Sign in with Google again.');
    }, 60000);
    var provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    signInWithPopup(auth, provider).then(function (result) {
      window.clearTimeout(stuck);
      googleButton.removeAttribute('aria-disabled');
      return ensureUserDocument(result.user).then(function () {
        say(googleNote, 'You are signed in with Google as ' + (result.user.email || 'your Google account') + '.');
      });
    }).catch(function (error) {
      window.clearTimeout(stuck);
      googleButton.removeAttribute('aria-disabled');
      say(googleNote, '');
      showError(signInError, explainGoogle(error.code));
    });
  });
}
