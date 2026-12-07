/* Sharp Cut — owner earnings report: revenue by day, by barber and
   by service, all from completed work. Same store as the board, so a
   job marked done there shows up here at once. */
'use strict';

var state = loadState();
var map = servicesMap(state);
var rangeDays = 7;

/* Opening hours come from the shop settings. */
document.querySelectorAll('[data-hours]').forEach(function (el) {
  var s = state.settings || {};
  el.textContent = 'Open daily ' + (s.open || '10:00') + '–' + (s.close || '21:00');
});

/* The staff pages now share the sidebar layout, so there is no
   top nav to blur on scroll — keep the effect only where a #nav
   still exists (the guest pages). */
var nav = document.getElementById('nav');
if (nav) {
  var sentinel = document.createElement('div');
  sentinel.style.cssText = 'position:absolute;top:24px;height:1px;width:1px';
  document.body.prepend(sentinel);
  new IntersectionObserver(function (es) {
    nav.classList.toggle('scrolled', !es[0].isIntersecting);
  }).observe(sentinel);
}

var io = new IntersectionObserver(function (es) {
  es.forEach(function (e) {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  });
}, { threshold: .15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

/* toast() comes from js/manager-common.js. */

function prettyDay(dateStr) {
  var d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function render() {
  var end = todayStr();
  var start = addDaysStr(end, -(rangeDays - 1));
  var days = earningsByDay(state.appointments, state.queue, map, rangeDays, end);
  var byBarber = earningsByBarber(state.appointments, state.queue, map, state.barbers, start, end);
  var byService = earningsByService(state.appointments, state.queue, map, start, end);
  var total = days.reduce(function (s, d) { return s + d.total; }, 0);
  var jobs = days.reduce(function (s, d) { return s + d.jobs; }, 0);

  document.getElementById('kpi-revenue').textContent = formatRs(total);
  document.getElementById('kpi-jobs').textContent = jobs;
  document.getElementById('kpi-ticket').textContent = formatRs(jobs ? Math.round(total / jobs) : 0);
  document.getElementById('kpi-best').textContent = byBarber.length ? byBarber[0].name : '—';

  var max = Math.max.apply(null, days.map(function (d) { return d.total; }).concat([1]));
  document.getElementById('earn-bars').innerHTML = days.map(function (d) {
    var h = Math.max(2, Math.round(d.total / max * 100));
    var label = new Date(d.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return '<div class="bar-col" title="' + prettyDay(d.date) + ' — ' + formatRs(d.total) + ' (' + d.jobs + ' jobs)">' +
      '<span class="bar-val">' + (d.total ? formatRs(d.total) : '') + '</span>' +
      '<div class="bar" style="height:' + h + '%"></div>' +
      '<span class="bar-label">' + label + '</span></div>';
  }).join('');

  document.getElementById('earn-barber-empty').hidden = byBarber.length > 0;
  document.getElementById('earn-barber-body').innerHTML = byBarber.map(function (b) {
    var share = total ? Math.round(b.total / total * 100) : 0;
    return '<tr><td><strong>' + b.name + '</strong></td><td>' + b.jobs + '</td>' +
      '<td>' + formatRs(b.total) + '</td><td>' + share + '%</td></tr>';
  }).join('');

  document.getElementById('earn-service-empty').hidden = byService.length > 0;
  document.getElementById('earn-service-body').innerHTML = byService.map(function (s) {
    var share = total ? Math.round(s.total / total * 100) : 0;
    return '<tr><td><strong>' + s.name + '</strong></td><td>' + s.count + '</td>' +
      '<td>' + formatRs(s.total) + '</td><td>' + share + '%</td></tr>';
  }).join('');
}

document.getElementById('earn-range').addEventListener('change', function (ev) {
  rangeDays = Number(ev.target.value) || 7;
  render();
});

document.getElementById('export-csv').addEventListener('click', function () {
  var days = earningsByDay(state.appointments, state.queue, map, rangeDays, todayStr());
  var rows = [['Date', 'Jobs', 'Revenue']];
  days.forEach(function (d) { rows.push([d.date, d.jobs, d.total]); });
  var csv = rows.map(function (r) { return r.join(','); }).join('\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'sharp-cut-earnings-' + rangeDays + 'day.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Earnings downloaded');
});

render();
