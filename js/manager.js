/* Sharp Cut — owner dashboard: today's revenue, bookings, chairs, queue,
   what's coming up and what just finished. */
'use strict';

var state = loadState();
var map = servicesMap(state);
var today = todayStr();
var now = new Date();
var nowMin = now.getHours() * 60 + now.getMinutes();

document.getElementById('dash-date').textContent =
  now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

var todays = appointmentsOn(state, today);
var live = todays.filter(function (b) { return b.status !== 'cancelled' && b.status !== 'no-show'; });
var queue = queueOn(state, today);
var waiting = queue.filter(function (q) { return q.status === 'waiting' || q.status === 'in-chair'; });

document.getElementById('st-revenue').textContent = formatRs(daySales(state.appointments, state.queue, map, today));
document.getElementById('st-bookings').textContent = live.length;
document.getElementById('st-bookings-n').textContent =
  live.filter(function (b) { return b.status === 'done'; }).length + ' finished · ' +
  live.filter(function (b) { return b.status !== 'done'; }).length + ' still to come';

var chairs = chairStatus(state, today, nowMin);
var busy = chairs.filter(function (c) { return c.status === 'busy'; }).length;
document.getElementById('st-chairs').textContent = busy + ' of ' + chairs.length;
document.getElementById('st-chairs-n').textContent = (chairs.length - busy) + ' free right now';
document.getElementById('st-queue').textContent = waiting.length;

document.getElementById('chair-list').innerHTML = chairs.map(function (c) {
  var line;
  if (c.current) {
    line = '<span class="small muted">' + c.current.name + ' · ' +
      c.current.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + ') +
      ' · until ' + toHHMM(c.current.startMin + c.current.duration) + '</span>';
  } else if (c.next) {
    line = '<span class="small muted">Next: ' + c.next.name + ' at ' + toHHMM(c.next.startMin) + '</span>';
  } else {
    line = '<span class="small muted">No more bookings today</span>';
  }
  return '<div class="chair-row"><div><span class="chair-dot' + (c.status === 'busy' ? ' busy' : '') + '"></span>' +
    '<strong>' + c.name + '</strong><br>' + line + '</div>' +
    '<span class="status ' + (c.status === 'busy' ? 'in-chair' : 'done') + '">' + c.status + '</span></div>';
}).join('');

var upcoming = live.filter(function (b) {
  return b.status !== 'done' && (b.startMin + b.duration > nowMin || b.status === 'arrived' || b.status === 'in-chair');
}).sort(function (a, b) { return a.startMin - b.startMin; }).slice(0, 6);
document.getElementById('upcoming-list').innerHTML = upcoming.length ? upcoming.map(function (b) {
  var barber = barberById(state, b.barberId);
  return '<div class="dash-row"><div><strong>' + toHHMM(b.startMin) + '</strong> · ' + b.name +
    '<span class="small muted">' + b.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + ') +
    ' · ' + (barber ? barber.name : '') + '</span></div>' +
    '<span class="status ' + b.status + '">' + b.status + '</span></div>';
}).join('') : '<p class="empty">Nothing left today — the chairs are clear.</p>';

var finished = completedWork(state.appointments, state.queue, map, today, today).slice(-6).reverse();
document.getElementById('recent-list').innerHTML = finished.length ? finished.map(function (w) {
  var barber = w.barberId ? barberById(state, w.barberId) : null;
  return '<div class="dash-row"><div>' + w.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + ') +
    '<span class="small muted">' + (barber ? barber.name : 'Walk-in') + '</span></div>' +
    '<strong>' + formatRs(w.total) + '</strong></div>';
}).join('') : '<p class="empty">Nothing finished yet today.</p>';
