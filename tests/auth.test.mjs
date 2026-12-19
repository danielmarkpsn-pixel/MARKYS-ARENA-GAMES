// Testes de integração do login: migration real + SQLite em memória
// adaptado à interface do D1 (prepare/bind/first/run).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth, handleAdmin, hashPassword, verifyPassword, normalizeEmail, normalizeNickname } from '../worker/auth.js';

function makeEnv(extra = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_login.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0002_admin.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0003_perfil.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() { return sqlite.prepare(sql).get(...params) ?? null; },
        async run() { sqlite.prepare(sql).run(...params); return { success: true }; },
        async all() { return { results: sqlite.prepare(sql).all(...params) }; },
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
  assert.ok(user.avatarId);
  assert.equal(user.coins, undefined); // loja encerrada: sem saldo
  assert.equal(user.frameId, undefined);
  assert.equal(user.themeId, undefined);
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

test('painel admin: 401 sem sessão, 403 sem admin, admin ok sem vazar hash', async () => {
  const env = makeEnv();
  const register = (nickname, email) => handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname, email, password: 'senha-forte-123' },
  }), env);
  const dan = await register('DanAdmin', 'dan@exemplo.com');
  const comum = await register('Jogadora', 'jogadora@exemplo.com');
  assert.equal(dan.status, 201);
  assert.equal((await dan.clone().json()).user.isAdmin, false);

  // Sem sessão: 401 nas duas rotas.
  for (const path of ['/api/admin/resumo', '/api/admin/usuarios']) {
    assert.equal((await handleAdmin(req(path), env)).status, 401);
  }
  // Logado sem is_admin: 403.
  for (const path of ['/api/admin/resumo', '/api/admin/usuarios']) {
    const res = await handleAdmin(req(path, { cookie: cookieOf(comum) }), env);
    assert.equal(res.status, 403);
  }

  // Promoção só direto no banco (como em produção).
  env.sqlite.prepare('UPDATE users SET is_admin = 1 WHERE email = ?')
    .run('dan@exemplo.com');
  const me = await handleAuth(req('/api/auth/me', { cookie: cookieOf(dan) }), env);
  assert.equal((await me.json()).user.isAdmin, true);

  const resumoRes = await handleAdmin(req('/api/admin/resumo', { cookie: cookieOf(dan) }), env);
  assert.equal(resumoRes.status, 200);
  const { resumo } = await resumoRes.json();
  assert.equal(resumo.totalContas, 2);
  assert.equal(resumo.cadastrosHoje, 2);
  assert.equal(resumo.cadastros7Dias, 2);
  assert.equal(resumo.cadastros30Dias, 2);
  assert.equal(resumo.sessoesAtivas, 2);
  assert.equal(resumo.coinsEmCirculacao, undefined);

  const listaRes = await handleAdmin(req('/api/admin/usuarios', { cookie: cookieOf(dan) }), env);
  assert.equal(listaRes.status, 200);
  const listaText = await listaRes.text();
  assert.ok(!listaText.includes('password_hash'));
  assert.ok(!listaText.includes('pbkdf2'));
  assert.ok(!listaText.includes('token_hash'));
  const lista = JSON.parse(listaText);
  assert.equal(lista.total, 2);
  assert.equal(lista.usuarios.length, 2);
  const danRow = lista.usuarios.find((u) => u.email === 'dan@exemplo.com');
  assert.equal(danRow.apelido, 'DanAdmin');
  assert.equal(danRow.isAdmin, true);
  assert.equal(danRow.coins, undefined);
  assert.equal(danRow.frameId, undefined);
  assert.ok(danRow.avatarId);
  assert.ok(danRow.criadoEm);
  assert.ok(danRow.ultimaSessao);
});

test('painel admin: busca por apelido/e-mail e paginação com teto', async () => {
  const env = makeEnv();
  const register = (nickname, email) => handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname, email, password: 'senha-forte-123' },
  }), env);
  const dan = await register('DanAdmin', 'dan@exemplo.com');
  await register('Gladiadora', 'gladiadora@exemplo.com');
  await register('Lutador', 'lutador@outro.com');
  env.sqlite.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('dan@exemplo.com');
  const cookie = cookieOf(dan);

  const porApelido = await (await handleAdmin(
    req('/api/admin/usuarios?q=gladia', { cookie }), env)).json();
  assert.equal(porApelido.total, 1);
  assert.equal(porApelido.usuarios[0].apelido, 'Gladiadora');

  const porEmail = await (await handleAdmin(
    req('/api/admin/usuarios?q=OUTRO.COM', { cookie }), env)).json();
  assert.equal(porEmail.total, 1);
  assert.equal(porEmail.usuarios[0].apelido, 'Lutador');

  // % da busca é literal, não curinga.
  const curinga = await (await handleAdmin(
    req('/api/admin/usuarios?q=%25', { cookie }), env)).json();
  assert.equal(curinga.total, 0);

  const pagina = await (await handleAdmin(
    req('/api/admin/usuarios?limit=2&offset=2', { cookie }), env)).json();
  assert.equal(pagina.total, 3);
  assert.equal(pagina.usuarios.length, 1);
  assert.equal(pagina.limit, 2);
  assert.equal(pagina.offset, 2);

  const teto = await (await handleAdmin(
    req('/api/admin/usuarios?limit=9999', { cookie }), env)).json();
  assert.equal(teto.limit, 100);
});
