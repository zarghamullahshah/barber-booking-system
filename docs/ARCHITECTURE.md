# Architecture — Sharp Cut Barber Studio

## Data model (localStorage key `sharp-cut-v1`)

```js
{
  services: [{ id, name, duration /* minutes */, price /* Rs */, desc, photo /* assets/... */ }],
  barbers:  [{ id, name, role, speciality, photo /* assets/... */ }],
  appointments: [{
    id, ref /* SC-#### */, name, phone, barberId, serviceIds,
    date /* YYYY-MM-DD */, startMin /* minutes from midnight */,
    duration /* minutes */, status
  }],
  queue: [{
    id, name, phone /* counter only, never on the public board */,
    serviceIds, barberId /* optional preference, null = first free chair */,
    date, joinedAt /* HH:MM */, status
  }],
  settings: { name, city, phone, open, close }
}
```

Appointment `status`: `booked → arrived → in-chair → done`, or `no-show` /
`cancelled`. Cancelled and no-show bookings free their slot.
Queue `status`: `waiting → in-chair → done`, or `left`.

## Rules

- The shop is open 10:00–21:00 by default, slots on a 30-minute grid. A booking must
  finish by closing time, so a 45-minute service cannot start at 20:30.
  The manager can change the hours in the services editor; the booking
  page passes the stored hours to `availableSlots`.
- A service of N minutes occupies `ceil(N / 30)` grid slots. Two bookings
  for the same barber conflict when their time intervals overlap;
  back-to-back bookings (one ends as the next starts) do not conflict.
- "First available" picks the first barber in roster order who is free at
  the chosen start time.
- Queue wait estimate: people waiting count in full, the person in the
  chair counts at half their service (they are part-way through).
- Daily sales = completed appointments + completed walk-ins for that date.
- Earnings report = the same completed work, grouped by day, by barber
  and by service. No-shows and cancellations never count; a combined
  booking credits each of its services separately; walk-ins have no
  barber, so they appear as one "Walk-ins" row.

## Roles and flows

- **Guest** (index, book): browse services/barbers → pick services, barber,
  day, free slot → name + phone → reference number. No account.
- **Staff login** (`login.html`, `js/auth.js`): Manager PIN 1234, Barber
  PIN 2345 (demo PINs, printed on the page on purpose). The session lives
  in sessionStorage (`sharp-cut-session`) and ends when the tab closes.
  Pages declare `body[data-requires="manager"|"staff"]`; `js/manager-common.js`
  enforces it and renders the staff chip.
- **Barber** (queue): see the day's appointments and the walk-in queue →
  move bookings along the status flow, mark no-shows, call the next
  walk-in, watch sales update.
- **Manager** (manager, bookings, services, earnings, regulars):
  - Dashboard: today's revenue, bookings, chairs busy/free, queue length,
    chairs right now, coming up, recently finished.
  - Bookings: every booking across all days, search by phone or reference
    (`searchAppointments`), status flow via `setAppointmentStatus`
    (booked → arrived → in-chair → done, plus no-show/cancel; cancelling
    frees the slot).
  - Services & barbers: add/edit/delete through `addService` /
    `updateService` / `deleteService` and the barber equivalents; shop
    hours through `updateSettings`. Deletes are blocked while the item
    has live bookings (booked/arrived/in-chair) — finished work is
    history and does not block. Every change is live on the booking page
    at once, because both read the same store.
  - Earnings: revenue by day, by barber and by service over 7/14/30 days,
    from completed work only, with a CSV download.
  - Regulars: one row per client phone from finished work only
    (`clientHistory`), ranked by visits then spend; "Book again" opens
    `book.html` with `?name=&phone=&services=&barber=` prefilled.
- Both sides read and write the same store, so a guest booking appears on
  the staff board immediately.

## Landing page

- The hero is a full-bleed photograph (`assets/hero.jpg`) with the
  headline over it. Today's chairs are a small real-data card inside the
  hero, not the hero's main visual.
- Service and barber cards are rendered in the HTML itself (with local
  photos from `assets/`), so the sections are never blank headings while
  JS loads. `js/landing.js` only syncs their text (name, price,
  duration, role, speciality) from the store, hides cards the manager
  deleted, and appends a plain card for anything added later.
- The hero stats are real store numbers only — services on the board,
  barbers on chairs, bookings today, people in the queue. No invented
  social proof anywhere: barber ratings and job counts were removed.
- Photos are listed with their sources in `assets/CREDITS.md`. No image
  is hotlinked.

## Conventions

- Zero dependencies, no build step. Pages at root, `css/`, `js/`, `test/`,
  `docs/` — same shape as the restaurant system.
- Pure logic lives in `js/store.js` and is exported for Node tests;
  page scripts only wire the DOM to that logic.
- `localStorage` is the store; if it is unavailable the seed data is used
  in memory for the session.
- Prices in Pakistani rupees, times in 24-hour format, dates `YYYY-MM-DD`.
- Commit messages read like a human developer wrote them.
