// Xadrez online (regras completas) — validação só no servidor.
// Porte em JS puro de src/games/xadrezEngine.ts (sem CPU/avaliação):
// legalidade completa com xeque, xeque-mate, afogamento, roque (casas
// atacadas incluídas), en passant, promoção, material insuficiente, regra
// dos 50 lances e repetição tripla.
//
// Lados: 'x' = brancas (abre), 'o' = pretas. Tabuleiro plano de 64 casas,
// índice 0 = a8 ... 63 = h1, maiúscula = branca (igual ao motor solo).
// Jogada do cliente é só a intenção: {from, to, promotion?} com casas 0..63
// e promotion em 'q'|'r'|'b'|'n'. O servidor confere contra os lances legais.

const row = (sq) => Math.floor(sq / 8);
const col = (sq) => sq % 8;
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = (side) => (side === 'x' ? 'o' : 'x');
const colorOfSide = (side) => (side === 'x' ? 'white' : 'black');
const sideOfColor = (color) => (color === 'white' ? 'x' : 'o');
const opponentColor = (c) => (c === 'white' ? 'black' : 'white');
const colorOf = (piece) => (piece === piece.toUpperCase() ? 'white' : 'black');
const typeOf = (piece) => piece.toLowerCase();
const squareName = (sq) => 'abcdefgh'[col(sq)] + (8 - row(sq));

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function initialBoard() {
  return 'rnbqkbnrpppppppp'.split('')
    .concat(Array(32).fill(null), 'PPPPPPPPRNBQKBNR'.split(''));
}

function sanitizeState(state) {
  const s = state && typeof state === 'object' ? state : {};
  const board = Array.isArray(s.board) && s.board.length === 64
    ? s.board.map((p) => (typeof p === 'string' && 'pnbrqkPNBRQK'.includes(p) ? p : null))
    : initialBoard();
  return {
    board,
    turn: s.turn === 'o' ? 'o' : 'x',
    castling: typeof s.castling === 'string' ? s.castling.replace(/[^KQkq]/g, '') : 'KQkq',
    ep: Number.isInteger(s.ep) && s.ep >= 0 && s.ep < 64 ? s.ep : null,
    halfmove: Number.isInteger(s.halfmove) && s.halfmove >= 0 ? s.halfmove : 0,
    fullmove: Number.isInteger(s.fullmove) && s.fullmove >= 1 ? s.fullmove : 1,
    historyKeys: Array.isArray(s.historyKeys) ? s.historyKeys.filter((k) => typeof k === 'string') : [],
    moves: Array.isArray(s.moves) ? s.moves.filter((m) => m && typeof m.san === 'string') : [],
    capturedBy: {
      x: Array.isArray(s.capturedBy?.x) ? s.capturedBy.x.filter((p) => 'pnbrq'.includes(p)) : [],
      o: Array.isArray(s.capturedBy?.o) ? s.capturedBy.o.filter((p) => 'pnbrq'.includes(p)) : [],
    },
    lastMove: s.lastMove && typeof s.lastMove === 'object' ? s.lastMove : null,
    over: s.over && typeof s.over === 'object' ? s.over : null,
  };
}

// Posição interna no formato do motor solo (turn como cor).
const toPosition = (s) => ({
  board: s.board,
  turn: colorOfSide(s.turn),
  castling: s.castling,
  ep: s.ep,
  halfmove: s.halfmove,
  fullmove: s.fullmove,
});

function isAttacked(board, sq, by) {
  const r = row(sq), c = col(sq);
  const pawnRow = by === 'white' ? r + 1 : r - 1;
  const pawn = by === 'white' ? 'P' : 'p';
  for (const dc of [-1, 1]) if (inside(pawnRow, c + dc) && board[pawnRow * 8 + c + dc] === pawn) return true;
  const knight = by === 'white' ? 'N' : 'n';
  for (const [dr, dc] of KNIGHT) if (inside(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === knight) return true;
  const king = by === 'white' ? 'K' : 'k';
  for (const [dr, dc] of KING) if (inside(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === king) return true;
  const sliders = [
    [DIAG, by === 'white' ? 'BQ' : 'bq'],
    [STRAIGHT, by === 'white' ? 'RQ' : 'rq'],
  ];
  for (const [dirs, pieces] of sliders) {
    for (const [dr, dc] of dirs) {
      let nr = r + dr, nc = c + dc;
      while (inside(nr, nc)) {
        const piece = board[nr * 8 + nc];
        if (piece) { if (pieces.includes(piece)) return true; break; }
        nr += dr; nc += dc;
      }
    }
  }
  return false;
}

const kingSquare = (board, color) => board.indexOf(color === 'white' ? 'K' : 'k');
const inCheck = (pos, color) => isAttacked(pos.board, kingSquare(pos.board, color), opponentColor(color));

function addCastling(pos, color, kingSq, moves) {
  const home = color === 'white' ? 60 : 4; // e1 / e8
  if (kingSq !== home || inCheck(pos, color)) return;
  const enemy = opponentColor(color);
  const sides = [
    { right: color === 'white' ? 'K' : 'k', rookSq: home + 3, empty: [home + 1, home + 2], safe: [home + 1, home + 2], to: home + 2, castle: 'K' },
    { right: color === 'white' ? 'Q' : 'q', rookSq: home - 4, empty: [home - 1, home - 2, home - 3], safe: [home - 1, home - 2], to: home - 2, castle: 'Q' },
  ];
  for (const side of sides) {
    if (!pos.castling.includes(side.right)) continue;
    if (pos.board[side.rookSq] !== (color === 'white' ? 'R' : 'r')) continue;
    if (side.empty.some((sq) => pos.board[sq])) continue;
    if (side.safe.some((sq) => isAttacked(pos.board, sq, enemy))) continue;
    moves.push({ from: kingSq, to: side.to, castle: side.castle });
  }
}

function pseudoMoves(pos, color) {
  const { board } = pos;
  const moves = [];
  const push = (from, to, extra = {}) => {
    const target = board[to];
    moves.push({ from, to, ...(target ? { captured: typeOf(target) } : {}), ...extra });
  };
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || colorOf(piece) !== color) continue;
    const type = typeOf(piece);
    const r = row(sq), c = col(sq);
    if (type === 'p') {
      const dir = color === 'white' ? -1 : 1;
      const startRow = color === 'white' ? 6 : 1;
      const promoRow = color === 'white' ? 0 : 7;
      const addPawn = (to, extra = {}) => {
        if (row(to) === promoRow) for (const promotion of ['q', 'r', 'b', 'n']) push(sq, to, { ...extra, promotion });
        else push(sq, to, extra);
      };
      const one = (r + dir) * 8 + c;
      if (inside(r + dir, c) && !board[one]) {
        addPawn(one);
        const two = (r + 2 * dir) * 8 + c;
        if (r === startRow && !board[two]) push(sq, two, { doublePush: true });
      }
      for (const dc of [-1, 1]) {
        if (!inside(r + dir, c + dc)) continue;
        const to = (r + dir) * 8 + c + dc;
        const target = board[to];
        if (target && colorOf(target) !== color) addPawn(to);
        else if (!target && pos.ep === to) moves.push({ from: sq, to, captured: 'p', enPassant: true });
      }
    } else if (type === 'n' || type === 'k') {
      for (const [dr, dc] of type === 'n' ? KNIGHT : KING) {
        if (!inside(r + dr, c + dc)) continue;
        const to = (r + dr) * 8 + c + dc;
        const target = board[to];
        if (!target || colorOf(target) !== color) push(sq, to);
      }
      if (type === 'k') addCastling(pos, color, sq, moves);
    } else {
      const dirs = type === 'b' ? DIAG : type === 'r' ? STRAIGHT : [...DIAG, ...STRAIGHT];
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inside(nr, nc)) {
          const to = nr * 8 + nc;
          const target = board[to];
          if (!target) push(sq, to);
          else { if (colorOf(target) !== color) push(sq, to); break; }
          nr += dr; nc += dc;
        }
      }
    }
  }
  return moves;
}

function applyToPosition(pos, move) {
  const board = [...pos.board];
  const piece = board[move.from];
  const color = colorOf(piece);
  board[move.from] = null;
  if (move.enPassant) board[move.to + (color === 'white' ? 8 : -8)] = null;
  board[move.to] = move.promotion
    ? (color === 'white' ? move.promotion.toUpperCase() : move.promotion)
    : piece;
  if (move.castle === 'K') { board[move.to - 1] = board[move.to + 1]; board[move.to + 1] = null; }
  if (move.castle === 'Q') { board[move.to + 1] = board[move.to - 2]; board[move.to - 2] = null; }

  let castling = pos.castling;
  if (typeOf(piece) === 'k') castling = castling.replace(color === 'white' ? /[KQ]/g : /[kq]/g, '');
  const rookRights = { 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
  if (rookRights[move.from]) castling = castling.replace(rookRights[move.from], '');
  if (rookRights[move.to]) castling = castling.replace(rookRights[move.to], '');

  return {
    board,
    turn: opponentColor(color),
    castling,
    ep: move.doublePush ? (move.from + move.to) / 2 : null,
    halfmove: typeOf(piece) === 'p' || move.captured ? 0 : pos.halfmove + 1,
    fullmove: pos.fullmove + (color === 'black' ? 1 : 0),
  };
}

function legalMoves(pos, color = pos.turn) {
  const probe = { ...pos, turn: color };
  return pseudoMoves(probe, color).filter((move) => {
    const next = applyToPosition(probe, move);
    return !isAttacked(next.board, kingSquare(next.board, color), opponentColor(color));
  });
}

function insufficientMaterial(board) {
  const pieces = board.filter(Boolean);
  if (pieces.some((p) => 'pqrPQR'.includes(p))) return false;
  const minors = pieces.filter((p) => 'bnBN'.includes(p));
  if (minors.length <= 1) return true;
  // Só bispos, todos em casas da mesma cor: ninguém dá mate.
  if (minors.every((p) => p.toLowerCase() === 'b')) {
    const colors = new Set(board
      .map((p, sq) => (p && p.toLowerCase() === 'b' ? (row(sq) + col(sq)) % 2 : -1))
      .filter((v) => v >= 0));
    return colors.size === 1;
  }
  return false;
}

// Chave de posição pra repetição tripla. A casa de en passant só entra se
// houver peão inimigo ao lado capaz de capturar (senão a posição é a mesma).
function positionKey(pos) {
  let epKey = '-';
  if (pos.ep !== null) {
    const r = row(pos.ep), c = col(pos.ep);
    const pawnRow = pos.turn === 'white' ? r + 1 : r - 1;
    const pawn = pos.turn === 'white' ? 'P' : 'p';
    if ([-1, 1].some((dc) => inside(pawnRow, c + dc) && pos.board[pawnRow * 8 + c + dc] === pawn)) {
      epKey = squareName(pos.ep);
    }
  }
  return pos.board.map((p) => p ?? '.').join('') + pos.turn + pos.castling + epKey;
}

function gameStatus(pos, historyKeys) {
  const check = inCheck(pos, pos.turn);
  if (legalMoves(pos).length === 0) {
    return check
      ? { over: true, check, reason: 'mate', winnerSide: sideOfColor(opponentColor(pos.turn)) }
      : { over: true, check, reason: 'stalemate', winnerSide: null };
  }
  if (insufficientMaterial(pos.board)) return { over: true, check, reason: 'material', winnerSide: null };
  if (pos.halfmove >= 100) return { over: true, check, reason: 'fifty', winnerSide: null };
  const key = positionKey(pos);
  if (historyKeys.filter((k) => k === key).length >= 3) {
    return { over: true, check, reason: 'repetition', winnerSide: null };
  }
  return { over: false, check };
}

// Notação algébrica em português: R D T B C, peão sem letra, O-O, e8=D, #/+.
const SAN_LETTER = { k: 'R', q: 'D', r: 'T', b: 'B', n: 'C', p: '' };
function moveToSan(pos, move) {
  let san;
  if (move.castle) {
    san = move.castle === 'K' ? 'O-O' : 'O-O-O';
  } else {
    const piece = pos.board[move.from];
    const type = typeOf(piece);
    const capture = !!move.captured;
    if (type === 'p') {
      san = (capture ? 'abcdefgh'[col(move.from)] + 'x' : '') + squareName(move.to);
      if (move.promotion) san += '=' + SAN_LETTER[move.promotion];
    } else {
      const rivals = legalMoves(pos).filter((m) =>
        m.to === move.to && m.from !== move.from && pos.board[m.from] === piece);
      let disambiguation = '';
      if (rivals.length > 0) {
        disambiguation = rivals.every((m) => col(m.from) !== col(move.from))
          ? 'abcdefgh'[col(move.from)]
          : rivals.every((m) => row(m.from) !== row(move.from))
            ? String(8 - row(move.from))
            : squareName(move.from);
      }
      san = SAN_LETTER[type] + disambiguation + (capture ? 'x' : '') + squareName(move.to);
    }
  }
  const next = applyToPosition(pos, move);
  if (inCheck(next, next.turn)) san += legalMoves(next).length === 0 ? '#' : '+';
  return san;
}

function toFen(s) {
  const ranks = [];
  for (let r = 0; r < 8; r++) {
    let rank = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const piece = s.board[r * 8 + c];
      if (!piece) empty++;
      else { if (empty) { rank += empty; empty = 0; } rank += piece; }
    }
    if (empty) rank += empty;
    ranks.push(rank);
  }
  return [
    ranks.join('/'),
    s.turn === 'x' ? 'w' : 'b',
    s.castling || '-',
    s.ep === null ? '-' : squareName(s.ep),
    s.halfmove,
    s.fullmove,
  ].join(' ');
}

const publicMove = (m) => ({
  from: m.from,
  to: m.to,
  ...(m.promotion ? { promotion: m.promotion } : {}),
  ...(m.captured ? { captured: m.captured } : {}),
  ...(m.castle ? { castle: m.castle } : {}),
  ...(m.enPassant ? { enPassant: true } : {}),
});

export const game = {
  id: 'xadrez',

  initialState() {
    const s = {
      board: initialBoard(),
      turn: 'x',
      castling: 'KQkq',
      ep: null,
      halfmove: 0,
      fullmove: 1,
      historyKeys: [],
      moves: [],
      capturedBy: { x: [], o: [] },
      lastMove: null,
      over: null,
    };
    s.historyKeys = [positionKey(toPosition(s))];
    return s;
  },

  applyMove(state, side, move) {
    const s = sanitizeState(state);
    if (s.over) fail(409, 'A partida já terminou.');
    if (side !== 'x' && side !== 'o') fail(400, 'Jogada inválida.');
    if (s.turn !== side) fail(409, 'Não é sua vez de jogar.');
    if (!move || typeof move !== 'object'
      || !Number.isInteger(move.from) || move.from < 0 || move.from > 63
      || !Number.isInteger(move.to) || move.to < 0 || move.to > 63
      || (move.promotion !== undefined && !['q', 'r', 'b', 'n'].includes(move.promotion))) {
      fail(400, 'Jogada inválida.');
    }
    const piece = s.board[move.from];
    if (!piece || colorOf(piece) !== colorOfSide(side)) fail(400, 'Essa peça não é sua.');

    const pos = toPosition(s);
    const candidates = legalMoves(pos).filter((m) => m.from === move.from && m.to === move.to);
    if (candidates.length === 0) fail(400, 'Lance ilegal.');
    const chosen = candidates.find((m) => (m.promotion ?? undefined) === (move.promotion ?? undefined));
    if (!chosen) {
      if (candidates[0].promotion && !move.promotion) fail(400, 'Escolha a peça da promoção.');
      fail(400, 'Lance ilegal.');
    }

    const san = moveToSan(pos, chosen);
    const nextPos = applyToPosition(pos, chosen);
    const nextTurn = other(side);
    const capturedBy = {
      x: [...s.capturedBy.x],
      o: [...s.capturedBy.o],
    };
    if (chosen.captured) capturedBy[side].push(chosen.captured);
    const next = {
      board: nextPos.board,
      turn: nextTurn,
      castling: nextPos.castling,
      ep: nextPos.ep,
      halfmove: nextPos.halfmove,
      fullmove: nextPos.fullmove,
      historyKeys: [...s.historyKeys, positionKey(nextPos)],
      moves: [...s.moves, { side, san, from: chosen.from, to: chosen.to }],
      capturedBy,
      lastMove: { side, san, ...publicMove(chosen) },
      over: null,
    };

    const status = gameStatus(nextPos, next.historyKeys);
    if (status.over) {
      next.over = { winnerSide: status.winnerSide, reason: status.reason };
      return {
        state: next,
        finished: true,
        winnerSide: status.winnerSide,
        result: status.winnerSide ? 'win' : 'draw',
        nextTurn,
      };
    }
    return { state: next, finished: false, winnerSide: null, result: null, nextTurn };
  },

  // Jogo aberto: os dois veem o mesmo. legalMoves é do jogador da vez (a UI
  // só destaca quando é a vez de quem está olhando). historyKeys fica no
  // servidor — não precisa ir pra tela.
  view(state) {
    const s = sanitizeState(state);
    const pos = toPosition(s);
    const check = inCheck(pos, pos.turn);
    return {
      board: s.board,
      fen: toFen(s),
      turn: s.turn,
      legalMoves: s.over ? [] : legalMoves(pos).map(publicMove),
      check,
      checkSquare: check ? kingSquare(s.board, pos.turn) : null,
      capturedBy: s.capturedBy,
      lastMove: s.lastMove,
      moves: s.moves.map((m) => m.san),
      over: s.over,
    };
  },
};
