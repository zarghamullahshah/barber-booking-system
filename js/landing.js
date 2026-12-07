/* Sharp Cut — landing page: hero today-card, real stats, and keeping the
   static service/barber cards in step with the store (the manager can
   rename a service or change a price — the card text follows). */
'use strict';

var state = loadState();
var map = servicesMap(state);
var settings = state.settings || {};
var openHour = settings.open || '10:00';
var closeHour = settings.close || '21:00';

/* Sticky nav */
var nav = document.getElementById('nav');
var sentinel = document.createElement('div');
sentinel.style.cssText = 'position:absolute;top:24px;height:1px;width:1px';
document.body.prepend(sentinel);
new IntersectionObserver(function (es) {
  nav.classList.toggle('scrolled', !es[0].isIntersecting);
}).observe(sentinel);

/* Scroll reveals (one-shot) */
var io = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  });
}, { threshold: .15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

/* Animated counters */
var cio = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    if (!e.isIntersecting) return;
    cio.unobserve(e.target);
    var el = e.target, target = Number(el.dataset.count), dec = Number(el.dataset.decimal || 0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = dec ? (target / 10).toFixed(1) : target.toLocaleString('en-PK');
      return;
    }
    var t0 = null, dur = 1400;
    (function tick(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur), v = target * (1 - Math.pow(1 - p, 3));
      el.textContent = dec ? (v / 10).toFixed(1) : Math.round(v).toLocaleString('en-PK');
      if (p < 1) requestAnimationFrame(tick);
    })(performance.now());
  });
}, { threshold: .5 });
document.querySelectorAll('.count').forEach(function (el) { cio.observe(el); });

/* Opening hours come from the shop settings, not from hard-coded text. */
document.querySelectorAll('[data-hours]').forEach(function (el) {
  el.textContent = 'Open daily ' + openHour + '–' + closeHour;
});

/* Keep the static cards honest: names, prices and durations follow the
   store. A service the manager deleted hides; one added later gets a
   plain card (no photo) appended at the end. Same for barbers. */
function syncServiceCards() {
  var grid = document.getElementById('service-grid');
  var known = {};
  state.services.forEach(function (s) {
    known[s.id] = true;
    var card = grid.querySelector('[data-service="' + s.id + '"]');
    if (!card) {
      card = document.createElement('article');
      card.className = 'card service-card rv in';
      card.setAttribute('data-service', s.id);
      card.innerHTML = '<div class="service-body">' +
        '<div class="row"><h3 data-field="name"></h3><span class="price" data-field="price"></span></div>' +
        '<p class="muted" data-field="desc"></p><span class="meta" data-field="meta"></span>' +
        '<div style="margin-top:10px"><a class="btn btn-ghost btn-sm" href="book.html?services=' + s.id + '">Book this</a></div></div>';
      grid.appendChild(card);
    }
    var set = function (field, value) {
      var el = card.querySelector('[data-field="' + field + '"]');
      if (el) el.textContent = value;
    };
    set('name', s.name);
    set('price', formatRs(s.price));
    set('desc', s.desc || '');
    set('meta', s.duration + ' min');
  });
  grid.querySelectorAll('[data-service]').forEach(function (card) {
    if (!known[card.getAttribute('data-service')]) card.style.display = 'none';
  });
}

function syncBarberCards() {
  var grid = document.getElementById('barber-grid');
  var known = {};
  state.barbers.forEach(function (b) {
    known[b.id] = true;
    var card = grid.querySelector('[data-barber="' + b.id + '"]');
    if (!card) {
      card = document.createElement('article');
      card.className = 'card barber-card rv in';
      card.setAttribute('data-barber', b.id);
      card.innerHTML = '<div class="barber-body">' +
        '<h3 data-field="name"></h3><p class="muted" data-field="role"></p>' +
        '<p class="meta" data-field="speciality"></p></div>';
      grid.appendChild(card);
    }
    var set = function (field, value) {
      var el = card.querySelector('[data-field="' + field + '"]');
      if (el) el.textContent = value;
    };
    set('name', b.name);
    set('role', b.role || '');
    set('speciality', b.speciality || '');
  });
  grid.querySelectorAll('[data-barber]').forEach(function (card) {
    if (!known[card.getAttribute('data-barber')]) card.style.display = 'none';
  });
}

syncServiceCards();
syncBarberCards();

/* Hero: today's chairs — confirmed bookings and walk-ins together,
   oldest first (publicBoard never carries a phone number). */
var today = todayStr();
var todays = appointmentsOn(state, today).slice().sort(function (a, b) { return a.startMin - b.startMin; });
document.getElementById('mockup-date').textContent =
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

function renderBoard() {
  var rows = publicBoard(state, today, 6);
  document.getElementById('mockup-list').innerHTML = rows.length ? rows.map(function (r) {
    var pill;
    if (r.kind === 'walk-in') {
      pill = r.status === 'in-chair' ? '<span class="pill now">In chair now</span>'
        : '<span class="pill">Walk-in · ' + r.time + '</span>';
    } else if (r.status === 'done') pill = '<span class="pill done">Done</span>';
    else if (r.status === 'in-chair') pill = '<span class="pill now">In chair now</span>';
    else pill = '<span class="pill">' + r.time + '</span>';
    var who = r.kind === 'walk-in'
      ? r.services + ' · ' + (r.barberName === 'First free chair' ? 'First free chair' : 'Prefers ' + r.barberName.split(' ')[0])
      : r.services + ' · ' + r.barberName.split(' ')[0];
    return '<div class="mockup-card"><div class="who"><b>' + r.name + '</b><span>' +
      who + '</span></div>' + pill + '</div>';
  }).join('') : '<div class="mockup-card"><div class="who"><b>No bookings yet today</b><span>Be the first to take a chair</span></div></div>';
}
renderBoard();

var waiting = queueOn(state, today).filter(function (q) { return q.status === 'waiting' || q.status === 'in-chair'; });
document.getElementById('mockup-queue').textContent = waiting.length;
var nextFree = null;
state.barbers.some(function (barber) {
  var slots = availableSlots(state.appointments, barber.id, today, 30, toMin(openHour), toMin(closeHour));
  if (slots.length) { nextFree = slots[0]; return true; }
  return false;
});
document.getElementById('mockup-next').textContent = nextFree || 'tomorrow ' + openHour;

/* Real stats: services on the board, barbers on chairs, bookings today,
   people in the queue right now. Nothing invented. */
var bookedToday = todays.filter(function (b) { return b.status !== 'cancelled' && b.status !== 'no-show'; }).length;
var statBooked = document.getElementById('stat-booked');
if (statBooked) statBooked.setAttribute('data-count', String(bookedToday));
var statQueue = document.getElementById('stat-queue');
if (statQueue) statQueue.setAttribute('data-count', String(waiting.length));

/* Queue line (re-rendered after a guest joins the queue). */
function renderQueueLine() {
  var q = queueOn(state, today).filter(function (x) { return x.status === 'waiting' || x.status === 'in-chair'; });
  var wait = queueWaitMinutes(queueOn(state, today), map);
  document.getElementById('queue-line').textContent = q.length
    ? 'Right now ' + q.length + ' ' + (q.length === 1 ? 'person is' : 'people are') +
      ' in the queue — about ' + wait + ' minutes until a new walk-in sits down.'
    : 'No one is waiting right now — walk in and sit straight down.';
  var mq = document.getElementById('mockup-queue');
  if (mq) mq.textContent = q.length;
  var sq = document.getElementById('stat-queue');
  if (sq) sq.textContent = q.length;
}
renderQueueLine();

/* Guest walk-in form: join the queue from the homepage, no staff login.
   Name, phone and service are the guest's; the barber is only a
   preference — the guest takes the first free chair unless staff assign
   their preferred barber. The phone is for the counter only and never
   appears on the public board. */
var walkinForm = document.getElementById('walkin-form');
if (walkinForm) {
  var walkinService = document.getElementById('walkin-service');
  walkinService.innerHTML = state.services.map(function (s) {
    return '<option value="' + s.id + '">' + s.name + ' — ' + formatRs(s.price) + '</option>';
  }).join('');
  var walkinBarber = document.getElementById('walkin-barber');
  walkinBarber.innerHTML = '<option value="">Any barber — first free chair</option>' +
    state.barbers.map(function (b) {
      return '<option value="' + b.id + '">' + b.name + ' — ' + b.speciality + '</option>';
    }).join('');
  walkinForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var note = document.getElementById('walkin-note');
    var res = addWalkIn(state, {
      name: document.getElementById('walkin-name').value,
      phone: document.getElementById('walkin-phone').value,
      serviceIds: [walkinService.value],
      barberId: walkinBarber.value || null,
      date: today
    });
    if (!res.ok) {
      note.textContent = res.error;
      note.hidden = false;
      return;
    }
    saveState(state);
    var q = queueOn(state, today).filter(function (x) { return x.status === 'waiting' || x.status === 'in-chair'; });
    var wait = queueWaitMinutes(queueOn(state, today), map);
    note.textContent = res.entry.name + ', you are #' + q.length + ' in the queue — about ' + wait +
      ' minutes until a chair frees up. Come to the shop and give your name at the counter.';
    note.hidden = false;
    document.getElementById('walkin-name').value = '';
    document.getElementById('walkin-phone').value = '';
    renderQueueLine();
    renderBoard();
  });
}

/* Scroll progress + photo parallax */
(function scrollFx() {
  var bar = document.getElementById('scroll-progress');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  var ticking = false;
  function update() {
    var y = window.scrollY || 0;
    if (bar) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (h > 0 ? y / h : 0) + ')';
    }
    if (!reduced) {
      var vh = window.innerHeight;
      nodes.forEach(function (n) {
        var r = n.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var speed = Number(n.dataset.parallax) || 0.05;
        var centre = (r.top + r.height / 2 - vh / 2) / vh;
        n.style.transform = 'scale(1.12) translateY(' + (centre * speed * -220) + 'px)';
      });
    }
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();
