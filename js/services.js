/* Sharp Cut — services & barbers editor: add, edit, delete, shop hours.
   Everything saves to the same store the booking page reads, so a price
   changed here is the price a guest sees a second later. */
'use strict';

var state = loadState();

function thumb(photo, fallback) {
  if (photo) return '<img class="thumb" src="' + photo + '" alt="">';
  return '<span class="thumb-none">' + fallback + '</span>';
}

function renderServices() {
  document.getElementById('service-body').innerHTML = state.services.map(function (s) {
    return '<tr><td>' + thumb(s.photo, s.name[0]) + '</td>' +
      '<td><strong>' + s.name + '</strong><br><span class="small muted">' + (s.desc || '') + '</span></td>' +
      '<td>' + s.duration + ' min</td><td><strong>' + formatRs(s.price) + '</strong></td>' +
      '<td style="white-space:nowrap"><button class="mini-btn" data-edit-service="' + s.id + '">Edit</button>' +
      ' <button class="mini-btn" data-del-service="' + s.id + '">Delete</button></td></tr>';
  }).join('');
  document.querySelectorAll('[data-edit-service]').forEach(function (btn) {
    btn.addEventListener('click', function () { openModal('service', btn.dataset.editService); });
  });
  document.querySelectorAll('[data-del-service]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var res = deleteService(state, btn.dataset.delService);
      if (!res.ok) { toast(res.error); return; }
      saveState(state);
      renderServices();
      toast('Service deleted');
    });
  });
}

function renderBarbers() {
  document.getElementById('barber-body').innerHTML = state.barbers.map(function (b) {
    return '<tr><td>' + thumb(b.photo, b.name.split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2)) + '</td>' +
      '<td><strong>' + b.name + '</strong></td><td>' + b.role + '</td><td>' + (b.speciality || '') + '</td>' +
      '<td style="white-space:nowrap"><button class="mini-btn" data-edit-barber="' + b.id + '">Edit</button>' +
      ' <button class="mini-btn" data-del-barber="' + b.id + '">Delete</button></td></tr>';
  }).join('');
  document.querySelectorAll('[data-edit-barber]').forEach(function (btn) {
    btn.addEventListener('click', function () { openModal('barber', btn.dataset.editBarber); });
  });
  document.querySelectorAll('[data-del-barber]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var res = deleteBarber(state, btn.dataset.delBarber);
      if (!res.ok) { toast(res.error); return; }
      saveState(state);
      renderBarbers();
      toast('Barber deleted');
    });
  });
}

function renderSettings() {
  var s = state.settings || {};
  document.getElementById('set-name').value = s.name || '';
  document.getElementById('set-city').value = s.city || '';
  document.getElementById('set-phone').value = s.phone || '';
  document.getElementById('set-open').value = s.open || '10:00';
  document.getElementById('set-close').value = s.close || '21:00';
}

document.getElementById('settings-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var res = updateSettings(state, {
    name: document.getElementById('set-name').value,
    city: document.getElementById('set-city').value,
    phone: document.getElementById('set-phone').value,
    open: document.getElementById('set-open').value,
    close: document.getElementById('set-close').value
  });
  if (!res.ok) { toast(res.error); return; }
  saveState(state);
  toast('Shop hours saved — the booking page uses them now');
});

/* ---- Modal: one form for services and barbers ---- */
var modalKind = 'service';
var modalId = null;

function openModal(kind, id) {
  modalKind = kind;
  modalId = id || null;
  var isService = kind === 'service';
  document.getElementById('modal-service-fields').hidden = !isService;
  document.getElementById('modal-barber-fields').hidden = isService;
  document.getElementById('modal-error').classList.remove('show');
  if (isService) {
    var s = id ? serviceById(state, id) : null;
    document.getElementById('modal-title').textContent = s ? 'Edit service' : 'Add a service';
    document.getElementById('f-name').value = s ? s.name : '';
    document.getElementById('f-duration').value = s ? s.duration : '';
    document.getElementById('f-price').value = s ? s.price : '';
    document.getElementById('f-desc').value = s ? (s.desc || '') : '';
    document.getElementById('f-name').focus();
  } else {
    var b = id ? barberById(state, id) : null;
    document.getElementById('modal-title').textContent = b ? 'Edit barber' : 'Add a barber';
    document.getElementById('f-bname').value = b ? b.name : '';
    document.getElementById('f-role').value = b ? b.role : '';
    document.getElementById('f-speciality').value = b ? (b.speciality || '') : '';
    document.getElementById('f-bname').focus();
  }
  document.getElementById('edit-modal').classList.add('open');
}

function closeModal() {
  document.getElementById('edit-modal').classList.remove('open');
}

document.getElementById('add-service').addEventListener('click', function () { openModal('service', null); });
document.getElementById('add-barber').addEventListener('click', function () { openModal('barber', null); });
document.getElementById('modal-cancel').addEventListener('click', closeModal);
document.getElementById('edit-modal').addEventListener('click', function (ev) {
  if (ev.target === this) closeModal();
});

document.getElementById('modal-save').addEventListener('click', function () {
  var errEl = document.getElementById('modal-error');
  var res;
  if (modalKind === 'service') {
    var fields = {
      name: document.getElementById('f-name').value,
      duration: document.getElementById('f-duration').value,
      price: document.getElementById('f-price').value,
      desc: document.getElementById('f-desc').value
    };
    res = modalId ? updateService(state, modalId, fields) : addService(state, fields);
    if (!res.ok) { errEl.textContent = res.error; errEl.classList.add('show'); return; }
    renderServices();
    toast(modalId ? 'Service updated' : 'Service added — it is on the booking page now');
  } else {
    var bfields = {
      name: document.getElementById('f-bname').value,
      role: document.getElementById('f-role').value,
      speciality: document.getElementById('f-speciality').value
    };
    res = modalId ? updateBarber(state, modalId, bfields) : addBarber(state, bfields);
    if (!res.ok) { errEl.textContent = res.error; errEl.classList.add('show'); return; }
    renderBarbers();
    toast(modalId ? 'Barber updated' : 'Barber added — guests can book them now');
  }
  saveState(state);
  closeModal();
});

renderServices();
renderBarbers();
renderSettings();
