// Motor puro da Batalha Naval clássica: posicionamento, tiros, turno
// extra no acerto e CPU em 3 níveis sem enxergar a frota do jogador.
// Regra da casa: navios podem encostar um no outro, nunca se sobrepor.
export const BOARD_SIZE = 10;

export type Orientation = 'h' | 'v';
export type Level = 'facil' | 'medio' | 'dificil';
export type Side = 'you' | 'cpu';
export type Coord = { r: number; c: number };

export type ShipDef = { id: string; name: string; size: number };
export const FLEET: ShipDef[] = [
  { id: 'porta-avioes', name: 'Porta-aviões', size: 5 },
  { id: 'encouracado', name: 'Encouraçado', size: 4 },
  { id: 'cruzador', name: 'Cruzador', size: 3 },
  { id: 'submarino', name: 'Submarino', size: 3 },
  { id: 'destruidor', name: 'Destruidor', size: 2 },
];

export type PlacedShip = {
  id: string;
  name: string;
  size: number;
  r: number;
  c: number;
  orientation: Orientation;
};

export type ShotResult = 'miss' | 'hit' | 'sunk' | 'win' | 'invalid';

export type BoardState = {
  ships: PlacedShip[];
  shots: Record<string, 'miss' | 'hit'>;
};

export type BattleState = {
  you: BoardState;
  cpu: BoardState;
  turn: Side;
  winner: Side | null;
  lastShot: { side: Side; r: number; c: number; result: ShotResult } | null;
};

export const keyOf = (r: number, c: number) => `${r},${c}`;
export const coordLabel = (r: number, c: number) => `${'ABCDEFGHIJ'[c]}${r + 1}`;

export function shipCells(ship: PlacedShip): Coord[] {
  return Array.from({ length: ship.size }, (_, i) => ({
    r: ship.r + (ship.orientation === 'v' ? i : 0),
    c: ship.c + (ship.orientation === 'h' ? i : 0),
  }));
}

export function canPlace(
  ships: PlacedShip[],
  size: number,
  r: number,
  c: number,
  orientation: Orientation,
  ignoreId?: string,
): boolean {
  const endR = r + (orientation === 'v' ? size - 1 : 0);
  const endC = c + (orientation === 'h' ? size - 1 : 0);
  if (r < 0 || c < 0 || endR >= BOARD_SIZE || endC >= BOARD_SIZE) return false;
  const occupied = new Set<string>();
  for (const ship of ships) {
    if (ship.id === ignoreId) continue;
    for (const cell of shipCells(ship)) occupied.add(keyOf(cell.r, cell.c));
  }
  for (let i = 0; i < size; i++) {
    const cellR = r + (orientation === 'v' ? i : 0);
    const cellC = c + (orientation === 'h' ? i : 0);
    if (occupied.has(keyOf(cellR, cellC))) return false;
  }
  return true;
}

export function placeShip(
  ships: PlacedShip[],
  def: ShipDef,
  r: number,
  c: number,
  orientation: Orientation,
): PlacedShip[] | null {
  if (!canPlace(ships, def.size, r, c, orientation, def.id)) return null;
  return [
    ...ships.filter(s => s.id !== def.id),
    { id: def.id, name: def.name, size: def.size, r, c, orientation },
  ];
}

export function randomFleet(rng: () => number = Math.random): PlacedShip[] {
  let ships: PlacedShip[] = [];
  for (const def of FLEET) {
    for (let attempt = 0; attempt < 1000; attempt++) {
      const orientation: Orientation = rng() < 0.5 ? 'h' : 'v';
      const r = Math.floor(rng() * BOARD_SIZE);
      const c = Math.floor(rng() * BOARD_SIZE);
      const placed = placeShip(ships, def, r, c, orientation);
      if (placed) { ships = placed; break; }
      if (attempt === 999) throw new Error('Não foi possível posicionar a frota');
    }
  }
  return ships;
}

export function createBattle(
  playerShips: PlacedShip[],
  cpuShips: PlacedShip[] = randomFleet(),
): BattleState {
  return {
    you: { ships: playerShips, shots: {} },
    cpu: { ships: cpuShips, shots: {} },
    turn: 'you',
    winner: null,
    lastShot: null,
  };
}

export function shipAt(board: BoardState, r: number, c: number): PlacedShip | undefined {
  return board.ships.find(ship => shipCells(ship).some(cell => cell.r === r && cell.c === c));
}

export function isSunk(board: BoardState, ship: PlacedShip): boolean {
  return shipCells(ship).every(cell => board.shots[keyOf(cell.r, cell.c)] === 'hit');
}

export function sunkShips(board: BoardState): PlacedShip[] {
  return board.ships.filter(ship => isSunk(board, ship));
}

export function fleetAlive(board: BoardState): boolean {
  return board.ships.some(ship => !isSunk(board, ship));
}

export function shoot(
  state: BattleState,
  attacker: Side,
  r: number,
  c: number,
): { state: BattleState; result: ShotResult; ship?: PlacedShip } {
  const defender: Side = attacker === 'you' ? 'cpu' : 'you';
  const target = state[defender];
  if (
    state.winner || state.turn !== attacker ||
    r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE ||
    target.shots[keyOf(r, c)]
  ) {
    return { state, result: 'invalid' };
  }
  const ship = shipAt(target, r, c);
  const shots = { ...target.shots, [keyOf(r, c)]: ship ? 'hit' as const : 'miss' as const };
  const nextTarget: BoardState = { ...target, shots };
  let result: ShotResult = ship ? 'hit' : 'miss';
  if (ship && isSunk(nextTarget, ship)) result = fleetAlive(nextTarget) ? 'sunk' : 'win';
  const next: BattleState = {
    ...state,
    [defender]: nextTarget,
    // Acerto (inclusive afundar) mantém a vez; água passa.
    turn: result === 'miss' ? defender : attacker,
    winner: result === 'win' ? attacker : null,
    lastShot: { side: attacker, r, c, result },
  };
  return { state: next, result, ship };
}

// --- CPU: decide só pelo que já foi revelado (tiros e navios afundados) ---

function openCells(board: BoardState): Coord[] {
  const cells: Coord[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!board.shots[keyOf(r, c)]) cells.push({ r, c });
    }
  }
  return cells;
}

// Acertos em navios ainda não afundados: o alvo atual da CPU.
function unsunkHits(board: BoardState): Coord[] {
  const sunkCells = new Set<string>();
  for (const ship of sunkShips(board)) {
    for (const cell of shipCells(ship)) sunkCells.add(keyOf(cell.r, cell.c));
  }
  const hits: Coord[] = [];
  for (const [key, value] of Object.entries(board.shots)) {
    if (value !== 'hit' || sunkCells.has(key)) continue;
    const [r, c] = key.split(',').map(Number);
    hits.push({ r, c });
  }
  return hits;
}

function pick(cells: Coord[], rng: () => number): Coord | null {
  if (cells.length === 0) return null;
  return cells[Math.floor(rng() * cells.length)];
}

function targetCandidates(board: BoardState, hits: Coord[], smart: boolean): Coord[] {
  const open = new Set(openCells(board).map(cell => keyOf(cell.r, cell.c)));
  const candidates = new Map<string, Coord>();
  const add = (r: number, c: number) => {
    if (open.has(keyOf(r, c))) candidates.set(keyOf(r, c), { r, c });
  };
  if (smart && hits.length >= 2) {
    // Linha de acertos: estende nas pontas da fileira/coluna dominante.
    const rows = new Map<number, number[]>();
    const cols = new Map<number, number[]>();
    for (const hit of hits) {
      rows.set(hit.r, [...(rows.get(hit.r) ?? []), hit.c]);
      cols.set(hit.c, [...(cols.get(hit.c) ?? []), hit.r]);
    }
    for (const [r, cs] of rows) {
      if (cs.length >= 2) { add(r, Math.min(...cs) - 1); add(r, Math.max(...cs) + 1); }
    }
    for (const [c, rs] of cols) {
      if (rs.length >= 2) { add(Math.min(...rs) - 1, c); add(Math.max(...rs) + 1, c); }
    }
    if (candidates.size > 0) return [...candidates.values()];
  }
  for (const hit of hits) {
    add(hit.r - 1, hit.c); add(hit.r + 1, hit.c);
    add(hit.r, hit.c - 1); add(hit.r, hit.c + 1);
  }
  return [...candidates.values()];
}

export function cpuShot(
  board: BoardState,
  level: Level,
  rng: () => number = Math.random,
): Coord | null {
  const open = openCells(board);
  if (open.length === 0) return null;
  const hits = unsunkHits(board);
  if (hits.length > 0) {
    // Fácil ignora o alvo na maioria das vezes; Médio/Difícil perseguem.
    const pursue = level === 'facil' ? rng() < 0.35 : true;
    if (pursue) {
      const shot = pick(targetCandidates(board, hits, level === 'dificil'), rng);
      if (shot) return shot;
    }
  }
  if (level === 'dificil') {
    // Caça em xadrez: todo navio de 2+ casas cruza uma casa par.
    const parity = open.filter(cell => (cell.r + cell.c) % 2 === 0);
    return pick(parity.length > 0 ? parity : open, rng);
  }
  return pick(open, rng);
}
