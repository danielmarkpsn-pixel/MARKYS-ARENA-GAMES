import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, RotateCw, Shuffle, Trash2 } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import {
  BOARD_SIZE, FLEET, canPlace, coordLabel, cpuShot, createBattle, isSunk,
  keyOf, placeShip, randomFleet, shipAt, shipCells, shoot,
  type BattleState, type BoardState, type Coord, type Level, type Orientation,
  type PlacedShip, type ShipDef,
} from './navalEngine';

const LEVELS: readonly { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'dificil', label: 'Difícil' },
];

function ShipArt({ id, size, sunk = false, hits = [] }: {
  id: string; size: number; sunk?: boolean; hits?: boolean[];
}) {
  const L = size * 100;
  // Vista superior, proa à direita. Tudo desenhado dentro de
  // [0, L] × [0, 100]: nenhum detalhe invade a casa vizinha.
  const turret = (x: number, dir: 1 | -1, barrels = 2, r = 17) => (
    <g className="naval-turret" key={`t${x}`}>
      {Array.from({ length: barrels }, (_, i) => {
        const y = 50 + (i - (barrels - 1) / 2) * 13;
        return <line key={i} className="naval-barrel" x1={x} y1={y} x2={x + dir * (r + 17)} y2={y} />;
      })}
      <circle className="naval-turret-base" cx={x} cy="50" r={r} />
      <circle className="naval-turret-top" cx={x} cy="50" r={r * 0.55} />
    </g>
  );
  const funnel = (x: number, r = 11) => (
    <g key={`f${x}`}>
      <circle className="naval-funnel" cx={x} cy="50" r={r} />
      <circle className="naval-funnel-hole" cx={x} cy="50" r={r * 0.55} />
    </g>
  );
  const bridge = (x: number, w = 34, h = 34) => (
    <g key={`b${x}`}>
      <rect className="naval-bridge" x={x - w / 2} y={50 - h / 2} width={w} height={h} rx="6" />
      <rect className="naval-bridge-top" x={x - w / 4} y={50 - h / 4} width={w / 2} height={h / 2} rx="4" />
      <line className="naval-mast" x1={x} y1={50 - h / 2} x2={x} y2={50 - h / 2 - 9} />
    </g>
  );

  let body: React.ReactNode;
  if (id === 'porta-avioes') {
    body = (
      <>
        <path className="naval-wake" d={`M14 88 Q${L / 2} 98 ${L - 20} 86 L${L - 34} 78 H30 Z`} />
        <rect className="naval-hull naval-flight-deck" x="8" y="11" width={L - 16} height="78" rx="20" />
        <path className="naval-deck-edge" d={`M28 20 H${L - 44} Q${L - 22} 24 ${L - 18} 50 Q${L - 22} 76 ${L - 44} 80 H28 Q16 76 16 50 Q16 24 28 20 Z`} />
        <line className="naval-runway" x1="34" y1="42" x2={L - 42} y2="42" />
        <line className="naval-runway-side" x1="34" y1="30" x2={L - 58} y2="30" />
        <line className="naval-runway-side" x1="34" y1="54" x2={L - 58} y2="54" />
        {[0, 1, 2].map(i => (
          <line key={i} className="naval-runway-mark" x1={L - 66 + i * 12} y1="34" x2={L - 66 + i * 12} y2="50" />
        ))}
        <rect className="naval-elevator" x="86" y="62" width="58" height="20" rx="4" />
        <rect className="naval-elevator" x={L - 176} y="62" width="52" height="20" rx="4" />
        <g>
          <rect className="naval-island" x={L - 118} y="60" width="62" height="24" rx="7" />
          <rect className="naval-bridge-top" x={L - 104} y="64" width="34" height="16" rx="4" />
          <line className="naval-mast" x1={L - 87} y1="60" x2={L - 87} y2="48" />
          <circle className="naval-funnel-hole" cx={L - 66} cy="72" r="5" />
        </g>
        <path className="naval-trim" d={`M22 84 H${L - 40}`} />
      </>
    );
  } else if (id === 'submarino') {
    body = (
      <>
        <path className="naval-wake" d={`M20 82 Q${L / 2} 94 ${L - 26} 80 L${L - 44} 72 H44 Z`} />
        <path className="naval-hull naval-sub-hull"
          d={`M18 50 Q26 27 74 24 H${L - 76} Q${L - 24} 28 ${L - 10} 50 Q${L - 24} 72 ${L - 76} 76 H74 Q26 73 18 50 Z`} />
        <path className="naval-deck-edge" d={`M42 50 H${L - 52}`} />
        <path className="naval-sub-plane" d="M58 30 L84 18 L92 30 Z" />
        <path className="naval-sub-plane" d="M58 70 L84 82 L92 70 Z" />
        <rect className="naval-sail" x={L / 2 - 30} y="31" width="60" height="38" rx="14" />
        <rect className="naval-bridge-top" x={L / 2 - 17} y="40" width="34" height="20" rx="8" />
        <line className="naval-mast" x1={L / 2 + 8} y1="40" x2={L / 2 + 8} y2="27" />
        <line className="naval-mast" x1={L / 2 + 8} y1="27" x2={L / 2 + 20} y2="27" />
        {[0.22, 0.34, 0.68, 0.8].map((at, i) => (
          <circle key={i} className="naval-hatch" cx={L * at} cy="50" r="6" />
        ))}
        <path className="naval-propeller" d="M24 38 L12 28 M24 62 L12 72 M22 50 H8" />
        <path className="naval-trim" d={`M48 71 H${L - 62}`} />
      </>
    );
  } else if (id === 'destruidor') {
    body = (
      <>
        <path className="naval-wake" d={`M16 82 Q${L / 2} 93 ${L - 18} 78 L${L - 40} 70 H34 Z`} />
        <path className="naval-hull"
          d={`M14 34 Q14 24 30 23 H${L - 72} Q${L - 26} 30 ${L - 8} 50 Q${L - 26} 70 ${L - 72} 77 H30 Q14 76 14 66 Z`} />
        <path className="naval-deck-edge" d={`M28 32 H${L - 76} Q${L - 42} 38 ${L - 30} 50 Q${L - 42} 62 ${L - 76} 68 H28 Z`} />
        {turret(L - 58, 1, 1, 15)}
        {bridge(104, 30, 32)}
        {funnel(66, 10)}
        <g className="naval-torpedo">
          <rect x="24" y="40" width="26" height="7" rx="3.5" />
          <rect x="24" y="53" width="26" height="7" rx="3.5" />
        </g>
        <path className="naval-trim" d={`M24 72 H${L - 64}`} />
      </>
    );
  } else if (id === 'cruzador') {
    body = (
      <>
        <path className="naval-wake" d={`M16 84 Q${L / 2} 95 ${L - 20} 80 L${L - 44} 72 H36 Z`} />
        <path className="naval-hull"
          d={`M14 32 Q14 21 34 20 H${L - 78} Q${L - 28} 27 ${L - 8} 50 Q${L - 28} 73 ${L - 78} 80 H34 Q14 79 14 68 Z`} />
        <path className="naval-deck-edge" d={`M28 30 H${L - 82} Q${L - 46} 36 ${L - 32} 50 Q${L - 46} 64 ${L - 82} 70 H28 Z`} />
        {turret(L - 62, 1, 2, 16)}
        {bridge(176, 36, 36)}
        {funnel(126, 12)}
        {turret(56, -1, 2, 16)}
        <path className="naval-trim" d={`M24 75 H${L - 70}`} />
      </>
    );
  } else {
    // Encouraçado: casco largo, duas torres à proa e uma à popa.
    body = (
      <>
        <path className="naval-wake" d={`M16 88 Q${L / 2} 98 ${L - 20} 84 L${L - 46} 76 H38 Z`} />
        <path className="naval-hull"
          d={`M14 30 Q14 15 38 14 H${L - 84} Q${L - 30} 22 ${L - 8} 50 Q${L - 30} 78 ${L - 84} 86 H38 Q14 85 14 70 Z`} />
        <path className="naval-deck-edge" d={`M28 25 H${L - 88} Q${L - 50} 32 ${L - 34} 50 Q${L - 50} 68 ${L - 88} 75 H28 Z`} />
        {turret(L - 58, 1, 3, 18)}
        {turret(L - 118, 1, 3, 18)}
        {bridge(196, 42, 42)}
        {funnel(146, 13)}
        {funnel(112, 13)}
        {turret(58, -1, 3, 18)}
        <path className="naval-trim" d={`M24 81 H${L - 76}`} />
      </>
    );
  }

  return (
    <svg className={`naval-ship-art${sunk ? ' sunk' : ''}`} viewBox={`0 0 ${L} 100`}
      preserveAspectRatio="none" aria-hidden="true">
      {body}
      {hits.map((hit, i) => hit && (
        <g key={i} className="naval-damage">
          <ellipse cx={i * 100 + 50} cy="52" rx="27" ry="24" />
          <path d={`M${i * 100 + 38} 66 Q${i * 100 + 34} 44 ${i * 100 + 48} 30 Q${i * 100 + 52} 46 ${i * 100 + 60} 36 Q${i * 100 + 68} 52 ${i * 100 + 62} 66 Q${i * 100 + 50} 74 ${i * 100 + 38} 66 Z`} />
          <circle cx={i * 100 + 64} cy="28" r="10" />
        </g>
      ))}
    </svg>
  );
}

function ShipOverlay({ ship, sunk = false, ghost = '', hits = [] }: {
  ship: PlacedShip; sunk?: boolean; ghost?: 'valid' | 'invalid' | ''; hits?: boolean[];
}) {
  const horizontal = ship.orientation === 'h';
  return (
    <div className={`naval-ship${ghost ? ` ghost ${ghost}` : ''}${sunk ? ' sunk' : ''}`}
      style={{
        left: `${ship.c * 10}%`, top: `${ship.r * 10}%`,
        width: `${(horizontal ? ship.size : 1) * 10}%`,
        height: `${(horizontal ? 1 : ship.size) * 10}%`,
      }}>
      <div className={horizontal ? 'naval-ship-inner' : 'naval-ship-inner vertical'}
        style={horizontal ? undefined : { width: `${ship.size * 100}%`, height: `${100 / ship.size}%` }}>
        <ShipArt id={ship.id} size={ship.size} sunk={sunk} hits={hits} />
      </div>
    </div>
  );
}

type Ghost = { def: ShipDef; r: number; c: number; orientation: Orientation; valid: boolean } | null;

function NavalBoard({ board, revealShips, label, onCell, onHover, ghost, lastShot, boardRef, target = false }: {
  board: BoardState;
  revealShips: boolean;
  label: string;
  onCell?: (r: number, c: number) => void;
  onHover?: (cell: Coord | null) => void;
  ghost?: Ghost;
  lastShot?: Coord | null;
  boardRef?: React.RefObject<HTMLDivElement | null>;
  target?: boolean;
}) {
  const visibleShips = board.ships.filter(ship => revealShips || isSunk(board, ship));
  const cellState = (r: number, c: number) => {
    const shot = board.shots[`${r},${c}`];
    const ship = shipAt(board, r, c);
    if (shot === 'miss') return 'água';
    if (shot === 'hit') return ship && isSunk(board, ship) ? `${ship.name} afundado` : 'acerto';
    if (revealShips && ship) return ship.name;
    return 'não atingida';
  };
  return (
    <div className="naval-board-shell" aria-label={label}>
      <span className="naval-corner" aria-hidden="true" />
      <div className="naval-col-labels" aria-hidden="true">
        {Array.from({ length: BOARD_SIZE }, (_, c) => <span key={c}>{'ABCDEFGHIJ'[c]}</span>)}
      </div>
      <div className="naval-row-labels" aria-hidden="true">
        {Array.from({ length: BOARD_SIZE }, (_, r) => <span key={r}>{r + 1}</span>)}
      </div>
      <div className={`naval-board${target ? ' target' : ''}`} ref={boardRef} role="grid" aria-label={label}
        onPointerLeave={() => onHover?.(null)}>
        {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
          const r = Math.floor(i / BOARD_SIZE);
          const c = i % BOARD_SIZE;
          const shot = board.shots[`${r},${c}`];
          const isLast = lastShot?.r === r && lastShot?.c === c;
          return (
            <button key={i} type="button" role="gridcell"
              className={`naval-cell${(r + c) % 2 ? ' alt' : ''}${shot ? ` ${shot}` : ''}${isLast ? ' last' : ''}`}
              aria-label={`${coordLabel(r, c)}, ${cellState(r, c)}`}
              disabled={!onCell || Boolean(shot)}
              onClick={() => onCell?.(r, c)}
              onPointerEnter={() => onHover?.({ r, c })}>
              {shot === 'miss' && <span className="naval-splash" aria-hidden="true" />}
              {shot === 'hit' && <span className="naval-explosion" aria-hidden="true" />}
            </button>
          );
        })}
        <div className="naval-ships" aria-hidden="true">
          {visibleShips.map(ship => (
            <ShipOverlay key={ship.id} ship={ship} sunk={isSunk(board, ship)}
              hits={shipCells(ship).map(cell => board.shots[keyOf(cell.r, cell.c)] === 'hit')} />
          ))}
          {ghost && (
            <ShipOverlay
              ship={{ id: ghost.def.id, name: ghost.def.name, size: ghost.def.size, r: ghost.r, c: ghost.c, orientation: ghost.orientation }}
              ghost={ghost.valid ? 'valid' : 'invalid'} />
          )}
        </div>
      </div>
    </div>
  );
}

export default function BatalhaNaval({ onBack }: { onBack: () => void }) {
  const [level, setLevel] = useState<Level>('medio');
  const [phase, setPhase] = useState<'setup' | 'battle'>('setup');
  const [placed, setPlaced] = useState<PlacedShip[]>([]);
  const [selectedId, setSelectedId] = useState<string>(FLEET[0].id);
  const [orientation, setOrientation] = useState<Orientation>('h');
  const [hover, setHover] = useState<Coord | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [status, setStatus] = useState('Posicione sua frota');
  const boardRef = useRef<HTMLDivElement | null>(null);
  const suppressClick = useRef(0);

  const selectedDef = FLEET.find(def => def.id === selectedId) ?? FLEET[0];
  const selectedPlaced = placed.some(ship => ship.id === selectedId);
  const ghost: Ghost = phase === 'setup' && hover && !selectedPlaced ? {
    def: selectedDef, r: hover.r, c: hover.c, orientation,
    valid: canPlace(placed, selectedDef.size, hover.r, hover.c, orientation),
  } : null;

  const pickUp = (ship: PlacedShip) => {
    setPlaced(current => current.filter(s => s.id !== ship.id));
    setSelectedId(ship.id);
    setOrientation(ship.orientation);
    setStatus(`Reposicione: ${ship.name}`);
  };

  const placeAt = (r: number, c: number) => {
    if (selectedPlaced) {
      const occupying = placed.find(ship => shipAt({ ships: [ship], shots: {} }, r, c));
      if (occupying) pickUp(occupying);
      return;
    }
    const next = placeShip(placed, selectedDef, r, c, orientation);
    if (!next) {
      const occupying = placed.find(ship => shipAt({ ships: [ship], shots: {} }, r, c));
      if (occupying) { pickUp(occupying); return; }
      setStatus('Não cabe aí');
      return;
    }
    setPlaced(next);
    const remaining = FLEET.find(def => !next.some(ship => ship.id === def.id));
    if (remaining) {
      setSelectedId(remaining.id);
      setStatus(`Posicione: ${remaining.name}`);
    } else {
      setStatus('Frota pronta');
    }
  };

  const cellFromPointer = (x: number, y: number): Coord | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const c = Math.floor(((x - rect.left) / rect.width) * BOARD_SIZE);
    const r = Math.floor(((y - rect.top) / rect.height) * BOARD_SIZE);
    if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) return null;
    return { r, c };
  };

  const chipPointerDown = (def: ShipDef) => (event: React.PointerEvent<HTMLButtonElement>) => {
    const existing = placed.find(ship => ship.id === def.id);
    if (existing) pickUp(existing);
    else { setSelectedId(def.id); setStatus(`Posicione: ${def.name}`); }
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id: def.id, x: event.clientX, y: event.clientY, moved: false });
  };
  const chipPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    setDrag({ ...drag, x: event.clientX, y: event.clientY, moved: true });
    setHover(cellFromPointer(event.clientX, event.clientY));
  };
  const chipPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const cell = cellFromPointer(event.clientX, event.clientY);
    if (drag.moved && cell) {
      suppressClick.current = Date.now();
      placeAt(cell.r, cell.c);
    }
    setDrag(null);
  };

  useEffect(() => {
    if (phase !== 'setup') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'r') setOrientation(o => (o === 'h' ? 'v' : 'h'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const start = () => {
    if (placed.length !== FLEET.length) return;
    setBattle(createBattle(placed));
    setPhase('battle');
    setStatus('Sua vez — atire');
  };

  const restart = () => {
    setPhase('setup');
    setBattle(null);
    setPlaced([]);
    setSelectedId(FLEET[0].id);
    setOrientation('h');
    setHover(null);
    setStatus('Posicione sua frota');
  };

  const describe = (result: string, shipName: string | undefined, attacker: 'you' | 'cpu') => {
    if (result === 'miss') return attacker === 'you' ? 'Água — vez da CPU' : 'CPU: água — sua vez';
    if (result === 'hit') return attacker === 'you' ? 'Acerto — atire de novo' : 'CPU acertou — ela atira de novo';
    if (result === 'sunk') return attacker === 'you' ? `Afundou o ${shipName} — atire de novo` : `CPU afundou seu ${shipName}`;
    if (result === 'win') return attacker === 'you' ? 'Vitória! Frota inimiga afundada' : 'Derrota — sua frota afundou';
    return status;
  };

  const fire = (r: number, c: number) => {
    if (!battle || battle.turn !== 'you' || battle.winner) return;
    const { state, result, ship } = shoot(battle, 'you', r, c);
    if (result === 'invalid') return;
    setBattle(state);
    setStatus(describe(result, ship?.name, 'you'));
  };

  useEffect(() => {
    if (phase !== 'battle' || !battle || battle.turn !== 'cpu' || battle.winner) return;
    const timer = window.setTimeout(() => {
      const shot = cpuShot(battle.you, level);
      if (!shot) return;
      const { state, result, ship } = shoot(battle, 'cpu', shot.r, shot.c);
      if (result === 'invalid') return;
      setBattle(state);
      setStatus(describe(result, ship?.name, 'cpu'));
    }, 720);
    return () => window.clearTimeout(timer);
    // describe só usa o status atual como reserva de tiro inválido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, battle, level]);

  const setupBoard: BoardState = { ships: placed, shots: {} };
  const dragDef = drag ? FLEET.find(def => def.id === drag.id) : undefined;

  return (
    <section className="naval game-screen">
      <GameHud title="Batalha Naval" onBack={onBack}>
        <span className="hud-status" role="status">{status}</span>
        <LevelSwitch levels={LEVELS} value={level} onChange={setLevel} />
        <button type="button" className="hud-btn" onClick={restart}
          aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>

      {phase === 'setup' ? (
        <div className="naval-layout setup">
          <NavalBoard board={setupBoard} revealShips label="Seu tabuleiro de posicionamento"
            onCell={placeAt} onHover={setHover} ghost={ghost} boardRef={boardRef} />
          <div className="naval-tray">
            <div className="naval-ship-list">
              {FLEET.map(def => {
                const isPlaced = placed.some(ship => ship.id === def.id);
                return (
                  <button key={def.id} type="button"
                    className={`naval-chip${selectedId === def.id && !isPlaced ? ' selected' : ''}${isPlaced ? ' placed' : ''}`}
                    aria-pressed={selectedId === def.id && !isPlaced}
                    aria-label={`${def.name}, ${def.size} casas${isPlaced ? ', posicionado — toque para reposicionar' : ''}`}
                    onPointerDown={chipPointerDown(def)}
                    onPointerMove={chipPointerMove}
                    onPointerUp={chipPointerUp}
                    onClick={() => { if (Date.now() - suppressClick.current < 250) return; }}>
                    <span>{def.name}</span>
                    <span className="naval-chip-art" aria-hidden="true"
                      style={{ width: def.size * 17, height: 17 }}>
                      <ShipArt id={def.id} size={def.size} />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="naval-setup-actions">
              <button type="button" className="naval-btn"
                onClick={() => setOrientation(o => (o === 'h' ? 'v' : 'h'))}
                aria-label={`Girar navio, agora ${orientation === 'h' ? 'horizontal' : 'vertical'}`}>
                <RotateCw size={17} /> Girar
              </button>
              <button type="button" className="naval-btn" onClick={() => {
                setPlaced(randomFleet());
                setStatus('Frota pronta');
              }}>
                <Shuffle size={17} /> Aleatório
              </button>
              <button type="button" className="naval-btn" onClick={() => {
                setPlaced([]);
                setSelectedId(FLEET[0].id);
                setStatus('Posicione sua frota');
              }}>
                <Trash2 size={17} /> Limpar
              </button>
              <button type="button" className="primary naval-start" disabled={placed.length !== FLEET.length} onClick={start}>
                <Play size={17} fill="currentColor" /> Começar
              </button>
            </div>
          </div>
        </div>
      ) : battle && (
        <div className="naval-layout battle">
          <div className="naval-enemy">
            <span className="naval-side-label">Inimigo</span>
            <NavalBoard board={battle.cpu} revealShips={false} label="Tabuleiro inimigo" target
              onCell={battle.turn === 'you' && !battle.winner ? fire : undefined}
              lastShot={battle.lastShot?.side === 'you' ? battle.lastShot : null} />
          </div>
          <div className="naval-side">
            <div className="naval-own">
              <span className="naval-side-label">Sua frota</span>
              <NavalBoard board={battle.you} revealShips label="Sua frota"
                lastShot={battle.lastShot?.side === 'cpu' ? battle.lastShot : null} />
            </div>
            <div className="naval-remaining" aria-label="Navios inimigos restantes">
              {FLEET.map(def => {
                const ship = battle.cpu.ships.find(s => s.id === def.id);
                const sunk = ship ? isSunk(battle.cpu, ship) : false;
                return (
                  <span key={def.id} className={`naval-remaining-ship${sunk ? ' sunk' : ''}`}
                    title={`${def.name}${sunk ? ' afundado' : ''}`}>
                    <span className="naval-remaining-art" style={{ width: def.size * 17, height: 17 }}>
                      <ShipArt id={def.id} size={def.size} sunk={sunk} />
                    </span>
                  </span>
                );
              })}
            </div>
            {battle.winner && (
              <button type="button" className="primary naval-again" onClick={restart}>
                <RotateCcw size={17} /> Jogar de novo
              </button>
            )}
          </div>
        </div>
      )}

      {drag?.moved && dragDef && (
        <div className="naval-drag-ghost" aria-hidden="true"
          style={{ left: drag.x, top: drag.y, width: dragDef.size * 30, height: 30 }}>
          <ShipArt id={dragDef.id} size={dragDef.size} />
        </div>
      )}
    </section>
  );
}
