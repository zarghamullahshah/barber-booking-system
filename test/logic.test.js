/* Sharp Cut — unit tests for the booking logic (node --test). */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/store.js');

const servicesById = {};
S.SERVICES.forEach((s) => { servicesById[s.id] = s; });

test('time helpers convert both ways', () => {
  assert.equal(S.toMin('10:30'), 630);
  assert.equal(S.toHHMM(630), '10:30');
  assert.equal(S.toHHMM(1260), '21:00');
});

test('service duration and total add up', () => {
  const combo = [servicesById.s1, servicesById.s2]; // haircut + beard
  assert.equal(S.serviceDuration(combo), 45);
  assert.equal(S.serviceTotal(combo), 450);
});

test('slotsNeeded rounds up to the 30-minute grid', () => {
  assert.equal(S.slotsNeeded(15), 1);
  assert.equal(S.slotsNeeded(30), 1);
  assert.equal(S.slotsNeeded(45), 2);
  assert.equal(S.slotsNeeded(25), 1);
});

test('overlapping bookings conflict, back-to-back bookings do not', () => {
  const bookings = [
    { barberId: 'b1', date: '2026-11-27', startMin: 600, duration: 30, status: 'booked' }
  ];
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 600, 30), true);
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 615, 30), true);
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 630, 30), false); // starts when the first ends
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 570, 30), false); // ends when the first starts
  assert.equal(S.hasConflict(bookings, 'b2', '2026-11-27', 600, 30), false); // other barber
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-28', 600, 30), false); // other day
});

test('cancelled and no-show bookings free the slot', () => {
  const bookings = [
    { barberId: 'b1', date: '2026-11-27', startMin: 600, duration: 30, status: 'cancelled' },
    { barberId: 'b1', date: '2026-11-27', startMin: 660, duration: 30, status: 'no-show' }
  ];
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 600, 30), false);
  assert.equal(S.hasConflict(bookings, 'b1', '2026-11-27', 660, 30), false);
});

test('availableSlots skips booked times and respects closing time', () => {
  const bookings = [
    { barberId: 'b1', date: '2026-11-27', startMin: 600, duration: 30, status: 'booked' }
  ];
  const slots = S.availableSlots(bookings, 'b1', '2026-11-27', 30);
  assert.ok(!slots.includes('10:00'));
  assert.ok(slots.includes('10:30'));
  assert.ok(slots.includes('20:30')); // last 30-min slot ends 21:00
  assert.ok(!slots.includes('21:00'));
  const long = S.availableSlots(bookings, 'b1', '2026-11-27', 45);
  assert.ok(!long.includes('20:30')); // 45 min would run past closing
  assert.ok(long.includes('20:00'));
});

test('firstAvailableBarber skips the busy barber', () => {
  const bookings = [
    { barberId: 'b1', date: '2026-11-27', startMin: 600, duration: 30, status: 'booked' }
  ];
  const picked = S.firstAvailableBarber(S.BARBERS, bookings, '2026-11-27', 600, 30);
  assert.equal(picked.id, 'b2');
  const none = S.firstAvailableBarber(
    S.BARBERS,
    S.BARBERS.map((b) => ({ barberId: b.id, date: '2026-11-27', startMin: 600, duration: 30, status: 'booked' })),
    '2026-11-27', 600, 30);
  assert.equal(none, null);
});

test('booking references are unique', () => {
  const existing = [{ ref: 'SC-1234' }];
  const refs = new Set();
  for (let i = 0; i < 50; i++) refs.add(S.newBookingRef(existing.concat([...refs].map((r) => ({ ref: r })))));
  assert.equal(refs.size, 50);
  assert.ok(!refs.has('SC-1234'));
});

test('queue wait counts the chair at half and the line in full', () => {
  const queue = [
    { serviceIds: ['s1'], status: 'in-chair' },   // 30 min -> 15
    { serviceIds: ['s2'], status: 'waiting' },    // 15 min -> 15
    { serviceIds: ['s4'], status: 'waiting' },    // 45 min -> 45
    { serviceIds: ['s1'], status: 'done' }        // 0
  ];
  assert.equal(S.queueWaitMinutes(queue, servicesById), 75);
  assert.equal(S.queueWaitMinutes([], servicesById), 0);
});

test('daySales counts only completed work on that date', () => {
  const appts = [
    { date: '2026-11-27', serviceIds: ['s1'], status: 'done' },       // 300
    { date: '2026-11-27', serviceIds: ['s4'], status: 'booked' },     // 0, not done
    { date: '2026-11-28', serviceIds: ['s1'], status: 'done' }        // 0, other day
  ];
  const queue = [
    { date: '2026-11-27', serviceIds: ['s2'], status: 'done' }        // 150
  ];
  assert.equal(S.daySales(appts, queue, servicesById, '2026-11-27'), 450);
});

test('seed state is consistent: no double-booked barber', () => {
  const st = S.seedState();
  assert.equal(st.services.length, 8);
  assert.equal(st.barbers.length, 4);
  st.appointments.forEach((a) => {
    assert.equal(S.hasConflict(
      st.appointments.filter((b) => b !== a), a.barberId, a.date, a.startMin, a.duration), false);
  });
});

test('addDaysStr rolls over month end', () => {
  assert.equal(S.addDaysStr('2026-11-30', 1), '2026-12-01');
  assert.equal(S.addDaysStr('2026-11-26', 7), '2026-12-03');
});

test('completedWork counts only finished jobs in the date range', () => {
  const appts = [
    { date: '2026-11-27', barberId: 'b1', serviceIds: ['s1'], status: 'done' },       // 300
    { date: '2026-11-27', barberId: 'b1', serviceIds: ['s4'], status: 'booked' },     // not done
    { date: '2026-11-28', barberId: 'b1', serviceIds: ['s1'], status: 'done' }        // other day
  ];
  const queue = [
    { date: '2026-11-27', serviceIds: ['s2'], status: 'done' },   // 150, walk-in
    { date: '2026-11-27', serviceIds: ['s1'], status: 'left' }    // left, not done
  ];
  const work = S.completedWork(appts, queue, servicesById, '2026-11-27', '2026-11-27');
  assert.equal(work.length, 2);
  assert.equal(work.reduce((s, w) => s + w.total, 0), 450);
  assert.equal(work[1].barberId, null);
});

test('earningsByDay totals completed work only, every day present', () => {
  const appts = [
    { date: '2026-11-26', barberId: 'b1', serviceIds: ['s1'], status: 'done' },
    { date: '2026-11-26', barberId: 'b2', serviceIds: ['s4'], status: 'done' },
    { date: '2026-11-24', barberId: 'b1', serviceIds: ['s1'], status: 'done' }
  ];
  const days = S.earningsByDay(appts, [], servicesById, 3, '2026-11-26');
  assert.deepEqual(days.map((d) => d.date), ['2026-11-24', '2026-11-25', '2026-11-26']);
  assert.deepEqual(days.map((d) => d.total), [300, 0, 700]);
  assert.deepEqual(days.map((d) => d.jobs), [1, 0, 2]);
});

test('earningsByBarber splits by barber and groups walk-ins', () => {
  const appts = [
    { date: '2026-11-27', barberId: 'b1', serviceIds: ['s1'], status: 'done' }, // 300
    { date: '2026-11-27', barberId: 'b1', serviceIds: ['s4'], status: 'done' }, // 400
    { date: '2026-11-27', barberId: 'b2', serviceIds: ['s2'], status: 'done' }  // 150
  ];
  const queue = [
    { date: '2026-11-27', serviceIds: ['s1'], status: 'done' } // 300, walk-in
  ];
  const rows = S.earningsByBarber(appts, queue, servicesById, S.BARBERS, '2026-11-27', '2026-11-27');
  assert.equal(rows[0].name, 'Ahmed Raza');
  assert.equal(rows[0].total, 700);
  assert.equal(rows[0].jobs, 2);
  const walkins = rows.find((r) => r.barberId === null);
  assert.equal(walkins.name, 'Walk-ins');
  assert.equal(walkins.total, 300);
  assert.equal(S.earningsByBarber([], [], servicesById, S.BARBERS, '2026-11-27', '2026-11-27').length, 0);
});

test('earningsByService credits each service in a combined booking', () => {
  const appts = [
    { date: '2026-11-27', barberId: 'b1', serviceIds: ['s1', 's2'], status: 'done' }, // 300 + 150
    { date: '2026-11-27', barberId: 'b2', serviceIds: ['s1'], status: 'done' }        // 300
  ];
  const rows = S.earningsByService(appts, [], servicesById, '2026-11-27', '2026-11-27');
  assert.equal(rows[0].name, 'Haircut');
  assert.equal(rows[0].total, 600);
  assert.equal(rows[0].count, 2);
  assert.equal(rows.find((r) => r.name === 'Beard Trim').total, 150);
});

test('seed services and barbers carry a local photo, no invented ratings', () => {
  S.SERVICES.forEach((s) => {
    assert.ok(s.photo.startsWith('assets/'), s.id + ' has a local photo');
  });
  S.BARBERS.forEach((b) => {
    assert.ok(b.photo.startsWith('assets/'), b.id + ' has a local photo');
    assert.equal(b.rating, undefined);
    assert.equal(b.jobs, undefined);
  });
});

test('availableSlots respects the hours it is given', () => {
  const slots = S.availableSlots([], 'b1', '2026-11-27', 30, 600, 720);
  assert.deepEqual(slots, ['10:00', '10:30', '11:00', '11:30']);
  assert.ok(!S.availableSlots([], 'b1', '2026-11-27', 30).includes('09:30'));
});

test('addService validates and numbers the new service', () => {
  const st = S.seedState();
  assert.equal(S.addService(st, { name: '', duration: 30, price: 100 }).ok, false);
  assert.equal(S.addService(st, { name: 'Trim', duration: 0, price: 100 }).ok, false);
  assert.equal(S.addService(st, { name: 'Trim', duration: 30, price: -5 }).ok, false);
  const r = S.addService(st, { name: 'Grey Coverage', duration: 40, price: 500, desc: 'Root touch-up' });
  assert.equal(r.ok, true);
  assert.equal(r.service.id, 's9');
  assert.equal(st.services.length, 9);
});

test('updateService changes a price, rejects bad values', () => {
  const st = S.seedState();
  assert.equal(S.updateService(st, 's1', { price: 350 }).ok, true);
  assert.equal(S.serviceById(st, 's1').price, 350);
  assert.equal(S.updateService(st, 's1', { duration: 999 }).ok, false);
  assert.equal(S.updateService(st, 's99', { price: 1 }).ok, false);
});

test('deleteService is blocked while the service is on live bookings', () => {
  const st = S.seedState();
  // s1 is on a3, a booked appointment today
  assert.equal(S.deleteService(st, 's1').ok, false);
  // s5 is only on a5, also booked today — cancel it first, then delete works
  S.setAppointmentStatus(st, 'a5', 'cancelled');
  assert.equal(S.deleteService(st, 's5').ok, true);
  assert.equal(st.services.length, 7);
  // a done appointment alone does not block a delete (history only)
  const st2 = S.seedState();
  st2.appointments = st2.appointments.filter((a) => a.status === 'done');
  st2.queue = [];
  assert.equal(S.deleteService(st2, 's1').ok, true);
});

test('barber CRUD: add, rename, delete blocked while booked', () => {
  const st = S.seedState();
  assert.equal(S.addBarber(st, { name: '', role: 'Barber' }).ok, false);
  const r = S.addBarber(st, { name: 'Zain Abbas', role: 'Junior Barber', speciality: 'Fades' });
  assert.equal(r.ok, true);
  assert.equal(r.barber.id, 'b5');
  assert.equal(S.updateBarber(st, 'b5', { role: 'Senior Barber' }).service, undefined);
  assert.equal(S.barberById(st, 'b5').role, 'Senior Barber');
  assert.equal(S.deleteBarber(st, 'b1').ok, false); // b1 has booked appointments
  assert.equal(S.deleteBarber(st, 'b5').ok, true);
});

test('updateSettings rejects a closing time before opening', () => {
  const st = S.seedState();
  assert.equal(S.updateSettings(st, { open: '21:00', close: '10:00' }).ok, false);
  assert.equal(S.updateSettings(st, { open: '9:00' }).ok, false);
  const r = S.updateSettings(st, { open: '09:00', close: '20:00' });
  assert.equal(r.ok, true);
  assert.equal(st.settings.open, '09:00');
  assert.equal(st.settings.close, '20:00');
});

test('searchAppointments finds by reference or phone', () => {
  const st = S.seedState();
  const byRef = S.searchAppointments(st, 'SC-1042');
  assert.equal(byRef.length, 1);
  assert.equal(byRef[0].name, 'Zain Malik');
  const byPhone = S.searchAppointments(st, '0321-5550142');
  assert.equal(byPhone.length, 3); // Zain Malik is a regular: three visits
  assert.equal(byPhone[0].ref, 'SC-1042');
  assert.equal(S.searchAppointments(st, '55501').length, 12); // all seed phones share it
  assert.equal(S.searchAppointments(st, '').length, 0);
  assert.equal(S.searchAppointments(st, 'nobody').length, 0);
});

test('setAppointmentStatus only allows the next step', () => {
  const st = S.seedState();
  assert.equal(S.setAppointmentStatus(st, 'a3', 'arrived').ok, true);
  assert.equal(S.setAppointmentStatus(st, 'a3', 'done').ok, false); // must pass in-chair
  assert.equal(S.setAppointmentStatus(st, 'a3', 'in-chair').ok, true);
  assert.equal(S.setAppointmentStatus(st, 'a3', 'done').ok, true);
  assert.equal(S.setAppointmentStatus(st, 'a3', 'cancelled').ok, false); // done is terminal
  assert.equal(S.setAppointmentStatus(st, 'a4', 'cancelled').ok, true);
  assert.equal(S.setAppointmentStatus(st, 'a99', 'done').ok, false);
});

test('chairStatus marks busy chairs and the next booking', () => {
  const st = S.seedState();
  st.appointments = [
    { id: 'x1', ref: 'SC-1', name: 'A', phone: '1', barberId: 'b1', serviceIds: ['s1'], date: '2026-11-27', startMin: 600, duration: 30, status: 'booked' },
    { id: 'x2', ref: 'SC-2', name: 'B', phone: '2', barberId: 'b2', serviceIds: ['s1'], date: '2026-11-27', startMin: 600, duration: 30, status: 'in-chair' },
    { id: 'x3', ref: 'SC-3', name: 'C', phone: '3', barberId: 'b3', serviceIds: ['s1'], date: '2026-11-27', startMin: 720, duration: 30, status: 'booked' }
  ];
  const chairs = S.chairStatus(st, '2026-11-27', 615);
  const byId = {};
  chairs.forEach((c) => { byId[c.barberId] = c; });
  assert.equal(byId.b1.status, 'busy'); // booked slot has started
  assert.equal(byId.b1.current.name, 'A');
  assert.equal(byId.b2.status, 'busy');
  assert.equal(byId.b3.status, 'free');
  assert.equal(byId.b3.next.name, 'C');
  assert.equal(byId.b4.status, 'free');
  assert.equal(byId.b4.next, null);
});

test('clientHistory groups finished visits by phone', () => {
  const byId = { s1: { name: 'Haircut', price: 300 }, s2: { name: 'Beard Trim', price: 150 } };
  const appts = [
    { name: 'Zain', phone: '0321', serviceIds: ['s1'], date: '2026-11-20', status: 'done' },
    { name: 'Zain', phone: '0321', serviceIds: ['s1', 's2'], date: '2026-11-27', status: 'done' },
    { name: 'Hassan', phone: '0300', serviceIds: ['s2'], date: '2026-11-27', status: 'done' },
    { name: 'Ghost', phone: '0333', serviceIds: ['s1'], date: '2026-11-27', status: 'booked' },
    { name: 'No Phone', phone: '', serviceIds: ['s1'], date: '2026-11-27', status: 'done' },
  ];
  const list = S.clientHistory(appts, [], byId);
  assert.equal(list.length, 2);
  assert.equal(list[0].phone, '0321');
  assert.equal(list[0].visits, 2);
  assert.equal(list[0].spent, 300 + 450);
  assert.equal(list[0].lastDate, '2026-11-27');
  assert.equal(list[0].favouriteService, 'Haircut');
  assert.deepEqual(list[0].lastServices, ['s1', 's2']);
  assert.equal(list[1].phone, '0300');
  assert.equal(list[1].visits, 1);
});

test('clientHistory counts only done work and sorts by visits then spend', () => {
  const byId = { s1: { name: 'Haircut', price: 300 }, s4: { name: 'Haircut + Beard', price: 400 } };
  const appts = [
    { name: 'A', phone: '1', serviceIds: ['s1'], date: '2026-11-20', status: 'done' },
    { name: 'B', phone: '2', serviceIds: ['s4'], date: '2026-11-20', status: 'done' },
    { name: 'B', phone: '2', serviceIds: ['s4'], date: '2026-11-21', status: 'done' },
    { name: 'C', phone: '3', serviceIds: ['s1'], date: '2026-11-20', status: 'cancelled' },
  ];
  const list = S.clientHistory(appts, [], byId);
  assert.deepEqual(list.map((c) => c.phone), ['2', '1']);
  assert.equal(list[0].spent, 800);
});

test('clientHistory includes done walk-ins that carry a phone', () => {
  const byId = { s1: { name: 'Haircut', price: 300 } };
  const queue = [{ name: 'Walk', phone: '0444', serviceIds: ['s1'], date: '2026-11-27', status: 'done' }];
  const list = S.clientHistory([], queue, byId);
  assert.equal(list.length, 1);
  assert.equal(list[0].visits, 1);
  const noPhone = S.clientHistory([], [{ name: 'Anon', serviceIds: ['s1'], date: '2026-11-27', status: 'done' }], byId);
  assert.equal(noPhone.length, 0);
});

test('seed regulars: Zain Malik is the top regular', () => {
  const st = S.seedState();
  const list = S.clientHistory(st.appointments, st.queue, S.servicesMap(st));
  assert.equal(list.length, 8);
  assert.equal(list[0].name, 'Zain Malik');
  assert.equal(list[0].visits, 3);
  assert.equal(list[0].spent, 1050);
  assert.equal(list[0].favouriteService, 'Haircut');
  assert.equal(list[1].name, 'Hassan Raza');
  assert.equal(list[1].visits, 2);
});

test('addWalkIn validates name, service, phone and barber preference', () => {
  const st = S.seedState();
  assert.equal(S.addWalkIn(st, { name: '', serviceIds: ['s1'] }).ok, false);
  assert.equal(S.addWalkIn(st, { name: 'A', serviceIds: ['s1'] }).ok, false);
  assert.equal(S.addWalkIn(st, { name: 'Ali', serviceIds: [] }).ok, false);
  assert.equal(S.addWalkIn(st, { name: 'Ali', serviceIds: ['s99'] }).ok, false);
  assert.equal(S.addWalkIn(st, { name: 'Ali', serviceIds: ['s1'], phone: '0300' }).ok, false);
  assert.equal(S.addWalkIn(st, { name: 'Ali', serviceIds: ['s1'], barberId: 'b99' }).ok, false);
  const r = S.addWalkIn(st, { name: 'Ali Khan', phone: '0300-5550199', serviceIds: ['s2'], barberId: 'b3', date: '2026-11-27' }, '11:20');
  assert.equal(r.ok, true);
  assert.equal(r.entry.id, 'q4'); // seed queue is q1–q3
  assert.equal(r.entry.phone, '0300-5550199');
  assert.equal(r.entry.barberId, 'b3');
  assert.equal(r.entry.joinedAt, '11:20');
  assert.equal(r.entry.status, 'waiting');
  assert.equal(S.queueOn(st, '2026-11-27').length, 1);
  // phone and barber are optional
  const plain = S.addWalkIn(st, { name: 'Noor', serviceIds: ['s1'], date: '2026-11-27' }, '11:25');
  assert.equal(plain.ok, true);
  assert.equal(plain.entry.phone, '');
  assert.equal(plain.entry.barberId, null);
});

test('parseBookingPrefill keeps only services and barbers that still exist', () => {
  const pre = S.parseBookingPrefill('?services=s2', S.SERVICES, S.BARBERS);
  assert.deepEqual(pre.services, ['s2']); // Beard Trim, not the Haircut default
  assert.deepEqual(S.parseBookingPrefill('?services=s2,s4', S.SERVICES, S.BARBERS).services, ['s2', 's4']);
  assert.deepEqual(S.parseBookingPrefill('?services=s2,s99', S.SERVICES, S.BARBERS).services, ['s2']);
  assert.deepEqual(S.parseBookingPrefill('?services=s99', S.SERVICES, S.BARBERS).services, []);
  assert.deepEqual(S.parseBookingPrefill('', S.SERVICES, S.BARBERS).services, []);
  assert.equal(S.parseBookingPrefill('?barber=b3', S.SERVICES, S.BARBERS).barberId, 'b3');
  assert.equal(S.parseBookingPrefill('?barber=b99', S.SERVICES, S.BARBERS).barberId, null);
  const full = S.parseBookingPrefill('?name=Zain%20Malik&phone=0321-5550142&services=s1%2Cs2&barber=b1', S.SERVICES, S.BARBERS);
  assert.equal(full.name, 'Zain Malik');
  assert.equal(full.phone, '0321-5550142');
  assert.deepEqual(full.services, ['s1', 's2']);
  assert.equal(full.barberId, 'b1');
});

test('publicBoard merges bookings and walk-ins, oldest first, no phones', () => {
  const st = S.seedState();
  st.appointments = [
    { id: 'x1', ref: 'SC-1', name: 'Booked Late', phone: '0300-1111111', barberId: 'b1', serviceIds: ['s1'], date: '2026-11-27', startMin: 900, duration: 30, status: 'booked' },
    { id: 'x2', ref: 'SC-2', name: 'Booked Early', phone: '0300-2222222', barberId: 'b2', serviceIds: ['s2'], date: '2026-11-27', startMin: 660, duration: 15, status: 'booked' },
    { id: 'x3', ref: 'SC-3', name: 'Cancelled', phone: '0300-3333333', barberId: 'b1', serviceIds: ['s1'], date: '2026-11-27', startMin: 720, duration: 30, status: 'cancelled' },
    { id: 'x4', ref: 'SC-4', name: 'No-show', phone: '0300-4444444', barberId: 'b1', serviceIds: ['s1'], date: '2026-11-27', startMin: 780, duration: 30, status: 'no-show' },
    { id: 'x5', ref: 'SC-5', name: 'Other Day', phone: '0300-5555555', barberId: 'b1', serviceIds: ['s1'], date: '2026-11-28', startMin: 600, duration: 30, status: 'booked' }
  ];
  st.queue = [
    { id: 'q1', name: 'Walk-in Early', phone: '0333-9999999', serviceIds: ['s4'], barberId: 'b3', date: '2026-11-27', joinedAt: '10:05', status: 'waiting' },
    { id: 'q2', name: 'Walk-in Late', phone: '0333-8888888', serviceIds: ['s2'], date: '2026-11-27', joinedAt: '12:00', status: 'in-chair' },
    { id: 'q3', name: 'Walk-in Done', phone: '0333-7777777', serviceIds: ['s1'], date: '2026-11-27', joinedAt: '09:00', status: 'done' },
    { id: 'q4', name: 'Walk-in Left', phone: '0333-6666666', serviceIds: ['s1'], date: '2026-11-27', joinedAt: '09:30', status: 'left' }
  ];
  const rows = S.publicBoard(st, '2026-11-27');
  assert.deepEqual(rows.map((r) => r.name), ['Walk-in Early', 'Booked Early', 'Walk-in Late', 'Booked Late']);
  assert.deepEqual(rows.map((r) => r.kind), ['walk-in', 'booking', 'walk-in', 'booking']);
  assert.equal(rows[0].barberName, 'Usman Ghani'); // preferred barber
  assert.equal(rows[0].services, 'Haircut + Beard');
  assert.equal(rows[1].time, '11:00');
  assert.equal(rows[2].barberName, 'First free chair');
  rows.forEach((r) => { assert.equal('phone' in r, false, 'a phone must never reach the public board'); });
  assert.deepEqual(JSON.stringify(rows).includes('0300'), false);
  assert.deepEqual(JSON.stringify(rows).includes('0333'), false);
  assert.equal(S.publicBoard(st, '2026-11-27', 2).length, 2); // limit respected
  assert.equal(S.publicBoard(st, '2026-11-29').length, 0);
});

test('public board wiring: landing uses the merged board, forms carry phone and barber', () => {
  const fs = require('node:fs');
  const landing = fs.readFileSync(__dirname + '/../js/landing.js', 'utf8');
  assert.ok(landing.includes('publicBoard(state, today'), 'landing renders the merged board');
  assert.ok(landing.includes('addWalkIn(state'), 'landing walk-in form saves through addWalkIn');
  assert.ok(landing.includes('walkin-phone'), 'landing form reads the phone field');
  assert.ok(landing.includes('walkin-barber'), 'landing form reads the barber preference');
  const index = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  assert.ok(index.includes('id="walkin-phone"'), 'public form has a phone field');
  assert.ok(index.includes('id="walkin-barber"'), 'public form has a barber preference');
  const booking = fs.readFileSync(__dirname + '/../js/booking.js', 'utf8');
  assert.ok(booking.includes('parseBookingPrefill(window.location.search'), 'booking page preselects from the URL');
  const bookHtml = fs.readFileSync(__dirname + '/../book.html', 'utf8');
  assert.ok(!bookHtml.includes('<a href="queue.html">Today\'s board</a>'),
    'guests on the booking page are no longer sent to the staff login');
  assert.ok(bookHtml.includes('href="index.html#chairs"'), 'booking page nav points at the public chairs board');
});

/* The header pill label vanished live (14:06 PKT check): .nav-links a colour
   rules outrank .btn-dark in both header states. These rules must exist and
   must come after the plain .nav-links a rules so the pill keeps its own
   text colour on its own background. */
test('header pill keeps its label colour in both nav states', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(__dirname + '/../css/main.css', 'utf8');
  assert.ok(css.includes('.nav-links a.btn-dark { color: var(--dark-ink); }'),
    'scrolled pill label must be light on the dark pill');
  assert.ok(css.includes('.nav-over-photo:not(.scrolled) .nav-links a.btn-dark { color: var(--dark); }'),
    'top-state pill label must be dark on the cream pill');
  const pillPos = css.indexOf('.nav-links a.btn-dark {');
  const linksPos = css.indexOf('.nav-links a {');
  assert.ok(pillPos > linksPos, 'pill rule must come after the plain nav-link rule');
});

/* The board and earnings pages once used a topbar with 3–4 links while
   every other staff page used the full 8-item sidebar — the board,
   the most-visited working screen, had different chrome from the
   dashboard. All six staff pages now share the sidebar, each with
   its own link marked active, and the page scripts no longer assume
   a #nav exists (they did, and would have thrown). */
test('every staff page shows the same sidebar with itself active', () => {
  const fs = require('node:fs');
  const pages = {
    'manager.html': 'manager.html',
    'queue.html': 'queue.html',
    'bookings.html': 'bookings.html',
    'services.html': 'services.html',
    'regulars.html': 'regulars.html',
    'earnings.html': 'earnings.html'
  };
  Object.entries(pages).forEach(([page, self]) => {
    const html = fs.readFileSync(__dirname + '/../' + page, 'utf8');
    assert.ok(html.includes('<aside class="sidebar">'), page + ' has no sidebar');
    assert.ok(!html.includes('<nav class="nav"'), page + ' still has a topbar');
    const items = html.match(/class="nav-item[^"]*"/g) || [];
    assert.equal(items.length, 8, page + ' sidebar has ' + items.length + ' items, not 8');
    assert.ok(html.includes('<a class="nav-item is-active" href="' + self + '">'),
      page + ' does not mark itself active');
    assert.ok(html.includes('<div id="staff-slot"></div>'), page + ' has no staff slot');
  });
  ['js/queue.js', 'js/earnings.js'].forEach((file) => {
    const src = fs.readFileSync(__dirname + '/../' + file, 'utf8');
    assert.ok(src.includes('if (nav) {'), file + ' still dereferences #nav unguarded');
  });
});

/* A star SVG sat in front of every barber's speciality — it reads as
   a rating with no number behind it. The specialities now carry a
   plain check instead, the "How it works" steps carry icons, the
   gallery no longer shows the Beard Trim photo twice, and the board
   no longer waits until ~1.1s to appear. */
test('no star-without-rating; steps carry icons; gallery is 4 unique photos', () => {
  const fs = require('node:fs');
  const index = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  assert.ok(!index.includes('M12 2l2.9 6.3 6.9.8-5.1 4.7'),
    'landing still uses a star bullet for barber specialities');
  const checks = (index.match(/M9 16\.17L4\.83 12l-1\.42 1\.41L9 19 21 7l-1\.41-1\.41z/g) || []).length;
  assert.ok(checks >= 4, 'specialities should carry the check bullet, found ' + checks);
  const steps = index.match(/<div class="step-num">([\s\S]*?)<\/div>/g) || [];
  assert.equal(steps.length, 3, 'how-it-works should have three steps');
  steps.forEach((s, i) => {
    assert.ok(s.includes('<svg'), 'step ' + (i + 1) + ' has no icon');
    assert.ok(!/>\d</.test(s), 'step ' + (i + 1) + ' still shows a bare number');
  });
  const gallery = index.match(/<div class="gallery"[\s\S]*?<\/div>/)[0];
  const srcs = [...gallery.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(srcs.length, 4, 'gallery should show four photos');
  assert.equal(new Set(srcs).size, 4, 'gallery repeats a photo: ' + srcs.join(', '));
  assert.ok(srcs.includes('assets/gallery-cut.jpg'), 'gallery does not use the new cut photo');
});

test('the board lands early in the hero stagger', () => {
  const fs = require('node:fs');
  const index = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  const m = index.match(/<div class="mockup rv" id="chairs" style="--i:(\d+)">/);
  assert.ok(m, 'hero board mockup not found');
  /* 70ms per step + a 0.7s reveal: --i:1 puts the board fully in at
     ~0.77s; the old --i:5 took ~1.1s. */
  assert.ok(Number(m[1]) <= 1, 'board stagger is --i:' + m[1] + ', still late');
});

/* The shop phone was plain text in the footers, the booking page
   footer sent guests to the staff board behind the login, and no nav
   linked to the walk-in queue section. */
test('shop phone is tappable, guests stay on public pages', () => {
  const fs = require('node:fs');
  const index = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  const book = fs.readFileSync(__dirname + '/../book.html', 'utf8');
  [index, book].forEach((html, i) => {
    const page = i === 0 ? 'index.html' : 'book.html';
    assert.ok(html.includes('<a href="tel:03255550100">0325-5550100</a>'), page + ' phone is not a tap-to-call link');
  });
  assert.ok(!/>([^<]*0325-5550100)/.test(index.replace('<a href="tel:03255550100">0325-5550100</a>', '')),
    'index still prints the phone as plain text somewhere');
  const nav = index.slice(index.indexOf('<nav'), index.indexOf('</nav>'));
  assert.ok(nav.includes('href="#queue"'), 'landing nav has no walk-in queue link');
  const bookNav = book.slice(book.indexOf('<nav'), book.indexOf('</nav>'));
  assert.ok(bookNav.includes('href="index.html#queue"'), 'booking nav has no walk-in queue link');
  assert.ok(!book.includes('href="queue.html"'), 'booking page still links guests to the staff board');
  assert.ok(book.includes('href="index.html#queue">Join the walk-in queue</a>'), 'booking footer does not point guests at the queue');
});

/* The login card printed both demo PINs, reading as a toy. The PINs
   live in the README now, not on the screen. */
test('login prints no PINs, README still lists them', () => {
  const fs = require('node:fs');
  const login = fs.readFileSync(__dirname + '/../login.html', 'utf8');
  assert.ok(!login.includes('Demo PINs'), 'login still prints the demo PINs');
  ['1234', '2345'].forEach((pin) => {
    assert.ok(!login.includes(pin), 'login still prints PIN ' + pin);
  });
  const readme = fs.readFileSync(__dirname + '/../README.md', 'utf8');
  assert.ok(readme.includes('Manager PIN `1234`'), 'README lost the manager PIN');
  assert.ok(readme.includes('Barber PIN `2345`'), 'README lost the barber PIN');
});
