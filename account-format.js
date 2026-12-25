/* Plain-word descriptions of a person's own records. Kept separate from the
   Firebase code so it can be tested without a browser. */

export function prettySlug(slug) {
  if (!slug) { return ''; }
  return String(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
}

function asDate(value) {
  if (!value) { return ''; }
  var date = null;
  if (value.toDate) { date = value.toDate(); }
  else if (typeof value === 'object' && value.seconds) { date = new Date(value.seconds * 1000); }
  else if (typeof value === 'string') { date = new Date(value); }
  if (!date || isNaN(date.getTime())) { return ''; }
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function describeCourses(docs, titles) {
  var lines = [];
  docs.forEach(function (item) {
    var data = item.data || {};
    var id = item.id || '';
    var slug = data.course || id.split('_').slice(1).join('_');
    var title = (titles && titles[slug]) || prettySlug(slug) || 'Course';
    var extras = [];
    if (data.mode === 'live') { extras.push('live course'); }
    else if (data.mode === 'recorded') { extras.push('recorded course'); }
    else if (data.mode) { extras.push(String(data.mode)); }
    if (data.paid === true) { extras.push('paid'); }
    else if (data.paid === false) { extras.push('not paid yet'); }
    lines.push(title + (extras.length ? ' (' + extras.join(', ') + ')' : ''));
  });
  return lines;
}

var KIND_WORDS = {
  'Course enrolment': 'Course enrolment',
  'Workshop registration': 'Workshop registration',
  'Internship application': 'Internship application',
  payment_request: 'Payment reference',
  feedback: 'Feedback',
  internship: 'Internship application'
};

export function describeSubmissions(docs) {
  var lines = [];
  docs.forEach(function (item) {
    var data = item.data || {};
    var kind = KIND_WORDS[data.kind] || (data.kind ? String(data.kind).replace(/_/g, ' ') : 'Submission');
    var when = asDate(data.createdAt) || asDate(data.submittedAt) || asDate(data.updatedAt);
    var line = kind;
    if (when) { line = line + ' (' + when + ')'; }
    lines.push(line);
  });
  return lines;
}

export function describeRegistrations(docs) {
  var lines = [];
  docs.forEach(function (item) {
    var data = item.data || {};
    var kind = KIND_WORDS[data.kind] || (data.kind ? String(data.kind).replace(/_/g, ' ') : 'Registration');
    var what = data.courseTitle || data.course || '';
    var when = asDate(data.submittedAt) || asDate(data.createdAt);
    var line = kind;
    if (what && what !== kind) { line = line + ': ' + what; }
    if (when) { line = line + ' (' + when + ')'; }
    lines.push(line);
  });
  return lines;
}
