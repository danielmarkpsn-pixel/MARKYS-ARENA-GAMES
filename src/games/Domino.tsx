import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Crown, Layers, RotateCcw, Trophy } from 'lucide-react';
import {
  applyAction, canPlay, chainEnds, chooseAction, deal, isDouble, legalPlays,
  tileKey, type End, type GameState, type Level, type Play, type Player, type Tile,
} from './dominoEngine';
import { layoutBounds, layoutChain, type LaidTile } from './dominoLayout';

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
    <span className="dom2-half" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={PIPS[value].includes(i) ? 'dom2-pip' : 'dom2-pip empty'} />
      ))}
    </span>
  );
}

// Pedra deitada na mesa: eixo longo na horizontal local, girada pelo
// ângulo da cobra. near fica à esquerda local, far à direita.
function TableTile({ laid, unit, origin, last, ghost, onGhostClick }: {
  laid: LaidTile; unit: number; origin: { x: number; y: number };
  last?: boolean; ghost?: boolean; onGhostClick?: () => void;
}) {
  const style = {
    width: unit * 2, height: unit,
    left: origin.x + laid.rect.cx * unit,
    top: origin.y + laid.rect.cy * unit,
    transform: `translate(-50%, -50%) rotate(${laid.angle}deg)`,
    fontSize: unit,
  } as React.CSSProperties;
  const classes = `dom2-tile placed${last ? ' last' : ''}${ghost ? ' ghost' : ''}`;
  const content = (<><Half value={laid.near} /><span className="dom2-divider" /><Half value={laid.far} /></>);
  if (ghost && onGhostClick) {
    return (
      <button type="button" className={classes} style={style} onClick={onGhostClick}
        aria-label={`Jogar aqui, ponta ${laid.far}`}>{content}</button>
    );
  }
  return <span className={classes} style={style} title={`${laid.near} e ${laid.far}`}>{content}</span>;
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

type DragState = {
  tile: Tile; x: number; y: number; active: boolean; hoverEnd: End | null;
};

export default function Domino({ onBack }: { onBack: () => void }) {
  const [game, setGame] = useState<GameState>(() => deal());
  const [scores, setScores] = useState<Record<Player, number>>({ you: 0, cpu: 0 });
  const [round, setRound] = useState(1);
  const [level, setLevel] = useState<Level>('medio');
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>(() => openingNotice(game));
  const [drag, setDrag] = useState<DragState | null>(null);
  const [tableSize, setTableSize] = useState({ w: 720, h: 420 });
  const gameRef = useRef(game);
  gameRef.current = game;
  const tableRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number; tile: Tile } | null>(null);
  const suppressClick = useRef(0);

  const ends = chainEnds(game.chain);
  const myPlays = useMemo(() => legalPlays(game, 'you'), [game]);
  const playableKeys = useMemo(() => new Set(myPlays.map(p => tileKey(p.tile))), [myPlays]);
  const myTurn = game.phase === 'playing' && game.turn === 'you';
  const mustDraw = myTurn && !canPlay(game, 'you') && game.boneyard.length > 0;
  const mustPass = myTurn && !canPlay(game, 'you') && game.boneyard.length === 0;
  const selectedPlays = selected ? myPlays.filter(p => tileKey(p.tile) === selected) : [];
  const choosingEnd = myTurn && selectedPlays.length > 1 && ends !== null && ends.left !== ends.right;

  // Mede a área da cadeia para escalar a cobra sem rolar a página.
  useEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setTableSize({ w: el.clientWidth, h: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const commit = (next: GameState, message?: string) => {
    if (gameRef.current.phase === 'playing' && next.phase === 'roundOver' && next.result && next.result.winner !== 'draw') {
      const winner = next.result.winner;
      setScores(s => ({ ...s, [winner]: s[winner] + (next.result?.points ?? 0) }));
    }
    setGame(next);
    setSelected(null);
    setDrag(null);
    if (message) setNotice(message);
  };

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, level]);

  const startRound = (resetScores: boolean) => {
    const next = deal();
    if (resetScores) { setScores({ you: 0, cpu: 0 }); setRound(1); }
    else setRound(r => r + 1);
    setGame(next);
    setSelected(null);
    setDrag(null);
    setNotice(openingNotice(next));
  };

  const playMine = (play: Play) => {
    commit(applyAction(gameRef.current, { type: 'play', player: 'you', play }),
      `Você jogou ${tileLabel(play.tile)} na ponta ${play.end === 'left' ? 'esquerda' : 'direita'}.`);
  };

  const clickTile = (tile: Tile) => {
    if (Date.now() - suppressClick.current < 250) return;
    if (!myTurn) return;
    const plays = myPlays.filter(p => tileKey(p.tile) === tileKey(tile));
    if (plays.length === 0) {
      setSelected(null);
      if (ends) setNotice(`A peça ${tileLabel(tile)} não encaixa nas pontas ${ends.left} e ${ends.right}.`);
      return;
    }
    if (plays.length === 1 || (ends && ends.left === ends.right)) { playMine(plays[0]); return; }
    setSelected(tileKey(tile));
    setNotice(`A peça ${tileLabel(tile)} serve nas duas pontas: toque numa ponta destacada ou arraste a pedra até ela.`);
  };

  // --- Cobra + fantasmas das pontas -------------------------------------
  const laid = useMemo(() => layoutChain(game.chain, game.opening.tile), [game]);
  const focusTile: Tile | null = drag?.active
    ? drag.tile
    : selected ? game.hands.you.find(t => tileKey(t) === selected) ?? null : null;
  const ghostPlays = focusTile && myTurn
    ? myPlays.filter(p => tileKey(p.tile) === tileKey(focusTile))
    : [];
  const ghosts = useMemo(() => {
    if (!focusTile || ghostPlays.length === 0) return [] as { play: Play; laid: LaidTile }[];
    return ghostPlays.map(play => {
      const hypothetical = applyAction(game, { type: 'play', player: 'you', play });
      const all = layoutChain(hypothetical.chain, hypothetical.opening.tile);
      const index = play.end === 'left' ? 0 : hypothetical.chain.length - 1;
      return { play, laid: all[index] };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, focusTile && tileKey(focusTile), ghostPlays.length]);

  const bounds = layoutBounds([...laid, ...ghosts.map(g => g.laid)]);
  const unit = Math.max(13, Math.min(38,
    tableSize.w / (bounds.maxX - bounds.minX + 1.4),
    tableSize.h / (bounds.maxY - bounds.minY + 1.4)));
  const origin = {
    x: tableSize.w / 2 - ((bounds.minX + bounds.maxX) / 2) * unit,
    y: tableSize.h / 2 - ((bounds.minY + bounds.maxY) / 2) * unit,
  };
  // --- Arrastar a pedra --------------------------------------------------
  const onTilePointerDown = (tile: Tile) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!myTurn) return;
    dragStart.current = { x: e.clientX, y: e.clientY, tile };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStart.current;
    if (!start) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 8 && !drag?.active) return;
    let hoverEnd: End | null = null;
    const rect = tableRef.current?.getBoundingClientRect();
    if (rect) {
      let best = Math.max(84, unit * 2.6);
      for (const g of ghostCentersFor(start.tile)) {
        const d = Math.hypot(e.clientX - (rect.left + g.x), e.clientY - (rect.top + g.y));
        if (d < best) { best = d; hoverEnd = g.end; }
      }
    }
    setDrag({ tile: start.tile, x: e.clientX, y: e.clientY, active: true, hoverEnd });
  };
  // Centros dos fantasmas de uma pedra qualquer da mão (para o arrastar
  // saber onde soltar mesmo antes do estado do arrasto existir).
  const ghostCentersFor = (tile: Tile) => {
    const plays = myPlays.filter(p => tileKey(p.tile) === tileKey(tile));
    return plays.map(play => {
      const hypothetical = applyAction(game, { type: 'play', player: 'you', play });
      const all = layoutChain(hypothetical.chain, hypothetical.opening.tile);
      const laidGhost = all[play.end === 'left' ? 0 : hypothetical.chain.length - 1];
      const b = layoutBounds([...laid, laidGhost]);
      const u = Math.max(13, Math.min(38,
        tableSize.w / (b.maxX - b.minX + 1.4), tableSize.h / (b.maxY - b.minY + 1.4)));
      return {
        end: play.end,
        x: tableSize.w / 2 + (laidGhost.rect.cx - (b.minX + b.maxX) / 2) * u,
        y: tableSize.h / 2 + (laidGhost.rect.cy - (b.minY + b.maxY) / 2) * u,
      };
    });
  };
  const onTilePointerUp = () => {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start || !drag?.active) { setDrag(null); return; }
    suppressClick.current = Date.now();
    const play = drag.hoverEnd
      ? myPlays.find(p => tileKey(p.tile) === tileKey(start.tile) && p.end === drag.hoverEnd)
      : undefined;
    setDrag(null);
    if (play) { playMine(play); return; }
    if (ends) {
      setNotice(playableKeys.has(tileKey(start.tile))
        ? `Solte a pedra sobre uma ponta destacada (${ends.left} ou ${ends.right}) para jogar.`
        : `A peça ${tileLabel(start.tile)} não encaixa nas pontas ${ends.left} e ${ends.right}.`);
    }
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
            : 'Sua vez: arraste uma pedra destacada até a ponta, ou toque nela.';

  const last = game.lastAction;
  const isLastPlaced = (index: number) =>
    !!last && (last.type === 'play' || last.type === 'open') &&
    ((last.end === 'left' && index === 0) ||
      (last.end === 'right' && index === game.chain.length - 1) ||
      (last.type === 'open' && game.chain.length === 1));

  const revealCpu = game.phase === 'roundOver';

  return (
    <section className="domino dom2">
      <div className="dom2-layout">
        <aside className="dom2-side dom2-side-left">
          <div className="dom2-brand">
            <span className="eyebrow subdued">JOGOS CLÁSSICOS</span>
            <h2>Dominó</h2>
            <p>Duplo-seis, monte e placar por rodadas.</p>
          </div>

          <div className={`dom2-player${game.turn === 'cpu' && game.phase === 'playing' ? ' turn' : ''}`}>
            <span className="damas-avatar cpu"><Crown size={20} /></span>
            <div className="dom2-player-info">
              <b>CPU da Arena</b>
              <small>{game.hands.cpu.length} {game.hands.cpu.length === 1 ? 'peça' : 'peças'} na mão</small>
            </div>
            <span className="dom2-score"><small>Placar</small><b>{scores.cpu}</b></span>
          </div>
          {revealCpu && game.hands.cpu.length > 0 && (
            <div className="dom2-reveal" aria-label="Mão da CPU revelada">
              <small>Mão da CPU</small>
              <div className="dom2-reveal-tiles">
                {game.hands.cpu.map(tile => (
                  <span key={tileKey(tile)} className="dom2-tile mini" title={tileLabel(tile)}>
                    <Half value={tile.a} /><span className="dom2-divider" /><Half value={tile.b} />
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className={`dom2-player${myTurn ? ' turn' : ''}`}>
            <span className="damas-avatar you"><Trophy size={20} /></span>
            <div className="dom2-player-info">
              <b>Você</b>
              <small>{game.hands.you.length} {game.hands.you.length === 1 ? 'peça' : 'peças'} na mão</small>
            </div>
            <span className="dom2-score"><small>Placar</small><b>{scores.you}</b></span>
          </div>

          <div className="dom2-facts">
            <span>Rodada <b>{round}</b></span>
            <span>Pontas <b>{ends ? `${ends.left} · ${ends.right}` : '—'}</b></span>
            <span>Na mesa <b>{game.chain.length}</b></span>
          </div>

          <button
            type="button"
            className={`dom2-boneyard${mustDraw ? ' must' : ''}`}
            disabled={!mustDraw}
            onClick={() => commit(applyAction(game, { type: 'draw', player: 'you' }), 'Você comprou uma peça do monte.')}
            aria-label={`Monte com ${game.boneyard.length} peças${mustDraw ? ', toque para comprar' : ''}`}
          >
            <span className="dom2-boneyard-stack" aria-hidden="true">
              {Array.from({ length: Math.min(5, game.boneyard.length) }, (_, i) => (
                <span key={i} className="dom2-back" style={{ transform: `translate(${i * 3}px, ${-i * 2}px) rotate(${-4 + i * 2}deg)` }} />
              ))}
              {game.boneyard.length === 0 && <span className="dom2-boneyard-empty">vazio</span>}
            </span>
            <span className="dom2-boneyard-label"><Layers size={15} /> Monte <b>{game.boneyard.length}</b></span>
          </button>
        </aside>

        <div className="dom2-table">
          <div className="dom2-cpu-rack" aria-hidden="true">
            {revealCpu
              ? <span className="dom2-cpu-rack-label">rodada encerrada</span>
              : game.hands.cpu.map((_, i) => <span key={i} className="dom2-back rack" />)}
          </div>

          <div
            ref={tableRef}
            className="dom2-chain"
            role="img"
            aria-label={`Cadeia de dominó com ${game.chain.length} peças, pontas ${ends?.left} e ${ends?.right}`}
          >
            {laid.map(t => (
              <TableTile key={t.index} laid={t} unit={unit} origin={origin} last={isLastPlaced(t.index)} />
            ))}
            {ghosts.map(g => (
              <TableTile
                key={g.play.end}
                laid={g.laid}
                unit={unit}
                origin={origin}
                ghost
                onGhostClick={drag?.active ? undefined : () => playMine(g.play)}
              />
            ))}
          </div>

          <div className="dom2-hand-rack">
            <div className="dom2-hand" aria-label="Suas peças">
              {game.hands.you.map(tile => {
                const playable = myTurn && playableKeys.has(tileKey(tile));
                const classes = ['dom2-tile', 'hand', playable ? 'playable' : '',
                  selected === tileKey(tile) ? 'selected' : '',
                  drag?.active && tileKey(drag.tile) === tileKey(tile) ? 'dragging' : '',
                  myTurn && !playable ? 'dimmed' : ''].join(' ');
                return (
                  <button
                    key={tileKey(tile)}
                    className={classes}
                    onClick={() => clickTile(tile)}
                    onPointerDown={onTilePointerDown(tile)}
                    onPointerMove={onTilePointerMove}
                    onPointerUp={onTilePointerUp}
                    onPointerCancel={onTilePointerUp}
                    aria-label={`Peça ${tileLabel(tile)}${playable ? ', jogável — arraste até uma ponta ou toque' : ''}`}
                    aria-pressed={selected === tileKey(tile)}
                  >
                    <Half value={tile.a} />
                    <span className="dom2-divider" />
                    <Half value={tile.b} />
                  </button>
                );
              })}
              {game.hands.you.length === 0 && <p className="dom2-empty-hand">Mão vazia — você bateu!</p>}
            </div>
          </div>
        </div>

        <aside className="dom2-side dom2-side-right">
          <p className={`dom2-status${game.phase === 'roundOver' ? ' winner' : ''}`} role="status">{status}</p>
          <p className="dom2-notice" role="status">{notice}</p>

          <div className="dom2-actions">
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
                <button className="secondary" onClick={() => startRound(true)}>
                  <RotateCcw size={17} /> Nova partida (zera o placar)
                </button>
              </>
            )}
          </div>

          <div className="dom2-levels" role="group" aria-label="Nível da CPU">
            <small>Nível da CPU</small>
            <div>
              {LEVELS.map(l => (
                <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>{l.label}</button>
              ))}
            </div>
          </div>

          <button className="secondary dom2-new" onClick={() => startRound(true)}>
            <RotateCcw size={17} /> Nova partida
          </button>
          <button className="secondary dom2-back-btn" onClick={onBack}>
            <ArrowLeft size={17} /> Voltar ao catálogo
          </button>

          <p className="dom2-rules">
            Abre quem tem a maior carroça. Sem jogada, compra-se do monte; quem bate
            marca os pontos que sobraram na mão do oponente. Arraste a pedra até a
            ponta destacada ou toque nela. Login e partidas com amigos chegam nos
            próximos passos — por enquanto, você contra a CPU, grátis.
          </p>
        </aside>
      </div>

      {drag?.active && (
        <span
          className={`dom2-tile drag-float${drag.hoverEnd ? ' snap' : ''}`}
          style={{
            left: drag.x, top: drag.y,
            transform: `translate(-50%, -60%) rotate(${drag.hoverEnd ? (ghosts.find(g => g.play.end === drag.hoverEnd)?.laid.angle ?? 0) : 0}deg)`,
          } as React.CSSProperties}
          aria-hidden="true"
        >
          <Half value={drag.hoverEnd ? (ghosts.find(g => g.play.end === drag.hoverEnd)?.laid.near ?? drag.tile.a) : drag.tile.a} />
          <span className="dom2-divider" />
          <Half value={drag.hoverEnd ? (ghosts.find(g => g.play.end === drag.hoverEnd)?.laid.far ?? drag.tile.b) : drag.tile.b} />
        </span>
      )}
    </section>
  );
}
