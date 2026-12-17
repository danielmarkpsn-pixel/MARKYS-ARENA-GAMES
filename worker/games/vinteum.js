// 21 (blackjack) online — mesa compartilhada contra a banca da casa.
// Regras declaradas (mesmas do solo, src/games/vinteUmEngine.ts):
// - fichas fictícias: 500 para cada um, aposta FIXA de 50 por rodada
//   (sem escolha de aposta; a aposta não sai do saldo ao distribuir,
//   o lucro/prejuízo entra no fechamento da rodada);
// - decisões simultâneas e independentes: pedir / parar / dobrar
//   (dobrar só na primeira decisão, com 2 cartas, se as fichas cobrem
//   a aposta dobrada; recebe 1 carta e para);
// - mão aberta na mesa, como cassino: os dois veem as cartas um do outro;
//   a carta fechada da banca e o baralho NUNCA saem do servidor antes
//   do fechamento da rodada;
// - blackjack paga 3:2; banca compra até 17 e para em qualquer 17
//   (inclusive soft), e só joga se houver mão viva sem blackjack;
// - blackjack da banca na distribuição encerra a rodada na hora
//   (quem tem blackjack empata, os demais perdem);
// - rodada seguinte: os dois pedem {type:'nova-rodada'} depois do
//   fechamento; quando o segundo pede, distribui na hora;
// - partida: 10 rodadas, ou encerra antes se alguém ficar sem fichas
//   para cobrir a aposta fixa (< 50). Mais fichas vence; empate possível.
// Baralho novo embaralhado no servidor a cada rodada (ctx.random).
// Movimentos: {type:'pedir'|'parar'|'dobrar'|'nova-rodada'}.

const START_CHIPS = 500;
const BET = 50;
const TOTAL_HANDS = 10;
const SIDES = ['x', 'o'];
const other = (side) => (side === 'x' ? 'o' : 'x');
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

const RANKS = [
  ['A', 11], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7],
  ['8', 8], ['9', 9], ['10', 10], ['J', 10], ['Q', 10], ['K', 10],
];
const SUITS = ['espadas', 'copas', 'ouros', 'paus'];

function shuffledDeck(random) {
  const deck = [];
  for (const suit of SUITS) for (const [rank, value] of RANKS) deck.push({ rank, suit, value });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Valor da mão: ás vale 11 e cai para 1 quando estouraria (total macio). */
function handValue(hand) {
  let total = hand.reduce((sum, c) => sum + c.value, 0);
  let aces = hand.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}
const isBlackjack = (hand) => hand.length === 2 && handValue(hand).total === 21;

/** Distribui uma rodada nova sobre o estado (fichas e número da rodada ficam). */
function deal(state, ctx) {
  const deck = shuffledDeck(ctx.random);
  // Ordem da mesa: x, o, banca aberta, x, o, banca fechada.
  state.hands = { x: [deck[0], deck[3]], o: [deck[1], deck[4]] };
  state.dealer = [deck[2], deck[5]];
  state.deck = deck.slice(6);
  state.bets = { x: BET, o: BET };
  state.doubled = { x: false, o: false };
  state.ready = { x: false, o: false };
  state.phase = 'deciding';
  state.settlement = null;
  state.status = {
    x: isBlackjack(state.hands.x) ? 'blackjack' : 'playing',
    o: isBlackjack(state.hands.o) ? 'blackjack' : 'playing',
  };
  // Blackjack da banca (ou os dois de blackjack): fecha sem decisão.
  if (isBlackjack(state.dealer)
    || (state.status.x === 'blackjack' && state.status.o === 'blackjack')) {
    settleHand(state);
  }
}

/** Fecha a rodada: banca joga se preciso, paga cada mão e atualiza fichas. */
function settleHand(state) {
  const dealer = state.dealer;
  const live = SIDES.some((s) => state.status[s] === 'stood');
  if (live && !isBlackjack(dealer)) {
    while (handValue(dealer).total < 17 && state.deck.length > 0) {
      dealer.push(state.deck.shift());
    }
  }
  const dTotal = handValue(dealer).total;
  const per = {};
  for (const side of SIDES) {
    const hand = state.hands[side];
    const bet = state.bets[side];
    const total = handValue(hand).total;
    let outcome; let delta;
    if (total > 21) { outcome = 'bust'; delta = -bet; }
    else if (isBlackjack(hand) && isBlackjack(dealer)) { outcome = 'push'; delta = 0; }
    else if (isBlackjack(hand)) { outcome = 'blackjack'; delta = bet * 1.5; }
    else if (isBlackjack(dealer)) { outcome = 'lose'; delta = -bet; }
    else if (dTotal > 21) { outcome = 'dealerBust'; delta = bet; }
    else if (total > dTotal) { outcome = 'win'; delta = bet; }
    else if (total < dTotal) { outcome = 'lose'; delta = -bet; }
    else { outcome = 'push'; delta = 0; }
    state.chips[side] += delta;
    per[side] = { outcome, delta, total };
  }
  state.phase = 'settled';
  state.settlement = {
    dealerTotal: dTotal,
    dealerBlackjack: isBlackjack(dealer),
    per,
    winners: SIDES.filter((s) => per[s].delta > 0),
  };
  // Fim da partida: última rodada ou alguém sem cobrir a aposta fixa.
  if (state.handNumber >= TOTAL_HANDS || SIDES.some((s) => state.chips[s] < BET)) {
    state.over = true;
  }
}

function outcomeOf(state) {
  if (!state.over) return { finished: false, winnerSide: null, result: null };
  const winnerSide = state.chips.x === state.chips.o
    ? null
    : (state.chips.x > state.chips.o ? 'x' : 'o');
  return { finished: true, winnerSide, result: winnerSide ? 'win' : 'draw' };
}

const clone = (state) => JSON.parse(JSON.stringify(state));

export const game = {
  id: 'vinteum',
  simultaneous: true,

  initialState(ctx) {
    const state = {
      chips: { x: START_CHIPS, o: START_CHIPS },
      handNumber: 1,
      over: false,
    };
    deal(state, ctx);
    return state;
  },

  applyMove(state, side, move, ctx) {
    if (!SIDES.includes(side)) throw bad('Lado inválido.');
    if (!move || typeof move.type !== 'string') throw bad('Jogada inválida.');
    const s = clone(state);
    if (s.over) throw bad('A partida já terminou.', 409);

    if (move.type === 'nova-rodada') {
      if (s.phase !== 'settled') {
        throw bad('A rodada ainda não fechou: decidam as mãos primeiro.', 409);
      }
      if (s.ready[side]) throw bad('Você já pediu a próxima rodada.', 409);
      s.ready[side] = true;
      if (s.ready.x && s.ready.o) {
        s.handNumber += 1;
        deal(s, ctx); // pode fechar na distribuição (blackjack da banca)
      }
      return { state: s, ...outcomeOf(s) };
    }

    if (!['pedir', 'parar', 'dobrar'].includes(move.type)) {
      throw bad('Jogada inválida: use pedir, parar, dobrar ou nova-rodada.');
    }
    if (s.phase !== 'deciding') throw bad('A rodada já fechou.', 409);
    if (s.status[side] !== 'playing') {
      throw bad('Sua mão já terminou nesta rodada.', 409);
    }
    const hand = s.hands[side];

    if (move.type === 'parar') {
      s.status[side] = 'stood';
    } else if (move.type === 'dobrar') {
      if (hand.length !== 2) throw bad('Só dá para dobrar na primeira decisão.', 409);
      if (s.chips[side] < BET * 2) {
        throw bad('Fichas insuficientes para dobrar a aposta.', 409);
      }
      s.bets[side] = BET * 2;
      s.doubled[side] = true;
      hand.push(s.deck.shift());
      s.status[side] = handValue(hand).total > 21 ? 'bust' : 'stood';
    } else { // pedir
      hand.push(s.deck.shift());
      const total = handValue(hand).total;
      if (total > 21) s.status[side] = 'bust';
      else if (total === 21) s.status[side] = 'stood';
    }

    if (SIDES.every((p) => s.status[p] !== 'playing')) settleHand(s);
    return { state: s, ...outcomeOf(s) };
  },

  view(state, side) {
    const revealed = state.phase === 'settled';
    const seat = (p) => {
      const { total, soft } = handValue(state.hands[p]);
      return {
        hand: state.hands[p].map((c) => ({ ...c })),
        total,
        soft,
        status: state.status[p],
        bet: state.bets[p],
        doubled: state.doubled[p],
        chips: state.chips[p],
        ready: state.ready[p],
      };
    };
    const dealerCards = revealed
      ? state.dealer.map((c) => ({ ...c }))
      : [{ ...state.dealer[0] }, null]; // fechada nunca vaza antes do fim
    const dealerShown = revealed ? state.dealer : [state.dealer[0]];
    const dv = handValue(dealerShown);
    return {
      handNumber: state.handNumber,
      totalHands: TOTAL_HANDS,
      bet: BET,
      phase: state.phase,
      over: state.over,
      mySide: side,
      players: { x: seat('x'), o: seat('o') },
      dealer: {
        cards: dealerCards,
        total: dv.total,
        soft: dv.soft,
        revealed,
      },
      settlement: state.settlement ? clone(state.settlement) : null,
    };
  },
};
