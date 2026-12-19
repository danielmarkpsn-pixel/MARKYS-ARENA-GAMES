// MARKYS ARENA GAMES — chat da sala e chat entre amigos.
// Servidor manda: sala só pros dois participantes da partida; direto só
// entre amigos aceitos (bloqueio encerra). Polling declarado no cliente,
// sem fingir socket. Mensagem curta, sem HTML.
import {
  json, sameOrigin, readJsonBody, userFromSession,
  normalizeAvatarId, avatarFields,
} from './auth.js';

const MAX_BODY = 500;
const PAGE = 60;
const nowIso = () => new Date().toISOString();

export function normalizeChatBody(value) {
  if (typeof value !== 'string') return null;
  const body = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ');
  return body.length >= 1 && body.length <= MAX_BODY ? body : null;
}

function publicMessage(row, meId) {
  return {
    id: row.id,
    body: row.body,
    mine: row.sender_id === meId,
    sender: {
      id: row.sender_id,
      nickname: row.sender_nickname,
      avatarId: normalizeAvatarId(row.sender_avatar),
      ...avatarFields({
        avatar_image: row.sender_avatar_image,
        avatar_updated_at: row.sender_avatar_updated,
      }),
    },
    createdAt: row.created_at,
  };
}
const MSG_SELECT = `SELECT c.*, u.nickname AS sender_nickname,
       u.avatar_id AS sender_avatar, u.avatar_image AS sender_avatar_image,
       u.avatar_updated_at AS sender_avatar_updated
  FROM chat_messages c JOIN users u ON u.id = c.sender_id`;

async function listMessages(db, where, params, meId) {
  const { results } = await db.prepare(
    `${MSG_SELECT} WHERE ${where} ORDER BY c.created_at DESC, c.id DESC LIMIT ${PAGE}`,
  ).bind(...params).all();
  return (results || []).reverse().map((row) => publicMessage(row, meId));
}

async function areFriends(db, a, b) {
  const row = await db.prepare(
    `SELECT status FROM friendships
     WHERE (requester_id = ? AND addressee_id = ?)
        OR (requester_id = ? AND addressee_id = ?)`,
  ).bind(a, b, b, a).first();
  return row?.status === 'accepted';
}

export async function handleChat(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  const db = env.DB;
  const path = new URL(request.url).pathname;
  const me = await userFromSession(db, request);
  if (!me) return json(401, { error: 'Entre para continuar.' });

  const sala = path.match(/^\/api\/chat\/sala\/([^/]+)$/);
  const amigo = path.match(/^\/api\/chat\/amigo\/([^/]+)$/);
  if (!sala && !amigo) return json(404, { error: 'Não encontrado.' });

  let where; let params; let insert;
  if (sala) {
    const matchId = decodeURIComponent(sala[1]);
    const match = await db.prepare(
      'SELECT id, player_x, player_o FROM matches WHERE id = ?',
    ).bind(matchId).first();
    // Terceiro não descobre nem que a sala existe.
    if (!match || (match.player_x !== me.id && match.player_o !== me.id)) {
      return json(404, { error: 'Sala não encontrada.' });
    }
    where = "c.kind = 'match' AND c.match_id = ?";
    params = [matchId];
    insert = (body) => db.prepare(
      `INSERT INTO chat_messages (id, kind, match_id, sender_id, recipient_id, body, created_at)
       VALUES (?, 'match', ?, ?, NULL, ?, ?)`,
    ).bind(crypto.randomUUID(), matchId, me.id, body, nowIso()).run();
  } else {
    const otherId = decodeURIComponent(amigo[1]);
    if (otherId === me.id) return json(400, { error: 'Chat consigo mesmo não.' });
    const other = await db.prepare('SELECT id FROM users WHERE id = ?').bind(otherId).first();
    if (!other || !(await areFriends(db, me.id, otherId))) {
      return json(403, { error: 'Chat direto só entre amigos.' });
    }
    where = `c.kind = 'friend'
      AND ((c.sender_id = ? AND c.recipient_id = ?)
        OR (c.sender_id = ? AND c.recipient_id = ?))`;
    params = [me.id, otherId, otherId, me.id];
    insert = (body) => db.prepare(
      `INSERT INTO chat_messages (id, kind, match_id, sender_id, recipient_id, body, created_at)
       VALUES (?, 'friend', NULL, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), me.id, otherId, body, nowIso()).run();
    if (request.method === 'GET') {
      // Abrir a conversa marca as recebidas como lidas.
      await db.prepare(
        `UPDATE chat_messages SET read_at = ?
         WHERE kind = 'friend' AND sender_id = ? AND recipient_id = ? AND read_at IS NULL`,
      ).bind(nowIso(), otherId, me.id).run();
    }
  }

  if (request.method === 'GET') {
    return json(200, { messages: await listMessages(db, where, params, me.id) });
  }
  if (request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const data = await readJsonBody(request);
  const body = normalizeChatBody(data?.body);
  if (!body) return json(400, { error: `Mensagem de 1 a ${MAX_BODY} caracteres.` });
  // Anti-spam simples: no máximo 20 mensagens por minuto por jogador.
  const recent = await db.prepare(
    'SELECT COUNT(*) AS total FROM chat_messages WHERE sender_id = ? AND created_at >= ?',
  ).bind(me.id, new Date(Date.now() - 60_000).toISOString()).first();
  if ((recent?.total ?? 0) >= 20) {
    return json(429, { error: 'Muitas mensagens seguidas. Aguarde um pouco.' });
  }
  await insert(body);
  return json(201, { messages: await listMessages(db, where, params, me.id) });
}

// Não lidas (chat direto) + notificações pendentes, pro badge.
export async function unreadCounts(db, meId) {
  try {
    const row = await db.prepare(
      `SELECT
         (SELECT COUNT(*) FROM chat_messages
           WHERE kind = 'friend' AND recipient_id = ? AND read_at IS NULL) AS chat,
         (SELECT COUNT(*) FROM notifications
           WHERE user_id = ? AND read_at IS NULL) AS notifications`,
    ).bind(meId, meId).first();
    return { chat: row?.chat ?? 0, notifications: row?.notifications ?? 0 };
  } catch { return { chat: 0, notifications: 0 }; } // migração 0007 pendente
}

// Notificações novas pro toast: devolve e marca como lidas.
export async function takeNotifications(db, meId) {
  try {
    const { results } = await db.prepare(
      `SELECT id, kind, message, match_id, created_at FROM notifications
       WHERE user_id = ? AND read_at IS NULL ORDER BY created_at ASC LIMIT 5`,
    ).bind(meId).all();
    const list = results || [];
    if (list.length) {
      await db.prepare(
        `UPDATE notifications SET read_at = ?
         WHERE user_id = ? AND read_at IS NULL AND id IN (${list.map(() => '?').join(',')})`,
      ).bind(nowIso(), meId, ...list.map((n) => n.id)).run();
    }
    return list.map((n) => ({
      id: n.id, kind: n.kind, message: n.message,
      matchId: n.match_id ?? null, createdAt: n.created_at,
    }));
  } catch { return []; }
}

export async function notifyUser(db, userId, kind, message, matchId = null) {
  try {
    await db.prepare(
      `INSERT INTO notifications (id, user_id, kind, message, match_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), userId, kind, message, matchId, nowIso()).run();
  } catch { /* migração 0007 pendente: sala não quebra */ }
}
