// Motor puro da Paciência clássica (Klondike): monte, descarte, 7 colunas
// alternando cores e 4 fundações por naipe do ás ao rei.

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Card = { id: string; suit: Suit; rank: number; faceUp: boolean };
export type PacienciaState = {
  stock: Card[]; waste: Card[]; foundations: Card[][]; tableau: Card[][];
  moves: number; won: boolean;
};
export type Source =
  | { type: 'waste' }
  | { type: 'tableau'; col: number; index: number }
  | { type: 'foundation'; pile: number };
export type Target = { type: 'tableau'; col: number } | { type: 'foundation'; pile: number };

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const SUIT_SYMBOL: Record<Suit, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
export const isRed = (suit: Suit) => suit === 'hearts' || suit === 'diamonds';
export const rankLabel = (rank: number) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rank - 1];

export function buildDeck(): Card[] {
  return SUITS.flatMap(suit =>
    Array.from({ length: 13 }, (_, i) => ({ id: `${suit}-${i + 1}`, suit, rank: i + 1, faceUp: false })));
}

export function createPaciencia(rng: () => number = Math.random): PacienciaState {
  const deck = buildDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: Card[][] = [];
  for (let col = 0; col < 7; col++) {
    const pile = deck.splice(0, col + 1);
    pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
    tableau.push(pile);
  }
  return { stock: deck, waste: [], foundations: [[], [], [], []], tableau, moves: 0, won: false };
}

const clone = (s: PacienciaState): PacienciaState => ({
  stock: s.stock.map(c => ({ ...c })), waste: s.waste.map(c => ({ ...c })),
  foundations: s.foundations.map(p => p.map(c => ({ ...c }))),
  tableau: s.tableau.map(p => p.map(c => ({ ...c }))),
  moves: s.moves, won: s.won,
});

export function drawStock(state: PacienciaState): PacienciaState {
  if (state.won) return state;
  const next = clone(state);
  if (next.stock.length > 0) {
    const card = next.stock.pop()!;
    next.waste.push({ ...card, faceUp: true });
  } else if (next.waste.length > 0) {
    next.stock = next.waste.reverse().map(c => ({ ...c, faceUp: false }));
    next.waste = [];
  } else return state;
  next.moves++;
  return next;
}

export function canPlaceOnTableau(card: Card, pile: Card[]): boolean {
  if (pile.length === 0) return card.rank === 13;
  const top = pile[pile.length - 1];
  return top.faceUp && isRed(top.suit) !== isRed(card.suit) && card.rank === top.rank - 1;
}

export function canPlaceOnFoundation(card: Card, pile: Card[]): boolean {
  if (pile.length === 0) return card.rank === 1;
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

function movingCards(state: PacienciaState, from: Source): Card[] | null {
  if (from.type === 'waste') {
    const top = state.waste[state.waste.length - 1];
    return top ? [top] : null;
  }
  if (from.type === 'foundation') {
    const pile = state.foundations[from.pile];
    const top = pile[pile.length - 1];
    return top ? [top] : null;
  }
  const pile = state.tableau[from.col];
  if (from.index < 0 || from.index >= pile.length || !pile[from.index].faceUp) return null;
  const cards = pile.slice(from.index);
  for (let i = 1; i < cards.length; i++)
    if (isRed(cards[i].suit) === isRed(cards[i - 1].suit) || cards[i].rank !== cards[i - 1].rank - 1) return null;
  return cards;
}

/** Move se for legal; devolve o mesmo estado se não for. Vira a carta exposta. */
export function moveCards(state: PacienciaState, from: Source, to: Target): PacienciaState {
  if (state.won) return state;
  if (from.type === 'tableau' && to.type === 'tableau' && from.col === to.col) return state;
  const cards = movingCards(state, from);
  if (!cards) return state;
  if (to.type === 'foundation') {
    if (cards.length !== 1 || !canPlaceOnFoundation(cards[0], state.foundations[to.pile])) return state;
  } else if (!canPlaceOnTableau(cards[0], state.tableau[to.col])) return state;

  const next = clone(state);
  if (from.type === 'waste') next.waste.pop();
  else if (from.type === 'foundation') next.foundations[from.pile].pop();
  else {
    next.tableau[from.col].splice(from.index);
    const pile = next.tableau[from.col];
    if (pile.length > 0 && !pile[pile.length - 1].faceUp)
      pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
  }
  const moved = cards.map(c => ({ ...c, faceUp: true }));
  if (to.type === 'foundation') next.foundations[to.pile].push(...moved);
  else next.tableau[to.col].push(...moved);
  next.moves++;
  next.won = next.foundations.every(p => p.length === 13);
  return next;
}

/** Duplo toque: manda pra fundação certa, se couber. */
export function autoFoundation(state: PacienciaState, from: Source): PacienciaState {
  for (let pile = 0; pile < 4; pile++) {
    const next = moveCards(state, from, { type: 'foundation', pile });
    if (next !== state) return next;
  }
  return state;
}
