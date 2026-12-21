// MARKYS ARENA GAMES — amigos e convites
// Buscar por apelido, pedido de amizade, presença por heartbeat e convite
// pra jogar. Convite aceito de qualquer clássico cria a sala online
// entre os dois (worker/online.js) — os 10 são online.
// Presença não é socket: online = heartbeat nos últimos 3 minutos.
// Nunca expõe e-mail, senha ou token de outro jogador.
import { json, sameOrigin, readJsonBody, userFromSession, nicknameKey, normalizeAvatarId, avatarFields } from './auth.js';
import { unreadCounts, takeNotifications } from './chat.js';
import { ONLINE_GAMES, activeMatchesFor, createMatchFromInvite, matchesNeedingAttention } from './online.js';

export { ONLINE_GAMES };

export const ONLINE_WINDOW_MS = 3 * 60 * 1000;
export const INVITE_TTL_MS = 10 * 60 * 1000;
const MAX_OUTGOING_PENDING = 50;
const MAX_INVITES_PER_HOUR = 10;
// Jogos jogáveis que dá pra convidar (ids das seções do site).
export const INVITE_GAMES = [
  'damas', 'domino', 'xadrez', 'velha', 'vinteum',
  'sinuca', 'snake', 'tetris', 'naval', 'galaga',
];

const nowIso = () => new Date().toISOString();
const isOnline = (lastSeenAt, now = Date.now()) =>
  Boolean(lastSeenAt) && now - Date.parse(lastSeenAt) <= ONLINE_WINDOW_MS;

function publicPlayer(row, now = Date.now()) {
  return {
    id: row.id,
    nickname: row.nickname,
    avatarId: normalizeAvatarId(row.avatar_id),
    ...avatarFields(row),
    bio: row.bio ?? '',
    online: isOnline(row.last_seen_at, now),
    lastSeenAt: row.last_seen_at ?? null,
  };
}

async function relationBetween(db, meId, otherId) {
  return db.prepare(
    `SELECT * FROM friendships
     WHERE (requester_id = ? AND addressee_id = ?)
        OR (requester_id = ? AND addressee_id = ?)`,
  ).bind(meId, otherId, otherId, meId).first();
}

function relationName(row, meId) {
  if (!row) return 'none';
  if (row.status === 'accepted') return 'friends';
  if (row.status === 'blocked') return row.requester_id === meId ? 'blocked-by-me' : 'blocked-me';
  return row.requester_id === meId ? 'pending-outgoing' : 'pending-incoming';
}

async function expireInvites(db) {
  await db.prepare(
    "UPDATE game_invites SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?",
  ).bind(nowIso()).run();
}

async function counts(db, meId, activeMatches = null) {
  await expireInvites(db);
  const row = await db.prepare(
    `SELECT
       (SELECT COUNT(*) FROM friendships WHERE addressee_id = ? AND status = 'pending') AS requests,
       (SELECT COUNT(*) FROM game_invites WHERE to_id = ? AND status = 'pending') AS invites`,
  ).bind(meId, meId).first();
  const requests = row?.requests ?? 0;
  const invites = row?.invites ?? 0;
  // Partida esperando o jogador (entrar, vez dele, revanche) também chama
  // no badge: é assim que quem convidou descobre que a sala foi criada.
  const matches = matchesNeedingAttention(activeMatches ?? await activeMatchesFor(db, meId));
  const unread = await unreadCounts(db, meId);
  return {
    requests, invites, matches, chat: unread.chat, notifications: unread.notifications,
    total: requests + invites + matches + unread.chat + unread.notifications,
  };
}

async function listAll(db, me) {
  const now = Date.now();
  const { results: rels } = await db.prepare(
    `SELECT f.status, f.requester_id, f.addressee_id, f.created_at AS since,
            u.id, u.nickname, u.avatar_id, u.avatar_image, u.avatar_updated_at, u.bio, u.last_seen_at
     FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
     WHERE f.requester_id = ? OR f.addressee_id = ?
     ORDER BY u.nickname COLLATE NOCASE`,
  ).bind(me.id, me.id, me.id).all();
  const friends = [];
  const incoming = [];
  const outgoing = [];
  const blocked = [];
  for (const row of rels || []) {
    const player = { ...publicPlayer(row, now), since: row.since };
    const rel = relationName(row, me.id);
    if (rel === 'friends') friends.push(player);
    else if (rel === 'pending-incoming') incoming.push(player);
    else if (rel === 'pending-outgoing') outgoing.push(player);
    else if (rel === 'blocked-by-me') blocked.push(player);
    // Quem me bloqueou não aparece em lista nenhuma.
  }
  friends.sort((a, b) => Number(b.online) - Number(a.online)
    || a.nickname.localeCompare(b.nickname, 'pt-BR'));

  await expireInvites(db);
  const { results: inviteRows } = await db.prepare(
    `SELECT i.id, i.game_id, i.status, i.created_at, i.expires_at,
            u.id AS pid, u.nickname, u.avatar_id, u.avatar_image, u.avatar_updated_at, u.bio, u.last_seen_at
     FROM game_invites i JOIN users u ON u.id = i.from_id
     WHERE i.to_id = ? AND i.status = 'pending'
     ORDER BY i.created_at DESC`,
  ).bind(me.id).all();
  const invites = (inviteRows || []).map((row) => ({
    id: row.id,
    gameId: row.game_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    from: publicPlayer({ ...row, id: row.pid }, now),
  }));
  const { results: sentRows } = await db.prepare(
    `SELECT i.id, i.game_id, i.status, i.created_at, i.expires_at,
            u.id AS pid, u.nickname, u.avatar_id, u.avatar_image, u.avatar_updated_at, u.bio, u.last_seen_at
     FROM game_invites i JOIN users u ON u.id = i.to_id
     WHERE i.from_id = ? AND i.status = 'pending'
     ORDER BY i.created_at DESC`,
  ).bind(me.id).all();
  const sentInvites = (sentRows || []).map((row) => ({
    id: row.id,
    gameId: row.game_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    to: publicPlayer({ ...row, id: row.pid }, now),
  }));
  const activeMatches = await activeMatchesFor(db, me.id);
  return {
    friends, incoming, outgoing, blocked, invites, sentInvites, activeMatches,
    onlineGames: ONLINE_GAMES,
    counts: await counts(db, me.id, activeMatches),
    onlineWindowMinutes: ONLINE_WINDOW_MS / 60000,
  };
}

async function search(db, me, query) {
  const q = nicknameKey(String(query || '').trim()).slice(0, 40);
  if (q.length < 2) return json(400, { error: 'Busque por pelo menos 2 letras do apelido.' });
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const { results } = await db.prepare(
    `SELECT id, nickname, avatar_id, avatar_image, avatar_updated_at, bio, last_seen_at
     FROM users
     WHERE id <> ? AND nickname_key LIKE ? ESCAPE '\\'
     ORDER BY nickname_key LIMIT 20`,
  ).bind(me.id, like).all();
  const players = [];
  for (const row of results || []) {
    const rel = relationName(await relationBetween(db, me.id, row.id), me.id);
    if (rel === 'blocked-me') continue; // não revela quem me bloqueou
    const player = publicPlayer(row);
    // Presença só pra amigos; na busca, só a relação.
    if (rel !== 'friends') { player.online = false; player.lastSeenAt = null; }
    players.push({ ...player, relation: rel });
  }
  return json(200, { players });
}

async function targetUser(db, me, body) {
  const userId = body?.userId;
  if (typeof userId !== 'string' || !userId) return { error: json(400, { error: 'Jogador inválido.' }) };
  if (userId === me.id) return { error: json(400, { error: 'Você não pode fazer isso consigo mesmo.' }) };
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
  if (!user) return { error: json(404, { error: 'Jogador não encontrado.' }) };
  return { user };
}

export async function handleAmigos(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  const db = env.DB;
  const path = new URL(request.url).pathname;
  const me = await userFromSession(db, request);
  if (!me) return json(401, { error: 'Entre para continuar.' });

  if (request.method === 'GET' && path === '/api/amigos') {
    return json(200, await listAll(db, me));
  }
  if (request.method === 'GET' && path === '/api/amigos/buscar') {
    return search(db, me, new URL(request.url).searchParams.get('q'));
  }
  if (request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json(400, { error: 'Dados inválidos.' });

  if (path === '/api/amigos/presenca') {
    await db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(nowIso(), me.id).run();
    // Notificação nova (ex.: alguém entrou na sua sala) vai no heartbeat
    // e é marcada como lida: o cliente mostra o toast uma vez.
    const notifications = await takeNotifications(db, me.id);
    return json(200, { ok: true, counts: await counts(db, me.id), notifications });
  }

  if (path === '/api/amigos/pedir') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    const existing = await relationBetween(db, me.id, user.id);
    const rel = relationName(existing, me.id);
    if (rel === 'friends') return json(409, { error: 'Vocês já são amigos.' });
    if (rel === 'pending-outgoing') return json(409, { error: 'Pedido já enviado.' });
    if (rel === 'blocked-by-me') return json(409, { error: 'Você bloqueou este jogador. Desbloqueie para pedir amizade.' });
    if (rel === 'blocked-me') return json(403, { error: 'Não foi possível enviar o pedido.' });
    if (rel === 'pending-incoming') {
      // Ele já me pediu: pedir de volta aceita.
      await db.prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
        .bind(nowIso(), existing.id).run();
      return json(200, { ok: true, relation: 'friends' });
    }
    const pending = await db.prepare(
      "SELECT COUNT(*) AS total FROM friendships WHERE requester_id = ? AND status = 'pending'",
    ).bind(me.id).first();
    if ((pending?.total ?? 0) >= MAX_OUTGOING_PENDING) {
      return json(429, { error: 'Muitos pedidos pendentes. Aguarde respostas.' });
    }
    const now = nowIso();
    await db.prepare(
      `INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
    ).bind(crypto.randomUUID(), me.id, user.id, now, now).run();
    return json(201, { ok: true, relation: 'pending-outgoing' });
  }

  if (path === '/api/amigos/responder') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    if (typeof body.accept !== 'boolean') return json(400, { error: 'Dados inválidos.' });
    const existing = await relationBetween(db, me.id, user.id);
    if (relationName(existing, me.id) !== 'pending-incoming') {
      return json(404, { error: 'Pedido não encontrado.' });
    }
    if (body.accept) {
      await db.prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
        .bind(nowIso(), existing.id).run();
      return json(200, { ok: true, relation: 'friends' });
    }
    await db.prepare('DELETE FROM friendships WHERE id = ?').bind(existing.id).run();
    return json(200, { ok: true, relation: 'none' });
  }

  if (path === '/api/amigos/remover') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    const existing = await relationBetween(db, me.id, user.id);
    const rel = relationName(existing, me.id);
    if (!existing || rel === 'blocked-me') return json(404, { error: 'Amizade não encontrada.' });
    if (rel === 'blocked-by-me') return json(409, { error: 'Jogador bloqueado: use desbloquear.' });
    await db.prepare('DELETE FROM friendships WHERE id = ?').bind(existing.id).run();
    return json(200, { ok: true, relation: 'none' });
  }

  if (path === '/api/amigos/bloquear') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    const existing = await relationBetween(db, me.id, user.id);
    const rel = relationName(existing, me.id);
    if (rel === 'blocked-by-me') return json(200, { ok: true, relation: rel });
    if (rel === 'blocked-me') return json(403, { error: 'Não foi possível bloquear.' });
    const now = nowIso();
    if (existing) await db.prepare('DELETE FROM friendships WHERE id = ?').bind(existing.id).run();
    await db.prepare(
      `INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'blocked', ?, ?)`,
    ).bind(crypto.randomUUID(), me.id, user.id, now, now).run();
    // Convites pendentes entre os dois morrem com o bloqueio.
    await db.prepare(
      `UPDATE game_invites SET status = 'expired'
       WHERE status = 'pending' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))`,
    ).bind(me.id, user.id, user.id, me.id).run();
    // Partida online ativa entre os dois é cancelada, sem vencedor:
    // bloquear encerra o contato também na sala.
    await db.prepare(
      `UPDATE matches
       SET status = 'finished', winner = NULL, updated_at = ?,
           state = json_set(state, '$.result', 'cancelled',
                            '$.rematch.x', json('false'), '$.rematch.o', json('false'))
       WHERE status IN ('waiting', 'playing')
         AND ((player_x = ? AND player_o = ?) OR (player_x = ? AND player_o = ?))`,
    ).bind(nowIso(), me.id, user.id, user.id, me.id).run();
    return json(200, { ok: true, relation: 'blocked-by-me' });
  }

  if (path === '/api/amigos/desbloquear') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    const existing = await relationBetween(db, me.id, user.id);
    if (relationName(existing, me.id) !== 'blocked-by-me') {
      return json(404, { error: 'Bloqueio não encontrado.' });
    }
    await db.prepare('DELETE FROM friendships WHERE id = ?').bind(existing.id).run();
    return json(200, { ok: true, relation: 'none' });
  }

  if (path === '/api/amigos/convite') {
    const { user, error } = await targetUser(db, me, body);
    if (error) return error;
    if (!INVITE_GAMES.includes(body.gameId)) return json(400, { error: 'Jogo inválido.' });
    if (relationName(await relationBetween(db, me.id, user.id), me.id) !== 'friends') {
      return json(403, { error: 'Convite só para amigos.' });
    }
    await expireInvites(db);
    const duplicate = await db.prepare(
      "SELECT id FROM game_invites WHERE from_id = ? AND to_id = ? AND status = 'pending'",
    ).bind(me.id, user.id).first();
    if (duplicate) return json(409, { error: 'Já há um convite pendente para este amigo.' });
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const sent = await db.prepare(
      'SELECT COUNT(*) AS total FROM game_invites WHERE from_id = ? AND created_at >= ?',
    ).bind(me.id, hourAgo).first();
    if ((sent?.total ?? 0) >= MAX_INVITES_PER_HOUR) {
      return json(429, { error: 'Muitos convites seguidos. Aguarde um pouco.' });
    }
    const now = new Date();
    const invite = {
      id: crypto.randomUUID(),
      gameId: body.gameId,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString(),
    };
    await db.prepare(
      `INSERT INTO game_invites (id, from_id, to_id, game_id, status, created_at, expires_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
    ).bind(invite.id, me.id, user.id, invite.gameId, invite.createdAt, invite.expiresAt).run();
    return json(201, { ok: true, invite });
  }

  if (path === '/api/amigos/convite/responder') {
    if (typeof body.inviteId !== 'string' || typeof body.accept !== 'boolean') {
      return json(400, { error: 'Dados inválidos.' });
    }
    await expireInvites(db);
    const invite = await db.prepare(
      "SELECT * FROM game_invites WHERE id = ? AND to_id = ? AND status = 'pending'",
    ).bind(body.inviteId, me.id).first();
    if (!invite) return json(404, { error: 'Convite não encontrado ou expirado.' });
    const status = body.accept ? 'accepted' : 'declined';
    const updated = await db.prepare(
      "UPDATE game_invites SET status = ?, responded_at = ? WHERE id = ? AND status = 'pending'",
    ).bind(status, nowIso(), invite.id).run();
    if ((updated?.meta?.changes ?? updated?.changes ?? 1) !== 1) {
      return json(404, { error: 'Convite não encontrado ou expirado.' });
    }
    // Jogo online: aceitar cria a sala (quem convidou = X, convidado = O).
    // Outro jogo: sem sala ainda, o cliente abre o jogo solo e diz isso.
    const matchId = body.accept ? await createMatchFromInvite(db, invite) : null;
    return json(200, {
      ok: true, status, gameId: invite.game_id,
      online: Boolean(matchId), matchId,
    });
  }

  return json(404, { error: 'Não encontrado.' });
}
