// Testes de integração do login: migration real + SQLite em memória
// adaptado à interface do D1 (prepare/bind/first/run).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth, hashPassword, verifyPassword, normalizeEmail, normalizeNickname } from '../worker/auth.js';

function makeEnv(extra = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_login.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() { return sqlite.prepare(sql).get(...params) ?? null; },
        async run() { sqlite.prepare(sql).run(...params); return { success: true }; },
      };
    },
  };
  return { DB, sqlite, ...extra };
}

function req(path, { method = 'GET', body, cookie, origin = 'https://arena.test', ip = '203.0.113.7' } = {}) {
  const headers = { 'cf-connecting-ip': ip };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return new Request(`https://arena.test${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

test('senha PBKDF2: hash verifica, errada não, formato versionado', async () => {
  const hash = await hashPassword('senha-forte-123');
  assert.match(hash, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await verifyPassword('senha-forte-123', hash), true);
  assert.equal(await verifyPassword('outra-senha', hash), false);
  assert.equal(await verifyPassword('qualquer', null), false);
});

test('validação de e-mail e apelido', () => {
  assert.equal(normalizeEmail('  DAN@Exemplo.COM '), 'dan@exemplo.com');
  assert.equal(normalizeEmail('sem-arroba'), null);
  assert.equal(normalizeNickname('  Gladiador  '), 'Gladiador');
  assert.equal(normalizeNickname('ab'), null);
  assert.equal(normalizeNickname('<script>'), null);
});

test('cadastro, sessão, /me, logout', async () => {
  const env = makeEnv();
  const register = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname: 'Gladiador', email: 'dan@exemplo.com', password: 'senha-forte-123' },
  }), env);
  assert.equal(register.status, 201);
  const setCookie = register.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  const { user } = await register.json();
  assert.equal(user.nickname, 'Gladiador');
  assert.equal(user.coins, 0);
  assert.equal(user.password_hash, undefined);

  // No banco só o hash do token, nunca o token puro.
  const rawToken = cookieOf(register).split('=')[1];
  const session = env.sqlite.prepare('SELECT token_hash FROM sessions').get();
  assert.notEqual(session.token_hash, rawToken);
  assert.match(session.token_hash, /^[0-9a-f]{64}$/);

  const me = await handleAuth(req('/api/auth/me', { cookie: cookieOf(register) }), env);
  assert.equal((await me.json()).user.nickname, 'Gladiador');

  const logout = await handleAuth(req('/api/auth/logout', { method: 'POST', cookie: cookieOf(register) }), env);
  assert.equal(logout.status, 200);
  const meAfter = await handleAuth(req('/api/auth/me', { cookie: cookieOf(register) }), env);
  assert.equal((await meAfter.json()).user, null);
});

test('login certo, errado e e-mail inexistente: erro genérico igual', async () => {
  const env = makeEnv();
  await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname: 'Lutadora', email: 'a@exemplo.com', password: 'senha-forte-123' },
  }), env);
  const wrong = await handleAuth(req('/api/auth/login', {
    method: 'POST', body: { email: 'a@exemplo.com', password: 'errada-123' },
  }), env);
  const missing = await handleAuth(req('/api/auth/login', {
    method: 'POST', body: { email: 'ninguem@exemplo.com', password: 'errada-123' },
  }), env);
  assert.equal(wrong.status, 401);
  assert.equal(missing.status, 401);
  assert.deepEqual(await wrong.json(), await missing.json());

  const ok = await handleAuth(req('/api/auth/login', {
    method: 'POST', body: { email: 'A@EXEMPLO.COM', password: 'senha-forte-123' },
  }), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).user.nickname, 'Lutadora');
});

test('cadastro duplicado (e-mail ou apelido) não revela qual', async () => {
  const env = makeEnv();
  const first = { nickname: 'Gladiador', email: 'dan@exemplo.com', password: 'senha-forte-123' };
  assert.equal((await handleAuth(req('/api/auth/register', { method: 'POST', body: first }), env)).status, 201);
  const sameEmail = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { ...first, nickname: 'OutroNome' },
  }), env);
  const sameNick = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { ...first, email: 'outro@exemplo.com' },
  }), env);
  const sameNickAccent = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { ...first, nickname: 'gladiádor', email: 'terceiro@exemplo.com' },
  }), env);
  for (const res of [sameEmail, sameNick, sameNickAccent]) assert.equal(res.status, 400);
});

test('CSRF: mutação de outra origem é recusada', async () => {
  const env = makeEnv();
  const res = await handleAuth(req('/api/auth/login', {
    method: 'POST', origin: 'https://site-malicioso.example',
    body: { email: 'a@exemplo.com', password: 'senha-forte-123' },
  }), env);
  assert.equal(res.status, 403);
});

test('rate limit por e-mail após tentativas repetidas', async () => {
  const env = makeEnv();
  let last;
  for (let i = 0; i < 9; i++) {
    last = await handleAuth(req('/api/auth/login', {
      method: 'POST', ip: `203.0.113.${i}`, body: { email: 'alvo@exemplo.com', password: 'errada-123' },
    }), env);
  }
  assert.equal(last.status, 429);
});

test('Google sem credenciais: indisponível honesto', async () => {
  const env = makeEnv();
  const me = await handleAuth(req('/api/auth/me'), env);
  assert.equal((await me.json()).googleConfigured, false);
  const start = await handleAuth(req('/api/auth/google/start'), env);
  assert.equal(start.status, 503);
});

test('Google configurado: start redireciona com PKCE/state/nonce', async () => {
  const env = makeEnv({ GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'segredo' });
  const start = await handleAuth(req('/api/auth/google/start'), env);
  assert.equal(start.status, 302);
  const location = new URL(start.headers.get('location'));
  assert.equal(location.hostname, 'accounts.google.com');
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(location.searchParams.get('state'));
  assert.ok(location.searchParams.get('nonce'));
  assert.equal(location.searchParams.get('redirect_uri'), 'https://arena.test/api/auth/google/callback');
  const states = env.sqlite.prepare('SELECT COUNT(*) AS total FROM oauth_states').get();
  assert.equal(states.total, 1);
});
