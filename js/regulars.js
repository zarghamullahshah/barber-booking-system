/* Sharp Cut — regulars page (manager): who comes back, what they
   spend, and one-tap rebooking with their usual services. */

'use strict';

var state = loadState();
var map = servicesMap(state);

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderRegulars() {
  var list = clientHistory(state.appointments, state.queue, map);
  var visits = list.reduce(function (s, c) { return s + c.visits; }, 0);
  document.getElementById('regulars-count').textContent = list.length
    ? list.length + (list.length === 1 ? ' regular · ' : ' regulars · ') + visits + ' finished visits between them.'
    : '';
  document.getElementById('regulars-empty').hidden = list.length > 0;
  document.getElementById('regulars-body').innerHTML = list.map(function (c) {
    var last = new Date(c.lastDate + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    var href = 'book.html?name=' + encodeURIComponent(c.name) +
      '&phone=' + encodeURIComponent(c.phone) +
      '&services=' + encodeURIComponent(c.lastServices.join(',')) +
      (c.lastBarberId ? '&barber=' + encodeURIComponent(c.lastBarberId) : '');
    return '<tr><td><strong>' + esc(c.name) + '</strong><br><span class="small muted">' + esc(c.phone) + '</span></td>' +
      '<td>' + c.visits + '</td>' +
      '<td><strong>' + formatRs(c.spent) + '</strong></td>' +
      '<td>' + last + '</td>' +
      '<td>' + esc(c.favouriteService || '—') + '</td>' +
      '<td><a class="mini-btn" href="' + href + '">Book again</a></td></tr>';
  }).join('');
}

renderRegulars();
