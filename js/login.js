/* Sharp Cut — staff login: pick a role, name + PIN, land in the workspace. */
'use strict';

var selectedRole = null;

var roleGrid = document.getElementById('role-grid');
roleGrid.querySelectorAll('.role-card').forEach(function (card) {
  card.addEventListener('click', function () {
    selectedRole = card.dataset.role;
    roleGrid.querySelectorAll('.role-card').forEach(function (c) {
      c.classList.toggle('is-on', c === card);
    });
    document.getElementById('login-error').classList.remove('show');
    document.getElementById('staff-pin').focus();
  });
});

document.getElementById('login-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var errEl = document.getElementById('login-error');
  var res = staffLogin(
    selectedRole,
    document.getElementById('staff-name').value,
    document.getElementById('staff-pin').value
  );
  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.classList.add('show');
    return;
  }
  window.location.href = ROLES[res.session.role].home;
});
