// Motor puro do 21 (Blackjack) contra a banca.
// Fichas fictícias da Arena: sem dinheiro real, sem aposta de verdade.
export type Suit = 'espadas' | 'copas' | 'ouros' | 'paus';
export interface Card { rank: string; suit: Suit; value: number }

const RANKS: [string, number][] = [
  ['A', 11], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7],
  ['8', 8], ['9', 9], ['10', 10], ['J', 10], ['Q', 10], ['K', 10],
];
const SUITS: Suit[] = ['espadas', 'copas', 'ouros', 'paus'];

export function newDeck(rng: () => number = Math.random): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const [rank, value] of RANKS) deck.push({ rank, suit, value });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Valor da mão: ás vale 11 e cai para 1 quando estouraria. */
export function handValue(hand: Card[]): { total: number; soft: boolean } {
  let total = hand.reduce((sum, c) => sum + c.value, 0);
  let aces = hand.filter(c => c.rank === 'A').length;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}

/**
 * Total para mostrar na tela: mão soft (ás valendo 11) abaixo de 21 aparece
 * como "7/17" — vale o menor ou o maior total. Blackjack e mão dura mostram
 * só o total.
 */
export function formatHandTotal(hand: Card[]): string {
  const { total, soft } = handValue(hand);
  return soft && total < 21 ? `${total - 10}/${total}` : String(total);
}

/** Fichas para mostrar na tela, inclusive meia ficha do blackjack 3:2 (37,5). */
export function formatChips(amount: number): string {
  return amount.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export function isBlackjack(hand: Card[]): boolean {
  return hand.length === 2 && handValue(hand).total === 21;
}

export function isBust(hand: Card[]): boolean {
  return handValue(hand).total > 21;
}

/** A banca compra até 17 e para em qualquer 17 (inclusive soft). */
export function dealerShouldHit(hand: Card[]): boolean {
  return handValue(hand).total < 17;
}

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'dealerBust';

/**
 * Fecha a rodada e devolve o resultado e o lucro em fichas
 * (positivo = jogador recebe além da aposta; a aposta em si volta
 * separadamente no empate/vitória, tratado pela tela).
 */
export function settle(player: Card[], dealer: Card[], bet: number): { outcome: Outcome; profit: number } {
  const p = handValue(player).total;
  const d = handValue(dealer).total;
  const pBj = isBlackjack(player);
  const dBj = isBlackjack(dealer);
  if (p > 21) return { outcome: 'bust', profit: -bet };
  if (pBj && dBj) return { outcome: 'push', profit: 0 };
  // 3:2 exato, sem comer meia ficha: aposta de 25 paga 37,5.
  if (pBj) return { outcome: 'blackjack', profit: bet * 1.5 };
  if (dBj) return { outcome: 'lose', profit: -bet };
  if (d > 21) return { outcome: 'dealerBust', profit: bet };
  if (p > d) return { outcome: 'win', profit: bet };
  if (p < d) return { outcome: 'lose', profit: -bet };
  return { outcome: 'push', profit: 0 };
}
