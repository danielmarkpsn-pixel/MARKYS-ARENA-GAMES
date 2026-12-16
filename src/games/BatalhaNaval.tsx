import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, RotateCw, Shuffle, Trash2 } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import {
  BOARD_SIZE, FLEET, canPlace, coordLabel, cpuShot, createBattle, isSunk,
  placeShip, randomFleet, shipAt, shoot,
  type BattleState, type BoardState, type Coord, type Level, type Orientation,
  type PlacedShip, type ShipDef,
} from './navalEngine';

const LEVELS: readonly { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'dificil', label: 'Difícil' },
];

function ShipArt({ size, sunk = false }: { size: number; sunk?: boolean }) {
  const length = size * 100;
  const towers = size === 2 ? [0.42] : size === 3 ? [0.3, 0.58] : size === 4 ? [0.24, 0.48, 0.68] : [0.18, 0.38, 0.56, 0.72];
  return (
    <svg className={`naval-ship-art${sunk ? ' sunk' : ''}`} viewBox={`0 0 ${length} 100`}
      preserveAspectRatio="none" aria-hidden="true">
      <path className="naval-hull"
        d={`M10 64 L34 40 H${length - 46} Q${length - 14} 46 ${length - 4} 60 Q${length - 18} 78 ${length - 48} 82 H36 Q16 78 10 64 Z`} />
      <path className="naval-deck" d={`M28 58 H${length - 34}`} />
      <path className="naval-trim" d={`M16 70 H${length - 30}`} />
      {towers.map((at, i) => {
        const x = length * at;
        return (
          <g key={i}>
            <rect className="naval-tower" x={x - 13} y={26 - (i % 2) * 5} width="26" height="24" rx="4" />
            <rect className="naval-bridge" x={x - 8} y={18 - (i % 2) * 5} width="16" height="10" rx="3" />
            <line className="naval-mast" x1={x} y1={18 - (i % 2) * 5} x2={x} y2="6" />
          </g>
        );
      })}
      <g className="naval-cannons">
        <circle cx={length * 0.16} cy="52" r="8" />
        <line x1={length * 0.16} y1="52" x2={length * 0.16 - 24} y2="44" />
        <circle cx={length * 0.84} cy="52" r="8" />
        <line x1={length * 0.84} y1="52" x2={length * 0.84 + 24} y2="44" />
      </g>
    </svg>
  );
}

function ShipOverlay({ ship, sunk = false, ghost = '' }: {
  ship: PlacedShip; sunk?: boolean; ghost?: 'valid' | 'invalid' | '';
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
        <ShipArt size={ship.size} sunk={sunk} />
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
            <ShipOverlay key={ship.id} ship={ship} sunk={isSunk(board, ship)} />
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
                    <span className="naval-chip-size" aria-hidden="true">
                      {Array.from({ length: def.size }, (_, i) => <i key={i} />)}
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
                    {Array.from({ length: def.size }, (_, i) => <i key={i} />)}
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
          style={{ left: drag.x, top: drag.y, width: dragDef.size * 30 }}>
          <ShipArt size={dragDef.size} />
        </div>
      )}
    </section>
  );
}
