// Testes da Arena Online (Velha + framework): dois jogadores de verdade, fim a fim —
// convite de Velha aceito cria a sala, jogadas alternadas validadas no
// servidor, vitória/empate, fora da vez, casa ocupada, revanche trocando
// lados, desistência, sair/cancelar e terceiro barrado.
// Migrations reais + SQLite em memória (D1).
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
const amigos = (env, cookie, path, body) =>
  handleAmigos(req(path, { method: 'POST', cookie, body }), env);
const online = (env, cookie, path, body) =>
  handleOnline(req(path, { method: body === undefined ? 'GET' : 'POST', cookie, body }), env);
const matchOf = async (res) => (await res.json()).match;

async function makeFriends(env) {
  const a = await register(env, 'Gladiador', 'a@exemplo.com');
  const b = await register(env, 'Lutadora', 'b@exemplo.com');
  await amigos(env, a.cookie, '/api/amigos/pedir', { userId: b.user.id });
  await amigos(env, b.cookie, '/api/amigos/responder', { userId: a.user.id, accept: true });
  return { a, b };
}

// A convida B pra Velha, B aceita: sala criada, A = X, B = O, aguardando A.
async function makeMatch(env, a, b) {
  const inviteRes = await amigos(env, a.cookie, '/api/amigos/convite',
    { userId: b.user.id, gameId: 'velha' });
  assert.equal(inviteRes.status, 201);
  const { invite } = await inviteRes.json();
  const accepted = await amigos(env, b.cookie, '/api/amigos/convite/responder',
    { inviteId: invite.id, accept: true });
  assert.equal(accepted.status, 200);
  const data = await accepted.json();
  assert.equal(data.online, true);
  assert.ok(data.matchId);
  return data.matchId;
}
const entrar = (env, who, id) => online(env, who.cookie, `/api/online/partidas/${id}/entrar`, {});
const jogar = (env, who, id, cell, extra = {}) =>
  online(env, who.cookie, `/api/online/partidas/${id}/jogada`, { move: { cell }, ...extra });

test('convite de Velha aceito cria sala; outro jogo abre solo sem sala', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  assert.equal(ONLINE_GAMES.length, 10);

  const matchId = await makeMatch(env, a, b);
  const salaB = await matchOf(await online(env, b.cookie, `/api/online/partidas/${matchId}`));
  assert.equal(salaB.game, 'velha');
  assert.equal(salaB.status, 'waiting'); // aguardando quem convidou entrar
  assert.equal(salaB.mySide, 'o'); // convidado é O
  assert.equal(salaB.turn, 'x'); // quem convidou abre
  assert.equal(salaB.players.x.nickname, 'Gladiador');
  assert.equal(salaB.players.o.nickname, 'Lutadora');
  assert.equal(salaB.players.x.email, undefined); // nunca e-mail alheio
  assert.deepEqual(salaB.state.board, Array(9).fill(null));

  // Quem convidou descobre a sala nas partidas ativas e no badge.
  const listaA = await (await handleAmigos(req('/api/amigos', { cookie: a.cookie }), env)).json();
  assert.equal(listaA.activeMatches.length, 1);
  assert.equal(listaA.activeMatches[0].id, matchId);
  assert.equal(listaA.activeMatches[0].opponent.nickname, 'Lutadora');
  assert.equal(listaA.counts.matches, 1);
  assert.equal(listaA.counts.total, 1);

  // Jogada antes dos dois entrarem é recusada.
  assert.equal((await jogar(env, a, matchId, 0)).status, 409);
  // A entra: partida começa. Entrar de novo é reconectar, sem erro.
  const salaA = await matchOf(await entrar(env, a, matchId));
  assert.equal(salaA.status, 'playing');
  assert.equal(salaA.mySide, 'x');
  assert.equal(salaA.myTurn, true);
  assert.equal((await entrar(env, a, matchId)).status, 200);

  // Convite de outro clássico também cria sala (todos online).
  const c = await register(env, 'Campeao', 'c@exemplo.com');
  await amigos(env, a.cookie, '/api/amigos/pedir', { userId: c.user.id });
  await amigos(env, c.cookie, '/api/amigos/responder', { userId: a.user.id, accept: true });
  const { invite } = await (await amigos(env, a.cookie, '/api/amigos/convite',
    { userId: c.user.id, gameId: 'damas' })).json();
  const accepted = await (await amigos(env, c.cookie, '/api/amigos/convite/responder',
    { inviteId: invite.id, accept: true })).json();
  assert.equal(accepted.online, true);
  assert.ok(accepted.matchId);
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM matches').get().n, 2);
});

test('jogadas alternadas até a vitória; fora da vez e casa ocupada recusadas', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);

  // O tenta abrir: não é a vez dele.
  const foraDaVez = await jogar(env, b, id, 4);
  assert.equal(foraDaVez.status, 409);
  assert.match((await foraDaVez.json()).error, /sua vez/);
  // Casa inválida e estado forjado pelo cliente são ignorados/recusados.
  assert.equal((await jogar(env, a, id, 9)).status, 400);
  assert.equal((await jogar(env, a, id, '0')).status, 400);

  let match = await matchOf(await jogar(env, a, id, 0, {
    state: { board: ['X', 'X', 'X', null, null, null, null, null, null] },
    board: ['X', 'X', 'X'],
  }));
  assert.deepEqual(match.state.board, ['X', null, null, null, null, null, null, null, null]);
  assert.equal(match.turn, 'o');
  assert.ok(match.lastMoveAt);

  // X de novo (fora da vez) e O em casa ocupada: recusados, estado intacto.
  assert.equal((await jogar(env, a, id, 1)).status, 409);
  const ocupada = await jogar(env, b, id, 0);
  assert.equal(ocupada.status, 409);
  assert.match((await ocupada.json()).error, /ocupada/);

  match = await matchOf(await jogar(env, b, id, 3));
  assert.equal(match.state.board[3], 'O');
  await jogar(env, a, id, 1);
  await jogar(env, b, id, 4);
  match = await matchOf(await jogar(env, a, id, 2)); // X fecha a primeira linha
  assert.equal(match.status, 'finished');
  assert.equal(match.result, 'win');
  assert.equal(match.winnerId, a.user.id);
  assert.equal(match.winnerSide, 'x');
  assert.deepEqual(match.state.line, [0, 1, 2]);

  // Depois do fim, ninguém joga.
  assert.equal((await jogar(env, b, id, 5)).status, 409);
  // Encerrada sem revanche pendente sai das partidas ativas.
  const ativas = await (await online(env, a.cookie, '/api/online/partidas')).json();
  assert.equal(ativas.matches.length, 0);
});

test('empate fecha a partida sem vencedor', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  // X O X / X O O / O X X — empate clássico.
  const moves = [[a, 0], [b, 1], [a, 2], [b, 4], [a, 3], [b, 5], [a, 7], [b, 6]];
  for (const [who, cell] of moves) assert.equal((await jogar(env, who, id, cell)).status, 200);
  const match = await matchOf(await jogar(env, a, id, 8));
  assert.equal(match.status, 'finished');
  assert.equal(match.result, 'draw');
  assert.equal(match.winnerId, null);
  assert.equal(match.state.line, null);
});

test('revanche só com os dois aceitando, trocando os lados', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  // Revanche durante a partida não vale.
  assert.equal((await online(env, a.cookie, `/api/online/partidas/${id}/revanche`, {})).status, 409);
  await jogar(env, a, id, 0); await jogar(env, b, id, 3);
  await jogar(env, a, id, 1); await jogar(env, b, id, 4);
  await jogar(env, a, id, 2);

  // Um voto só não recomeça; o outro vê o pedido nas partidas ativas.
  let match = await matchOf(await online(env, b.cookie, `/api/online/partidas/${id}/revanche`, {}));
  assert.equal(match.status, 'finished');
  assert.equal(match.rematch.o, true);
  const ativasA = await (await online(env, a.cookie, '/api/online/partidas')).json();
  assert.equal(ativasA.matches.length, 1);
  assert.equal(ativasA.matches[0].rematchRequestedByOpponent, true);

  // Segundo voto: lados trocam, tabuleiro limpo, B (agora X) abre.
  match = await matchOf(await online(env, a.cookie, `/api/online/partidas/${id}/revanche`, {}));
  assert.equal(match.status, 'playing');
  assert.equal(match.round, 2);
  assert.equal(match.mySide, 'o'); // A era X, virou O
  assert.equal(match.players.x.nickname, 'Lutadora');
  assert.equal(match.turn, 'x');
  assert.equal(match.winnerId, null);
  assert.deepEqual(match.state.board, Array(9).fill(null));
  assert.equal((await jogar(env, a, id, 4)).status, 409); // vez do novo X
  assert.equal((await jogar(env, b, id, 4)).status, 200);
});

test('desistir dá a vitória ao oponente; sair aguardando cancela sem vencedor', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);

  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  await jogar(env, a, id, 4);
  let match = await matchOf(await online(env, b.cookie, `/api/online/partidas/${id}/desistir`, {}));
  assert.equal(match.status, 'finished');
  assert.equal(match.result, 'resigned');
  assert.equal(match.winnerId, a.user.id);
  assert.equal((await online(env, b.cookie, `/api/online/partidas/${id}/desistir`, {})).status, 409);

  // Sair da encerrada dispensa a revanche e some da minha lista ativa.
  await online(env, a.cookie, `/api/online/partidas/${id}/revanche`, {});
  await online(env, b.cookie, `/api/online/partidas/${id}/sair`, {});
  const ativasB = await (await online(env, b.cookie, '/api/online/partidas')).json();
  assert.equal(ativasB.matches.length, 0);

  // Nova sala: sair enquanto aguarda cancela, sem vencedor e sem revanche.
  const id2 = await makeMatch(env, a, b);
  match = await matchOf(await online(env, b.cookie, `/api/online/partidas/${id2}/sair`, {}));
  assert.equal(match.status, 'finished');
  assert.equal(match.result, 'cancelled');
  assert.equal(match.winnerId, null);
  assert.equal((await online(env, a.cookie, `/api/online/partidas/${id2}/revanche`, {})).status, 409);
});

test('terceiro barrado em tudo, sem sessão 401, outra origem 403', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  const intruso = await register(env, 'Intruso', 'i@exemplo.com');

  for (const [path, body] of [
    [`/api/online/partidas/${id}`, undefined],
    [`/api/online/partidas/${id}/entrar`, {}],
    [`/api/online/partidas/${id}/jogada`, { move: { cell: 0 } }],
    [`/api/online/partidas/${id}/desistir`, {}],
    [`/api/online/partidas/${id}/revanche`, {}],
    [`/api/online/partidas/${id}/sair`, {}],
  ]) {
    assert.equal((await online(env, intruso.cookie, path, body)).status, 404, path);
  }
  const ativas = await (await online(env, intruso.cookie, '/api/online/partidas')).json();
  assert.equal(ativas.matches.length, 0);

  assert.equal((await handleOnline(req(`/api/online/partidas/${id}`), env)).status, 401);
  assert.equal((await handleOnline(req(`/api/online/partidas/${id}/jogada`, {
    method: 'POST', cookie: a.cookie, origin: 'https://site-malicioso.example',
    body: { move: { cell: 0 } },
  }), env)).status, 403);
  // A jogada barrada não aconteceu.
  const match = await matchOf(await online(env, a.cookie, `/api/online/partidas/${id}`));
  assert.deepEqual(match.state.board, Array(9).fill(null));
});

test('presença na sala: polling marca last_seen e oponente vê online', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  // B some por 30 min; ao voltar e consultar a sala, volta a online pra A.
  env.sqlite.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?')
    .run(new Date(Date.now() - 30 * 60000).toISOString(), b.user.id);
  let match = await matchOf(await online(env, a.cookie, `/api/online/partidas/${id}`));
  assert.equal(match.players.o.online, false);
  await online(env, b.cookie, `/api/online/partidas/${id}`);
  match = await matchOf(await online(env, a.cookie, `/api/online/partidas/${id}`));
  assert.equal(match.players.o.online, true);
});

test('bloquear cancela a partida ativa entre os dois, sem vencedor', async () => {
  const env = makeEnv();
  const { a, b } = await makeFriends(env);
  const id = await makeMatch(env, a, b);
  await entrar(env, a, id);
  await jogar(env, a, id, 4);
  assert.equal((await amigos(env, b.cookie, '/api/amigos/bloquear', { userId: a.user.id })).status, 200);
  const match = await matchOf(await online(env, a.cookie, `/api/online/partidas/${id}`));
  assert.equal(match.status, 'finished');
  assert.equal(match.result, 'cancelled');
  assert.equal(match.winnerId, null);
  assert.equal((await jogar(env, b, id, 0)).status, 409);
});
