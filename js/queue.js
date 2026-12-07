/* Sharp Cut — staff board: appointments, walk-in queue, daily sales. */
'use strict';

var state = loadState();
var map = servicesMap(state);
var boardDate = todayStr();

/* Opening hours come from the shop settings. */
document.querySelectorAll('[data-hours]').forEach(function (el) {
  var s = state.settings || {};
  el.textContent = 'Open daily ' + (s.open || '10:00') + '–' + (s.close || '21:00');
});

/* The staff pages now share the sidebar layout, so there is no
   top nav to blur on scroll — keep the effect only where a #nav
   still exists (the guest pages). */
var nav = document.getElementById('nav');
if (nav) {
  var sentinel = document.createElement('div');
  sentinel.style.cssText = 'position:absolute;top:24px;height:1px;width:1px';
  document.body.prepend(sentinel);
  new IntersectionObserver(function (es) {
    nav.classList.toggle('scrolled', !es[0].isIntersecting);
  }).observe(sentinel);
}

var io = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  });
}, { threshold: .15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

/* toast() comes from js/manager-common.js. */

/* Date select: yesterday .. +6 days */
var dateEl = document.getElementById('board-date');
var days = [];
for (var d = -1; d < 7; d++) days.push(addDaysStr(todayStr(), d));
dateEl.innerHTML = days.map(function (ds, i) {
  var label = new Date(ds + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return '<option value="' + ds + '"' + (ds === boardDate ? ' selected' : '') + '>' +
    (i === 1 ? 'Today — ' : '') + label + '</option>';
}).join('');
dateEl.addEventListener('change', function () { boardDate = dateEl.value; render(); });

var NEXT_STATUS = { booked: 'arrived', arrived: 'in-chair', 'in-chair': 'done' };
var NEXT_LABEL = { booked: 'Arrived', arrived: 'In chair', 'in-chair': 'Done' };

function render() {
  var appts = appointmentsOn(state, boardDate).slice().sort(function (a, b) { return a.startMin - b.startMin; });
  var queue = queueOn(state, boardDate);
  var waiting = queue.filter(function (q) { return q.status === 'waiting'; });
  var inChair = queue.filter(function (q) { return q.status === 'in-chair'; });

  document.getElementById('kpi-sales').textContent = formatRs(daySales(state.appointments, state.queue, map, boardDate));
  document.getElementById('kpi-booked').textContent = appts.length;
  document.getElementById('kpi-queue').textContent = waiting.length + inChair.length;
  document.getElementById('kpi-wait').textContent = queueWaitMinutes(queue, map) + ' min';

  var body = document.getElementById('appt-body');
  document.getElementById('appt-empty').hidden = appts.length > 0;
  body.innerHTML = appts.map(function (b) {
    var barber = barberById(state, b.barberId);
    var services = b.serviceIds.map(function (id) { return map[id].name; }).join(' + ');
    var next = NEXT_STATUS[b.status];
    var actions = '';
    if (next) actions += '<button class="mini-btn" data-act="' + next + '" data-id="' + b.id + '">' + NEXT_LABEL[b.status] + '</button>';
    if (b.status === 'booked' || b.status === 'arrived') actions += '<button class="mini-btn" data-act="no-show" data-id="' + b.id + '">No-show</button>';
    if (b.status === 'booked') actions += '<button class="mini-btn" data-act="cancelled" data-id="' + b.id + '">Cancel</button>';
    return '<tr><td><strong>' + toHHMM(b.startMin) + '</strong><br><span class="small muted">' + b.ref + '</span></td>' +
      '<td>' + b.name + '<br><span class="small muted">' + b.phone + '</span></td>' +
      '<td>' + (barber ? barber.name : '—') + '</td><td>' + services + '</td>' +
      '<td><span class="status ' + b.status + '">' + b.status + '</span></td><td>' + actions + '</td></tr>';
  }).join('');
  body.querySelectorAll('[data-act]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var appt = state.appointments.find(function (a) { return a.id === btn.dataset.id; });
      if (!appt) return;
      appt.status = btn.dataset.act;
      saveState(state);
      render();
      toast(appt.name + ' → ' + appt.status);
    });
  });

  var list = document.getElementById('queue-list');
  var active = queue.filter(function (q) { return q.status === 'waiting' || q.status === 'in-chair'; });
  document.getElementById('queue-empty').hidden = active.length > 0;
  list.innerHTML = active.map(function (q, i) {
    var services = q.serviceIds.map(function (id) { return map[id].name; }).join(' + ');
    var wait = queueWaitMinutes(queue.slice(0, queue.indexOf(q)), map);
    var pref = q.barberId && barberById(state, q.barberId);
    var detail = services + ' · joined ' + q.joinedAt + ' · ~' + wait + ' min' +
      (q.phone ? ' · ' + q.phone : '') +
      (pref ? ' · prefers ' + pref.name : '');
    var action = q.status === 'waiting'
      ? '<button class="mini-btn" data-q="in-chair" data-id="' + q.id + '">Call next</button>'
      : '<button class="mini-btn" data-q="done" data-id="' + q.id + '">Done</button>';
    return '<div class="queue-item"><div style="display:flex;gap:12px;align-items:center">' +
      '<span class="queue-pos">' + (i + 1) + '</span><div><b>' + q.name + '</b><br>' +
      '<span class="small muted">' + detail + '</span></div></div>' +
      '<div><span class="status ' + q.status + '">' + q.status + '</span> ' + action +
      ' <button class="mini-btn" data-q="left" data-id="' + q.id + '">Left</button></div></div>';
  }).join('');
  list.querySelectorAll('[data-q]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var item = state.queue.find(function (q) { return q.id === btn.dataset.id; });
      if (!item) return;
      item.status = btn.dataset.q;
      saveState(state);
      render();
      toast(item.name + ' → ' + item.status);
    });
  });
}

/* Walk-in form */
var walkinServices = ['s1'];
var wsEl = document.getElementById('walkin-services');
function renderWalkinChips() {
  wsEl.innerHTML = state.services.map(function (s) {
    var on = walkinServices.indexOf(s.id) !== -1;
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-id="' + s.id + '">' +
      s.name + ' <small>' + formatRs(s.price) + '</small></button>';
  }).join('');
  wsEl.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var id = chip.dataset.id;
      var i = walkinServices.indexOf(id);
      if (i === -1) walkinServices.push(id);
      else if (walkinServices.length > 1) walkinServices.splice(i, 1);
      renderWalkinChips();
    });
  });
}
document.getElementById('walkin-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var res = addWalkIn(state, {
    name: document.getElementById('walkin-name').value,
    phone: document.getElementById('walkin-phone').value,
    serviceIds: walkinServices.slice(),
    barberId: document.getElementById('walkin-barber').value || null,
    date: boardDate
  });
  if (!res.ok) { toast(res.error); return; }
  saveState(state);
  document.getElementById('walkin-name').value = '';
  document.getElementById('walkin-phone').value = '';
  render();
  toast(res.entry.name + ' joined the queue');
});

/* Barber preference for a walk-in added at the counter. */
document.getElementById('walkin-barber').innerHTML = '<option value="">Any barber — first free chair</option>' +
  state.barbers.map(function (b) {
    return '<option value="' + b.id + '">' + b.name + ' — ' + b.speciality + '</option>';
  }).join('');

renderWalkinChips();
render();
