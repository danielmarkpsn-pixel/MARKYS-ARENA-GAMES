// Testes da Frente C: 21 mesa compartilhada + Sinuca por tacadas.
// Importa os módulos worker/games/*.js direto (contrato todos-online).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game as vinteum } from '../worker/games/vinteum.js';
import { game as sinuca } from '../worker/games/sinuca.js';

// random falso: 0,999... mantém o baralho na ordem de construção
// (espadas A..K, copas A..K, ...), então a distribuição é conhecida:
// x = A♠ 4♠ (15 macio), o = 2♠ 5♠ (7), banca = 3♠ aberta + 6♠ fechada (9),
// próximas cartas do baralho: 7♠, 8♠, 9♠, 10♠, J♠...
const ctxFixo = { now: 0, random: () => 0.999999 };
const card = (rank, suit = 'espadas') => ({
  rank, suit,
  value: rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank),
});

test('21: rodada completa com baralho forçado, banca para no 17+, fichas certas', () => {
  let s = vinteum.initialState(ctxFixo);
  assert.equal(vinteum.simultaneous, true);
  assert.deepEqual(s.chips, { x: 500, o: 500 });
  assert.equal(s.phase, 'deciding');

  // x pede: A+4+7 = 12 duro. o dobra: 2+5+8 = 15 e para com aposta 100.
  s = vinteum.applyMove(s, 'x', { type: 'pedir' }, ctxFixo).state;
  assert.equal(vinteum.view(s, 'x').players.x.total, 12);
  s = vinteum.applyMove(s, 'o', { type: 'dobrar' }, ctxFixo).state;
  assert.equal(s.status.o, 'stood');
  assert.equal(s.bets.o, 100);

  // x para em 12: os dois fecharam, banca 9 compra 9♠ = 18 e para.
  const r = vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo);
  s = r.state;
  assert.equal(r.finished, false);
  assert.equal(s.phase, 'settled');
  assert.equal(s.settlement.dealerTotal, 18);
  assert.deepEqual(s.chips, { x: 450, o: 400 }); // −50 e −100 (dobrada)
  const v = vinteum.view(s, 'o');
  assert.equal(v.dealer.revealed, true);
  assert.equal(v.dealer.cards.length, 3);
  assert.equal(v.settlement.per.o.delta, -100);
});

test('21: carta fechada da banca e baralho não vazam na view', () => {
  const s = vinteum.initialState(ctxFixo);
  for (const side of ['x', 'o']) {
    const v = vinteum.view(s, side);
    assert.equal(v.dealer.cards[1], null);
    assert.equal(v.dealer.total, 3); // só a aberta
    const json = JSON.stringify(v);
    assert.ok(!json.includes('"rank":"6"'), 'carta fechada (6♠) vazou');
    assert.ok(!json.includes('"rank":"K"'), 'baralho vazou');
    assert.ok(!json.includes('deck'), 'baralho vazou');
    // Mão do oponente é aberta (mesa de cassino), de propósito.
    assert.equal(v.players.x.hand.length, 2);
    assert.equal(v.players.o.hand.length, 2);
  }
});

test('21: pedir depois de parar, dobrar tarde e nova rodada cedo são recusados', () => {
  let s = vinteum.initialState(ctxFixo);
  assert.throws(() => vinteum.applyMove(s, 'x', { type: 'nova-rodada' }, ctxFixo), /ainda não fechou/);
  s = vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo).state;
  assert.throws(() => vinteum.applyMove(s, 'x', { type: 'pedir' }, ctxFixo), /já terminou/);
  assert.throws(() => vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo), /já terminou/);
  // o pede uma carta (2+5+7=14) e aí não pode mais dobrar.
  s = vinteum.applyMove(s, 'o', { type: 'pedir' }, ctxFixo).state;
  assert.throws(() => vinteum.applyMove(s, 'o', { type: 'dobrar' }, ctxFixo), /primeira decisão/);
  assert.throws(() => vinteum.applyMove(s, 'o', { type: 'split' }, ctxFixo), /inválida/);
});

test('21: estourar encerra a mão; blackjack paga 3:2', () => {
  // Estado montado à mão: x de blackjack, o com 19, banca 17.
  let s = vinteum.initialState(ctxFixo);
  s.hands = { x: [card('A'), card('K')], o: [card('10'), card('9')] };
  s.dealer = [card('10', 'copas'), card('7', 'copas')];
  s.status = { x: 'blackjack', o: 'playing' };
  s = vinteum.applyMove(s, 'o', { type: 'parar' }, ctxFixo).state;
  assert.equal(s.settlement.per.x.outcome, 'blackjack');
  assert.deepEqual(s.chips, { x: 575, o: 550 }); // +75 (3:2 de 50) e +50

  // Estouro: x com 16 pede um K e fecha a mão na hora.
  s = vinteum.initialState(ctxFixo);
  s.hands.x = [card('10'), card('6')];
  s.deck = [card('K', 'copas'), ...s.deck];
  s = vinteum.applyMove(s, 'x', { type: 'pedir' }, ctxFixo).state;
  assert.equal(s.status.x, 'bust');
  assert.throws(() => vinteum.applyMove(s, 'x', { type: 'pedir' }, ctxFixo), /já terminou/);
});

test('21: nova rodada só com os dois pedindo; fim em 10 rodadas e sem fichas', () => {
  let s = vinteum.initialState(ctxFixo);
  s = vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo).state;
  s = vinteum.applyMove(s, 'o', { type: 'parar' }, ctxFixo).state;
  assert.equal(s.phase, 'settled');
  s = vinteum.applyMove(s, 'x', { type: 'nova-rodada' }, ctxFixo).state;
  assert.equal(s.handNumber, 1); // ainda esperando o oponente
  assert.throws(() => vinteum.applyMove(s, 'x', { type: 'nova-rodada' }, ctxFixo), /já pediu/);
  s = vinteum.applyMove(s, 'o', { type: 'nova-rodada' }, ctxFixo).state;
  assert.equal(s.handNumber, 2);
  assert.equal(s.phase, 'deciding');

  // Décima rodada fecha a partida: mais fichas vence.
  s.handNumber = 10;
  s.chips = { x: 600, o: 500 };
  s.hands = { x: [card('10'), card('9')], o: [card('10', 'copas'), card('8', 'copas')] };
  s.dealer = [card('10', 'ouros'), card('7', 'ouros')];
  s.status = { x: 'playing', o: 'playing' };
  s.phase = 'deciding';
  s = vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo).state;
  const fim = vinteum.applyMove(s, 'o', { type: 'parar' }, ctxFixo);
  assert.equal(fim.finished, true);
  assert.equal(fim.winnerSide, 'x'); // 650 × 550
  assert.equal(fim.result, 'win');
  assert.throws(() => vinteum.applyMove(fim.state, 'x', { type: 'nova-rodada' }, ctxFixo), /já terminou/);

  // Sem fichas para a aposta fixa também encerra, com empate possível.
  s = vinteum.initialState(ctxFixo);
  s.chips = { x: 50, o: 100 };
  s.hands = { x: [card('10'), card('6')], o: [card('10', 'copas'), card('7', 'copas')] };
  s.dealer = [card('10', 'ouros'), card('9', 'ouros')];
  s.status = { x: 'playing', o: 'playing' };
  s = vinteum.applyMove(s, 'x', { type: 'parar' }, ctxFixo).state;
  const quebrou = vinteum.applyMove(s, 'o', { type: 'parar' }, ctxFixo);
  assert.equal(quebrou.finished, true); // x zerou (50 − 50)
  assert.equal(quebrou.winnerSide, 'o');
});

// ---------- Sinuca ----------

// Monta a tacada declarada a partir do estado: todas as bolas ativas nas
// posições atuais, menos as encaçapadas, com ajustes opcionais.
function tacada(state, { pocketed = [], firstContact = 1, cuePocketed = false, foul = null, move = {} } = {}) {
  const balls = state.balls
    .filter(b => b.active && !pocketed.includes(b.id) && !(cuePocketed && b.id === 0))
    .map(b => ({ id: b.id, x: move[b.id]?.x ?? b.x, y: move[b.id]?.y ?? b.y }));
  return { type: 'tacada', balls, pocketed, firstContact, cuePocketed, foul };
}

test('sinuca: saída encaçapando continua com mesa aberta; grupo define e continua', () => {
  let s = sinuca.initialState();
  assert.equal(s.balls.filter(b => b.active).length, 16);
  assert.equal(s.turnSide, 'x');

  // Fora da vez é recusado pelo próprio módulo.
  assert.throws(() => sinuca.applyMove(s, 'o', tacada(s)), /sua vez/);

  // Saída: encaçapa a 1 (lisa), mesa continua aberta e x segue.
  let r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [1], firstContact: 1 }));
  s = r.state;
  assert.equal(r.finished, false);
  assert.equal(r.nextTurn, 'x');
  assert.deepEqual(s.groups, { x: null, o: null });
  assert.equal(s.balls.find(b => b.id === 1).active, false);

  // Fora da saída, encaçapa a 3: x fica com as lisas e continua.
  r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [3], firstContact: 3 }));
  s = r.state;
  assert.deepEqual(s.groups, { x: 'solids', o: 'stripes' });
  assert.equal(r.nextTurn, 'x');
  assert.equal(sinuca.view(s, 'o').players.x.remaining, 5);

  // Encaçapa só bola do oponente (11): fica fora, mas a vez passa.
  r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [11], firstContact: 2 }));
  s = r.state;
  assert.equal(r.nextTurn, 'o');
  assert.equal(s.balls.find(b => b.id === 11).active, false);
  assert.equal(s.ballInHand, false);
});

test('sinuca: falta passa a vez com bola na mão, mesmo declarando sem falta', () => {
  let s = sinuca.initialState();
  s = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [1], firstContact: 1 })).state;
  s = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [3], firstContact: 3 })).state;
  // x é lisas; primeiro contato numa listrada = falta derivada no servidor.
  const r = sinuca.applyMove(s, 'x', tacada(s, { firstContact: 9, foul: null }));
  s = r.state;
  assert.equal(r.nextTurn, 'o');
  assert.equal(s.ballInHand, true);
  assert.equal(s.balls.find(b => b.id === 0).active, false);
  assert.match(s.lastShot.foul, /bola errada/);

  // o coloca a branca onde quer (bola na mão) e encaçapa uma listrada.
  const comBranca = tacada(s, { pocketed: [9], firstContact: 9 });
  comBranca.balls.push({ id: 0, x: 300, y: 200 });
  const r2 = sinuca.applyMove(s, 'o', comBranca);
  assert.equal(r2.nextTurn, 'o'); // encaçapou do grupo: continua
  assert.equal(r2.state.ballInHand, false);
  assert.equal(r2.state.balls.find(b => b.id === 0).active, true);

  // Branca na caçapa também é falta e passa a vez.
  const r3 = sinuca.applyMove(r2.state, 'o',
    tacada(r2.state, { firstContact: 10, cuePocketed: true }));
  assert.equal(r3.nextTurn, 'x');
  assert.equal(r3.state.ballInHand, true);
  assert.match(r3.state.lastShot.foul, /branca na caçapa/);
});

test('sinuca: 8 cedo perde, 8 no fim sem falta vence, 8 na saída volta ao ponto', () => {
  // 8 na saída: volta ao ponto, partida segue, mesa aberta.
  let s = sinuca.initialState();
  let r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [8, 1], firstContact: 1 }));
  s = r.state;
  assert.equal(r.finished, false);
  assert.equal(s.balls.find(b => b.id === 8).active, true);
  assert.equal(r.nextTurn, 'x'); // encaçapou a 1 na saída

  // 8 antes de limpar o grupo: derrota de quem tacou.
  s = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [3], firstContact: 3 })).state;
  r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [8], firstContact: 2 }));
  assert.equal(r.finished, true);
  assert.equal(r.winnerSide, 'o');
  assert.equal(r.result, 'win');
  assert.throws(() => sinuca.applyMove(r.state, 'o', tacada(r.state)), /já terminou/);

  // Grupo limpo + 8 sem falta: vitória. (Estado montado: só branca e 8.)
  s = sinuca.initialState();
  s.breakShot = false;
  s.groups = { x: 'solids', o: 'stripes' };
  s.balls = s.balls.map(b => ({ ...b, active: b.id === 0 || b.id === 8 }));
  r = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [8], firstContact: 8 }));
  assert.equal(r.finished, true);
  assert.equal(r.winnerSide, 'x');

  // Grupo limpo mas branca cai junto: derrota.
  r = sinuca.applyMove(s, 'x',
    tacada(s, { pocketed: [8], firstContact: 8, cuePocketed: true }));
  assert.equal(r.finished, true);
  assert.equal(r.winnerSide, 'o');
});

test('sinuca: estado implausível é recusado e a mesa fica intacta', () => {
  const s = sinuca.initialState();
  const intacta = JSON.stringify(s);

  // Bola some sem declarar encaçapada.
  const sumiu = tacada(s, { firstContact: 1 });
  sumiu.balls = sumiu.balls.filter(b => b.id !== 5);
  assert.throws(() => sinuca.applyMove(s, 'x', sumiu), /sumiu sem ser declarada/);

  // Posição fora da mesa.
  assert.throws(
    () => sinuca.applyMove(s, 'x', tacada(s, { move: { 5: { x: 1200, y: 250 } } })),
    /fora da mesa/);

  // Bola parada dentro da caçapa e bolas sobrepostas.
  assert.throws(
    () => sinuca.applyMove(s, 'x', tacada(s, { move: { 5: { x: 4, y: 4 } } })),
    /dentro da caçapa/);
  const bola2 = s.balls.find(b => b.id === 2);
  assert.throws(
    () => sinuca.applyMove(s, 'x', tacada(s, { move: { 5: { x: bola2.x, y: bola2.y } } })),
    /sobrepostas/);

  // Encaçapar bola que já saiu, branca sumindo sem falta, tacada absurda.
  const jaSaiu = sinuca.applyMove(s, 'x', tacada(s, { pocketed: [1], firstContact: 1 })).state;
  assert.throws(
    () => sinuca.applyMove(jaSaiu, 'x', tacada(jaSaiu, { pocketed: [1], firstContact: 2 })),
    /não estava na mesa/);
  const semBranca = tacada(s, { firstContact: 1 });
  semBranca.balls = semBranca.balls.filter(b => b.id !== 0);
  assert.throws(() => sinuca.applyMove(s, 'x', semBranca), /branca sumiu/);
  assert.throws(
    () => sinuca.applyMove(s, 'x', tacada(s, { pocketed: [1, 2, 3, 4, 5, 6], firstContact: 1 })),
    /implausível/);
  assert.throws(() => sinuca.applyMove(s, 'x', { type: 'tacada' }), /inválida/);

  assert.equal(JSON.stringify(s), intacta); // nada foi aceito nem mutado
});
