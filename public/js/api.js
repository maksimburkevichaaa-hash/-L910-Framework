'use strict';

/** Клиент API: хранит токен, добавляет заголовок Authorization, разбирает ошибки */
const API = {
  get token() { return localStorage.getItem('token'); },
  set token(v) { v ? localStorage.setItem('token', v) : localStorage.removeItem('token'); },
  user: null,
  meta: null,

  async request(method, url, body) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    let res;
    try {
      res = await fetch('/api' + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw Object.assign(new Error('Сервер недоступен. Проверьте, что приложение запущено.'), { status: 0 });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && this.token) { this.token = null; this.user = null; }
      const e = data.error || {};
      const details = Array.isArray(e.details) ? e.details.map((d) => `${d.field}: ${d.message}`).join('; ') : '';
      throw Object.assign(new Error((e.message || 'Ошибка запроса') + (details ? ` (${details})` : '')), { status: res.status, details: e.details });
    }
    return data;
  },
  get(url) { return this.request('GET', url); },
  post(url, body) { return this.request('POST', url, body); },
  put(url, body) { return this.request('PUT', url, body); },
  patch(url, body) { return this.request('PATCH', url, body); },
  del(url) { return this.request('DELETE', url); },

  async loadUser() {
    if (!this.token) { this.user = null; return null; }
    try { this.user = await this.get('/auth/me'); } catch { this.user = null; }
    return this.user;
  },
  isAdmin() { return this.user && this.user.role === 'admin'; },
};
