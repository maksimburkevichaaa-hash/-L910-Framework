'use strict';

/* ================= Вспомогательные функции интерфейса ================= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Number(n || 0).toFixed(2).replace('.', ',')} BYN`;

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WEEKDAYS_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

/** Дата YYYY-MM-DD по Минску со сдвигом на n дней */
function minskDate(offsetDays = 0) {
  const d = new Date(Date.now() + 3 * 3600e3 + offsetDays * 86400e3);
  return d.toISOString().slice(0, 10);
}
function dateLabel(ymd, { full = false } = {}) {
  const [y, m, d] = ymd.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (ymd === minskDate(0)) return full ? `Сегодня, ${d} ${MONTHS[m - 1]}` : 'Сегодня';
  if (ymd === minskDate(1)) return full ? `Завтра, ${d} ${MONTHS[m - 1]}` : 'Завтра';
  return full ? `${d} ${MONTHS[m - 1]}, ${WEEKDAYS_FULL[wd]}` : `${d} ${MONTHS[m - 1].slice(0, 3)}, ${WEEKDAYS[wd]}`;
}
function dateTime(iso) {
  const d = new Date(Date.parse(iso) + 3 * 3600e3);
  const ymd = d.toISOString().slice(0, 10);
  return `${dateLabel(ymd, { full: true })}, ${d.toISOString().slice(11, 16)}`;
}

/* ---------- уведомления ---------- */
function toast(message, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3800);
}
const toastError = (e) => toast(e.message || String(e), 'error');

/* ---------- модальное окно ---------- */
function openModal(html, onMount) {
  $('#modal-body').innerHTML = html;
  $('#modal').classList.remove('hidden');
  document.body.classList.add('no-scroll');
  if (onMount) onMount($('#modal-body'));
}
function closeModal() {
  $('#modal').classList.add('hidden');
  document.body.classList.remove('no-scroll');
  $('#modal-body').innerHTML = '';
}
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-close]') || e.target.id === 'modal') closeModal();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function confirmDialog(text) {
  return new Promise((resolve) => {
    openModal(`<h3>Подтверждение</h3><p>${esc(text)}</p>
      <div class="row-end"><button class="btn btn-ghost" data-no>Отмена</button><button class="btn" data-yes>Да</button></div>`, (root) => {
      $('[data-no]', root).onclick = () => { closeModal(); resolve(false); };
      $('[data-yes]', root).onclick = () => { closeModal(); resolve(true); };
    });
  });
}

/**
 * Построитель форм по описанию полей.
 * field: { name, label, type: text|number|textarea|select|checkbox|date|datetime|list|json, options, step, required }
 * list — массив строк через запятую, json — произвольный JSON (например, схема зала)
 */
function formHtml(fields, values = {}) {
  return fields.map((f) => {
    const v = values[f.name];
    const req = f.required ? 'required' : '';
    const id = `f_${f.name}`;
    let input;
    switch (f.type) {
      case 'textarea':
        input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" ${req}>${esc(v ?? '')}</textarea>`; break;
      case 'select':
        input = `<select id="${id}" name="${f.name}" ${req}>${f.options.map((o) => {
          const [val, label] = Array.isArray(o) ? o : [o, o];
          return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(label)}</option>`;
        }).join('')}</select>`; break;
      case 'checkbox':
        return `<label class="check"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
      case 'list':
        input = `<input id="${id}" name="${f.name}" value="${esc((v || []).join(', '))}" placeholder="через запятую" ${req}>`; break;
      case 'json':
        input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 6}" class="mono" ${req}>${esc(JSON.stringify(v ?? f.default ?? [], null, 1))}</textarea>`; break;
      case 'datetime':
        input = `<input id="${id}" type="datetime-local" name="${f.name}" value="${v ? new Date(Date.parse(v) + 3 * 3600e3).toISOString().slice(0, 16) : ''}" ${req}>`; break;
      default:
        input = `<input id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v ?? '')}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${req}>`;
    }
    return `<label class="field ${f.wide ? 'wide' : ''}" for="${id}"><span>${esc(f.label)}</span>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
  }).join('');
}

function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.name];
    if (!el) continue;
    if (f.type === 'checkbox') { out[f.name] = el.checked; continue; }
    const raw = el.value.trim();
    if (raw === '' && !f.required) continue;
    switch (f.type) {
      case 'number': out[f.name] = Number(raw); break;
      case 'integer': out[f.name] = parseInt(raw, 10); break;
      case 'list': out[f.name] = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : []; break;
      case 'json': out[f.name] = JSON.parse(raw); break;
      case 'datetime': out[f.name] = raw ? `${raw}:00+03:00` : ''; break;
      default: out[f.name] = raw;
    }
    if (f.cast === 'int') out[f.name] = parseInt(raw, 10);
  }
  return out;
}

/** Модальная форма: возвращает данные после успешного onSubmit */
function modalForm({ title, fields, values, submitText = 'Сохранить', onSubmit }) {
  openModal(`<h3>${esc(title)}</h3><form class="form-grid" novalidate>${formHtml(fields, values)}
    <div class="form-error wide" hidden></div>
    <div class="row-end wide"><button type="button" class="btn btn-ghost" data-close>Отмена</button><button class="btn" type="submit">${esc(submitText)}</button></div></form>`, (root) => {
    const form = $('form', root);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('.form-error', form);
      err.hidden = true;
      let data;
      try { data = readForm(form, fields); } catch (x) { err.textContent = 'Некорректный JSON: ' + x.message; err.hidden = false; return; }
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        await onSubmit(data);
        closeModal();
      } catch (x) {
        err.textContent = x.message; err.hidden = false;
      } finally { btn.disabled = false; }
    };
  });
}

/** Псевдо-QR код из строки (визуальная метка билета) */
function qrSvg(text, size = 132) {
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const n = 21; const cell = size / n; let rects = '';
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let on;
    if (finder(x, y)) {
      const fx = x % (n - 7) === x ? x : x - (n - 7); const fy = y % (n - 7) === y ? y : y - (n - 7);
      const lx = x >= n - 7 ? x - (n - 7) : fx; const ly = y >= n - 7 ? y - (n - 7) : fy;
      on = lx === 0 || ly === 0 || lx === 6 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
    } else on = rnd() > 0.5;
    if (on) rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`;
  }
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#fff"/><g fill="#111">${rects}</g></svg>`;
}

function emptyState(text, action = '') {
  return `<div class="empty"><div class="empty-icon">🎞️</div><p>${esc(text)}</p>${action}</div>`;
}
