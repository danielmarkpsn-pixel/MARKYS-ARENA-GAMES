// Salas públicas (sem amizade), ranking por resultados, loja encerrada
// (410) e tela APOIE O PROJETO no lugar.
// Migrations reais 0001–0006 + SQLite em memória (D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleOnline } from '../worker/online.js';
import { handleRanking } from '../worker/ranking.js';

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
function req(path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'cf-connecting-ip': '203.0.113.9', origin: 'https://arena.test' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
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
  return { cookie: cookieOf(res), user: (await res.clone().json()).user };
}
const online = (env, who, path, body) =>
  handleOnline(req(path, { method: body === undefined ? 'GET' : 'POST', cookie: who?.cookie, body }), env);

test('sala pública: cria, lista, não-amigo entra e joga; dono fecha', async () => {
  const env = makeEnv();
  const a = await register(env, 'DonoSala', 'a@exemplo.com');
  const b = await register(env, 'Visitante', 'b@exemplo.com');
  const created = await online(env, a, '/api/online/salas', { game: 'velha' });
  assert.equal(created.status, 201);
  const { room } = await created.json();
  assert.equal(room.mine, true);
  // Segunda sala aberta do mesmo dono: recusada.
  assert.equal((await online(env, a, '/api/online/salas', { game: 'damas' })).status, 409);
  // Visitante (sem amizade) vê a sala e entra.
  const list = await (await online(env, b, '/api/online/salas')).json();
  assert.equal(list.rooms.length, 1);
  assert.equal(list.rooms[0].host.nickname, 'DonoSala');
  const joined = await online(env, b, `/api/online/salas/${room.id}/entrar`, {});
  assert.equal(joined.status, 200);
  const { matchId } = await joined.json();
  // Dono descobre a partida na listagem e entra na sala do jogo.
  const mine = await (await online(env, a, '/api/online/salas')).json();
  assert.equal(mine.rooms[0].matchId, matchId);
  const detail = await (await online(env, a, `/api/online/partidas/${matchId}`)).json();
  assert.equal(detail.match.status, 'playing');
  assert.equal(detail.match.players.o.nickname, 'Visitante');
  // Sala já começou: terceiro não entra.
  const c = await register(env, 'Terceiro', 'c@exemplo.com');
  assert.equal((await online(env, c, `/api/online/salas/${room.id}/entrar`, {})).status, 409);
  // Fechar sala aberta nova.
  const room2 = (await (await online(env, a, '/api/online/salas', { game: 'snake' })).json()).room;
  assert.equal((await online(env, b, `/api/online/salas/${room2.id}/fechar`, {})).status, 403);
  assert.equal((await online(env, a, `/api/online/salas/${room2.id}/fechar`, {})).status, 200);
  const after = await (await online(env, b, '/api/online/salas')).json();
  assert.equal(after.rooms.length, 0);
});

test('ranking: resultado registrado, revanche não apaga, filtro por jogo e posição', async () => {
  const env = makeEnv();
  const a = await register(env, 'Campeao', 'a@exemplo.com');
  const b = await register(env, 'Desafiante', 'b@exemplo.com');
  const room = (await (await online(env, a, '/api/online/salas', { game: 'velha' })).json()).room;
  const { matchId } = await (await online(env, b, `/api/online/salas/${room.id}/entrar`, {})).json();
  const move = (who, cell) => online(env, who, `/api/online/partidas/${matchId}/jogada`, { move: { cell } });
  // X (dono) vence na primeira linha.
  await move(a, 0); await move(b, 3); await move(a, 1); await move(b, 4);
  const end = await (await move(a, 2)).json();
  assert.equal(end.match.status, 'finished');
  let ranking = await (await handleRanking(req('/api/ranking?game=velha', { cookie: b.cookie }), env)).json();
  assert.equal(ranking.top[0].nickname, 'Campeao');
  assert.equal(ranking.top[0].points, 100);
  assert.equal(ranking.me.position, 2);
  assert.equal(ranking.me.points, 10);
  // Revanche dos dois: nova rodada, resultado anterior continua.
  await online(env, a, `/api/online/partidas/${matchId}/revanche`, {});
  const rematch = await (await online(env, b, `/api/online/partidas/${matchId}/revanche`, {})).json();
  assert.equal(rematch.match.round, 2);
  ranking = await (await handleRanking(req('/api/ranking', { cookie: a.cookie }), env)).json();
  assert.equal(ranking.top[0].points, 100);
  assert.equal(ranking.top[0].matches, 1);
  // Filtro de outro jogo: vazio, sem inventar ponto.
  const outro = await (await handleRanking(req('/api/ranking?game=xadrez', { cookie: a.cookie }), env)).json();
  assert.equal(outro.top.length, 0);
  assert.equal(outro.me, null);
});

test('loja encerrada: /api/loja e /api/inventario respondem 410, resto intacto', async () => {
  const env = makeEnv();
  const a = await register(env, 'Jogador', 'a@exemplo.com');
  const worker = (await import('../worker/index.js')).default;
  for (const [path, method] of [
    ['/api/loja', 'GET'], ['/api/loja/comprar', 'POST'],
    ['/api/loja/equipar', 'POST'], ['/api/inventario', 'GET'],
  ]) {
    const res = await worker.fetch(req(path, {
      method, cookie: a.cookie, body: method === 'POST' ? { itemId: 'frame-ouro' } : undefined,
    }), env);
    assert.equal(res.status, 410, path);
    assert.ok((await res.json()).error);
  }
  // Login/perfil/ranking/salas seguem de pé depois do 410.
  const me = await worker.fetch(req('/api/auth/me', { cookie: a.cookie }), env);
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.nickname, 'Jogador');
  const ranking = await worker.fetch(req('/api/ranking', { cookie: a.cookie }), env);
  assert.equal(ranking.status, 200);
  const salas = await worker.fetch(req('/api/online/salas', { cookie: a.cookie }), env);
  assert.equal(salas.status, 200);
});

test('apoie: tela com Pix de telefone, copiar chave, sem loja no menu', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const apoie = readFileSync(new URL('../src/Apoie.tsx', import.meta.url), 'utf8');
  assert.ok(app.includes("label:'Apoie o projeto'") && app.includes('APOIE O PROJETO'));
  for (const gone of ['Markys Store', 'Inventário', "from './Loja'"])
    assert.ok(!app.includes(gone), gone);
  assert.ok(apoie.includes("'92984749921'"));
  assert.ok(apoie.includes('Copiar chave Pix') && apoie.includes('Chave copiada'));
  assert.ok(apoie.includes('clipboard'));
  // Sem valor fixo e sem QR inventado.
  assert.ok(!/R\$\s*\d/.test(apoie));
  assert.ok(!/qrcode|qr-code|qr code/i.test(apoie));
});

test('avatares: lista de 24 ids espelhada na tela, arte em /avatares/<id>.webp', () => {
  const perfil = readFileSync(new URL('../src/Perfil.tsx', import.meta.url), 'utf8');
  const ids = [
    'leao', 'lobo', 'aguia', 'dragao', 'raposa', 'coruja', 'tigre', 'touro',
    'panda', 'gato', 'cachorro', 'coelho', 'sapo', 'pinguim', 'tubarao', 'polvo',
    'robo', 'alien', 'dinossauro', 'unicornio', 'pirata', 'ninja', 'astronauta', 'cavaleiro',
  ];
  for (const id of ids) assert.ok(perfil.includes(`id: '${id}'`), id);
  assert.ok(perfil.includes('/avatares/${id}.webp'));
  assert.ok(perfil.includes('avatar-grid'));
  // Sem moldura na tela do perfil.
  assert.ok(!perfil.includes('frameId') && !perfil.includes('FRAMES'));
});
