# Changelog

## [Unreleased]

- Login prints no PINs (2026-12-09): the login card printed both demo
  PINs, reading as a toy — they live in the README now, not on the
  screen. The README wording says so.
- Guest contact and nav (2026-12-09): the shop phone was plain text
  in the footers — it is a tap-to-call link on the landing and the
  booking page now. The booking page footer sent guests to the
  staff-only board behind the login; it links to the public walk-in
  queue instead. Both the landing and booking navs link to the
  walk-in queue section, so the form is one tap away. (The staff
  pages never printed the number, so there was nothing to fix
  there.)
- Icon and photo polish (2026-12-07): a star sat in front of every barber's speciality, reading as a rating with no number — all four now carry a plain check. The "How it works" steps were bare numbered circles; they now carry icons (tag, clock, check). The gallery showed `service-beard.jpg` twice — once as the Beard Trim card and once as "Beard work" — the gallery now uses a new Pexels photo of a cut in progress (`gallery-cut.jpg`, 1319462), so all four gallery photos are unique. The hero board was last in the stagger (~1.1s); it now lands second, fully in at ~0.77s.
- One staff navigation everywhere (2026-12-07): the board and
  earnings pages used a 3–4 link topbar while the other staff pages
  used the full 8-item sidebar. Both now share the sidebar, each
  with its own link marked active, inside the same shell layout —
  and the footer the board and earnings pages carried (the other
  staff pages have none) is gone, since the sidebar already links
  to everything in it. The two page scripts also guarded their
  top-nav scroll code, which would have thrown once #nav was gone.
  Pinned by a test that reads all six staff pages.
- Public walk-in form completed (audit fix): the homepage form now takes
  name, phone, service and an optional barber preference — guests no
  longer land on the staff login. Entries save through the new shared
  `addWalkIn` helper (validated: name, real service, full phone number,
  real barber) into the same store, so they appear on the staff board
  (with phone and preference, staff-only) and on the public board at
  once. The staff "Add a walk-in" form takes the same fields.
- "Book this" now provably carries its service: the booking page's URL
  prefill is the tested pure function `parseBookingPrefill`
  (`?services=s2` preselects Beard Trim, not the Haircut default;
  unknown ids are dropped, never trusted) — it also still prefills name,
  phone and barber for "Book again".
- "Today's chairs" board now shows confirmed bookings and walk-ins
  together, oldest first (new pure `publicBoard`, capped at 6): a booking
  shows time, barber and service; a walk-in shows its joined time,
  service and barber preference. A phone number never reaches the
  public board — rows carry no phone field at all.
- Booking page nav: "Today's board" sent guests to the staff login
  (`queue.html`); it now points at the public chairs board
  (`index.html#chairs`). The landing nav already pointed there (day-16
  fix), so no change was needed on the homepage.
- 4 new tests (35 passing): walk-in validation and numbering, prefill
  parsing, board merging/sorting/phone exclusion, and wiring checks
  that the pages actually use the new helpers.
- Header pill label fixed: the "Book a chair" label was still invisible in both nav states after the first fix — the `.nav-links a` colour rules outranked `.btn-dark` (0,3,1) vs (0,3,0) at the top, (0,2,0) vs (0,1,0) scrolled — so the label took the page text colour instead of the pill's. New `.nav-links a.btn-dark` rules (plus hover guards) give the pill its own label colour in both states; pinned by a new test.
- Header and logo fixed after the live audit: the nav sat above the hero (not over the photo), so its transparent top state showed cream text on the cream page background and the "Book a chair" label vanished — the top state is now a solid dark bar, and the scrolled state uses a solid translucent cream instead of color-mix. The "S" letter tile is gone: a real scissors logo (`assets/logo.svg`) is now the brand mark on every page (the old tile was broken by a CSS collision — `.brand span` overrode the mark's grid centring and shrank the letter). "Today's queue" in the nav now points at the "Today's chairs" board in the hero instead of the walk-in section. Guests get a real walk-in form on the homepage (name + service → position and wait shown, entry lands on the staff board) instead of being sent to the staff login. "Book this" now carries its service to the booking page (`?services=sN`, which the booking page already supported). Service durations carry a clock icon and barber specialities a star; the nav pill and footer contact carry calendar, phone and pin icons. The chairs board shows 5 entries instead of 3.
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
