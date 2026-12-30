/* Plain-word descriptions of a person's own records. Kept separate from the
   Firebase code so it can be tested without a browser.

   Nothing in here may throw. One odd record must not take the whole list down,
   and a value that is not text must never be read aloud as "[object Object]". */

var UNREADABLE = 'A record that could not be read';

/* Only real text or real numbers become words. Anything else (a map, a list,
   a function picked up by accident from an object's prototype) becomes ''. */
function text(value) {
  if (typeof value === 'string') { return value.trim(); }
  if (typeof value === 'number' && isFinite(value)) { return String(value); }
  return '';
}

export function prettySlug(slug) {
  var raw = text(slug);
  if (!raw) { return ''; }
  return raw.replace(/[-_]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
}

function asDate(value) {
  if (!value) { return ''; }
  var date = null;
  try {
    if (typeof value.toDate === 'function') { date = value.toDate(); }
    else if (typeof value === 'object' && value !== null && (typeof value.seconds === 'number' || (typeof value.seconds === 'string' && value.seconds.trim() !== ''))) {
      var seconds = Number(value.seconds);
      if (isFinite(seconds)) { date = new Date(seconds * 1000); }
    }
    else if (typeof value === 'string') { date = new Date(value); }
    if (!date || typeof date.getTime !== 'function' || isNaN(date.getTime())) { return ''; }
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (error) {
    return '';
  }
}

/* Runs one record at a time so a single bad record cannot empty the list. */
function eachRecord(docs, build) {
  var lines = [];
  if (!Array.isArray(docs)) { return lines; }
  docs.forEach(function (item) {
    try {
      var line = build(item && typeof item === 'object' ? item : {});
      if (line) { lines.push(line); }
    } catch (error) {
      lines.push(UNREADABLE);
    }
  });
  return lines;
}

function recordData(item) {
  return (item.data && typeof item.data === 'object') ? item.data : {};
}

export function describeCourses(docs, titles) {
  return eachRecord(docs, function (item) {
    var data = recordData(item);
    var id = text(item.id);
    var slug = text(data.course) || id.split('_').slice(1).join('_');
    var title = text(titles && titles[slug]) || prettySlug(slug) || 'Course';
    var extras = [];
    var mode = text(data.mode);
    if (mode === 'live') { extras.push('live course'); }
    else if (mode === 'recorded') { extras.push('recorded course'); }
    else if (mode) { extras.push(mode); }
    if (data.paid === true) { extras.push('paid'); }
    else if (data.paid === false) { extras.push('not paid yet'); }
    return title + (extras.length ? ' (' + extras.join(', ') + ')' : '');
  });
}

var KIND_WORDS = {
  'Course enrolment': 'Course enrolment',
  'Workshop registration': 'Workshop registration',
  'Internship application': 'Internship application',
  payment_request: 'Payment reference',
  feedback: 'Feedback',
  internship: 'Internship application'
};

function kindWord(kind, fallbackWord) {
  var key = text(kind);
  if (!key) { return fallbackWord; }
  if (Object.prototype.hasOwnProperty.call(KIND_WORDS, key)) { return KIND_WORDS[key]; }
  return key.replace(/_/g, ' ');
}

export function describeSubmissions(docs) {
  return eachRecord(docs, function (item) {
    var data = recordData(item);
    var kind = kindWord(data.kind, 'Submission');
    var when = asDate(data.createdAt) || asDate(data.submittedAt) || asDate(data.updatedAt);
    return kind + (when ? ' (' + when + ')' : '');
  });
}

export function describeRegistrations(docs) {
  return eachRecord(docs, function (item) {
    var data = recordData(item);
    var kind = kindWord(data.kind, 'Registration');
    var what = text(data.courseTitle) || text(data.course);
    var when = asDate(data.submittedAt) || asDate(data.createdAt);
    var line = kind;
    if (what && what !== kind) { line = line + ': ' + what; }
    if (when) { line = line + ' (' + when + ')'; }
    return line;
  });
}
