// MARKYS ARENA GAMES — Arena Online: os 10 Jogos Clássicos entre amigos.
// Tabela matches, sala, polling e revanche são o framework comum; as
// regras de cada jogo vivem em worker/games/<id>.js.
//
// Servidor manda no estado: o cliente manda só a jogada ({move}), nunca o
// tabuleiro. Cada jogo registra em GAMES: estado inicial, validação da
// jogada e a visão que cada lado pode ver (view) — jogo com informação
// escondida (Dominó, Batalha Naval, 21) projeta a visão por jogador aqui,
// nunca manda a mão/frota do oponente.
// Sincronização por polling (~1,5s na sala), sem fingir socket. Presença
// é users.last_seen_at (janela de 3 min, igual a Amigos).
// Só participantes veem/jogam; terceiro recebe 404 genérico, como se a
// partida não existisse. Nunca expõe e-mail, senha ou token de ninguém.
import { json, sameOrigin, readJsonBody, userFromSession, normalizeAvatarId, avatarFields } from './auth.js';
import { notifyUser } from './chat.js';

import { game as damas } from './games/damas.js';
import { game as xadrez } from './games/xadrez.js';
import { game as domino } from './games/domino.js';
import { game as naval } from './games/naval.js';
import { game as vinteum } from './games/vinteum.js';
import { game as sinuca } from './games/sinuca.js';
import { game as snake } from './games/snake.js';
import { game as tetris } from './games/tetris.js';
import { game as galaga } from './games/galaga.js';

export const ONLINE_GAMES = ['velha', 'damas', 'xadrez', 'domino', 'naval',
  'vinteum', 'sinuca', 'snake', 'tetris', 'galaga'];
const ONLINE_WINDOW_MS = 3 * 60 * 1000;
const PRESENCE_TOUCH_MS = 15 * 1000;

const nowIso = () => new Date().toISOString();
const otherSide = (side) => (side === 'x' ? 'o' : 'x');
const sideOf = (match, userId) =>
  match.player_x === userId ? 'x' : match.player_o === userId ? 'o' : null;
const playerIdOf = (match, side) => (side === 'x' ? match.player_x : match.player_o);

class MoveError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ---------- regras por jogo (validação só no servidor) ----------
const VELHA_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const GAMES = {
  velha: {
    initialState() {
      return { board: Array(9).fill(null), line: null };
    },
    // move: {cell: 0..8}. Devolve {state, finished, winnerSide, result}.
    applyMove(state, side, move) {
      const cell = move?.cell;
      if (!Number.isInteger(cell) || cell < 0 || cell > 8) {
        throw new MoveError(400, 'Jogada inválida.');
      }
      const board = Array.isArray(state.board) && state.board.length === 9
        ? [...state.board] : Array(9).fill(null);
      if (board[cell]) throw new MoveError(409, 'Casa já ocupada.');
      board[cell] = side.toUpperCase();
      const line = VELHA_LINES.find(([a, b, c]) =>
        board[a] && board[a] === board[b] && board[a] === board[c]) ?? null;
      if (line) {
        return { state: { board, line }, finished: true, winnerSide: side, result: 'win' };
      }
      if (board.every(Boolean)) {
        return { state: { board, line: null }, finished: true, winnerSide: null, result: 'draw' };
      }
      return { state: { board, line: null }, finished: false, winnerSide: null, result: null };
    },
    // Velha não tem informação escondida: os dois veem o mesmo tabuleiro.
    view(state) {
      return { board: state.board, line: state.line ?? null };
    },
  },
  damas, xadrez, domino, naval, vinteum, sinuca, snake, tetris, galaga,
};

// Contexto do servidor pros jogos: relógio e sorteio criptográfico.
// Sorteio (monte, baralho, semente) nunca vem do cliente.
function gameCtx() {
  return {
    now: Date.now(),
    random() {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    },
  };
}

// Estado completo gravado: parte do jogo + parte da sala (entered/rematch/
// dismissed/result/round), comum a todos os jogos de turno.
function freshState(game) {
  return {
    ...GAMES[game].initialState(gameCtx()),
    result: null, // win | draw | resigned | left | cancelled
    resignedBy: null,
    entered: { x: false, o: false },
    rematch: { x: false, o: false },
    dismissed: { x: false, o: false },
    round: 1,
  };
}
function parseState(match) {
  try {
    const state = JSON.parse(match.state);
    if (state && typeof state === 'object') return { ...freshState(match.game), ...state };
  } catch { /* estado corrompido não derruba a sala */ }
  return freshState(match.game);
}

function publicPlayer(row, now = Date.now()) {
  return {
    id: row.id,
    nickname: row.nickname,
    avatarId: normalizeAvatarId(row.avatar_id),
    ...avatarFields(row),
    online: Boolean(row.last_seen_at) && now - Date.parse(row.last_seen_at) <= ONLINE_WINDOW_MS,
    lastSeenAt: row.last_seen_at ?? null,
  };
}

async function loadMatch(db, matchId) {
  if (typeof matchId !== 'string' || !matchId || matchId.length > 80) return null;
  return db.prepare(
    `SELECT m.*,
            ux.nickname AS x_nickname, ux.avatar_id AS x_avatar,
            ux.avatar_image AS x_avatar_image, ux.avatar_updated_at AS x_avatar_updated,
            ux.last_seen_at AS x_seen,
            uo.nickname AS o_nickname, uo.avatar_id AS o_avatar,
            uo.avatar_image AS o_avatar_image, uo.avatar_updated_at AS o_avatar_updated,
            uo.last_seen_at AS o_seen
     FROM matches m
     JOIN users ux ON ux.id = m.player_x
     JOIN users uo ON uo.id = m.player_o
     WHERE m.id = ?`,
  ).bind(matchId).first();
}

function matchDetail(match, meId) {
  const state = parseState(match);
  const side = sideOf(match, meId);
  const now = Date.now();
  return {
    id: match.id,
    game: match.game,
    status: match.status,
    turn: match.turn,
    mySide: side,
    myTurn: match.status === 'playing' && (Boolean(GAMES[match.game]?.simultaneous) || match.turn === side),
    winnerId: match.winner ?? null,
    winnerSide: match.winner ? sideOf(match, match.winner) : null,
    result: state.result,
    resignedBy: state.resignedBy,
    round: state.round,
    entered: state.entered,
    rematch: state.rematch,
    state: GAMES[match.game].view(state, side),
    players: {
      x: publicPlayer({
        id: match.player_x, nickname: match.x_nickname, avatar_id: match.x_avatar,
        avatar_image: match.x_avatar_image, avatar_updated_at: match.x_avatar_updated,
        last_seen_at: match.x_seen,
      }, now),
      o: publicPlayer({
        id: match.player_o, nickname: match.o_nickname, avatar_id: match.o_avatar,
        avatar_image: match.o_avatar_image, avatar_updated_at: match.o_avatar_updated,
        last_seen_at: match.o_seen,
      }, now),
    },
    serverNow: now,
    createdAt: match.created_at,
    updatedAt: match.updated_at,
    lastMoveAt: match.last_move_at ?? null,
  };
}

function matchSummary(match, meId) {
  const detail = matchDetail(match, meId);
  const opponentSide = otherSide(detail.mySide);
  return {
    id: detail.id,
    game: detail.game,
    status: detail.status,
    turn: detail.turn,
    mySide: detail.mySide,
    myTurn: detail.myTurn,
    result: detail.result,
    round: detail.round,
    enteredByMe: Boolean(detail.entered[detail.mySide]),
    rematchRequestedByOpponent: detail.status === 'finished'
      && Boolean(detail.rematch[opponentSide]) && !detail.rematch[detail.mySide],
    rematchRequestedByMe: detail.status === 'finished' && Boolean(detail.rematch[detail.mySide]),
    opponent: detail.players[opponentSide],
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    lastMoveAt: detail.lastMoveAt,
  };
}

// Partidas que pedem atenção: aguardando/jogando + encerrada com revanche
// pendente (minha ou do oponente), até eu sair dela (dismissed).
export async function activeMatchesFor(db, meId) {
  const { results } = await db.prepare(
    `SELECT m.*,
            ux.nickname AS x_nickname, ux.avatar_id AS x_avatar,
            ux.avatar_image AS x_avatar_image, ux.avatar_updated_at AS x_avatar_updated,
            ux.last_seen_at AS x_seen,
            uo.nickname AS o_nickname, uo.avatar_id AS o_avatar,
            uo.avatar_image AS o_avatar_image, uo.avatar_updated_at AS o_avatar_updated,
            uo.last_seen_at AS o_seen
     FROM matches m
     JOIN users ux ON ux.id = m.player_x
     JOIN users uo ON uo.id = m.player_o
     WHERE m.player_x = ? OR m.player_o = ?
     ORDER BY m.updated_at DESC
     LIMIT 50`,
  ).bind(meId, meId).all();
  return (results || [])
    .filter((match) => {
      const state = parseState(match);
      const side = sideOf(match, meId);
      if (match.status !== 'finished') return true;
      if (state.dismissed[side]) return false;
      return Boolean(state.rematch.x || state.rematch.o);
    })
    .map((match) => matchSummary(match, meId));
}

// Quantas partidas chamam o jogador agora (badge): esperando ele entrar,
// vez dele, ou revanche pedida pelo oponente.
export function matchesNeedingAttention(matches) {
  return matches.filter((m) =>
    (m.status === 'waiting' && !m.enteredByMe)
    || m.myTurn
    || m.rematchRequestedByOpponent).length;
}

// Convite aceito de jogo online cria a sala: quem convidou é X e abre,
// convidado é O e já entra (aceitar leva direto pra sala). Fica 'waiting'
// até o X entrar também. invite_id UNIQUE: um convite, no máximo uma sala.
export async function createMatchFromInvite(db, invite) {
  if (!ONLINE_GAMES.includes(invite.game_id)) return null;
  const existing = await db.prepare('SELECT id FROM matches WHERE invite_id = ?')
    .bind(invite.id).first();
  if (existing) return existing.id;
  const state = freshState(invite.game_id);
  state.entered.o = true;
  const firstTurn = GAMES[invite.game_id].initialTurn?.(state) === 'o' ? 'o' : 'x';
  const now = nowIso();
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO matches (id, game, player_x, player_o, state, turn, status, winner,
                          invite_id, created_at, updated_at, last_move_at)
     VALUES (?, ?, ?, ?, ?, ?, 'waiting', NULL, ?, ?, ?, NULL)`,
  ).bind(id, invite.game_id, invite.from_id, invite.to_id,
    JSON.stringify(state), firstTurn, invite.id, now, now).run();
  return id;
}

// Atualização com trava otimista: só grava se ninguém mexeu na partida
// desde a leitura (updated_at). Corrida vira 409, nunca jogada dupla.
async function saveMatch(db, match, patch) {
  // updated_at sempre avança, mesmo em operações no mesmo milissegundo.
  const now = new Date(Math.max(Date.now(), Date.parse(match.updated_at) + 1)).toISOString();
  const sets = [];
  const params = [];
  for (const [column, value] of Object.entries(patch)) {
    sets.push(`${column} = ?`);
    params.push(value);
  }
  sets.push('updated_at = ?');
  params.push(now, match.id, match.updated_at);
  const result = await db.prepare(
    `UPDATE matches SET ${sets.join(', ')} WHERE id = ? AND updated_at = ?`,
  ).bind(...params).run();
  const changes = result?.meta?.changes ?? result?.changes ?? 1;
  return changes === 1 ? now : null;
}

async function touchPresence(db, me) {
  const last = me.last_seen_at ? Date.parse(me.last_seen_at) : 0;
  if (Date.now() - last < PRESENCE_TOUCH_MS) return;
  await db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?')
    .bind(nowIso(), me.id).run();
}

const notFound = () => json(404, { error: 'Partida não encontrada.' });
const conflict = (message) => json(409, { error: message });


// Pontos provisórios do ranking: vitória 100, empate 40, derrota 10.
// Registra cada rodada encerrada uma única vez (UNIQUE match+round);
// revanche recomeça a sala sem apagar o resultado anterior.
export const RANKING_POINTS = { win: 100, draw: 40, loss: 10 };
async function recordResult(db, match, state, winnerId, result) {
  if (!result || result === 'cancelled') return;
  const points = (id) => winnerId === null ? RANKING_POINTS.draw
    : winnerId === id ? RANKING_POINTS.win : RANKING_POINTS.loss;
  try {
    await db.prepare(
      `INSERT OR IGNORE INTO match_results
         (id, match_id, round, game, player_x, player_o, winner_id, result, points_x, points_o, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), match.id, state.round || 1, match.game,
      match.player_x, match.player_o, winnerId, result,
      points(match.player_x), points(match.player_o), nowIso()).run();
  } catch { /* migração 0006 ainda não aplicada: partida não quebra */ }
}

// ---------- salas públicas (amigo ou não) ----------
const ROOM_TTL_MS = 30 * 60 * 1000;
async function expireRooms(db) {
  try {
    await db.prepare(
      "UPDATE public_rooms SET status = 'closed', updated_at = ? WHERE status = 'open' AND created_at < ?",
    ).bind(nowIso(), new Date(Date.now() - ROOM_TTL_MS).toISOString()).run();
  } catch { /* migração 0006 ainda não aplicada */ }
}
function roomSummary(row, meId, now = Date.now()) {
  return {
    id: row.id, game: row.game, status: row.status,
    mine: row.host_id === meId,
    host: publicPlayer({
      id: row.host_id, nickname: row.host_nickname, avatar_id: row.host_avatar,
      avatar_image: row.host_avatar_image, avatar_updated_at: row.host_avatar_updated,
      last_seen_at: row.host_seen,
    }, now),
    matchId: row.match_id ?? null,
    createdAt: row.created_at,
  };
}
const ROOM_SELECT = `SELECT r.*, u.nickname AS host_nickname, u.avatar_id AS host_avatar,
       u.avatar_image AS host_avatar_image, u.avatar_updated_at AS host_avatar_updated,
       u.last_seen_at AS host_seen
  FROM public_rooms r JOIN users u ON u.id = r.host_id`;

async function handleSalas(request, env, me, path) {
  const db = env.DB;
  await expireRooms(db);
  if (request.method === 'GET' && path === '/api/online/salas') {
    try {
      const { results } = await db.prepare(
        `${ROOM_SELECT} WHERE r.status = 'open' OR (r.host_id = ? AND r.status = 'playing')
         ORDER BY r.created_at DESC LIMIT 50`,
      ).bind(me.id).all();
      return json(200, { rooms: (results || []).map((row) => roomSummary(row, me.id)) });
    } catch {
      return json(503, { error: 'Salas em configuração.' });
    }
  }
  if (request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json(400, { error: 'Dados inválidos.' });
  await touchPresence(db, me);

  if (path === '/api/online/salas') {
    if (!ONLINE_GAMES.includes(body.game)) return json(400, { error: 'Jogo inválido.' });
    const existing = await db.prepare(
      "SELECT id FROM public_rooms WHERE host_id = ? AND status = 'open'",
    ).bind(me.id).first();
    if (existing) return conflict('Você já tem uma sala aberta. Feche ela antes de criar outra.');
    const now = nowIso();
    const id = crypto.randomUUID();
    await db.prepare(
      `INSERT INTO public_rooms (id, game, host_id, guest_id, match_id, status, created_at, updated_at)
       VALUES (?, ?, ?, NULL, NULL, 'open', ?, ?)`,
    ).bind(id, body.game, me.id, now, now).run();
    const row = await db.prepare(`${ROOM_SELECT} WHERE r.id = ?`).bind(id).first();
    return json(201, { room: roomSummary(row, me.id) });
  }

  const found = path.match(/^\/api\/online\/salas\/([^/]+)\/(entrar|fechar)$/);
  if (!found) return json(404, { error: 'Não encontrado.' });
  const roomId = decodeURIComponent(found[1]);
  const room = await db.prepare('SELECT * FROM public_rooms WHERE id = ?').bind(roomId).first();
  if (!room) return json(404, { error: 'Sala não encontrada.' });

  if (found[2] === 'fechar') {
    if (room.host_id !== me.id) return json(403, { error: 'Só o dono fecha a sala.' });
    if (room.status === 'open') {
      await db.prepare("UPDATE public_rooms SET status = 'closed', updated_at = ? WHERE id = ?")
        .bind(nowIso(), room.id).run();
    }
    return json(200, { ok: true });
  }

  // entrar: qualquer jogador logado, amigo ou não (bloqueio continua valendo)
  if (room.host_id === me.id) return conflict('Esta sala é sua. Aguarde um jogador entrar.');
  if (room.status !== 'open') return conflict('Esta sala já começou ou fechou.');
  const blocked = await db.prepare(
    `SELECT id FROM friendships WHERE status = 'blocked'
       AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))`,
  ).bind(room.host_id, me.id, me.id, room.host_id).first();
  if (blocked) return json(404, { error: 'Sala não encontrada.' });
  const state = freshState(room.game);
  state.entered = { x: true, o: true };
  const matchId = crypto.randomUUID();
  const now = nowIso();
  await db.prepare(
    `INSERT INTO matches (id, game, player_x, player_o, state, turn, status, winner,
                          invite_id, created_at, updated_at, last_move_at)
     VALUES (?, ?, ?, ?, ?, ?, 'playing', NULL, NULL, ?, ?, NULL)`,
  ).bind(matchId, room.game, room.host_id, me.id, JSON.stringify(state),
    GAMES[room.game].initialTurn?.(state) === 'o' ? 'o' : 'x', now, now).run();
  const claimed = await db.prepare(
    "UPDATE public_rooms SET status = 'playing', guest_id = ?, match_id = ?, updated_at = ? WHERE id = ? AND status = 'open'",
  ).bind(me.id, matchId, now, room.id).run();
  if ((claimed?.meta?.changes ?? 0) !== 1) {
    await db.prepare('DELETE FROM matches WHERE id = ?').bind(matchId).run();
    return conflict('Esta sala já começou ou fechou.');
  }
  // Dono é avisado onde estiver no site (toast no heartbeat + badge).
  await notifyUser(db, room.host_id, 'sala-entrou',
    `${me.nickname} entrou na sua sala!`, matchId);
  return json(200, { matchId });
}

export async function handleOnline(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  const db = env.DB;
  const path = new URL(request.url).pathname;
  const me = await userFromSession(db, request);
  if (!me) return json(401, { error: 'Entre para continuar.' });

  if (path === '/api/online/salas' || path.startsWith('/api/online/salas/')) {
    return handleSalas(request, env, me, path);
  }
  if (request.method === 'GET' && path === '/api/online/partidas') {
    return json(200, { matches: await activeMatchesFor(db, me.id) });
  }

  const found = path.match(/^\/api\/online\/partidas\/([^/]+)(\/(entrar|jogada|desistir|revanche|sair))?$/);
  if (!found) return json(404, { error: 'Não encontrado.' });
  const matchId = decodeURIComponent(found[1]);
  const action = found[3] ?? null;

  const match = await loadMatch(db, matchId);
  const side = match ? sideOf(match, me.id) : null;
  // Terceiro não descobre nem que a partida existe.
  if (!match || !side) return notFound();
  const state = parseState(match);

  if (request.method === 'GET' && !action) {
    // Polling da sala também é presença: o oponente vê que estou aqui.
    await touchPresence(db, me);
    // Jogo com relógio (arcade) pode encerrar por timeout no polling.
    const tick = GAMES[match.game].tick;
    if (tick && match.status === 'playing') {
      const outcome = tick(state, gameCtx());
      if (outcome?.finished) {
        const savedTick = await saveMatch(db, match, {
          state: JSON.stringify({
            ...state, ...outcome.state, result: outcome.result,
            rematch: { x: false, o: false },
          }),
          status: 'finished',
          winner: outcome.winnerSide ? playerIdOf(match, outcome.winnerSide) : null,
        });
        if (savedTick) {
          await recordResult(db, match, state,
            outcome.winnerSide ? playerIdOf(match, outcome.winnerSide) : null, outcome.result);
        }
      }
    }
    const fresh = await loadMatch(db, matchId);
    return json(200, { match: matchDetail(fresh, me.id) });
  }
  if (request.method !== 'POST' || !action) return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json(400, { error: 'Dados inválidos.' });
  await touchPresence(db, me);

  if (action === 'entrar') {
    // Reconectar é entrar de novo: idempotente. Os dois dentro, começa.
    const wasEntered = state.entered[side];
    const wasDismissed = state.dismissed[side];
    state.entered[side] = true;
    state.dismissed[side] = false;
    const status = match.status === 'waiting' && state.entered.x && state.entered.o
      ? 'playing' : match.status;
    if (status !== match.status || !wasEntered || wasDismissed) {
      const saved = await saveMatch(db, match, { state: JSON.stringify(state), status });
      if (!saved) {
        const fresh = await loadMatch(db, matchId);
        return json(200, { match: matchDetail(fresh, me.id) });
      }
    }
    const fresh = await loadMatch(db, matchId);
    return json(200, { match: matchDetail(fresh, me.id) });
  }

  if (action === 'jogada') {
    if (match.status !== 'playing') return conflict('A partida não está em andamento.');
    if (!GAMES[match.game].simultaneous && match.turn !== side) {
      return conflict('Não é a sua vez.');
    }
    let outcome;
    try {
      outcome = GAMES[match.game].applyMove(state, side, body.move, gameCtx());
    } catch (error) {
      if (error && Number.isInteger(error.status)) {
        return json(error.status, { error: error.message });
      }
      throw error;
    }
    const nextState = {
      ...state, ...outcome.state,
      result: outcome.result,
      rematch: { x: false, o: false },
    };
    const saved = await saveMatch(db, match, {
      state: JSON.stringify(nextState),
      turn: outcome.nextTurn === 'x' || outcome.nextTurn === 'o'
        ? outcome.nextTurn : otherSide(side),
      status: outcome.finished ? 'finished' : 'playing',
      winner: outcome.winnerSide ? playerIdOf(match, outcome.winnerSide) : null,
      last_move_at: nowIso(),
    });
    if (!saved) return conflict('A partida mudou. Atualize e tente de novo.');
    if (outcome.finished) {
      await recordResult(db, match, state,
        outcome.winnerSide ? playerIdOf(match, outcome.winnerSide) : null, outcome.result);
    }
    const fresh = await loadMatch(db, matchId);
    return json(200, { match: matchDetail(fresh, me.id) });
  }

  if (action === 'desistir' || action === 'sair') {
    if (match.status === 'finished') {
      if (action === 'desistir') return conflict('A partida já terminou.');
      // Sair de partida encerrada: dispensa a revanche e some da minha lista.
      state.rematch[side] = false;
      state.dismissed[side] = true;
      await saveMatch(db, match, { state: JSON.stringify(state) });
      const fresh = await loadMatch(db, matchId);
      return json(200, { match: matchDetail(fresh, me.id) });
    }
    if (match.status === 'waiting') {
      // Ninguém jogou ainda: desistir/sair cancela, sem vencedor.
      state.result = 'cancelled';
      state.rematch = { x: false, o: false };
      const saved = await saveMatch(db, match, {
        state: JSON.stringify(state), status: 'finished', winner: null,
      });
      if (!saved) return conflict('A partida mudou. Atualize e tente de novo.');
      const fresh = await loadMatch(db, matchId);
      return json(200, { match: matchDetail(fresh, me.id) });
    }
    // Jogando: desistir e sair abandonando dão a vitória ao oponente.
    // (Voltar pra navegação sem encerrar é só sair da tela, sem chamar isto.)
    state.result = action === 'desistir' ? 'resigned' : 'left';
    state.resignedBy = side;
    state.rematch = { x: false, o: false };
    const saved = await saveMatch(db, match, {
      state: JSON.stringify(state),
      status: 'finished',
      winner: playerIdOf(match, otherSide(side)),
    });
    if (!saved) return conflict('A partida mudou. Atualize e tente de novo.');
    await recordResult(db, match, state, playerIdOf(match, otherSide(side)), state.result);
    const fresh = await loadMatch(db, matchId);
    return json(200, { match: matchDetail(fresh, me.id) });
  }

  if (action === 'revanche') {
    if (match.status !== 'finished') return conflict('A revanche é depois do fim da partida.');
    if (state.result === 'cancelled') return conflict('Partida cancelada não tem revanche. Convide de novo.');
    state.rematch[side] = true;
    state.dismissed[side] = false;
    if (state.rematch.x && state.rematch.o) {
      // Os dois aceitaram: troca os lados e recomeça na mesma sala.
      // Quem era O vira X e abre a nova rodada.
      const next = freshState(match.game);
      next.entered = { x: true, o: true };
      next.round = (state.round || 1) + 1;
      const saved = await saveMatch(db, match, {
        player_x: match.player_o,
        player_o: match.player_x,
        state: JSON.stringify(next),
        turn: GAMES[match.game].initialTurn?.(next) === 'o' ? 'o' : 'x',
        status: 'playing',
        winner: null,
        last_move_at: null,
      });
      if (!saved) return conflict('A partida mudou. Atualize e tente de novo.');
    } else {
      const saved = await saveMatch(db, match, { state: JSON.stringify(state) });
      if (!saved) return conflict('A partida mudou. Atualize e tente de novo.');
    }
    const fresh = await loadMatch(db, matchId);
    return json(200, { match: matchDetail(fresh, me.id) });
  }

  return json(404, { error: 'Não encontrado.' });
}
