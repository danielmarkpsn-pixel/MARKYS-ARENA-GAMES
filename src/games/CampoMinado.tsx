import { useEffect, useState } from 'react';
import { ArrowLeft, Bomb, Flag, MousePointerClick, RotateCcw, Timer } from 'lucide-react';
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
    <section className="damas minado">
      <div className="damas-top">
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Campo Minado</h2><p>Desarme o campo usando só a lógica.</p></div>
        <span className="vinteum-chips"><Timer size={17} /> {seconds}s</span>
      </div>
      <div className="damas-table minado-table">
        <div className="minado-bar">
          <span className="minado-counter"><Bomb size={17} /> {remaining}</span>
          <div className="damas-levels" role="group" aria-label="Dificuldade">
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map(d => (
              <button key={d} className={difficulty === d ? 'level active' : 'level'} aria-pressed={difficulty === d}
                onClick={() => restart(d)}>{DIFFICULTIES[d].label}</button>
            ))}
          </div>
          <span className="minado-counter"><Timer size={17} /> {seconds}</span>
        </div>
        <div className="minado-scroll">
          <div className="minado-board" style={{ gridTemplateColumns: `repeat(${state.w}, 1fr)`, minWidth: state.w > 16 ? 720 : undefined }}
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
        <p className="damas-status" role="status">{status}</p>
        <div className="dom-actions">
          <button className={flagMode ? 'primary' : 'secondary'} aria-pressed={flagMode} onClick={() => setFlagMode(v => !v)}>
            {flagMode ? <Flag size={16} /> : <MousePointerClick size={16} />} {flagMode ? 'Modo bandeira ligado' : 'Modo bandeira'}
          </button>
          <button className="secondary" onClick={() => restart(difficulty)}><RotateCcw size={16} /> Novo campo</button>
        </div>
        <p className="damas-rules">Botão direito marca bandeira no computador; no celular, ligue o modo bandeira. Vença abrindo todas as casas sem mina.</p>
      </div>
    </section>
  );
}
