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
