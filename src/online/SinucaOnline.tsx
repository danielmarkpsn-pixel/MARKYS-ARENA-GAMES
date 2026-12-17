import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MatchDetail } from '../online';
import {
  BALL_R, POCKETS, TABLE_H, TABLE_W, aimGuide, beginShot, groupLabel,
  legalTargets, stepShot, validPlacement,
  type Ball, type Group, type MatchState, type ShotSession, type Spin,
} from '../games/sinucaEngine';
import './sinuca-online.css';

// Sinuca online (bola 8): tacadas alternadas. Quem taca roda a física
// aqui com o motor solo e envia o resultado da tacada; o servidor
// confere plausibilidade e coerência (limite anti-trapaça declarado em
// worker/games/sinuca.js). Na vez do oponente a mesa atualiza pelo
// polling da sala. Mira no toque/mouse, força no controle, efeito no
// pad da branca; bola na mão: toque na mesa para colocar a branca.
type ViewBall = { id: number; x: number; y: number; active: boolean };
type SinucaView = {
  balls: ViewBall[];
  groups: Record<'x' | 'o', Group | null>;
  players: Record<'x' | 'o', { group: Group | null; remaining: number | null; onEight: boolean }>;
  turnSide: 'x' | 'o'; mySide: 'x' | 'o';
  ballInHand: boolean; breakShot: boolean; shots: number; over: boolean;
  message: string;
  lastShot: { by: 'x' | 'o'; pocketed: number[]; foul: string | null } | null;
};
type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

const BALL_COLORS: Record<number, string> = {
  1: '#f2c230', 2: '#2456c8', 3: '#d23b2e', 4: '#6b3fa0', 5: '#e07b2a', 6: '#1d7a4f', 7: '#7a2436', 8: '#171717',
  9: '#f2c230', 10: '#2456c8', 11: '#d23b2e', 12: '#6b3fa0', 13: '#e07b2a', 14: '#1d7a4f', 15: '#7a2436',
};
const M = 44; // moldura de madeira ao redor do feltro
const CW = TABLE_W + M * 2;
const CH = TABLE_H + M * 2;
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function SinucaOnline({ match, onMove, busy }: Props) {
  const view = match.state as unknown as SinucaView;
  const foeSide = match.mySide === 'x' ? 'o' : 'x';
  const myTurn = match.status === 'playing' && view.turnSide === match.mySide && !view.over;
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(70);
  const [spin, setSpin] = useState<Spin>({ x: 0, y: 0 });
  const [placedCue, setPlacedCue] = useState<{ x: number; y: number } | null>(null);
  const [displayBalls, setDisplayBalls] = useState<Ball[] | null>(null);
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<ShotSession | null>(null);
  const lastShotsRef = useRef(view.shots);

  const placing = myTurn && view.ballInHand && !placedCue && !rolling;
  const canShoot = myTurn && !busy && !rolling && (!view.ballInHand || !!placedCue);

  // Estado no formato do motor solo, do meu ponto de vista (you = eu).
  const engineState = (ballsOverride?: Ball[]): MatchState => {
    const balls: Ball[] = (ballsOverride ?? view.balls.map(b => ({ ...b, vx: 0, vy: 0 })))
      .map(b => ({ ...b }));
    if (view.ballInHand && placedCue && !ballsOverride) {
      const cue = balls.find(b => b.id === 0)!;
      cue.x = placedCue.x; cue.y = placedCue.y; cue.active = true;
    }
    return {
      balls,
      turn: view.turnSide === match.mySide ? 'you' : 'cpu',
      groups: { you: view.groups[match.mySide], cpu: view.groups[foeSide] },
      ballInHand: view.ballInHand && !placedCue,
      breakShot: view.breakShot,
      winner: null,
      message: view.message,
      shots: view.shots,
    };
  };

  // Nova tacada confirmada no servidor: limpa o estado local da anterior
  // e mira na bola legal mais próxima, como no solo.
  useEffect(() => {
    if (view.shots === lastShotsRef.current) return;
    lastShotsRef.current = view.shots;
    setPlacedCue(null);
    setSpin({ x: 0, y: 0 });
    setPower(55);
    if (!sessionRef.current) setDisplayBalls(null);
    const cue = view.balls.find(b => b.id === 0);
    if (cue?.active && view.turnSide === match.mySide && !view.over) {
      const st = engineState();
      const targets = legalTargets(st, 'you')
        .map(id => st.balls.find(b => b.id === id)!)
        .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y));
      if (targets[0]) setAngle(Math.atan2(targets[0].y - cue.y, targets[0].x - cue.x));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.shots]);

  const draw = (balls: Ball[]) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, CW, CH);
    // Madeira + feltro clássico verde
    const wood = ctx.createLinearGradient(0, 0, CW, CH);
    wood.addColorStop(0, '#6b4423'); wood.addColorStop(0.5, '#4a2c14'); wood.addColorStop(1, '#2e1a08');
    ctx.fillStyle = wood;
    ctx.beginPath(); ctx.roundRect(0, 0, CW, CH, 26); ctx.fill();
    const felt = ctx.createRadialGradient(CW / 2, CH / 2, 80, CW / 2, CH / 2, CW * 0.62);
    felt.addColorStop(0, '#1d8a5c'); felt.addColorStop(0.6, '#12704a'); felt.addColorStop(1, '#0b4a31');
    ctx.fillStyle = felt;
    ctx.fillRect(M, M, TABLE_W, TABLE_H);
    ctx.strokeStyle = '#0a3d28'; ctx.lineWidth = 10;
    ctx.strokeRect(M + 5, M + 5, TABLE_W - 10, TABLE_H - 10);
    // Linha da saída e ponto do triângulo
    ctx.strokeStyle = '#ffffff2e'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M + TABLE_W * 0.25, M + 12); ctx.lineTo(M + TABLE_W * 0.25, M + TABLE_H - 12);
    ctx.stroke();
    // Caçapas
    for (const p of POCKETS) {
      ctx.beginPath();
      ctx.arc(M + p.x, M + p.y, 27, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0a0a'; ctx.fill();
      ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.stroke();
    }
    // Mira (só na minha vez, com a branca na mesa)
    const cue = balls.find(b => b.id === 0);
    if (myTurn && !rolling && cue?.active && !placing) {
      const guide = aimGuide(engineState(balls), angle);
      ctx.save();
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(M + cue.x, M + cue.y);
      ctx.lineTo(M + guide.ghostX, M + guide.ghostY);
      ctx.stroke();
      ctx.setLineDash([]);
      if (guide.hitId !== null) {
        ctx.beginPath();
        ctx.arc(M + guide.ghostX, M + guide.ghostY, BALL_R, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff88'; ctx.stroke();
        ctx.strokeStyle = '#ffd97acc';
        ctx.beginPath();
        ctx.moveTo(M + guide.ghostX, M + guide.ghostY);
        ctx.lineTo(M + guide.ghostX + guide.targetDirX * 64, M + guide.ghostY + guide.targetDirY * 64);
        ctx.stroke();
        if (guide.cueDirX || guide.cueDirY) {
          ctx.strokeStyle = '#ffffff77';
          ctx.beginPath();
          ctx.moveTo(M + guide.ghostX, M + guide.ghostY);
          ctx.lineTo(M + guide.ghostX + guide.cueDirX * 44, M + guide.ghostY + guide.cueDirY * 44);
          ctx.stroke();
        }
      }
      // Taco atrás da branca, afastado conforme a força
      const back = 26 + power * 0.55;
      const dx = Math.cos(angle); const dy = Math.sin(angle);
      ctx.strokeStyle = '#d9b98a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(M + cue.x - dx * back, M + cue.y - dy * back);
      ctx.lineTo(M + cue.x - dx * (back + 230), M + cue.y - dy * (back + 230));
      ctx.stroke();
      ctx.restore();
    }
    // Bolas
    for (const b of balls) {
      if (!b.active) continue;
      const x = M + b.x; const y = M + b.y;
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 5, BALL_R, BALL_R * 0.82, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#00000055'; ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = b.id === 0 ? '#fdfaf2' : b.id > 8 ? '#fdfaf2' : BALL_COLORS[b.id];
      ctx.fill();
      if (b.id > 8) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = BALL_COLORS[b.id];
        ctx.fillRect(x - BALL_R, y - BALL_R * 0.55, BALL_R * 2, BALL_R * 1.1);
        ctx.restore();
      }
      if (b.id !== 0) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#fdfaf2'; ctx.fill();
        ctx.fillStyle = '#1c1c1c';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(b.id), x, y + 0.5);
      }
      ctx.beginPath();
      ctx.arc(x - 5, y - 6, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff66'; ctx.fill();
    }
  };

  const shownBalls = displayBalls ?? engineState().balls;
  useEffect(() => { draw(shownBalls); });
  // (redesenha a cada render: mira/força/estado mudam por props e estado)

  const tablePos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CW - M,
      y: ((e.clientY - rect.top) / rect.height) * CH - M,
    };
  };

  const onPointer = (e: React.PointerEvent) => {
    if (!myTurn || rolling) return;
    const pos = tablePos(e);
    if (placing) {
      if (e.type === 'pointerdown' && validPlacement(engineState(), pos.x, pos.y)) {
        setPlacedCue(pos);
        setError('');
      }
      return;
    }
    const cue = shownBalls.find(b => b.id === 0);
    if (cue?.active) setAngle(Math.atan2(pos.y - cue.y, pos.x - cue.x));
  };

  const shoot = () => {
    if (!canShoot || sessionRef.current) return;
    setError('');
    const before = engineState();
    const session = beginShot(engineState(), angle, power / 100, spin);
    sessionRef.current = session;
    setRolling(true);
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const done = stepShot(session, dt);
      draw(session.state.balls);
      if (!done) { requestAnimationFrame(tick); return; }
      sessionRef.current = null;
      setRolling(false);
      setDisplayBalls(session.state.balls.map(b => ({ ...b })));
      const ev = session.events;
      let foul: string | null = null;
      if (ev.cuePocketed) foul = 'branca na caçapa';
      else if (ev.firstContact === null) foul = 'nenhum contato';
      else if (!before.breakShot && !legalTargets(before, 'you').includes(ev.firstContact)) {
        foul = 'primeiro contato na bola errada';
      }
      void onMove({
        type: 'tacada',
        balls: session.state.balls.filter(b => b.active)
          .map(b => ({ id: b.id, x: round2(b.x), y: round2(b.y) })),
        pocketed: ev.pocketed,
        firstContact: ev.firstContact,
        cuePocketed: ev.cuePocketed,
        foul,
      }).catch((err: Error) => {
        // Servidor recusou: volta pra mesa oficial e avisa.
        setDisplayBalls(null);
        setPlacedCue(null);
        setError(err.message);
      });
    };
    requestAnimationFrame(tick);
  };

  const seatLabel = (side: 'x' | 'o') => {
    const p = view.players[side];
    const name = side === match.mySide ? 'Você' : match.players[side].nickname;
    if (!p.group) return `${name}: mesa aberta`;
    return p.onEight
      ? `${name}: ${groupLabel(p.group)} limpas, na 8`
      : `${name}: ${groupLabel(p.group)} (${p.remaining} na mesa)`;
  };

  return (
    <div className="sinuca sin-on">
      <p className="sin-on-head" role="status">
        {view.over
          ? view.message
          : myTurn
            ? (placing ? 'Bola na mão: toque na mesa para colocar a branca.'
              : view.ballInHand ? 'Bola na mão colocada: mire e taque.'
                : 'Sua vez de tacar.')
            : `Vez de ${match.players[foeSide].nickname} — a mesa atualiza sozinha.`}
      </p>
      <p className="sin-on-groups">{seatLabel(match.mySide)} · {seatLabel(foeSide)}</p>
      {view.lastShot && !view.over && (
        <p className="sin-on-last">{view.message}</p>
      )}
      <canvas
        ref={canvasRef}
        className="sinuca-canvas sin-on-canvas"
        width={CW}
        height={CH}
        onPointerDown={onPointer}
        onPointerMove={e => { if (e.buttons > 0) onPointer(e); }}
        aria-label="Mesa de sinuca online"
      />
      {error && <p className="sin-on-error" role="alert">{error}</p>}
      <div className="sin-on-controls">
        <div className="sinuca-aim">
          <button className="secondary" aria-label="Ajustar mira para a esquerda"
            disabled={!canShoot} onClick={() => setAngle(a => a - 0.003)}>
            <ChevronLeft size={18} />
          </button>
          <button className="secondary" aria-label="Ajustar mira para a direita"
            disabled={!canShoot} onClick={() => setAngle(a => a + 0.003)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <label className="sinuca-power">
          Força {power}%
          <input type="range" min={5} max={100} value={power} disabled={!canShoot}
            onChange={e => setPower(Number(e.target.value))} aria-label="Força da tacada" />
        </label>
        <div className="sin-on-spin" aria-label="Efeito na branca (toque para marcar o ponto de contato)">
          <button
            type="button"
            className="sin-on-spin-pad"
            disabled={!canShoot}
            aria-label="Ponto de contato do efeito na branca"
            onClick={e => {
              const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
              const y = 1 - ((e.clientY - rect.top) / rect.height) * 2;
              const mag = Math.hypot(x, y);
              const k = mag > 0.8 ? 0.8 / mag : 1;
              setSpin({ x: x * k, y: y * k });
            }}
          >
            <span className="sin-on-spin-dot" style={{
              left: `${50 + spin.x * 50}%`, top: `${50 - spin.y * 50}%`,
            }} />
          </button>
          <small>Efeito</small>
        </div>
        <button className="primary sinuca-shoot" disabled={!canShoot} onClick={shoot}>
          Tacar
        </button>
      </div>
    </div>
  );
}
