/* Sign-in for the website, using the same Firebase project and the same
   account store as the Android app. Loaded as a module, on the Registrations
   page only. If it cannot load, the page keeps working: the registration
   forms do not depend on it. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getFirestore, collection, addDoc, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

var app = initializeApp(firebaseConfig);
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

function showSignedIn(user) {
  var account = { email: user.email || '', uid: user.uid, name: user.displayName || '' };
  window.ASH_ACCOUNT = account;
  panel.hidden = false;
  signedInBox.hidden = false;
  signedOutBox.hidden = true;
  emailLine.textContent = account.email;
  say(statusLine, 'You are signed in.');
  prefill(account);
}

function showSignedOut() {
  window.ASH_ACCOUNT = null;
  panel.hidden = false;
  signedInBox.hidden = true;
  signedOutBox.hidden = false;
  say(statusLine, 'You are not signed in. You can still register without an account.');
}

onAuthStateChanged(auth, function (user) {
  if (user) {
    showSignedIn(user);
  } else {
    showSignedOut();
  }
});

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
      say(statusLine, 'You are signed out.');
    });
  });
}
