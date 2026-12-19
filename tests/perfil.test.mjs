// Testes do perfil: migration real + SQLite em memória (interface D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth, handlePerfil, normalizeBio, FREE_AVATARS, FREE_FRAMES } from '../worker/auth.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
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
  return { DB, sqlite };
}
function req(path, { method = 'GET', body, cookie, origin = 'https://arena.test' } = {}) {
  const headers = { 'cf-connecting-ip': '203.0.113.7' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return new Request(`https://arena.test${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
async function register(env, nickname = 'Gladiador', email = 'dan@exemplo.com') {
  const res = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname, email, password: 'senha-forte-123' },
  }), env);
  assert.equal(res.status, 201);
  return cookieOf(res);
}

test('bio: até 80, espaços colapsados, controle removido', () => {
  assert.equal(normalizeBio('  Rei   da\nsinuca '), 'Rei da sinuca');
  assert.equal(normalizeBio(''), '');
  assert.equal(normalizeBio('x'.repeat(80)).length, 80);
  assert.equal(normalizeBio('x'.repeat(81)), null);
  assert.equal(normalizeBio(42), null);
});

test('perfil: equipar avatar/moldura grátis persiste e volta no /me', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  const res = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { avatarId: 'leao', frameId: 'verde' },
  }), env);
  assert.equal(res.status, 200);
  const { user } = await res.json();
  assert.equal(user.avatarId, 'leao');
  assert.equal(user.frameId, 'verde');
  assert.ok(user.createdAt);
  const me = await handleAuth(req('/api/auth/me', { cookie }), env);
  assert.equal((await me.json()).user.avatarId, 'leao');
  // Sem moldura volta para null; avatar padrão também é equipável.
  const clear = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { avatarId: 'padrao', frameId: null },
  }), env);
  assert.equal((await clear.json()).user.frameId, null);
  assert.equal(FREE_AVATARS.length, 9);
  assert.deepEqual(FREE_FRAMES, ['azul', 'verde', 'rosa', 'vermelho', 'amarelo', 'roxo', 'branco']);
  // Id antigo de moldura grátis é aceito e gravado já no id novo.
  const legacy = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { frameId: 'classica' },
  }), env);
  assert.equal((await legacy.json()).user.frameId, 'azul');
});

test('perfil: id pago/desconhecido é recusado sem mudar nada', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  for (const body of [
    { avatarId: 'dragao-dourado-premium' },
    { frameId: 'moldura-neon-paga' },
    { avatarId: 123 },
    { frameId: 'azul', avatarId: 'inexistente' },
  ]) {
    const res = await handlePerfil(req('/api/perfil', { method: 'PATCH', cookie, body }), env);
    assert.equal(res.status, 400);
  }
  const row = env.sqlite.prepare('SELECT avatar_id, frame_id FROM users').get();
  assert.equal(row.avatar_id, 'padrao');
  assert.equal(row.frame_id, null);
});

test('perfil: sem sessão 401, outra origem 403, vazio 400', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  assert.equal((await handlePerfil(req('/api/perfil', {
    method: 'PATCH', body: { avatarId: 'lobo' },
  }), env)).status, 401);
  assert.equal((await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, origin: 'https://site-malicioso.example', body: { avatarId: 'lobo' },
  }), env)).status, 403);
  assert.equal((await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: {},
  }), env)).status, 400);
  assert.equal((await handlePerfil(req('/api/perfil', { cookie }), env)).status, 404);
});

test('perfil: trocar apelido com unicidade case/acento-insensível', async () => {
  const env = makeEnv();
  const cookie = await register(env, 'Gladiador', 'a@exemplo.com');
  await register(env, 'Lutadora', 'b@exemplo.com');
  const taken = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { nickname: 'lutádora' },
  }), env);
  assert.equal(taken.status, 409);
  const invalid = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { nickname: 'ab' },
  }), env);
  assert.equal(invalid.status, 400);
  // Mesmo apelido com caixa diferente é o próprio: permitido.
  const own = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { nickname: 'GLADIADOR' },
  }), env);
  assert.equal(own.status, 200);
  const renamed = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { nickname: 'DanMarkys' },
  }), env);
  assert.equal((await renamed.json()).user.nickname, 'DanMarkys');
});

test('perfil: bio salva, limpa e recusa longa demais', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  const saved = await handlePerfil(req('/api/perfil', {
    method: 'POST', cookie, body: { bio: '  Rei da sinuca  ' },
  }), env);
  assert.equal((await saved.json()).user.bio, 'Rei da sinuca');
  const long = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { bio: 'x'.repeat(81) },
  }), env);
  assert.equal(long.status, 400);
  const cleared = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { bio: '' },
  }), env);
  assert.equal((await cleared.json()).user.bio, '');
});
