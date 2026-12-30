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

/* Every word this file puts on the page carries both languages, so the
   language switch keeps working after the form has been drawn. */
function sayBoth(element, english, hindiText) {
  element.setAttribute('data-en', english);
  element.setAttribute('data-hi', hindiText);
  element.textContent = hindi() ? hindiText : english;
  return element;
}

/* An id is built from names an admin typed. Anything that is not safe in an id
   becomes a dash, so aria-describedby and label/for still point at something. */
function safeId(part) {
  var raw = (part === undefined || part === null) ? '' : String(part);
  return raw.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'field';
}

function sayStatus(textEn, textHi) {
  if (!statusEl) { return; }
  sayBoth(statusEl, textEn, textHi);
}

/* Finds a field's control by its stored key, without building a CSS selector
   out of the key: a key containing a quote or a bracket would break one. */
function fieldControl(form, key) {
  var inputs = form.querySelectorAll('[data-field-key]');
  for (var i = 0; i < inputs.length; i++) {
    if (inputs[i].getAttribute('data-field-key') === key) { return inputs[i]; }
  }
  return null;
}

function showFieldError(input, error, label) {
  if (!error) { return; }
  sayBoth(error, 'Error: Enter ' + (label || 'this'), 'गलती: ' + (label || 'यह') + ' भरें');
  error.hidden = false;
  if (!input) { return; }
  input.setAttribute('aria-invalid', 'true');
  var ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (error.id && ids.indexOf(error.id) === -1) { ids.push(error.id); }
  if (ids.length) { input.setAttribute('aria-describedby', ids.join(' ')); }
}

function clearFieldError(input, error) {
  if (error) { error.hidden = true; error.textContent = ''; }
  if (!input) { return; }
  input.removeAttribute('aria-invalid');
  var ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (error && error.id) { ids = ids.filter(function (id) { return id !== error.id; }); }
  if (ids.length) { input.setAttribute('aria-describedby', ids.join(' ')); }
  else { input.removeAttribute('aria-describedby'); }
}

function controlFor(def, field, index) {
  var id = 'field-' + safeId(def.id) + '-' + safeId(field.key) + (index ? '-' + index : '');
  var label = make('label');
  label.appendChild(sayBoth(make('span'), field.labelEn || field.key || '',
    field.labelHi || field.labelEn || field.key || ''));
  label.setAttribute('for', id);
  if (field.required) {
    label.appendChild(sayBoth(make('span', 'required-mark'), ' (required)', ' (आवश्यक)'));
  }

  var input;
  var type = field.type || 'text';
  if (type === 'longtext') {
    input = make('textarea');
    input.rows = 4;
  } else if (type === 'choice') {
    input = make('select');
    var first = sayBoth(make('option'), 'Choose one', 'एक चुनें');
    first.value = '';
    input.appendChild(first);
    (field.options || []).forEach(function (option) {
      var item = sayBoth(make('option'), option.labelEn || option.value || '',
        option.labelHi || option.labelEn || option.value || '');
      item.value = option.value;
      input.appendChild(item);
    });
  } else if (type === 'yesno') {
    input = make('select');
    var blank = sayBoth(make('option'), 'Choose one', 'एक चुनें');
    blank.value = '';
    input.appendChild(blank);
    [['yes', 'Yes', 'हाँ'], ['no', 'No', 'नहीं']].forEach(function (pair) {
      var item = sayBoth(make('option'), pair[1], pair[2]);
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
    var hint = sayBoth(make('span', 'hint'), field.helpEn || '', field.helpHi || field.helpEn || '');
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

  var title = sayBoth(make('h2'), data.titleEn || '', data.titleHi || data.titleEn || '');
  form.appendChild(title);
  var desc = hindi() ? (data.descHi || '') : (data.descEn || '');
  if (desc) { form.appendChild(sayBoth(make('p', 'lead'), data.descEn || '', data.descHi || data.descEn || '')); }

  var summary = make('p', 'error-summary', '');
  summary.setAttribute('role', 'alert');
  summary.setAttribute('tabindex', '-1');
  summary.hidden = true;
  form.appendChild(summary);

  (data.fields || []).forEach(function (field, index) {
    form.appendChild(controlFor(def, field, index));
  });

  form.appendChild(sayBoth(make('p'),
    'If you are signed in, this goes straight to your account. If you are not, your email app opens with your answers written and you press Send there.',
    'अगर आप साइन इन हैं तो यह सीधे आपके खाते में जाता है। अगर नहीं हैं, तो आपका ईमेल ऐप आपके जवाबों के साथ खुलेगा और आप वहाँ भेजें दबाएँ।'));

  var submit = sayBoth(make('button'), 'Send this form', 'यह फ़ॉर्म भेजें');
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
    var input = fieldControl(form, field.key);
    if (!input) { return; }
    var value = (input.value || '').trim();
    var error = input.id ? document.getElementById(input.id + '-error') : null;
    if (field.required && value === '') {
      missing.push({ input: input, error: error, label: field.labelEn || field.key || '', labelHi: field.labelHi || field.labelEn || field.key || '' });
    } else {
      clearFieldError(input, error);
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
      showFieldError(item.input, item.error, item.label);
      if (item.error) { item.error.setAttribute('data-hi', 'गलती: ' + (item.labelHi || 'यह') + ' भरें'); }
    });
    var heading = sayBoth(make('h3'), 'There is a problem', 'एक समस्या है');
    var paragraph = sayBoth(make('p'), 'Fill in the fields marked required, then send again.',
      'आवश्यक खाने भरें, फिर दोबारा भेजें।');
    summary.textContent = '';
    summary.appendChild(heading);
    summary.appendChild(paragraph);
    summary.hidden = false;
    /* Focus stays on the summary: the message is read out from there, and one
       Tab reaches the first field. Moving focus again would cut it off. */
    summary.focus();
    return;
  }

  var answers = collected.answers;
  var name = answers.name || '';
  var phone = answers.phone || '';
  var email = answers.email || '';

  if (signedInUser) {
    setBusy(true);
    sayBoth(formStatus, 'Sending.', 'भेजा जा रहा है।');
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
      sayBoth(formStatus, 'Your form has been sent. The team will see it.', 'आपका फ़ॉर्म भेज दिया गया है। टीम उसे देखेगी।');
      form.reset();
    }).catch(function (error) {
      setBusy(false);
      sayBoth(formStatus, 'The form could not be sent. Please try again, or write to ' + EMAIL + '.',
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
    sayBoth(formStatus, 'Your answers are too long to open in an email app. Please email ' + EMAIL + ' and paste them there. Nothing you typed is lost.',
      'आपके जवाब इतने लंबे हैं कि ईमेल ऐप में नहीं खुल सकते। कृपया ' + EMAIL + ' पर ईमेल करें और उन्हें वहाँ चिपकाएँ। आपने जो लिखा है वह कहीं नहीं गया।');
    return;
  }
  window.location.href = href;
  sayBoth(formStatus, 'Your email app is opening with your answers written. Press Send there.', 'आपका ईमेल ऐप आपके जवाबों के साथ खुल रहा है। वहाँ भेजें दबाएँ।');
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
