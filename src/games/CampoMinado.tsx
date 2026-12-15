import { useEffect, useRef, useState } from 'react';
import { Bomb, Flag, MousePointerClick, RotateCcw, Timer, X } from 'lucide-react';
import GameHud from './GameHud';
import {
  DIFFICULTIES, chordCell, createMinado, flagsUsed, revealCell, toggleFlag,
  type Difficulty, type MinadoState,
} from './minadoEngine';

const NUMBER_COLORS = ['', '#2456c8', '#1e7d32', '#d23b2e', '#3b2e8f', '#8f2e2e', '#12808a', '#1c1c1c', '#5c5c5c'];
const SHORT_LABELS: Record<Difficulty, string> = {
  iniciante: 'Inic.', intermediario: 'Inter.', avancado: 'Avanç.',
};
const RECORD_KEY = 'markys-minado-recordes';
type Records = Partial<Record<Difficulty, number>>;

function loadRecords(): Records {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECORD_KEY) ?? '{}') as Records;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

export default function CampoMinado({ onBack }: { onBack: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>('iniciante');
  const [state, setState] = useState<MinadoState>(() => createMinado('iniciante'));
  const [flagMode, setFlagMode] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [records, setRecords] = useState<Records>(loadRecords);
  const [newRecord, setNewRecord] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const pressRef = useRef<{ i: number; x: number; y: number; timer: number; long: boolean } | null>(null);
  const suppressClickRef = useRef<{ i: number; until: number } | null>(null);

  useEffect(() => {
    if (state.status === 'playing') {
      if (startedAtRef.current === null) startedAtRef.current = Date.now() - seconds * 1000;
      const timer = window.setInterval(() => {
        if (startedAtRef.current !== null) {
          setSeconds(Math.min(999, Math.floor((Date.now() - startedAtRef.current) / 1000)));
        }
      }, 250);
      return () => window.clearInterval(timer);
    }
    if ((state.status === 'won' || state.status === 'lost') && startedAtRef.current !== null) {
      const final = Math.min(999, Math.floor((Date.now() - startedAtRef.current) / 1000));
      setSeconds(final);
      startedAtRef.current = null;
      if (state.status === 'won') {
        setRecords(prev => {
          const old = prev[difficulty];
          if (old !== undefined && old <= final) return prev;
          const next = { ...prev, [difficulty]: final };
          try { window.localStorage.setItem(RECORD_KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ }
          setNewRecord(true);
          return next;
        });
      }
    }
    // seconds entra só para retomar a base do relógio; não reinicia o timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, difficulty]);

  const restart = (diff: Difficulty) => {
    setDifficulty(diff);
    setState(createMinado(diff));
    setSeconds(0);
    setFlagMode(false);
    setNewRecord(false);
    startedAtRef.current = null;
    pressRef.current = null;
    suppressClickRef.current = null;
  };

  const click = (i: number) => {
    const suppress = suppressClickRef.current;
    if (suppress && suppress.i === i && Date.now() < suppress.until) return;
    if (state.status === 'won' || state.status === 'lost') return;
    if (state.cells[i].revealed) { setState(s => chordCell(s, i)); return; }
    if (flagMode) { setState(s => toggleFlag(s, i)); return; }
    if (!state.cells[i].flagged) setState(s => revealCell(s, i));
  };

  const clearPress = () => {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };

  const onPointerDown = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' || flagMode || state.cells[i].revealed) return;
    if (state.status === 'won' || state.status === 'lost') return;
    clearPress();
    const press = { i, x: e.clientX, y: e.clientY, timer: 0, long: false };
    press.timer = window.setTimeout(() => {
      press.long = true;
      suppressClickRef.current = { i, until: Date.now() + 700 };
      setState(s => toggleFlag(s, i));
      try { navigator.vibrate?.(25); } catch { /* sem vibração */ }
    }, 450);
    pressRef.current = press;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const press = pressRef.current;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) clearPress();
  };

  const remaining = state.mines - flagsUsed(state);
  const record = records[difficulty];
  const status = state.status === 'won'
    ? `Você venceu · ${seconds}s${newRecord ? ' · recorde' : ''}`
    : state.status === 'lost' ? 'Mina!' : '';

  return (
    <section className="damas minado game-screen">
      <GameHud title="Campo Minado" onBack={onBack}>
        {status && <span className="hud-status winner" role="status">{status}</span>}
        <span className="minado-counter" aria-label={`${remaining} minas restantes`}><Bomb size={15} /> {remaining}</span>
        <span className="minado-counter" aria-label={`${seconds} segundos${record !== undefined ? `, recorde ${record} segundos` : ''}`}
          title={record !== undefined ? `Recorde: ${record}s` : undefined}><Timer size={15} /> {seconds}</span>
        <div className="level-switch minado-levels" role="group" aria-label="Dificuldade">
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map(d => (
            <button key={d} type="button" className={difficulty === d ? 'level active' : 'level'} aria-pressed={difficulty === d}
              aria-label={DIFFICULTIES[d].label} title={DIFFICULTIES[d].label} onClick={() => restart(d)}>{SHORT_LABELS[d]}</button>
          ))}
        </div>
        <button type="button" className={`hud-btn minado-flag-btn${flagMode ? ' active' : ''}`} aria-pressed={flagMode}
          aria-label="Modo bandeira" title="Modo bandeira" onClick={() => setFlagMode(v => !v)}>
          {flagMode ? <Flag size={17} fill="currentColor" /> : <MousePointerClick size={17} />}
          <span>Bandeira</span>
        </button>
        <button type="button" className="hud-btn" onClick={() => restart(difficulty)} aria-label="Novo campo" title="Novo campo"><RotateCcw size={18} /></button>
      </GameHud>
      <div className="damas-table minado-table">
        <div className="minado-scroll">
          <div className="minado-board" style={{ gridTemplateColumns: `repeat(${state.w}, 1fr)`, gridTemplateRows: `repeat(${state.h}, 1fr)`, aspectRatio: `${state.w} / ${state.h}`, '--min-ratio': state.w / state.h, '--min-cols': state.w } as React.CSSProperties}
            role="grid" aria-label="Campo minado">
            {state.cells.map((cell, i) => {
              const wrongFlag = state.status === 'lost' && cell.flagged && !cell.mine;
              return (
                <button key={i} type="button" role="gridcell"
                  className={`minado-cell${cell.revealed ? ' open' : ''}${i === state.exploded ? ' exploded' : ''}${wrongFlag ? ' wrong-flag' : ''}`}
                  aria-label={wrongFlag ? 'Bandeira errada, não havia mina'
                    : cell.flagged ? 'Bandeira'
                      : cell.revealed ? (cell.mine ? 'Mina' : cell.adj ? `${cell.adj} minas ao redor` : 'Vazio')
                        : 'Casa fechada'}
                  onClick={() => click(i)}
                  onPointerDown={onPointerDown(i)}
                  onPointerMove={onPointerMove}
                  onPointerUp={clearPress}
                  onPointerCancel={clearPress}
                  onPointerLeave={clearPress}
                  onContextMenu={e => {
                    e.preventDefault();
                    const pointerType = (e.nativeEvent as PointerEvent).pointerType;
                    if (!pointerType || pointerType === 'mouse') {
                      setState(s => toggleFlag(s, i));
                    }
                  }}>
                  {wrongFlag ? (
                    <span className="minado-wrong"><Bomb /><X /></span>
                  ) : cell.flagged && !cell.revealed ? (
                    <Flag className="minado-flag" fill="currentColor" />
                  ) : cell.revealed && cell.mine ? (
                    <Bomb />
                  ) : cell.revealed && cell.adj > 0 ? (
                    <b style={{ color: NUMBER_COLORS[cell.adj] }}>{cell.adj}</b>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
