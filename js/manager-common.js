/* Sharp Cut — shared back-of-house helpers.
   Loaded by every staff page after store.js + auth.js. Enforces the
   page's session requirement (body[data-requires]), renders the staff
   identity chip into #staff-slot (sidebar) or the who/logout pair on
   top-nav pages, and provides toast(). */

'use strict';

/* Session guard: data-requires="manager" pages are manager-only;
   data-requires="staff" pages accept any signed-in role. */
(function guard() {
  var need = document.body && document.body.dataset ? document.body.dataset.requires : null;
  if (!need || typeof requireRole !== 'function') return;
  if (need === 'manager') requireRole(['manager']);
  else requireRole([]);
})();

(function sessionChip() {
  if (typeof getSession !== 'function') return;
  var s = getSession();
  if (!s) return;
  var slot = document.getElementById('staff-slot');
  if (slot) wireStaffChip(s, slot);
  var who = document.getElementById('staff-who');
  if (who) who.textContent = s.name + ' · ' + ROLES[s.role].label;
  var out = document.getElementById('staff-logout');
  if (out) out.addEventListener('click', staffLogout);
})();

function toast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('show'); }, 2600);
}
