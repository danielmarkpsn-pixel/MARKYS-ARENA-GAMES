import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction, compareScore, createHand, decideBot, evaluate, legalActions, potTotal,
} from '../src/games/pokerEngine.ts';

const C = (rank, suit) => ({ rank, suit });
const seeded = (seed) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const seats = (stacks) => stacks.map((stack, i) => ({
  id: `p${i}`, name: `P${i}`, isBot: i > 0, stack,
}));

test('avaliador: categorias e nomes em pt-BR', () => {
  const royal = evaluate([C(14, 'espadas'), C(13, 'espadas'), C(12, 'espadas'), C(11, 'espadas'), C(10, 'espadas'), C(2, 'copas'), C(3, 'paus')]);
  assert.equal(royal.category, 8);
  assert.match(royal.name, /Straight flush real/);
  const wheel = evaluate([C(14, 'copas'), C(2, 'ouros'), C(3, 'paus'), C(4, 'espadas'), C(5, 'copas'), C(13, 'ouros'), C(13, 'paus')]);
  assert.equal(wheel.category, 4);
  assert.deepEqual(wheel.score, [4, 5]); // roda vale sequência até cinco
  const quads = evaluate([C(9, 'espadas'), C(9, 'copas'), C(9, 'ouros'), C(9, 'paus'), C(14, 'copas'), C(2, 'ouros'), C(3, 'paus')]);
  assert.match(quads.name, /Quadra de noves/);
  const boat = evaluate([C(13, 'espadas'), C(13, 'copas'), C(13, 'ouros'), C(4, 'paus'), C(4, 'copas'), C(4, 'ouros'), C(2, 'paus')]);
  assert.deepEqual(boat.score, [6, 13, 4]); // trinca maior manda, segundo par vira o par
  const flush = evaluate([C(14, 'ouros'), C(11, 'ouros'), C(8, 'ouros'), C(5, 'ouros'), C(3, 'ouros'), C(13, 'paus'), C(13, 'espadas')]);
  assert.equal(flush.category, 5);
  const twoPair = evaluate([C(14, 'espadas'), C(14, 'copas'), C(7, 'ouros'), C(7, 'paus'), C(13, 'copas'), C(2, 'ouros'), C(3, 'paus')]);
  assert.match(twoPair.name, /Dois pares, ases e setes/);
});

test('avaliador: kickers decidem', () => {
  const board = [C(13, 'espadas'), C(9, 'copas'), C(7, 'ouros'), C(4, 'paus'), C(2, 'espadas')];
  const aceKicker = evaluate([C(13, 'copas'), C(14, 'ouros'), ...board]);
  const queenKicker = evaluate([C(13, 'ouros'), C(12, 'paus'), ...board]);
  assert.ok(compareScore(aceKicker.score, queenKicker.score) > 0);
  const chopA = evaluate([C(14, 'copas'), C(12, 'ouros'), ...board]);
  const chopB = evaluate([C(14, 'ouros'), C(12, 'paus'), ...board]);
  assert.equal(compareScore(chopA.score, chopB.score), 0);
});

test('blinds e ordem pré-flop em mesa de 6', () => {
  const st = createHand(seats([1000, 1000, 1000, 1000, 1000, 1000]), 0, 10, 20, seeded(7));
  assert.equal(st.players[1].bet, 10); // small blind à esquerda do dealer
  assert.equal(st.players[2].bet, 20); // big blind
  assert.equal(st.toAct, 3); // UTG fala primeiro
  assert.equal(potTotal(st), 30);
});

test('heads-up: dealer é small blind e fala primeiro', () => {
  const st = createHand(seats([1000, 1000]), 0, 10, 20, seeded(7));
  assert.equal(st.players[0].bet, 10);
  assert.equal(st.players[1].bet, 20);
  assert.equal(st.toAct, 0);
  // SB paga, BB tem opção de check e a rodada fecha
  let next = applyAction(st, 0, { type: 'call' });
  assert.equal(next.toAct, 1);
  next = applyAction(next, 1, { type: 'check' });
  assert.equal(next.street, 'flop');
  assert.equal(next.board.length, 3);
  assert.equal(next.toAct, 1); // pós-flop o BB fala primeiro no heads-up
});

test('raise mínimo e re-raise mínimo', () => {
  let st = createHand(seats([1000, 1000, 1000, 1000, 1000, 1000]), 0, 10, 20, seeded(11));
  assert.equal(legalActions(st, 3).minRaiseTo, 40); // BB 20 + aumento mínimo 20
  st = applyAction(st, 3, { type: 'raise', to: 100 }); // aumento de 80
  assert.equal(st.toAct, 4);
  assert.equal(legalActions(st, 4).minRaiseTo, 180); // 100 + 80
  assert.equal(legalActions(st, 4).toCall, 100);
});

test('all-in curto não reabre a aposta', () => {
  // P3 raise 100; P4 all-in 130 (aumento incompleto de 30 < 80);
  // quem já pagou os 100 só pode pagar os 30 ou foldar.
  let st = createHand(seats([1000, 1000, 1000, 1000, 130, 1000]), 0, 10, 20, seeded(13));
  st = applyAction(st, 3, { type: 'raise', to: 100 });
  st = applyAction(st, 4, { type: 'raise', to: 130 });
  st = applyAction(st, 5, { type: 'call' });
  st = applyAction(st, 0, { type: 'call' });
  st = applyAction(st, 1, { type: 'call' });
  st = applyAction(st, 2, { type: 'call' });
  assert.equal(st.toAct, 3);
  const legal = legalActions(st, 3);
  assert.equal(legal.toCall, 30);
  assert.equal(legal.canRaise, false);
});

test('side pots: curto all-in só disputa o pote principal', () => {
  // Três jogadores all-in pré-flop com pilhas 100/300/300: pote principal
  // 300 (3×100) e lateral 400 (2×200). Conservação total conferida.
  let st = createHand(seats([100, 300, 300]), 0, 10, 20, seeded(17));
  // dealer P0, SB P1, BB P2; UTG é o próprio P0
  st = applyAction(st, 0, { type: 'raise', to: 100 }); // all-in curto
  st = applyAction(st, 1, { type: 'call' });
  st = applyAction(st, 2, { type: 'raise', to: 300 }); // all-in
  st = applyAction(st, 1, { type: 'call' }); // all-in 300
  assert.equal(st.street, 'showdown');
  assert.equal(st.board.length, 5);
  assert.equal(st.pots.length, 2);
  assert.deepEqual(st.pots.map(p => p.amount).sort((a, b) => a - b), [300, 400]);
  const lateral = st.pots.find(p => p.amount === 400);
  assert.ok(!lateral.winners.includes(0));
  assert.equal(st.players.reduce((s, p) => s + p.stack, 0), 700);
});

test('aposta não paga volta para quem apostou', () => {
  let st = createHand(seats([1000, 1000, 1000]), 0, 10, 20, seeded(19));
  st = applyAction(st, 0, { type: 'raise', to: 200 }); // P0 é UTG com 3 jogadores? dealer 0, SB 1, BB 2, UTG 0
  st = applyAction(st, 1, { type: 'fold' });
  st = applyAction(st, 2, { type: 'fold' });
  assert.equal(st.street, 'showdown');
  assert.equal(st.showdown, false);
  // Ganhou os blinds (30) e recuperou a própria aposta
  assert.equal(st.players[0].stack, 1030);
  assert.equal(st.players.reduce((s, p) => s + p.stack, 0), 3000);
});

test('simulação bot×bot: 2000 mãos sem travar e fichas conservadas', () => {
  const rng = seeded(42);
  const table = seats([1000, 1000, 1000, 1000, 1000, 1000]);
  let dealer = 0;
  for (let hand = 0; hand < 2000; hand++) {
    for (const seat of table) if (seat.stack < 20) seat.stack = 1000; // recarga fictícia
    const before = table.reduce((s, p) => s + p.stack, 0);
    let st = createHand(table, dealer, 10, 20, rng);
    let guard = 0;
    while (st.street !== 'showdown' && st.street !== 'ended') {
      assert.ok(++guard < 500, `mão ${hand} travou`);
      assert.notEqual(st.toAct, null);
      const idx = st.toAct;
      st = applyAction(st, idx, decideBot(st, idx, ['facil', 'medio', 'dificil'][idx % 3], rng));
    }
    assert.equal(st.players.reduce((s, p) => s + p.stack, 0), before, `fichas na mão ${hand}`);
    st.players.forEach((p, i) => { table[i].stack = p.stack; });
    dealer = (dealer + 1) % 6;
  }
});
