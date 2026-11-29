/* Sharp Cut — booking page: services, barber, day, free slots, confirm. */
'use strict';

var state = loadState();
var map = servicesMap(state);
var openMin = toMin((state.settings && state.settings.open) || '10:00');
var closeMin = toMin((state.settings && state.settings.close) || '21:00');
var selectedServices = ['s1'];
var selectedBarber = 'any';
var selectedDate = todayStr();
var selectedSlot = null;

/* Opening hours come from the shop settings. */
document.querySelectorAll('[data-hours]').forEach(function (el) {
  el.textContent = 'Open daily ' + toHHMM(openMin) + '–' + toHHMM(closeMin);
});

var nav = document.getElementById('nav');
var sentinel = document.createElement('div');
sentinel.style.cssText = 'position:absolute;top:24px;height:1px;width:1px';
document.body.prepend(sentinel);
new IntersectionObserver(function (es) {
  nav.classList.toggle('scrolled', !es[0].isIntersecting);
}).observe(sentinel);

var io = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  });
}, { threshold: .15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

/* Service chips */
var chipsEl = document.getElementById('service-chips');
function renderChips() {
  chipsEl.innerHTML = state.services.map(function (s) {
    var on = selectedServices.indexOf(s.id) !== -1;
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-id="' + s.id + '">' +
      s.name + ' <small>' + formatRs(s.price) + ' · ' + s.duration + 'm</small></button>';
  }).join('');
  chipsEl.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var id = chip.dataset.id;
      var i = selectedServices.indexOf(id);
      if (i === -1) selectedServices.push(id);
      else if (selectedServices.length > 1) selectedServices.splice(i, 1);
      selectedSlot = null;
      renderChips(); renderSlots(); renderSummary();
    });
  });
}

/* Barber select */
var barberEl = document.getElementById('barber');
barberEl.innerHTML = '<option value="any">First available barber</option>' +
  state.barbers.map(function (b) {
    return '<option value="' + b.id + '">' + b.name + ' — ' + b.speciality + '</option>';
  }).join('');
barberEl.addEventListener('change', function () {
  selectedBarber = barberEl.value; selectedSlot = null; renderSlots(); renderSummary();
});

/* Date select: today + 6 days */
var dateEl = document.getElementById('date');
var days = [];
for (var d = 0; d < 7; d++) days.push(addDaysStr(todayStr(), d));
dateEl.innerHTML = days.map(function (ds, i) {
  var label = new Date(ds + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  return '<option value="' + ds + '">' + (i === 0 ? 'Today — ' : i === 1 ? 'Tomorrow — ' : '') + label + '</option>';
}).join('');
dateEl.addEventListener('change', function () {
  selectedDate = dateEl.value; selectedSlot = null; renderSlots(); renderSummary();
});

function duration() {
  return serviceDuration(selectedServices.map(function (id) { return map[id]; }));
}

function renderSlots() {
  var grid = document.getElementById('slot-grid');
  var note = document.getElementById('slot-note');
  var dur = duration();
  var barbers = selectedBarber === 'any' ? state.barbers : [barberById(state, selectedBarber)];
  var free = {};
  barbers.forEach(function (b) {
    availableSlots(state.appointments, b.id, selectedDate, dur, openMin, closeMin).forEach(function (s) { free[s] = true; });
  });
  var all = [];
  for (var t = openMin; t + dur <= closeMin; t += SLOT_MIN) all.push(toHHMM(t));
  note.textContent = '(' + dur + ' min service — only free times shown)';
  if (!all.length) {
    grid.innerHTML = '<p class="muted">This service does not fit in the day — try a shorter one.</p>';
    return;
  }
  grid.innerHTML = all.map(function (s) {
    var ok = !!free[s];
    return '<button type="button" class="slot' + (selectedSlot === s ? ' on' : '') + '"' +
      (ok ? '' : ' disabled') + ' data-slot="' + s + '">' + s + '</button>';
  }).join('');
  grid.querySelectorAll('.slot:not([disabled])').forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectedSlot = btn.dataset.slot; renderSlots(); renderSummary();
    });
  });
}

function renderSummary() {
  var dur = duration();
  var total = serviceTotal(selectedServices.map(function (id) { return map[id]; }));
  var barberName = selectedBarber === 'any'
    ? 'First available'
    : (barberById(state, selectedBarber) || {}).name;
  var dayLabel = new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  document.getElementById('summary').innerHTML =
    '<div class="row"><span>Services</span><span>' + selectedServices.map(function (id) { return map[id].name; }).join(' + ') + '</span></div>' +
    '<div class="row"><span>Barber</span><span>' + barberName + '</span></div>' +
    '<div class="row"><span>Day</span><span>' + dayLabel + '</span></div>' +
    '<div class="row"><span>Time</span><span>' + (selectedSlot || '— pick a time —') + '</span></div>' +
    '<div class="row"><span>Duration</span><span>' + dur + ' minutes</span></div>' +
    '<div class="row total"><span>Total to pay at the shop</span><span>' + formatRs(total) + '</span></div>';
  document.getElementById('confirm-btn').disabled = !selectedSlot;
}

document.getElementById('book-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  if (!selectedSlot) return;
  var dur = duration();
  var startMin = toMin(selectedSlot);
  var barber = selectedBarber === 'any'
    ? firstAvailableBarber(state.barbers, state.appointments, selectedDate, startMin, dur)
    : barberById(state, selectedBarber);
  if (!barber || hasConflict(state.appointments, barber.id, selectedDate, startMin, dur)) {
    renderSlots();
    document.getElementById('slot-note').textContent = 'That slot was just taken — pick another.';
    return;
  }
  var appt = {
    id: 'a' + Date.now(),
    ref: newBookingRef(state.appointments),
    name: document.getElementById('name').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    barberId: barber.id,
    serviceIds: selectedServices.slice(),
    date: selectedDate,
    startMin: startMin,
    duration: dur,
    status: 'booked'
  };
  state.appointments.push(appt);
  saveState(state);
  var box = document.getElementById('success');
  box.innerHTML = '<b>You are booked.</b><br>Reference <strong>' + appt.ref + '</strong> · ' +
    new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) +
    ' at ' + selectedSlot + ' with ' + barber.name + '.<br>Show this reference at the counter and arrive 5 minutes early.';
  box.hidden = false;
  document.getElementById('book-form').hidden = true;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

/* Rebooking a regular: ?name=&phone=&services=s1,s2&barber=b1
   prefills the form with their usual cut. */
try {
  var qp = new URLSearchParams(window.location.search);
  var preName = qp.get('name');
  if (preName) document.getElementById('name').value = preName;
  var prePhone = qp.get('phone');
  if (prePhone) document.getElementById('phone').value = prePhone;
  var preServices = (qp.get('services') || '').split(',').filter(function (id) { return !!map[id]; });
  if (preServices.length) selectedServices = preServices;
  var preBarber = qp.get('barber');
  if (preBarber && barberById(state, preBarber)) {
    selectedBarber = preBarber;
    barberEl.value = preBarber;
  }
} catch (e) { /* no prefill — plain booking */ }

renderChips();
renderSlots();
renderSummary();
