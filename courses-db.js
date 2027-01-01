/* The Courses page reads the catalogue from the courses collection.

   The static list build.py writes is the fallback and stays in the HTML: if the
   read fails, or comes back empty, this file changes nothing at all and the page
   a visitor sees is exactly the page the build produced. That is deliberate. A
   visitor on a slow or blocked connection must not meet an empty list.

   What the database cannot say is a course's status ("open now" or "coming
   soon"), because the collection has no status field. So a course that already
   has a card keeps the card's own status line, and a course that exists only in
   the database gets a card with its title, level, length, prices and its
   syllabus link when one is set, and no status line. Nothing is invented. */

import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getFirestore, collection, getDocs } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

var app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
var db = getFirestore(app);

function hindi() { return document.documentElement.getAttribute('data-lang') === 'hi'; }
function say(en, hi) { return hindi() ? hi : en; }

function rupees(amount) {
  if (amount === null || amount === undefined || amount === '') { return ''; }
  return Number(amount).toLocaleString('en-IN');
}

/* Replace the amount in a price cell and leave its two spans alone: the
   visually hidden "Rupees " and the aria-hidden "Rs " are what a screen reader
   reads, and rewriting the cell wholesale would drop them. */
function setPrice(cell, amount) {
  if (!cell) { return; }
  var amountText = rupees(amount);
  var last = cell.lastChild;
  if (last && last.nodeType === 3) {
    last.nodeValue = amountText;
  } else {
    cell.appendChild(document.createTextNode(amountText));
  }
}

/* The four facts are always Level, Length, Live price, Recorded price, in that
   order, in both languages. They are found by position and never by their
   label: in Hindi the labels are Hindi, and matching on English words made the
   prices keep whatever the card was built with, which is a wrong price shown to
   a Hindi reader. */
function facts(card) {
  var cells = card.querySelectorAll('.course-facts dd');
  return {
    level: cells[0] || null,
    length: cells[1] || null,
    live: cells[2] || null,
    recorded: cells[3] || null
  };
}

/* A value the database owns replaces the card's own text in both languages.
   data-hi is only rewritten when the value really changed, so a card the
   database did not touch keeps its Hindi wording. */
function setField(cell, value) {
  if (!cell || value === undefined || value === null || value === '') { return; }
  /* Compared against the card's English text, not against whatever is on screen:
     on a Hindi page the visible text is the Hindi twin, and comparing with that
     would replace a correct Hindi word with the database's English one every
     time the page loaded. */
  var english = cell.getAttribute('data-en');
  if (english === null) { english = cell.textContent; }
  if (english.trim() === String(value)) { return; }
  cell.textContent = value;
  cell.setAttribute('data-hi', value);
}

function updateCard(card, course) {
  var heading = card.querySelector('h3');
  if (heading && course.title) {
    var changed = heading.textContent.trim() !== course.title;
    heading.textContent = course.title;
    /* The Hindi twin is the catalogue's Hindi title. When the database renames a
       course, the Hindi title it carried no longer describes it, so it is
       replaced by the new name rather than left to contradict the heading. */
    if (changed) { heading.setAttribute('data-hi', course.title); }
  }
  var cells = facts(card);
  setField(cells.level, course.level);
  setField(cells.length, course.length);
  setPrice(cells.live, course.livePrice);
  setPrice(cells.recorded, course.recordedPrice);
  if (course.group) { card.setAttribute('data-group', course.group); }
  if (course.level) { card.setAttribute('data-level', course.level); }
  var link = card.querySelector('.course-action a[href^="course-"]');
  if (link && course.syllabusUrl) { link.setAttribute('href', course.syllabusUrl); }
}

/* A course that exists only in the database. The card is cloned from one the
   build wrote, so its markup, its price spans and its classes are the same ones
   every other card has. */
function newCard(template, course) {
  var card = template.cloneNode(true);
  card.id = 'course-' + course.slug;
  card.setAttribute('data-group', course.group || '');
  card.setAttribute('data-level', course.level || '');
  var heading = card.querySelector('h3');
  if (heading) {
    heading.id = course.slug;
    heading.textContent = course.title || course.slug;
    heading.setAttribute('data-hi', course.title || course.slug);
  }
  var cells = facts(card);
  /* The clone carries the template's values, so these are set outright rather
     than compared: a course with no length must not inherit another course's. */
  if (cells.level) { cells.level.textContent = course.level || ''; cells.level.setAttribute('data-hi', course.level || ''); }
  if (cells.length) { cells.length.textContent = course.length || ''; cells.length.setAttribute('data-hi', course.length || ''); }
  setPrice(cells.live, course.livePrice);
  setPrice(cells.recorded, course.recordedPrice);
  var actions = card.querySelectorAll('.course-action');
  for (var i = 1; i < actions.length; i += 1) {
    /* The status line and the enrol link belong to the catalogue the build
       wrote. A database-only course has neither, and saying "open now" about it
       would be an invention. */
    actions[i].parentNode.removeChild(actions[i]);
  }
  var link = card.querySelector('.course-action a[href^="course-"]');
  if (link) {
    if (course.syllabusUrl) {
      link.setAttribute('href', course.syllabusUrl);
      var name = link.querySelector('.visually-hidden');
      if (name) { name.textContent = say(' for ' + (course.title || course.slug), ' — ' + (course.title || course.slug)); }
    } else {
      var paragraph = link.parentNode;
      paragraph.parentNode.removeChild(paragraph);
    }
  }
  return card;
}

/* The sentence above the list states the number of courses and groups, and the
   reader can see the list, so the sentence is recomputed from what is actually
   shown rather than left at whatever the build wrote. */
function updateCounts() {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.course'));
  var total = cards.length;
  var groups = {};
  cards.forEach(function (card) {
    var group = card.getAttribute('data-group') || '';
    if (group) { groups[group] = true; }
  });
  var groupCount = Object.keys(groups).length;
  var lead = document.querySelector('.page-header .lead, .lead');
  if (lead) {
    var english = total + (total === 1 ? ' course in ' : ' courses in ') + groupCount +
      (groupCount === 1 ? ' group.' : ' groups.') +
      ' Every course shows its level, its length, its live price and its recorded price.';
    var hindiText = groupCount + ' समूहों में ' + total + ' कोर्स। हर कोर्स पर उसका स्तर, अवधि, लाइव कीमत और रिकॉर्डेड कीमत दिखाई गई है।';
    lead.setAttribute('data-hi', hindiText);
    lead.textContent = hindi() ? hindiText : english;
  }
  return total;
}

function announce(count) {
  var line = document.getElementById('filter-status');
  if (!line) { return; }
  var english = 'Showing all ' + count + (count === 1 ? ' course.' : ' courses.');
  var hindiText = 'सभी ' + count + ' कोर्स दिखाए जा रहे हैं।';
  line.setAttribute('data-hi', hindiText);
  line.textContent = hindi() ? hindiText : english;
}

getDocs(collection(db, 'courses')).then(function (snapshot) {
  var courses = [];
  snapshot.forEach(function (item) { courses.push(Object.assign({ slug: item.id }, item.data())); });
  if (!courses.length) { return; }
  var list = document.querySelector('ul.course-list, #course-list, ul[role="list"].courses');
  var cards = document.querySelectorAll('li.course');
  if (!cards.length) { return; }
  var parent = cards[0].parentNode;
  var template = cards[0];
  var bySlug = {};
  courses.forEach(function (course) { bySlug[course.slug] = course; });

  var kept = 0;
  Array.prototype.forEach.call(cards, function (card) {
    var slug = card.id.replace(/^course-/, '');
    var course = bySlug[slug];
    if (!course) { return; }
    if (course.listed === false || course.archived === true) {
      card.parentNode.removeChild(card);
      delete bySlug[slug];
      return;
    }
    updateCard(card, course);
    delete bySlug[slug];
    kept += 1;
  });

  var sections = Array.prototype.slice.call(document.querySelectorAll('.course-group'));
  var groupNumber = sections.length;
  var sectionFor = function (group) {
    var found = null;
    sections.forEach(function (section) {
      var heading = section.querySelector('h2');
      if (!found && heading && (heading.textContent || '').trim() === group) { found = section; }
    });
    if (found) { return found.querySelector('ul'); }
    /* A group that has no section yet gets one, so a new course cannot appear
       under the wrong heading. */
    var section = document.createElement('section');
    section.className = 'course-group';
    groupNumber += 1;
    var id = 'group-db-' + groupNumber;
    section.setAttribute('aria-labelledby', id);
    var heading = document.createElement('h2');
    heading.id = id;
    heading.textContent = group || say('Other courses', 'दूसरे कोर्स');
    heading.setAttribute('data-hi', heading.textContent);
    var list = document.createElement('ul');
    list.className = 'course-list';
    list.setAttribute('role', 'list');
    section.appendChild(heading);
    section.appendChild(list);
    var lastSection = sections[sections.length - 1];
    if (lastSection && lastSection.parentNode) { lastSection.parentNode.insertBefore(section, lastSection.nextSibling); }
    else { parent.parentNode.appendChild(section); }
    sections.push(section);
    return list;
  };

  Object.keys(bySlug).forEach(function (slug) {
    var course = bySlug[slug];
    if (course.listed === false || course.archived === true) { return; }
    sectionFor(course.group || '').appendChild(newCard(template, course));
    kept += 1;
  });

  courses.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  updateCounts();
  announce(document.querySelectorAll('.course').length);
  /* The filter on this page reads the cards' data attributes, so it has to be
     told the list changed. It is a plain event, not a reload. */
  document.dispatchEvent(new CustomEvent('courses-updated'));
}).catch(function (error) {
  /* The static list stays exactly as the build wrote it. */
  if (window.console && console.warn) {
    console.warn('catalogue read failed, showing the built list', error && error.code ? error.code : error);
  }
});
