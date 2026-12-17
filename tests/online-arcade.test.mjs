// Testes da Frente D: duelo arcade sincronizado (Snake/Tetris/Galaga).
// Módulos worker/games/*.js direto, relógio e RNG controlados via ctx:
// largada só com os dois prontos, placar antes da largada recusado,
// placar decrescente/ritmo absurdo recusado, fim dos dois declara
// vencedor/empate, timeout encerra (tick e jogada tardia) com o último
// placar de quem não reportou.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game as snake } from '../worker/games/snake.js';
import { game as tetris } from '../worker/games/tetris.js';
import { game as galaga } from '../worker/games/galaga.js';
import { ARCADE_COUNTDOWN_MS, ARCADE_GRACE_MS } from '../worker/games/arcade.js';

const GAMES = [snake, tetris, galaga];
const T0 = 1_700_000_000_000;
// RNG determinístico: seed = floor(0.5 * 2^32).
const ctx = (now) => ({ now, random: () => 0.5 });

function started(game, now = T0) {
  let state = game.initialState(ctx(now));
  state = game.applyMove(state, 'x', { type: 'pronto' }, ctx(now)).state;
  const out = game.applyMove(state, 'o', { type: 'pronto' }, ctx(now + 1000));
  return { state: out.state, startsAt: out.state.startsAt };
}
const throwsStatus = (fn, status, pattern) => assert.throws(fn, (error) => {
  assert.equal(error.status, status);
  if (pattern) assert.match(error.message, pattern);
  return true;
});

for (const game of GAMES) {
  test(`${game.id}: contrato do módulo e estado inicial`, () => {
    assert.equal(game.simultaneous, true);
    assert.equal(game.durationMs, 90000);
    const state = game.initialState(ctx(T0));
    assert.equal(state.seed, 0x80000000);
    assert.deepEqual(state.ready, { x: false, o: false });
    assert.equal(state.startsAt, null);
    assert.deepEqual(state.scores, { x: 0, o: 0 });
    assert.deepEqual(state.finishedBy, { x: null, o: null });
    assert.equal(state.resultado, null);
    // Chaves da sala nunca no estado do jogo.
    for (const key of ['result', 'resignedBy', 'entered', 'rematch', 'dismissed', 'round']) {
      assert.equal(key in state, false, key);
    }
    // View expõe o duelo inteiro (sem segredo) pros dois lados igual.
    assert.deepEqual(game.view(state, 'x'), game.view(state, 'o'));
    assert.equal(game.view(state, 'x').seed, state.seed);
  });

  test(`${game.id}: pronto dos dois agenda a largada; um só não`, () => {
    let state = game.initialState(ctx(T0));
    let out = game.applyMove(state, 'x', { type: 'pronto' }, ctx(T0));
    assert.equal(out.finished, false);
    assert.equal(out.state.startsAt, null);
    assert.deepEqual(out.state.ready, { x: true, o: false });

    // Pronto repetido do mesmo lado não agenda nada.
    out = game.applyMove(out.state, 'x', { type: 'pronto' }, ctx(T0 + 500));
    assert.equal(out.state.startsAt, null);

    out = game.applyMove(out.state, 'o', { type: 'pronto' }, ctx(T0 + 2000));
    assert.equal(out.state.startsAt, T0 + 2000 + ARCADE_COUNTDOWN_MS);

    // Pronto depois da largada agendada é idempotente, não reagenda.
    const again = game.applyMove(out.state, 'x', { type: 'pronto' }, ctx(T0 + 9000));
    assert.equal(again.state.startsAt, out.state.startsAt);
  });

  test(`${game.id}: placar e fim antes da largada são recusados`, () => {
    const fresh = game.initialState(ctx(T0));
    throwsStatus(
      () => game.applyMove(fresh, 'x', { type: 'placar', score: 0 }, ctx(T0)),
      409, /largada/);
    throwsStatus(
      () => game.applyMove(fresh, 'x', { type: 'fim', score: 0, motivo: 'morreu' }, ctx(T0)),
      409, /largada/);

    const { state, startsAt } = started(game);
    // Durante a contagem regressiva também não vale.
    throwsStatus(
      () => game.applyMove(state, 'x', { type: 'placar', score: 10 }, ctx(startsAt - 1)),
      409, /largada/);
    throwsStatus(
      () => game.applyMove(state, 'o', { type: 'fim', score: 0, motivo: 'morreu' }, ctx(startsAt - 1)),
      409, /largada/);
  });

  test(`${game.id}: placar monotônico, inteiro e dentro do ritmo`, () => {
    const { state, startsAt } = started(game);
    const t10 = startsAt + 10000; // 10s de jogo
    const cap10 = game.burstPoints + game.maxScorePerSecond * 10;

    let out = game.applyMove(state, 'x', { type: 'placar', score: cap10 }, ctx(t10));
    assert.equal(out.state.scores.x, cap10); // exatamente no teto: aceito

    // Um ponto acima do teto de ritmo: recusado.
    throwsStatus(
      () => game.applyMove(out.state, 'x', { type: 'placar', score: cap10 + 1 }, ctx(t10)),
      400, /ritmo/);
    // Ritmo absurdo logo na largada (só o burst vale).
    throwsStatus(
      () => game.applyMove(state, 'o', { type: 'placar', score: game.burstPoints + 1 }, ctx(startsAt)),
      400, /ritmo/);
    // Decrescente, fracionário, negativo e forjado como texto: recusados.
    throwsStatus(
      () => game.applyMove(out.state, 'x', { type: 'placar', score: cap10 - 1 }, ctx(t10 + 1000)),
      409, /diminuir/);
    for (const score of [1.5, -10, '100', null, undefined, NaN]) {
      throwsStatus(
        () => game.applyMove(state, 'o', { type: 'placar', score }, ctx(t10)),
        400, /inválido/);
    }
    // Estado forjado no move é ignorado: só score/type são lidos.
    out = game.applyMove(state, 'o', {
      type: 'placar', score: 0,
      scores: { x: 0, o: 999999 }, startsAt: 0, resultado: 'win', winnerSide: 'o',
    }, ctx(t10));
    assert.equal(out.state.scores.o, 0);
    assert.equal(out.state.startsAt, startsAt);
    assert.equal(out.state.resultado, null);
    // Jogada desconhecida não passa.
    throwsStatus(
      () => game.applyMove(state, 'x', { type: 'vencer' }, ctx(t10)), 400);
    throwsStatus(
      () => game.applyMove(state, 'x', null, ctx(t10)), 400);
  });

  test(`${game.id}: fim dos dois declara vencedor; fim repetido recusado`, () => {
    const { state, startsAt } = started(game);
    const t = startsAt + 30000;
    let out = game.applyMove(state, 'x',
      { type: 'fim', score: game.burstPoints, motivo: 'morreu' }, ctx(t));
    assert.equal(out.finished, false);
    assert.equal(out.state.finishedBy.x, 'morreu');

    // Quem já terminou não reporta placar nem fim de novo.
    throwsStatus(
      () => game.applyMove(out.state, 'x', { type: 'placar', score: game.burstPoints }, ctx(t + 1000)),
      409, /já encerrou/);
    throwsStatus(
      () => game.applyMove(out.state, 'x',
        { type: 'fim', score: game.burstPoints, motivo: 'morreu' }, ctx(t + 1000)),
      409, /já encerrou/);
    // Motivo inventado não vale; 'tempo' cedo demais também não.
    throwsStatus(
      () => game.applyMove(out.state, 'o', { type: 'fim', score: 0, motivo: 'desistiu' }, ctx(t)),
      400, /Motivo/);
    throwsStatus(
      () => game.applyMove(out.state, 'o', { type: 'fim', score: 0, motivo: 'tempo' }, ctx(t)),
      409, /tempo ainda não acabou/);

    out = game.applyMove(out.state, 'o',
      { type: 'fim', score: 0, motivo: 'morreu' }, ctx(t + 5000));
    assert.equal(out.finished, true);
    assert.equal(out.winnerSide, 'x');
    assert.equal(out.result, 'win');
    assert.equal(out.state.resultado, 'win');
    assert.equal(out.state.winnerSide, 'x');

    // Depois do fim, qualquer jogada é recusada.
    throwsStatus(
      () => game.applyMove(out.state, 'o', { type: 'placar', score: 0 }, ctx(t + 6000)),
      409, /já terminou/);
  });

  test(`${game.id}: empate e fim por tempo no prazo`, () => {
    const { state, startsAt } = started(game);
    const deadline = startsAt + game.durationMs;
    let out = game.applyMove(state, 'x',
      { type: 'placar', score: game.burstPoints }, ctx(startsAt + 1000));
    out = game.applyMove(out.state, 'o',
      { type: 'placar', score: game.burstPoints }, ctx(startsAt + 1000));
    out = game.applyMove(out.state, 'x',
      { type: 'fim', score: game.burstPoints, motivo: 'tempo' }, ctx(deadline));
    assert.equal(out.finished, false);
    out = game.applyMove(out.state, 'o',
      { type: 'fim', score: game.burstPoints, motivo: 'tempo' }, ctx(deadline + 800));
    assert.equal(out.finished, true);
    assert.equal(out.winnerSide, null);
    assert.equal(out.result, 'draw');
  });

  test(`${game.id}: tick encerra por timeout com o último placar`, () => {
    const { state, startsAt } = started(game);
    const deadline = startsAt + game.durationMs;
    let out = game.applyMove(state, 'x',
      { type: 'placar', score: game.burstPoints }, ctx(startsAt + 1000));
    out = game.applyMove(out.state, 'x',
      { type: 'fim', score: game.burstPoints, motivo: 'morreu' }, ctx(startsAt + 20000));
    // O nunca reporta nada. Antes da folga acabar, tick não encerra.
    assert.equal(game.tick(out.state, ctx(deadline + ARCADE_GRACE_MS)), null);
    const timed = game.tick(out.state, ctx(deadline + ARCADE_GRACE_MS + 1));
    assert.equal(timed.finished, true);
    assert.equal(timed.winnerSide, 'x');
    assert.equal(timed.result, 'win');
    assert.equal(timed.state.finishedBy.x, 'morreu'); // motivo dele fica
    assert.equal(timed.state.finishedBy.o, 'timeout');
    assert.equal(timed.state.scores.o, 0); // último placar aceito
    // Tick em partida sem largada ou já encerrada: nada a fazer.
    assert.equal(game.tick(game.initialState(ctx(T0)), ctx(T0 + 10 ** 9)), null);
    assert.equal(game.tick(timed.state, ctx(deadline + 10 ** 9)), null);
  });

  test(`${game.id}: jogada tardia fecha por timeout sem aceitar placar novo`, () => {
    const { state, startsAt } = started(game);
    const late = startsAt + game.durationMs + ARCADE_GRACE_MS + 1;
    let out = game.applyMove(state, 'o',
      { type: 'placar', score: game.burstPoints }, ctx(startsAt + 1000));
    // X tenta reportar um placarão depois da janela: a partida fecha
    // com os placares aceitos, o tardio não entra.
    out = game.applyMove(out.state, 'x',
      { type: 'fim', score: game.burstPoints + game.maxScorePerSecond * 90, motivo: 'tempo' },
      ctx(late));
    assert.equal(out.finished, true);
    assert.equal(out.winnerSide, 'o');
    assert.equal(out.state.scores.x, 0);
    assert.equal(out.state.finishedBy.x, 'timeout');
    assert.equal(out.state.finishedBy.o, 'timeout');
  });

  test(`${game.id}: folga de rede não rende ponto além da duração`, () => {
    const { state, startsAt } = started(game);
    const capTotal = game.burstPoints + game.maxScorePerSecond * 90;
    const inGrace = startsAt + game.durationMs + ARCADE_GRACE_MS - 1000;
    const out = game.applyMove(state, 'x',
      { type: 'fim', score: capTotal, motivo: 'tempo' }, ctx(inGrace));
    assert.equal(out.state.scores.x, capTotal);
    throwsStatus(
      () => game.applyMove(state, 'o',
        { type: 'fim', score: capTotal + 1, motivo: 'tempo' }, ctx(inGrace)),
      400, /ritmo/);
  });
}

test('tetos declarados por jogo são os combinados', () => {
  assert.deepEqual(
    GAMES.map((g) => [g.id, g.maxScorePerSecond, g.burstPoints]),
    [['snake', 30, 30], ['tetris', 250, 900], ['galaga', 120, 400]]);
});
