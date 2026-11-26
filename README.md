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
- **Walk-in queue** (`queue.html`, staff board) — join the queue, see your
  position and estimated wait; staff call the next person, mark done, or
  remove walk-ins who left.
- **Today's board** (`queue.html`) — appointments for the day with status
  flow booked → arrived → in chair → done, plus no-show and cancel.
  Daily sales (completed appointments + walk-ins) update automatically.
- **Landing page** (`index.html`) — services and prices, barbers with
  ratings, today's chairs, live queue snapshot.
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

12 tests cover slot conflicts, closing-time rules, first-available barber,
queue wait estimates, daily sales and reference uniqueness.

## Structure

```
barber-booking-system/
├── index.html          landing page (services, barbers, today's chairs)
├── book.html           booking flow
├── queue.html          staff board: appointments, queue, sales
├── css/
│   └── main.css        tokens, layout, motion (IntersectionObserver reveals,
│                       counters, sticky nav, prefers-reduced-motion)
├── js/
│   ├── store.js        data layer + pure booking logic (unit tested)
│   ├── landing.js      landing page wiring
│   ├── booking.js      booking flow wiring
│   └── queue.js        staff board wiring
├── test/
│   └── logic.test.js   node --test suite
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
