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

/* The search boxes register their filter here so the count beside each box can
   be rewritten whenever the rows change, not only when someone types. */
var searchAppliers = [];
var chipPaints = [];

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

/* An empty state follows the rows it speaks for, and nothing else. The page's
   own script also hides and shows these, but that is a second opinion: if the
   two ever disagree, the rows win, because the rows are what the person can
   count. This is the check that stops "No course requests are waiting" sitting
   under two requests. */
function syncEmptyStates() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-empty-for]'), function (empty) {
    var target = byId(empty.getAttribute('data-empty-for'));
    if (!target) { return; }
    var count = target.tagName === 'TBODY'
      ? target.querySelectorAll('tr').length
      : target.querySelectorAll('li').length;
    if (count > 0) { empty.setAttribute('hidden', ''); }
    else { empty.removeAttribute('hidden'); }
  });
}

function updateCounts() {
  syncEmptyStates();
  // A search box opened before the rows arrived would otherwise keep saying
  // "0 rows" over a full table: the count beside it is written from the rows,
  // so it is rewritten whenever the rows change.
  if (searchAppliers) { searchAppliers.forEach(function (apply) { apply(); }); }
  if (chipPaints) { chipPaints.forEach(function (paint) { paint(); }); }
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

/* ---------------------------------------------------------- table tools (Doc 5)

   Two small things over a table the page has already filled: a search box that
   hides rows, and a CSV of what is left. Both work on the rendered rows, so
   neither can show a row that is not there, and neither asks Firebase for
   anything.

   The markup opts in: an input with data-filters="<tbody id>" filters that body,
   and a button with data-csv="<table id>" downloads it. Nothing is wired by
   guesswork, so a table without the markup behaves exactly as before. */

function rowsOf(bodyId) {
  var body = byId(bodyId);
  return body ? Array.prototype.slice.call(body.querySelectorAll('tr')) : [];
}

function wireSearch(input) {
  var bodyId = input.getAttribute('data-filters');
  var status = document.getElementById(input.id + '-status');
  var apply = function () {
    var needle = (input.value || '').trim().toLowerCase();
    var shown = 0;
    rowsOf(bodyId).forEach(function (row) {
      var match = !needle || row.textContent.toLowerCase().indexOf(needle) !== -1;
      if (match) { row.removeAttribute('data-search-miss'); }
      else { row.setAttribute('data-search-miss', 'no'); }
    });
    rowsOf(bodyId).forEach(function (row) {
      var bySearch = !row.hasAttribute('data-search-miss');
      var byChip = row.getAttribute('data-chip-match') !== 'no';
      if (bySearch && byChip) { row.removeAttribute('hidden'); shown += 1; }
      else { row.setAttribute('hidden', ''); }
    });
    if (status) {
      var total = rowsOf(bodyId).length;
      status.textContent = needle
        ? say(shown + ' of ' + total + ' rows match.', total + ' में से ' + shown + ' पंक्तियाँ मिलीं।')
        : say(total === 1 ? '1 row.' : total + ' rows.', total === 1 ? '1 पंक्ति।' : total + ' पंक्तियाँ।');
    }
  };
  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
  searchAppliers.push(apply);
  apply();
}

function csvCell(value) {
  var clean = String(value === null || value === undefined ? '' : value).replace(/\s+/g, ' ').trim();
  // A cell that starts with = + - or @ is a formula to a spreadsheet, so a
  // course title beginning with a minus sign would run as one. The apostrophe
  // makes it text, and it is quoted so the apostrophe is not stripped.
  if (/^[=+\-@\t\r]/.test(clean)) { return '"\'' + clean.replace(/"/g, '""') + '"'; }
  if (/[",\n]/.test(clean)) { return '"' + clean.replace(/"/g, '""') + '"'; }
  return clean;
}

function wireCsv(button) {
  var table = byId(button.getAttribute('data-csv'));
  if (!table) { return; }
  button.addEventListener('click', function () {
    var lines = [];
    Array.prototype.forEach.call(table.querySelectorAll('tr'), function (row) {
      if (row.hasAttribute('hidden')) { return; }
      var cells = Array.prototype.slice.call(row.querySelectorAll('th, td'));
      if (!cells.length) { return; }
      lines.push(cells.map(function (cell) { return csvCell(cell.textContent); }).join(','));
    });
    var name = button.getAttribute('data-csv-name') || 'accessible-study-hub.csv';
    var blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    announce(say('The table was downloaded as a CSV file.', 'तालिका CSV फ़ाइल में डाउनलोड हो गई।'));
  });
}

/* Status chips. The values are read from the column itself, never written into
   the page: a chip exists because a row in that state exists, so a chip can
   never offer a state the table has never held, and one that disappears from
   the data disappears from the chips. The markup says which column to read:
   data-chips="<tbody id>" data-chip-col="<1-based column>". */
function wireChips(holder) {
  var bodyId = holder.getAttribute('data-chips');
  var column = parseInt(holder.getAttribute('data-chip-col'), 10) - 1;
  if (!bodyId || isNaN(column)) { return; }
  var current = '';

  function cellText(row) {
    var cells = row.querySelectorAll('td');
    return cells[column] ? cells[column].textContent.trim() : '';
  }

  function paint() {
    var rows = rowsOf(bodyId);
    var counts = {};
    var order = [];
    rows.forEach(function (row) {
      var value = cellText(row);
      if (!value) { return; }
      if (!(value in counts)) { order.push(value); counts[value] = 0; }
      counts[value] += 1;
    });
    if (current && !(current in counts)) { current = ''; }
    holder.innerHTML = '';
    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'button secondary ash-chip';
    all.setAttribute('aria-pressed', current === '' ? 'true' : 'false');
    all.textContent = say('All (' + rows.length + ')', 'सभी (' + rows.length + ')');
    all.addEventListener('click', function () { current = ''; paint(); });
    holder.appendChild(all);
    order.forEach(function (value) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'button secondary ash-chip';
      chip.setAttribute('aria-pressed', current === value ? 'true' : 'false');
      chip.textContent = value + ' (' + counts[value] + ')';
      chip.addEventListener('click', function () { current = current === value ? '' : value; paint(); });
      holder.appendChild(chip);
    });
    rows.forEach(function (row) {
      var match = !current || cellText(row) === current;
      row.setAttribute('data-chip-hidden', match ? 'false' : 'true');
      if (match) { row.removeAttribute('data-chip-match'); } else { row.setAttribute('data-chip-match', 'no'); }
    });
    applyRowVisibility(bodyId);
  }

  chipPaints.push(paint);
  paint();
}

/* A row is shown only when both the search box and the chips accept it. Two
   filters, one decision, so neither can quietly undo the other. */
function applyRowVisibility(bodyId) {
  rowsOf(bodyId).forEach(function (row) {
    // The search verdict is the attribute, not the current hidden state: the
    // hidden state is this function's own output, so reading it back would make
    // one filter's decision outlive the other's change.
    var bySearch = !row.hasAttribute('data-search-miss');
    var byChip = row.getAttribute('data-chip-match') !== 'no';
    if (bySearch && byChip) { row.removeAttribute('hidden'); }
    else { row.setAttribute('hidden', ''); }
  });
}

function wireTableTools() {
  Array.prototype.forEach.call(document.querySelectorAll('input[data-filters]'), wireSearch);
  Array.prototype.forEach.call(document.querySelectorAll('button[data-csv]'), wireCsv);
  Array.prototype.forEach.call(document.querySelectorAll('[data-chips]'), wireChips);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', wireTableTools);
} else {
  wireTableTools();
}
