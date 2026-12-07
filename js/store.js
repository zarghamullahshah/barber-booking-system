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
   by closing time and conflicts with nothing already booked. openMin /
   closeMin default to the shop's standard hours; the manager can change
   them in settings and the booking page passes the stored hours. */
function availableSlots(bookings, barberId, date, duration, openMin, closeMin) {
  var open = (typeof openMin === 'number') ? openMin : OPEN_MIN;
  var close = (typeof closeMin === 'number') ? closeMin : CLOSE_MIN;
  var out = [];
  for (var t = open; t + duration <= close; t += SLOT_MIN) {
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

/* ---- Owner earnings ----
   Completed work only: appointments with status 'done' and walk-ins
   with status 'done'. A walk-in has no barber, so it is reported
   under 'Walk-ins' rather than against a chair. */
function completedWork(appointments, queue, servicesById, startDate, endDate) {
  var out = [];
  function priceOf(serviceIds) {
    return serviceTotal(serviceIds.map(function (id) { return servicesById[id]; }).filter(Boolean));
  }
  appointments.forEach(function (b) {
    if (b.status === 'done' && b.date >= startDate && b.date <= endDate) {
      out.push({ date: b.date, barberId: b.barberId, serviceIds: b.serviceIds.slice(), total: priceOf(b.serviceIds) });
    }
  });
  queue.forEach(function (q) {
    if (q.status === 'done' && q.date >= startDate && q.date <= endDate) {
      out.push({ date: q.date, barberId: null, serviceIds: q.serviceIds.slice(), total: priceOf(q.serviceIds) });
    }
  });
  return out;
}

/* [{date, total, jobs}] for the last `days` days ending endDateStr
   (default today), oldest first; days with no completed work read 0. */
function earningsByDay(appointments, queue, servicesById, days, endDateStr) {
  var end = endDateStr || todayStr();
  var out = [];
  for (var i = days - 1; i >= 0; i--) {
    var d = addDaysStr(end, -i);
    var work = completedWork(appointments, queue, servicesById, d, d);
    out.push({
      date: d,
      total: work.reduce(function (s, w) { return s + w.total; }, 0),
      jobs: work.length
    });
  }
  return out;
}

/* [{barberId, name, total, jobs}] best first, over a date range.
   Walk-ins are one row of their own. */
function earningsByBarber(appointments, queue, servicesById, barbers, startDate, endDate) {
  var work = completedWork(appointments, queue, servicesById, startDate, endDate);
  var names = {};
  barbers.forEach(function (b) { names[b.id] = b.name; });
  var totals = {};
  work.forEach(function (w) {
    var key = w.barberId || 'walk-in';
    if (!totals[key]) totals[key] = { barberId: w.barberId, name: w.barberId ? names[w.barberId] || '—' : 'Walk-ins', total: 0, jobs: 0 };
    totals[key].total += w.total;
    totals[key].jobs += 1;
  });
  return Object.keys(totals).map(function (k) { return totals[k]; })
    .sort(function (a, b) { return b.total - a.total; });
}

/* [{serviceId, name, total, count}] best first, over a date range.
   A combined booking credits each of its services separately. */
function earningsByService(appointments, queue, servicesById, startDate, endDate) {
  var work = completedWork(appointments, queue, servicesById, startDate, endDate);
  var totals = {};
  work.forEach(function (w) {
    w.serviceIds.forEach(function (id) {
      var s = servicesById[id];
      if (!s) return;
      if (!totals[id]) totals[id] = { serviceId: id, name: s.name, total: 0, count: 0 };
      totals[id].total += s.price;
      totals[id].count += 1;
    });
  });
  return Object.keys(totals).map(function (k) { return totals[k]; })
    .sort(function (a, b) { return b.total - a.total; });
}

/* Regulars: one row per client phone, from finished work only
   (appointments with status 'done', plus walk-ins that carry a phone).
   Favourite service is the one booked most; ties keep the first seen.
   Sorted by visits, then by total spent. */
function clientHistory(appointments, queue, servicesById) {
  var byPhone = {};
  function visit(v) {
    if (!v.phone) return;
    var total = serviceTotal((v.serviceIds || []).map(function (id) { return servicesById[id]; }).filter(Boolean));
    var c = byPhone[v.phone];
    if (!c) {
      c = byPhone[v.phone] = {
        phone: v.phone, name: v.name || '—', visits: 0, spent: 0,
        lastDate: '', favouriteService: '', lastServices: [], lastBarberId: null, counts: {}
      };
    }
    c.visits += 1;
    c.spent += total;
    if (!c.lastDate || v.date >= c.lastDate) {
      c.lastDate = v.date;
      c.name = v.name || c.name;
      c.lastServices = (v.serviceIds || []).slice();
      c.lastBarberId = v.barberId || null;
    }
    (v.serviceIds || []).forEach(function (id) {
      var s = servicesById[id];
      if (!s) return;
      c.counts[id] = (c.counts[id] || 0) + 1;
      if (!c.favouriteService || c.counts[id] > c.counts[c.favouriteId || '']) {
        c.favouriteService = s.name;
        c.favouriteId = id;
      }
    });
  }
  (appointments || []).forEach(function (b) { if (b.status === 'done') visit(b); });
  (queue || []).forEach(function (q) { if (q.status === 'done') visit(q); });
  return Object.keys(byPhone).map(function (k) {
    var c = byPhone[k];
    delete c.counts;
    delete c.favouriteId;
    return c;
  }).sort(function (a, b) { return (b.visits - a.visits) || (b.spent - a.spent); });
}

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
  { id: 's1', name: 'Haircut', duration: 30, price: 300, desc: 'Classic cut, wash and style', photo: 'assets/service-haircut.jpg' },
  { id: 's2', name: 'Beard Trim', duration: 15, price: 150, desc: 'Shape, line-up and oil finish', photo: 'assets/service-beard.jpg' },
  { id: 's3', name: 'Hot Towel Shave', duration: 30, price: 250, desc: 'Traditional cut-throat shave', photo: 'assets/service-shave.jpg' },
  { id: 's4', name: 'Haircut + Beard', duration: 45, price: 400, desc: 'Full service, best value', photo: 'assets/service-combo.jpg' },
  { id: 's5', name: 'Hair Colour', duration: 45, price: 800, desc: 'Colour, wash and style', photo: 'assets/service-colour.jpg' },
  { id: 's6', name: 'Facial', duration: 30, price: 600, desc: 'Deep cleanse and massage', photo: 'assets/service-facial.jpg' },
  { id: 's7', name: 'Kids Haircut', duration: 25, price: 200, desc: 'Patient cut for under-12s', photo: 'assets/service-kids.jpg' },
  { id: 's8', name: 'Head Massage', duration: 20, price: 200, desc: 'Relaxing champi massage', photo: 'assets/service-massage.png' }
];

var BARBERS = [
  { id: 'b1', name: 'Ahmed Raza', role: 'Master Barber', speciality: 'Classic cuts & fades', photo: 'assets/barber-b1.jpg' },
  { id: 'b2', name: 'Bilal Hussain', role: 'Senior Barber', speciality: 'Skin fades & styling', photo: 'assets/barber-b2.jpg' },
  { id: 'b3', name: 'Usman Ghani', role: 'Beard Specialist', speciality: 'Beard sculpting & shaves', photo: 'assets/barber-b3.jpg' },
  { id: 'b4', name: 'Hassan Ali', role: 'Barber', speciality: 'Kids cuts & colour', photo: 'assets/barber-b4.jpg' }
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
      { id: 'a6', ref: 'SC-1047', name: 'Danish Iqbal', phone: '0301-5550194', barberId: 'b4', serviceIds: ['s7'], date: addDaysStr(today, 1), startMin: 660, duration: 25, status: 'booked' },
      /* Finished work from the past three weeks — the regulars list. */
      { id: 'a7', ref: 'SC-1048', name: 'Zain Malik', phone: '0321-5550142', barberId: 'b1', serviceIds: ['s1'], date: addDaysStr(today, -3), startMin: 600, duration: 30, status: 'done' },
      { id: 'a8', ref: 'SC-1049', name: 'Zain Malik', phone: '0321-5550142', barberId: 'b1', serviceIds: ['s1', 's2'], date: addDaysStr(today, -10), startMin: 600, duration: 45, status: 'done' },
      { id: 'a9', ref: 'SC-1050', name: 'Hassan Raza', phone: '0300-5550187', barberId: 'b2', serviceIds: ['s4'], date: addDaysStr(today, -7), startMin: 630, duration: 45, status: 'done' },
      { id: 'a10', ref: 'SC-1051', name: 'Ali Nawaz', phone: '0333-5550119', barberId: 'b1', serviceIds: ['s1'], date: addDaysStr(today, -14), startMin: 720, duration: 30, status: 'done' },
      { id: 'a11', ref: 'SC-1052', name: 'Bilal Ahmed', phone: '0345-5550163', barberId: 'b3', serviceIds: ['s3'], date: addDaysStr(today, -5), startMin: 780, duration: 30, status: 'done' },
      { id: 'a12', ref: 'SC-1053', name: 'Imran Shah', phone: '0321-5550201', barberId: 'b4', serviceIds: ['s2'], date: addDaysStr(today, -2), startMin: 660, duration: 15, status: 'done' },
      { id: 'a13', ref: 'SC-1054', name: 'Imran Shah', phone: '0321-5550201', barberId: 'b4', serviceIds: ['s2'], date: addDaysStr(today, -12), startMin: 660, duration: 15, status: 'done' },
      { id: 'a14', ref: 'SC-1055', name: 'Faisal Mehmood', phone: '0300-5550234', barberId: 'b2', serviceIds: ['s4'], date: addDaysStr(today, -17), startMin: 630, duration: 45, status: 'done' },
      { id: 'a15', ref: 'SC-1056', name: 'Kamran Yousaf', phone: '0333-5550277', barberId: 'b1', serviceIds: ['s1', 's2'], date: addDaysStr(today, -21), startMin: 600, duration: 45, status: 'done' },
      { id: 'a16', ref: 'SC-1057', name: 'Usman Tariq', phone: '0322-5550128', barberId: 'b2', serviceIds: ['s5'], date: addDaysStr(today, -9), startMin: 900, duration: 45, status: 'done' }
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

/* ================= Management helpers (unit-tested) =================
   The manager editor uses these. They mutate the passed state (the
   caller saves it) and return { ok, error? } so the page can say why
   a change was refused instead of failing silently. */

function nextId(prefix, items) {
  var max = 0;
  items.forEach(function (it) {
    var m = /^([a-z]+)(\d+)$/.exec(String(it.id || ''));
    if (m && m[1] === prefix) max = Math.max(max, Number(m[2]));
  });
  return prefix + (max + 1);
}

function isHHMM(v) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ''));
}

function validateServiceFields(f) {
  if (!f || !String(f.name || '').trim()) return 'Give the service a name.';
  var dur = Number(f.duration);
  if (!Number.isFinite(dur) || dur < 1 || dur > 240 || Math.floor(dur) !== dur) return 'Duration must be a whole number of minutes, 1–240.';
  var price = Number(f.price);
  if (!Number.isFinite(price) || price < 0) return 'Price must be Rs 0 or more.';
  return null;
}

function addService(state, fields) {
  var err = validateServiceFields(fields);
  if (err) return { ok: false, error: err };
  var s = {
    id: nextId('s', state.services),
    name: String(fields.name).trim(),
    duration: Number(fields.duration),
    price: Number(fields.price),
    desc: String(fields.desc || '').trim(),
    photo: String(fields.photo || '').trim()
  };
  state.services.push(s);
  return { ok: true, service: s };
}

function updateService(state, id, fields) {
  var s = serviceById(state, id);
  if (!s) return { ok: false, error: 'That service no longer exists.' };
  var merged = {
    name: fields.name !== undefined ? fields.name : s.name,
    duration: fields.duration !== undefined ? fields.duration : s.duration,
    price: fields.price !== undefined ? fields.price : s.price,
    desc: fields.desc !== undefined ? fields.desc : s.desc,
    photo: fields.photo !== undefined ? fields.photo : s.photo
  };
  var err = validateServiceFields(merged);
  if (err) return { ok: false, error: err };
  s.name = String(merged.name).trim();
  s.duration = Number(merged.duration);
  s.price = Number(merged.price);
  s.desc = String(merged.desc || '').trim();
  s.photo = String(merged.photo || '').trim();
  return { ok: true, service: s };
}

function serviceInUse(state, id) {
  var live = state.appointments.some(function (b) {
    return b.serviceIds.indexOf(id) !== -1 &&
      (b.status === 'booked' || b.status === 'arrived' || b.status === 'in-chair');
  });
  if (live) return true;
  return state.queue.some(function (q) {
    return q.serviceIds.indexOf(id) !== -1 && (q.status === 'waiting' || q.status === 'in-chair');
  });
}

function deleteService(state, id) {
  var s = serviceById(state, id);
  if (!s) return { ok: false, error: 'That service no longer exists.' };
  if (serviceInUse(state, id)) return { ok: false, error: 'Still on live bookings or in the queue — finish or cancel those first.' };
  state.services = state.services.filter(function (x) { return x.id !== id; });
  return { ok: true };
}

function validateBarberFields(f) {
  if (!f || !String(f.name || '').trim()) return 'Give the barber a name.';
  if (!String(f.role || '').trim()) return 'Give the barber a role (e.g. Senior Barber).';
  return null;
}

function addBarber(state, fields) {
  var err = validateBarberFields(fields);
  if (err) return { ok: false, error: err };
  var b = {
    id: nextId('b', state.barbers),
    name: String(fields.name).trim(),
    role: String(fields.role).trim(),
    speciality: String(fields.speciality || '').trim(),
    photo: String(fields.photo || '').trim()
  };
  state.barbers.push(b);
  return { ok: true, barber: b };
}

function updateBarber(state, id, fields) {
  var b = barberById(state, id);
  if (!b) return { ok: false, error: 'That barber no longer exists.' };
  var merged = {
    name: fields.name !== undefined ? fields.name : b.name,
    role: fields.role !== undefined ? fields.role : b.role,
    speciality: fields.speciality !== undefined ? fields.speciality : b.speciality,
    photo: fields.photo !== undefined ? fields.photo : b.photo
  };
  var err = validateBarberFields(merged);
  if (err) return { ok: false, error: err };
  b.name = String(merged.name).trim();
  b.role = String(merged.role).trim();
  b.speciality = String(merged.speciality || '').trim();
  b.photo = String(merged.photo || '').trim();
  return { ok: true, barber: b };
}

function deleteBarber(state, id) {
  var b = barberById(state, id);
  if (!b) return { ok: false, error: 'That barber no longer exists.' };
  var busy = state.appointments.some(function (a) {
    return a.barberId === id && (a.status === 'booked' || a.status === 'arrived' || a.status === 'in-chair');
  });
  if (busy) return { ok: false, error: 'Still has live bookings — move or cancel those first.' };
  state.barbers = state.barbers.filter(function (x) { return x.id !== id; });
  return { ok: true };
}

function validateSettingsFields(f) {
  if (f.open !== undefined && !isHHMM(f.open)) return 'Opening time must be HH:MM, e.g. 10:00.';
  if (f.close !== undefined && !isHHMM(f.close)) return 'Closing time must be HH:MM, e.g. 21:00.';
  if (f.open !== undefined && f.close !== undefined && toMin(f.open) >= toMin(f.close)) return 'Opening time must be before closing time.';
  if (f.name !== undefined && !String(f.name).trim()) return 'The shop needs a name.';
  if (f.phone !== undefined && !String(f.phone).trim()) return 'The shop needs a phone number.';
  return null;
}

function updateSettings(state, fields) {
  if (!state.settings) state.settings = { name: '', city: '', phone: '', open: '10:00', close: '21:00' };
  var merged = {
    name: fields.name !== undefined ? fields.name : state.settings.name,
    city: fields.city !== undefined ? fields.city : state.settings.city,
    phone: fields.phone !== undefined ? fields.phone : state.settings.phone,
    open: fields.open !== undefined ? fields.open : state.settings.open,
    close: fields.close !== undefined ? fields.close : state.settings.close
  };
  var err = validateSettingsFields(merged);
  if (err) return { ok: false, error: err };
  state.settings.name = String(merged.name).trim();
  state.settings.city = String(merged.city || '').trim();
  state.settings.phone = String(merged.phone).trim();
  state.settings.open = String(merged.open);
  state.settings.close = String(merged.close);
  return { ok: true, settings: state.settings };
}

/* Find bookings by reference (SC-1042) or by phone, partial matches
   allowed. Phone matching needs at least 4 digits so a short query
   does not match every number. Newest first. */
function searchAppointments(state, query) {
  var q = String(query || '').trim();
  if (!q) return [];
  var qLower = q.toLowerCase();
  var qDigits = q.replace(/\D/g, '');
  return state.appointments.filter(function (b) {
    if (b.ref.toLowerCase().indexOf(qLower) !== -1) return true;
    if (qDigits.length >= 4) {
      var phoneDigits = String(b.phone || '').replace(/\D/g, '');
      if (phoneDigits.indexOf(qDigits) !== -1) return true;
    }
    return false;
  }).sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.startMin - a.startMin;
  });
}

/* Legal status moves. Terminal states (done, no-show, cancelled) move
   nowhere; cancelling frees the slot because hasConflict ignores it. */
var NEXT_APPOINTMENT_STATUS = {
  booked: ['arrived', 'no-show', 'cancelled'],
  arrived: ['in-chair', 'no-show'],
  'in-chair': ['done'],
  done: [],
  'no-show': [],
  cancelled: []
};

function setAppointmentStatus(state, id, status) {
  var b = state.appointments.find(function (a) { return a.id === id; });
  if (!b) return { ok: false, error: 'That booking no longer exists.' };
  var allowed = NEXT_APPOINTMENT_STATUS[b.status] || [];
  if (allowed.indexOf(status) === -1) {
    return { ok: false, error: 'Cannot move a ' + b.status + ' booking to ' + status + '.' };
  }
  b.status = status;
  return { ok: true, appointment: b };
}

/* ---- Guest walk-ins (the public form on the landing page and the
   staff board share this, so both write the same shape) ----
   queue entry: { id, name, phone, serviceIds, barberId|null, date,
   joinedAt, status } — phone is the guest's number (staff only, never
   shown on the public board); barberId is an optional preference, the
   guest still takes the first free chair unless staff assign one. */

function validateWalkInFields(f, state) {
  if (!f || !String(f.name || '').trim() || String(f.name).trim().length < 2) return 'Tell us your name (at least 2 letters).';
  var ids = f.serviceIds || [];
  if (!Array.isArray(ids) || !ids.length) return 'Pick a service.';
  var bad = ids.some(function (id) { return !serviceById(state, id); });
  if (bad) return 'That service is no longer on the board — pick another.';
  var phone = String(f.phone || '').trim();
  if (phone && phone.replace(/\D/g, '').length < 10) return 'That phone number looks short — use the full mobile number.';
  if (f.barberId && !barberById(state, f.barberId)) return 'That barber is no longer on the chairs.';
  return null;
}

function addWalkIn(state, fields, joinedAt) {
  var err = validateWalkInFields(fields, state);
  if (err) return { ok: false, error: err };
  var now = new Date();
  var entry = {
    id: nextId('q', state.queue),
    name: String(fields.name).trim(),
    phone: String(fields.phone || '').trim(),
    serviceIds: fields.serviceIds.slice(),
    barberId: fields.barberId || null,
    date: fields.date || todayStr(),
    joinedAt: joinedAt || (String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')),
    status: 'waiting'
  };
  state.queue.push(entry);
  return { ok: true, entry: entry };
}

/* Booking-page prefill from the URL: ?name=&phone=&services=s1,s2&barber=b1
   ("Book this" on a service card, "Book again" for a regular). Only ids
   that still exist are kept; anything unknown is dropped, never trusted. */
function parseBookingPrefill(search, services, barbers) {
  var out = { services: [], barberId: null, name: '', phone: '' };
  var qp;
  try { qp = new URLSearchParams(String(search || '')); } catch (e) { return out; }
  var valid = {};
  (services || []).forEach(function (s) { valid[s.id] = true; });
  out.services = (qp.get('services') || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (id) { return !!valid[id]; });
  var b = qp.get('barber');
  if (b && (barbers || []).some(function (x) { return x.id === b; })) out.barberId = b;
  out.name = qp.get('name') || '';
  out.phone = qp.get('phone') || '';
  return out;
}

/* The public "Today's chairs" board: confirmed bookings plus walk-ins,
   oldest first, capped at `limit` (default 6). A booking shows its time,
   barber and services; a walk-in shows when it joined and its barber
   preference. A walk-in's phone is NEVER in a row — the board is public. */
function publicBoard(state, date, limit) {
  var map = servicesMap(state);
  var rows = [];
  appointmentsOn(state, date).forEach(function (b) {
    if (b.status === 'cancelled' || b.status === 'no-show') return;
    var barber = barberById(state, b.barberId);
    rows.push({
      kind: 'booking', timeMin: b.startMin, time: toHHMM(b.startMin),
      name: b.name,
      services: b.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + '),
      barberName: barber ? barber.name : '—', status: b.status
    });
  });
  queueOn(state, date).forEach(function (q) {
    if (q.status !== 'waiting' && q.status !== 'in-chair') return;
    var pref = q.barberId ? barberById(state, q.barberId) : null;
    rows.push({
      kind: 'walk-in', timeMin: toMin(q.joinedAt || '10:00'), time: q.joinedAt || '10:00',
      name: q.name,
      services: q.serviceIds.map(function (id) { return map[id] ? map[id].name : ''; }).filter(Boolean).join(' + '),
      barberName: pref ? pref.name : 'First free chair', status: q.status
    });
  });
  rows.sort(function (a, b) {
    return (a.timeMin - b.timeMin) || (a.kind === 'booking' ? -1 : 1);
  });
  return rows.slice(0, limit || 6);
}

/* Chair board for the manager dashboard: is each barber busy right now,
   who is in the chair, and what is next. nowMin is minutes from
   midnight; a booked slot that has started counts as busy. */
function chairStatus(state, date, nowMin) {
  return state.barbers.map(function (barber) {
    var todays = state.appointments.filter(function (b) {
      return b.barberId === barber.id && b.date === date && b.status !== 'cancelled' && b.status !== 'no-show';
    }).sort(function (a, b) { return a.startMin - b.startMin; });
    var current = null;
    var next = null;
    todays.forEach(function (b) {
      if (b.status === 'done') return;
      if (!current && (b.status === 'in-chair' || b.status === 'arrived' ||
          (b.status === 'booked' && nowMin >= b.startMin && nowMin < b.startMin + b.duration))) {
        current = b;
      } else if (!next && b.status === 'booked' && b.startMin > nowMin) {
        next = b;
      }
    });
    return { barberId: barber.id, name: barber.name, status: current ? 'busy' : 'free', current: current, next: next };
  });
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
    completedWork: completedWork, earningsByDay: earningsByDay,
    earningsByBarber: earningsByBarber, earningsByService: earningsByService,
    clientHistory: clientHistory,
    formatRs: formatRs, todayStr: todayStr, addDaysStr: addDaysStr,
    seedState: seedState, serviceById: serviceById, barberById: barberById,
    servicesMap: servicesMap, appointmentsOn: appointmentsOn, queueOn: queueOn,
    nextId: nextId, isHHMM: isHHMM,
    addService: addService, updateService: updateService, deleteService: deleteService,
    addBarber: addBarber, updateBarber: updateBarber, deleteBarber: deleteBarber,
    updateSettings: updateSettings, searchAppointments: searchAppointments,
    setAppointmentStatus: setAppointmentStatus, chairStatus: chairStatus,
    addWalkIn: addWalkIn, validateWalkInFields: validateWalkInFields,
    parseBookingPrefill: parseBookingPrefill, publicBoard: publicBoard
  };
}
