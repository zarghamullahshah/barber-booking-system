/* Sharp Cut Barber Studio — shared data layer
   Used by the guest pages (landing, booking) and the staff page (queue):
   one store, so a booking a guest makes shows up on the staff board and
   a walk-in the staff add is what the guest sees in the queue.

   Storage: localStorage on this device (key sharp-cut-v1).
   Booking logic is pure and unit tested (test/logic.test.js). */

'use strict';

/* ================= Pure logic (unit-tested) ================= */

var OPEN_MIN = 10 * 60;   // 10:00
var CLOSE_MIN = 21 * 60;  // 21:00, last booking must finish by then
var SLOT_MIN = 30;        // grid size

function toMin(hhmm) {
  var p = String(hhmm).split(':');
  return Number(p[0]) * 60 + Number(p[1]);
}

function toHHMM(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

/* services: [{duration, price}] -> total minutes / total price */
function serviceDuration(services) {
  return services.reduce(function (s, v) { return s + (v.duration || 0); }, 0);
}

function serviceTotal(services) {
  return services.reduce(function (s, v) { return s + (v.price || 0); }, 0);
}

function slotsNeeded(duration) {
  return Math.max(1, Math.ceil(duration / SLOT_MIN));
}

/* A booking occupies [startMin, startMin + duration). Two bookings for
   the same barber on the same date conflict when the intervals overlap. */
function intervalsOverlap(aStart, aDur, bStart, bDur) {
  return aStart < bStart + bDur && bStart < aStart + aDur;
}

function hasConflict(bookings, barberId, date, startMin, duration) {
  return bookings.some(function (b) {
    return b.barberId === barberId && b.date === date && b.status !== 'cancelled' &&
      b.status !== 'no-show' &&
      intervalsOverlap(startMin, duration, b.startMin, b.duration);
  });
}

/* Free start times (HH:MM) for one barber on one date, for a service of
   the given duration. A start is free when the whole service finishes
   by closing time and conflicts with nothing already booked. */
function availableSlots(bookings, barberId, date, duration) {
  var out = [];
  for (var t = OPEN_MIN; t + duration <= CLOSE_MIN; t += SLOT_MIN) {
    if (!hasConflict(bookings, barberId, date, t, duration)) out.push(toHHMM(t));
  }
  return out;
}

/* First barber (in roster order) who is free at that start time. */
function firstAvailableBarber(barbers, bookings, date, startMin, duration) {
  for (var i = 0; i < barbers.length; i++) {
    if (!hasConflict(bookings, barbers[i].id, date, startMin, duration)) return barbers[i];
  }
  return null;
}

function newBookingRef(existing) {
  var ref;
  do { ref = 'SC-' + Math.floor(1000 + Math.random() * 9000); }
  while (existing.some(function (b) { return b.ref === ref; }));
  return ref;
}

/* Estimated wait for a new walk-in: the services still ahead of them.
   People already in the chair count at half their service (they are
   part-way through); people waiting count in full. */
function queueWaitMinutes(queue, servicesById) {
  return queue.reduce(function (sum, q) {
    if (q.status === 'done' || q.status === 'left') return sum;
    var dur = serviceDuration(q.serviceIds.map(function (id) { return servicesById[id]; }).filter(Boolean));
    return sum + (q.status === 'in-chair' ? Math.ceil(dur / 2) : dur);
  }, 0);
}

/* Sales for one date: completed appointments + completed walk-ins. */
function daySales(appointments, queue, servicesById, date) {
  var total = 0;
  appointments.forEach(function (b) {
    if (b.date === date && b.status === 'done') total += serviceTotal(b.serviceIds.map(function (id) { return servicesById[id]; }).filter(Boolean));
  });
  queue.forEach(function (q) {
    if (q.date === date && q.status === 'done') total += serviceTotal(q.serviceIds.map(function (id) { return servicesById[id]; }).filter(Boolean));
  });
  return total;
}

function formatRs(n) { return 'Rs ' + Number(n).toLocaleString('en-PK'); }

function todayStr() {
  var d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function addDaysStr(dateStr, n) {
  var d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

/* ================= Seed data ================= */

var SERVICES = [
  { id: 's1', name: 'Haircut', duration: 30, price: 300, desc: 'Classic cut, wash and style' },
  { id: 's2', name: 'Beard Trim', duration: 15, price: 150, desc: 'Shape, line-up and oil finish' },
  { id: 's3', name: 'Hot Towel Shave', duration: 30, price: 250, desc: 'Traditional cut-throat shave' },
  { id: 's4', name: 'Haircut + Beard', duration: 45, price: 400, desc: 'Full service, best value' },
  { id: 's5', name: 'Hair Colour', duration: 45, price: 800, desc: 'Colour, wash and style' },
  { id: 's6', name: 'Facial', duration: 30, price: 600, desc: 'Deep cleanse and massage' },
  { id: 's7', name: 'Kids Haircut', duration: 25, price: 200, desc: 'Patient cut for under-12s' },
  { id: 's8', name: 'Head Massage', duration: 20, price: 200, desc: 'Relaxing champi massage' }
];

var BARBERS = [
  { id: 'b1', name: 'Ahmed Raza', role: 'Master Barber', rating: 4.9, jobs: 1240, speciality: 'Classic cuts & fades' },
  { id: 'b2', name: 'Bilal Hussain', role: 'Senior Barber', rating: 4.8, jobs: 980, speciality: 'Skin fades & styling' },
  { id: 'b3', name: 'Usman Ghani', role: 'Beard Specialist', rating: 4.9, jobs: 860, speciality: 'Beard sculpting & shaves' },
  { id: 'b4', name: 'Hassan Ali', role: 'Barber', rating: 4.7, jobs: 420, speciality: 'Kids cuts & colour' }
];

/* ================= State ================= */

var STORE_KEY = 'sharp-cut-v1';

function seedState() {
  var today = todayStr();
  return {
    services: JSON.parse(JSON.stringify(SERVICES)),
    barbers: JSON.parse(JSON.stringify(BARBERS)),
    /* appointments: { id, ref, name, phone, barberId, serviceIds, date, startMin, duration, status }
       status: booked | arrived | in-chair | done | no-show | cancelled */
    appointments: [
      { id: 'a1', ref: 'SC-1042', name: 'Zain Malik', phone: '0321-5550142', barberId: 'b1', serviceIds: ['s1'], date: today, startMin: 600, duration: 30, status: 'done' },
      { id: 'a2', ref: 'SC-1043', name: 'Hassan Raza', phone: '0300-5550187', barberId: 'b2', serviceIds: ['s4'], date: today, startMin: 630, duration: 45, status: 'done' },
      { id: 'a3', ref: 'SC-1044', name: 'Ali Nawaz', phone: '0333-5550119', barberId: 'b1', serviceIds: ['s1', 's2'], date: today, startMin: 720, duration: 45, status: 'booked' },
      { id: 'a4', ref: 'SC-1045', name: 'Bilal Ahmed', phone: '0345-5550163', barberId: 'b3', serviceIds: ['s3'], date: today, startMin: 780, duration: 30, status: 'booked' },
      { id: 'a5', ref: 'SC-1046', name: 'Usman Tariq', phone: '0322-5550128', barberId: 'b2', serviceIds: ['s5'], date: today, startMin: 900, duration: 45, status: 'booked' },
      { id: 'a6', ref: 'SC-1047', name: 'Danish Iqbal', phone: '0301-5550194', barberId: 'b4', serviceIds: ['s7'], date: addDaysStr(today, 1), startMin: 660, duration: 25, status: 'booked' }
    ],
    /* queue: walk-ins { id, name, serviceIds, date, joinedAt, status }
       status: waiting | in-chair | done | left */
    queue: [
      { id: 'q1', name: 'Imran Shah', serviceIds: ['s1'], date: today, joinedAt: '09:52', status: 'in-chair' },
      { id: 'q2', name: 'Faisal Mehmood', serviceIds: ['s2'], date: today, joinedAt: '10:05', status: 'waiting' },
      { id: 'q3', name: 'Kamran Yousaf', serviceIds: ['s4'], date: today, joinedAt: '10:11', status: 'waiting' }
    ],
    settings: { name: 'Sharp Cut Barber Studio', city: 'Sahiwal', phone: '0325-5550100', open: '10:00', close: '21:00' }
  };
}

function loadState() {
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.services && s.barbers) {
        if (!Array.isArray(s.appointments)) s.appointments = [];
        if (!Array.isArray(s.queue)) s.queue = [];
        return s;
      }
    }
  } catch (e) { /* fall through to seed */ }
  return seedState();
}

function saveState(state) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
}

function serviceById(state, id) { return state.services.find(function (s) { return s.id === id; }); }
function barberById(state, id) { return state.barbers.find(function (b) { return b.id === id; }); }

function servicesMap(state) {
  var m = {};
  state.services.forEach(function (s) { m[s.id] = s; });
  return m;
}

function appointmentsOn(state, date) {
  return state.appointments.filter(function (b) { return b.date === date; });
}

function queueOn(state, date) {
  return state.queue.filter(function (q) { return q.date === date; });
}

/* Node export for the logic tests; harmless in the browser. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    OPEN_MIN: OPEN_MIN, CLOSE_MIN: CLOSE_MIN, SLOT_MIN: SLOT_MIN,
    SERVICES: SERVICES, BARBERS: BARBERS,
    toMin: toMin, toHHMM: toHHMM,
    serviceDuration: serviceDuration, serviceTotal: serviceTotal,
    slotsNeeded: slotsNeeded, intervalsOverlap: intervalsOverlap,
    hasConflict: hasConflict, availableSlots: availableSlots,
    firstAvailableBarber: firstAvailableBarber, newBookingRef: newBookingRef,
    queueWaitMinutes: queueWaitMinutes, daySales: daySales,
    formatRs: formatRs, todayStr: todayStr, addDaysStr: addDaysStr,
    seedState: seedState, serviceById: serviceById, barberById: barberById,
    servicesMap: servicesMap, appointmentsOn: appointmentsOn, queueOn: queueOn
  };
}
