// Integração TODOS ONLINE: convite aceito de cada um dos 10 clássicos
// cria sala, os dois entram, a view não vaza segredo e terceiro é barrado.
// Regras finas de cada jogo estão nos testes das frentes
// (online-tabuleiro/ocultos/mesa/arcade); aqui é o caminho API completo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleAmigos } from '../worker/amigos.js';
import { handleOnline, ONLINE_GAMES } from '../worker/online.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql',
    '0004_amigos.sql', '0005_online.sql', '0006_salas_ranking_loja.sql', '0007_avatar_chat_notificacoes.sql']) {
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
  const headers = { 'cf-connecting-ip': '203.0.113.9' };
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
const amigos = (env, cookie, path, body) =>
  handleAmigos(req(path, { method: 'POST', cookie, body }), env);
const online = (env, cookie, path, body) =>
  handleOnline(req(path, { method: body === undefined ? 'GET' : 'POST', cookie, body }), env);

test('os 10 clássicos criam sala por convite e terceiro é barrado', async () => {
  assert.deepEqual([...ONLINE_GAMES].sort(),
    ['damas', 'domino', 'galaga', 'naval', 'sinuca', 'snake', 'tetris',
      'velha', 'vinteum', 'xadrez']);
  const env = makeEnv();
  const a = await register(env, 'Anfitriao', 'a@exemplo.com');
  const b = await register(env, 'Convidado', 'b@exemplo.com');
  const c = await register(env, 'Intruso', 'c@exemplo.com');
  await amigos(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id });
  await amigos(env, b.cookie, '/api/amigos/responder', { userId: a.user.id, accept: true });

  for (const gameId of ONLINE_GAMES) {
    const { invite } = await (await amigos(env, a.cookie, '/api/amigos/convite',
      { userId: b.user.id, gameId })).json();
    assert.ok(invite?.id, `convite ${gameId}`);
    const accepted = await (await amigos(env, b.cookie,
      '/api/amigos/convite/responder', { inviteId: invite.id, accept: true })).json();
    assert.equal(accepted.online, true, `${gameId} online`);
    assert.ok(accepted.matchId, `${gameId} sala`);

    const entrarA = await online(env, a.cookie,
      `/api/online/partidas/${accepted.matchId}/entrar`, {});
    assert.equal(entrarA.status, 200, `${gameId} entrar`);
    const matchA = (await entrarA.json()).match;
    assert.equal(matchA.game, gameId);
    assert.equal(matchA.status, 'playing', `${gameId} jogando`);
    assert.equal(matchA.mySide, 'x');
    assert.ok(matchA.state && typeof matchA.state === 'object');
    assert.ok(Number.isFinite(matchA.serverNow));

    const matchB = (await (await online(env, b.cookie,
      `/api/online/partidas/${accepted.matchId}`)).json()).match;
    assert.equal(matchB.mySide, 'o');

    // Segredos não vazam na view de nenhum dos dois.
    const viewA = JSON.stringify(matchA.state);
    const viewB = JSON.stringify(matchB.state);
    if (gameId === 'domino') {
      // Pedra de abertura já está no centro: 6 + 7 nas mãos.
      assert.equal(matchA.state.myHand.length + matchB.state.myHand.length, 13);
      assert.ok(!('opponentHand' in matchA.state) && !('boneyard' in matchA.state));
    }
    if (gameId === 'naval') {
      assert.ok(!viewA.includes('"myFleet":[{') || matchA.state.myFleet.length === 0);
      assert.equal(matchA.state.sunkByMe.length, 0);
    }
    if (gameId === 'vinteum') {
      assert.ok(!viewA.includes('"deck"') && !viewB.includes('"deck"'));
      assert.equal(matchA.state.dealer.cards[1], null);
    }
    if (gameId === 'xadrez') assert.ok(!viewA.includes('historyKeys'));

    // Terceiro não vê nem joga.
    assert.equal((await online(env, c.cookie,
      `/api/online/partidas/${accepted.matchId}`)).status, 404);
    assert.equal((await online(env, c.cookie,
      `/api/online/partidas/${accepted.matchId}/jogada`, { move: {} })).status, 404);
    // Jogada forjada/lixo não derruba a sala (400/409, nunca 500).
    const lixo = await online(env, a.cookie,
      `/api/online/partidas/${accepted.matchId}/jogada`,
      { move: { board: 'forjado', state: { winner: 'x' } } });
    assert.ok([400, 409].includes(lixo.status), `${gameId} lixo ${lixo.status}`);
  }
});
