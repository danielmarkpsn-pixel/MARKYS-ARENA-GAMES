// Salas públicas (sem amizade), ranking por resultados e loja/inventário.
// Migrations reais 0001–0006 + SQLite em memória (D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleOnline } from '../worker/online.js';
import { handleLoja, handleRanking } from '../worker/loja.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql',
    '0004_amigos.sql', '0005_online.sql', '0006_salas_ranking_loja.sql']) {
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
const loja = (env, who, path, body) =>
  handleLoja(req(path, { method: body === undefined ? 'GET' : 'POST', cookie: who?.cookie, body }), env);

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

test('loja: compra com coins debita uma vez, inventário equipa, sem saldo recusa', async () => {
  const env = makeEnv();
  const a = await register(env, 'Comprador', 'a@exemplo.com');
  env.sqlite.prepare('UPDATE users SET coins_balance = 2000 WHERE id = ?').run(a.user.id);
  const catalog = await (await loja(env, a, '/api/loja')).json();
  assert.ok(catalog.items.some((i) => i.type === 'coins'));
  assert.equal(catalog.coins, 2000);
  const buy = await loja(env, a, '/api/loja/comprar', { itemId: 'frame-ouro' });
  assert.equal(buy.status, 200);
  assert.equal((await buy.json()).coins, 400); // ouro épico: 1600
  // Duplicada: 409 e saldo intacto.
  assert.equal((await loja(env, a, '/api/loja/comprar', { itemId: 'frame-ouro' })).status, 409);
  // Sem saldo pro épico diamante (2000): 402.
  assert.equal((await loja(env, a, '/api/loja/comprar', { itemId: 'frame-diamante' })).status, 402);
  // Pacote de coins: honesto, sem fingir compra.
  assert.equal((await loja(env, a, '/api/loja/comprar', { itemId: 'coins-500' })).status, 501);
  // Equipar comprado; equipar não comprado recusa.
  const equip = await loja(env, a, '/api/loja/equipar', { itemId: 'frame-ouro' });
  assert.equal((await equip.json()).equipped.frameId, 'ouro');
  assert.equal((await loja(env, a, '/api/loja/equipar', { itemId: 'tema-neon' })).status, 403);
  // Tema comprado equipa e volta no /me.
  env.sqlite.prepare('UPDATE users SET coins_balance = 2000 WHERE id = ?').run(a.user.id);
  await loja(env, a, '/api/loja/comprar', { itemId: 'tema-neon' });
  const themed = await loja(env, a, '/api/loja/equipar', { itemId: 'tema-neon' });
  assert.equal((await themed.json()).equipped.themeId, 'neon');
  const me = await (await handleAuth(req('/api/auth/me', { cookie: a.cookie }), env)).json();
  assert.equal(me.user.themeId, 'neon');
  assert.equal(me.user.frameId, 'ouro');
});

test('loja: classes especial/raro/épico em tudo, preço coerente com a classe', async () => {
  const { CATALOG, RARITY_ORDER } = await import('../worker/catalogo.js');
  assert.deepEqual(Object.keys(RARITY_ORDER), ['especial', 'raro', 'epico']);
  for (const type of ['avatar', 'moldura', 'tema', 'coins']) {
    const items = CATALOG.filter((i) => i.type === type);
    assert.deepEqual([...new Set(items.map((i) => i.rarity))].sort(),
      ['epico', 'especial', 'raro'], type + ' tem as 3 classes');
    const price = (i) => i.priceCoins ?? i.priceBrl;
    const byClass = (r) => items.filter((i) => i.rarity === r).map(price);
    assert.ok(Math.max(...byClass('especial')) < Math.min(...byClass('raro')), type + ': especial mais barato');
    assert.ok(Math.max(...byClass('raro')) < Math.min(...byClass('epico')), type + ': épico mais caro');
  }
});
