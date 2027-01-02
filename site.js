/* Accessible Study Hub — progressive enhancement only.
   Without this file every page still reads and works: the full course list is
   in the HTML, and every form falls back to a plain email to the address in
   the form's action. */

(function () {
  'use strict';

  /* Tells the stylesheet that scripts are running, so the header only shows the
     account buttons when they can actually work. Without JavaScript the header
     shows one plain sentence instead of two dead buttons. */
  document.documentElement.className += (document.documentElement.className ? ' ' : '') + 'js';

  var EMAIL = 'accessiblestudyhub@gmail.com';

  var hindiNow = function () {
    return document.documentElement.getAttribute('data-lang') === 'hi';
  };
  var say = function (english, hindi) {
    return hindiNow() ? hindi : english;
  };
  var fieldMessage = function (field, lang) {
    var hindi = field.getAttribute('data-message-hi');
    var wantHindi = (lang === 'hi') || (lang === undefined && hindiNow());
    if (wantHindi && hindi) { return hindi; }
    return field.getAttribute('data-message') || '';
  };
  var LANG_KEY = 'ash-language';
  var ACCOUNT_KEY = 'ash-account-email';

  /* ---------- Header: who is signed in, in plain words ---------- */


  /* ---------- The account bar stays honest when sign-in cannot load ---------- */

  var accountNote = document.getElementById('account-bar-note');
  var accountStatusText = document.getElementById('account-bar-status');

  var signInUnavailable = function () {
    if (!accountNote) { return; }
    accountNote.textContent = say(
      'Signing in is not available just now, because the sign-in service did not load. Please reload the page, and if it keeps happening write to ' + EMAIL + '. Everything else on this site still works.',
      'साइन इन अभी उपलब्ध नहीं है, क्योंकि साइन इन सेवा लोड नहीं हुई। कृपया पेज दोबारा लोड करें, और अगर ऐसा बार-बार हो तो ' + EMAIL + ' पर लिखें। इस साइट पर बाकी सब कुछ अभी भी काम करता है।');
    accountNote.hidden = false;
    if (accountStatusText) { accountStatusText.hidden = true; }
  };

  var accountReadyAgain = function () {
    if (!accountNote || accountNote.hidden) { return; }
    accountNote.hidden = true;
    accountNote.textContent = '';
    if (accountStatusText) { accountStatusText.hidden = false; }
  };

  var guardAccountButton = function (button) {
    if (!button) { return; }
    button.addEventListener('click', function (event) {
      if (window.ASH_AUTH_READY) { accountReadyAgain(); return; }
      event.preventDefault();
      event.stopImmediatePropagation();
      signInUnavailable();
    }, true);
  };

  guardAccountButton(document.getElementById('account-bar-signin'));
  guardAccountButton(document.getElementById('account-bar-create'));

  /* On a slow connection the sign-in code can take a while. The note appears
     only after 20 seconds without it, and clears itself the moment it arrives,
     so a slow page is never mistaken for a broken one. */
  if (accountNote) {
    var waited = 0;
    var watchSignIn = window.setInterval(function () {
      waited += 2000;
      if (window.ASH_AUTH_READY) {
        window.clearInterval(watchSignIn);
        accountReadyAgain();
        return;
      }
      if (waited >= 20000) { signInUnavailable(); }
      if (waited >= 120000) { window.clearInterval(watchSignIn); }
    }, 2000);
  }

  /* ---------- Menu: one button at every width ----------
     The menu is a toggle everywhere now, so the button says what it will do:
     Menu when closed, Close menu when open, in the language on screen. Escape
     closes it and leaves the cursor on the button. */

  var menuButton = document.getElementById('menu-toggle');
  var menuPanel = document.getElementById('main-menu');

  function menuLabel(open) {
    if (!menuButton) { return; }
    var hindi = document.documentElement.getAttribute('data-lang') === 'hi';
    var words = open ? ['Close menu', 'मेन्यू बंद करें'] : ['Menu', 'मेन्यू'];
    menuButton.setAttribute('data-hi', words[1]);
    menuButton.textContent = hindi ? words[1] : words[0];
  }

  function setMenuOpen(open) {
    if (!menuButton || !menuPanel) { return; }
    menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuPanel.hidden = !open;
    menuLabel(open);
  }

  if (menuButton && menuPanel) {
    setMenuOpen(false);

    menuButton.addEventListener('click', function () {
      setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') { return; }
      if (menuButton.getAttribute('aria-expanded') !== 'true') { return; }
      setMenuOpen(false);
      menuButton.focus();
    });
  }

  /* ---------- Search: one field in the menu, one results page ----------
     The index is a small JSON file of page titles, descriptions and section
     headings in both languages. Nothing is fetched until someone actually
     searches on the results page, so no other page pays for it. */

  var searchForm = document.querySelector('main .site-search') || document.querySelector('.site-search');
  var searchInput = (searchForm && searchForm.querySelector('input[type="search"]')) || document.getElementById('site-search');
  var searchResults = document.getElementById('search-results');
  var searchStatus = document.getElementById('search-status');
  var searchFallback = document.getElementById('search-fallback');
  var searchScopeBox = document.getElementById('search-scope');
  var searchIndex = null;
  var searchLimit = 50;

  /* The scope chips. A page in the index carries its kind in the seventh
     place, so limiting the search is a filter on one field rather than a
     second list to keep in step. */
  function searchScope() {
    if (!searchScopeBox) { return 'all'; }
    var chosen = searchScopeBox.querySelector('input[name="scope"]:checked');
    return chosen ? chosen.value : 'all';
  }

  function setSearchScope(scope) {
    if (!searchScopeBox) { return; }
    var box = searchScopeBox.querySelector('input[name="scope"][value="' + scope + '"]');
    if (box) { box.checked = true; }
  }

  function searchWords(text) {
    return (text || '').toLowerCase().split(/\s+/).filter(function (w) { return w.length > 0; });
  }

  function searchLang() {
    return document.documentElement.getAttribute('data-lang') === 'hi' ? 'hi' : 'en';
  }

  function pickLocalized(en, hi) {
    return (searchLang() === 'hi' && hi) ? hi : en;
  }

  function runSearch(query) {
    var words = searchWords(query);
    if (!searchResults || !searchStatus) { return; }
    searchResults.textContent = '';
    if (words.length === 0) {
      searchStatus.textContent = say('Type a word to search.', 'खोजने के लिए कोई शब्द लिखें।');
      if (searchFallback) { searchFallback.hidden = false; }
      return;
    }
    if (!searchIndex) { return; }
    var hindi = searchLang() === 'hi';
    var scope = searchScope();
    var found = [];
    (searchIndex.pages || []).forEach(function (page, index) {
      if (scope !== 'all' && (page[6] || 'site') !== scope) { return; }
      var en = (page[1] + ' ' + page[2] + ' ' + (page[3] || '')).toLowerCase();
      var hi = ((page[4] || '') + ' ' + (page[5] || '') + ' ' + (page[7] || '')).toLowerCase();
      var mine = hindi ? hi : en;
      var other = hindi ? en : hi;
      var inMine = words.every(function (w) { return mine.indexOf(w) >= 0; });
      var inBoth = words.every(function (w) { return (mine + ' ' + other).indexOf(w) >= 0; });
      if (inBoth) {
        /* A page whose title carries the words outranks a section that only
           mentions them, in either language. */
        var title = (hindi ? (page[4] || '') : page[1]).toLowerCase();
        var asked = query.toLowerCase().trim();
        var pageScore = inMine ? 2 : 1;
        if (title.indexOf(asked) >= 0) { pageScore = title === asked ? 12 : 9; }
        found.push({ score: pageScore, page: page, heading: '', anchor: '' });
      }
      (searchIndex.sections || []).forEach(function (section) {
        if (section[0] !== index) { return; }
        var sEn = (section[1] || '').toLowerCase();
        var sHi = (section[3] || '').toLowerCase();
        var sMine = hindi ? sHi : sEn;
        var sBoth = sEn + ' ' + sHi;
        var hit = words.every(function (w) { return sBoth.indexOf(w) >= 0; });
        if (!hit) { return; }
        var exact = sMine === query.toLowerCase().trim();
        found.push({ score: (exact ? 6 : 4) + (words.every(function (w) { return sMine.indexOf(w) >= 0; }) ? 1 : 0),
          page: page, heading: section[1], headingHi: section[3], anchor: section[2] });
      });
    });
    found.sort(function (a, b) { return b.score - a.score; });
    found.slice(0, searchLimit).forEach(function (item) {
      var page = item.page;
      var li = document.createElement('li');
      var href = page[0] + (item.anchor ? '#' + item.anchor : '');
      var main = document.createElement('a');
      main.setAttribute('href', href);
      main.textContent = item.heading ? pickLocalized(item.heading, item.headingHi) : pickLocalized(page[1], page[4]);
      li.appendChild(main);
      var where = document.createElement('p');
      where.className = 'search-where';
      if (item.heading) {
        where.appendChild(document.createTextNode(say('On the page: ', 'पेज: ')));
        var pageLink = document.createElement('a');
        pageLink.setAttribute('href', page[0]);
        pageLink.textContent = pickLocalized(page[1], page[4]);
        where.appendChild(pageLink);
      } else {
        where.textContent = say('Page', 'पेज');
      }
      li.appendChild(where);
      var description = pickLocalized(page[2], page[5]);
      if (description) {
        var d = document.createElement('p');
        d.className = 'search-desc';
        d.textContent = description;
        li.appendChild(d);
      }
      searchResults.appendChild(li);
    });
    var count = found.length;
    var chosenScope = searchScopeBox ? searchScopeBox.querySelector('input[name="scope"]:checked') : null;
    var where = (scope === 'all' || !chosenScope) ? '' : ' in ' + (chosenScope.parentNode.textContent || '').trim();
    var message = count === 0
      ? say('No results for ' + query + where + '. Try a shorter word, or Everything.', query + ' के लिए कुछ नहीं मिला। छोटा शब्द आज़माएँ, या सब जगह चुनें।')
      : (count > searchLimit
        ? say(count + ' results for ' + query + where + '. Showing the first ' + searchLimit + '.', query + ' के लिए ' + count + ' परिणाम। पहले ' + searchLimit + ' दिख रहे हैं।')
        : say(count + (count === 1 ? ' result for ' : ' results for ') + query + where + '.', query + ' के लिए ' + count + ' परिणाम।'));
    searchStatus.textContent = message;
    if (searchFallback) { searchFallback.hidden = count > 0; }
  }

  if (searchResults && searchInput) {
    var params = new URLSearchParams(window.location.search);
    var startQuery = params.get('q') || '';
    if (params.get('scope')) { setSearchScope(params.get('scope')); }
    if (startQuery) { searchInput.value = startQuery; }
    /* The index is not fetched until someone types: the page opens with the
       "Type a word or a phrase, then press Enter" line and nothing else. */
    var loadIndex = function () {
      if (!loadIndex.started) {
        loadIndex.started = fetch('search-index.json').then(function (response) { return response.json(); }).then(function (data) {
          searchIndex = data;
          return data;
        }).catch(function () {
          if (searchStatus) {
            searchStatus.textContent = say('The search index could not be loaded. The full list below still works.',
              'खोज सूची लोड नहीं हो सकी। नीचे दी गई पूरी सूची अभी भी काम करती है।');
          }
          return null;
        });
      }
      return loadIndex.started;
    };
    if (startQuery) { searchInput.value = startQuery; loadIndex().then(function () { runSearch(startQuery); }); }
    searchInput.addEventListener('input', function () { loadIndex(); });
    var addressFor = function (query) {
      var parts = [];
      if (query) { parts.push('q=' + encodeURIComponent(query)); }
      if (searchScope() !== 'all') { parts.push('scope=' + searchScope()); }
      return 'search.html' + (parts.length ? '?' + parts.join('&') : '');
    };
    if (searchForm) {
      searchForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var query = searchInput.value.trim();
        var url = addressFor(query);
        if (window.history && window.history.replaceState) { window.history.replaceState(null, '', url); }
        loadIndex().then(function () { runSearch(query); });
      });
    }
    if (searchScopeBox) {
      Array.prototype.forEach.call(searchScopeBox.querySelectorAll('input[name="scope"]'), function (box) {
        box.addEventListener('change', function () {
          var query = searchInput.value.trim();
          if (window.history && window.history.replaceState) { window.history.replaceState(null, '', addressFor(query)); }
          if (query) { loadIndex().then(function () { runSearch(query); }); }
        });
      });
    }
  }

  /* ---------- On this page: a contents list that also opens the right tab ----------
     Following a link to a section inside another tab would land on a hidden
     heading, so the link opens that tab first and then puts focus on the
     heading itself, which a screen reader then reads out. */

  Array.prototype.forEach.call(document.querySelectorAll('.on-this-page a[data-target]'), function (link) {
    link.addEventListener('click', function (event) {
      var tabName = link.getAttribute('data-tab');
      var target = document.getElementById(link.getAttribute('data-target'));
      if (!target) { return; }
      if (tabName) {
        var tab = document.getElementById('tab-' + tabName);
        if (tab) { tab.click(); }
      }
      event.preventDefault();
      window.setTimeout(function () {
        target.setAttribute('tabindex', '-1');
        target.focus();
        if (target.scrollIntoView) { target.scrollIntoView({ block: 'start' }); }
        try { window.history.replaceState(null, '', '#' + target.id); } catch (error) { /* file: */ }
      }, 0);
    });
  });

  /* ---------- Language: English by default, Hindi where the page has it ---------- */

  var languageStatus = document.getElementById('lang-status');

  /* Any leaf block that stays in English while the page is in Hindi carries
     lang="en-IN", so a screen reader uses its English voice for English words
     instead of reading them with a Hindi voice. Blocks that do have a Hindi
     replacement are left alone, because they are Hindi once the swap runs. */
  var tagEnglishBlocks = function (hindi) {
    var scope = document.querySelector('main') || document.body;
    if (!scope) { return; }
    Array.prototype.forEach.call(scope.querySelectorAll('*'), function (element) {
      if (element.children.length > 0) { return; }
      if (element.hasAttribute('data-hi')) { return; }
      if (element.closest('script, style, svg')) { return; }
      var text = (element.textContent || '').trim();
      if (!/[A-Za-z]{4,}/.test(text)) { return; }
      if (hindi) {
        if (!element.hasAttribute('lang')) {
          element.setAttribute('lang', 'en-IN');
          element.setAttribute('data-lang-added', 'en');
        }
      } else if (element.getAttribute('data-lang-added') === 'en') {
        element.removeAttribute('lang');
        element.removeAttribute('data-lang-added');
      }
    });
  };

  var applyLanguage = function (language, announce) {
    var hindi = language === 'hi';
    document.documentElement.lang = hindi ? 'hi' : 'en-IN';
    document.documentElement.setAttribute('data-lang', hindi ? 'hi' : 'en');

    Array.prototype.forEach.call(document.querySelectorAll('[data-hi]'), function (element) {
      if (element.hasAttribute('data-live')) { return; }
      if (!element.hasAttribute('data-en')) {
        element.setAttribute('data-en', element.textContent);
      }
      var value = hindi ? element.getAttribute('data-hi') : element.getAttribute('data-en');
      /* A Hindi value may carry an English term in double braces, for example
         a glossary word followed by its English form in brackets. Those become
         a span marked lang="en-IN", so the screen reader switches voice for the
         English word. Values without the marker keep the textContent path. */
      if (value && value.indexOf('[[en:') !== -1) {
        element.innerHTML = String(value)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/\[\[en:([^\[\]]*)\]\]/g, '<span lang="en-IN">$1</span>');
      } else {
        element.textContent = value;
      }
    });

    /* A group inside a dropdown is a label attribute, not text, so it is swapped
       by attribute and never by textContent (that would delete its options). */
    Array.prototype.forEach.call(document.querySelectorAll('optgroup[data-label-hi]'), function (group) {
      if (!group.hasAttribute('data-label-en')) {
        group.setAttribute('data-label-en', group.getAttribute('label') || '');
      }
      group.setAttribute('label', hindi ? group.getAttribute('data-label-hi') : group.getAttribute('data-label-en'));
    });

    /* A picture that exists in both languages follows the page's language:
       the app's own screen is shown as the app shows it. */
    Array.prototype.forEach.call(document.querySelectorAll('img[data-src-hi]'), function (image) {
      if (!image.hasAttribute('data-src-en')) {
        image.setAttribute('data-src-en', image.getAttribute('src') || '');
      }
      var wanted = hindi ? image.getAttribute('data-src-hi') : image.getAttribute('data-src-en');
      if (wanted && image.getAttribute('src') !== wanted) {
        image.setAttribute('src', wanted);
      }
    });

    /* A picture's alternative text is part of the page's words, so a page
       shown in Hindi describes its pictures in Hindi too. */
    Array.prototype.forEach.call(document.querySelectorAll('img[data-alt-hi]'), function (image) {
      if (!image.hasAttribute('data-alt-en')) {
        image.setAttribute('data-alt-en', image.getAttribute('alt') || '');
      }
      image.setAttribute('alt', hindi ? image.getAttribute('data-alt-hi') : image.getAttribute('data-alt-en'));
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

    /* The description and the shared-link title follow the language too, from
       the same data-hi text the page already carries. */
    var descMeta = document.querySelector('meta[name="description"]');
    if (descMeta && descMeta.hasAttribute('data-hi')) {
      /* Its own attribute, because the generic loop above fills data-en from
         textContent and a meta element has none. */
      if (!descMeta.hasAttribute('data-desc-en')) { descMeta.setAttribute('data-desc-en', descMeta.getAttribute('content') || ''); }
      var wantedDesc = hindi ? descMeta.getAttribute('data-hi') : descMeta.getAttribute('data-desc-en');
      if (wantedDesc) { descMeta.setAttribute('content', wantedDesc); }
    }
    var ogTitleMeta = document.querySelector('meta[property="og:title"]');
    if (ogTitleMeta) {
      if (!ogTitleMeta.hasAttribute('data-en')) { ogTitleMeta.setAttribute('data-en', ogTitleMeta.getAttribute('content') || ''); }
      var titleHi = title && title.getAttribute('data-hi');
      ogTitleMeta.setAttribute('content', hindi && titleHi ? titleHi : ogTitleMeta.getAttribute('data-en'));
    }
    var ogDescMeta = document.querySelector('meta[property="og:description"]');
    if (ogDescMeta && descMeta && descMeta.hasAttribute('data-hi')) {
      if (!ogDescMeta.hasAttribute('data-desc-en')) { ogDescMeta.setAttribute('data-desc-en', ogDescMeta.getAttribute('content') || ''); }
      var wantedOg = hindi ? descMeta.getAttribute('data-hi') : (ogDescMeta.getAttribute('data-desc-en') || ogDescMeta.getAttribute('data-en'));
      if (wantedOg) { ogDescMeta.setAttribute('content', wantedOg); }
    }

    Array.prototype.forEach.call(document.querySelectorAll('.lang-option'), function (option) {
      option.setAttribute('aria-pressed', option.getAttribute('data-lang') === (hindi ? 'hi' : 'en') ? 'true' : 'false');
      /* Each button's own label is in the other language, so it says which
         language it is written in: a screen reader then pronounces it right. */
      option.setAttribute('lang', option.getAttribute('data-lang') === 'hi' ? 'hi' : 'en');
    });

    if (announce && languageStatus) {
      languageStatus.textContent = hindi ? 'भाषा बदलकर हिंदी कर दी गई है।' : 'Language changed to English.';
    }

    tagEnglishBlocks(hindi);
    keepLanguageInLinks(hindi);
    document.dispatchEvent(new CustomEvent('ash:language', { detail: { language: language } }));
  };

  /* The skip link is the first thing a keyboard or screen-reader user meets, so
     it is written in the page's language like everything else. The words are the
     app's own. */
  Array.prototype.forEach.call(document.querySelectorAll('a.skip-link'), function (link) {
    if (!link.hasAttribute('data-hi')) {
      link.setAttribute('data-hi', 'मुख्य सामग्री पर जाएं');
    }
  });

  var saved = null;
  try { saved = window.localStorage.getItem(LANG_KEY); } catch (error) { saved = null; }

  /* A link can ask for a language: ?lang=hi opens the page in Hindi, so a Hindi
     link can be sent on WhatsApp and opened in Hindi. The parameter wins over a
     saved choice, and the address bar follows the selector afterwards. */
  var urlLanguage = null;
  try {
    var asked = new URLSearchParams(window.location.search).get('lang');
    if (asked === 'hi' || asked === 'en') { urlLanguage = asked; }
  } catch (error) { urlLanguage = null; }
  if (urlLanguage) { saved = urlLanguage; }

  /* A Hindi reader who copies the address should send a Hindi page, so the
     language travels in the links as it does in the address bar. */
  var keepLanguageInLinks = function (hindi) {
    Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (link) {
      var href = link.getAttribute('href');
      var elsewhere = /^(https?:|mailto:|tel:|javascript:)/i.test(href);
      if (!href || href.charAt(0) === '#' || elsewhere) { return; }
      var hash = '';
      var cut = href.indexOf('#');
      if (cut >= 0) { hash = href.slice(cut); href = href.slice(0, cut); }
      var clean = href.replace(/([?&])lang=hi(?=&|$)/, '$1').replace(/[?&]$/, '');
      if (hindi) {
        link.setAttribute('href', clean + (clean.indexOf('?') >= 0 ? '&' : '?') + 'lang=hi' + hash);
      } else if (clean !== href) {
        link.setAttribute('href', clean + hash);
      }
    });
  };

  var rememberInUrl = function (language) {
    try {
      var url = new URL(window.location.href);
      if (language === 'hi') { url.searchParams.set('lang', 'hi'); }
      else { url.searchParams.delete('lang'); }
      window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
    } catch (error) { /* file: and old browsers keep working */ }
  };

  var languageSelect = document.getElementById('lang-select');

  var chooseLanguage = function (language, announce) {
    try { window.localStorage.setItem(LANG_KEY, language); } catch (error) { /* private mode */ }
    rememberInUrl(language);
    applyLanguage(language, announce);
    if (typeof applyFilters === 'function') { applyFilters(); }
    if (typeof applyBlogFilter === 'function') { applyBlogFilter(); }
  };

  if (document.querySelector('.lang-switch')) {
    applyLanguage(saved === 'hi' ? 'hi' : 'en', false);
    if (languageSelect) { languageSelect.value = saved === 'hi' ? 'hi' : 'en'; }

    /* The old two-button switch, kept working for any page that still carries it. */
    Array.prototype.forEach.call(document.querySelectorAll('.lang-option'), function (option) {
      option.addEventListener('click', function (event) {
        event.preventDefault();
        chooseLanguage(option.getAttribute('data-lang'), true);
        var heading = document.querySelector('main h1');
        if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
      });
    });

    if (languageSelect) {
      languageSelect.addEventListener('change', function () {
        chooseLanguage(languageSelect.value === 'hi' ? 'hi' : 'en', true);
      });
    }
  }

  /* ---------- Accessibility options: colour, text size, spacing, links ----------
     Every choice is written to the browser, applied to the html element as a
     data attribute, and announced through a status line. The same four
     attributes are applied before paint by the script in the page head. */

  var a11yToggle = document.getElementById('a11y-toggle');
  var a11yPanel = document.getElementById('a11y-panel');
  var a11yStatus = document.getElementById('a11y-status');
  var root = document.documentElement;

  var A11Y_KEYS = { theme: 'ash-theme', text: 'ash-text', spacing: 'ash-spacing', links: 'ash-links' };
  var A11Y_DEFAULTS = { theme: 'light', text: 'normal', spacing: 'normal', links: 'normal' };
  var A11Y_ATTRS = { theme: 'data-theme', text: 'data-text', spacing: 'data-spacing', links: 'data-links' };
  var A11Y_NAMES = {
    theme: { light: ['Light', 'हल्का'], dark: ['Dark', 'गहरा'], contrast: ['High contrast', 'अधिक कंट्रास्ट'] },
    text: { normal: ['Normal', 'सामान्य'], large: ['Larger', 'बड़ा'], largest: ['Largest', 'सबसे बड़ा'] },
    spacing: { normal: ['Normal', 'सामान्य'], wide: ['Wide', 'खुला'] },
    links: { normal: ['Normal', 'सामान्य'], strong: ['Strong', 'ज़्यादा साफ़'] }
  };

  var readChoice = function (kind) {
    var value = null;
    try { value = window.localStorage.getItem(A11Y_KEYS[kind]); } catch (error) { value = null; }
    if (!value || !A11Y_NAMES[kind][value]) { return A11Y_DEFAULTS[kind]; }
    return value;
  };

  var paintChoice = function (kind, value) {
    root.setAttribute(A11Y_ATTRS[kind], value);
    Array.prototype.forEach.call(document.querySelectorAll('[data-' + kind + '-choice]'), function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-' + kind + '-choice') === value ? 'true' : 'false');
    });
  };

  var announceChoice = function (kind, value) {
    if (!a11yStatus) { return; }
    var hindi = document.documentElement.getAttribute('data-lang') === 'hi';
    var label = A11Y_NAMES[kind][value][hindi ? 1 : 0];
    var names = { theme: ['Colour', 'रंग'], text: ['Text size', 'अक्षरों का आकार'],
                  spacing: ['Text spacing', 'लिखाई का फैलाव'], links: ['Links', 'लिंक'] };
    a11yStatus.textContent = hindi
      ? names[kind][1] + ': ' + label
      : names[kind][0] + ': ' + label;
  };

  var setChoice = function (kind, value, announce) {
    try { window.localStorage.setItem(A11Y_KEYS[kind], value); } catch (error) { /* private mode */ }
    paintChoice(kind, value);
    if (announce) { announceChoice(kind, value); }
  };

  ['theme', 'text', 'spacing', 'links'].forEach(function (kind) {
    paintChoice(kind, readChoice(kind));
    Array.prototype.forEach.call(document.querySelectorAll('[data-' + kind + '-choice]'), function (button) {
      button.addEventListener('click', function () {
        setChoice(kind, button.getAttribute('data-' + kind + '-choice'), true);
      });
    });
  });

  var a11yReset = document.getElementById('a11y-reset');
  if (a11yReset) {
    a11yReset.addEventListener('click', function () {
      ['theme', 'text', 'spacing', 'links'].forEach(function (kind) {
        setChoice(kind, A11Y_DEFAULTS[kind], false);
      });
      if (a11yStatus) {
        a11yStatus.textContent = document.documentElement.getAttribute('data-lang') === 'hi'
          ? 'सारे विकल्प सामान्य कर दिए गए हैं।' : 'All accessibility settings are back to normal.';
      }
      var first = a11yPanel ? a11yPanel.querySelector('button') : null;
      if (first) { first.focus(); }
    });
  }

  if (a11yToggle && a11yPanel) {
    var openA11y = function (open, focusFirst) {
      a11yToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { a11yPanel.removeAttribute('hidden'); } else { a11yPanel.setAttribute('hidden', ''); }
      if (open && focusFirst) {
        var first = a11yPanel.querySelector('button');
        if (first) { first.focus(); }
      }
    };
    a11yToggle.addEventListener('click', function () {
      openA11y(a11yToggle.getAttribute('aria-expanded') !== 'true', true);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && a11yToggle.getAttribute('aria-expanded') === 'true') {
        openA11y(false, false);
        a11yToggle.focus();
      }
    });
  }


  /* ---------- A jump within the page lands with focus, not just a scroll ---------- */

  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) { return; }
    var hash = link.getAttribute('href');
    if (!hash || hash.length < 2) { return; }
    var target = document.getElementById(hash.slice(1));
    if (!target) { return; }
    /* Land on the heading of the section, so a screen reader reads the heading
       and not a whole article, and Tab continues from there. */
    var landing = /^H[1-6]$/.test(target.tagName) ? target : (target.querySelector('h1,h2,h3,h4,h5,h6') || target);
    if (!landing.hasAttribute('tabindex')) { landing.setAttribute('tabindex', '-1'); }
    window.setTimeout(function () {
      try { landing.focus({ preventScroll: true }); } catch (error) { landing.focus(); }
    }, 0);
  });

  /* ---------- Courses: group and level filters ---------- */

  var filterForm = document.getElementById('course-filters');

  if (filterForm) {
    var groupSelect = document.getElementById('filter-group');
    var levelSelect = document.getElementById('filter-level');
    var resetButton = document.getElementById('filter-reset');
    var statusLine = document.getElementById('filter-status');
    var emptyNote = document.getElementById('filter-empty');
    var courses = [];
    var groups = [];
    var total = 0;

    /* The Courses page can be redrawn from the courses collection after this
       file has read the list, so the list is read again when that happens
       rather than being fixed at load time. */
    var readList = function () {
      courses = Array.prototype.slice.call(document.querySelectorAll('.course'));
      groups = Array.prototype.slice.call(document.querySelectorAll('.course-group'));
      total = courses.length;
    };
    readList();

    /* On a narrow screen the filters start closed behind one button, so the
       first course comes before the fold. On a wide screen they start open and
       the button is not shown at all. The button is a real button, and the
       closed panel is hidden, so nothing in it is read out or reachable. */
    var filterToggle = document.getElementById('filter-toggle');
    var narrowScreen = window.matchMedia('(max-width: 30em)');

    var setFiltersOpen = function (open) {
      filterForm.hidden = !open;
      if (filterToggle) {
        filterToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    };

    filterForm.hidden = false;
    if (filterToggle) {
      if (narrowScreen.matches) {
        filterToggle.hidden = false;
        setFiltersOpen(false);
      } else {
        filterToggle.hidden = true;
        setFiltersOpen(true);
      }
      filterToggle.addEventListener('click', function () {
        var opening = filterForm.hidden;
        setFiltersOpen(opening);
        if (opening) { groupSelect.focus(); }
      });
      var onBreakpointChange = function (event) {
        if (event.matches) {
          filterToggle.hidden = false;
          setFiltersOpen(false);
        } else {
          filterToggle.hidden = true;
          setFiltersOpen(true);
        }
      };
      if (narrowScreen.addEventListener) {
        narrowScreen.addEventListener('change', onBreakpointChange);
      } else if (narrowScreen.addListener) {
        narrowScreen.addListener(onBreakpointChange);
      }
    }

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

      if (emptyNote) { emptyNote.hidden = shown !== 0; }

      var groupText = groupSelect.options[groupSelect.selectedIndex].text;
      var levelText = levelSelect.options[levelSelect.selectedIndex].text;
      if (document.documentElement.getAttribute('data-lang') === 'hi') {
        statusLine.textContent = total + ' में से ' + shown + ' कोर्स दिख रहे हैं। ' +
          'समूह: ' + groupText + '। स्तर: ' + levelText + '।';
      } else {
        statusLine.textContent = 'Showing ' + shown + ' of ' + total + ' courses. ' +
          'Group: ' + groupText + '. Level: ' + levelText + '.';
      }
      writeFilterParams();
    };

    /* A filter is worth sending to somebody, so the choice is kept in the
       address: courses.html?group=microsoft-office&level=basic. The address
       carries the readable name, not the option's own value, and the page
       reads it back and chooses those options before anything is drawn. A
       name that matches no group is ignored, so a stale link still lands on
       the whole list rather than on nothing. */
    var slugOf = function (text) {
      return (text || '').toLowerCase().replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    };
    var valueForSlug = function (select, slug) {
      if (!slug) { return null; }
      for (var i = 0; i < select.options.length; i++) {
        if (slugOf(select.options[i].value) === slug) { return select.options[i].value; }
      }
      return null;
    };
    var readFilterParams = function () {
      var params = new URLSearchParams(window.location.search);
      var chosenGroup = valueForSlug(groupSelect, params.get('group'));
      var chosenLevel = valueForSlug(levelSelect, params.get('level'));
      if (chosenGroup !== null) { groupSelect.value = chosenGroup; }
      if (chosenLevel !== null) { levelSelect.value = chosenLevel; }
    };
    var writeFilterParams = function () {
      if (!window.history || !window.history.replaceState) { return; }
      var parts = [];
      if (groupSelect.value !== 'all') { parts.push('group=' + slugOf(groupSelect.value)); }
      if (levelSelect.value !== 'all') { parts.push('level=' + slugOf(levelSelect.value)); }
      /* The language is part of the address too, so a Hindi reader who copies
         it sends a Hindi page. The filters must not drop it. */
      if (document.documentElement.getAttribute('data-lang') === 'hi') { parts.push('lang=hi'); }
      var address = window.location.pathname + (parts.length ? '?' + parts.join('&') : '') + window.location.hash;
      try { window.history.replaceState(null, '', address); } catch (error) { /* file: */ }
    };

    document.addEventListener('courses-updated', function () {
      readList();
      applyFilters();
    });

    groupSelect.addEventListener('change', applyFilters);
    levelSelect.addEventListener('change', applyFilters);
    resetButton.addEventListener('click', function (event) {
      event.preventDefault();
      groupSelect.value = 'all';
      levelSelect.value = 'all';
      applyFilters();
    });

    readFilterParams();
    applyFilters();
  }

  /* ---------- A form slot that never loaded still says something honest ---------- */

  var formSlot = document.getElementById('form-slot');
  var formSlotStatus = document.getElementById('form-slot-status');

  if (formSlot && formSlotStatus) {
    var startingText = formSlotStatus.textContent;
    window.setTimeout(function () {
      if (formSlot.querySelector('form')) { return; }
      if (formSlotStatus.textContent !== startingText) { return; }
      var fallbackId = formSlot.getAttribute('data-fallback');
      var fallback = fallbackId ? document.getElementById(fallbackId) : null;
      if (fallback) {
        fallback.hidden = false;
        formSlotStatus.textContent = '';
        return;
      }
      formSlotStatus.textContent = say(
        'The list of workshops could not be read just now. Please try again in a few minutes, or write to ' + EMAIL + '.',
        'वर्कशॉप की सूची अभी पढ़ी नहीं जा सकी। कुछ मिनट बाद दोबारा कोशिश करें, या ' + EMAIL + ' पर लिखें।');
    }, 10000);
  }

  /* ---------- Download page: read the newest release, keep the written-in one if that fails ---------- */

  var releaseVersion = document.getElementById('app-release-version');
  var releaseSize = document.getElementById('app-release-size');
  var releaseLink = document.getElementById('app-download');
  var releaseNote = document.getElementById('app-release-note');

  if (releaseVersion && releaseLink) {
    var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    var DOWNLOAD_PREFIX = 'https://github.com/sanga-akh/accessible-study-hub-releases/releases/download/';

    var setLine = function (element, english, hindi) {
      if (!element) { return; }
      element.setAttribute('data-en', english);
      element.setAttribute('data-hi', hindi);
      element.textContent = hindiNow() ? hindi : english;
    };

    var releaseFailed = function () {
      if (releaseNote) { releaseNote.hidden = false; }
    };

    var controller = window.AbortController ? new window.AbortController() : null;
    var stopWaiting = controller ? window.setTimeout(function () { controller.abort(); }, 8000) : null;

    fetch('https://api.github.com/repos/sanga-akh/accessible-study-hub-releases/releases?per_page=10', {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) { throw new Error('read failed'); }
      return response.json();
    }).then(function (releases) {
      if (stopWaiting) { window.clearTimeout(stopWaiting); }
      if (!Array.isArray(releases)) { throw new Error('unexpected answer'); }

      var release = null;
      releases.forEach(function (item) {
        if (release || !item || item.draft || item.prerelease) { return; }
        if (!/^v?\d+\.\d+\.\d+$/.test(String(item.tag_name || ''))) { return; }
        release = item;
      });
      if (!release) { throw new Error('no release'); }

      var asset = null;
      (release.assets || []).forEach(function (item) {
        if (asset || !item || typeof item.browser_download_url !== 'string') { return; }
        if (!/\.apk$/i.test(item.name || '') || /-play\.apk$/i.test(item.name || '')) { return; }
        if (item.browser_download_url.indexOf(DOWNLOAD_PREFIX) !== 0) { return; }
        asset = item;
      });
      if (!asset) { throw new Error('no install file'); }

      var version = String(release.tag_name).replace(/^v/, '');
      var when = new Date(release.published_at);
      var megabytes = Math.round((asset.size || 0) / 1000000);
      var dateEn = '';
      var dateHi = '';
      if (!isNaN(when.getTime())) {
        dateEn = when.getUTCDate() + ' ' + MONTHS_EN[when.getUTCMonth()] + ' ' + when.getUTCFullYear();
        dateHi = when.getUTCDate() + ' ' + MONTHS_HI[when.getUTCMonth()] + ' ' + when.getUTCFullYear();
      }

      setLine(releaseVersion,
        'Version ' + version + (dateEn ? ', published on ' + dateEn + '.' : '.'),
        'संस्करण ' + version + (dateHi ? ', ' + dateHi + ' को प्रकाशित।' : '।'));
      if (megabytes > 0) {
        setLine(releaseSize,
          ' The file is about ' + megabytes + ' megabytes.',
          ' फ़ाइल लगभग ' + megabytes + ' मेगाबाइट की है।');
      }
      releaseLink.setAttribute('href', asset.browser_download_url);
      setLine(releaseLink,
        'Download ' + asset.name + ' (this link is on GitHub, and it stays in this window)',
        asset.name + ' डाउनलोड करें (यह लिंक GitHub पर है और इसी विंडो में खुलेगा)');
      if (releaseNote) { releaseNote.hidden = true; }
    }).catch(function () {
      if (stopWaiting) { window.clearTimeout(stopWaiting); }
      releaseFailed();
    });
  }

  /* ---------- Registrations: validate, then hand the details to email ---------- */

  var forms = document.querySelectorAll('form.mailto-form');

  /* Gives the message in one language on request, so a message already on the
     page can carry both and follow the language switch. */
  var pickMessage = function (lang, english, hindi) { return lang === 'hi' ? hindi : english; };

  var messageFor = function (field, lang) {
    var kind = field.getAttribute('data-validate') || 'required';
    var value = (field.value || '').replace(/^\s+|\s+$/g, '');

    if (kind === 'group') {
      var radios = document.querySelectorAll('input[name="' + field.getAttribute('data-group-name') + '"]');
      var checked = Array.prototype.some.call(radios, function (radio) { return radio.checked; });
      return checked ? '' : (fieldMessage(field, lang) || pickMessage(lang, 'Choose one of these options.', 'इनमें से एक चुनें।'));
    }
    if (value === '') {
      return fieldMessage(field, lang) || pickMessage(lang, 'Fill in this field.', 'यह खाना भरें।');
    }
    if (kind === 'phone') {
      var digits = value.replace(/[^0-9]/g, '');
      if (digits.length < 7 || digits.length > 15 || /[^0-9 +()\-]/.test(value)) {
        return fieldMessage(field, lang) || pickMessage(lang, 'Enter a phone number using digits only.', 'फ़ोन नंबर में सिर्फ़ अंक लिखें।');
      }
    }
    if (kind === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        return fieldMessage(field, lang) || pickMessage(lang, 'Enter an email address, for example name@example.com.', 'ईमेल पता लिखें, जैसे name@example.com।');
      }
    }
    if (kind === 'choice') {
      if (field.value === '') {
        return fieldMessage(field, lang) || pickMessage(lang, 'Choose one of the options.', 'इनमें से एक विकल्प चुनें।');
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
      /* The stored and emailed course name stays the English catalogue name,
         whatever language the page is being read in. */
      payload.course = chosen ? chosen.value : '';
      payload.courseTitle = chosen ? chosen.value : '';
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

  var TOO_LONG = 1800;

  var offerEmail = function (form, status, message) {
    var href = buildMailto(form);
    if (href.length > TOO_LONG) {
      status.textContent = message + say(
        ' Your answer is too long to open in an email app. Please email ' + EMAIL + ' and paste it there. Nothing you typed is lost.',
        ' आपका जवाब इतना लंबा है कि ईमेल ऐप में नहीं खुल सकता। कृपया ' + EMAIL + ' पर ईमेल करें और उसे वहाँ चिपकाएँ। आपने जो लिखा है वह कहीं नहीं गया।');
      return;
    }
    status.textContent = message + say(' You can send the same details by email instead: ', ' आप यही जानकारियाँ ईमेल से भी भेज सकते हैं: ');
    var link = document.createElement('a');
    link.href = href;
    link.textContent = say('send this registration by email', 'यह रजिस्ट्रेशन ईमेल से भेजें');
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
        value = field.value || (field.options[field.selectedIndex] ? field.options[field.selectedIndex].text : '');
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
    var submitButton = form.querySelector('button[type="submit"]');
    var busy = false;

    var setBusy = function (value) {
      busy = value;
      if (!submitButton) { return; }
      if (value) {
        submitButton.setAttribute('aria-disabled', 'true');
      } else {
        submitButton.removeAttribute('aria-disabled');
      }
    };

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (busy) { return; }

      var problems = [];

      Array.prototype.forEach.call(form.querySelectorAll('.field-error'), function (element) {
        element.textContent = '';
        element.hidden = true;
      });
      Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (element) {
        element.removeAttribute('aria-invalid');
      });
      /* Take the last error's id back out of aria-describedby, so a field that
         is now correct is not still read with a message that has gone. */
      Array.prototype.forEach.call(form.querySelectorAll('[data-validate]'), function (field) {
        var errorId = field.getAttribute('data-error-id');
        if (!errorId) { return; }
        var kept = (field.getAttribute('aria-describedby') || '').split(/\s+/)
          .filter(function (id) { return id && id !== errorId; });
        if (kept.length) { field.setAttribute('aria-describedby', kept.join(' ')); }
        else { field.removeAttribute('aria-describedby'); }
      });
      status.textContent = '';

      Array.prototype.forEach.call(form.querySelectorAll('[data-validate]'), function (field) {
        var message = messageFor(field, 'en');
        var messageHi = messageFor(field, 'hi');
        if (message) {
          problems.push({ field: field, message: message, messageHi: messageHi });
          field.setAttribute('aria-invalid', 'true');
          var errorId = field.getAttribute('data-error-id');
          var errorElement = errorId ? document.getElementById(errorId) : null;
          if (errorElement) {
            errorElement.setAttribute('data-en', 'Error: ' + message);
            errorElement.setAttribute('data-hi', 'गलती: ' + messageHi);
            errorElement.textContent = say('Error: ', 'गलती: ') + (hindiNow() ? messageHi : message);
            errorElement.hidden = false;
            /* Link the message to the field, so it is read again when someone
               comes back to the field rather than only in the summary. */
            var described = (field.getAttribute('aria-describedby') || '').split(/\s+/)
              .filter(function (id) { return id && id !== errorId; });
            described.push(errorId);
            field.setAttribute('aria-describedby', described.join(' '));
          }
        }
      });

      if (problems.length > 0) {
        summary.textContent = '';
        var heading = document.createElement('h3');
        heading.setAttribute('data-en', 'There is a problem');
        heading.setAttribute('data-hi', 'एक समस्या है');
        heading.textContent = say('There is a problem', 'एक समस्या है');
        summary.appendChild(heading);
        var list = document.createElement('ol');
        problems.forEach(function (problem) {
          var item = document.createElement('li');
          /* A group of radio buttons is a fieldset, which may have no id: give
             it one so the link has a real target instead of a bare "#". */
          if (!problem.field.id) { problem.field.id = 'ash-problem-' + (problems.indexOf(problem) + 1); }
          var link = document.createElement('a');
          link.href = '#' + problem.field.id;
          link.setAttribute('data-en', problem.message);
          link.setAttribute('data-hi', problem.messageHi || problem.message);
          link.textContent = hindiNow() ? (problem.messageHi || problem.message) : problem.message;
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
        setBusy(true);
        status.textContent = say('Saving your registration to your account.', 'आपका रजिस्ट्रेशन आपके खाते में सुरक्षित किया जा रहा है।');
        window.ASH_SAVE(payload).then(function (reference) {
          status.textContent = say(
            'Your registration is saved to your account. The reference is ' + reference + '. We reply to ' + payload.email + '.',
            'आपका रजिस्ट्रेशन आपके खाते में सुरक्षित हो गया है। संदर्भ संख्या ' + reference + ' है। हम ' + payload.email + ' पर जवाब देते हैं।');
          form.reset();
          setBusy(false);
        }).catch(function (error) {
          setBusy(false);
          if (error && error.code === 'permission-denied') {
            offerEmail(form, status, say('The registration could not be saved to your account just now.', 'रजिस्ट्रेशन अभी आपके खाते में सुरक्षित नहीं हो सका।'));
          } else {
            offerEmail(form, status, say('The registration could not be saved to your account just now.', 'रजिस्ट्रेशन अभी आपके खाते में सुरक्षित नहीं हो सका।'));
          }
        });
        return;
      }

      var href = buildMailto(form);
      if (href.length > TOO_LONG) {
        status.textContent = say(
          'Your answer is too long to open in an email app. Please email ' + EMAIL + ' and paste it there. Nothing you typed is lost, and the form still has it.',
          'आपका जवाब इतना लंबा है कि ईमेल ऐप में नहीं खुल सकता। कृपया ' + EMAIL + ' पर ईमेल करें और उसे वहाँ चिपकाएँ। आपने जो लिखा है वह कहीं नहीं गया, और फ़ॉर्म में अभी भी मौजूद है।');
        return;
      }
      status.textContent = say(
        'Opening your email app with these details. Press Send there to send it to us. If nothing opened, email ' + EMAIL + ' with the same details.',
        'आपका ईमेल ऐप इन जानकारियों के साथ खुल रहा है। वहाँ भेजें दबाएँ। अगर कुछ नहीं खुला, तो यही जानकारियाँ ' + EMAIL + ' पर भेजें।');
      window.location.href = href;
    });
  });

  /* ---------- Course page tabs: the WAI-ARIA tabs pattern, automatic ----------
     Arrow keys move and select, Home and End jump to the ends, Tab leaves the
     tab list for the open panel. The hash follows the tab without moving focus
     and without scrolling. With JavaScript off none of this runs, the tab list
     stays hidden, and every panel is simply in the page. */

  Array.prototype.forEach.call(document.querySelectorAll('[data-course-tabs], [data-aria-tabs]'), function (wrapper) {
    var tabs = Array.prototype.slice.call(wrapper.querySelectorAll('[role="tab"]'));
    var panels = Array.prototype.slice.call(wrapper.querySelectorAll('[role="tabpanel"]'));
    if (!tabs.length || tabs.length !== panels.length) { return; }

    var select = function (index, moveFocus, updateHash) {
      tabs.forEach(function (tab, i) {
        var chosen = i === index;
        tab.setAttribute('aria-selected', chosen ? 'true' : 'false');
        tab.setAttribute('tabindex', chosen ? '0' : '-1');
        panels[i].setAttribute('data-active', chosen ? 'true' : 'false');
      });
      if (moveFocus) { tabs[index].focus(); }
      if (updateHash) {
        var name = tabs[index].id.replace('tab-', '');
        try { window.history.replaceState(null, '', '#' + name); } catch (error) { /* file: or old browser */ }
      }
    };

    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () { select(index, false, true); });
      tab.addEventListener('keydown', function (event) {
        var next = null;
        if (event.key === 'ArrowRight') { next = (index + 1) % tabs.length; }
        else if (event.key === 'ArrowLeft') { next = (index - 1 + tabs.length) % tabs.length; }
        else if (event.key === 'Home') { next = 0; }
        else if (event.key === 'End') { next = tabs.length - 1; }
        if (next === null) { return; }
        event.preventDefault();
        select(next, true, true);
      });
    });

    var fromHash = function () {
      var name = (window.location.hash || '').replace('#', '');
      if (!name) { return -1; }
      var found = -1;
      tabs.forEach(function (tab, i) { if (tab.id === 'tab-' + name) { found = i; } });
      if (found >= 0) { return found; }
      /* A link can name any heading inside a section, not only the section, so
         open the panel that holds it. */
      var target = document.getElementById(name);
      if (!target) { return -1; }
      tabs.forEach(function (tab, i) {
        var panel = document.getElementById(tab.getAttribute('aria-controls'));
        if (panel && panel.contains(target)) { found = i; }
      });
      return found;
    };
    var start = fromHash();
    select(start >= 0 ? start : 0, false, false);
    if (window.location.hash && window.location.hash.length > 1) {
      var jump = document.getElementById(window.location.hash.slice(1));
      if (jump) { jump.scrollIntoView(); }
    }
  });

  /* ---------- Enrolment: the chooser builds the form's prefill ---------- */

  /* The course and the format chosen on the page are carried into the Google
     Form's own prefill, so the visitor answers them once. The link keeps a
     plain href in the page, so it still opens the form with nothing chosen if
     this script never runs. */
  (function () {
    var open = document.getElementById('enrol-open');
    var course = document.getElementById('enrol-course');
    if (!open || !course) { return; }

    var formUrl = open.getAttribute('data-form');
    var courseEntry = open.getAttribute('data-entry-course');
    var formatEntry = open.getAttribute('data-entry-format');
    /* The form's own wording for its two choices; nothing is invented here. */
    var FORMAT = { live: 'Live with a group', recorded: 'Recorded' };

    var build = function () {
      var url = formUrl + '?usp=pp_url';
      if (course.value) {
        url += '&' + courseEntry + '=' + encodeURIComponent(course.value);
      }
      var chosen = document.querySelector('input[name="enrol-format"]:checked');
      var word = chosen ? (FORMAT[chosen.value] || '') : '';
      if (word) {
        url += '&' + formatEntry + '=' + encodeURIComponent(word);
      }
      open.setAttribute('href', url);
    };

    course.addEventListener('change', build);
    Array.prototype.forEach.call(
      document.querySelectorAll('input[name="enrol-format"]'),
      function (radio) { radio.addEventListener('change', build); }
    );
    /* Building on focus as well as on change means a keyboard visitor who tabs
       to the link and presses Enter gets the answers they have already given. */
    open.addEventListener('focus', build);
    open.addEventListener('click', build);
    build();
  }());

}());
