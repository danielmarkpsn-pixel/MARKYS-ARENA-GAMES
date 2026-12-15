import { useEffect, useState } from 'react';
import { ArrowLeft, Crown, RotateCcw, Trophy } from 'lucide-react';
import { cpuMove, emptyBoard, isDraw, winnerOf, type Board, type Level } from './velhaEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' },
];

export default function Velha({ onBack }: { onBack: () => void }) {
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [level, setLevel] = useState<Level>('medio');
  const [score, setScore] = useState({ you: 0, cpu: 0, draws: 0 });
  const [round, setRound] = useState(1);
  const [cpuStarts, setCpuStarts] = useState(false);
  const [thinking, setThinking] = useState(false);

  const result = winnerOf(board);
  const draw = isDraw(board);
  const over = !!result || draw;
  const played = board.filter(Boolean).length;
  const cpuTurn = !over && (cpuStarts ? played % 2 === 0 : played % 2 === 1);

  // Registra o placar uma única vez ao fechar a rodada.
  const [countedRound, setCountedRound] = useState(0);
  useEffect(() => {
    if (!over || countedRound === round) return;
    setCountedRound(round);
    setScore(s => result
      ? { ...s, [result.winner === 'X' ? 'you' : 'cpu']: s[result.winner === 'X' ? 'you' : 'cpu'] + 1 }
      : { ...s, draws: s.draws + 1 });
  }, [over, result, round, countedRound]);

  useEffect(() => {
    if (!cpuTurn) return;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const move = cpuMove(board, 'O', level);
      if (move !== null) setBoard(b => b.map((c, i) => (i === move ? 'O' : c)));
      setThinking(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [cpuTurn, board, level]);

  const click = (i: number) => {
    if (over || cpuTurn || thinking || board[i]) return;
    setBoard(b => b.map((c, j) => (j === i ? 'X' : c)));
  };

  const nextRound = () => {
    setBoard(emptyBoard());
    setRound(r => r + 1);
    setCpuStarts(s => !s);
    setThinking(false);
  };
  const newMatch = () => {
    setBoard(emptyBoard());
    setScore({ you: 0, cpu: 0, draws: 0 });
    setRound(1);
    setCpuStarts(false);
    setCountedRound(0);
    setThinking(false);
  };

  const status = result
    ? (result.winner === 'X' ? 'Você venceu! Três em linha.' : 'A CPU venceu desta vez. Revanche?')
    : draw
      ? 'Deu velha! Ninguém venceu a rodada.'
      : cpuTurn || thinking
        ? 'CPU pensando…'
        : 'Sua vez: toque numa casa para marcar o X.';

  return (
    <section className="damas velha">
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Jogo da Velha</h2><p>Três em linha contra a CPU em 3 níveis.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-levels" role="group" aria-label="Nível da CPU">
          {LEVELS.map(l => (
            <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>{l.label}</button>
          ))}
        </div>
        <button className="secondary" onClick={newMatch}><RotateCcw size={17} /> Nova partida</button>
      </div>

      <div className="damas-table velha-table">
        <div className="damas-player">
          <span className="damas-avatar cpu"><Crown size={20} /></span>
          <div><b>CPU da Arena</b><small>joga com o O</small></div>
          <span className="dom-score"><small>Vitórias</small><b>{score.cpu}</b></span>
        </div>

        <div className="velha-board" role="grid" aria-label="Tabuleiro do jogo da velha">
          {board.map((cell, i) => (
            <button key={i} role="gridcell" className={`velha-cell${result?.line.includes(i) ? ' win' : ''}`}
              onClick={() => click(i)} disabled={!!cell || over}
              aria-label={`Casa ${i + 1}${cell ? `, ${cell === 'X' ? 'seu X' : 'O da CPU'}` : ', vazia'}`}>
              {cell === 'X' && <svg viewBox="0 0 60 60" className="velha-mark x" aria-hidden="true"><path d="M14 14 L46 46 M46 14 L14 46" /></svg>}
              {cell === 'O' && <svg viewBox="0 0 60 60" className="velha-mark o" aria-hidden="true"><circle cx="30" cy="30" r="17" /></svg>}
            </button>
          ))}
        </div>

        <div className="damas-player">
          <span className="damas-avatar you"><Trophy size={20} /></span>
          <div><b>Você</b><small>joga com o X · empates: {score.draws} · rodada {round}</small></div>
          <span className="dom-score"><small>Vitórias</small><b>{score.you}</b></span>
        </div>

        {over && (
          <div className="dom-actions">
            <button className="primary" onClick={nextRound}>Próxima rodada</button>
            <button className="secondary" onClick={newMatch}><RotateCcw size={17} /> Nova partida (zera o placar)</button>
          </div>
        )}
      </div>

      <p className={`damas-status${over ? ' winner' : ''}`} role="status">{status}</p>
      <p className="damas-rules">O clássico jogo da velha contra a CPU: três em linha vence, quem começa alterna a cada rodada. No Difícil a CPU é imbatível — o melhor resultado é o empate. Login e partidas com amigos chegam nos próximos passos.</p>
    </section>
  );
}
