// Frente A — Damas + Xadrez online: módulos do servidor direto (sem sala).
// Fluxo até o fim, trapaça barrada (ilegal/fora da vez/peça do oponente/
// captura não-máxima) e view sem vazar estado interno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game as damas } from '../worker/games/damas.js';
import { game as xadrez } from '../worker/games/xadrez.js';

const ctx = { now: 0, random: () => 0.5 };
const at = (board, r, c) => board[r * 8 + c];
function damasState(pieces, extra = {}) {
  const board = Array(64).fill(null);
  for (const [r, c, piece] of pieces) board[r * 8 + c] = piece;
  return { ...damas.initialState(ctx), board, ...extra };
}
function xadrezState(pieces, extra = {}) {
  const board = Array(64).fill(null);
  for (const [sq, piece] of pieces) board[sq] = piece;
  return {
    ...xadrez.initialState(ctx), board, castling: '', historyKeys: [], ...extra,
  };
}

// ---------- Damas ----------

test('damas: início com 12x12, claras (x) abrem com 7 lances', () => {
  const state = damas.initialState(ctx);
  const view = damas.view(state, 'x');
  assert.equal(view.remaining.x, 12);
  assert.equal(view.remaining.o, 12);
  assert.equal(view.turn, 'x');
  assert.equal(view.legalMoves.length, 7);
  assert.equal(view.mustCapture, false);
  // Jogo aberto: a view é a mesma pros dois lados.
  assert.deepEqual(damas.view(state, 'o'), view);
});

test('damas: lance quieto alterna a vez; fora da vez e peça alheia são recusados', () => {
  let state = damas.initialState(ctx);
  assert.throws(
    () => damas.applyMove(state, 'o', { from: { r: 2, c: 1 }, path: [{ r: 3, c: 0 }] }, ctx),
    /Não é sua vez/,
  );
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 2, c: 1 }, path: [{ r: 3, c: 0 }] }, ctx),
    /não é sua/,
  );
  // Estado forjado no move é ignorado: só from/path contam.
  const out = damas.applyMove(state, 'x', {
    from: { r: 5, c: 2 }, path: [{ r: 4, c: 3 }], board: Array(64).fill('X'),
  }, ctx);
  assert.equal(out.finished, false);
  assert.equal(out.nextTurn, 'o');
  state = out.state;
  assert.equal(at(state.board, 4, 3), 'x');
  assert.equal(state.board.filter(p => p === 'X').length, 0);
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 5, c: 4 }, path: [{ r: 4, c: 5 }] }, ctx),
    /Não é sua vez/,
  );
});

test('damas: captura em cadeia é obrigatória e pela maior quantidade', () => {
  // x em (6,1) captura 2 em cadeia; x em (6,5) captura só 1.
  const state = damasState([
    [6, 1, 'x'], [5, 2, 'o'], [3, 4, 'o'],
    [6, 5, 'x'], [5, 6, 'o'],
  ]);
  const view = damas.view(state, 'x');
  assert.equal(view.mustCapture, true);
  assert.ok(view.legalMoves.every(m => m.captured.length === 2));

  // Captura não-máxima (1 em vez de 2) é recusada.
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 6, c: 5 }, path: [{ r: 4, c: 7 }] }, ctx),
    /maior quantidade/,
  );
  // Lance quieto havendo captura é recusado.
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 6, c: 1 }, path: [{ r: 5, c: 0 }] }, ctx),
    /Captura obrigatória/,
  );
  // Cadeia pela metade é recusada: a sequência vai inteira.
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 6, c: 1 }, path: [{ r: 4, c: 3 }] }, ctx),
    /Complete a captura/,
  );
  // Cadeia completa: captura as 2 e o oponente fica sem lances (só resta a
  // peça em (5,6), que ainda anda — então a partida segue).
  const out = damas.applyMove(state, 'x', {
    from: { r: 6, c: 1 }, path: [{ r: 4, c: 3 }, { r: 2, c: 5 }],
  }, ctx);
  assert.equal(out.finished, false);
  assert.equal(out.state.capturedBy.x, 2);
  assert.equal(at(out.state.board, 5, 2), null);
  assert.equal(at(out.state.board, 3, 4), null);
  assert.equal(at(out.state.board, 2, 5), 'x');
  assert.equal(out.nextTurn, 'o');
});

test('damas: capturar a última peça encerra com vitória', () => {
  const state = damasState([[6, 1, 'x'], [5, 2, 'o']]);
  const out = damas.applyMove(state, 'x', { from: { r: 6, c: 1 }, path: [{ r: 4, c: 3 }] }, ctx);
  assert.equal(out.finished, true);
  assert.equal(out.winnerSide, 'x');
  assert.equal(out.result, 'win');
  assert.equal(out.state.over.reason, 'sem-lances');
  assert.deepEqual(damas.view(out.state, 'o').legalMoves, []);
  assert.throws(
    () => damas.applyMove(out.state, 'o', { from: { r: 0, c: 1 }, path: [{ r: 1, c: 0 }] }, ctx),
    /já terminou/,
  );
});

test('damas: dama voadora pousa em qualquer casa livre além da capturada', () => {
  const state = damasState([[7, 0, 'X'], [4, 3, 'o'], [0, 1, 'o']]);
  const out = damas.applyMove(state, 'x', { from: { r: 7, c: 0 }, path: [{ r: 2, c: 5 }] }, ctx);
  assert.equal(at(out.state.board, 2, 5), 'X');
  assert.equal(at(out.state.board, 4, 3), null);
  assert.equal(out.state.capturedBy.x, 1);
});

test('damas: promoção ao terminar na última casa; captura atravessa a linha como pedra', () => {
  // Lance quieto pra última casa promove e passa a vez.
  let state = damasState([[1, 2, 'x'], [6, 5, 'o']]);
  let out = damas.applyMove(state, 'x', { from: { r: 1, c: 2 }, path: [{ r: 0, c: 1 }] }, ctx);
  assert.equal(at(out.state.board, 0, 1), 'X');
  assert.equal(out.state.lastMove.promoted, true);
  assert.equal(out.nextTurn, 'o');

  // Igual ao motor solo (regra brasileira): na captura, a pedra que chega à
  // linha de promoção e pode seguir capturando continua como pedra; só
  // promove se o lance TERMINAR nessa linha.
  state = damasState([[2, 1, 'x'], [1, 2, 'o'], [1, 4, 'o']]);
  assert.throws(
    () => damas.applyMove(state, 'x', { from: { r: 2, c: 1 }, path: [{ r: 0, c: 3 }] }, ctx),
    /Complete a captura/,
  );
  out = damas.applyMove(state, 'x', {
    from: { r: 2, c: 1 }, path: [{ r: 0, c: 3 }, { r: 2, c: 5 }],
  }, ctx);
  assert.equal(at(out.state.board, 2, 5), 'x'); // terminou fora da linha: não promove
  assert.equal(out.finished, true); // oponente sem peças
});

test('damas: empate em 40 lances só de damas sem captura; pedra zera o contador', () => {
  const state = damasState([[7, 0, 'X'], [0, 7, 'O']], { kingOnlyMoves: 39 });
  const out = damas.applyMove(state, 'x', { from: { r: 7, c: 0 }, path: [{ r: 6, c: 1 }] }, ctx);
  assert.equal(out.finished, true);
  assert.equal(out.winnerSide, null);
  assert.equal(out.result, 'draw');
  assert.equal(out.state.over.reason, 'empate-damas');

  const withMan = damasState([[5, 2, 'x'], [0, 7, 'O']], { kingOnlyMoves: 39 });
  const out2 = damas.applyMove(withMan, 'x', { from: { r: 5, c: 2 }, path: [{ r: 4, c: 3 }] }, ctx);
  assert.equal(out2.finished, false);
  assert.equal(out2.state.kingOnlyMoves, 0);
});

// ---------- Xadrez ----------

function playXadrez(state, moves) {
  let out = null;
  for (const [side, from, to, promotion] of moves) {
    out = xadrez.applyMove(state, side, { from, to, ...(promotion ? { promotion } : {}) }, ctx);
    state = out.state;
  }
  return { state, out };
}

test('xadrez: início com FEN padrão e 20 lances legais', () => {
  const state = xadrez.initialState(ctx);
  const view = xadrez.view(state, 'x');
  assert.equal(view.fen, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(view.legalMoves.length, 20);
  assert.equal(view.check, false);
  assert.equal('historyKeys' in view, false); // estado interno não vaza
  assert.deepEqual(xadrez.view(state, 'o'), view); // jogo aberto
});

test('xadrez: mate do pastor encerra com vitória das brancas (x)', () => {
  const { state, out } = playXadrez(xadrez.initialState(ctx), [
    ['x', 52, 36], // e4
    ['o', 12, 28], // e5
    ['x', 61, 34], // Bc4
    ['o', 1, 18], // Cc6
    ['x', 59, 31], // Dh5
    ['o', 6, 21], // Cf6
    ['x', 31, 13], // Dxf7#
  ]);
  assert.equal(out.finished, true);
  assert.equal(out.winnerSide, 'x');
  assert.equal(out.result, 'win');
  assert.equal(state.over.reason, 'mate');
  const view = xadrez.view(state, 'o');
  assert.equal(view.check, true);
  assert.deepEqual(view.legalMoves, []);
  assert.deepEqual(view.capturedBy.x, ['p']);
  assert.match(view.moves.at(-1), /#$/);
  assert.throws(() => xadrez.applyMove(state, 'o', { from: 4, to: 12 }, ctx), /já terminou/);
});

test('xadrez: lance ilegal, fora da vez e peça alheia são recusados', () => {
  const state = xadrez.initialState(ctx);
  assert.throws(() => xadrez.applyMove(state, 'x', { from: 52, to: 28 }, ctx), /Lance ilegal/); // e2-e5
  assert.throws(() => xadrez.applyMove(state, 'x', { from: 60, to: 62 }, ctx), /Lance ilegal/); // roque bloqueado
  assert.throws(() => xadrez.applyMove(state, 'x', { from: 12, to: 28 }, ctx), /não é sua/); // peão preto
  assert.throws(() => xadrez.applyMove(state, 'o', { from: 12, to: 28 }, ctx), /Não é sua vez/);
  assert.throws(() => xadrez.applyMove(state, 'x', { from: 52, to: 36, promotion: 'q' }, ctx), /Lance ilegal/);
  const { state: after } = playXadrez(state, [['x', 52, 36]]);
  assert.throws(() => xadrez.applyMove(after, 'x', { from: 51, to: 35 }, ctx), /Não é sua vez/);
});

test('xadrez: roque pequeno move rei e torre e perde o direito', () => {
  const { state } = playXadrez(xadrez.initialState(ctx), [
    ['x', 52, 36], ['o', 12, 28], // e4 e5
    ['x', 62, 45], ['o', 1, 18], // Cf3 Cc6
    ['x', 61, 34], ['o', 5, 26], // Bc4 Bc5
    ['x', 60, 62], // O-O
  ]);
  assert.equal(state.board[62], 'K');
  assert.equal(state.board[61], 'R');
  assert.equal(state.board[60], null);
  assert.equal(state.board[63], null);
  assert.equal(state.castling.includes('K'), false);
  assert.equal(state.moves.at(-1).san, 'O-O');
});

test('xadrez: en passant captura o peão que avançou duas casas', () => {
  const { state } = playXadrez(xadrez.initialState(ctx), [
    ['x', 52, 36], ['o', 8, 16], // e4 a6
    ['x', 36, 28], ['o', 11, 27], // e5 d5
    ['x', 28, 19], // exd6 e.p.
  ]);
  assert.equal(state.board[19], 'P');
  assert.equal(state.board[27], null); // peão preto removido
  assert.deepEqual(state.capturedBy.x, ['p']);
});

test('xadrez: promoção exige escolha; cavalo promovido com material insuficiente empata', () => {
  // Peão branco em a7, reis em e1/e8.
  const state = xadrezState([[8, 'P'], [60, 'K'], [4, 'k']]);
  assert.throws(() => xadrez.applyMove(state, 'x', { from: 8, to: 0 }, ctx), /promoção/);
  const out = xadrez.applyMove(state, 'x', { from: 8, to: 0, promotion: 'n' }, ctx);
  assert.equal(out.state.board[0], 'N');
  assert.equal(out.finished, true);
  assert.equal(out.result, 'draw');
  assert.equal(out.state.over.reason, 'material');
});

test('xadrez: regra dos 50 lances empata', () => {
  // Torre branca a1, reis e1/e8, meio-lance em 99: lance quieto de torre fecha 100.
  const state = xadrezState([[56, 'R'], [60, 'K'], [4, 'k']], { halfmove: 99 });
  const out = xadrez.applyMove(state, 'x', { from: 56, to: 48 }, ctx);
  assert.equal(out.finished, true);
  assert.equal(out.result, 'draw');
  assert.equal(out.state.over.reason, 'fifty');
});
