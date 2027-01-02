/* The contact form. One document per message, written to the same Firebase
   project the website and the app already share. If it cannot write, the page
   says so and gives the email address instead of losing the message. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

function say2(english, hindi) {
  return document.documentElement.getAttribute('data-lang') === 'hi' ? hindi : english;
}

var form = document.getElementById('contact-form');
if (form) {
  var errorBox = document.getElementById('contact-error');
  var statusLine = document.getElementById('contact-status');
  var sentBox = document.getElementById('contact-sent');
  var sentLine = document.getElementById('contact-sent-line');
  var sentTitle = document.getElementById('contact-sent-title');
  var again = document.getElementById('contact-again');
  var nameField = document.getElementById('contact-name');
  var mobileField = document.getElementById('contact-mobile');
  var emailField = document.getElementById('contact-email');
  var messageField = document.getElementById('contact-message');
  var trapField = document.getElementById('contact-website');
  var busy = false;

  function fieldError(field, message) {
    var box = document.getElementById(field.id + '-error');
    if (box) { box.textContent = message; box.hidden = false; }
    field.setAttribute('aria-invalid', 'true');
    return field;
  }

  function clearErrors() {
    errorBox.hidden = true;
    errorBox.textContent = '';
    [nameField, mobileField, emailField, messageField].forEach(function (field) {
      var box = document.getElementById(field.id + '-error');
      if (box) { box.textContent = ''; box.hidden = true; }
      field.removeAttribute('aria-invalid');
    });
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    errorBox.focus();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) { return; }
    clearErrors();

    var first = null;
    if (!nameField.value.trim()) {
      first = first || fieldError(nameField, say2('Type your name so we know who we are replying to.', 'अपना नाम लिखिए ताकि हमें पता हो कि किसे जवाब देना है।'));
    }
    if (!mobileField.value.trim()) {
      first = first || fieldError(mobileField, say2('Type a mobile number we can reach you on.', 'वह मोबाइल नंबर लिखिए जिस पर हम आप तक पहुँच सकें।'));
    } else if (mobileField.value.replace(/[^0-9]/g, '').length < 10) {
      first = first || fieldError(mobileField, say2('That mobile number is short. Include the country code if you know it, for example +91 98765 43210.', 'यह मोबाइल नंबर छोटा लगता है। देश का कोड भी लिखिए, जैसे +91 98765 43210।'));
    }
    if (!emailField.value.trim()) {
      first = first || fieldError(emailField, say2('Type your email address so we can reply.', 'अपना ईमेल पता लिखिए ताकि हम जवाब दे सकें।'));
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailField.value.trim())) {
      first = first || fieldError(emailField, say2('That email address does not look complete. Check it and try again.', 'यह ईमेल पता पूरा नहीं लगता। जाँचिए और दोबारा कोशिश कीजिए।'));
    }
    if (!messageField.value.trim()) {
      first = first || fieldError(messageField, say2('Type your message.', 'अपना संदेश लिखिए।'));
    }

    if (first) {
      showError(say2('There is a problem with the form. The first thing to fix is marked below, and each box says what it needs.',
        'फ़ॉर्म में एक दिक्कत है। पहली चीज़ नीचे चिह्नित है, और हर खाना बता रहा है कि उसमें क्या चाहिए।'));
      first.focus();
      return;
    }

    /* A person never fills the hidden box. A script does. */
    if (trapField && trapField.value) { return; }

    busy = true;
    form.setAttribute('aria-busy', 'true');
    statusLine.textContent = say2('Sending your message.', 'आपका संदेश भेजा जा रहा है।');

    import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
      .then(function (mod) {
        var db = mod.getFirestore(app);
        return mod.addDoc(mod.collection(db, 'website_messages'), {
          name: nameField.value.trim().slice(0, 80),
          mobile: mobileField.value.trim().slice(0, 20),
          email: emailField.value.trim().slice(0, 200),
          message: messageField.value.trim().slice(0, 2000),
          source: 'website',
          lang: document.documentElement.getAttribute('data-lang') === 'hi' ? 'hi' : 'en',
          sentAt: mod.serverTimestamp()
        });
      })
      .then(function () {
        busy = false;
        form.removeAttribute('aria-busy');
        statusLine.textContent = '';
        sentLine.textContent = say2('Your message has reached us. We will reply to ' + emailField.value.trim() + ' within one working day.',
          'आपका संदेश हम तक पहुँच गया है। हम ' + emailField.value.trim() + ' पर एक कार्यदिवस में जवाब देंगे।');
        form.hidden = true;
        sentBox.hidden = false;
        sentTitle.focus();
      })
      .catch(function () {
        busy = false;
        form.removeAttribute('aria-busy');
        statusLine.textContent = '';
        showError(say2('Your message could not be sent just now. Please write to accessiblestudyhub@gmail.com instead; the address is under the form.',
          'आपका संदेश अभी नहीं भेजा जा सका। कृपया accessiblestudyhub@gmail.com पर लिखिए; पता फ़ॉर्म के नीचे है।'));
      });
  });

  if (again) {
    again.addEventListener('click', function () {
      form.reset();
      clearErrors();
      sentBox.hidden = true;
      form.hidden = false;
      nameField.focus();
    });
  }
}
