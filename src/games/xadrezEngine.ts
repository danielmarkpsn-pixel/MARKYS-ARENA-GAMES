// Motor de Xadrez (regras completas): movimentos legais, xeque, xeque-mate,
// afogamento, roque (com casas atacadas), en passant, promoção, material
// insuficiente, regra dos 50 lances e repetição tripla. CPU com minimax,
// poda alfa-beta, busca de capturas (quiescence) e tabelas posição-peça.
// Tabuleiro: índice 0 = a8 ... 63 = h1. Peças: maiúscula = brancas.

export type Color = 'white' | 'black';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Level = 'facil' | 'medio' | 'dificil';

export type Move = {
  from: number;
  to: number;
  promotion?: PieceType;
  captured?: PieceType;
  castle?: 'K' | 'Q';
  enPassant?: boolean;
  doublePush?: boolean;
};

export type GameState = {
  board: (string | null)[];
  turn: Color;
  castling: string; // subconjunto de "KQkq"
  ep: number | null; // casa alvo do en passant
  halfmove: number;
  fullmove: number;
};

export type Status =
  | { over: false; check: boolean }
  | { over: true; check: boolean; result: 'mate' | 'stalemate' | 'material' | 'fifty' | 'repetition'; winner: Color | null };

export const opponent = (c: Color): Color => (c === 'white' ? 'black' : 'white');
const row = (sq: number) => Math.floor(sq / 8);
const col = (sq: number) => sq % 8;
const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const squareName = (sq: number) => 'abcdefgh'[col(sq)] + (8 - row(sq));
const colorOf = (piece: string): Color => (piece === piece.toUpperCase() ? 'white' : 'black');
const typeOf = (piece: string): PieceType => piece.toLowerCase() as PieceType;

export function initialState(): GameState {
  return fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
}

export function fromFen(fen: string): GameState {
  const [placement, turn, castling, ep, half, full] = fen.split(' ');
  const board: (string | null)[] = Array(64).fill(null);
  placement.split('/').forEach((rank, r) => {
    let c = 0;
    for (const ch of rank) {
      if (/\d/.test(ch)) c += Number(ch);
      else { board[r * 8 + c] = ch; c++; }
    }
  });
  return {
    board,
    turn: turn === 'b' ? 'black' : 'white',
    castling: castling === '-' ? '' : castling,
    ep: ep === '-' ? null : (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]),
    halfmove: Number(half ?? 0),
    fullmove: Number(full ?? 1),
  };
}

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function isAttacked(board: (string | null)[], sq: number, by: Color): boolean {
  const r = row(sq), c = col(sq);
  // Peões: quem ataca sq está uma fileira "atrás" conforme a cor.
  const pawnRow = by === 'white' ? r + 1 : r - 1;
  const pawn = by === 'white' ? 'P' : 'p';
  for (const dc of [-1, 1]) if (inside(pawnRow, c + dc) && board[pawnRow * 8 + c + dc] === pawn) return true;
  const knight = by === 'white' ? 'N' : 'n';
  for (const [dr, dc] of KNIGHT) if (inside(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === knight) return true;
  const king = by === 'white' ? 'K' : 'k';
  for (const [dr, dc] of KING) if (inside(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === king) return true;
  const sliders: [number[][], string][] = [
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

export function kingSquare(board: (string | null)[], color: Color): number {
  return board.indexOf(color === 'white' ? 'K' : 'k');
}

export const inCheck = (state: GameState, color: Color): boolean =>
  isAttacked(state.board, kingSquare(state.board, color), opponent(color));

function pseudoMoves(state: GameState, color: Color): Move[] {
  const { board } = state;
  const moves: Move[] = [];
  const push = (from: number, to: number, extra: Partial<Move> = {}) => {
    const target = board[to];
    moves.push({ from, to, captured: target ? typeOf(target) : undefined, ...extra });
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
      const addPawn = (to: number, extra: Partial<Move> = {}) => {
        if (row(to) === promoRow) for (const promotion of ['q', 'r', 'b', 'n'] as PieceType[]) push(sq, to, { ...extra, promotion });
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
        else if (!target && state.ep === to) moves.push({ from: sq, to, captured: 'p', enPassant: true });
      }
    } else if (type === 'n' || type === 'k') {
      for (const [dr, dc] of type === 'n' ? KNIGHT : KING) {
        if (!inside(r + dr, c + dc)) continue;
        const to = (r + dr) * 8 + c + dc;
        const target = board[to];
        if (!target || colorOf(target) !== color) push(sq, to);
      }
      if (type === 'k') addCastling(state, color, sq, moves);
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

function addCastling(state: GameState, color: Color, kingSq: number, moves: Move[]) {
  const home = color === 'white' ? 60 : 4; // e1 / e8
  if (kingSq !== home || inCheck(state, color)) return;
  const enemy = opponent(color);
  const sides: { right: string; rookSq: number; empty: number[]; safe: number[]; to: number; castle: 'K' | 'Q' }[] = [
    { right: color === 'white' ? 'K' : 'k', rookSq: home + 3, empty: [home + 1, home + 2], safe: [home + 1, home + 2], to: home + 2, castle: 'K' },
    { right: color === 'white' ? 'Q' : 'q', rookSq: home - 4, empty: [home - 1, home - 2, home - 3], safe: [home - 1, home - 2], to: home - 2, castle: 'Q' },
  ];
  for (const side of sides) {
    if (!state.castling.includes(side.right)) continue;
    if (state.board[side.rookSq] !== (color === 'white' ? 'R' : 'r')) continue;
    if (side.empty.some(sq => state.board[sq])) continue;
    if (side.safe.some(sq => isAttacked(state.board, sq, enemy))) continue;
    moves.push({ from: kingSq, to: side.to, castle: side.castle });
  }
}

export function applyMove(state: GameState, move: Move): GameState {
  const board = [...state.board];
  const piece = board[move.from]!;
  const color = colorOf(piece);
  board[move.from] = null;
  if (move.enPassant) board[move.to + (color === 'white' ? 8 : -8)] = null;
  board[move.to] = move.promotion
    ? (color === 'white' ? move.promotion.toUpperCase() : move.promotion)
    : piece;
  if (move.castle === 'K') { board[move.to - 1] = board[move.to + 1]; board[move.to + 1] = null; }
  if (move.castle === 'Q') { board[move.to + 1] = board[move.to - 2]; board[move.to - 2] = null; }

  let castling = state.castling;
  if (typeOf(piece) === 'k') castling = castling.replace(color === 'white' ? /[KQ]/g : /[kq]/g, '');
  const rookRights: Record<number, string> = { 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
  if (rookRights[move.from]) castling = castling.replace(rookRights[move.from], '');
  if (rookRights[move.to]) castling = castling.replace(rookRights[move.to], '');

  return {
    board,
    turn: opponent(color),
    castling,
    ep: move.doublePush ? (move.from + move.to) / 2 : null,
    halfmove: typeOf(piece) === 'p' || move.captured ? 0 : state.halfmove + 1,
    fullmove: state.fullmove + (color === 'black' ? 1 : 0),
  };
}

export function legalMoves(state: GameState, color: Color = state.turn): Move[] {
  const probe: GameState = { ...state, turn: color };
  return pseudoMoves(probe, color).filter(move => {
    const next = applyMove(probe, move);
    return !isAttacked(next.board, kingSquare(next.board, color), opponent(color));
  });
}

export function insufficientMaterial(board: (string | null)[]): boolean {
  const pieces = board.filter(Boolean) as string[];
  if (pieces.some(p => 'pqrPQR'.includes(p))) return false;
  const minors = pieces.filter(p => 'bnBN'.includes(p));
  if (minors.length <= 1) return true;
  // Só bispos, todos em casas da mesma cor: ninguém dá mate.
  if (minors.every(p => p.toLowerCase() === 'b')) {
    const colors = new Set(board.map((p, sq) => (p && p.toLowerCase() === 'b' ? (row(sq) + col(sq)) % 2 : -1)).filter(v => v >= 0));
    return colors.size === 1;
  }
  return false;
}

// Chave de posição para repetição tripla. A casa de en passant só entra se
// houver peão inimigo ao lado capaz de capturar (senão a posição é a mesma).
export function positionKey(state: GameState): string {
  let epKey = '-';
  if (state.ep !== null) {
    const r = row(state.ep), c = col(state.ep);
    const pawnRow = state.turn === 'white' ? r + 1 : r - 1;
    const pawn = state.turn === 'white' ? 'P' : 'p';
    if ([-1, 1].some(dc => inside(pawnRow, c + dc) && state.board[pawnRow * 8 + c + dc] === pawn)) {
      epKey = squareName(state.ep);
    }
  }
  return state.board.map(p => p ?? '.').join('') + state.turn + state.castling + epKey;
}

export function gameStatus(state: GameState, historyKeys: string[] = []): Status {
  const check = inCheck(state, state.turn);
  if (legalMoves(state).length === 0) {
    return check
      ? { over: true, check, result: 'mate', winner: opponent(state.turn) }
      : { over: true, check, result: 'stalemate', winner: null };
  }
  if (insufficientMaterial(state.board)) return { over: true, check, result: 'material', winner: null };
  if (state.halfmove >= 100) return { over: true, check, result: 'fifty', winner: null };
  const key = positionKey(state);
  if (historyKeys.filter(k => k === key).length >= 3) return { over: true, check, result: 'repetition', winner: null };
  return { over: false, check };
}

// Notação algébrica em português: R D T B C, peão sem letra, O-O, e8=D, #/+.
const SAN_LETTER: Record<PieceType, string> = { k: 'R', q: 'D', r: 'T', b: 'B', n: 'C', p: '' };
export function moveToSan(state: GameState, move: Move): string {
  let san: string;
  if (move.castle) {
    san = move.castle === 'K' ? 'O-O' : 'O-O-O';
  } else {
    const piece = state.board[move.from]!;
    const type = typeOf(piece);
    const capture = !!move.captured;
    if (type === 'p') {
      san = (capture ? 'abcdefgh'[col(move.from)] + 'x' : '') + squareName(move.to);
      if (move.promotion) san += '=' + SAN_LETTER[move.promotion];
    } else {
      const rivals = legalMoves(state).filter(m =>
        m.to === move.to && m.from !== move.from && state.board[m.from] === piece);
      let disambiguation = '';
      if (rivals.length > 0) {
        disambiguation = rivals.every(m => col(m.from) !== col(move.from))
          ? 'abcdefgh'[col(move.from)]
          : rivals.every(m => row(m.from) !== row(move.from))
            ? String(8 - row(move.from))
            : squareName(move.from);
      }
      san = SAN_LETTER[type] + disambiguation + (capture ? 'x' : '') + squareName(move.to);
    }
  }
  const next = applyMove(state, move);
  if (inCheck(next, next.turn)) san += legalMoves(next).length === 0 ? '#' : '+';
  return san;
}

export function perft(state: GameState, depth: number): number {
  if (depth === 0) return 1;
  const moves = legalMoves(state);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) nodes += perft(applyMove(state, move), depth - 1);
  return nodes;
}

// ---- Avaliação e CPU ----

export const PIECE_VALUE: Record<PieceType, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Tabelas posição-peça vistas das brancas, fileira 8 -> 1.
const PST: Record<PieceType, number[]> = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};

// Pontuação do ponto de vista das brancas.
export function evaluate(state: GameState): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = state.board[sq];
    if (!piece) continue;
    const type = typeOf(piece);
    if (colorOf(piece) === 'white') score += PIECE_VALUE[type] + PST[type][sq];
    else score -= PIECE_VALUE[type] + PST[type][(7 - row(sq)) * 8 + col(sq)];
  }
  return score;
}

const MATE = 100000;

function orderMoves(state: GameState, moves: Move[]): Move[] {
  const score = (m: Move) =>
    (m.captured ? 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[typeOf(state.board[m.from]!)] / 10 : 0) +
    (m.promotion ? PIECE_VALUE[m.promotion] : 0);
  return moves.sort((a, b) => score(b) - score(a));
}

type Search = { deadline: number; nodes: number; aborted: boolean };

function quiescence(state: GameState, alpha: number, beta: number, ply: number, search: Search): number {
  const standPat = (state.turn === 'white' ? 1 : -1) * evaluate(state);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (ply >= 8) return alpha;
  const captures = orderMoves(state, legalMoves(state).filter(m => m.captured || m.promotion));
  for (const move of captures) {
    const score = -quiescence(applyMove(state, move), -beta, -alpha, ply + 1, search);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(state: GameState, depth: number, alpha: number, beta: number, ply: number, search: Search): number {
  if ((++search.nodes & 2047) === 0 && Date.now() > search.deadline) search.aborted = true;
  if (search.aborted) return 0;
  if (state.halfmove >= 100 || insufficientMaterial(state.board)) return 0;
  const moves = orderMoves(state, legalMoves(state));
  if (moves.length === 0) return inCheck(state, state.turn) ? -MATE + ply : 0;
  if (depth === 0) return quiescence(state, alpha, beta, ply, search);
  let best = -Infinity;
  for (const move of moves) {
    const score = -negamax(applyMove(state, move), depth - 1, -beta, -alpha, ply + 1, search);
    if (search.aborted) return 0;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

const LEVEL_CONFIG: Record<Level, { depth: number; timeMs: number; blunder: number }> = {
  facil: { depth: 2, timeMs: 200, blunder: 0.35 },
  medio: { depth: 3, timeMs: 700, blunder: 0 },
  dificil: { depth: 4, timeMs: 1400, blunder: 0 },
};

export function cpuMove(state: GameState, level: Level, rng: () => number = Math.random): Move | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  const config = LEVEL_CONFIG[level];
  // Fácil erra de propósito às vezes: lance qualquer, sem pensar.
  if (rng() < config.blunder) return moves[Math.floor(rng() * moves.length)];

  const search: Search = { deadline: Date.now() + config.timeMs, nodes: 0, aborted: false };
  let bestMove: Move | null = null;
  // Aprofundamento iterativo: se o tempo acabar no meio, vale a busca anterior.
  for (let depth = 1; depth <= config.depth; depth++) {
    let alpha = -Infinity;
    let roundBest: Move | null = null;
    for (const move of orderMoves(state, [...moves])) {
      const score = -negamax(applyMove(state, move), depth - 1, -Infinity, -alpha, 1, search);
      if (search.aborted) break;
      // Fácil também oscila entre lances parecidos.
      const jitter = level === 'facil' ? rng() * 60 : 0;
      if (roundBest === null || score + jitter > alpha) { alpha = score + jitter; roundBest = move; }
    }
    if (!search.aborted && roundBest) bestMove = roundBest;
    if (search.aborted || Date.now() > search.deadline) break;
  }
  return bestMove ?? moves[0];
}
