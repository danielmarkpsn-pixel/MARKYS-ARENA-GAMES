// Motor puro do Tetris clássico: 7 tetrominós, saco de 7, rotação com
// wall kicks simples, limpeza de linhas, pontuação e níveis.

export const TETRIS_W = 10;
export const TETRIS_H = 20;
export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Cell = PieceType | null;
export type Piece = { type: PieceType; rot: number; x: number; y: number };
export type TetrisState = {
  board: Cell[][]; current: Piece; next: PieceType; bag: PieceType[];
  score: number; lines: number; level: number; over: boolean;
};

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
  return { board: emptyBoard(), current: spawn(current), next, bag: rest, score: 0, lines: 0, level: 1, over: false };
}

export function movePiece(state: TetrisState, dx: number): TetrisState {
  if (state.over) return state;
  const moved = { ...state.current, x: state.current.x + dx };
  return collides(state.board, moved) ? state : { ...state, current: moved };
}

export function rotatePiece(state: TetrisState): TetrisState {
  if (state.over || state.current.type === 'O') return state;
  const rotated = { ...state.current, rot: (state.current.rot + 1) % 4 };
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]] as const) {
    const kicked = { ...rotated, x: rotated.x + dx, y: rotated.y + dy };
    if (!collides(state.board, kicked)) return { ...state, current: kicked };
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
  return { board: kept, current, next, bag: rest, score, lines, level, over };
}

/** Um passo de gravidade: desce ou trava a peça. */
export function tickTetris(state: TetrisState, rng: () => number = Math.random): TetrisState {
  if (state.over) return state;
  const down = { ...state.current, y: state.current.y + 1 };
  return collides(state.board, down) ? lock(state, rng) : { ...state, current: down };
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
