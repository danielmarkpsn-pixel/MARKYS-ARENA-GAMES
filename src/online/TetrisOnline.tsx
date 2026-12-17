import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown } from 'lucide-react';
import type { MatchDetail } from '../online';
import {
  advanceTetris, cellsOf, createTetris, ghostY, hardDrop, movePiece,
  rotatePiece, shapeOf, softDrop, type PieceType, type TetrisState,
} from '../games/tetrisEngine';
import './arcade.css';

// Tetris duelo sincronizado: os dois jogam 90s ao mesmo tempo com a
// mesma semente do servidor no motor solo — o saco de 7 consome o RNG
// sempre do mesmo jeito, então a sequência de peças é idêntica pros
// dois a partida inteira. Placar do oponente vem no match.state
// (polling da sala); o meu é reportado a cada ~2s e no fim. Sem pausa.

type Side = 'x' | 'o';
type ArcadeView = {
  seed: number;
  ready: Record<Side, boolean>;
  startsAt: number | null;
  durationMs: number;
  scores: Record<Side, number>;
  finishedBy: Record<Side, string | null>;
  resultado: 'win' | 'draw' | null;
  winnerSide: Side | null;
};
type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

// Cores clássicas das peças, iguais às do Tetris solo.
const PIECE_COLORS: Record<PieceType, string> = {
  I: '#29b6d8', O: '#f2c230', T: '#9b59c9', S: '#43b581', Z: '#d23b2e', J: '#2456c8', L: '#e07b2a',
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clockLabel = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function TetrisOnline({ match, onMove, busy }: Props) {
  const view = match.state as unknown as ArcadeView;
  return (
    <TetrisDuel key={`${match.round}:${view.seed}`}
      match={match} view={view} onMove={onMove} busy={busy} />
  );
}

function TetrisDuel({ match, view, onMove, busy }: Props & { view: ArcadeView }) {
  const mySide = match.mySide;
  const oppSide: Side = mySide === 'x' ? 'o' : 'x';
  const opponent = match.players[oppSide];
  const me = match.players[mySide];

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const [session] = useState(() => {
    const rng = mulberry32(view.seed);
    return {
      rng,
      sim: createTetris(rng),
      baseline: view.scores[mySide] ?? 0,
      lastSent: -1, sending: false,
    };
  });
  const [state, setState] = useState<TetrisState>(session.sim);
  const [now, setNow] = useState(() => Date.now());
  const [localEnd, setLocalEnd] = useState<{ score: number; motivo: 'morreu' | 'tempo' } | null>(null);
  const [error, setError] = useState('');
  const localEndRef = useRef(localEnd);
  localEndRef.current = localEnd;

  const effectiveScore = useCallback(
    () => Math.max(session.sim.score, session.baseline),
    [session],
  );
  const myScore = Math.max(state.score, session.baseline);
  const finish = useCallback((motivo: 'morreu' | 'tempo') => {
    if (localEndRef.current) return;
    setLocalEnd({ score: effectiveScore(), motivo });
  }, [effectiveScore]);

  const startsAt = view.startsAt;
  const deadline = startsAt === null ? null : startsAt + view.durationMs;
  const serverFinishedMe = Boolean(view.finishedBy[mySide]);
  const matchOver = match.status === 'finished';
  const running = match.status === 'playing' && startsAt !== null
    && now >= startsAt && !localEnd && !serverFinishedMe;
  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    if (startsAt === null || matchOver) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [startsAt, matchOver]);

  useEffect(() => {
    if (running && deadline !== null && now >= deadline) finish('tempo');
  }, [running, deadline, now, finish]);

  useEffect(() => {
    if (!running) return;
    const send = () => {
      const score = effectiveScore();
      if (score === session.lastSent || session.sending) return;
      session.sending = true;
      onMoveRef.current({ type: 'placar', score })
        .then(() => { session.lastSent = score; })
        .catch(() => { /* próximo ciclo tenta de novo */ })
        .finally(() => { session.sending = false; });
    };
    send();
    const timer = window.setInterval(send, 2000);
    return () => window.clearInterval(timer);
  }, [running, session, effectiveScore]);

  useEffect(() => {
    if (!localEnd || serverFinishedMe || matchOver) return;
    let inFlight = false;
    const send = () => {
      if (inFlight) return;
      inFlight = true;
      onMoveRef.current({ type: 'fim', score: localEnd.score, motivo: localEnd.motivo })
        .then(() => setError(''))
        .catch((e: unknown) => setError(
          e instanceof Error ? e.message : 'Não foi possível enviar seu fim. Tentando de novo…'))
        .finally(() => { inFlight = false; });
    };
    send();
    const timer = window.setInterval(send, 3000);
    return () => window.clearInterval(timer);
  }, [localEnd, serverFinishedMe, matchOver]);

  const apply = useCallback((next: TetrisState) => {
    session.sim = next;
    setState((prev) => (
      prev.current === next.current && prev.board === next.board
      && prev.score === next.score && prev.next === next.next && prev.over === next.over
        ? prev : next
    ));
    if (next.over) finish('morreu');
  }, [session, finish]);

  // Controles iguais aos do solo, só valendo depois da largada.
  const act = useCallback((fn: (s: TetrisState) => TetrisState) => {
    if (!runningRef.current || session.sim.over) return;
    apply(fn(session.sim));
  }, [apply, session]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); act((s) => movePiece(s, -1)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act((s) => movePiece(s, 1)); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); act((s) => softDrop(s, session.rng)); }
      else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X') { e.preventDefault(); act((s) => rotatePiece(s, 1)); }
      else if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); act((s) => rotatePiece(s, -1)); }
      else if (e.key === ' ') { e.preventDefault(); act((s) => hardDrop(s, session.rng)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, session]);

  // Relógio único do motor solo, alimentado só durante a corrida.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(t - last, 250);
      last = t;
      if (runningRef.current) apply(advanceTetris(session.sim, dt, session.rng));
      if (session.sim.over) return;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, apply, session]);

  const pronto = async () => {
    setError('');
    try {
      await onMove({ type: 'pronto' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível marcar pronto.');
    }
  };

  const grid: (PieceType | 'ghost' | null)[][] = state.board.map((row) => [...row]);
  if (!state.over) {
    const gy = ghostY(state);
    cellsOf({ ...state.current, y: gy }).forEach(({ x, y }) => { if (y >= 0 && !grid[y][x]) grid[y][x] = 'ghost'; });
    cellsOf(state.current).forEach(({ x, y }) => { if (y >= 0) grid[y][x] = state.current.type; });
  }
  const nextShape = shapeOf(state.next, 0).filter((row) => row.some(Boolean));

  const oppScore = view.scores[oppSide];
  const remaining = deadline === null ? view.durationMs : deadline - now;
  const countdown = startsAt !== null && now < startsAt
    ? Math.ceil((startsAt - now) / 1000) : null;
  const winnerSide = view.winnerSide ?? match.winnerSide;
  const resultText = view.resultado === 'draw' || match.result === 'draw'
    ? 'Empate'
    : winnerSide === mySide ? 'Você venceu' : `${opponent.nickname} venceu`;

  return (
    <div className="arc-duel">
      <div className="arc-strip" aria-label="Placar do duelo">
        <div className={`arc-player${myScore > oppScore ? ' leading' : ''}`}>
          <b>{me.nickname} (você)</b>
          <span className="arc-score">{myScore.toLocaleString('pt-BR')}</span>
          <small>{view.finishedBy[mySide] || localEnd ? 'terminou' : view.ready[mySide] ? 'pronto' : 'aguardando'}</small>
        </div>
        <div className="arc-clock" aria-label={`Tempo restante ${clockLabel(remaining)}`}>
          <b>{clockLabel(remaining)}</b>
          <small>restante</small>
        </div>
        <div className={`arc-player${oppScore > myScore ? ' leading' : ''}`}>
          <b>{opponent.nickname}</b>
          <span className="arc-score">{oppScore.toLocaleString('pt-BR')}</span>
          <small>{view.finishedBy[oppSide] ? 'terminou' : view.ready[oppSide] ? 'pronto' : 'aguardando'}</small>
        </div>
      </div>

      <div className="arc-stage">
        <div className="arc-tetris-layout">
          <div className="arc-tetris-board" role="img" aria-label="Poço do Tetris duelo">
            {grid.flatMap((row, y) => row.map((cell, x) => (
              <span key={`${x}-${y}`} className={`arc-tetris-cell${cell === 'ghost' ? ' ghost' : ''}`}
                style={cell && cell !== 'ghost'
                  ? { background: `linear-gradient(150deg, ${PIECE_COLORS[cell]}, ${PIECE_COLORS[cell]}99)`, borderColor: '#00000066' }
                  : undefined} />
            )))}
          </div>
          <div className="arc-tetris-side">
            <div className="arc-tetris-next-wrap" aria-label="Próxima peça">
              <span className="arc-tetris-next-label">Próxima</span>
              <div className="arc-tetris-next"
                style={{ gridTemplateColumns: `repeat(${nextShape[0]?.length ?? 3}, 15px)` }}>
                {nextShape.flatMap((row, y) => row.map((v, x) => (
                  <span key={`${x}-${y}`} className="arc-tetris-mini"
                    style={v ? { background: PIECE_COLORS[state.next] } : undefined} />
                )))}
              </div>
            </div>
            <div className="arc-tetris-stats"
              aria-label={`${state.score} pontos, ${state.lines} linhas, nível ${state.level}`}>
              <b>{state.score.toLocaleString('pt-BR')}</b>
              <span>{state.lines} linhas</span>
              <span>Nível {state.level}</span>
            </div>
          </div>
        </div>
        {countdown !== null && !matchOver && (
          <div className="arc-overlay"><span className="arc-countdown" role="status">{countdown}</span></div>
        )}
        {startsAt === null && !matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>Duelo de Tetris</b>
              <p>
                {match.status === 'waiting'
                  ? `Aguardando ${opponent.nickname} entrar na sala…`
                  : view.ready[mySide]
                    ? `Você está pronto. Aguardando ${opponent.nickname}…`
                    : `${clockLabel(view.durationMs)} de corrida, mesma sequência de peças pros dois. Maior placar vence.`}
              </p>
              {!view.ready[mySide] && (
                <button type="button" className="primary" disabled={busy || match.status !== 'playing'}
                  onClick={() => void pronto()}>
                  Estou pronto
                </button>
              )}
            </div>
          </div>
        )}
        {(localEnd || serverFinishedMe) && !matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>Sua corrida acabou</b>
              <p>{myScore.toLocaleString('pt-BR')} pontos. Aguardando {opponent.nickname} terminar…</p>
            </div>
          </div>
        )}
        {matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>{resultText}</b>
              <p>
                {me.nickname} {view.scores[mySide].toLocaleString('pt-BR')}
                {' × '}
                {view.scores[oppSide].toLocaleString('pt-BR')} {opponent.nickname}
              </p>
            </div>
          </div>
        )}
      </div>

      {error && <p className="arc-error" role="alert">{error}</p>}
      <div className="arc-tetris-pad" aria-label="Controles">
        <button type="button" className="secondary" aria-label="Mover para a esquerda" onClick={() => act((s) => movePiece(s, -1))}><ArrowLeft size={22} /></button>
        <button type="button" className="secondary" aria-label="Girar peça" onClick={() => act((s) => rotatePiece(s, 1))}><ArrowUp size={22} /></button>
        <button type="button" className="secondary" aria-label="Mover para a direita" onClick={() => act((s) => movePiece(s, 1))}><ArrowRight size={22} /></button>
        <button type="button" className="secondary" aria-label="Descer rápido" onClick={() => act((s) => softDrop(s, session.rng))}><ArrowDown size={22} /></button>
        <button type="button" className="primary" aria-label="Soltar de uma vez" onClick={() => act((s) => hardDrop(s, session.rng))}><ChevronsDown size={22} /></button>
      </div>
    </div>
  );
}
