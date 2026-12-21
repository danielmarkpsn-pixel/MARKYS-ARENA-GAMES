// Testes de amigos e convites: migrations reais + SQLite em memória (D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleAmigos, INVITE_GAMES } from '../worker/amigos.js';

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
        async run() {
          const info = sqlite.prepare(sql).run(...params);
          return { success: true, meta: { changes: Number(info.changes) } };
        },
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
async function register(env, nickname, email) {
  const res = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname, email, password: 'senha-forte-123' },
  }), env);
  assert.equal(res.status, 201);
  const { user } = await res.clone().json();
  return { cookie: cookieOf(res), user };
}
const post = (env, cookie, path, body) =>
  handleAmigos(req(path, { method: 'POST', cookie, body }), env);
const get = async (env, cookie, path = '/api/amigos') =>
  (await handleAmigos(req(path, { cookie }), env)).json();

async function makeFriends(env) {
  const a = await register(env, 'Gladiador', 'a@exemplo.com');
  const b = await register(env, 'Lutadora', 'b@exemplo.com');
  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id })).status, 201);
  assert.equal((await post(env, b.cookie, '/api/amigos/responder', { userId: a.user.id, accept: true })).status, 200);
  return { a, b };
}

test('fluxo completo: buscar, pedir, aceitar, presença, convite, aceitar', async () => {
  const env = makeEnv();
  const a = await register(env, 'Gladiador', 'a@exemplo.com');
  const b = await register(env, 'Lutádora', 'b@exemplo.com');

  // Busca parcial, sem acento/caixa, sem expor e-mail nem presença.
  const found = await get(env, a.cookie, '/api/amigos/buscar?q=lutad');
  assert.equal(found.players.length, 1);
  assert.equal(found.players[0].nickname, 'Lutádora');
  assert.equal(found.players[0].relation, 'none');
  assert.equal(found.players[0].email, undefined);
  assert.equal(found.players[0].lastSeenAt, null);

  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id })).status, 201);
  // Duplicado e si mesmo recusados.
  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id })).status, 409);
  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: a.user.id })).status, 400);

  const bList = await get(env, b.cookie);
  assert.equal(bList.incoming.length, 1);
  assert.equal(bList.counts.total, 1);
  assert.equal((await post(env, b.cookie, '/api/amigos/responder', { userId: a.user.id, accept: true })).status, 200);

  // Presença: heartbeat marca online; sem heartbeat recente, visto há X.
  await post(env, b.cookie, '/api/amigos/presenca', {});
  let aList = await get(env, a.cookie);
  assert.equal(aList.friends.length, 1);
  assert.equal(aList.friends[0].online, true);
  env.sqlite.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?')
    .run(new Date(Date.now() - 30 * 60000).toISOString(), b.user.id);
  aList = await get(env, a.cookie);
  assert.equal(aList.friends[0].online, false);
  assert.ok(aList.friends[0].lastSeenAt);

  // Convite: só amigo, jogo válido, sem duplicado pendente.
  assert.equal((await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'poker' })).status, 400);
  const inviteRes = await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'galaga' });
  assert.equal(inviteRes.status, 201);
  const { invite } = await inviteRes.json();
  assert.equal((await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'damas' })).status, 409);

  const bInvites = await get(env, b.cookie);
  assert.equal(bInvites.invites.length, 1);
  assert.equal(bInvites.invites[0].from.nickname, 'Gladiador');
  assert.equal(bInvites.counts.invites, 1);

  const accepted = await post(env, b.cookie, '/api/amigos/convite/responder', { inviteId: invite.id, accept: true });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).gameId, 'galaga');
  // Responder de novo não existe mais.
  assert.equal((await post(env, b.cookie, '/api/amigos/convite/responder', { inviteId: invite.id, accept: true })).status, 404);
  assert.ok(INVITE_GAMES.includes('galaga') && !INVITE_GAMES.includes('poker'));
});

test('recusar pedido, pedir de volta aceita, desfazer amizade', async () => {
  const env = makeEnv();
  const a = await register(env, 'Gladiador', 'a@exemplo.com');
  const b = await register(env, 'Lutadora', 'b@exemplo.com');
  await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id });
  assert.equal((await post(env, b.cookie, '/api/amigos/responder', { userId: a.user.id, accept: false })).status, 200);
  assert.equal((await get(env, a.cookie)).outgoing.length, 0);
  // Pedidos cruzados viram amizade.
  await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id });
  const crossed = await post(env, b.cookie, '/api/amigos/pedir', { userId: a.user.id });
  assert.equal((await crossed.json()).relation, 'friends');
  assert.equal((await get(env, a.cookie)).friends.length, 1);
  // Desfazer some dos dois lados; convite pra não-amigo é recusado.
  assert.equal((await post(env, a.cookie, '/api/amigos/remover', { userId: b.user.id })).status, 200);
  assert.equal((await get(env, b.cookie)).friends.length, 0);
  assert.equal((await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'damas' })).status, 403);
});

test('bloquear some com amizade/convite, não revela, desbloquear libera', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'sinuca' });
  assert.equal((await post(env, b.cookie, '/api/amigos/bloquear', { userId: a.user.id })).status, 200);
  const aList = await get(env, a.cookie);
  assert.equal(aList.friends.length, 0);
  assert.equal(aList.sentInvites.length, 0);
  // Quem foi bloqueado não encontra nem consegue pedir (sem revelar o bloqueio).
  assert.equal((await get(env, a.cookie, '/api/amigos/buscar?q=lutad')).players.length, 0);
  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id })).status, 403);
  const bList = await get(env, b.cookie);
  assert.equal(bList.blocked.length, 1);
  assert.equal(bList.invites.length, 0);
  assert.equal((await post(env, b.cookie, '/api/amigos/desbloquear', { userId: a.user.id })).status, 200);
  assert.equal((await post(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id })).status, 201);
});

test('convite expira em 10 minutos e some da lista/badge', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const { invite } = await (await post(env, a.cookie, '/api/amigos/convite', { userId: b.user.id, gameId: 'tetris' })).json();
  env.sqlite.prepare('UPDATE game_invites SET expires_at = ? WHERE id = ?')
    .run(new Date(Date.now() - 1000).toISOString(), invite.id);
  const bList = await get(env, b.cookie);
  assert.equal(bList.invites.length, 0);
  assert.equal(bList.counts.total, 0);
  assert.equal((await post(env, b.cookie, '/api/amigos/convite/responder', { inviteId: invite.id, accept: true })).status, 404);
  const row = env.sqlite.prepare('SELECT status FROM game_invites WHERE id = ?').get(invite.id);
  assert.equal(row.status, 'expired');
});

test('sem sessão 401, outra origem 403, busca curta 400, presença no login', async () => {
  const env = makeEnv();
  const a = await register(env, 'Gladiador', 'a@exemplo.com');
  assert.equal((await handleAmigos(req('/api/amigos'), env)).status, 401);
  assert.equal((await handleAmigos(req('/api/amigos/pedir', {
    method: 'POST', cookie: a.cookie, origin: 'https://site-malicioso.example', body: { userId: 'x' },
  }), env)).status, 403);
  assert.equal((await handleAmigos(req('/api/amigos/buscar?q=g', { cookie: a.cookie }), env)).status, 400);
  // Registrar já marca presença (createSession).
  const row = env.sqlite.prepare('SELECT last_seen_at FROM users WHERE id = ?').get(a.user.id);
  assert.ok(row.last_seen_at);
});
