// Motor puro de Texas Hold'em (sem React): baralho, avaliador de 7 cartas,
// fluxo de apostas com all-in e side pots, e decisão dos bots.
// Fichas são fictícias. Nenhuma função lê cartas alheias para decidir:
// o bot só enxerga as próprias cartas e as comunitárias.

export type Suit = 'espadas' | 'copas' | 'ouros' | 'paus';
export interface Card { rank: number; suit: Suit } // rank 2..14 (11=J, 12=Q, 13=K, 14=A)
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'ended';
export type BotLevel = 'facil' | 'medio' | 'dificil';
export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; to: number }; // raise "to": total da aposta nesta rodada

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  stack: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  bet: number;       // apostado nesta rodada
  committed: number; // apostado na mão inteira
  acted: boolean;    // já agiu desde a última aposta/aumento completo
  canRaise: boolean; // aposta pode ser reaberta para este jogador
  lastAction: string;
  sittingOut: boolean;
}

export interface PotResult {
  amount: number;
  winners: number[]; // índices dos jogadores
  handName: string;
}

export interface HandState {
  players: PlayerState[];
  board: Card[];
  deck: Card[];
  dealerIdx: number;
  street: Street;
  currentBet: number;
  lastRaiseSize: number;
  smallBlind: number;
  bigBlind: number;
  toAct: number | null;
  pots: PotResult[];
  resultText: string;
  showdown: boolean;
}

export const SUITS: Suit[] = ['espadas', 'copas', 'ouros', 'paus'];
export const RANK_LABEL: Record<number, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};
const RANK_NAME: Record<number, string> = {
  2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete',
  8: 'oito', 9: 'nove', 10: 'dez', 11: 'valete', 12: 'dama', 13: 'rei', 14: 'ás',
};
const RANK_PLURAL: Record<number, string> = {
  2: 'dois', 3: 'três', 4: 'quatros', 5: 'cincos', 6: 'seis', 7: 'setes',
  8: 'oitos', 9: 'noves', 10: 'dez', 11: 'valetes', 12: 'damas', 13: 'reis', 14: 'ases',
};

export function newDeck(rng: () => number = Math.random): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// ---------- Avaliador de mão (5 a 7 cartas) ----------

export interface HandValue {
  category: number; // 8 straight flush ... 0 carta alta
  score: number[];  // vetor comparável: [categoria, ...desempates]
  name: string;
}

const CATEGORY_NAME = [
  'Carta alta', 'Um par', 'Dois pares', 'Trinca', 'Sequência',
  'Flush', 'Full house', 'Quadra', 'Straight flush',
];

export function evaluate(cards: Card[]): HandValue {
  const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
  // Flush: naipe com 5+ cartas
  let flushRanks: number[] | null = null;
  for (const suit of SUITS) {
    const suited = cards.filter(c => c.suit === suit).map(c => c.rank).sort((a, b) => b - a);
    if (suited.length >= 5) flushRanks = suited;
  }
  const straightHigh = (pool: number[]): number => {
    const set = new Set(pool);
    if (set.has(14)) set.add(1); // roda A-2-3-4-5
    for (let high = 14; high >= 5; high--) {
      let ok = true;
      for (let r = high; r > high - 5; r--) if (!set.has(r)) { ok = false; break; }
      if (ok) return high;
    }
    return 0;
  };
  if (flushRanks) {
    const sf = straightHigh(flushRanks);
    if (sf) return { category: 8, score: [8, sf], name: sf === 14 ? 'Straight flush real' : `Straight flush até ${RANK_NAME[sf]}` };
  }
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);
  const kickers = (exclude: number[], n: number) =>
    ranks.filter(r => !exclude.includes(r)).slice(0, n);

  if (groups[0].count === 4) {
    const quad = groups[0].rank;
    return { category: 7, score: [7, quad, ...kickers([quad], 1)], name: `Quadra de ${RANK_PLURAL[quad]}` };
  }
  if (groups[0].count === 3 && groups[1] && groups[1].count >= 2) {
    return {
      category: 6, score: [6, groups[0].rank, groups[1].rank],
      name: `Full house de ${RANK_PLURAL[groups[0].rank]} com ${RANK_PLURAL[groups[1].rank]}`,
    };
  }
  if (flushRanks) {
    return { category: 5, score: [5, ...flushRanks.slice(0, 5)], name: `Flush de ${RANK_NAME[flushRanks[0]]}` };
  }
  const straight = straightHigh(ranks);
  if (straight) {
    return { category: 4, score: [4, straight], name: `Sequência até ${RANK_NAME[straight]}` };
  }
  if (groups[0].count === 3) {
    const trip = groups[0].rank;
    return { category: 3, score: [3, trip, ...kickers([trip], 2)], name: `Trinca de ${RANK_PLURAL[trip]}` };
  }
  const pairs = groups.filter(g => g.count === 2).map(g => g.rank).sort((a, b) => b - a);
  if (pairs.length >= 2) {
    const [hi, lo] = pairs;
    return { category: 2, score: [2, hi, lo, ...kickers([hi, lo], 1)], name: `Dois pares, ${RANK_PLURAL[hi]} e ${RANK_PLURAL[lo]}` };
  }
  if (pairs.length === 1) {
    const pair = pairs[0];
    return { category: 1, score: [1, pair, ...kickers([pair], 3)], name: `Par de ${RANK_PLURAL[pair]}` };
  }
  return { category: 0, score: [0, ...ranks.slice(0, 5)], name: `${CATEGORY_NAME[0]} ${RANK_NAME[ranks[0]]}` };
}

export function compareScore(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// ---------- Construção da mão ----------

export interface SeatSetup { id: string; name: string; isBot: boolean; stack: number }

function clone(state: HandState): HandState {
  return {
    ...state,
    players: state.players.map(p => ({ ...p, hole: [...p.hole] })),
    board: [...state.board],
    deck: [...state.deck],
    pots: state.pots.map(p => ({ ...p, winners: [...p.winners] })),
  };
}

const active = (p: PlayerState) => !p.sittingOut && !p.folded;
const canAct = (p: PlayerState) => active(p) && !p.allIn;
const needsAction = (state: HandState, p: PlayerState) =>
  canAct(p) && (!p.acted || p.bet < state.currentBet);

function nextIndex(state: HandState, from: number, pred: (p: PlayerState) => boolean): number | null {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (pred(state.players[idx])) return idx;
  }
  return null;
}

function postBlind(state: HandState, idx: number, amount: number, label: string) {
  const p = state.players[idx];
  const paid = Math.min(amount, p.stack);
  p.stack -= paid;
  p.bet += paid;
  p.committed += paid;
  if (p.stack === 0) p.allIn = true;
  p.lastAction = label;
}

export function createHand(
  seats: SeatSetup[], dealerIdx: number,
  smallBlind = 10, bigBlind = 20,
  rng: () => number = Math.random,
): HandState {
  const players: PlayerState[] = seats.map(s => ({
    id: s.id, name: s.name, isBot: s.isBot, stack: s.stack,
    hole: [], folded: s.stack <= 0, allIn: false, bet: 0, committed: 0,
    acted: false, canRaise: true, lastAction: '', sittingOut: s.stack <= 0,
  }));
  const state: HandState = {
    players, board: [], deck: newDeck(rng), dealerIdx,
    street: 'preflop', currentBet: 0, lastRaiseSize: bigBlind,
    smallBlind, bigBlind, toAct: null, pots: [], resultText: '', showdown: false,
  };
  const inHand = players.filter(p => !p.sittingOut);
  if (inHand.length < 2) { state.street = 'ended'; return state; }
  // Dealer precisa estar na mão
  while (players[state.dealerIdx].sittingOut) {
    state.dealerIdx = (state.dealerIdx + 1) % players.length;
  }
  for (const p of players) if (!p.sittingOut) p.hole = [state.deck.pop()!, state.deck.pop()!];

  let sbIdx: number; let bbIdx: number;
  if (inHand.length === 2) {
    sbIdx = state.dealerIdx; // heads-up: dealer é o small blind
    bbIdx = nextIndex(state, sbIdx, p => !p.sittingOut)!;
  } else {
    sbIdx = nextIndex(state, state.dealerIdx, p => !p.sittingOut)!;
    bbIdx = nextIndex(state, sbIdx, p => !p.sittingOut)!;
  }
  postBlind(state, sbIdx, smallBlind, 'Small blind');
  postBlind(state, bbIdx, bigBlind, 'Big blind');
  state.currentBet = Math.max(...players.map(p => p.bet));
  // Pré-flop: heads-up o dealer/SB fala primeiro; mesa cheia, UTG (depois do BB)
  const firstFrom = inHand.length === 2 ? bbIdx : bbIdx;
  state.toAct = nextIndex(state, firstFrom, p => needsAction(state, p));
  if (state.toAct === null) advance(state);
  return state;
}

export function potTotal(state: HandState): number {
  return state.players.reduce((sum, p) => sum + p.committed, 0);
}

export interface Legal {
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number; // all-in
}

export function legalActions(state: HandState, idx: number): Legal {
  const p = state.players[idx];
  const toCall = Math.max(0, state.currentBet - p.bet);
  const maxRaiseTo = p.bet + p.stack;
  const minRaiseTo = Math.min(maxRaiseTo, state.currentBet + state.lastRaiseSize);
  return {
    toCall,
    canCheck: toCall === 0,
    canRaise: p.canRaise && maxRaiseTo > state.currentBet,
    minRaiseTo,
    maxRaiseTo,
  };
}

function commit(state: HandState, idx: number, amount: number) {
  const p = state.players[idx];
  const paid = Math.min(amount, p.stack);
  p.stack -= paid;
  p.bet += paid;
  p.committed += paid;
  if (p.stack === 0) p.allIn = true;
  return paid;
}

export function applyAction(stateIn: HandState, idx: number, action: Action): HandState {
  const state = clone(stateIn);
  if (state.toAct !== idx || state.street === 'showdown' || state.street === 'ended') return state;
  const p = state.players[idx];
  const legal = legalActions(state, idx);

  if (action.type === 'fold') {
    p.folded = true;
    p.acted = true;
    p.lastAction = 'Fold';
  } else if (action.type === 'check') {
    if (!legal.canCheck) return stateIn;
    p.acted = true;
    p.canRaise = false;
    p.lastAction = 'Check';
  } else if (action.type === 'call') {
    commit(state, idx, legal.toCall);
    p.acted = true;
    p.canRaise = false;
    p.lastAction = p.allIn ? 'All-in' : `Call ${p.bet}`;
  } else if (action.type === 'raise') {
    const to = Math.max(0, Math.min(action.to, legal.maxRaiseTo));
    if (!legal.canRaise || to <= state.currentBet) return stateIn;
    const raiseSize = to - state.currentBet;
    commit(state, idx, to - p.bet);
    const fullRaise = raiseSize >= state.lastRaiseSize;
    if (fullRaise) {
      state.lastRaiseSize = raiseSize;
      // Aumento completo reabre a aposta para todos os outros
      for (const other of state.players) {
        if (other !== p && canAct(other)) { other.acted = false; other.canRaise = true; }
      }
    }
    // Aumento incompleto (all-in curto) não reabre: quem já agiu só paga ou folda
    state.currentBet = to;
    p.acted = true;
    p.canRaise = false;
    p.lastAction = p.allIn ? `All-in ${to}` : (state.currentBet === to && raiseSize === to ? `Aposta ${to}` : `Raise ${to}`);
  }

  const remaining = state.players.filter(active);
  if (remaining.length === 1) {
    settle(state, false);
    return state;
  }
  const next = nextIndex(state, idx, q => needsAction(state, q));
  if (next !== null) {
    state.toAct = next;
    return state;
  }
  advance(state);
  return state;
}

// Fecha a rodada: distribui a próxima rua ou vai ao showdown.
// Se ninguém mais pode apostar (all-ins), abre o board inteiro.
function advance(state: HandState) {
  for (;;) {
    if (state.street === 'river') { settle(state, true); return; }
    const order: Street[] = ['preflop', 'flop', 'turn', 'river'];
    state.street = order[order.indexOf(state.street) + 1];
    const dealCount = state.street === 'flop' ? 3 : 1;
    for (let i = 0; i < dealCount; i++) state.board.push(state.deck.pop()!);
    for (const p of state.players) {
      p.bet = 0;
      p.acted = false;
      p.canRaise = true;
      if (active(p) && !p.allIn) p.lastAction = '';
    }
    state.currentBet = 0;
    state.lastRaiseSize = state.bigBlind;
    const actors = state.players.filter(canAct);
    if (actors.length >= 2) {
      state.toAct = nextIndex(state, state.dealerIdx, q => needsAction(state, q));
      return;
    }
    // 0 ou 1 jogador com fichas: sem mais apostas, segue abrindo o board
    state.toAct = null;
  }
}

function settle(state: HandState, showdown: boolean) {
  state.street = 'showdown';
  state.showdown = showdown;
  state.toAct = null;

  // Devolve aposta não paga: excesso único do maior contribuinte vivo
  const alive = state.players.filter(active);
  const committedSorted = state.players.map(p => p.committed).sort((a, b) => b - a);
  if (committedSorted.length > 1 && committedSorted[0] > committedSorted[1]) {
    const top = state.players.find(p => p.committed === committedSorted[0])!;
    if (!top.folded) {
      const refund = committedSorted[0] - committedSorted[1];
      top.stack += refund;
      top.committed -= refund;
    }
  }

  // Side pots por camadas de contribuição
  const levels = [...new Set(state.players.map(p => p.committed).filter(c => c > 0))].sort((a, b) => a - b);
  const pots: PotResult[] = [];
  let previous = 0;
  for (const level of levels) {
    const contributors = state.players.filter(p => p.committed >= level);
    const amount = (level - previous) * contributors.length;
    previous = level;
    if (amount <= 0) continue;
    const eligible = contributors
      .map(p => state.players.indexOf(p))
      .filter(i => !state.players[i].folded);
    if (eligible.length === 0) continue; // camada só de foldados não existe após o reembolso
    let winners: number[];
    let handName = '';
    if (!showdown || eligible.length === 1) {
      winners = eligible.length === 1 ? eligible : alive.map(p => state.players.indexOf(p));
    } else {
      let best: HandValue | null = null;
      winners = [];
      for (const i of eligible) {
        const value = evaluate([...state.players[i].hole, ...state.board]);
        if (!best || compareScore(value.score, best.score) > 0) {
          best = value; winners = [i];
        } else if (compareScore(value.score, best.score) === 0) {
          winners.push(i);
        }
      }
      handName = best!.name;
    }
    // Ficha ímpar: primeiros à esquerda do dealer levam o resto
    const ordered = [...winners].sort((a, b) => {
      const da = (a - state.dealerIdx + state.players.length) % state.players.length;
      const db = (b - state.dealerIdx + state.players.length) % state.players.length;
      return da - db;
    });
    const share = Math.floor(amount / ordered.length);
    let remainder = amount - share * ordered.length;
    for (const i of ordered) {
      state.players[i].stack += share + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
    }
    pots.push({ amount, winners: ordered, handName });
  }
  state.pots = pots;
  const names = [...new Set(pots.flatMap(p => p.winners))].map(i => state.players[i].name);
  const totalWon = pots.reduce((s, p) => s + p.amount, 0);
  const mainHand = pots.find(p => p.handName)?.handName;
  state.resultText = showdown
    ? `${names.join(' e ')} ${names.length > 1 ? 'dividem' : 'vence'} ${totalWon}${mainHand ? ` · ${mainHand}` : ''}`
    : `${names[0]} vence ${totalWon} sem showdown`;
}

// ---------- IA dos bots ----------

// Fórmula de Chen para força pré-flop (aprox. -1..20)
export function chenScore(hole: Card[]): number {
  const [a, b] = [...hole].sort((x, y) => y.rank - x.rank);
  const highValue = a.rank === 14 ? 10 : a.rank === 13 ? 8 : a.rank === 12 ? 7 : a.rank === 11 ? 6 : a.rank / 2;
  if (a.rank === b.rank) return Math.max(5, highValue * 2);
  let score = highValue;
  if (a.suit === b.suit) score += 2;
  const gap = a.rank - b.rank - 1;
  score -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && a.rank < 12) score += 1; // potencial de sequência
  return score;
}

// Força pós-flop 0..1: mão feita + draws, sem ler cartas alheias
export function postflopStrength(hole: Card[], board: Card[]): number {
  const value = evaluate([...hole, ...board]);
  const categoryBase = [0.08, 0.38, 0.62, 0.76, 0.86, 0.9, 0.96, 0.99, 1][value.category];
  let strength = categoryBase;
  if (value.category === 1) {
    // Par: valoriza par alto / top pair usando a própria mão
    const pairRank = value.score[1];
    const boardMax = Math.max(...board.map(c => c.rank));
    const usesHole = hole.some(c => c.rank === pairRank);
    strength = !usesHole ? 0.22 : pairRank >= boardMax ? 0.55 : pairRank >= 10 ? 0.45 : 0.36;
    // Kicker forte ajuda um pouco
    const kicker = Math.max(...hole.map(c => c.rank));
    if (usesHole && kicker === 14) strength += 0.04;
  }
  if (value.category === 0) {
    const high = Math.max(...hole.map(c => c.rank));
    strength = high === 14 ? 0.16 : high >= 12 ? 0.12 : 0.07;
  }
  if (board.length < 5 && value.category < 4) {
    const all = [...hole, ...board];
    // Flush draw
    for (const suit of SUITS) {
      if (all.filter(c => c.suit === suit).length === 4) strength += board.length === 3 ? 0.18 : 0.14;
    }
    // Straight draw: janela de 5 com 4 ranks distintos
    const set = new Set(all.map(c => c.rank));
    if (set.has(14)) set.add(1);
    for (let high = 14; high >= 5; high--) {
      let hits = 0;
      for (let r = high; r > high - 5; r--) if (set.has(r)) hits++;
      if (hits === 4) { strength += board.length === 3 ? 0.14 : 0.1; break; }
    }
  }
  return Math.min(1, strength);
}

interface BotProfile { looseness: number; aggression: number; bluff: number; callStation: number }
const PROFILES: Record<BotLevel, BotProfile> = {
  facil: { looseness: 0.34, aggression: 0.25, bluff: 0.01, callStation: 0.35 },
  medio: { looseness: 0.16, aggression: 0.55, bluff: 0.05, callStation: 0.12 },
  dificil: { looseness: 0.04, aggression: 0.8, bluff: 0.11, callStation: 0.03 },
};

export function decideBot(
  state: HandState, idx: number, level: BotLevel,
  rng: () => number = Math.random,
): Action {
  const p = state.players[idx];
  const legal = legalActions(state, idx);
  const profile = PROFILES[level];
  const pot = potTotal(state);
  const opponents = state.players.filter(q => active(q) && q !== p).length;

  let strength: number;
  if (state.street === 'preflop') {
    strength = Math.max(0, Math.min(1, (chenScore(p.hole) + 1) / 17));
    // Posição tardia joga mais mãos
    const distFromDealer = (idx - state.dealerIdx + state.players.length) % state.players.length;
    if (distFromDealer >= state.players.length - 2) strength += 0.05;
  } else {
    strength = postflopStrength(p.hole, state.board);
    // Mais oponentes pedem mão mais forte
    strength -= Math.max(0, opponents - 1) * (level === 'facil' ? 0.01 : 0.035);
  }
  strength += (rng() - 0.5) * (level === 'facil' ? 0.22 : level === 'medio' ? 0.12 : 0.06);

  const bluffing = rng() < profile.bluff && legal.canRaise && state.currentBet <= pot;
  const effective = bluffing ? 0.85 : strength;

  const raiseTo = (fraction: number): Action => {
    const target = Math.round((state.currentBet + Math.max(state.bigBlind, pot * fraction)) / 5) * 5;
    const to = Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, target));
    return { type: 'raise', to };
  };

  if (legal.toCall === 0) {
    const betThreshold = 0.52 - profile.aggression * 0.14;
    if (legal.canRaise && effective > betThreshold && rng() < 0.35 + profile.aggression * 0.6) {
      return raiseTo(effective > 0.8 ? 0.75 : 0.5);
    }
    return { type: 'check' };
  }

  const potOdds = legal.toCall / (pot + legal.toCall);
  const callThreshold = potOdds + 0.08 - profile.looseness * 0.5;
  const raiseThreshold = 0.72 - profile.aggression * 0.1;

  if (legal.canRaise && effective > raiseThreshold && rng() < 0.3 + profile.aggression * 0.65) {
    return raiseTo(effective > 0.88 ? 1 : 0.65);
  }
  if (effective > callThreshold || rng() < profile.callStation * (legal.toCall <= state.bigBlind * 2 ? 1 : 0.3)) {
    // Não paga all-in gigante com mão fraca
    if (legal.toCall > p.stack * 0.6 && effective < 0.55 && !bluffing) return { type: 'fold' };
    return { type: 'call' };
  }
  return { type: 'fold' };
}
