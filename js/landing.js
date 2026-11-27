/* Sharp Cut — landing page: services, barbers, hero mockup, counters. */
'use strict';

var state = loadState();
var map = servicesMap(state);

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

/* Services */
document.getElementById('service-grid').innerHTML = state.services.map(function (s, i) {
  return '<div class="card service-card rv" style="--i:' + (i % 3) + '">' +
    '<div class="row"><h3>' + s.name + '</h3><span class="price">' + formatRs(s.price) + '</span></div>' +
    '<p class="muted">' + s.desc + '</p>' +
    '<span class="meta">' + s.duration + ' min · ' + (s.duration <= 20 ? 'quick stop' : s.duration <= 30 ? 'standard' : 'takes a while') + '</span>' +
    '<div style="margin-top:10px"><a class="btn btn-ghost btn-sm" href="book.html">Book this</a></div></div>';
}).join('');

/* Barbers */
document.getElementById('barber-grid').innerHTML = state.barbers.map(function (b, i) {
  var initials = b.name.split(' ').map(function (w) { return w[0]; }).join('');
  return '<div class="card barber-card rv" style="--i:' + (i % 4) + '">' +
    '<div class="avatar">' + initials + '</div>' +
    '<h3>' + b.name + '</h3><p class="muted">' + b.role + '</p>' +
    '<p><span class="stars">' + b.rating.toFixed(1) + ' ★</span> <span class="meta">· ' + b.jobs.toLocaleString('en-PK') + ' cuts</span></p>' +
    '<p class="meta">' + b.speciality + '</p></div>';
}).join('');

/* Hero mockup: today's chairs */
var today = todayStr();
var todays = appointmentsOn(state, today).slice().sort(function (a, b) { return a.startMin - b.startMin; });
document.getElementById('mockup-date').textContent =
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
var shown = todays.slice(0, 3);
document.getElementById('mockup-list').innerHTML = shown.length ? shown.map(function (b) {
  var barber = barberById(state, b.barberId);
  var pill = b.status === 'done' ? '<span class="pill done">Done</span>'
    : b.status === 'in-chair' ? '<span class="pill now">In chair now</span>'
    : '<span class="pill">' + toHHMM(b.startMin) + '</span>';
  return '<div class="mockup-card"><div class="who"><b>' + b.name + '</b><span>' +
    b.serviceIds.map(function (id) { return map[id].name; }).join(' + ') + ' · ' +
    (barber ? barber.name.split(' ')[0] : '') + '</span></div>' + pill + '</div>';
}).join('') : '<div class="mockup-card"><div class="who"><b>No bookings yet today</b><span>Be the first to take a chair</span></div></div>';

var waiting = queueOn(state, today).filter(function (q) { return q.status === 'waiting' || q.status === 'in-chair'; });
document.getElementById('mockup-queue').textContent = waiting.length;
var nextFree = null;
state.barbers.some(function (barber) {
  var slots = availableSlots(state.appointments, barber.id, today, 30);
  if (slots.length) { nextFree = slots[0]; return true; }
  return false;
});
document.getElementById('mockup-next').textContent = nextFree || 'tomorrow 10:00';

/* Queue line */
var wait = queueWaitMinutes(queueOn(state, today), map);
document.getElementById('queue-line').textContent = waiting.length
  ? 'Right now ' + waiting.length + ' ' + (waiting.length === 1 ? 'person is' : 'people are') +
    ' in the queue — about ' + wait + ' minutes until a new walk-in sits down.'
  : 'No one is waiting right now — walk in and sit straight down.';

/* Observe the cards added above */
document.querySelectorAll('.rv:not(.in)').forEach(function (el) { io.observe(el); });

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
