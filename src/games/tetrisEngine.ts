// Motor puro do Tetris clássico: 7 tetrominós, saco de 7, rotação com
// wall kicks simples, limpeza de linhas, pontuação e níveis.
// Gravidade por acumulador de tempo (advanceTetris) e lock delay: peça
// pousada só trava após LOCK_DELAY_MS no chão; mover/girar no chão reinicia
// esse prazo no máximo MAX_LOCK_RESETS vezes por peça, para não flutuar
// oscilando para sempre.

export const TETRIS_W = 10;
export const TETRIS_H = 20;
export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Cell = PieceType | null;
export type Piece = { type: PieceType; rot: number; x: number; y: number };
export type TetrisState = {
  board: Cell[][]; current: Piece; next: PieceType; bag: PieceType[];
  score: number; lines: number; level: number; over: boolean;
  /** Tempo acumulado rumo ao próximo passo de gravidade (ms). */
  dropMs: number;
  /** Tempo acumulado pousada no chão rumo ao travamento (ms). */
  lockMs: number;
  /** Reinícios do lock delay já usados por esta peça. */
  lockResets: number;
};

export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;

const SHAPES: Record<PieceType, number[][]> = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};
const TYPES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const LINE_POINTS = [0, 100, 300, 500, 800];

export function shapeOf(type: PieceType, rot: number): number[][] {
  let m = SHAPES[type];
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++)
    m = m[0].map((_, c) => m.map(row => row[c]).reverse());
  return m;
}

export function cellsOf(piece: Piece): { x: number; y: number }[] {
  const m = shapeOf(piece.type, piece.rot);
  const cells: { x: number; y: number }[] = [];
  m.forEach((row, dy) => row.forEach((v, dx) => { if (v) cells.push({ x: piece.x + dx, y: piece.y + dy }); }));
  return cells;
}

export function collides(board: Cell[][], piece: Piece): boolean {
  return cellsOf(piece).some(({ x, y }) =>
    x < 0 || x >= TETRIS_W || y >= TETRIS_H || (y >= 0 && board[y][x] !== null));
}

function shuffledBag(rng: () => number): PieceType[] {
  const bag = [...TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function spawn(type: PieceType): Piece {
  return { type, rot: 0, x: type === 'O' ? 4 : 3, y: type === 'I' ? -1 : 0 };
}

export function emptyBoard(): Cell[][] {
  return Array.from({ length: TETRIS_H }, () => Array<Cell>(TETRIS_W).fill(null));
}

export function createTetris(rng: () => number = Math.random): TetrisState {
  const bag = shuffledBag(rng);
  const [current, next, ...rest] = bag;
  return { board: emptyBoard(), current: spawn(current), next, bag: rest, score: 0, lines: 0, level: 1, over: false, dropMs: 0, lockMs: 0, lockResets: 0 };
}

export function isGrounded(state: TetrisState): boolean {
  return collides(state.board, { ...state.current, y: state.current.y + 1 });
}

/** Ajusta os relógios após mover/girar: no chão, reinicia o lock delay
 *  (com teto por peça); fora do chão, o prazo de travamento zera. */
function afterAction(before: TetrisState, next: TetrisState): TetrisState {
  if (!isGrounded(next)) return { ...next, lockMs: 0 };
  if (!isGrounded(before)) return { ...next, lockMs: 0 };
  if (before.lockResets >= MAX_LOCK_RESETS) return next;
  return { ...next, lockMs: 0, lockResets: before.lockResets + 1 };
}

export function movePiece(state: TetrisState, dx: number): TetrisState {
  if (state.over) return state;
  const moved = { ...state.current, x: state.current.x + dx };
  return collides(state.board, moved) ? state : afterAction(state, { ...state, current: moved });
}

/** Gira a peça: dir 1 = horário (seta para cima/X), -1 = anti-horário (Z). */
export function rotatePiece(state: TetrisState, dir: 1 | -1 = 1): TetrisState {
  if (state.over || state.current.type === 'O') return state;
  const rotated = { ...state.current, rot: ((state.current.rot + dir) % 4 + 4) % 4 };
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]] as const) {
    const kicked = { ...rotated, x: rotated.x + dx, y: rotated.y + dy };
    if (!collides(state.board, kicked)) return afterAction(state, { ...state, current: kicked });
  }
  return state;
}

export function ghostY(state: TetrisState): number {
  let piece = state.current;
  while (!collides(state.board, { ...piece, y: piece.y + 1 })) piece = { ...piece, y: piece.y + 1 };
  return piece.y;
}

function lock(state: TetrisState, rng: () => number): TetrisState {
  const board = state.board.map(row => [...row]);
  let over = false;
  for (const { x, y } of cellsOf(state.current)) {
    if (y < 0) over = true;
    else board[y][x] = state.current.type;
  }
  const kept = board.filter(row => row.some(c => c === null));
  const cleared = TETRIS_H - kept.length;
  while (kept.length < TETRIS_H) kept.unshift(Array<Cell>(TETRIS_W).fill(null));
  const lines = state.lines + cleared;
  const level = Math.floor(lines / 10) + 1;
  const score = state.score + LINE_POINTS[cleared] * state.level;
  let bag = state.bag;
  if (bag.length === 0) bag = shuffledBag(rng);
  const [next, ...rest] = bag;
  const current = spawn(state.next);
  if (collides(kept, current)) over = true;
  return { board: kept, current, next, bag: rest, score, lines, level, over, dropMs: 0, lockMs: 0, lockResets: 0 };
}

/**
 * Avança o relógio do jogo por elapsedMs: gravidade por acumulador (mover ou
 * girar não adia a queda) e, com a peça pousada, lock delay até travar.
 * O tempo que sobra depois de um travamento continua valendo para a peça
 * seguinte, sem salto nem perda.
 */
export function advanceTetris(state: TetrisState, elapsedMs: number, rng: () => number = Math.random): TetrisState {
  let s = state;
  let remaining = Math.max(0, elapsedMs);
  let guard = 0;
  while (remaining > 0 && !s.over && guard++ < 1000) {
    if (isGrounded(s)) {
      const step = Math.min(remaining, LOCK_DELAY_MS - s.lockMs);
      s = { ...s, lockMs: s.lockMs + step, dropMs: 0 };
      remaining -= step;
      if (s.lockMs >= LOCK_DELAY_MS) s = lock(s, rng);
    } else {
      const interval = dropInterval(s.level);
      const step = Math.min(remaining, interval - s.dropMs);
      s = { ...s, dropMs: s.dropMs + step, lockMs: 0 };
      remaining -= step;
      if (s.dropMs >= interval) {
        s = { ...s, current: { ...s.current, y: s.current.y + 1 }, dropMs: 0 };
      }
    }
  }
  return s;
}

/** Um intervalo de gravidade do nível atual (compatibilidade). */
export function tickTetris(state: TetrisState, rng: () => number = Math.random): TetrisState {
  return advanceTetris(state, dropInterval(state.level), rng);
}

export function softDrop(state: TetrisState, rng: () => number = Math.random): TetrisState {
  if (state.over) return state;
  const down = { ...state.current, y: state.current.y + 1 };
  if (collides(state.board, down)) return lock(state, rng);
  return { ...state, current: down, score: state.score + 1 };
}

export function hardDrop(state: TetrisState, rng: () => number = Math.random): TetrisState {
  if (state.over) return state;
  const y = ghostY(state);
  const dropped = { ...state, current: { ...state.current, y }, score: state.score + (y - state.current.y) * 2 };
  return lock(dropped, rng);
}

/** Intervalo de queda por nível, com piso jogável. */
export function dropInterval(level: number): number {
  return Math.max(80, 800 - (level - 1) * 70);
}
