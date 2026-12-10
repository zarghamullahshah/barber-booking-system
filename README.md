# Sharp Cut Barber Studio — booking system

A working barber shop booking system: services, barbers, appointments and a
walk-in queue, as a self-contained web app. No build step, no dependencies,
no account needed — open it and book.

**Live demo:** https://zarghamullahshah.github.io/barber-booking-system/

## What works

- **Book a chair** (`book.html`) — pick services (with combined price and
  duration), a named barber or first available, a day (today + 6), and a free
  30-minute slot. Only free slots are shown; double-bookings are impossible.
  You get a booking reference (e.g. `SC-1042`) to show at the counter.
- **Walk-in queue** (`index.html`, no login) — join the queue from the
  homepage with name, phone, service and an optional barber preference;
  you get your position and estimated wait, and the entry appears on the
  staff board and the public chairs board at once. The phone is for the
  counter only and never appears on the public board. Staff can add a
  walk-in from the board (`queue.html`) with the same fields.
- **Today's board** (`queue.html`) — appointments for the day with status
  flow booked → arrived → in chair → done, plus no-show and cancel.
  Daily sales (completed appointments + walk-ins) update automatically.
- **Staff login** (`login.html`) — Manager PIN `1234`, Barber PIN `2345`
  (demo PINs, listed here in the README). The board is open to any signed-in staff;
  the dashboard, services editor, bookings view and earnings are
  manager-only. Sessions end when the tab closes.
- **Manager dashboard** (`manager.html`) — today's revenue, bookings,
  chairs busy/free, queue length, chairs right now, coming up, recently
  finished.
- **Services & barbers** (`services.html`, manager) — add, edit and delete
  services (name, duration, price, description) and barbers (name, role,
  speciality), plus shop hours. Changes are live on the booking page at
  once; deletes are blocked while the item has live bookings.
- **Bookings** (`bookings.html`, manager) — every booking across all days,
  search by phone or reference, status flow, no-show and cancel
  (cancelling frees the slot).
- **Earnings** (`earnings.html`, manager) — owner report: revenue by day
  (7/14/30 days), by barber and by service, from completed work only,
  with average ticket and CSV download. Walk-ins are one row of their own.
- **Regulars** (`regulars.html`, manager) — one row per client phone from
  finished work only: visits, total spent, last visit and favourite
  service, ranked by visits. "Book again" opens the booking page
  prefilled with the client's name, phone and usual services.
- **Landing page** (`index.html`) — full-bleed photo hero, services and
  barbers with real photographs, today's chairs (confirmed bookings and
  walk-ins together, oldest first), live queue snapshot. "Book this" on
  a service card opens the booking page with that service preselected.
  All photos are local (`assets/`, sources in `assets/CREDITS.md`).
- **Persistence** — everything saves to `localStorage` on the device
  (key `sharp-cut-v1`), so bookings survive a refresh.

## Run it

Open `index.html` in any browser, or serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Test it

```sh
node --test test/logic.test.js
```

35 tests cover slot conflicts, closing-time rules, first-available barber,
queue wait estimates, daily sales, reference uniqueness, the earnings
report (by day, by barber, by service), the new management helpers
(service/barber CRUD, settings, search, status flow, chair status), the
regulars list (grouping by phone, finished work only, ranking), walk-in
validation, booking-page prefill parsing, and the public board merge
(bookings + walk-ins, sorted, phones excluded).

## Structure

```
barber-booking-system/
├── index.html          landing page (photo hero, services, barbers, queue)
├── book.html           booking flow
├── login.html          staff login (Manager 1234 / Barber 2345)
├── manager.html        owner dashboard: revenue, bookings, chairs, queue
├── services.html       manager editor: services, barbers, shop hours
├── bookings.html       manager bookings: all days, search, status flow
├── queue.html          staff board: appointments, queue, sales
├── earnings.html       owner earnings report: by day, barber, service
├── assets/             local photos (hero, services, barbers) + CREDITS.md
├── css/
│   └── main.css        tokens, layout, motion (IntersectionObserver reveals,
│                       counters, sticky nav, prefers-reduced-motion)
├── js/
│   ├── store.js        data layer + pure booking logic (unit tested)
│   ├── auth.js         staff sessions (sessionStorage) + role guard
│   ├── manager-common.js  session guard, staff chip, toast
│   ├── landing.js      landing page wiring
│   ├── booking.js      booking flow wiring
│   ├── login.js        login form wiring
│   ├── manager.js      dashboard wiring
│   ├── services.js     services/barbers editor wiring
│   ├── bookings.js     bookings manager wiring
│   ├── queue.js        staff board wiring
│   └── earnings.js     earnings report wiring
├── test/
│   └── logic.test.js   node --test suite (35 tests)
└── docs/
    └── ARCHITECTURE.md data model, roles, flows, conventions
```

## Design

Warm paper background, near-black ink, one brass accent, serif display type
— a classic barbershop, not a template. Motion follows the playbook in
`~/workspace/github-daily/DESIGN_PLAYBOOK.md`: 24px one-shot reveals,
easeOutCubic counters, 160–200ms hover lifts, transform/opacity only.

## Business

Sharp Cut Barber Studio, Main Bazaar Road, Sahiwal. Open daily 10:00–21:00.
Cash and JazzCash at the shop. Free cancellation up to 1 hour before.
