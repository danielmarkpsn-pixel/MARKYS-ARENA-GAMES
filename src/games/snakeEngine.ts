// Motor puro do Snake clássico: grade, crescimento, colisões e comida.

export type Pt = { x: number; y: number };
export type Dir = 'up' | 'down' | 'left' | 'right';
export type SnakeState = {
  w: number; h: number; snake: Pt[]; dir: Dir; queue: Dir[];
  food: Pt; score: number; alive: boolean; won: boolean;
};

const DELTA: Record<Dir, Pt> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

function spawnFood(w: number, h: number, snake: Pt[], rng: () => number): Pt {
  const taken = new Set(snake.map(p => p.y * w + p.x));
  const free: number[] = [];
  for (let i = 0; i < w * h; i++) if (!taken.has(i)) free.push(i);
  if (free.length === 0) return { x: -1, y: -1 };
  const pick = free[Math.min(free.length - 1, Math.floor(rng() * free.length))];
  return { x: pick % w, y: Math.floor(pick / w) };
}

export function createSnake(w = 20, h = 20, rng: () => number = Math.random): SnakeState {
  const cy = Math.floor(h / 2), cx = Math.floor(w / 2);
  const snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
  return { w, h, snake, dir: 'right', queue: [], food: spawnFood(w, h, snake, rng), score: 0, alive: true, won: false };
}

export function setDirection(state: SnakeState, dir: Dir): SnakeState {
  const last = state.queue[state.queue.length - 1] ?? state.dir;
  if (dir === last || dir === OPPOSITE[last] || state.queue.length >= 2) return state;
  return { ...state, queue: [...state.queue, dir] };
}

export function stepSnake(state: SnakeState, rng: () => number = Math.random): SnakeState {
  if (!state.alive || state.won) return state;
  const [next, ...rest] = state.queue;
  const dir = next && next !== OPPOSITE[state.dir] ? next : state.dir;
  const head = state.snake[0];
  const d = DELTA[dir];
  const newHead = { x: head.x + d.x, y: head.y + d.y };
  if (newHead.x < 0 || newHead.y < 0 || newHead.x >= state.w || newHead.y >= state.h)
    return { ...state, dir, queue: rest, alive: false };
  const eats = newHead.x === state.food.x && newHead.y === state.food.y;
  const body = eats ? state.snake : state.snake.slice(0, -1);
  if (body.some(p => p.x === newHead.x && p.y === newHead.y))
    return { ...state, dir, queue: rest, alive: false };
  const snake = [newHead, ...body];
  const won = snake.length >= state.w * state.h;
  return {
    ...state, snake, dir, queue: rest, won,
    score: state.score + (eats ? 10 : 0),
    food: eats && !won ? spawnFood(state.w, state.h, snake, rng) : state.food,
  };
}

/** Intervalo entre passos: acelera conforme o placar, com piso jogável.
 *  Base de 150ms (6,7 casas/s): a 180ms a serpente parecia andar em
 *  soluços, com pausa perceptível em cada casa. */
export function intervalForScore(score: number): number {
  return Math.max(75, 150 - Math.floor(score / 50) * 10);
}

/**
 * Posições contínuas (em casas, centro = +0,5) entre o passo anterior e
 * o atual, para desenho a 60fps com velocidade constante. No
 * crescimento, o ponto novo da cauda nasce sobre a cauda anterior e o
 * corpo avança a partir dela: o tamanho entra suave, sem salto.
 */
export function interpolatedSnake(prev: Pt[], current: Pt[], t: number): Pt[] {
  const clamped = Math.min(1, Math.max(0, t));
  return current.map((p, i) => {
    const a = prev[Math.min(i, prev.length - 1)] ?? p;
    return {
      x: a.x + 0.5 + (p.x - a.x) * clamped,
      y: a.y + 0.5 + (p.y - a.y) * clamped,
    };
  });
}
