// MARKYS STORE + inventário + ranking.
// Servidor manda: preço vem do catálogo, débito é condicional ao saldo
// (sem saldo negativo, sem item duplicado). Pacote de coins em R$ ainda
// sem Asaas: comprar responde honesto que o pagamento não abriu.
import { json, sameOrigin, readJsonBody, userFromSession, normalizeFrameId, FREE_AVATARS, FREE_FRAMES } from './auth.js';
import { CATALOG, catalogItem } from './catalogo.js';
import { ONLINE_GAMES } from './online.js';

const nowIso = () => new Date().toISOString();

async function ownedIds(db, userId) {
  const { results } = await db.prepare('SELECT item_id FROM user_items WHERE user_id = ?')
    .bind(userId).all();
  return (results || []).map((row) => row.item_id);
}

function equippedOf(user) {
  if (!user) return null;
  return {
    avatarId: user.avatar_id,
    frameId: normalizeFrameId(user.frame_id),
    themeId: user.theme_id ?? null,
  };
}

export async function handleLoja(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  const db = env.DB;
  const path = new URL(request.url).pathname;
  const me = await userFromSession(db, request);

  if (request.method === 'GET' && path === '/api/loja') {
    return json(200, {
      items: CATALOG,
      owned: me ? await ownedIds(db, me.id) : [],
      coins: me ? me.coins_balance : null,
      equipped: equippedOf(me),
    });
  }
  if (request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!me) return json(401, { error: 'Entre para continuar.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json(400, { error: 'Dados inválidos.' });

  if (path === '/api/loja/comprar') {
    const item = catalogItem(body.itemId);
    if (!item) return json(404, { error: 'Item não encontrado.' });
    if (item.type === 'coins') {
      return json(501, { error: 'Pagamento Pix/cartão ainda não abriu. Nenhuma cobrança foi feita.' });
    }
    const owned = await db.prepare('SELECT item_id FROM user_items WHERE user_id = ? AND item_id = ?')
      .bind(me.id, item.id).first();
    if (owned) return json(409, { error: 'Você já tem este item.' });
    // Débito condicional: só debita se o saldo cobre, numa tacada só.
    const debit = await db.prepare(
      'UPDATE users SET coins_balance = coins_balance - ?, updated_at = ? WHERE id = ? AND coins_balance >= ?',
    ).bind(item.priceCoins, nowIso(), me.id, item.priceCoins).run();
    if ((debit?.meta?.changes ?? 0) !== 1) {
      return json(402, { error: 'MARKYS COINS insuficientes.' });
    }
    try {
      await db.prepare('INSERT INTO user_items (user_id, item_id, acquired_at) VALUES (?, ?, ?)')
        .bind(me.id, item.id, nowIso()).run();
    } catch {
      // Compra duplicada em corrida: devolve o débito, item fica um só.
      await db.prepare('UPDATE users SET coins_balance = coins_balance + ? WHERE id = ?')
        .bind(item.priceCoins, me.id).run();
      return json(409, { error: 'Você já tem este item.' });
    }
    const fresh = await db.prepare('SELECT coins_balance FROM users WHERE id = ?').bind(me.id).first();
    return json(200, { ok: true, itemId: item.id, coins: fresh.coins_balance, owned: await ownedIds(db, me.id) });
  }

  if (path === '/api/loja/equipar') {
    // {itemId} equipa item comprado; {type, equipId} equipa grátis ou limpa
    // (moldura/tema com equipId null). Só equipa o que a conta tem.
    let type; let equipId;
    if (body.itemId) {
      const item = catalogItem(body.itemId);
      if (!item || item.type === 'coins') return json(404, { error: 'Item não encontrado.' });
      const owned = await db.prepare('SELECT item_id FROM user_items WHERE user_id = ? AND item_id = ?')
        .bind(me.id, item.id).first();
      if (!owned) return json(403, { error: 'Este item ainda não é seu.' });
      type = item.type; equipId = item.equipId;
    } else {
      type = body.type; equipId = body.equipId ?? null;
      const freeOk = (type === 'avatar' && FREE_AVATARS.includes(equipId))
        || (type === 'moldura' && (equipId === null || FREE_FRAMES.includes(equipId)))
        || (type === 'tema' && equipId === null);
      if (!freeOk) return json(400, { error: 'Item indisponível.' });
    }
    const column = { avatar: 'avatar_id', moldura: 'frame_id', tema: 'theme_id' }[type];
    await db.prepare(`UPDATE users SET ${column} = ?, updated_at = ? WHERE id = ?`)
      .bind(equipId, nowIso(), me.id).run();
    const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
    return json(200, { ok: true, equipped: equippedOf(fresh) });
  }

  return json(404, { error: 'Não encontrado.' });
}

// Ranking: pontos de match_results (começa do zero, sem retroativo).
// ?game=geral ou um dos 10 clássicos. Top 50 + minha posição.
export async function handleRanking(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  if (request.method !== 'GET') return json(404, { error: 'Não encontrado.' });
  const db = env.DB;
  const game = new URL(request.url).searchParams.get('game') || 'geral';
  if (game !== 'geral' && !ONLINE_GAMES.includes(game)) {
    return json(400, { error: 'Jogo inválido.' });
  }
  const me = await userFromSession(db, request);
  const where = game === 'geral' ? '' : 'WHERE r.game = ?';
  const params = game === 'geral' ? [] : [game];
  const { results } = await db.prepare(
    `SELECT u.id, u.nickname, u.avatar_id, u.frame_id,
            SUM(CASE WHEN r.player_x = u.id THEN r.points_x ELSE r.points_o END) AS points,
            SUM(CASE WHEN r.winner_id = u.id THEN 1 ELSE 0 END) AS wins,
            SUM(CASE WHEN r.winner_id IS NULL THEN 1 ELSE 0 END) AS draws,
            COUNT(*) AS matches
     FROM match_results r
     JOIN users u ON u.id = r.player_x OR u.id = r.player_o
     ${where}
     GROUP BY u.id
     ORDER BY points DESC, wins DESC, matches ASC, u.nickname ASC`,
  ).bind(...params).all();
  const rows = (results || []).map((row, index) => ({
    position: index + 1,
    id: row.id,
    nickname: row.nickname,
    avatarId: row.avatar_id,
    frameId: normalizeFrameId(row.frame_id),
    points: row.points,
    wins: row.wins,
    draws: row.draws,
    losses: row.matches - row.wins - row.draws,
    matches: row.matches,
  }));
  const mine = me ? rows.find((row) => row.id === me.id) ?? null : null;
  return json(200, { game, top: rows.slice(0, 50), me: mine });
}
