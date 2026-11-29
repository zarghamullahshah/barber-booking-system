# Changelog

## [Unreleased]

- Regulars (`regulars.html`): one row per client phone from finished work
  only — visits, total spent, last visit, favourite service, ranked by
  visits — with "Book again" prefilling the booking page with the
  client's name, phone and usual services. New pure function
  `clientHistory`, covered by 4 new tests; seed data now carries three
  weeks of finished work so the list reads true. The bookings search
  test now expects three visits for Zain Malik's phone.

## 1.2.0 — 2026-11-28

- Landing page rebuilt around real photography: full-bleed photo hero
  (today's chairs now a small real-data card inside it), photo cards for
  all 8 services and all 4 barbers, full-bleed photo band, local gallery.
  Every image lives in `assets/` (see `assets/CREDITS.md`) — no hotlinks.
  Service and barber cards are rendered in the HTML itself; the script
  only keeps their text in step with the store.
- Invented numbers removed: the hero no longer claims 3,500+ cuts or a
  4.9/5 rating. Stats are real store numbers (services, barbers,
  bookings today, people in the queue). Barber ratings and job counts
  are gone from the data too.
- Staff login (`login.html`): Manager PIN 1234, Barber PIN 2345,
  session in sessionStorage. The board is open to any signed-in staff;
  the manager dashboard, services editor, bookings view and earnings
  are manager-only.
- Manager dashboard (`manager.html`): today's revenue, bookings, chairs
  busy/free, queue length, chairs right now, coming up, recently
  finished.
- Services & barbers editor (`services.html`): add/edit/delete services
  (name, duration, price, description) and barbers (name, role,
  speciality), plus shop name, city, phone and open/close hours. Edits
  take effect on the booking page at once; deletes are blocked while a
  service or barber has live bookings.
- Bookings manager (`bookings.html`): every booking across all days,
  search by phone or reference, status flow booked → arrived →
  in-chair → done, plus no-show and cancel (cancelling frees the slot).
- New pure store helpers (`addService`, `updateService`,
  `deleteService`, `addBarber`, `updateBarber`, `deleteBarber`,
  `updateSettings`, `searchAppointments`, `setAppointmentStatus`,
  `chairStatus`) and settings-aware slots; 10 new tests, 26 passing.

## 1.1.0 — 2026-11-27

- Owner earnings report (`earnings.html`): revenue by day (7/14/30-day
  ranges), by barber and by service, from completed work only, with
  revenue, jobs, average ticket and top earner KPIs and a CSV download.
  Walk-ins are reported as one row of their own. New pure functions
  (`completedWork`, `earningsByDay`, `earningsByBarber`,
  `earningsByService`), covered by 4 new tests.
- Earnings linked from the staff board nav and the "For the shop"
  footers on the home, booking and board pages.

## 1.0.0 — 2026-11-26

- Booking flow: services, barber (named or first available), 7-day picker,
  free-slot grid, reference numbers, double-booking impossible.
- Walk-in queue with position and estimated wait, staff call-next/done.
- Staff board: appointment status flow, no-show/cancel, daily sales.
- Landing page with services, barbers, today's chairs and live queue.
- 12 unit tests for the booking logic, all passing.
