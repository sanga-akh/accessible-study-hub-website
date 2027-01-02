/* The app shell every dashboard shares: the sidebar of tabs, the top bar, the
   hash routing, the counters and the profile lines.

   This lives in its own file because all four dashboards carry the same shell,
   and two of them (the admin console) load a different data script. It is a
   module with no imports and no Firebase of its own: it reads the page it is
   on, so the same file serves the student, personal, instructor and admin
   pages.

   What it never does: invent a number. Every counter is the length of a list or
   a table that the page's own script has filled. */

function hindi() {
  return document.documentElement.getAttribute('data-lang') === 'hi';
}
function say(english, hindiText) {
  return hindi() ? hindiText : english;
}
function byId(id) { return document.getElementById(id); }
function text(node, value) { if (node) { node.textContent = value; } }
function announce(message) { text(byId('dash-status'), message); }

/* ---------------------------------------------------------------- the app shell

   Doc 4 turns the two member dashboards into a sidebar-and-tabs workspace. The
   panels are already in the page; this code decides which one is shown, keeps
   the address bar in step, and counts what the lists actually hold.

   Rules this file keeps:
   - The panels are hidden with the `hidden` attribute, never with a class, so an
     inactive panel is out of the browse order for NVDA and JAWS, not just off
     the screen.
   - The tab buttons carry aria-current="page" for the one that is open, and the
     heading in the top bar says that tab's own name.
   - Nothing here counts a course, a payment or a registration that is not in
     the list. The counters are read from the rendered list itself, so a number
     on screen is always a number of real items, and it updates whenever the
     data finishes loading.
   - The page keeps ONE h1, the page title. The tab name is an h2 in the top
     bar, because a second h1 on one page is a document-outline fault. */

var TAB_NAMES = {
  overview: ['Dashboard', 'डैशबोर्ड'],
  enrolments: ['Enrolments', 'दाख़िले'],
  reports: ['Reports', 'रिपोर्ट'],
  accounts: ['Accounts', 'खाते'],
  messages: ['Messages', 'संदेश'],
  requests: ['Course requests', 'कोर्स अनुरोध'],
  courses: ['My courses', 'मेरे कोर्स'],
  assignments: ['Assignments', 'असाइनमेंट'],
  payments: ['Payments and requests', 'भुगतान और अनुरोध'],
  registrations: ['Registrations', 'रजिस्ट्रेशन'],
  certificates: ['Certificates', 'प्रमाणपत्र'],
  schedule: ['Schedule and notices', 'क्लास और सूचनाएँ'],
  organisation: ['Organisation', 'संस्था'],
  profile: ['Profile', 'प्रोफ़ाइल'],
  settings: ['Settings', 'सेटिंग']
};

function tabButtons() {
  return Array.prototype.slice.call(document.querySelectorAll('[data-tab-button]'));
}
function tabPanels() {
  return Array.prototype.slice.call(document.querySelectorAll('[data-tab-panel]'));
}

function tabName(id) {
  var pair = TAB_NAMES[id];
  return pair ? say(pair[0], pair[1]) : id;
}

function activateTab(id, moveFocus) {
  var panels = tabPanels();
  if (!panels.length) { return; }
  var known = panels.some(function (panel) { return panel.getAttribute('data-tab-panel') === id; });
  if (!known) { id = panels[0].getAttribute('data-tab-panel'); }
  panels.forEach(function (panel) {
    if (panel.getAttribute('data-tab-panel') === id) { panel.removeAttribute('hidden'); }
    else { panel.setAttribute('hidden', ''); }
  });
  tabButtons().forEach(function (button) {
    var on = button.getAttribute('data-tab-button') === id;
    if (on) { button.setAttribute('aria-current', 'page'); }
    else { button.removeAttribute('aria-current'); }
  });
  text(byId('dash-active-title'), tabName(id));
  var heading = document.getElementById('dash-active-title');
  if (heading) {
    var hindiNow = document.documentElement.getAttribute('data-lang') === 'hi';
    var pair = TAB_NAMES[id];
    if (pair) { heading.setAttribute('data-hi', pair[1]); }
  }
  var panel = document.querySelector('[data-tab-panel="' + id + '"]');
  var panelHeading = panel ? panel.querySelector('h2') : null;
  if (moveFocus && panelHeading) {
    panelHeading.setAttribute('tabindex', '-1');
    panelHeading.focus();
  }
  announce(tabName(id) + say(' shown.', ' खुल गया।'));
  closeDrawer(false);
}

function tabFromHash() {
  var raw = (window.location.hash || '').replace('#', '');
  if (!raw) { return ''; }
  var found = tabPanels().some(function (panel) { return panel.getAttribute('data-tab-panel') === raw; });
  return found ? raw : '';
}

/* The drawer. It is a real button that opens and closes the sidebar below the
   top bar on a phone; Escape closes it and puts focus back on the button. The
   sidebar is only hidden once this script has said so, so a page whose script
   did not run still shows its tabs. */
var drawerButton = byId('dash-drawer-toggle');
var sidebar = byId('dash-sidebar');

function drawerOpen() {
  return !sidebar || sidebar.getAttribute('data-open') !== 'false';
}
function setDrawer(open, moveFocus) {
  if (!sidebar || !drawerButton) { return; }
  sidebar.setAttribute('data-open', open ? 'true' : 'false');
  drawerButton.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (moveFocus) {
    if (open) {
      var first = sidebar.querySelector('[data-tab-button]');
      if (first) { first.focus(); }
    } else {
      drawerButton.focus();
    }
  }
}
function closeDrawer(moveFocus) {
  if (window.matchMedia && window.matchMedia('(max-width: 56rem)').matches) {
    setDrawer(false, moveFocus);
  }
}

/* The four counters are read off the rendered lists, so they cannot disagree
   with what is on the page. */
function countItems(id) {
  var list = byId(id);
  return list ? list.querySelectorAll('li').length : 0;
}

function firstCourseLink() {
  var list = byId('panel-courses-list');
  if (!list) { return null; }
  return list.querySelector('li a');
}

function countRows(id) {
  var body = byId(id);
  return body ? body.querySelectorAll('tr').length : 0;
}

function updateCounts() {
  // The instructor and admin pages hold tables, not lists: a course, an
  // enrolment or a request is a row there. Whichever shape the page has, the
  // number on screen is the number of real rows, read from the page itself.
  if (byId('courses-body')) { text(byId('kpi-courses'), String(countRows('courses-body'))); }
  if (byId('enrolments-body')) { text(byId('kpi-enrolments'), String(countRows('enrolments-body'))); }
  if (byId('requests-body')) { text(byId('kpi-requests'), String(countRows('requests-body'))); }
  if (byId('reports-body')) { text(byId('kpi-reports'), String(countRows('reports-body'))); }
  if (byId('accounts-body')) { text(byId('kpi-accounts'), String(countRows('accounts-body'))); }
  if (byId('messages-body')) { text(byId('kpi-messages'), String(countRows('messages-body'))); }
  var courses = countItems('panel-courses-list');
  var work = countItems('panel-work-list');
  var payments = countItems('panel-payments-list');
  var regs = countItems('panel-regs-list');
  // A page has either lists or tables, never both. Writing the list count on a
  // table page would put a zero over a real number, so it is written only where
  // the list exists.
  if (byId('panel-courses-list')) { text(byId('kpi-courses'), String(courses)); }
  text(byId('kpi-work'), String(work));
  text(byId('kpi-payments'), String(payments));
  text(byId('kpi-regs'), String(regs));

  var link = firstCourseLink();
  var line = byId('dash-continue-line');
  var button = byId('dash-continue-link');
  if (link && line && button) {
    line.textContent = say('Your first course is ' + link.textContent + '.',
                           'आपका पहला कोर्स है ' + link.textContent + '।');
    button.setAttribute('href', link.getAttribute('href') || 'courses.html');
    button.textContent = say('Continue this course', 'यह कोर्स जारी रखें');
    button.setAttribute('data-hi', 'यह कोर्स जारी रखें');
  }
}

/* The profile tab shows what the account document holds and nothing else: no
   invented name, no invented phone. A field the account has not filled says so
   in its own line rather than showing a blank. */
function fillProfile(user, account) {
  var nameLine = byId('panel-profile-name');
  var emailLine = byId('panel-profile-email');
  var data = account || {};
  var name = data.displayName || data.name || '';
  if (nameLine) {
    nameLine.textContent = name
      ? say('Name: ' + name, 'नाम: ' + name)
      : say('Name: not filled in yet', 'नाम: अभी भरा नहीं है');
  }
  if (emailLine) {
    var email = (user && user.email) || '';
    emailLine.textContent = email
      ? say('Email: ' + email, 'ईमेल: ' + email)
      : say('Email: not shown for this account', 'ईमेल: इस खाते के लिए नहीं दिखता');
  }
  var avatar = byId('dash-avatar');
  var who = byId('dash-who');
  var source = name || email || '';
  if (avatar && source) {
    avatar.textContent = source.trim().charAt(0).toUpperCase();
  }
  if (who && source) {
    who.textContent = say('Signed in as ' + source, 'साइन इन: ' + source);
  }
  var greeting = byId('dash-greeting');
  if (greeting && name) {
    greeting.textContent = say('Welcome back, ' + name, 'वापसी पर स्वागत है, ' + name);
  }
}

/* Sign out is the site's own sign-out button in the header: pressing it here
   presses that one, so there is one sign-out path, not two. */
function wireSignOut() {
  Array.prototype.forEach.call(document.querySelectorAll('#dash-signout, #dash-signout-2'), function (button) {
    button.addEventListener('click', function () {
      var real = byId('account-signout');
      if (real) { real.click(); return; }
      window.location.href = 'account.html';
    });
  });
}

/* The language buttons press the header's own selector rather than keeping a
   second copy of the language logic. */
function wireLanguageButtons() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-set-lang]'), function (button) {
    button.addEventListener('click', function () {
      var select = byId('lang-select');
      var wanted = button.getAttribute('data-set-lang');
      if (!select) { return; }
      select.value = wanted;
      select.dispatchEvent(new Event('change'));
    });
  });
}

function initShell() {
  var panels = tabPanels();
  if (!panels.length) { return; }
  tabButtons().forEach(function (button) {
    button.addEventListener('click', function () {
      var id = button.getAttribute('data-tab-button');
      if (window.location.hash !== '#' + id) { window.location.hash = id; }
      activateTab(id, true);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-tab-link]'), function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      var id = link.getAttribute('data-tab-link');
      window.location.hash = id;
      activateTab(id, true);
    });
  });
  window.addEventListener('hashchange', function () {
    var id = tabFromHash();
    activateTab(id || panels[0].getAttribute('data-tab-panel'), false);
  });
  activateTab(tabFromHash() || panels[0].getAttribute('data-tab-panel'), false);

  if (drawerButton && sidebar) {
    if (window.matchMedia && window.matchMedia('(max-width: 56rem)').matches) {
      setDrawer(false, false);
    }
    drawerButton.addEventListener('click', function () { setDrawer(!drawerOpen(), true); });
    sidebar.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !drawerOpen() === false) { setDrawer(false, true); }
    });
  }

  wireSignOut();
  wireLanguageButtons();

  ['panel-courses-list', 'panel-work-list', 'panel-payments-list', 'panel-regs-list',
   'courses-body', 'enrolments-body', 'requests-body',
   'reports-body', 'accounts-body', 'messages-body'].forEach(function (id) {
    var list = byId(id);
    if (!list) { return; }
    if (window.MutationObserver) {
      new MutationObserver(updateCounts).observe(list, { childList: true });
    }
  });
  updateCounts();

  /* The language switch rewrites the page in place; the counters and the
     profile lines are written by this file, so they are written again. */
  document.addEventListener('ash:language', function () {
    updateCounts();
    var id = tabFromHash() || panels[0].getAttribute('data-tab-panel');
    activateTab(id, false);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShell);
} else {
  initShell();
}

/* The member pages build the account lines in dashboard.js, which calls this
   one after it has read the account document. */
window.ASH_SHELL = { fillProfile: fillProfile, activateTab: activateTab, updateCounts: updateCounts };
