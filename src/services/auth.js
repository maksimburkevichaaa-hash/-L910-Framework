'use strict';

const crypto = require('crypto');
const { HttpError } = require('../../framework/errors');
const { TOKEN_SECRET, TOKEN_TTL_HOURS } = require('../config');
const db = require('../db');

/* ---------- Пароли: scrypt + соль ---------- */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

/* ---------- Токен: base64url(payload).подпись HMAC-SHA256 (упрощённый JWT) ---------- */
const b64 = (s) => Buffer.from(s).toString('base64url');
function sign(data) {
  return crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
}
function createToken(user) {
  const payload = b64(JSON.stringify({ sub: user.id, role: user.role, exp: Date.now() + TOKEN_TTL_HOURS * 3600e3 }));
  return `${payload}.${sign(payload)}`;
}
function readToken(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

/** Публичное представление пользователя (без хэша пароля) */
function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

/* ---------- Middleware ---------- */

/** Определяет пользователя по заголовку Authorization: Bearer <token>. Не требует входа. */
function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies.token;
  const data = readToken(token);
  const user = data && db.users.findById(data.sub);
  req.user = user && !user.isBlocked ? user : null;
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) throw HttpError.unauthorized('Войдите в систему');
  next();
}

function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) throw HttpError.unauthorized('Войдите в систему');
    if (!roles.includes(req.user.role)) throw HttpError.forbidden('Недостаточно прав: нужна роль ' + roles.join(' или '));
    next();
  };
}

module.exports = { hashPassword, verifyPassword, createToken, readToken, publicUser, authenticate, requireAuth, requireRole };
