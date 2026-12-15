// Motor de Dominó duplo-seis (28 peças), Você contra a CPU:
// 7 peças para cada um, monte de 14 para comprar, abertura pela maior
// carroça (ou maior soma, se ninguém tiver carroça), jogada nas duas
// pontas, passe com monte vazio e placar por rodadas calculado na UI.
// Motor puro e imutável: nenhuma função altera o estado recebido.
export type Player = 'you' | 'cpu';
export type Tile = { a: number; b: number }; // sempre a <= b fora da cadeia
export type PlacedTile = { left: number; right: number; by: Player };
export type End = 'left' | 'right';
export type Play = { tile: Tile; end: End };
export type Level = 'facil' | 'medio' | 'dificil';
export type RoundResult = {
  winner: Player | 'draw';
  points: number;
  reason: 'empty' | 'blocked';
  handPoints: Record<Player, number>;
};
export type LastAction = {
  player: Player;
  type: 'open' | 'play' | 'draw' | 'pass';
  tile?: Tile;
  end?: End;
};
export type GameState = {
  hands: Record<Player, Tile[]>;
  boneyard: Tile[];
  chain: PlacedTile[];
  turn: Player;
  phase: 'playing' | 'roundOver';
  result: RoundResult | null;
  opening: { player: Player; tile: Tile; byDouble: boolean };
  lastAction: LastAction | null;
};
export type Action =
  | { type: 'play'; player: Player; play: Play }
  | { type: 'draw'; player: Player }
  | { type: 'pass'; player: Player };

export const opponent = (p: Player): Player => (p === 'you' ? 'cpu' : 'you');
export const tileKey = (t: Tile): string => `${t.a}-${t.b}`;
export const tilePoints = (t: Tile): number => t.a + t.b;
export const isDouble = (t: Tile): boolean => t.a === t.b;
export const handPoints = (hand: Tile[]): number => hand.reduce((sum, t) => sum + tilePoints(t), 0);

export function allTiles(): Tile[] {
  const tiles: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ a, b });
  return tiles;
}

export function shuffle(tiles: Tile[], rng: () => number = Math.random): Tile[] {
  const out = [...tiles];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Quem abre: maior carroça entre as duas mãos; sem carroça, a peça de
// maior soma (desempate pela maior ponta, depois por quem é "you").
export function chooseOpening(hands: Record<Player, Tile[]>): { player: Player; tile: Tile; byDouble: boolean } {
  let best: { player: Player; tile: Tile; score: number } | null = null;
  for (const player of ['you', 'cpu'] as Player[]) {
    for (const tile of hands[player]) {
      const score = isDouble(tile) ? 1000 + tile.a * 10 : tilePoints(tile) * 10 + tile.b;
      if (!best || score > best.score) best = { player, tile, score };
    }
  }
  if (!best) throw new Error('mãos vazias: ninguém pode abrir');
  return { player: best.player, tile: best.tile, byDouble: isDouble(best.tile) };
}

// Distribui a partir de um baralho já embaralhado: 7 suas, 7 da CPU,
// 14 no monte. A peça de abertura já entra no centro e a vez passa
// para o outro jogador.
export function dealFromDeck(deck: Tile[]): GameState {
  if (deck.length !== 28) throw new Error('o dominó duplo-seis tem 28 peças');
  const hands: Record<Player, Tile[]> = { you: deck.slice(0, 7), cpu: deck.slice(7, 14) };
  const boneyard = deck.slice(14);
  const opening = chooseOpening(hands);
  hands[opening.player] = hands[opening.player].filter(t => tileKey(t) !== tileKey(opening.tile));
  return {
    hands,
    boneyard,
    chain: [{ left: opening.tile.a, right: opening.tile.b, by: opening.player }],
    turn: opponent(opening.player),
    phase: 'playing',
    result: null,
    opening,
    lastAction: { player: opening.player, type: 'open', tile: opening.tile },
  };
}

export function deal(rng: () => number = Math.random): GameState {
  return dealFromDeck(shuffle(allTiles(), rng));
}

export function chainEnds(chain: PlacedTile[]): { left: number; right: number } | null {
  if (chain.length === 0) return null;
  return { left: chain[0].left, right: chain[chain.length - 1].right };
}

export function legalPlays(state: GameState, player: Player): Play[] {
  if (state.phase !== 'playing') return [];
  const ends = chainEnds(state.chain);
  const plays: Play[] = [];
  for (const tile of state.hands[player]) {
    if (!ends) {
      plays.push({ tile, end: 'right' });
      continue;
    }
    if (tile.a === ends.left || tile.b === ends.left) plays.push({ tile, end: 'left' });
    if (tile.a === ends.right || tile.b === ends.right) plays.push({ tile, end: 'right' });
  }
  return plays;
}

export const canPlay = (state: GameState, player: Player): boolean => legalPlays(state, player).length > 0;

function clone(state: GameState): GameState {
  return {
    ...state,
    hands: { you: [...state.hands.you], cpu: [...state.hands.cpu] },
    boneyard: [...state.boneyard],
    chain: [...state.chain],
  };
}

function blockedResult(state: GameState): RoundResult {
  const points = { you: handPoints(state.hands.you), cpu: handPoints(state.hands.cpu) };
  if (points.you === points.cpu) return { winner: 'draw', points: 0, reason: 'blocked', handPoints: points };
  const winner: Player = points.you < points.cpu ? 'you' : 'cpu';
  return { winner, points: Math.abs(points.you - points.cpu), reason: 'blocked', handPoints: points };
}

// Travou: monte vazio e ninguém tem peça para as pontas.
function checkBlocked(state: GameState): GameState {
  if (state.phase !== 'playing' || state.boneyard.length > 0) return state;
  if (canPlay(state, 'you') || canPlay(state, 'cpu')) return state;
  return { ...state, phase: 'roundOver', result: blockedResult(state) };
}

export function playTile(state: GameState, player: Player, play: Play): GameState {
  if (state.phase !== 'playing') throw new Error('a rodada já terminou');
  if (state.turn !== player) throw new Error('não é a vez deste jogador');
  const legal = legalPlays(state, player).some(p => tileKey(p.tile) === tileKey(play.tile) && p.end === play.end);
  if (!legal) throw new Error(`peça ${tileKey(play.tile)} não encaixa na ponta ${play.end}`);
  const next = clone(state);
  next.hands[player] = next.hands[player].filter(t => tileKey(t) !== tileKey(play.tile));
  const ends = chainEnds(next.chain);
  if (!ends) {
    next.chain = [{ left: play.tile.a, right: play.tile.b, by: player }];
  } else if (play.end === 'left') {
    const other = play.tile.a === ends.left ? play.tile.b : play.tile.a;
    next.chain = [{ left: other, right: ends.left, by: player }, ...next.chain];
  } else {
    const other = play.tile.a === ends.right ? play.tile.b : play.tile.a;
    next.chain = [...next.chain, { left: ends.right, right: other, by: player }];
  }
  next.lastAction = { player, type: 'play', tile: play.tile, end: play.end };
  if (next.hands[player].length === 0) {
    const loser = opponent(player);
    next.phase = 'roundOver';
    next.result = {
      winner: player,
      points: handPoints(next.hands[loser]),
      reason: 'empty',
      handPoints: { you: handPoints(next.hands.you), cpu: handPoints(next.hands.cpu) },
    };
    return next;
  }
  next.turn = opponent(player);
  return checkBlocked(next);
}

export function drawTile(state: GameState, player: Player): GameState {
  if (state.phase !== 'playing') throw new Error('a rodada já terminou');
  if (state.turn !== player) throw new Error('não é a vez deste jogador');
  if (canPlay(state, player)) throw new Error('quem tem jogada não compra do monte');
  if (state.boneyard.length === 0) throw new Error('o monte acabou: é passar a vez');
  const next = clone(state);
  const tile = next.boneyard.pop() as Tile;
  next.hands[player] = [...next.hands[player], tile];
  next.lastAction = { player, type: 'draw' };
  return next;
}

export function passTurn(state: GameState, player: Player): GameState {
  if (state.phase !== 'playing') throw new Error('a rodada já terminou');
  if (state.turn !== player) throw new Error('não é a vez deste jogador');
  if (canPlay(state, player)) throw new Error('quem tem jogada não passa a vez');
  if (state.boneyard.length > 0) throw new Error('com monte na mesa, compra-se antes de passar');
  const next = clone(state);
  next.turn = opponent(player);
  next.lastAction = { player, type: 'pass' };
  return checkBlocked(next);
}

// --- CPU -----------------------------------------------------------------
// Fácil: quase aleatório. Médio: livra-se das peças pesadas e carroças.
// Difícil: pesa a peça, a flexibilidade da própria mão nas pontas que
// deixa e quantas peças ainda não vistas encaixam nessas pontas (ponta
// "morta" para o oponente vale mais).
function resultingEnds(state: GameState, play: Play): { left: number; right: number } {
  const ends = chainEnds(state.chain) ?? { left: play.tile.a, right: play.tile.b };
  const other = play.end === 'left'
    ? (play.tile.a === ends.left ? play.tile.b : play.tile.a)
    : (play.tile.a === ends.right ? play.tile.b : play.tile.a);
  return play.end === 'left' ? { left: other, right: ends.right } : { left: ends.left, right: other };
}

function scorePlay(state: GameState, player: Player, play: Play, level: Level): number {
  const heavy = tilePoints(play.tile) + (isDouble(play.tile) ? 5 : 0);
  if (level === 'medio') return heavy;
  const ends = resultingEnds(state, play);
  const remaining = state.hands[player].filter(t => tileKey(t) !== tileKey(play.tile));
  if (remaining.length === 0) return 1000;
  // Flexibilidade: quantas peças restantes encaixariam nas novas pontas.
  const flexibility = remaining.filter(t =>
    t.a === ends.left || t.b === ends.left || t.a === ends.right || t.b === ends.right).length;
  // Peças não vistas (mão do oponente + monte): quanto menos encaixam nas
  // pontas deixadas, menor a chance de o oponente responder.
  const seen = new Set<string>([
    ...state.chain.map(p => tileKey({ a: Math.min(p.left, p.right), b: Math.max(p.left, p.right) })),
    ...state.hands[player].map(tileKey),
  ]);
  const unseen = allTiles().filter(t => !seen.has(tileKey(t)));
  const opponentOptions = unseen.filter(t =>
    t.a === ends.left || t.b === ends.left || t.a === ends.right || t.b === ends.right).length;
  const sameEnds = ends.left === ends.right ? 3 : 0;
  return heavy * 2 + flexibility * 4 - opponentOptions + sameEnds;
}

export function choosePlay(state: GameState, player: Player, level: Level, rng: () => number = Math.random): Play | null {
  const plays = legalPlays(state, player);
  if (plays.length === 0) return null;
  if (level === 'facil') return plays[Math.floor(rng() * plays.length)];
  let best: Play[] = [];
  let bestScore = -Infinity;
  for (const play of plays) {
    const score = scorePlay(state, player, play, level) + rng() * 1.5;
    if (score > bestScore) { bestScore = score; best = [play]; }
    else if (score === bestScore) best.push(play);
  }
  return best[Math.floor(rng() * best.length)];
}

// Próxima ação de um jogador controlado pela CPU: joga se puder, compra
// se não puder e houver monte, passa se o monte acabou.
export function chooseAction(state: GameState, player: Player, level: Level, rng: () => number = Math.random): Action | null {
  if (state.phase !== 'playing' || state.turn !== player) return null;
  const play = choosePlay(state, player, level, rng);
  if (play) return { type: 'play', player, play };
  if (state.boneyard.length > 0) return { type: 'draw', player };
  return { type: 'pass', player };
}

export function applyAction(state: GameState, action: Action): GameState {
  if (action.type === 'play') return playTile(state, action.player, action.play);
  if (action.type === 'draw') return drawTile(state, action.player);
  return passTurn(state, action.player);
}

// Total de peças contabilizadas: sempre 28 (mãos + monte + cadeia).
export function countAllTiles(state: GameState): number {
  return state.hands.you.length + state.hands.cpu.length + state.boneyard.length + state.chain.length;
}
