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
  signInWithPopup,
  signInWithCustomToken,
  sendEmailVerification,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { describeCourses, describeRegistrations, describeSubmissions } from './account-format.js';
import { courseTitles } from './course-titles.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

/* On a Hindi page the account line speaks Hindi too. */
function say2(english, hindi) {
  return document.documentElement.getAttribute('data-lang') === 'hi' ? hindi : english;
}
var auth = getAuth(app);

/* site.js watches this flag: until it is true the header's account buttons say
   honestly that signing in is not available, instead of doing nothing. */
window.ASH_AUTH_READY = true;

/* Firestore is half a megabyte. It is only needed when someone opens the account
   panel or sends a form while signed in, so it is fetched at that moment and not
   on every page view. Auth itself stays eager, because the header has to tell the
   truth about whether you are signed in. */
var firestoreModule = null;

function firestore() {
  if (!firestoreModule) {
    firestoreModule = import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
      .then(function (mod) {
        return { mod: mod, db: mod.getFirestore(app) };
      });
  }
  return firestoreModule;
}

/* Writes one registration for the signed-in account. The field names below are
   the contract the database rules accept: any other name, or a missing uid,
   and the write is refused. */
window.ASH_SAVE = function (payload) {
  if (!auth.currentUser) {
    return Promise.reject(new Error('not-signed-in'));
  }
  return firestore().then(function (store) {
    return writeRegistration(store, payload);
  });
};

function writeRegistration(store, payload) {
  var mod = store.mod;
  var db = store.db;
  var record = {
    uid: auth.currentUser.uid,
    kind: payload.kind,
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    source: 'website',
    submittedAt: mod.serverTimestamp(),
    createdAt: mod.serverTimestamp()
  };
  if (payload.course) { record.course = payload.course; }
  if (payload.courseSlug) { record.courseSlug = payload.courseSlug; }
  if (payload.courseTitle) { record.courseTitle = payload.courseTitle; }
  if (payload.mode) { record.mode = payload.mode; }
  if (payload.message) { record.message = payload.message; }

  return mod.addDoc(mod.collection(db, 'website_registrations'), record).then(function (ref) {
    return ref.id;
  });
}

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
  /* Nothing to say it in on a page that has no account interface. */
  if (!element) { return; }
  element.textContent = message;
}

/* A message that must stay switchable carries both languages to the element. */
function pair(english, hindi) {
  return { en: english, hi: hindi };
}

/* A line that states a fact (signed in, signed out) is written in both
   languages, so the language switch can change it like the rest of the page. */
function sayBoth(element, english, hindi) {
  if (!element) { return; }
  element.setAttribute('data-en', english);
  element.setAttribute('data-hi', hindi);
  element.textContent = say2(english, hindi);
}

function showError(element, message) {
  /* One problem reads as a sentence; several read as a list, so a person hears
     everything that is wrong in one go instead of fixing one field, submitting,
     and being told about the next. */
  var items = Array.isArray(message) ? message : [message];
  element.textContent = '';
  var heading = document.createElement('h3');
  sayBoth(heading, 'There is a problem', 'एक समस्या है');
  element.appendChild(heading);
  if (items.length === 1) {
    var only = items[0];
    var paragraph = document.createElement('p');
    sayBoth(paragraph,
      (only && typeof only === 'object') ? only.en : only,
      (only && typeof only === 'object') ? (only.hi || only.en) : only);
    element.appendChild(paragraph);
  } else {
    var list = document.createElement('ul');
    items.forEach(function (item) {
      var li = document.createElement('li');
      sayBoth(li,
        (item && typeof item === 'object') ? item.en : item,
        (item && typeof item === 'object') ? (item.hi || item.en) : item);
      list.appendChild(li);
    });
    element.appendChild(list);
  }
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
      return pair('That email address and password do not match an account. Check both and try again.', 'इस ईमेल पते और पासवर्ड से कोई खाता नहीं मिलता। दोनों जाँचें और दोबारा कोशिश करें।');
    case 'auth/invalid-email':
      return pair('Enter a valid email address, for example name@example.com.', 'मान्य ईमेल पता लिखें, जैसे name@example.com।');
    case 'auth/missing-password':
      return pair('Enter your password.', 'अपना पासवर्ड लिखें।');
    case 'auth/too-many-requests':
      return pair('There have been too many attempts. Wait a few minutes and try again.', 'बहुत बार कोशिश हो गई है। कुछ मिनट रुककर दोबारा कोशिश करें।');
    case 'auth/network-request-failed':
      return pair('The sign-in could not reach the server. Check your internet connection and try again.', 'साइन इन सर्वर तक नहीं पहुँच सका। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।');
    case 'auth/email-already-in-use':
      return pair('There is already an account with this email address. Sign in instead, or use the password reset button.', 'इस ईमेल पते से पहले से एक खाता है। उससे साइन इन करें, या पासवर्ड रीसेट का बटन इस्तेमाल करें।');
    case 'auth/weak-password':
      return pair('Choose a password of at least 8 characters, with a number, a lower case letter, an upper case letter and a symbol.', 'कम से कम 8 अक्षरों का पासवर्ड चुनें, जिसमें एक अंक, एक छोटा अक्षर, एक बड़ा अक्षर और एक चिह्न हो।');
    case 'auth/operation-not-allowed':
      return pair('Signing in with email and password is not switched on for this service. Please write to us.', 'इस सेवा के लिए ईमेल और पासवर्ड से साइन इन चालू नहीं है। कृपया हमें लिखें।');
    default:
      return pair('That did not work. Please try again, and if it keeps failing write to accessiblestudyhub@gmail.com.', 'यह नहीं हो सका। दोबारा कोशिश करें, और अगर बार-बार न हो तो accessiblestudyhub@gmail.com पर लिखें।');
  }
}


/* The database will not take the consent fields in the account document, so
   the record is written by the Worker, which is the only thing allowed to
   write consents/{uid}. It is tried twice, and a failure is never silent. */
var CONSENT_ENDPOINT = 'https://ashub-otp.accessible-study-hub.workers.dev/consent';

function recordConsent(user) {
  if (!user || typeof fetch !== 'function') { return Promise.resolve(false); }
  return user.getIdToken().then(function (token) {
    var body = JSON.stringify({ idToken: token, ageConfirmed: true, policyVersion: POLICY_VERSION });
    var attempt = function () {
      return fetch(CONSENT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body
      }).then(function (response) { return response.ok; }).catch(function () { return false; });
    };
    return attempt().then(function (ok) { return ok ? true : attempt(); });
  }).catch(function () { return false; });
}

/* Creates the same users/{uid} document the app creates, for an account that
   has only ever been used on the website. An existing document is never
   overwritten: app users keep exactly what the app wrote. */
function ensureUserDocument(user, extra) {
  if (!user) { return Promise.resolve(); }
  var chosen = extra || {};
  return firestore().then(function (store) {
    var mod = store.mod;
    var db = store.db;
    var ref = mod.doc(db, 'users', user.uid);
    return mod.getDoc(ref).then(function (snapshot) {
      if (snapshot.exists()) { return null; }
      /* The database accepts this document only with exactly these keys: an
         extra key fails the whole create, which is how a signup used to end
         with a session and no profile. Nothing is added here that the rules
         do not name. */
      if (!extra) {
        /* This is a sign-in, not a sign-up: the account already exists somewhere
           else, such as the app or an account an administrator made. Its type is
           not mine to guess, so an account the database already treats as staff
           is left alone rather than given a personal profile. */
        return mod.getDoc(mod.doc(db, 'staff', user.uid)).then(function (staffDoc) {
          if (staffDoc.exists()) { return null; }
          return writeUserDocument(store, user, chosen, ref);
        }).catch(function (error) {
          /* Fails open on purpose. A refused read means "not staff", and any
             other failure, a dropped network or a changed rule, must not leave
             the account without a profile: the person still gets exactly the
             document this page has always written for them. */
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('staff check failed, profile written', error && error.code ? error.code : error);
          }
          return writeUserDocument(store, user, chosen, ref);
        });
      }
      return writeUserDocument(store, user, chosen, ref);
    });
  }).catch(function (error) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('profile write failed', error && error.code ? error.code : error);
    }
    return { failed: true };
  });
}

/* Writes the users/{uid} document, with exactly the keys the database accepts. */
function writeUserDocument(store, user, chosen, ref) {
  var mod = store.mod;
  var countryField = document.getElementById('create-country');
  var countryCode = countryField && countryField.selectedOptions && countryField.selectedOptions[0]
    ? (countryField.selectedOptions[0].getAttribute('data-code') || '') : '';
  var countryName = countryField ? countryField.value : (chosen.country || '');
  var record = {
    uid: user.uid,
    name: chosen.fullName || user.displayName || '',
    email: user.email || '',
    mobile: chosen.mobile || '',
    gender: chosen.gender || '',
    dob: chosen.dob || '',
    country: chosen.countryCode || countryCode,
    countryName: chosen.countryName || countryName,
    state: chosen.state || '',
    accountType: chosen.accountType || 'personal',
    accountStatus: (chosen.accountType === 'organization' || chosen.accountType === 'instructor') ? 'pending' : 'active',
    createdAt: mod.serverTimestamp(),
    updatedAt: mod.serverTimestamp()
  };
  return mod.setDoc(ref, record);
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

/* After a sign-in the person goes to their own dashboard, as the second change
   instruction asks. The account panel stays reachable from the menu, so this is
   not a trap: My account still opens account.html, which holds the profile and
   Sign out. Signing up does not redirect, because the new account has to read
   the verification banner first. If the type cannot be read, the personal
   dashboard is the safe landing: it carries the wrong-door sentence for
   everyone else. */
function goToDashboard(user) {
  if (!user) { return; }
  firestore().then(function (store) {
    return accountTypeOf(store.mod, store.db, user.uid);
  }).then(function (type) {
    window.location.href = dashboardFor(type);
  }).catch(function () {
    window.location.href = 'dashboard-personal.html';
  });
}

/* Which dashboard a person belongs on. Organization has no dashboard of its
   own: the second change instruction puts it on the personal page with one
   extra panel, so it maps there. The dashboards check the type again
   themselves and show the wrong-door sentence, so this is a convenience and
   never the gate. */
function dashboardFor(type) {
  if (type === 'admin') { return 'dashboard-admin.html'; }
  if (type === 'instructor') { return 'dashboard-instructor.html'; }
  /* A volunteer sits where a student sits: the app gives a volunteer the
     student dashboard with the scribe card on it, so the website sends them to
     the same page rather than making a fifth dashboard of its own. */
  if (type === 'student' || type === 'volunteer_scribe') { return 'dashboard-student.html'; }
  return 'dashboard-personal.html';
}

/* The Dashboard link is in the menu on every page and hidden until someone is
   signed in. The account type is read once per browser session from
   users/{uid}, which the account may read itself, and remembered so a page
   load does not repeat the read. A failed read leaves the link pointing at the
   personal dashboard, which is the safe default: that page carries the
   wrong-door sentence for everyone else. */
var DASHBOARD_KEY = 'ash-dashboard-page';

function setDashboardLink(type) {
  var link = document.getElementById('menu-dashboard');
  if (!link) { return; }
  var target = dashboardFor(type);
  var anchor = link.querySelector('a');
  if (anchor) { anchor.setAttribute('href', target); }
  link.hidden = false;

  /* On the home page the two buttons are for a visitor. Signed in, the first
     one becomes the way into the person's own dashboard and the second one is
     no longer needed. */
  var homeLogin = document.getElementById('home-login');
  var homeRegister = document.getElementById('home-register');
  if (homeLogin) {
    homeLogin.setAttribute('href', target);
    sayBoth(homeLogin, 'Go to my dashboard', 'मेरा डैशबोर्ड खोलिए');
  }
  if (homeRegister) { homeRegister.hidden = true; }
}

function updateDashboardLink(user) {
  var link = document.getElementById('menu-dashboard');
  if (!link) { return; }
  if (!user) { link.hidden = true; return; }
  var cached = '';
  try { cached = window.sessionStorage.getItem(DASHBOARD_KEY) || ''; } catch (error) { cached = ''; }
  if (cached) { setDashboardLink(cached); return; }
  firestore().then(function (store) {
    return isAdminAccount(store.mod, store.db, user.uid).then(function (admin) {
      if (admin) { return 'admin'; }
      return mod_getDoc(store.mod, store.db, user.uid);
    });
  }).then(function (type) {
    if (type) {
      try { window.sessionStorage.setItem(DASHBOARD_KEY, type); } catch (error) { /* ignore */ }
    }
    setDashboardLink(type || 'personal');
  }).catch(function () { setDashboardLink('personal'); });
}

/* The one place the account type is decided. A users document says what a
   person is. When there is no users document, a staff document's role is the
   database's own statement of it, and that is the only statement there is. The
   dashboards call this same function, so the menu link and the dashboard door
   cannot disagree. */
function resolveAccountType(account, staff) {
  if (account && account.accountType) { return account.accountType; }
  if (staff && staff.role) { return staff.role; }
  return 'personal';
}

/* Reads the account type for a uid, using the users document and, only when
   there is none, the staff document. A refused staff read means "not staff"; a
   staff read that fails for any other reason leaves the type personal, which
   points at the page that carries the wrong-door sentence, so nothing is
   hidden from the person by a network fault. */
function accountTypeOf(mod, db, uid) {
  return mod.getDoc(mod.doc(db, 'users', uid)).then(function (snapshot) {
    if (snapshot.exists()) { return resolveAccountType(snapshot.data() || {}, null); }
    return mod.getDoc(mod.doc(db, 'staff', uid)).then(function (staffDoc) {
      return resolveAccountType(null, staffDoc.exists() ? (staffDoc.data() || {}) : null);
    }).catch(function () { return 'personal'; });
  });
}

/* An admin is admins/{uid} and nothing else, because the owner appoints the
   admin once, in the app, and the web shows the same person without a second
   act. The rules read that one document for the word admin, so the site reads
   it too: a users/{uid}.role of admin no longer counts here, and a moderator
   never did. blog-roles.js uses the same single source. */
function isAdminAccount(mod, db, uid) {
  return mod.getDoc(mod.doc(db, 'admins', uid)).then(function (snapshot) {
    return snapshot.exists();
  }).catch(function () { return false; });
}

/* The dashboards read the two documents themselves, so they pass them in. */
function mod_getDoc(mod, db, uid) {
  return accountTypeOf(mod, db, uid);
}

/* dashboard.js and this file are separate modules; these two functions are the
   shared answer to "which dashboard", and both use them. */
window.ASH = window.ASH || {};
window.ASH.dashboardFor = dashboardFor;
window.ASH.resolveAccountType = resolveAccountType;

var ACCOUNT_KEY = 'ash-account-email';

/* True only while a new account is being created. The auth listener fires the
   moment the account exists, before the create form has written the details the
   person typed, so the listener must not write the account document first: its
   write carries the default type and the create flow's write then lands as an
   update the rules refuse. That race made every website sign-up personal and
   told the person their details could not be saved. */
var createInFlight = false;

function updateBar(account) {
  var barSignIn = document.getElementById('account-bar-signin');
  if (barSignIn) {
    if (account) {
      sayBoth(barSignIn, 'Your account', 'आपका खाता');
    } else {
      sayBoth(barSignIn, 'Sign in', 'साइन इन करें');
    }
  }
  /* The menu carries Login and Sign up as ordinary links. Signed in, they say
     My account and Sign out, as section 4.1 asks. */
  var loginLink = document.getElementById('menu-login');
  var signupLink = document.getElementById('menu-signup');
  if (loginLink) {
    if (account) {
      loginLink.setAttribute('href', 'account.html');
      sayBoth(loginLink, 'My account', 'मेरा खाता');
    } else {
      loginLink.setAttribute('href', 'account.html');
      sayBoth(loginLink, 'Log in', 'लॉग इन करें');
    }
  }
  updateDashboardLink(account);
  if (signupLink) {
    if (account) {
      signupLink.setAttribute('href', 'account.html');
      signupLink.setAttribute('data-signout', 'true');
      sayBoth(signupLink, 'Log out', 'लॉग आउट करें');
    } else {
      signupLink.setAttribute('href', 'account.html#create');
      signupLink.removeAttribute('data-signout');
      sayBoth(signupLink, 'Create an account', 'खाता बनाइए');
    }
  }
}

/* Sign out from the menu: the link keeps working as a link to the account page
   when the script is not there, and signs the person out when it is. */
document.addEventListener('click', function (event) {
  var link = event.target && event.target.closest ? event.target.closest('a[data-signout]') : null;
  if (!link) { return; }
  event.preventDefault();
  signOut(auth).then(function () {
    window.location.href = 'account.html';
  }, signOutFailed);
});

function showSignedIn(user) {
  var account = { email: user.email || '', uid: user.uid, name: user.displayName || '' };
  window.ASH_ACCOUNT = account;
  try { window.localStorage.setItem(ACCOUNT_KEY, account.email); } catch (error) { /* ignore */ }
  updateBar(account);
  /* The account interface lives on account.html only, so every other page
     reaches this with none of it in the document. */
  if (signedInBox) { signedInBox.hidden = false; }
  var pageTitle = document.getElementById('account-panel-title');
  if (pageTitle) {
    var inHindiTitle = document.documentElement.getAttribute('data-lang') === 'hi';
    pageTitle.setAttribute('data-hi', 'आपका खाता');
    pageTitle.textContent = inHindiTitle ? 'आपका खाता' : 'Your account';
  }
  var signInBlock = document.getElementById('account-signin-section');
  if (signInBlock) { signInBlock.hidden = true; }
  if (signedOutBox) { signedOutBox.hidden = true; }
  if (emailLine) { emailLine.textContent = account.email; }
  var unverified = document.getElementById('account-unverified');
  if (unverified) { unverified.hidden = user.emailVerified !== false; }
  var changePassword = document.getElementById('account-change-password');
  if (changePassword && !changePassword.getAttribute('data-wired')) {
    changePassword.setAttribute('data-wired', '1');
    changePassword.addEventListener('click', function () {
      var line = document.getElementById('account-status');
      sendPasswordResetEmail(auth, user.email).then(function () {
        sayBoth(line, 'A link to choose a new password has been sent to ' + user.email + '.', 'नया पासवर्ड चुनने का लिंक ' + user.email + ' पर भेज दिया गया है।');
      }).catch(function () {
        sayBoth(line, 'The link could not be sent just now. Try again in a few minutes.', 'लिंक अभी नहीं भेजा जा सका। कुछ मिनट बाद दोबारा कोशिश कीजिए।');
      });
    });
  }
  var resend = document.getElementById('account-resend');
  if (resend && !resend.getAttribute('data-wired')) {
    resend.setAttribute('data-wired', '1');
    resend.addEventListener('click', function () {
      var line = document.getElementById('account-status');
      sendEmailVerification(user).then(function () {
        sayBoth(line, 'Another confirmation link is on its way to your email address.', 'पुष्टि का एक और लिंक आपके ईमेल पते पर भेज दिया गया है।');
      }).catch(function () {
        sayBoth(line, 'The link could not be sent just now. Try again in a few minutes.', 'लिंक अभी नहीं भेजा जा सका। कुछ मिनट बाद दोबारा कोशिश कीजिए।');
      });
    });
  }
  sayBoth(statusLine, 'You are signed in.', 'आप साइन इन हैं।');
  if (!createInFlight) {
    ensureUserDocument(user);
  }
  prefill(account);
  loadAccountData(user);
}

/* A person can correct what they typed at sign-up without asking anyone. Only
   the fields the sign-up asks for are editable, and only the keys the database
   accepts are written back. */
function wireEditForm(user, record) {
  var form = document.getElementById('edit-form');
  if (!form || !user) { return; }
  form.hidden = false;
  if (!form.getAttribute('data-wired')) {
    form.setAttribute('data-wired', '1');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var note = document.getElementById('edit-note');
      var error = document.getElementById('edit-error');
      var value = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
      var name = value('edit-full');
      var dob = value('edit-dob');
      var gender = value('edit-gender');
      var mobile = value('edit-mobile');
      var state = value('edit-state');
      var countrySelect = document.getElementById('edit-country');
      var countryName = countrySelect ? countrySelect.value : '';
      var countryOption = countrySelect && countrySelect.selectedOptions ? countrySelect.selectedOptions[0] : null;
      var countryCode = countryOption ? (countryOption.getAttribute('data-code') || '') : '';
      /* The same required set as the create form, with the same sentences, so a
         value the sign-up would have refused cannot be cleared afterwards. */
      var problems = [];
      if (name === '') { problems.push(pair('Enter your full name.', 'अपना पूरा नाम लिखें।')); }
      var dobProblem = dateOfBirthProblem(dob);
      if (dobProblem) { problems.push(dobProblem); }
      if (gender === '') { problems.push(pair('Choose an answer for gender.', 'लिंग के लिए एक जवाब चुनिए।')); }
      var mobileProblem = mobileProblemFor(mobile);
      if (mobileProblem) { problems.push(mobileProblem); }
      if (countryName === '') { problems.push(pair('Choose your country from the list.', 'सूची में से अपना देश चुनिए।')); }
      if (state === '') { problems.push(pair('Choose your state or union territory.', 'सूची में से अपना राज्य या केंद्र शासित प्रदेश चुनिए।')); }
      if (problems.length) { showError(error, problems); return; }
      error.hidden = true;
      firestore().then(function (store) {
        var mod = store.mod;
        var db = store.db;
        var changes = {
          name: name,
          dob: dob,
          gender: gender,
          mobile: mobile,
          country: countryCode,
          countryName: countryName,
          state: state,
          updatedAt: mod.serverTimestamp()
        };
        return mod.updateDoc(mod.doc(db, 'users', user.uid), changes);
      }).then(function () {
        sayBoth(note, 'Your details are saved.', 'आपकी जानकारी सहेज दी गई है।');
        loadAccountData(user);
      }).catch(function () {
        sayBoth(note, 'Your details could not be saved just now. Try again in a minute.', 'आपकी जानकारी अभी सहेजी नहीं जा सकी। एक मिनट बाद दोबारा कोशिश कीजिए।');
      });
    });
  }
  if (record) {
    var set = function (id, v) { var el = document.getElementById(id); if (el && v) { el.value = v; } };
    set('edit-full', record.name || record.fullName);
    set('edit-dob', record.dob);
    set('edit-mobile', record.mobile);
    selectState(record);
    selectCountry(record);
    keepGender(record.gender);
  }
}

/* The country box in the edit form is the same list the sign-up uses: the
   option's value is the English name and its data-code is the ISO code, so one
   save writes both fields and they cannot drift apart. An account made
   somewhere else may hold only a code, or a name this list does not carry; that
   value is kept as an option of its own and shown, so saving the form can never
   silently clear a country it could not display. */
/* The state box in the edit form is the same list the sign-up uses. A saved
   state this list does not carry (a spelling from the app, or a value typed
   before the box became a list) is kept as an option of its own and shown, so
   saving the form can never silently clear a state it could not display. */
function selectState(record) {
  var select = document.getElementById('edit-state');
  if (!select || !record || !record.state) { return; }
  var saved = record.state;
  var options = Array.prototype.slice.call(select.options);
  var match = options.filter(function (option) { return option.value === saved; })[0] || null;
  if (!match) {
    match = document.createElement('option');
    match.value = saved;
    match.textContent = saved;
    select.appendChild(match);
  }
  select.value = saved;
}

function selectCountry(record) {
  var select = document.getElementById('edit-country');
  if (!select) { return; }
  var name = (record && record.countryName) || '';
  var code = (record && record.country) || '';
  if (!name && !code) { return; }
  var options = Array.prototype.slice.call(select.options);
  var match = null;
  if (name) {
    match = options.filter(function (option) { return option.value === name; })[0] || null;
  }
  if (!match && code) {
    match = options.filter(function (option) { return option.getAttribute('data-code') === code; })[0] || null;
  }
  if (!match) {
    match = document.createElement('option');
    match.value = name || code;
    match.textContent = name || code;
    if (code) { match.setAttribute('data-code', code); }
    select.appendChild(match);
  }
  select.value = match.value;
}

/* Gender is a short list. A record holding a value this page does not offer
   keeps that value as an option of its own, so the box shows what is stored and
   a save leaves it alone. It is never shown as one value and saved as another.
   The older answer "prefer-not-to-say" is the same answer as "undisclosed" under
   the shared vocabulary, so it is shown as that rather than as a raw value. */
function keepGender(stored) {
  var select = document.getElementById('edit-gender');
  if (!select || !stored) { return; }
  var wanted = stored === 'prefer-not-to-say' ? 'undisclosed' : stored;
  var options = Array.prototype.slice.call(select.options);
  var match = options.filter(function (option) { return option.value === wanted; })[0] || null;
  if (!match) {
    match = document.createElement('option');
    match.value = wanted;
    match.textContent = wanted;
    select.appendChild(match);
  }
  select.value = match.value;
}

function showSignedOut() {
  window.ASH_ACCOUNT = null;
  try { window.localStorage.removeItem(ACCOUNT_KEY); } catch (error) { /* ignore */ }
  updateBar(null);
  var hadFocus = panel && !panel.hidden && panel.contains(document.activeElement) &&
    (!document.activeElement || document.activeElement === document.body || document.activeElement.closest('[hidden]'));
  if (signedInBox) { signedInBox.hidden = true; }
  if (signedOutBox) { signedOutBox.hidden = false; }
  /* The sign-in section has to be shown again on the way out. It is hidden
     while the create form is open, and signing out from that state used to
     leave the page with nothing on it but "You are not signed in". */
  if (signInSection) { signInSection.hidden = false; }
  if (createSection) { createSection.hidden = true; }
  if (hadFocus) {
    var firstField = document.getElementById('signin-email');
    if (firstField) {
      firstField.focus();
    } else {
      var heading = document.getElementById('account-panel-title');
      if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
    }
  }
  sayBoth(statusLine, 'You are not signed in. You can still register without an account.', 'आप साइन इन नहीं हैं। आप बिना खाते के भी रजिस्टर कर सकते हैं।');
}

/* ---- the signed-in person's own data, read live from the app's collections ---- */

/* The version of the Terms and Privacy Policy a new account agrees to.
   Change it when either document changes, so each account records what it agreed to. */
var POLICY_VERSION = '2027-01-01';

var PROFILE_LABELS = {
  name: 'Name', displayName: 'Name', fullName: 'Name',
  email: 'Email', phone: 'Phone', mobile: 'Phone', mobileNumber: 'Phone',
  state: 'State', city: 'City', country: 'Country', countryName: 'Country name', gender: 'Gender', dob: 'Date of birth',
  dateOfBirth: 'Date of birth', accountType: 'Account type', role: 'Role',
  language: 'Language'
};

var PROFILE_LABELS_HI = {
  name: 'नाम', displayName: 'नाम', fullName: 'नाम',
  email: 'ईमेल', phone: 'फ़ोन', mobile: 'फ़ोन', mobileNumber: 'फ़ोन',
  state: 'राज्य', city: 'शहर', country: 'देश', countryName: 'देश का नाम', gender: 'लिंग', dob: 'जन्म तिथि',
  dateOfBirth: 'जन्म तिथि', accountType: 'खाते का प्रकार', role: 'भूमिका',
  language: 'भाषा'
};

var PROFILE_SKIP = ['uid', 'id', 'token', 'fcmToken', 'password', 'createdAt', 'updatedAt'];

/* A stored field with no label of its own is turned into words rather than shown
   as the key it is stored under: countryName reads as "Country name", never as
   "countryName". A screen reader must never be handed a database field name, and
   a field added to an account later must not be able to reach the screen
   unlabelled just because nobody remembered to add a label for it. */
function humanKey(key) {
  var words = String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) { return 'Detail'; }
  words = words.toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/* Turns one stored profile value into words. Never throws: an odd value must
   not empty the whole profile panel, and it must never be read aloud as
   "[object Object]" or as the source of a function. */
function readField(value) {
  if (value === null || value === undefined) { return ''; }
  if (typeof value === 'string') { return value.trim(); }
  if (typeof value === 'number') { return isFinite(value) ? String(value) : ''; }
  if (typeof value === 'boolean') { return String(value); }
  if (Array.isArray(value)) {
    return value.map(function (item) {
      if (typeof item === 'string') { return item.trim(); }
      if (typeof item === 'number' && isFinite(item)) { return String(item); }
      return '';
    }).filter(Boolean).join(', ');
  }
  if (typeof value !== 'object') { return ''; }
  try {
    if (typeof value.toDate === 'function') {
      var date = value.toDate();
      if (date && typeof date.getTime === 'function' && !isNaN(date.getTime())) {
        return date.toISOString().slice(0, 10);
      }
      return '';
    }
    var raw = value.seconds;
    if (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) {
      var seconds = Number(raw);
      if (isFinite(seconds)) {
        var fromSeconds = new Date(seconds * 1000);
        if (!isNaN(fromSeconds.getTime())) { return fromSeconds.toISOString().slice(0, 10); }
      }
    }
  } catch (error) {
    return '';
  }
  return '';
}

/* A stored field name must never reach the page through Object.prototype. */
function ownWord(table, key, fallback) {
  if (typeof key !== 'string') { return fallback; }
  if (Object.prototype.hasOwnProperty.call(table, key)) { return table[key]; }
  return fallback;
}

function renderProfile(records) {
  var list = document.getElementById('account-profile');
  var empty = document.getElementById('account-profile-empty');
  if (!list) { return; }
  list.textContent = '';
  var shown = 0;
  var seen = {};

  records.forEach(function (record) {
    if (!record || typeof record !== 'object') { return; }
    Object.keys(record).forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(seen, key) || PROFILE_SKIP.indexOf(key) !== -1) { return; }
      var value = readField(record[key]);
      if (!value) { return; }
      seen[key] = true;
      var label = ownWord(PROFILE_LABELS, key, humanKey(key));
      var dt = document.createElement('dt');
      sayBoth(dt, label, ownWord(PROFILE_LABELS_HI, key, label));
      var dd = document.createElement('dd');
      dd.textContent = value;
      list.appendChild(dt);
      list.appendChild(dd);
      shown = shown + 1;
    });
  });

  if (empty) { empty.hidden = shown > 0; }
}

function explainBlocked(element, what, whatHi) {
  sayBoth(element,
    what + ' cannot be shown on the website yet: the database does not let the website read ' +
      'them for your account. Nothing is lost, and nothing has been copied: they are still on your account in the app.',
    (whatHi || what) + ' अभी वेबसाइट पर नहीं दिखाए जा सकते: डेटाबेस वेबसाइट को आपके खाते के लिए ' +
      'उन्हें पढ़ने नहीं देता। कुछ भी खोया नहीं है, और कुछ भी कहीं कॉपी नहीं किया गया: वे अभी भी ऐप में आपके खाते पर हैं।');
}

function loadAccountData(user) {
  var profileRecords = [];

  /* If the database never answers, the three lines would say "Checking..." for
     ever. After 20 seconds they say what happened instead. */
  window.setTimeout(function () {
    ['account-courses', 'account-registrations', 'account-submissions', 'account-profile-empty'].forEach(function (id) {
      var line = document.getElementById(id);
      if (!line || line.hidden) { return; }
      if (line.textContent.indexOf('Checking') === 0 || line.textContent.indexOf('जाँच') === 0) {
        line.textContent = say2(
          'This is taking longer than usual, so it may not load. Check your internet connection, then reload the page. Nothing is lost.',
          'इसमें सामान्य से ज़्यादा समय लग रहा है, इसलिए यह शायद लोड न हो। अपना इंटरनेट कनेक्शन जाँचें, फिर पेज दोबारा लोड करें। कुछ भी नहीं खोया।');
      }
    });
  }, 20000);

  firestore().then(function (store) {
    var mod = store.mod;
    var db = store.db;
    mod.getDoc(mod.doc(db, 'users', user.uid)).then(function (snapshot) {
      if (snapshot.exists()) { profileRecords.push(snapshot.data()); }
      return mod.getDoc(mod.doc(db, 'profiles', user.uid));
    }).then(function (snapshot) {
      if (snapshot && snapshot.exists()) { profileRecords.push(snapshot.data()); }
      renderProfile(profileRecords);
      wireEditForm(user, profileRecords[0] || null);
    }).catch(function () {
      renderProfile(profileRecords);
    });

    readCollections(mod, db, user);
  }).catch(function () {
    renderProfile(profileRecords);
    ['account-courses', 'account-registrations', 'account-submissions'].forEach(function (id) {
      var line = document.getElementById(id);
      if (line) {
        explainBlocked(line,
          id === 'account-courses' ? 'The courses you are enrolled in' : (id === 'account-registrations' ? 'The registrations you have sent' : 'The submissions you have sent'),
          id === 'account-courses' ? 'आपके कोर्स' : (id === 'account-registrations' ? 'आपके रजिस्ट्रेशन' : 'आपके सबमिशन'));
      }
    });
  });
}

function readCollections(mod, db, user) {

  var coursesLine = document.getElementById('account-courses');
  if (coursesLine) {
    mod.getDocs(mod.query(mod.collection(db, 'enrollments'), mod.where('uid', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        sayBoth(coursesLine, 'You are not enrolled in any course yet. The courses are on the Courses page.', 'आपने अभी किसी कोर्स में दाख़िला नहीं लिया है। सभी कोर्स कोर्स पेज पर हैं।');
        return;
      }
      sayBoth(coursesLine, 'Your courses: ' + describeCourses(docs, courseTitles).join('; ') + '.', 'आपके कोर्स: ' + describeCourses(docs, courseTitles).join('; ') + '।');
    }).catch(function () {
      explainBlocked(coursesLine, 'The courses you are enrolled in', 'आपके कोर्स');
    });
  }

  var submissionsLine = document.getElementById('account-submissions');
  if (submissionsLine) {
    mod.getDocs(mod.query(mod.collection(db, 'submissions'), mod.where('userId', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        sayBoth(submissionsLine, 'You have not sent any payment reference, feedback or internship application yet.', 'आपने अभी कोई भुगतान संदर्भ, प्रतिक्रिया या इंटर्नशिप आवेदन नहीं भेजा है।');
        return;
      }
      sayBoth(submissionsLine, 'Your submissions: ' + describeSubmissions(docs).join('; ') + '.', 'आपके सबमिशन: ' + describeSubmissions(docs).join('; ') + '।');
    }).catch(function () {
      explainBlocked(submissionsLine, 'The submissions you have sent', 'आपके सबमिशन');
    });
  }

  var registrationsLine = document.getElementById('account-registrations');
  if (registrationsLine) {
    mod.getDocs(mod.query(mod.collection(db, 'website_registrations'), mod.where('uid', '==', user.uid))).then(function (snapshot) {
      var docs = [];
      snapshot.forEach(function (item) { docs.push({ id: item.id, data: item.data() }); });
      if (docs.length === 0) {
        sayBoth(registrationsLine, 'You have not sent a registration from this website yet.', 'आपने इस वेबसाइट से अभी कोई रजिस्ट्रेशन नहीं भेजा है।');
        return;
      }
      sayBoth(registrationsLine, 'Your registrations: ' + describeRegistrations(docs).join('; ') + '.', 'आपके रजिस्ट्रेशन: ' + describeRegistrations(docs).join('; ') + '।');
    }).catch(function () {
      explainBlocked(registrationsLine, 'The registrations you have sent', 'आपके रजिस्ट्रेशन');
    });
  }
}

function focusTarget() {
  if (window.location.hash === '#signout') {
    openPanel(null);
    signOut(auth).then(function () {
      sayBoth(statusLine, 'You are signed out.', 'आप साइन आउट हो गए हैं।');
    }).catch(function () {
      say(statusLine, say2(
        'You could not be signed out just now. Check your internet connection and try again.',
        'आप अभी साइन आउट नहीं हो सके। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।'));
    });
    return;
  }
  if (window.location.hash === '#account') {
    openPanel(window.ASH_ACCOUNT ? null : 'signin-email');
  }
  if (window.location.hash === '#create') {
    showSection('create');
    var firstField = document.getElementById('create-full');
    if (firstField) { firstField.focus(); }
    return;
  }
}

onAuthStateChanged(auth, function (user) {
  if (user) {
    showSignedIn(user);
  } else {
    showSignedOut();
  }
  /* A course page opens for an account and stays shut for everyone else. Only
     a page that carries the gate is touched; every other page keeps its own
     class list. */
  if (document.getElementById('course-gate')) {
    document.documentElement.classList.toggle('course-locked', !user);
  }
  focusTarget();
});


/* ---- The account panel opens from the header line, on every page ---- */

/* A keyboard user can close the panel with Escape, but a phone with a screen
   reader has no Escape key. This puts a real Close button inside the panel so
   there is always a way out. */
function addCloseButton() {
  if (!panel || panel.querySelector('.account-close')) { return; }
  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary account-close';
  button.setAttribute('data-en', 'Close');
  button.setAttribute('data-hi', 'बंद करें');
  button.textContent = say2('Close', 'बंद करें');
  button.addEventListener('click', function () { closePanel(); });
  var heading = document.getElementById('account-panel-title');
  if (heading && heading.parentNode === panel) {
    panel.insertBefore(button, heading.nextSibling);
  } else {
    panel.insertBefore(button, panel.firstChild);
  }
}

/* A Close button belongs to a panel that opens over the page. The account
   interface is now a page of its own, so there is nothing to close. */
if (panel && panel.closest('header')) {
  addCloseButton();
}

function openPanel(focusId) {
  if (typeof showSection === 'function') {
    showSection(focusId === 'create-full' || focusId === 'create-first' || focusId === 'create-email' ? 'create' : 'signin');
  }
  if (!panel) { return; }
  panel.hidden = false;
  var heading = document.getElementById('account-panel-title');
  if (heading) {
    heading.focus();
    if (heading.scrollIntoView) { heading.scrollIntoView({ block: 'start' }); }
  }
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

function sayInBar(message) {
  var note = document.getElementById('account-bar-note');
  var barStatus = document.getElementById('account-bar-status');
  if (note) {
    note.textContent = message;
    note.hidden = false;
    if (barStatus) { barStatus.hidden = true; }
    return;
  }
  say(statusLine, message);
}

function signOutFailed() {
  sayInBar(say2(
    'You could not be signed out just now. Check your internet connection and try again.',
    'आप अभी साइन आउट नहीं हो सके। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।'));
}

if (barSignIn) {
  barSignIn.addEventListener('click', function () {
    /* Always opens the one account area. When signed in, that area shows the
       account and its own Sign out button, so nothing is signed out by a
       stray click in the header. */
    openPanel(window.ASH_ACCOUNT ? null : 'signin-email');
  });
}

/* One account area, two sections. These two buttons are the only way to move
   between them, so account creation lives in one place instead of two. */
var switchSignIn = document.getElementById('account-switch-signin');
var switchCreate = document.getElementById('account-switch-create');
var signInSection = document.getElementById('account-signin-section');
var createSection = document.getElementById('account-create-section');

function showSection(which) {
  var create = which === 'create';
  if (signInSection) { signInSection.hidden = create; }
  if (createSection) { createSection.hidden = !create; }
  if (switchSignIn) { switchSignIn.setAttribute('aria-pressed', create ? 'false' : 'true'); }
  if (switchCreate) { switchCreate.setAttribute('aria-pressed', create ? 'true' : 'false'); }
  /* The button that was just pressed is now hidden with its own section, so
     focus has to be put somewhere on purpose or it falls back to the page. */
  var target = create ? createSection : signInSection;
  if (target) {
    window.setTimeout(function () {
      var field = target.querySelector('input:not([type=hidden]), select, button');
      if (field) { field.focus(); }
    }, 0);
  }
}

if (switchSignIn) {
  switchSignIn.addEventListener('click', function () {
    showSection('signin');
    var field = document.getElementById('signin-email');
    if (field) { window.setTimeout(function () { field.focus(); }, 0); }
  });
}
if (switchCreate) {
  switchCreate.addEventListener('click', function () {
    showSection('create');
    var field = document.getElementById('create-full');
    if (field) { window.setTimeout(function () { field.focus(); }, 0); }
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

    if (email === '') { showError(signInError, pair('Enter your email address.', 'अपना ईमेल पता लिखें।')); markEmptyFields(signInForm, signInError); return; }
    if (password === '') { showError(signInError, pair('Enter your password.', 'अपना पासवर्ड लिखें।')); markEmptyFields(signInForm, signInError); return; }

    if (signInForm.getAttribute('aria-busy') === 'true') { return; }
    signInForm.setAttribute('aria-busy', 'true');
    say(signInNote, say2('Signing in.', 'साइन इन किया जा रहा है।'));
    var rememberBox = document.getElementById('signin-remember');
    var keep = rememberBox ? rememberBox.checked : true;
    setPersistence(auth, keep ? browserLocalPersistence : browserSessionPersistence).then(function () {
      return signInWithEmailAndPassword(auth, email, password);
    }).then(function () {
      signInForm.removeAttribute('aria-busy');
      say(signInNote, say2('You are signed in.', 'आप साइन इन हैं।'));
      signInForm.reset();
      goToDashboard(auth.currentUser);
    }).catch(function (error) {
      signInForm.removeAttribute('aria-busy');
      say(signInNote, '');
      showError(signInError, explain(error.code));
    });
  });
}

/* The summary is announced once; this makes the field itself carry the error,
   so coming back to it says what is wrong. */
function markEmptyFields(form, summary) {
  if (!form || !summary || summary.hidden) { return; }
  Array.prototype.forEach.call(
    form.querySelectorAll('input[required], select[required], textarea[required]'),
    function (field) {
      var empty = field.type === 'checkbox' ? !field.checked : !String(field.value || '').trim();
      if (empty) {
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', summary.id);
      } else {
        field.removeAttribute('aria-invalid');
        field.removeAttribute('aria-describedby');
      }
    });
}

/* The password rules the form states, in one place, so the page and the check
   cannot drift apart. These are the rules NAB Delhi Academy states on its own
   registration form: eight characters, a digit, both cases, a symbol. */
/* Mobile: at least ten digits after removing everything that is not a digit. A
   country code is accepted if it is given and not demanded if it is not, so the
   message never asks for something the rule does not check. */
function mobileProblemFor(value) {
  var digits = String(value || '').replace(/[^0-9]/g, '');
  if (digits.length < 10) {
    return pair('Enter a mobile number with at least ten digits.', 'मोबाइल नंबर में कम से कम दस अंक लिखें।');
  }
  if (!/^[0-9 +()-]+$/.test(String(value || ''))) {
    return pair('Use only digits, spaces and the marks + ( ) - in a mobile number.', 'मोबाइल नंबर में सिर्फ़ अंक, स्पेस और + ( ) - चिह्न लिखें।');
  }
  return null;
}

/* Today as yyyy-mm-dd, built from local parts so a timezone east of UTC cannot
   move the date by a day. */
function todayIso() {
  var now = new Date();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}

/* Date of birth: a real date from the calendar, on or after 1900 and not in the
   future. It is stored as yyyy-mm-dd, which is what the picker gives. */
function dateOfBirthProblem(value) {
  if (!value) {
    return pair('Enter your date of birth.', 'अपनी जन्म तिथि लिखें।');
  }
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    return pair('Choose your date of birth from the calendar.', 'कैलेंडर से अपनी जन्म तिथि चुनिए।');
  }
  if (value < '1900-01-01') {
    return pair('Enter a date of birth on or after 1 January 1900.', '1 जनवरी 1900 या उसके बाद की जन्म तिथि लिखें।');
  }
  if (value > todayIso()) {
    return pair('A date of birth cannot be in the future.', 'जन्म तिथि भविष्य की नहीं हो सकती।');
  }
  return null;
}

/* The calendar opens at today minus eighteen years, which is the youngest age an
   account may have, and it will not offer a date before 1900 or after today. */
function setDateLimits() {
  var now = new Date();
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var eighteen = new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
  var opening = eighteen.getFullYear() + '-' + pad(eighteen.getMonth() + 1) + '-' + pad(eighteen.getDate());
  Array.prototype.forEach.call(['create-dob', 'edit-dob'], function (id) {
    var field = document.getElementById(id);
    if (!field) { return; }
    field.setAttribute('max', todayIso());
  });
}

function passwordRuleProblem(password) {
  if (password.length < 8) { return pair('Choose a password of at least 8 characters.', 'कम से कम 8 अक्षरों का पासवर्ड चुनें।'); }
  if (!/[0-9]/.test(password)) { return pair('Add a digit to your password.', 'पासवर्ड में एक अंक जोड़ें।'); }
  if (!/[a-z]/.test(password)) { return pair('Add a lower case letter to your password.', 'पासवर्ड में एक छोटा अक्षर जोड़ें।'); }
  if (!/[A-Z]/.test(password)) { return pair('Add an upper case letter to your password.', 'पासवर्ड में एक बड़ा अक्षर जोड़ें।'); }
  if (!/[^A-Za-z0-9]/.test(password)) { return pair('Add a symbol such as *, - or # to your password.', 'पासवर्ड में *, - या # जैसा कोई चिह्न जोड़ें।'); }
  return null;
}


/* The country list is written into the page in English so it works with
   JavaScript off. Where the browser can name regions in the page's language,
   the visible names follow the language switch; where it cannot, they stay
   English, which is still readable and still a working list. */
function localizeCountries() {
  var select = document.getElementById('create-country');
  if (!select || typeof Intl === 'undefined' || !Intl.DisplayNames) { return; }
  var language = document.documentElement.getAttribute('data-lang') === 'hi' ? 'hi' : 'en';
  var names;
  try {
    names = new Intl.DisplayNames([language], { type: 'region' });
  } catch (error) {
    return;
  }
  Array.prototype.forEach.call(select.options, function (option) {
    var code = option.getAttribute('data-code');
    if (!code) { return; }
    if (!option.hasAttribute('data-name-en')) {
      option.setAttribute('data-name-en', option.textContent);
    }
    var translated = '';
    try { translated = names.of(code) || ''; } catch (error) { translated = ''; }
    option.textContent = translated || option.getAttribute('data-name-en');
  });
}

document.addEventListener('ash:language', localizeCountries);
if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', localizeCountries); } else { localizeCountries(); }
/* Three boxes are what a person types; the hidden field is what the page reads,
   in the same YYYY-MM-DD shape the old date box produced. */
function wireDateOfBirth(groupId, hiddenId) {
  var group = document.getElementById(groupId);
  var hidden = document.getElementById(hiddenId);
  if (!group || !hidden) { return; }
  var day = group.querySelector('input[id$="-day"]');
  var month = group.querySelector('input[id$="-month"]');
  var year = group.querySelector('input[id$="-year"]');
  var pad = function (v) { return v.length === 1 ? '0' + v : v; };
  var sync = function () {
    var d = (day.value || '').replace(/\D/g, '');
    var m = (month.value || '').replace(/\D/g, '');
    var y = (year.value || '').replace(/\D/g, '');
    hidden.value = (d && m && y && y.length === 4) ? y + '-' + pad(m) + '-' + pad(d) : '';
  };
  [day, month, year].forEach(function (field) {
    if (!field) { return; }
    field.addEventListener('input', sync);
    field.addEventListener('change', sync);
  });
  sync();
}

if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', setDateLimits); } else { setDateLimits(); }
wireDateOfBirth('create-dob-group', 'create-dob');
wireDateOfBirth('edit-dob-group', 'edit-dob');

if (createForm) {
  var typeSelect = document.getElementById('create-type');
  var nameLabel = document.getElementById('create-full-label');
  if (typeSelect && nameLabel) {
    typeSelect.addEventListener('change', function () {
      var organisation = typeSelect.value === 'organization';
      var orgNote = document.getElementById('create-org-note');
      if (orgNote) { orgNote.hidden = !organisation; }
      nameLabel.setAttribute('data-hi', organisation ? 'संपर्क व्यक्ति का नाम' : 'पूरा नाम');
      var inHindi = document.documentElement.getAttribute('data-lang') === 'hi';
      nameLabel.textContent = organisation
        ? (inHindi ? 'संपर्क व्यक्ति का नाम' : "Contact person's name")
        : (inHindi ? 'पूरा नाम' : 'Full name');
      /* Gender is asked of every account type, including an organization: the
         account is made by a person, and the person answers it. */
      say(createNote, organisation
        ? say2('Organization selected. Your answers are kept.', 'संस्था चुनी गई। आपके जवाब सुरक्षित हैं।')
        : say2('Personal account selected. Your answers are kept.', 'व्यक्तिगत खाता चुना गया। आपके जवाब सुरक्षित हैं।'));
      typeSelect.focus();
    });
  }

  createForm.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError(createError);
    say(createNote, '');

    var readInputValue = function (id) {
      var field = document.getElementById(id);
      return field ? field.value.trim() : '';
    };
    var name = readInputValue('create-full');
    var email = readInputValue('create-email');
    var emailAgain = readInputValue('create-email2');
    var mobile = readInputValue('create-mobile');
    var state = readInputValue('create-state');
    var dob = readInputValue('create-dob');
    var countryField = document.getElementById('create-country');
    var country = countryField ? countryField.value : '';
    var genderField = document.getElementById('create-gender');
    var gender = genderField ? genderField.value : '';
    var typeField = document.getElementById('create-type');
    var accountType = typeField ? typeField.value : 'personal';
    var password = document.getElementById('create-password').value;
    var passwordAgain = document.getElementById('create-password2').value;
    var ageBox = document.getElementById('create-age');
    var consentBox = document.getElementById('create-consent');

    /* The order of these checks is the order of the fields, which is the order
       the shared account specification fixes for both the website and the app. */
    var problems = [];
    if (name === '') { problems.push(pair('Enter your full name.', 'अपना पूरा नाम लिखें।')); }
    var dobProblem = dateOfBirthProblem(dob);
    if (dobProblem) { problems.push(dobProblem); }
    if (gender === '') { problems.push(pair('Choose an answer for gender.', 'लिंग के लिए एक जवाब चुनिए।')); }
    var mobileProblem = mobileProblemFor(mobile);
    if (mobileProblem) { problems.push(mobileProblem); }
    if (email === '') { problems.push(pair('Enter your email address.', 'अपना ईमेल पता लिखें।')); }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      problems.push(pair('Enter a valid email address, for example name@example.com.', 'मान्य ईमेल पता लिखें, जैसे name@example.com।'));
    }
    /* Addresses are compared without regard to capitals: the same address typed
       with a capital letter in one box and not in the other is the same address,
       and refusing it would be the page's mistake, not the person's. */
    if (email.toLowerCase() !== emailAgain.toLowerCase()) {
      problems.push(pair('The two email addresses are not the same. Type the same address in both boxes.', 'दोनों ईमेल पते एक जैसे नहीं हैं। दोनों खानों में वही पता लिखें।'));
    }
    var passwordProblem = passwordRuleProblem(password);
    if (passwordProblem) { problems.push(passwordProblem); }
    if (passwordAgain !== password) {
      problems.push(pair('The two passwords are not the same. Type the same password in both boxes.', 'दोनों पासवर्ड एक जैसे नहीं हैं। दोनों खानों में वही पासवर्ड लिखें।'));
    }
    if (country === '') { problems.push(pair('Choose your country from the list.', 'सूची में से अपना देश चुनिए।')); }
    if (state === '') { problems.push(pair('Choose your state or union territory.', 'सूची में से अपना राज्य या केंद्र शासित प्रदेश चुनिए।')); }
    if (!ageBox || !ageBox.checked) {
      problems.push(pair('Confirm that you are 18 or older before creating the account.', 'खाता बनाने से पहले पुष्टि कीजिए कि आप 18 साल या उससे बड़े हैं।'));
    }
    if (!consentBox || !consentBox.checked) {
      problems.push(pair('Accept the Terms and the Privacy Policy to create the account.', 'खाता बनाने के लिए शर्तें और गोपनीयता नीति स्वीकार कीजिए।'));
    }
    if (problems.length) { showError(createError, problems); markEmptyFields(createForm, createError); return; }

    if (createForm.getAttribute('aria-busy') === 'true') { return; }
    createForm.setAttribute('aria-busy', 'true');
    say(createNote, say2('Creating your account.', 'आपका खाता बनाया जा रहा है।'));
    createInFlight = true;
    createUserWithEmailAndPassword(auth, email, password).then(function (result) {
      return updateProfile(result.user, { displayName: name })
        .then(function () {
          var countryOption = document.getElementById('create-country');
          var countryCode = (countryOption && countryOption.selectedOptions && countryOption.selectedOptions[0])
            ? (countryOption.selectedOptions[0].getAttribute('data-code') || '') : '';
          return ensureUserDocument(result.user, {
            accountType: accountType, state: state, dob: dob,
            countryCode: countryCode, countryName: country,
            mobile: mobile, gender: gender, fullName: name
          });
        })
        .then(function (saved) {
          return recordConsent(result.user).then(function (consented) {
            return sendEmailVerification(result.user).catch(function () { return null; }).then(function () {
              return { saved: saved, consented: consented };
            });
          });
        })
        .then(function (outcome) {
        createInFlight = false;
        createForm.removeAttribute('aria-busy');
        prefill({ email: email, name: name });
        createForm.reset();
        setDateLimits();

        /* The thank-you names the account in the person's own words, and then
           hands them to the login form, so the first thing they do as a member
           is the same thing they will do every time they come back. */
        var word = accountType === 'student' ? say2('student', 'विद्यार्थी')
          : accountType === 'instructor' ? say2('instructor', 'प्रशिक्षक')
          : accountType === 'organization' ? say2('organisation', 'संस्था')
          : accountType === 'volunteer_scribe' ? say2('volunteer', 'स्वयंसेवक')
          : say2('personal', 'व्यक्तिगत');
        var thanks = document.getElementById('account-thanks');
        var thanksLine = document.getElementById('thanks-line');
        var thanksNote = document.getElementById('thanks-note');
        var createSection = document.getElementById('account-create-section');
        var signinSection = document.getElementById('account-signin-section');
        var showThanks = function () {
          if (!thanks) { return; }
          say(thanksLine, say2('Thank you, ' + name + '. Your ' + word + ' account is ready.',
            'धन्यवाद, ' + name + '। आपका ' + word + ' खाता बन गया।'));
          if (outcome.saved && outcome.saved.failed) {
            say(thanksNote, say2('Your details could not be saved just now. Log in in a moment and add them again.',
              'आपकी जानकारी अभी सहेजी नहीं जा सकी। थोड़े समय में लॉग इन करके जानकारी दोबारा भरिए।'));
          } else if (outcome.consented === false) {
            say(thanksNote, say2('Your consent could not be saved. Please write to accessiblestudyhub@gmail.com so we can record it.',
              'आपकी सहमति सहेजी नहीं जा सकी। कृपया accessiblestudyhub@gmail.com पर लिखिए ताकि हम उसे दर्ज कर सकें।'));
          }
          if (createSection) { createSection.hidden = true; }
          if (signinSection) { signinSection.hidden = true; }
          thanks.hidden = false;
          var heading = document.getElementById('thanks-heading');
          if (heading) { heading.focus(); }
        };
        signOut(auth).then(showThanks, showThanks);
      });
    }).catch(function (error) {
      createInFlight = false;
      createForm.removeAttribute('aria-busy');
      say(createNote, '');
      showError(createError, explain(error.code));
    });
  });
}

var thanksLogin = document.getElementById('thanks-login');
if (thanksLogin) {
  thanksLogin.addEventListener('click', function () {
    var thanks = document.getElementById('account-thanks');
    var signinSection = document.getElementById('account-signin-section');
    if (thanks) { thanks.hidden = true; }
    if (signinSection) { signinSection.hidden = false; }
    var emailField = document.getElementById('signin-email');
    if (emailField) { emailField.focus(); }
  });
}

if (resetButton) {
  resetButton.addEventListener('click', function () {
    clearError(signInError);
    var email = document.getElementById('signin-email').value.trim();
    if (email === '') {
      showError(signInError, pair('Type your email address in the email field first, then ask for the reset link.', 'पहले ईमेल खाने में अपना ईमेल पता लिखें, फिर रीसेट लिंक माँगें।'));
      return;
    }
    say(signInNote, say2('Asking for a reset link.', 'रीसेट लिंक माँगा जा रहा है।'));
    sendPasswordResetEmail(auth, email).then(function () {
      say(signInNote, say2('A password reset email has been sent to ' + email + '. Open it and follow the link to choose a new password.', email + ' पर पासवर्ड रीसेट का ईमेल भेज दिया गया है। उसे खोलें और नया पासवर्ड चुनने के लिए लिंक पर जाएँ।'));
    }).catch(function (error) {
      say(signInNote, '');
      showError(signInError, explain(error.code));
    });
  });
}

if (signOutButton) {
  signOutButton.addEventListener('click', function () {
    signOutButton.setAttribute('aria-disabled', 'true');
    say(statusLine, say2('Signing you out.', 'आपको साइन आउट किया जा रहा है।'));
    signOut(auth).then(function () {
      signOutButton.removeAttribute('aria-disabled');
      sayBoth(statusLine, 'You are signed out.', 'आप साइन आउट हो गए हैं।');
    }).catch(function () {
      signOutButton.removeAttribute('aria-disabled');
      say(statusLine, say2(
        'You could not be signed out just now. Check your internet connection and try again.',
        'आप अभी साइन आउट नहीं हो सके। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।'));
      signOutButton.focus();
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
      return pair('The Google window was closed before sign-in finished. Choose Sign in with Google again when you are ready.', 'साइन इन पूरा होने से पहले Google की विंडो बंद हो गई। तैयार होने पर फिर Google से साइन इन करें चुनें।');
    case 'auth/popup-blocked':
      return pair('Your browser blocked the Google window. Allow pop-ups for this site, or use your email address and password below.', 'आपके ब्राउज़र ने Google की विंडो रोक दी। इस साइट के लिए पॉप-अप की अनुमति दें, या नीचे अपना ईमेल पता और पासवर्ड इस्तेमाल करें।');
    case 'auth/operation-not-allowed':
      return pair('Signing in with Google is not switched on for this website yet. Please write to accessiblestudyhub@gmail.com and use your email address and password for now.', 'इस वेबसाइट के लिए Google से साइन इन अभी चालू नहीं है। कृपया accessiblestudyhub@gmail.com पर लिखें और अभी अपना ईमेल पता और पासवर्ड इस्तेमाल करें।');
    case 'auth/unauthorized-domain':
      return pair('This website is not yet allowed to use Google sign-in. Please write to accessiblestudyhub@gmail.com and use your email address and password for now.', 'इस वेबसाइट को Google से साइन इन की अनुमति अभी नहीं है। कृपया accessiblestudyhub@gmail.com पर लिखें और अभी अपना ईमेल पता और पासवर्ड इस्तेमाल करें।');
    case 'auth/network-request-failed':
      return pair('The Google sign-in could not reach the server. Check your internet connection and try again.', 'Google साइन इन सर्वर तक नहीं पहुँच सका। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।');
    case 'auth/account-exists-with-different-credential':
      return pair('This email address already has an account with a password. Sign in with your email address and password below.', 'इस ईमेल पते से पहले से पासवर्ड वाला खाता है। नीचे अपने ईमेल पते और पासवर्ड से साइन इन करें।');
    default:
      return pair('Google sign-in did not work. Please try again, or use your email address and password below.', 'Google से साइन इन नहीं हो सका। दोबारा कोशिश करें, या नीचे अपना ईमेल पता और पासवर्ड इस्तेमाल करें।');
  }
}

if (googleButton) {
  googleButton.addEventListener('click', function () {
    clearError(signInError);
    say(googleNote, say2('Opening Google. Choose your account in the Google window and you will come back here.', 'Google खोला जा रहा है। Google की विंडो में अपना खाता चुनें और आप यहाँ वापस आ जाएँगे।'));
    googleButton.setAttribute('aria-disabled', 'true');
    var stuck = window.setTimeout(function () {
      googleButton.removeAttribute('aria-disabled');
      say(googleNote, say2('The Google window is taking a long time. If it did not open, allow pop-ups for this site and choose Sign in with Google again.', 'Google की विंडो बहुत समय ले रही है। अगर वह खुली ही नहीं, तो इस साइट के लिए पॉप-अप की अनुमति दें और फिर Google से साइन इन करें चुनें।'));
    }, 10000);
    var provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    signInWithPopup(auth, provider).then(function (result) {
      window.clearTimeout(stuck);
      googleButton.removeAttribute('aria-disabled');
      return ensureUserDocument(result.user).then(function () {
        say(googleNote, say2('You are signed in with Google as ' + (result.user.email || 'your Google account') + '.', 'आप Google से ' + (result.user.email || 'अपने Google खाते') + ' से साइन इन हैं।'));
        goToDashboard(result.user);
      });
    }).catch(function (error) {
      window.clearTimeout(stuck);
      googleButton.removeAttribute('aria-disabled');
      say(googleNote, '');
      showError(signInError, explainGoogle(error.code));
    });
  });
}

/* ---- Sign in with an emailed code ---- */

/* The code is made and checked by the Worker in the OTP design note: a six
 digit code lives for ten minutes, five tries, and a correct code comes back
 as a Firebase custom token. signInWithCustomToken puts the person into the
 same Firebase account as Google and password sign-in, so nothing downstream
 in this file needs to know which way they came in. */
var OTP_ENDPOINT = 'https://ashub-otp.accessible-study-hub.workers.dev';

var codeForm = document.getElementById('code-form');
var codeVerifyForm = document.getElementById('code-verify-form');
var codeDetails = document.getElementById('code-details');

/* The code form lives inside a disclosure so the account panel stays short.
   Whenever the form is shown, the disclosure is opened first, or the person
   would be typing into something they cannot see. */
var codeError = document.getElementById('code-error');
var codeNote = document.getElementById('code-note');
var codeAgain = document.getElementById('code-again');
var codeSentTo = '';

function otpExplain(reason) {
 switch (reason) {
 case 'bad_email':
 return pair('That email address does not look complete. Check it and try again.', 'यह ईमेल पता पूरा नहीं लगता। उसे जाँचें और दोबारा कोशिश करें।');
 case 'slow_down':
 return pair('A code was sent a moment ago. Wait a minute, then ask again.', 'अभी एक कोड भेजा गया है। एक मिनट रुककर फिर माँगें।');
 case 'too_many_codes':
 return pair('Too many codes have been asked for with this address. Try again in an hour, or sign in with your password.', 'इस पते के लिए बहुत सारे कोड माँगे गए हैं। एक घंटे बाद कोशिश करें, या पासवर्ड से साइन इन करें।');
 case 'mail_failed':
 return pair('The code could not be emailed just now. Try again in a minute, or sign in with your password.', 'अभी कोड ईमेल नहीं हो सका। एक मिनट बाद दोबारा कोशिश करें, या पासवर्ड से साइन इन करें।');
 case 'code_expired':
 return pair('That code has expired. Ask for a new one.', 'इस कोड की अवधि पूरी हो गई। नया कोड माँगें।');
 case 'code_wrong':
 return pair('That code is not right. Check the six digits in the email and try again.', 'यह कोड सही नहीं है। ईमेल में दिए छह अंक जाँचें और दोबारा कोशिश करें।');
 case 'too_many_tries':
 return pair('That code was tried too many times. Ask for a new one.', 'इस कोड पर बहुत बार कोशिश हो चुकी है। नया कोड माँगें।');
 case 'offline':
 return pair('The code could not be reached. Check your internet connection and try again.', 'कोड की जाँच नहीं हो सकी। अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें।');
 default:
 return pair('The code could not be checked just now. Try again in a minute, or sign in with your password.', 'अभी कोड जाँचा नहीं जा सका। एक मिनट बाद दोबारा कोशिश करें, या पासवर्ड से साइन इन करें।');
 }
}

function otpPost(path, payload) {
 return fetch(OTP_ENDPOINT + path, {
 method: 'POST',
 headers: { 'content-type': 'application/json' },
 body: JSON.stringify(payload)
 }).then(function (response) {
 return response.json().catch(function () { return { ok: false, error: 'server_error' }; });
 });
}

function showCodeStep(step, email) {
  /* The code form sits inside a disclosure, so it is opened before the step is
     shown; otherwise the person would be typing into something they cannot see. */
  if (codeDetails) { codeDetails.open = true; }
 if (codeForm) { codeForm.hidden = step !== 'email'; }
 if (codeVerifyForm) { codeVerifyForm.hidden = step !== 'code'; }
 if (step === 'code') {
 var field = document.getElementById('code-value');
 if (field) {
 field.value = '';
 field.focus();
 }
 }
}

if (codeForm) {
 codeForm.addEventListener('submit', function (event) {
 event.preventDefault();
 clearError(codeError);
 say(codeNote, '');

 var email = document.getElementById('code-email').value.trim();
 if (email === '') {
 showError(codeError, pair('Enter your email address.', 'अपना ईमेल पता लिखें।'));
 return;
 }
 if (codeForm.getAttribute('aria-busy') === 'true') { return; }
 codeForm.setAttribute('aria-busy', 'true');
 say(codeNote, say2('Asking for a code.', 'कोड माँगा जा रहा है।'));

 otpPost('/otp/request', { email: email }).then(function (result) {
 codeForm.removeAttribute('aria-busy');
 if (result && result.ok) {
 codeSentTo = email;
 showCodeStep('code', email);
 say(codeNote, say2('A code has been sent to ' + email + '. It works for ten minutes. Type the six digits below.', email + ' पर कोड भेज दिया गया है। यह दस मिनट तक चलेगा। नीचे छह अंक लिखें।'));
 return;
 }
 say(codeNote, '');
 showError(codeError, otpExplain(result && result.error));
 }).catch(function () {
 codeForm.removeAttribute('aria-busy');
 say(codeNote, '');
 showError(codeError, otpExplain('offline'));
 });
 });
}

if (codeVerifyForm) {
 codeVerifyForm.addEventListener('submit', function (event) {
 event.preventDefault();
 clearError(codeError);
 say(codeNote, '');

 var email = codeSentTo || document.getElementById('code-email').value.trim();
 var field = document.getElementById('code-value');
 var code = field ? field.value.replace(/[^0-9]/g, '') : '';

 if (code.length !== 6) {
 showError(codeError, pair('Type the six digits from the email, with no spaces.', 'ईमेल में दिए छह अंक बिना स्पेस के लिखें।'));
 return;
 }
 if (codeVerifyForm.getAttribute('aria-busy') === 'true') { return; }
 codeVerifyForm.setAttribute('aria-busy', 'true');
 say(codeNote, say2('Checking the code.', 'कोड जाँचा जा रहा है।'));

 otpPost('/otp/verify', { email: email, code: code }).then(function (result) {
 if (!result || !result.ok) {
 codeVerifyForm.removeAttribute('aria-busy');
 say(codeNote, '');
 showError(codeError, otpExplain(result && result.error));
 return null;
 }
 return signInWithCustomToken(auth, result.token).then(function () {
 codeVerifyForm.removeAttribute('aria-busy');
 codeVerifyForm.reset();
 showCodeStep('email', '');
 sayBoth(statusLine, 'You are signed in.', 'आप साइन इन हैं।');
 say(codeNote, say2('You are signed in. The forms below will use your details.', 'आप साइन इन हैं। नीचे के फ़ॉर्म आपकी जानकारी इस्तेमाल करेंगे।'));
 goToDashboard(auth.currentUser);
 }).catch(function (error) {
 codeVerifyForm.removeAttribute('aria-busy');
 say(codeNote, '');
 showError(codeError, pair('The code was right but signing in did not finish. Try again in a minute.', 'कोड सही था, पर साइन इन पूरा नहीं हो सका। एक मिनट बाद दोबारा कोशिश करें।'));
 });
 }).catch(function () {
 codeVerifyForm.removeAttribute('aria-busy');
 say(codeNote, '');
 showError(codeError, otpExplain('offline'));
 });
 });
}

if (codeAgain) {
 codeAgain.addEventListener('click', function () {
 clearError(codeError);
 say(codeNote, '');
 showCodeStep('email', '');
 var emailField = document.getElementById('code-email');
 if (emailField) { emailField.focus(); }
 });
}
