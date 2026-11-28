/* Sharp Cut — manager bookings view: every booking, every day, searchable
   by phone or reference, with the same status flow as the board. */
'use strict';

var state = loadState();
var map = servicesMap(state);
var query = '';
var dayFilter = 'all';

var NEXT_STATUS = { booked: 'arrived', arrived: 'in-chair', 'in-chair': 'done' };
var NEXT_LABEL = { booked: 'Arrived', arrived: 'In chair', 'in-chair': 'Done' };

var dayEl = document.getElementById('booking-day');
function renderDayOptions() {
  var days = [];
  state.appointments.forEach(function (b) {
    if (days.indexOf(b.date) === -1) days.push(b.date);
  });
  days.sort().reverse();
  var today = todayStr();
  dayEl.innerHTML = '<option value="all">All days</option>' + days.map(function (ds) {
    var label = new Date(ds + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    return '<option value="' + ds + '"' + (ds === dayFilter ? ' selected' : '') + '>' +
      (ds === today ? 'Today — ' : '') + label + '</option>';
  }).join('');
}
dayEl.addEventListener('change', function () { dayFilter = dayEl.value; render(); });

document.getElementById('booking-search').addEventListener('input', function (ev) {
  query = ev.target.value;
  render();
});

function render() {
  var list = query.trim() ? searchAppointments(state, query) : state.appointments.slice();
  if (dayFilter !== 'all') list = list.filter(function (b) { return b.date === dayFilter; });
  list.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.startMin - a.startMin;
  });

  document.getElementById('bookings-count').textContent =
    list.length + ' booking' + (list.length === 1 ? '' : 's') +
    (dayFilter === 'all' ? ' across all days' : ' on this day') +
    (query.trim() ? ' matching "' + query.trim() + '"' : '');

  var body = document.getElementById('booking-body');
  document.getElementById('booking-empty').hidden = list.length > 0;
  body.innerHTML = list.map(function (b) {
    var barber = barberById(state, b.barberId);
    var services = b.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + ');
    var dayLabel = new Date(b.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    var next = NEXT_STATUS[b.status];
    var actions = '';
    if (next) actions += '<button class="mini-btn" data-act="' + next + '" data-id="' + b.id + '">' + NEXT_LABEL[b.status] + '</button>';
    if (b.status === 'booked' || b.status === 'arrived') actions += '<button class="mini-btn" data-act="no-show" data-id="' + b.id + '">No-show</button>';
    if (b.status === 'booked') actions += '<button class="mini-btn" data-act="cancelled" data-id="' + b.id + '">Cancel</button>';
    return '<tr><td>' + dayLabel + '</td><td><strong>' + toHHMM(b.startMin) + '</strong></td>' +
      '<td>' + b.ref + '</td>' +
      '<td>' + b.name + '<br><span class="small muted">' + b.phone + '</span></td>' +
      '<td>' + (barber ? barber.name : '—') + '</td><td>' + services + '</td>' +
      '<td><span class="status ' + b.status + '">' + b.status + '</span></td><td>' + actions + '</td></tr>';
  }).join('');
  body.querySelectorAll('[data-act]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var res = setAppointmentStatus(state, btn.dataset.id, btn.dataset.act);
      if (!res.ok) { toast(res.error); return; }
      saveState(state);
      render();
      toast(res.appointment.name + ' → ' + res.appointment.status);
    });
  });
}

renderDayOptions();
render();
