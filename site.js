/* Accessible Study Hub — progressive enhancement only.
   Without this file every page still reads and works: the full course list is
   in the HTML, and every form falls back to a plain email to the address in
   the form's action. */

(function () {
  'use strict';

  var EMAIL = 'accessibleknowledgehub@gmail.com';
  var LANG_KEY = 'ash-language';
  var ACCOUNT_KEY = 'ash-account-email';

  /* ---------- Header: who is signed in, in plain words ---------- */


  /* ---------- Menu: one button on a phone, the full menu from a tablet up ---------- */

  var menuButton = document.getElementById('menu-toggle');
  var menuPanel = document.getElementById('main-menu');
  var phoneQuery = window.matchMedia('(max-width: 34em)');

  function setMenuOpen(open) {
    if (!menuButton || !menuPanel) { return; }
    menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuPanel.hidden = phoneQuery.matches ? !open : false;
  }

  if (menuButton && menuPanel) {
    setMenuOpen(!phoneQuery.matches);

    menuButton.addEventListener('click', function () {
      setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !phoneQuery.matches) { return; }
      if (menuButton.getAttribute('aria-expanded') !== 'true') { return; }
      setMenuOpen(false);
      menuButton.focus();
    });

    var onQueryChange = function () { setMenuOpen(!phoneQuery.matches); };
    if (phoneQuery.addEventListener) {
      phoneQuery.addEventListener('change', onQueryChange);
    } else if (phoneQuery.addListener) {
      phoneQuery.addListener(onQueryChange);
    }
  }

  /* ---------- Language: English by default, Hindi where the page has it ---------- */

  var languageStatus = document.getElementById('lang-status');

  var applyLanguage = function (language, announce) {
    var hindi = language === 'hi';
    document.documentElement.lang = hindi ? 'hi' : 'en-IN';
    document.documentElement.setAttribute('data-lang', hindi ? 'hi' : 'en');

    Array.prototype.forEach.call(document.querySelectorAll('[data-hi]'), function (element) {
      if (!element.hasAttribute('data-en')) {
        element.setAttribute('data-en', element.textContent);
      }
      element.textContent = hindi ? element.getAttribute('data-hi') : element.getAttribute('data-en');
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-aria-hi]'), function (element) {
      if (!element.hasAttribute('data-aria-en')) {
        element.setAttribute('data-aria-en', element.getAttribute('aria-label') || '');
      }
      element.setAttribute('aria-label', hindi ? element.getAttribute('data-aria-hi') : element.getAttribute('data-aria-en'));
    });

    var title = document.querySelector('title');
    if (title && title.hasAttribute('data-hi')) {
      if (!title.hasAttribute('data-en')) { title.setAttribute('data-en', title.textContent); }
      document.title = hindi ? title.getAttribute('data-hi') : title.getAttribute('data-en');
    }

    Array.prototype.forEach.call(document.querySelectorAll('.lang-option'), function (option) {
      if (option.getAttribute('data-lang') === (hindi ? 'hi' : 'en')) {
        option.setAttribute('aria-current', 'true');
      } else {
        option.removeAttribute('aria-current');
      }
    });

    if (announce && languageStatus) {
      languageStatus.textContent = hindi ? 'भाषा बदलकर हिंदी कर दी गई है।' : 'Language changed to English.';
    }
  };

  var saved = null;
  try { saved = window.localStorage.getItem(LANG_KEY); } catch (error) { saved = null; }

  if (document.querySelector('.lang-switch')) {
    applyLanguage(saved === 'hi' ? 'hi' : 'en', false);

    Array.prototype.forEach.call(document.querySelectorAll('.lang-option'), function (option) {
      option.addEventListener('click', function (event) {
        event.preventDefault();
        var language = option.getAttribute('data-lang');
        try { window.localStorage.setItem(LANG_KEY, language); } catch (error) { /* private mode */ }
        applyLanguage(language, true);
        var heading = document.querySelector('main h1');
        if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
      });
    });
  }

  /* ---------- Courses: group and level filters ---------- */

  var filterForm = document.getElementById('course-filters');

  if (filterForm) {
    var groupSelect = document.getElementById('filter-group');
    var levelSelect = document.getElementById('filter-level');
    var resetButton = document.getElementById('filter-reset');
    var statusLine = document.getElementById('filter-status');
    var courses = Array.prototype.slice.call(document.querySelectorAll('.course'));
    var groups = Array.prototype.slice.call(document.querySelectorAll('.course-group'));
    var total = courses.length;

    filterForm.hidden = false;

    var applyFilters = function () {
      var group = groupSelect.value;
      var level = levelSelect.value;
      var shown = 0;

      courses.forEach(function (item) {
        var matches = (group === 'all' || item.getAttribute('data-group') === group) &&
                      (level === 'all' || item.getAttribute('data-level') === level);
        item.hidden = !matches;
        if (matches) { shown = shown + 1; }
      });

      groups.forEach(function (section) {
        var visible = section.querySelectorAll('.course:not([hidden])').length > 0;
        section.hidden = !visible;
      });

      var groupText = groupSelect.options[groupSelect.selectedIndex].text;
      var levelText = levelSelect.options[levelSelect.selectedIndex].text;
      if (document.documentElement.getAttribute('data-lang') === 'hi') {
        statusLine.textContent = total + ' में से ' + shown + ' कोर्स दिख रहे हैं। ' +
          'समूह: ' + groupText + '। स्तर: ' + levelText + '।';
      } else {
        statusLine.textContent = 'Showing ' + shown + ' of ' + total + ' courses. ' +
          'Group: ' + groupText + '. Level: ' + levelText + '.';
      }
    };

    groupSelect.addEventListener('change', applyFilters);
    levelSelect.addEventListener('change', applyFilters);
    resetButton.addEventListener('click', function (event) {
      event.preventDefault();
      groupSelect.value = 'all';
      levelSelect.value = 'all';
      applyFilters();
    });

    applyFilters();
  }

  /* ---------- Registrations: validate, then hand the details to email ---------- */

  var forms = document.querySelectorAll('form.mailto-form');

  var messageFor = function (field) {
    var kind = field.getAttribute('data-validate') || 'required';
    var value = (field.value || '').replace(/^\s+|\s+$/g, '');

    if (kind === 'group') {
      var radios = document.querySelectorAll('input[name="' + field.getAttribute('data-group-name') + '"]');
      var checked = Array.prototype.some.call(radios, function (radio) { return radio.checked; });
      return checked ? '' : (field.getAttribute('data-message') || 'Choose one of these options.');
    }
    if (value === '') {
      return field.getAttribute('data-message') || 'Fill in this field.';
    }
    if (kind === 'phone') {
      var digits = value.replace(/[^0-9]/g, '');
      if (digits.length < 7 || digits.length > 15 || /[^0-9 +()\-]/.test(value)) {
        return field.getAttribute('data-message') || 'Enter a phone number using digits only.';
      }
    }
    if (kind === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        return field.getAttribute('data-message') || 'Enter an email address, for example name@example.com.';
      }
    }
    if (kind === 'choice') {
      if (field.value === '') {
        return field.getAttribute('data-message') || 'Choose one of the options.';
      }
    }
    return '';
  };

  var valueOf = function (id) {
    var field = document.getElementById(id);
    return field ? String(field.value || '').replace(/^\s+|\s+$/g, '') : '';
  };

  var collectRegistration = function (form) {
    var payload = { kind: form.getAttribute('data-kind') || 'Registration' };

    if (form.id === 'enrol-form') {
      var courseField = document.getElementById('enrol-course');
      var chosen = courseField.options[courseField.selectedIndex];
      payload.name = valueOf('enrol-name');
      payload.phone = valueOf('enrol-phone');
      payload.email = valueOf('enrol-email');
      payload.course = chosen ? chosen.text : '';
      payload.courseTitle = chosen ? chosen.text : '';
      payload.courseSlug = chosen ? (chosen.getAttribute('data-slug') || '') : '';
      var format = form.querySelector('input[name="enrol-format"]:checked');
      payload.mode = format ? format.value : '';
    } else if (form.id === 'workshop-form') {
      payload.name = valueOf('workshop-name');
      payload.phone = valueOf('workshop-phone');
      payload.email = valueOf('workshop-email');
      payload.course = valueOf('workshop-name-input');
    } else if (form.id === 'internship-form') {
      payload.name = valueOf('intern-name');
      payload.phone = valueOf('intern-phone');
      payload.email = valueOf('intern-email');
      payload.message = 'Studying: ' + valueOf('intern-study') + '\nWhy I want the internship: ' + valueOf('intern-why');
    }
    return payload;
  };

  var offerEmail = function (form, status, message) {
    status.textContent = message + ' You can send the same details by email instead: ';
    var link = document.createElement('a');
    link.href = buildMailto(form);
    link.textContent = 'send this registration by email';
    status.appendChild(link);
    status.appendChild(document.createTextNode('.'));
  };

  var buildMailto = function (form) {
    var subject = form.getAttribute('data-subject') || 'Registration';
    var lines = ['Hello Accessible Study Hub,', ''];

    Array.prototype.forEach.call(form.querySelectorAll('[data-label]'), function (field) {
      if (['INPUT', 'SELECT', 'TEXTAREA'].indexOf(field.tagName) === -1) { return; }
      var label = field.getAttribute('data-label');
      var value = '';
      if (field.type === 'radio') {
        if (!field.checked) { return; }
        value = field.getAttribute('data-value') || field.value;
      } else if (field.tagName === 'SELECT') {
        value = field.options[field.selectedIndex] ? field.options[field.selectedIndex].text : '';
      } else {
        value = field.value || '';
      }
      lines.push(label + ': ' + value);
    });

    if (form.getAttribute('data-extra-course') === 'yes') {
      var courseField = form.querySelector('#enrol-course');
      if (courseField && courseField.value) {
        subject = 'Course enrolment: ' + courseField.value;
      }
    }

    if (window.ASH_ACCOUNT && window.ASH_ACCOUNT.email) {
      lines.push('');
      lines.push('Signed in as: ' + window.ASH_ACCOUNT.email);
      lines.push('Account ID: ' + window.ASH_ACCOUNT.uid);
    }

    lines.push('');
    lines.push('Sent from the Accessible Study Hub website.');

    return 'mailto:' + EMAIL +
      '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(lines.join('\r\n'));
  };

  Array.prototype.forEach.call(forms, function (form) {
    var summary = form.querySelector('.error-summary');
    var status = form.querySelector('.form-status');

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var problems = [];

      Array.prototype.forEach.call(form.querySelectorAll('.field-error'), function (element) {
        element.textContent = '';
        element.hidden = true;
      });
      Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (element) {
        element.removeAttribute('aria-invalid');
      });
      status.textContent = '';

      Array.prototype.forEach.call(form.querySelectorAll('[data-validate]'), function (field) {
        var message = messageFor(field);
        if (message) {
          problems.push({ field: field, message: message });
          field.setAttribute('aria-invalid', 'true');
          var errorElement = document.getElementById(field.getAttribute('data-error-id'));
          if (errorElement) {
            errorElement.textContent = 'Error: ' + message;
            errorElement.hidden = false;
          }
        }
      });

      if (problems.length > 0) {
        summary.textContent = '';
        var heading = document.createElement('h3');
        heading.textContent = 'There is a problem';
        summary.appendChild(heading);
        var list = document.createElement('ol');
        problems.forEach(function (problem) {
          var item = document.createElement('li');
          var link = document.createElement('a');
          link.href = '#' + (problem.field.id || '');
          link.textContent = problem.message;
          link.addEventListener('click', function (clickEvent) {
            clickEvent.preventDefault();
            problem.field.focus();
          });
          item.appendChild(link);
          list.appendChild(item);
        });
        summary.appendChild(list);
        summary.hidden = false;
        summary.focus();
        return;
      }

      summary.hidden = true;

      if (window.ASH_ACCOUNT && typeof window.ASH_SAVE === 'function') {
        var payload = collectRegistration(form);
        status.textContent = 'Saving your registration to your account.';
        window.ASH_SAVE(payload).then(function (reference) {
          status.textContent = 'Your registration is saved to your account. ' +
            'The reference is ' + reference + '. We reply to ' + payload.email + '.';
          form.reset();
        }).catch(function (error) {
          if (error && error.code === 'permission-denied') {
            offerEmail(form, status, 'The registration could not be saved to your account just now.');
          } else {
            offerEmail(form, status, 'The registration could not be saved to your account just now.');
          }
        });
        return;
      }

      status.textContent = 'Opening your email app with these details. Press Send there to send it to us. ' +
        'If nothing opened, email ' + EMAIL + ' with the same details.';
      window.location.href = buildMailto(form);
    });
  });
}());
