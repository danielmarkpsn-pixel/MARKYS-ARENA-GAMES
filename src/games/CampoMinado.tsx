import { useEffect, useState } from 'react';
import { Bomb, Flag, MousePointerClick, RotateCcw, Timer } from 'lucide-react';
import GameHud from './GameHud';
import {
  DIFFICULTIES, chordCell, createMinado, flagsUsed, revealCell, toggleFlag,
  type Difficulty, type MinadoState,
} from './minadoEngine';

const NUMBER_COLORS = ['', '#2456c8', '#1e7d32', '#d23b2e', '#3b2e8f', '#8f2e2e', '#12808a', '#1c1c1c', '#5c5c5c'];

export default function CampoMinado({ onBack }: { onBack: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>('iniciante');
  const [state, setState] = useState<MinadoState>(() => createMinado('iniciante'));
  const [flagMode, setFlagMode] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (state.status !== 'playing') return;
    const timer = window.setInterval(() => setSeconds(s => Math.min(999, s + 1)), 1000);
    return () => window.clearInterval(timer);
  }, [state.status]);

  const restart = (diff: Difficulty) => {
    setDifficulty(diff);
    setState(createMinado(diff));
    setSeconds(0);
    setFlagMode(false);
  };

  const click = (i: number) => {
    if (state.status === 'won' || state.status === 'lost') return;
    if (flagMode) { setState(s => toggleFlag(s, i)); return; }
    if (state.cells[i].revealed) setState(s => chordCell(s, i));
    else setState(s => revealCell(s, i));
  };

  const remaining = state.mines - flagsUsed(state);
  const status = state.status === 'won' ? `Você venceu em ${seconds}s! Campo limpo sem explodir nenhuma mina.`
    : state.status === 'lost' ? 'Boom! Você pisou numa mina. Tente de novo.'
    : state.status === 'ready' ? 'Primeiro clique sempre seguro. Os números contam as minas ao redor.'
    : flagMode ? 'Modo bandeira: toque para marcar ou desmarcar onde você acha que há mina.'
    : 'Toque para revelar. Clique num número aberto com as bandeiras certas para abrir os vizinhos.';

  return (
    <section className="damas minado game-screen">
      <GameHud title="Campo Minado" onBack={onBack}>
        <span className="minado-counter"><Bomb size={16} /> {remaining}</span>
        <span className="minado-counter"><Timer size={16} /> {seconds}</span>
        <button type="button" className="hud-btn" onClick={() => restart(difficulty)} aria-label="Novo campo" title="Novo campo"><RotateCcw size={18} /></button>
      </GameHud>
      <div className="damas-table minado-table">
        <div className="minado-bar">
          <div className="damas-levels" role="group" aria-label="Dificuldade">
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map(d => (
              <button key={d} className={difficulty === d ? 'level active' : 'level'} aria-pressed={difficulty === d}
                onClick={() => restart(d)}>{DIFFICULTIES[d].label}</button>
            ))}
          </div>
          <button className={flagMode ? 'primary' : 'secondary'} aria-pressed={flagMode} onClick={() => setFlagMode(v => !v)}>
            {flagMode ? <Flag size={16} /> : <MousePointerClick size={16} />} Bandeira
          </button>
        </div>
        <div className="minado-scroll">
          <div className="minado-board" style={{ gridTemplateColumns: `repeat(${state.w}, 1fr)`, gridTemplateRows: `repeat(${state.h}, 1fr)`, aspectRatio: `${state.w} / ${state.h}`, '--min-ratio': state.w / state.h } as React.CSSProperties}
            role="grid" aria-label="Campo minado">
            {state.cells.map((cell, i) => (
              <button key={i} role="gridcell"
                className={`minado-cell${cell.revealed ? ' open' : ''}${i === state.exploded ? ' exploded' : ''}`}
                aria-label={cell.flagged ? 'Bandeira' : cell.revealed ? (cell.mine ? 'Mina' : cell.adj ? `${cell.adj} minas ao redor` : 'Vazio') : 'Casa fechada'}
                onClick={() => click(i)}
                onContextMenu={e => { e.preventDefault(); setState(s => toggleFlag(s, i)); }}>
                {cell.flagged && !cell.revealed && <Flag size={15} className="minado-flag" fill="currentColor" />}
                {cell.revealed && cell.mine && <Bomb size={16} />}
                {cell.revealed && !cell.mine && cell.adj > 0 &&
                  <b style={{ color: NUMBER_COLORS[cell.adj] }}>{cell.adj}</b>}
              </button>
            ))}
          </div>
        </div>
        <p className="game-status-line" role="status">{status}</p>
      </div>
    </section>
  );
}
