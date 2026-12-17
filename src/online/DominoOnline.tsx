import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import type { MatchDetail } from '../online';
import { layoutBounds, layoutChain, type LaidTile } from '../games/dominoLayout';
import type { PlacedTile } from '../games/dominoEngine';
import './domino-online.css';

// Dominó online: mesma mesa verde e cobra em L do solo. O estado é a
// view do servidor (minha mão, contagens, cadeia pública) — mão do
// oponente e monte nunca chegam aqui. Toque na pedra jogável; se ela
// encaixa nas duas pontas, toque no fantasma da ponta escolhida.

type Tile = { a: number; b: number };
type Placed = { left: number; right: number; by: 'x' | 'o' };
type End = 'left' | 'right';
type DominoView = {
  phase: 'playing' | 'finished';
  turn: 'x' | 'o';
  myHand: Tile[];
  opponentCount: number;
  boneyardCount: number;
  chain: Placed[];
  ends: { left: number; right: number } | null;
  opening: { side: 'x' | 'o'; tile: Tile; byDouble: boolean } | null;
  lastAction: { side: 'x' | 'o'; type: 'open' | 'play' | 'draw' | 'pass'; tile?: Tile; end?: End } | null;
  outcome: {
    winnerSide: 'x' | 'o' | null;
    reason: 'batida' | 'fechado';
    points: number;
    handPoints: { x: number; o: number };
  } | null;
};

const PIPS: Record<number, number[]> = {
  0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};
const tileKey = (t: Tile) => `${t.a}-${t.b}`;
const tileLabel = (t: Tile) => (t.a === t.b ? `carroça de ${t.a}` : `${t.a} e ${t.b}`);

function Half({ value }: { value: number }) {
  return (
    <span className="dom2-half" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={PIPS[value].includes(i) ? 'dom2-pip' : 'dom2-pip empty'} />
      ))}
    </span>
  );
}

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

type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

export default function DominoOnline({ match, onMove, busy }: Props) {
  const view = match.state as unknown as DominoView;
  const opponentSide = match.mySide === 'x' ? 'o' : 'x';
  const opponent = match.players[opponentSide];
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [tableSize, setTableSize] = useState({ w: 720, h: 420 });
  const tableRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setTableSize({ w: el.clientWidth, h: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Seleção só vale pra posição atual: cadeia/mão/vez mudaram, limpa.
  const positionKey = `${view.chain.length}|${view.myHand.length}|${view.turn}|${view.phase}`;
  const lastPosition = useRef(positionKey);
  useEffect(() => {
    if (lastPosition.current !== positionKey) {
      lastPosition.current = positionKey;
      setSelected(null);
    }
  }, [positionKey]);

  const ends = view.ends;
  const myTurn = match.status === 'playing' && view.phase === 'playing'
    && view.turn === match.mySide && !busy;
  const playsFor = (tile: Tile): End[] => {
    if (!ends) return [];
    const out: End[] = [];
    if (tile.a === ends.left || tile.b === ends.left) out.push('left');
    if (tile.a === ends.right || tile.b === ends.right) out.push('right');
    return out;
  };
  const playableKeys = useMemo(
    () => new Set(view.myHand.filter((t) => playsFor(t).length > 0).map(tileKey)),
    // playsFor só depende das pontas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.myHand, ends?.left, ends?.right],
  );
  const mustDraw = myTurn && playableKeys.size === 0 && view.boneyardCount > 0;
  const mustPass = myTurn && playableKeys.size === 0 && view.boneyardCount === 0;
  const selectedTile = selected
    ? view.myHand.find((t) => tileKey(t) === selected) ?? null : null;
  const choosingEnd = myTurn && selectedTile !== null
    && playsFor(selectedTile).length > 1 && ends !== null && ends.left !== ends.right;

  const send = async (move: unknown) => {
    setNotice('');
    try {
      await onMove(move);
      setSelected(null);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Jogada recusada. Tente de novo.');
    }
  };
  const playTile = (tile: Tile, end: End) => void send({ type: 'play', tile, end });

  const clickTile = (tile: Tile) => {
    if (!myTurn) return;
    const plays = playsFor(tile);
    if (plays.length === 0) {
      setSelected(null);
      if (ends) setNotice(`Não encaixa em ${ends.left} · ${ends.right}`);
      return;
    }
    if (plays.length === 1 || (ends && ends.left === ends.right)) {
      playTile(tile, plays[0]);
      return;
    }
    setSelected(tileKey(tile));
    setNotice('Escolha a ponta');
  };

  // Cobra + fantasmas das pontas pra pedra selecionada (igual ao solo).
  const laid = useMemo(
    () => layoutChain(view.chain as unknown as PlacedTile[], view.opening?.tile ?? { a: 0, b: 0 }),
    [view.chain, view.opening],
  );
  const ghosts = useMemo(() => {
    if (!selectedTile || !choosingEnd || !ends) return [] as { end: End; laid: LaidTile }[];
    return playsFor(selectedTile).map((end) => {
      const far = end === 'left'
        ? (selectedTile.a === ends.left ? selectedTile.b : selectedTile.a)
        : (selectedTile.a === ends.right ? selectedTile.b : selectedTile.a);
      const hypothetical: Placed[] = end === 'left'
        ? [{ left: far, right: ends.left, by: match.mySide }, ...view.chain]
        : [...view.chain, { left: ends.right, right: far, by: match.mySide }];
      const all = layoutChain(
        hypothetical as unknown as PlacedTile[], view.opening?.tile ?? { a: 0, b: 0 });
      return { end, laid: all[end === 'left' ? 0 : hypothetical.length - 1] };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTile && tileKey(selectedTile), choosingEnd, view.chain, ends?.left, ends?.right]);

  const bounds = layoutBounds([...laid, ...ghosts.map((g) => g.laid)]);
  const unit = Math.max(13, Math.min(38,
    tableSize.w / (bounds.maxX - bounds.minX + 1.4),
    tableSize.h / (bounds.maxY - bounds.minY + 1.4)));
  const origin = {
    x: tableSize.w / 2 - ((bounds.minX + bounds.maxX) / 2) * unit,
    y: tableSize.h / 2 - ((bounds.minY + bounds.maxY) / 2) * unit,
  };

  const last = view.lastAction;
  const isLastPlaced = (index: number) =>
    !!last && (last.type === 'play' || last.type === 'open')
    && ((last.end === 'left' && index === 0)
      || (last.end === 'right' && index === view.chain.length - 1)
      || (last.type === 'open' && view.chain.length === 1));

  const outcome = view.outcome;
  const lastText = last && last.side === opponentSide && view.phase === 'playing'
    ? last.type === 'draw' ? `${opponent.nickname} comprou do monte`
      : last.type === 'pass' ? `${opponent.nickname} passou a vez`
        : null
    : null;
  const status = notice
    || (match.status === 'waiting'
      ? `Aguardando ${opponent.nickname} entrar na sala…`
      : view.phase === 'finished' && outcome
        ? outcome.winnerSide === null
          ? `Fechou empatado · ${outcome.handPoints[match.mySide]} × ${outcome.handPoints[opponentSide]} pontos na mão`
          : outcome.winnerSide === match.mySide
            ? outcome.reason === 'batida'
              ? `Você bateu! +${outcome.points} pontos`
              : `Fechou e você venceu na contagem · ${outcome.handPoints[match.mySide]} × ${outcome.handPoints[opponentSide]}`
            : outcome.reason === 'batida'
              ? `${opponent.nickname} bateu`
              : `Fechou: ${opponent.nickname} venceu na contagem · ${outcome.handPoints[match.mySide]} × ${outcome.handPoints[opponentSide]}`
        : choosingEnd ? 'Escolha a ponta'
          : mustDraw ? 'Sem pedra que encaixe: compre do monte'
            : mustPass ? 'Sem pedra e sem monte: passe a vez'
              : view.turn === match.mySide ? 'Sua vez'
                : lastText ?? `Vez de ${opponent.nickname}`);

  return (
    <section className="domino domino-online">
      <div className="domino-online-status" role="status">
        <span>{status}</span>
        {ends && view.phase === 'playing' && (
          <span className="domino-online-ends" aria-label={`Pontas ${ends.left} e ${ends.right}`}>
            {ends.left} · {ends.right}
          </span>
        )}
      </div>
      <div className="dom2-layout">
        <div className="dom2-table">
          <div className="dom2-cpu-rack"
            aria-label={`${opponent.nickname} tem ${view.opponentCount} pedras`}>
            <span className="domino-online-opp">
              {opponent.nickname} · {view.opponentCount}
            </span>
            {Array.from({ length: view.opponentCount }, (_, i) => (
              <span key={i} className="dom2-back rack" aria-hidden="true" />
            ))}
          </div>

          <div ref={tableRef} className="dom2-chain" role="img"
            aria-label={`Cadeia de dominó com ${view.chain.length} pedras, pontas ${ends?.left} e ${ends?.right}`}>
            {laid.map((t) => (
              <TableTile key={t.index} laid={t} unit={unit} origin={origin}
                last={isLastPlaced(t.index)} />
            ))}
            {ghosts.map((g) => (
              <TableTile key={g.end} laid={g.laid} unit={unit} origin={origin} ghost
                onGhostClick={selectedTile ? () => playTile(selectedTile, g.end) : undefined} />
            ))}
          </div>

          <div className="dom2-hand-rack">
            <div className="dom2-hand" aria-label="Suas pedras">
              {view.myHand.map((tile) => {
                const playable = myTurn && playableKeys.has(tileKey(tile));
                const classes = ['dom2-tile', 'hand', playable ? 'playable' : '',
                  selected === tileKey(tile) ? 'selected' : '',
                  myTurn && !playable ? 'dimmed' : ''].join(' ');
                return (
                  <button key={tileKey(tile)} type="button" className={classes}
                    onClick={() => clickTile(tile)}
                    disabled={!myTurn}
                    aria-label={`Pedra ${tileLabel(tile)}${playable ? ', jogável — toque para jogar' : ''}`}
                    aria-pressed={selected === tileKey(tile)}>
                    <Half value={tile.a} />
                    <span className="dom2-divider" />
                    <Half value={tile.b} />
                  </button>
                );
              })}
              {view.myHand.length === 0 && <p className="dom2-empty-hand">Você bateu</p>}
            </div>
          </div>
        </div>

        <button type="button"
          className={`dom2-boneyard floating${mustDraw ? ' must' : ''}`}
          disabled={!mustDraw}
          onClick={() => void send({ type: 'draw' })}
          aria-label={`Monte com ${view.boneyardCount} pedras${mustDraw ? ', toque para comprar' : ''}`}
          title={`Monte · ${view.boneyardCount}`}>
          <span className="dom2-boneyard-stack" aria-hidden="true">
            {Array.from({ length: Math.min(3, view.boneyardCount) }, (_, i) => (
              <span key={i} className="dom2-back"
                style={{ transform: `translate(${i * 3}px, ${-i * 2}px) rotate(${-4 + i * 2}deg)` }} />
            ))}
          </span>
          <span className="dom2-boneyard-label"><Layers size={14} /><b>{view.boneyardCount}</b></span>
        </button>

        {(choosingEnd || mustPass) && (
          <div className="dom2-actions floating">
            {choosingEnd && ends && selectedTile && (
              <>
                <button type="button" className="primary"
                  onClick={() => playTile(selectedTile, 'left')}>◀ {ends.left}</button>
                <button type="button" className="primary"
                  onClick={() => playTile(selectedTile, 'right')}>{ends.right} ▶</button>
              </>
            )}
            {mustPass && (
              <button type="button" className="primary"
                onClick={() => void send({ type: 'pass' })}>Passar</button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
