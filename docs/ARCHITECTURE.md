# Architecture — Sharp Cut Barber Studio

## Data model (localStorage key `sharp-cut-v1`)

```js
{
  services: [{ id, name, duration /* minutes */, price /* Rs */, desc }],
  barbers:  [{ id, name, role, rating, jobs, speciality }],
  appointments: [{
    id, ref /* SC-#### */, name, phone, barberId, serviceIds,
    date /* YYYY-MM-DD */, startMin /* minutes from midnight */,
    duration /* minutes */, status
  }],
  queue: [{
    id, name, serviceIds, date, joinedAt /* HH:MM */, status
  }],
  settings: { name, city, phone, open, close }
}
```

Appointment `status`: `booked → arrived → in-chair → done`, or `no-show` /
`cancelled`. Cancelled and no-show bookings free their slot.
Queue `status`: `waiting → in-chair → done`, or `left`.

## Rules

- The shop is open 10:00–21:00, slots on a 30-minute grid. A booking must
  finish by 21:00, so a 45-minute service cannot start at 20:30.
- A service of N minutes occupies `ceil(N / 30)` grid slots. Two bookings
  for the same barber conflict when their time intervals overlap;
  back-to-back bookings (one ends as the next starts) do not conflict.
- "First available" picks the first barber in roster order who is free at
  the chosen start time.
- Queue wait estimate: people waiting count in full, the person in the
  chair counts at half their service (they are part-way through).
- Daily sales = completed appointments + completed walk-ins for that date.

## Roles and flows

- **Guest** (index, book): browse services/barbers → pick services, barber,
  day, free slot → name + phone → reference number. No account.
- **Staff** (queue): see the day's appointments and the walk-in queue →
  move bookings along the status flow, mark no-shows, call the next
  walk-in, watch sales update.
- Both sides read and write the same store, so a guest booking appears on
  the staff board immediately.

## Conventions

- Zero dependencies, no build step. Pages at root, `css/`, `js/`, `test/`,
  `docs/` — same shape as the restaurant system.
- Pure logic lives in `js/store.js` and is exported for Node tests;
  page scripts only wire the DOM to that logic.
- `localStorage` is the store; if it is unavailable the seed data is used
  in memory for the session.
- Prices in Pakistani rupees, times in 24-hour format, dates `YYYY-MM-DD`.
- Commit messages read like a human developer wrote them.
