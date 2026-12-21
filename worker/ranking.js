// Ranking: pontos de match_results (começa do zero, sem retroativo).
// ?game=geral ou um dos 10 clássicos. Top 50 + minha posição.
// Sem moldura/coins: avatar normalizado pra lista grátis atual.
import { json, userFromSession, normalizeAvatarId, avatarFields } from './auth.js';
import { ONLINE_GAMES } from './online.js';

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
    `SELECT u.id, u.nickname, u.avatar_id, u.avatar_image, u.avatar_updated_at,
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
    avatarId: normalizeAvatarId(row.avatar_id),
    ...avatarFields(row),
    points: row.points,
    wins: row.wins,
    draws: row.draws,
    losses: row.matches - row.wins - row.draws,
    matches: row.matches,
  }));
  const mine = me ? rows.find((row) => row.id === me.id) ?? null : null;
  return json(200, { game, top: rows.slice(0, 50), me: mine });
}
