/* Forms that an admin creates in the app and publishes here.
   One definition in form_defs, one page on the website, one submission in
   form_submissions. If no form is open, the page says so plainly: nothing is
   invented, and no empty list is shown when a read is refused. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

var EMAIL = 'accessiblestudyhub@gmail.com';
var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var auth = getAuth(app);
var store = null;

function firestore() {
  if (!store) {
    store = import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
      .then(function (mod) { return { mod: mod, db: mod.getFirestore(app) }; });
  }
  return store;
}
var signedInUser = null;
onAuthStateChanged(auth, function (user) { signedInUser = user; });

var slot = document.getElementById('form-slot');
var statusEl = document.getElementById('form-slot-status');

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}

function t(en, hi) {
  return hindi() ? hi : en;
}

function make(tag, className, text) {
  var element = document.createElement(tag);
  if (className) { element.className = className; }
  if (text !== undefined) { element.textContent = text; }
  return element;
}

function sayStatus(textEn, textHi) {
  if (!statusEl) { return; }
  statusEl.textContent = t(textEn, textHi);
  statusEl.setAttribute('data-en', textEn);
  statusEl.setAttribute('data-hi', textHi);
}

function controlFor(def, field, index) {
  var id = 'field-' + def.id + '-' + field.key;
  var label = make('label', null, hindi() ? (field.labelHi || field.labelEn) : field.labelEn);
  label.setAttribute('for', id);
  if (field.required) {
    var mark = make('span', 'required-mark', t(' (required)', ' (आवश्यक)'));
    label.appendChild(mark);
  }

  var input;
  var type = field.type || 'text';
  if (type === 'longtext') {
    input = make('textarea');
    input.rows = 4;
  } else if (type === 'choice') {
    input = make('select');
    var first = make('option', null, t('Choose one', 'एक चुनें'));
    first.value = '';
    input.appendChild(first);
    (field.options || []).forEach(function (option) {
      var item = make('option', null, hindi() ? (option.labelHi || option.labelEn) : option.labelEn);
      item.value = option.value;
      input.appendChild(item);
    });
  } else if (type === 'yesno') {
    input = make('select');
    var blank = make('option', null, t('Choose one', 'एक चुनें'));
    blank.value = '';
    input.appendChild(blank);
    [['yes', t('Yes', 'हाँ')], ['no', t('No', 'नहीं')]].forEach(function (pair) {
      var item = make('option', null, pair[1]);
      item.value = pair[0];
      input.appendChild(item);
    });
  } else {
    input = make('input');
    input.type = (type === 'number') ? 'text' : (type === 'phone' ? 'tel' : (type === 'email' ? 'email' : (type === 'date' ? 'date' : 'text')));
    if (type === 'phone') { input.autocomplete = 'tel'; }
    if (type === 'email') { input.autocomplete = 'email'; input.spellcheck = false; }
    if (type === 'text') { input.autocomplete = 'off'; }
  }
  input.id = id;
  input.name = field.key;
  input.setAttribute('data-field-key', field.key);
  input.setAttribute('data-label-en', field.labelEn || field.key);
  input.setAttribute('data-label-hi', field.labelHi || field.labelEn || field.key);
  if (field.required) { input.setAttribute('data-required', 'yes'); }

  var wrap = make('div', 'form-field');
  wrap.appendChild(label);
  wrap.appendChild(input);

  var helpText = hindi() ? (field.helpHi || '') : (field.helpEn || '');
  if (helpText) {
    var hint = make('span', 'hint', helpText);
    hint.id = id + '-hint';
    input.setAttribute('aria-describedby', hint.id);
    wrap.appendChild(hint);
  }
  var error = make('span', 'field-error', '');
  error.id = id + '-error';
  error.hidden = true;
  wrap.appendChild(error);
  return wrap;
}

function renderForm(def) {
  var data = def.data;
  var form = make('form', 'mailto-form form-def');
  form.setAttribute('novalidate', 'novalidate');
  form.setAttribute('data-form-id', def.id);

  var title = make('h2', null, hindi() ? (data.titleHi || data.titleEn) : data.titleEn);
  form.appendChild(title);
  var desc = hindi() ? (data.descHi || '') : (data.descEn || '');
  if (desc) { form.appendChild(make('p', 'lead', desc)); }

  var summary = make('p', 'error-summary', '');
  summary.setAttribute('role', 'alert');
  summary.setAttribute('tabindex', '-1');
  summary.hidden = true;
  form.appendChild(summary);

  (data.fields || []).forEach(function (field, index) {
    form.appendChild(controlFor(def, field, index));
  });

  var note = make('p', null, t('If you are signed in, this goes straight to your account. If you are not, your email app opens with your answers written and you press Send there.',
    'अगर आप साइन इन हैं तो यह सीधे आपके खाते में जाता है। अगर नहीं हैं, तो आपका ईमेल ऐप आपके जवाबों के साथ खुलेगा और आप वहाँ भेजें दबाएँ।'));
  form.appendChild(note);

  var submit = make('button', null, t('Send this form', 'यह फ़ॉर्म भेजें'));
  submit.type = 'submit';
  var submitRow = make('p');
  submitRow.appendChild(submit);
  form.appendChild(submitRow);

  var formStatus = make('p', 'form-status', '');
  formStatus.setAttribute('role', 'status');
  form.appendChild(formStatus);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    submitForm(def, form, summary, formStatus);
  });

  return form;
}

function collect(def, form) {
  var answers = {};
  var missing = [];
  (def.data.fields || []).forEach(function (field) {
    var input = form.querySelector('[data-field-key="' + field.key + '"]');
    if (!input) { return; }
    var value = (input.value || '').trim();
    var error = document.getElementById(input.id + '-error');
    if (field.required && value === '') {
      missing.push({ input: input, error: error, label: hindi() ? (field.labelHi || field.labelEn) : field.labelEn });
    } else if (error) {
      error.hidden = true;
      error.textContent = '';
    }
    answers[field.key] = value;
  });
  return { answers: answers, missing: missing };
}

function submitForm(def, form, summary, formStatus) {
  if (form.getAttribute('aria-busy') === 'true') { return; }
  var submitButton = form.querySelector('button[type="submit"]');
  var setBusy = function (value) {
    if (value) { form.setAttribute('aria-busy', 'true'); } else { form.removeAttribute('aria-busy'); }
    if (submitButton) {
      if (value) { submitButton.setAttribute('aria-disabled', 'true'); } else { submitButton.removeAttribute('aria-disabled'); }
    }
  };
  var collected = collect(def, form);
  summary.textContent = '';
  summary.hidden = true;

  if (collected.missing.length > 0) {
    collected.missing.forEach(function (item) {
      if (item.error) {
        item.error.textContent = t('Enter ' + (item.label || 'this'), (item.label || 'यह') + ' भरें');
        item.error.hidden = false;
      }
    });
    var heading = make('h3', null, t('There is a problem', 'एक समस्या है'));
    var paragraph = make('p', null, t('Fill in the fields marked required, then send again.', 'आवश्यक खाने भरें, फिर दोबारा भेजें।'));
    summary.appendChild(heading);
    summary.appendChild(paragraph);
    summary.hidden = false;
    summary.focus();
    collected.missing[0].input.focus();
    return;
  }

  var answers = collected.answers;
  var name = answers.name || '';
  var phone = answers.phone || '';
  var email = answers.email || '';

  if (signedInUser) {
    setBusy(true);
    formStatus.textContent = t('Sending.', 'भेजा जा रहा है।');
    var record = {
      formId: def.id,
      formVersion: def.data.version === undefined ? 1 : def.data.version,
      formTitleEn: def.data.titleEn || '',
      formTitleHi: def.data.titleHi || '',
      uid: signedInUser.uid,
      name: name,
      phone: phone,
      email: email,
      answers: answers,
      source: 'web'
    };
    firestore().then(function (s) {
      record.submittedAt = s.mod.serverTimestamp();
      return s.mod.addDoc(s.mod.collection(s.db, 'form_submissions'), record);
    }).then(function () {
      setBusy(false);
      formStatus.textContent = t('Your form has been sent. The team will see it.', 'आपका फ़ॉर्म भेज दिया गया है। टीम उसे देखेगी।');
      form.reset();
    }).catch(function (error) {
      setBusy(false);
      formStatus.textContent = t('The form could not be sent. Please try again, or write to ' + EMAIL + '.',
        'फ़ॉर्म नहीं भेजा जा सका। दोबारा कोशिश करें, या ' + EMAIL + ' पर लिखें।');
    });
    return;
  }

  var lines = [];
  (def.data.fields || []).forEach(function (field) {
    var value = answers[field.key];
    if (value) { lines.push((field.labelEn || field.key) + ': ' + value); }
  });
  var body = lines.join('\n');
  var subject = def.data.titleEn || 'Registration';
  var href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  if (href.length > 1800) {
    formStatus.textContent = t('Your answers are too long to open in an email app. Please email ' + EMAIL + ' and paste them there. Nothing you typed is lost.',
      'आपके जवाब इतने लंबे हैं कि ईमेल ऐप में नहीं खुल सकते। कृपया ' + EMAIL + ' पर ईमेल करें और उन्हें वहाँ चिपकाएँ। आपने जो लिखा है वह कहीं नहीं गया।');
    return;
  }
  window.location.href = href;
  formStatus.textContent = t('Your email app is opening with your answers written. Press Send there.', 'आपका ईमेल ऐप आपके जवाबों के साथ खुल रहा है। वहाँ भेजें दबाएँ।');
}

function showFallback() {
  var fallbackId = slot.getAttribute('data-fallback');
  if (fallbackId) {
    var fallback = document.getElementById(fallbackId);
    if (fallback) {
      fallback.hidden = false;
      if (statusEl) { statusEl.textContent = ''; }
      return true;
    }
  }
  return false;
}

if (slot) {
  var kind = slot.getAttribute('data-form-kind');
  var settled = false;
  var timer = window.setTimeout(function () {
    if (settled) { return; }
    settled = true;
    if (showFallback()) { return; }
    sayStatus('The list of workshops could not be read just now. Please try again in a few minutes, or write to ' + EMAIL + '.',
      'वर्कशॉप की सूची अभी पढ़ी नहीं जा सकी। कुछ मिनट बाद दोबारा कोशिश करें, या ' + EMAIL + ' पर लिखें।');
  }, 8000);
  firestore().then(function (s) {
    return s.mod.getDocs(s.mod.collection(s.db, 'form_defs')).then(function (snapshot) {
    settled = true;
    window.clearTimeout(timer);
    var defs = [];
    snapshot.forEach(function (item) {
      var data = item.data() || {};
      if (data.kind === kind && data.open === true) {
        defs.push({ id: item.id, data: data });
      }
    });
    if (defs.length === 0) {
      if (showFallback()) { return; }
      sayStatus('No workshop is open for registration yet. When one is open it will appear on this page, with its own form.',
        'अभी कोई वर्कशॉप रजिस्ट्र्रेशन के लिए खुली नहीं है। जब कोई खुलेगी तो उसका फ़ॉर्म इसी पेज पर दिखेगा।');
      return;
    }
    if (statusEl) { statusEl.textContent = ''; }
      defs.forEach(function (def) {
        slot.appendChild(renderForm(def));
      });
    });
  }).catch(function () {
    settled = true;
    window.clearTimeout(timer);
    if (showFallback()) { return; }
    sayStatus('The list of workshops could not be read just now. Please try again in a few minutes, or write to ' + EMAIL + '.',
      'वर्कशॉप की सूची अभी पढ़ी नहीं जा सकी। कुछ मिनट बाद दोबारा कोशिश करें, या ' + EMAIL + ' पर लिखें।');
  });
}
