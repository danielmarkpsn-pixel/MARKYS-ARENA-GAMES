// Motor puro do Campo Minado clássico: primeiro clique seguro, cascata
// nos zeros, bandeiras, chord e vitória/derrota.

export type Difficulty = 'iniciante' | 'intermediario' | 'avancado';
export const DIFFICULTIES: Record<Difficulty, { w: number; h: number; mines: number; label: string }> = {
  iniciante: { w: 9, h: 9, mines: 10, label: 'Iniciante' },
  intermediario: { w: 16, h: 16, mines: 40, label: 'Intermediário' },
  avancado: { w: 30, h: 16, mines: 99, label: 'Avançado' },
};
export type MineCell = { mine: boolean; revealed: boolean; flagged: boolean; adj: number };
export type MinadoState = {
  w: number; h: number; mines: number; cells: MineCell[];
  status: 'ready' | 'playing' | 'won' | 'lost'; revealed: number; exploded: number;
};

export function createMinado(diff: Difficulty): MinadoState {
  const { w, h, mines } = DIFFICULTIES[diff];
  return {
    w, h, mines,
    cells: Array.from({ length: w * h }, () => ({ mine: false, revealed: false, flagged: false, adj: 0 })),
    status: 'ready', revealed: 0, exploded: -1,
  };
}

function neighbors(state: MinadoState, i: number): number[] {
  const x = i % state.w, y = Math.floor(i / state.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < state.w && ny < state.h) out.push(ny * state.w + nx);
  }
  return out;
}

function placeMines(state: MinadoState, safe: number, rng: () => number): MineCell[] {
  const excluded = new Set([safe, ...neighbors(state, safe)]);
  const pool = state.cells.map((_, i) => i).filter(i => !excluded.has(i));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const mineSet = new Set(pool.slice(0, state.mines));
  const cells = state.cells.map((c, i) => ({ ...c, mine: mineSet.has(i) }));
  const placed = { ...state, cells };
  return cells.map((c, i) => ({ ...c, adj: neighbors(placed, i).filter(n => cells[n].mine).length }));
}

export function revealCell(state: MinadoState, i: number, rng: () => number = Math.random): MinadoState {
  if (state.status === 'won' || state.status === 'lost') return state;
  let cells = state.cells.map(c => ({ ...c }));
  if (state.status === 'ready') cells = placeMines({ ...state, cells }, i, rng);
  const cell = cells[i];
  if (cell.revealed || cell.flagged) return state;
  if (cell.mine) {
    cells.forEach(c => { if (c.mine) c.revealed = true; });
    return { ...state, cells, status: 'lost', exploded: i };
  }
  let revealed = state.revealed;
  const stack = [i];
  const probe = { ...state, cells };
  while (stack.length) {
    const cur = stack.pop()!;
    if (cells[cur].revealed || cells[cur].flagged || cells[cur].mine) continue;
    cells[cur].revealed = true;
    revealed++;
    if (cells[cur].adj === 0) stack.push(...neighbors(probe, cur));
  }
  const won = revealed === state.w * state.h - state.mines;
  if (won) cells.forEach(c => { if (c.mine) c.flagged = true; });
  return { ...state, cells, revealed, status: won ? 'won' : 'playing' };
}

/** Clique num número já aberto: abre os vizinhos se as bandeiras batem. */
export function chordCell(state: MinadoState, i: number, rng: () => number = Math.random): MinadoState {
  if (state.status !== 'playing') return state;
  const cell = state.cells[i];
  if (!cell.revealed || cell.adj === 0) return state;
  const around = neighbors(state, i);
  if (around.filter(n => state.cells[n].flagged).length !== cell.adj) return state;
  let next = state;
  for (const n of around) {
    if (!next.cells[n].revealed && !next.cells[n].flagged) next = revealCell(next, n, rng);
    if (next.status === 'lost' || next.status === 'won') break;
  }
  return next;
}

export function toggleFlag(state: MinadoState, i: number): MinadoState {
  if (state.status === 'won' || state.status === 'lost' || state.cells[i].revealed) return state;
  const cells = state.cells.map((c, j) => (j === i ? { ...c, flagged: !c.flagged } : c));
  return { ...state, cells };
}

export function flagsUsed(state: MinadoState): number {
  return state.cells.filter(c => c.flagged).length;
}
