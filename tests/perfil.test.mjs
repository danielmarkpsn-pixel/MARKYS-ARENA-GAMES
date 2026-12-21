// Testes do perfil: migration real + SQLite em memória (interface D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth, handlePerfil, normalizeBio, normalizeAvatarId, FREE_AVATARS } from '../worker/auth.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql', '0004_amigos.sql', '0005_online.sql', '0006_salas_ranking_loja.sql', '0007_avatar_chat_notificacoes.sql']) {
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

test('perfil: 24 avatares grátis, escolher persiste e volta no /me', async () => {
  assert.deepEqual(FREE_AVATARS, [
    'leao', 'lobo', 'aguia', 'dragao', 'raposa', 'coruja', 'tigre', 'touro',
    'panda', 'gato', 'cachorro', 'coelho', 'sapo', 'pinguim', 'tubarao', 'polvo',
    'robo', 'alien', 'dinossauro', 'unicornio', 'pirata', 'ninja', 'astronauta', 'cavaleiro',
  ]);
  const env = makeEnv();
  const cookie = await register(env);
  // Conta nova já nasce com avatar válido da lista, sem coins/moldura/tema.
  const me0 = (await (await handleAuth(req('/api/auth/me', { cookie }), env)).json()).user;
  assert.ok(FREE_AVATARS.includes(me0.avatarId));
  assert.equal(me0.frameId, undefined);
  assert.equal(me0.coins, undefined);
  assert.equal(me0.themeId, undefined);
  for (const avatarId of FREE_AVATARS) {
    const res = await handlePerfil(req('/api/perfil', {
      method: 'PATCH', cookie, body: { avatarId },
    }), env);
    assert.equal(res.status, 200, avatarId);
    assert.equal((await res.json()).user.avatarId, avatarId);
  }
  const me = await handleAuth(req('/api/auth/me', { cookie }), env);
  assert.equal((await me.json()).user.avatarId, 'cavaleiro');
});

test('perfil: avatar fora da lista é recusado sem mudar nada', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  for (const body of [
    { avatarId: 'dragao-real' },
    { avatarId: 'galaga' },
    { avatarId: 'padrao' },
    { avatarId: 'inexistente' },
    { avatarId: 123 },
    { avatarId: null },
  ]) {
    const res = await handlePerfil(req('/api/perfil', { method: 'PATCH', cookie, body }), env);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  const row = env.sqlite.prepare('SELECT avatar_id FROM users').get();
  assert.ok(FREE_AVATARS.includes(row.avatar_id));
});

test('perfil: conta antiga normaliza avatar e ignora campos da loja', async () => {
  const env = makeEnv();
  const cookie = await register(env);
  // Avatar premium da loja encerrada / padrão antigo: leitura normaliza.
  assert.equal(normalizeAvatarId('dragao-real'), 'dragao');
  assert.equal(normalizeAvatarId('galaga'), 'leao');
  assert.equal(normalizeAvatarId('padrao'), 'leao');
  assert.equal(normalizeAvatarId(null), 'leao');
  assert.equal(normalizeAvatarId('ninja'), 'ninja');
  env.sqlite.prepare("UPDATE users SET avatar_id = 'dragao-real', frame_id = 'ouro'").run();
  const me = (await (await handleAuth(req('/api/auth/me', { cookie }), env)).json()).user;
  assert.equal(me.avatarId, 'dragao');
  assert.equal(me.frameId, undefined);
  // frameId/themeId/coins de cliente antigo: ignorados, sem erro, sem gravar.
  const res = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { frameId: 'neon', themeId: 'galaxia', coins: 9999 },
  }), env);
  assert.equal(res.status, 200);
  const row = env.sqlite.prepare('SELECT frame_id, coins_balance FROM users').get();
  assert.equal(row.frame_id, 'ouro'); // intocado no banco, só não aparece mais
  assert.equal(row.coins_balance, 0);
  // Ignorado junto de campo válido: o válido salva normalmente.
  const mixed = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie, body: { avatarId: 'panda', frameId: 'azul' },
  }), env);
  assert.equal(mixed.status, 200);
  assert.equal((await mixed.json()).user.avatarId, 'panda');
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
