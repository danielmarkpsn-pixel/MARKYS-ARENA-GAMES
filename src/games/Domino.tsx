import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Crown, Layers, RotateCcw, Trophy } from 'lucide-react';
import {
  applyAction, canPlay, chainEnds, chooseAction, deal, isDouble, legalPlays,
  tileKey, type GameState, type Level, type Play, type Player, type Tile,
} from './dominoEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' },
];

// Posições dos pontos numa grade 3x3, como numa peça de verdade.
const PIPS: Record<number, number[]> = {
  0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

function Half({ value }: { value: number }) {
  return (
    <span className="dom-half" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={PIPS[value].includes(i) ? 'dom-pip' : 'dom-pip empty'} />
      ))}
    </span>
  );
}

function tileLabel(t: Tile): string {
  return isDouble(t) ? `carroça de ${t.a}` : `${t.a} e ${t.b}`;
}

function openingNotice(game: GameState): string {
  const { player, tile, byDouble } = game.opening;
  const who = player === 'you' ? 'Você abriu' : 'A CPU abriu';
  return byDouble
    ? `${who} com a maior carroça: ${tileLabel(tile)}.`
    : `Ninguém tinha carroça: ${who.toLowerCase()} com a peça mais pesada (${tileLabel(tile)}).`;
}

export default function Domino({ onBack }: { onBack: () => void }) {
  const [game, setGame] = useState<GameState>(() => deal());
  const [scores, setScores] = useState<Record<Player, number>>({ you: 0, cpu: 0 });
  const [round, setRound] = useState(1);
  const [level, setLevel] = useState<Level>('medio');
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>(() => openingNotice(game));
  const gameRef = useRef(game);
  gameRef.current = game;

  const ends = chainEnds(game.chain);
  const myPlays = useMemo(() => legalPlays(game, 'you'), [game]);
  const playableKeys = useMemo(() => new Set(myPlays.map(p => tileKey(p.tile))), [myPlays]);
  const myTurn = game.phase === 'playing' && game.turn === 'you';
  const mustDraw = myTurn && !canPlay(game, 'you') && game.boneyard.length > 0;
  const mustPass = myTurn && !canPlay(game, 'you') && game.boneyard.length === 0;
  const selectedPlays = selected ? myPlays.filter(p => tileKey(p.tile) === selected) : [];
  const choosingEnd = myTurn && selectedPlays.length > 1 && ends !== null && ends.left !== ends.right;

  // Aplica uma transição e, se ela fechar a rodada, soma os pontos ao placar.
  const commit = (next: GameState, message?: string) => {
    if (gameRef.current.phase === 'playing' && next.phase === 'roundOver' && next.result && next.result.winner !== 'draw') {
      const winner = next.result.winner;
      setScores(s => ({ ...s, [winner]: s[winner] + (next.result?.points ?? 0) }));
    }
    setGame(next);
    setSelected(null);
    if (message) setNotice(message);
  };

  // CPU joga uma ação por vez (jogar, comprar ou passar), com pausa
  // para o jogador acompanhar; comprar de novo reagenda pelo efeito.
  useEffect(() => {
    if (game.phase !== 'playing' || game.turn !== 'cpu') return;
    const timer = window.setTimeout(() => {
      const action = chooseAction(gameRef.current, 'cpu', level);
      if (!action) return;
      const next = applyAction(gameRef.current, action);
      const message = action.type === 'play'
        ? `A CPU jogou ${tileLabel(action.play.tile)} na ponta ${action.play.end === 'left' ? 'esquerda' : 'direita'}.`
        : action.type === 'draw'
          ? 'A CPU não tinha jogada e comprou do monte.'
          : 'A CPU não tinha jogada e passou a vez.';
      commit(next, message);
    }, 800);
    return () => window.clearTimeout(timer);
    // commit é estável o bastante para este efeito: lê sempre gameRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, level]);

  const startRound = (resetScores: boolean) => {
    const next = deal();
    if (resetScores) { setScores({ you: 0, cpu: 0 }); setRound(1); }
    else setRound(r => r + 1);
    setGame(next);
    setSelected(null);
    setNotice(openingNotice(next));
  };

  const playMine = (play: Play) => {
    commit(applyAction(game, { type: 'play', player: 'you', play }),
      `Você jogou ${tileLabel(play.tile)} na ponta ${play.end === 'left' ? 'esquerda' : 'direita'}.`);
  };

  const clickTile = (tile: Tile) => {
    if (!myTurn) return;
    const plays = myPlays.filter(p => tileKey(p.tile) === tileKey(tile));
    if (plays.length === 0) {
      setSelected(null);
      if (ends) setNotice(`A peça ${tileLabel(tile)} não encaixa nas pontas ${ends.left} e ${ends.right}.`);
      return;
    }
    if (plays.length === 1 || (ends && ends.left === ends.right)) { playMine(plays[0]); return; }
    setSelected(tileKey(tile));
    setNotice(`A peça ${tileLabel(tile)} serve nas duas pontas: escolha onde jogar.`);
  };

  const result = game.result;
  const status = game.phase === 'roundOver' && result
    ? result.winner === 'draw'
      ? `Rodada travada e empatada: ${result.handPoints.you} a ${result.handPoints.cpu} pontos na mão. Ninguém marca.`
      : result.reason === 'empty'
        ? `${result.winner === 'you' ? 'Você bateu' : 'A CPU bateu'} e marcou ${result.points} pontos das peças que sobraram ${result.winner === 'you' ? 'na mão da CPU' : 'na sua mão'}.`
        : `Rodada travada: ${result.winner === 'you' ? 'você tinha' : 'a CPU tinha'} menos pontos na mão (${result.handPoints.you} a ${result.handPoints.cpu}) e marcou a diferença, ${result.points} pontos.`
    : game.turn === 'cpu'
      ? 'CPU pensando…'
      : choosingEnd
        ? 'Escolha a ponta para jogar.'
        : mustDraw
          ? 'Você não tem jogada: compre do monte.'
          : mustPass
            ? 'Você não tem jogada e o monte acabou: passe a vez.'
            : 'Sua vez: toque numa peça destacada.';

  const last = game.lastAction;
  const isLastPlaced = (index: number) =>
    !!last && (last.type === 'play' || last.type === 'open') &&
    ((last.end === 'left' && index === 0) ||
      (last.end === 'right' && index === game.chain.length - 1) ||
      (last.type === 'open' && game.chain.length === 1));

  return (
    <section className="damas domino">
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Dominó</h2><p>O clássico das mesas: duplo-seis, monte e placar por rodadas.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-levels" role="group" aria-label="Nível da CPU">
          {LEVELS.map(l => (
            <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>{l.label}</button>
          ))}
        </div>
        <button className="secondary" onClick={() => startRound(true)}><RotateCcw size={17} /> Nova partida</button>
      </div>

      <div className="damas-table">
        <div className="damas-player">
          <span className="damas-avatar cpu"><Crown size={20} /></span>
          <div><b>CPU da Arena</b><small>{game.hands.cpu.length} {game.hands.cpu.length === 1 ? 'peça' : 'peças'} na mão</small></div>
          <span className="dom-backs" aria-hidden="true">
            {game.hands.cpu.map((_, i) => <span key={i} className="dom-back" />)}
          </span>
          <span className="dom-score"><small>Placar</small><b>{scores.cpu}</b></span>
        </div>

        <div className="dom-chain-wrap">
          <div className="dom-chain" aria-label={`Cadeia de dominó, pontas ${ends?.left} e ${ends?.right}`}>
            {game.chain.map((placed, i) => {
              const double = placed.left === placed.right;
              const classes = ['dom-tile', 'placed', double ? 'double' : '',
                isLastPlaced(i) ? 'last' : '',
                choosingEnd && (i === 0 || i === game.chain.length - 1) ? 'end-choice' : ''].join(' ');
              return (
                <span key={i} className={classes} title={`${placed.left} e ${placed.right}`}>
                  <Half value={placed.left} />
                  <span className="dom-divider" />
                  <Half value={placed.right} />
                </span>
              );
            })}
          </div>
          <div className="dom-boneyard">
            <Layers size={16} /> Monte: <b>{game.boneyard.length}</b>
            <span className="dom-round">Rodada {round}</span>
          </div>
        </div>

        <div className="damas-player">
          <span className="damas-avatar you"><Trophy size={20} /></span>
          <div><b>Você</b><small>{game.hands.you.length} {game.hands.you.length === 1 ? 'peça' : 'peças'} na mão</small></div>
          <span className="dom-score"><small>Placar</small><b>{scores.you}</b></span>
        </div>

        <div className="dom-hand" aria-label="Suas peças">
          {[...game.hands.you].sort((x, y) => y.b - x.b || y.a - x.a).map(tile => {
            const playable = myTurn && playableKeys.has(tileKey(tile));
            const classes = ['dom-tile', 'hand', playable ? 'playable' : '',
              selected === tileKey(tile) ? 'selected' : '',
              myTurn && !playable ? 'dimmed' : ''].join(' ');
            return (
              <button key={tileKey(tile)} className={classes} onClick={() => clickTile(tile)}
                aria-label={`Peça ${tileLabel(tile)}${playable ? ', jogável' : ''}`} aria-pressed={selected === tileKey(tile)}>
                <Half value={tile.a} />
                <span className="dom-divider" />
                <Half value={tile.b} />
              </button>
            );
          })}
          {game.hands.you.length === 0 && <p className="dom-empty-hand">Mão vazia — você bateu!</p>}
        </div>

        <div className="dom-actions">
          {choosingEnd && ends && (
            <>
              <button className="primary" onClick={() => playMine(selectedPlays.find(p => p.end === 'left') as Play)}>
                ◀ Ponta esquerda ({ends.left})
              </button>
              <button className="primary" onClick={() => playMine(selectedPlays.find(p => p.end === 'right') as Play)}>
                Ponta direita ({ends.right}) ▶
              </button>
            </>
          )}
          {mustDraw && (
            <button className="primary" onClick={() => commit(applyAction(game, { type: 'draw', player: 'you' }), 'Você comprou uma peça do monte.')}>
              <Layers size={17} /> Comprar do monte ({game.boneyard.length})
            </button>
          )}
          {mustPass && (
            <button className="primary" onClick={() => commit(applyAction(game, { type: 'pass', player: 'you' }), 'Você passou a vez.')}>
              Passar a vez
            </button>
          )}
          {game.phase === 'roundOver' && (
            <>
              <button className="primary" onClick={() => startRound(false)}>Próxima rodada</button>
              <button className="secondary" onClick={() => startRound(true)}><RotateCcw size={17} /> Nova partida (zera o placar)</button>
            </>
          )}
        </div>
      </div>

      <p className={`damas-status${game.phase === 'roundOver' ? ' winner' : ''}`} role="status">{status}</p>
      <p className="dom-notice" role="status">{notice}</p>
      <p className="damas-rules">Dominó duplo-seis contra a CPU: abre quem tem a maior carroça, sem jogada compra-se do monte, e quem bate marca os pontos que sobraram na mão do oponente. Login e partidas com amigos chegam nos próximos passos — por enquanto, você contra a CPU, grátis.</p>
    </section>
  );
}
