import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Crown, RotateCcw, Trophy } from 'lucide-react';
import {
  BALL_R, POCKETS, TABLE_H, TABLE_W, aimGuide, beginShot, clearedGroup, cpuShot,
  groupLabel, groupOf, legalTargets, newMatch, placeCue, remaining, resolveShot,
  stepShot, validPlacement,
  type Level, type MatchState, type Player, type ShotSession, type Spin,
} from './sinucaEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' },
];
const BALL_COLORS: Record<number, string> = {
  1: '#f2c230', 2: '#2456c8', 3: '#d23b2e', 4: '#6b3fa0', 5: '#e07b2a', 6: '#1d7a4f', 7: '#7a2436', 8: '#171717',
  9: '#f2c230', 10: '#2456c8', 11: '#d23b2e', 12: '#6b3fa0', 13: '#e07b2a', 14: '#1d7a4f', 15: '#7a2436',
};
const M = 52; // moldura de madeira ao redor do feltro
const CW = TABLE_W + M * 2;
const CH = TABLE_H + M * 2;
const SPIN_MAX = 0.8; // raio útil do ponto de contato na branca

export default function Sinuca({ onBack }: { onBack: () => void }) {
  const [match, setMatch] = useState<MatchState>(() => newMatch('you'));
  const [level, setLevel] = useState<Level>('medio');
  const [score, setScore] = useState({ you: 0, cpu: 0 });
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(85);
  const [spin, setSpin] = useState<Spin>({ x: 0, y: 0 });
  const [rolling, setRolling] = useState(false);
  const [breaker, setBreaker] = useState<Player>('you');
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef(match);
  matchRef.current = match;
  const aimRef = useRef({ angle, power, spin, rolling });
  aimRef.current = { angle, power, spin, rolling };
  const sessionRef = useRef<ShotSession | null>(null);
  const strikeRef = useRef<{ a: number; p: number; sp: Spin; start: number } | null>(null);
  const beforeRef = useRef<MatchState | null>(null);
  const ghostRef = useRef<{ x: number; y: number } | null>(null);
  ghostRef.current = ghost;
  const cpuBusyRef = useRef('');
  const countedRef = useRef(-1);
  const matchIdRef = useRef(0);
  const cueRollRef = useRef({ a: 0, lx: -1, ly: -1 });
  const holdRef = useRef<number | null>(null);

  const myTurn = match.turn === 'you' && !match.winner && !rolling;
  const placing = myTurn && match.ballInHand;

  const shoot = (a: number, p: number, sp: Spin) => {
    if (sessionRef.current || strikeRef.current) return;
    beforeRef.current = { ...matchRef.current, balls: matchRef.current.balls.map(b => ({ ...b })), groups: { ...matchRef.current.groups } };
    strikeRef.current = { a, p, sp, start: performance.now() };
    setRolling(true);
  };

  // Loop de desenho + física
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const strike = strikeRef.current;
      if (strike && now - strike.start > 260) {
        strikeRef.current = null;
        sessionRef.current = beginShot(matchRef.current, strike.a, strike.p, strike.sp);
      }
      const session = sessionRef.current;
      if (session && stepShot(session, dt)) {
        sessionRef.current = null;
        const resolved = resolveShot(beforeRef.current!, session);
        beforeRef.current = null;
        setRolling(false);
        setMatch(resolved);
        // Efeito e força resetam a cada tacada, como no Side Pocket.
        setSpin({ x: 0, y: 0 });
        setPower(55);
        setGhost(null);
        if (resolved.winner && countedRef.current !== matchIdRef.current) {
          countedRef.current = matchIdRef.current;
          setScore(s => ({ ...s, [resolved.winner!]: s[resolved.winner!] + 1 }));
        }
        // Mira inicial da próxima tacada: aponta pra bola legal mais próxima.
        const cue = resolved.balls[0];
        if (cue.active && !resolved.winner) {
          const targets = legalTargets(resolved, resolved.turn)
            .map(id => resolved.balls.find(b => b.id === id)!)
            .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y));
          if (targets[0]) setAngle(Math.atan2(targets[0].y - cue.y, targets[0].x - cue.x));
        }
      }
      draw(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Vez da CPU
  useEffect(() => {
    if (match.turn !== 'cpu' || match.winner || rolling) return;
    const key = `${matchIdRef.current}-${match.shots}`;
    if (cpuBusyRef.current === key) return;
    cpuBusyRef.current = key;
    const timer = window.setTimeout(() => {
      const s = matchRef.current;
      if (s.turn !== 'cpu' || s.winner || sessionRef.current || strikeRef.current) return;
      const shot = cpuShot(s, level);
      if (shot.place) {
        placeCue(s, shot.place.x, shot.place.y);
        setMatch({ ...s });
      } else if (s.ballInHand) {
        outer: for (let x = 120; x < TABLE_W - 80; x += 40) {
          for (let y = 70; y < TABLE_H - 40; y += 40) {
            if (placeCue(s, x, y)) break outer;
          }
        }
        setMatch({ ...s });
      }
      setAngle(shot.angle);
      setSpin(shot.spin);
      setPower(Math.round(shot.power * 100));
      window.setTimeout(() => shoot(shot.angle, shot.power, shot.spin), 700);
    }, 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, rolling, level]);

  // Teclado: setas miram, cima/baixo força, espaço taca.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const aim = aimRef.current;
      const s = matchRef.current;
      if (s.turn !== 'you' || s.winner || aim.rolling || s.ballInHand) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const fine = e.shiftKey ? 0.02 : 0.004;
      if (e.key === 'ArrowLeft') { setAngle(a => a - fine); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { setAngle(a => a + fine); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { setPower(p => Math.min(100, p + 2)); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { setPower(p => Math.max(2, p - 2)); e.preventDefault(); }
      else if (e.key === ' ' && tag !== 'BUTTON') { shoot(aim.angle, aim.power / 100, aim.spin); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toTable = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CW - M,
      y: ((e.clientY - rect.top) / rect.height) * CH - M,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toTable(e);
    if (placing) { setGhost(p); return; }
    if (!myTurn) return;
    const cue = matchRef.current.balls[0];
    if (Math.hypot(p.x - cue.x, p.y - cue.y) > BALL_R) setAngle(Math.atan2(p.y - cue.y, p.x - cue.x));
  };

  const confirmPlace = (p: { x: number; y: number }) => {
    if (!validPlacement(matchRef.current, p.x, p.y)) return;
    placeCue(matchRef.current, p.x, p.y);
    setGhost(null);
    setMatch({ ...matchRef.current });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = toTable(e);
    if (placing) {
      // Primeiro toque mostra o fantasma; tocar de novo perto dele confirma
      // (no mouse o fantasma já segue o cursor, então o clique confirma).
      const g = ghostRef.current;
      if (g && Math.hypot(p.x - g.x, p.y - g.y) < 34) confirmPlace(g);
      else setGhost(p);
      return;
    }
    onPointerMove(e);
  };

  const restart = (nextBreaker: Player, resetScore: boolean) => {
    sessionRef.current = null;
    strikeRef.current = null;
    cpuBusyRef.current = '';
    matchIdRef.current += 1;
    setBreaker(nextBreaker);
    setRolling(false);
    setSpin({ x: 0, y: 0 });
    setGhost(null);
    setPower(nextBreaker === 'you' ? 85 : 55);
    setAngle(0);
    if (resetScore) setScore({ you: 0, cpu: 0 });
    setMatch(newMatch(nextBreaker));
  };

  const holdAim = (delta: number) => {
    setAngle(a => a + delta);
    stopHold();
    holdRef.current = window.setInterval(() => setAngle(a => a + delta), 60);
  };
  const stopHold = () => {
    if (holdRef.current !== null) { window.clearInterval(holdRef.current); holdRef.current = null; }
  };

  // Pad de efeito: ponto de contato contínuo na branca (arrastar).
  const onSpinPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!myTurn || placing) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const set = (ev: PointerEvent | React.PointerEvent) => {
      let x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      let y = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);
      const mag = Math.hypot(x, y);
      if (mag > SPIN_MAX) { x *= SPIN_MAX / mag; y *= SPIN_MAX / mag; }
      if (Math.hypot(x, y) < 0.07) { x = 0; y = 0; } // ímã no centro
      setSpin({ x, y });
    };
    set(e);
    const move = (ev: PointerEvent) => set(ev);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const spinLabel = () => {
    const parts: string[] = [];
    if (Math.abs(spin.y) > 0.07) parts.push(spin.y > 0 ? `alto ${Math.round(spin.y * 100)}%` : `baixo ${Math.round(-spin.y * 100)}%`);
    if (Math.abs(spin.x) > 0.07) parts.push(spin.x > 0 ? `direita ${Math.round(spin.x * 100)}%` : `esquerda ${Math.round(-spin.x * 100)}%`);
    return parts.length ? parts.join(' · ') : 'centro';
  };

  const draw = (now: number) => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!tableRef.current) tableRef.current = renderTable(section);
    const s = matchRef.current;
    const aim = aimRef.current;
    const cue = s.balls[0];

    // Rolamento da branca: os pontinhos giram com a distância percorrida.
    const roll = cueRollRef.current;
    if (cue.active && roll.lx >= 0) {
      roll.a += Math.hypot(cue.x - roll.lx, cue.y - roll.ly) / BALL_R;
    }
    roll.lx = cue.x; roll.ly = cue.y;

    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.drawImage(tableRef.current, 0, 0, CW, CH);

    const strike = strikeRef.current;
    const aiming = !aim.rolling && !s.winner && cue.active && !s.ballInHand;
    const legal = aiming || strike ? legalTargets(s, s.turn) : [];

    if (aiming) {
      const g = aimGuide(s, aim.angle);
      ctx.save();
      ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(M + cue.x, M + cue.y);
      ctx.lineTo(M + g.endX, M + g.endY);
      ctx.stroke();
      ctx.setLineDash([]);
      if (g.hitId !== null) {
        const hitBall = s.balls.find(b => b.id === g.hitId)!;
        ctx.beginPath(); ctx.arc(M + g.ghostX, M + g.ghostY, BALL_R, 0, Math.PI * 2);
        ctx.strokeStyle = legal.includes(g.hitId) ? '#ffffff' : '#ff6b5e';
        ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = '#e7c77f'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(M + hitBall.x, M + hitBall.y);
        ctx.lineTo(M + hitBall.x + g.targetDirX * 76, M + hitBall.y + g.targetDirY * 76);
        ctx.stroke();
        if (g.cueDirX !== 0 || g.cueDirY !== 0) {
          ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(M + g.ghostX, M + g.ghostY);
          ctx.lineTo(M + g.ghostX + g.cueDirX * 46, M + g.ghostY + g.cueDirY * 46);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Taco: presença na mira, puxada e golpe na tacada.
    if ((aiming || strike) && cue.active) {
      const ang = strike ? strike.a : aim.angle;
      const pw = strike ? strike.p * 100 : aim.power;
      let back = BALL_R + 14 + pw * 0.45;
      if (strike) {
        const t = Math.min(1, (now - strike.start) / 260);
        back = t < 0.65
          ? back + Math.sin((t / 0.65) * Math.PI * 0.5) * 26
          : BALL_R + 2 + (1 - (t - 0.65) / 0.35) * (back + 24);
      }
      drawCue(ctx, M + cue.x, M + cue.y, ang, back);
    }

    for (const b of s.balls) {
      if (!b.active) continue;
      drawBall(ctx, M + b.x, M + b.y, b.id, b.id === 0 ? roll.a : 0);
      if (aiming && legal.includes(b.id)) {
        ctx.beginPath(); ctx.arc(M + b.x, M + b.y, BALL_R + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#e7c77f99'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (s.ballInHand && s.turn === 'you' && !s.winner && ghostRef.current) {
      const g = ghostRef.current;
      const valid = validPlacement(s, g.x, g.y);
      ctx.save();
      ctx.globalAlpha = 0.8;
      drawBall(ctx, M + g.x, M + g.y, 0, 0);
      ctx.beginPath(); ctx.arc(M + g.x, M + g.y, BALL_R + 6, 0, Math.PI * 2);
      ctx.strokeStyle = valid ? '#e7c77f' : '#ff6b5e'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
  };

  const panel = (p: Player) => {
    const g = match.groups[p];
    const mine = g ? match.balls.filter(b => groupOf(b.id) === g) : [];
    const label = !g
      ? 'mesa aberta'
      : clearedGroup(match, p)
        ? `${groupLabel(g)} limpas — bola 8`
        : `${groupLabel(g)} · faltam ${remaining(match, g)}`;
    return (
      <div className={`dom2-player${match.turn === p && !match.winner ? ' turn' : ''}`}>
        <span className={`damas-avatar ${p === 'you' ? 'you' : 'cpu'}`}>{p === 'you' ? <Trophy size={20} /> : <Crown size={20} />}</span>
        <div className="dom2-player-info">
          <b>{p === 'you' ? 'Você' : 'CPU da Arena'}{match.turn === p && !match.winner ? ' · na mesa' : ''}</b>
          <small>{label}</small>
          {mine.length > 0 && (
            <span className="sin-minis">
              {mine.map(b => (
                <i key={b.id} className={b.active ? '' : 'down'} style={{
                  background: groupOf(b.id) === 'stripes'
                    ? `linear-gradient(180deg,#fdfaf2 22%,${BALL_COLORS[b.id]} 22%,${BALL_COLORS[b.id]} 78%,#fdfaf2 78%)`
                    : BALL_COLORS[b.id],
                }}>{b.id}</i>
              ))}
            </span>
          )}
        </div>
        <span className="dom2-score"><small>Vitórias</small><b>{score[p]}</b></span>
      </div>
    );
  };

  const hint = match.winner
    ? match.message
    : rolling
      ? 'Bolas rolando…'
      : placing
        ? 'Bola na mão: toque na mesa para posicionar a branca e confirme.'
        : match.turn === 'cpu'
          ? match.message
          : match.breakShot
            ? 'Saída sua: mire no triângulo, força alta e tacada.'
            : `${match.message} Mire com o mouse ou o dedo, ajuste força e efeito.`;

  return (
    <section className="sinuca sin2" ref={sectionRef}>
      <div className="sin2-layout">
        <aside className="dom2-side sin2-side-left">
          <div className="dom2-brand">
            <span className="eyebrow subdued">JOGOS CLÁSSICOS</span>
            <h2>Sinuca</h2>
            <p>Bola 8 na mesa verde clássica, com mira guiada, força suave e efeito de verdade.</p>
          </div>
          {panel('cpu')}
          {panel('you')}
          <div className="dom2-facts">
            <span>Tacadas <b>{match.shots}</b></span>
            <span>{match.groups.you ? `Você: ${groupLabel(match.groups.you)}` : 'Mesa aberta'}</span>
            {match.ballInHand && !match.winner && <span>Bola na mão</span>}
          </div>
          <p className="sin2-landscape">No celular, vire para paisagem para a mesa ficar grande.</p>
        </aside>

        <div className="sin2-stage">
          <canvas
            ref={canvasRef}
            className="sinuca-canvas"
            width={CW * 2}
            height={CH * 2}
            role="img"
            aria-label="Mesa de sinuca clássica verde, bola 8 contra a CPU"
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
          />
        </div>

        <aside className="dom2-side sin2-side-right">
          <p className={`dom2-status${match.winner ? ' winner' : ''}`} role="status">{hint}</p>

          {match.winner ? (
            <div className="dom2-actions">
              <button className="primary" onClick={() => restart(breaker === 'you' ? 'cpu' : 'you', false)}>Próxima partida</button>
              <button className="secondary" onClick={() => restart('you', true)}>
                <RotateCcw size={17} /> Nova partida (zera o placar)
              </button>
            </div>
          ) : placing ? (
            <div className="dom2-actions">
              <button className="primary" disabled={!ghost || !validPlacement(match, ghost.x, ghost.y)}
                onClick={() => ghost && confirmPlace(ghost)}>
                Colocar a branca aqui
              </button>
            </div>
          ) : (
            <>
              <div className="sin2-power">
                <div className="sin2-power-head">
                  <span>Força</span><b>{power}%</b>
                </div>
                <input type="range" min={2} max={100} step={1} value={power} disabled={!myTurn}
                  style={{ background: `linear-gradient(90deg,#d9b66d ${power}%,#ffffff22 ${power}%)` }}
                  onChange={e => setPower(Number(e.target.value))} aria-label="Força da tacada" />
                <div className="sin2-presets">
                  <button className="level" disabled={!myTurn} onClick={() => setPower(15)}>Toque</button>
                  <button className="level" disabled={!myTurn} onClick={() => setPower(55)}>Média</button>
                  <button className="level" disabled={!myTurn} onClick={() => setPower(90)}>Saída</button>
                </div>
              </div>

              <div className="sin2-spin">
                <div
                  className={`sin2-spin-pad${!myTurn ? ' disabled' : ''}`}
                  role="slider" aria-label={`Efeito na bola branca: ${spinLabel()}`}
                  aria-valuetext={spinLabel()} tabIndex={myTurn && !placing ? 0 : -1}
                  onKeyDown={e => {
                    if (!myTurn || placing) return;
                    const step = 0.1;
                    const next = { ...spin };
                    if (e.key === 'ArrowLeft') next.x -= step;
                    else if (e.key === 'ArrowRight') next.x += step;
                    else if (e.key === 'ArrowUp') next.y += step;
                    else if (e.key === 'ArrowDown') next.y -= step;
                    else return;
                    e.preventDefault(); e.stopPropagation();
                    const mag = Math.hypot(next.x, next.y);
                    if (mag > SPIN_MAX) { next.x *= SPIN_MAX / mag; next.y *= SPIN_MAX / mag; }
                    setSpin(next);
                  }}
                  onPointerDown={onSpinPointer}
                  onDoubleClick={() => myTurn && setSpin({ x: 0, y: 0 })}
                >
                  <span className="sin2-spin-cross" />
                  <span className="sin2-spin-dot" style={{
                    left: `${50 + spin.x * 50}%`, top: `${50 - spin.y * 50}%`,
                  }} />
                </div>
                <small>Efeito · {spinLabel()}</small>
                <button className="level sin2-spin-center" disabled={!myTurn || (spin.x === 0 && spin.y === 0)}
                  onClick={() => setSpin({ x: 0, y: 0 })}>centro</button>
              </div>

              <div className="sin2-aim">
                <button className="secondary" aria-label="Ajustar mira para a esquerda" disabled={!myTurn}
                  onPointerDown={() => holdAim(-0.004)} onPointerUp={stopHold} onPointerLeave={stopHold}>
                  <ChevronLeft size={18} /> mira
                </button>
                <button className="secondary" aria-label="Ajustar mira para a direita" disabled={!myTurn}
                  onPointerDown={() => holdAim(0.004)} onPointerUp={stopHold} onPointerLeave={stopHold}>
                  mira <ChevronRight size={18} />
                </button>
              </div>
              <button className="primary sin2-shoot" disabled={!myTurn}
                onClick={() => shoot(angle, power / 100, spin)}>
                Tacar
              </button>
            </>
          )}

          <div className="dom2-levels">
            <small>Nível da CPU</small>
            <div role="group" aria-label="Nível da CPU">
              {LEVELS.map(l => (
                <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id}
                  onClick={() => setLevel(l.id)}>{l.label}</button>
              ))}
            </div>
          </div>
          <button className="secondary dom2-new" onClick={() => restart(breaker === 'you' ? 'cpu' : 'you', false)}>
            <RotateCcw size={17} /> Nova partida
          </button>
          <button className="secondary dom2-back-btn" onClick={onBack}>
            <ArrowLeft size={17} /> Voltar ao catálogo
          </button>
          <p className="dom2-rules">
            Bola 8 clássica: mesa aberta até a primeira encaçapada definir lisas e listradas,
            encaçapar do seu grupo mantém você na mesa, falta dá bola na mão ao adversário e a 8
            só depois de limpar o grupo. Efeito pelo ponto de contato na branca — alto avança,
            baixo puxa, lateral curva e chuta na tabela — e reseta a cada tacada.
            Simplificações: sem chamada de caçapa, a 8 na saída volta ao ponto e a bola na mão
            vai para qualquer lugar da mesa.
          </p>
        </aside>
      </div>
    </section>
  );
}

// ---------- Desenho da mesa (pré-renderizado uma vez) ----------

function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function renderTable(section: HTMLElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CW * 2; c.height = CH * 2;
  const ctx = c.getContext('2d')!;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const vars = getComputedStyle(section);
  const v = (name: string, fallback: string) => vars.getPropertyValue(name).trim() || fallback;
  const feltA = v('--sin-felt-a', '#177a52'), feltB = v('--sin-felt-b', '#0b4a31');
  const woodA = v('--sin-wood-a', '#5a3a1e'), woodB = v('--sin-wood-b', '#2e1a08');
  const accent = v('--sin-accent', '#e7c77f');
  const rnd = seeded(20261215);

  // Sombra da mesa e moldura de madeira com veio
  ctx.save();
  ctx.shadowColor = '#000000a0'; ctx.shadowBlur = 42; ctx.shadowOffsetY = 20;
  const wood = ctx.createLinearGradient(0, 0, CW, CH);
  wood.addColorStop(0, '#7a4e28'); wood.addColorStop(0.35, woodA);
  wood.addColorStop(0.75, woodB); wood.addColorStop(1, '#1d1005');
  ctx.fillStyle = wood;
  roundRect(ctx, 3, 3, CW - 6, CH - 6, 40); ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, 3, 3, CW - 6, CH - 6, 40); ctx.clip();
  for (let i = 0; i < 130; i++) {
    const y = rnd() * CH;
    ctx.strokeStyle = rnd() > 0.5 ? '#0000002e' : '#ffffff14';
    ctx.lineWidth = 0.8 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(-10, y);
    for (let x = 0; x <= CW; x += 90) ctx.lineTo(x, y + Math.sin(x / 140 + i) * 4 + (rnd() - 0.5) * 5);
    ctx.stroke();
  }
  // Brilho do verniz
  const varnish = ctx.createLinearGradient(0, 0, 0, CH);
  varnish.addColorStop(0, '#ffffff2a'); varnish.addColorStop(0.25, '#ffffff05'); varnish.addColorStop(1, '#00000055');
  ctx.fillStyle = varnish; ctx.fillRect(0, 0, CW, CH);
  ctx.restore();
  ctx.strokeStyle = '#000000aa'; ctx.lineWidth = 2;
  roundRect(ctx, 3, 3, CW - 6, CH - 6, 40); ctx.stroke();
  // Filete dourado interno
  ctx.strokeStyle = '#d9b66d88'; ctx.lineWidth = 1.6;
  roundRect(ctx, 14, 14, CW - 28, CH - 28, 32); ctx.stroke();

  // Feltro com luz central, textura e vinheta
  const felt = ctx.createRadialGradient(CW / 2, CH / 2 - 70, 90, CW / 2, CH / 2, CW * 0.6);
  felt.addColorStop(0, feltA); felt.addColorStop(0.65, feltB); felt.addColorStop(1, '#062e1e');
  ctx.fillStyle = felt;
  ctx.fillRect(M - 22, M - 22, TABLE_W + 44, TABLE_H + 44);
  ctx.save();
  ctx.beginPath(); ctx.rect(M - 22, M - 22, TABLE_W + 44, TABLE_H + 44); ctx.clip();
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? '#ffffff09' : '#00000012';
    ctx.fillRect(M - 22 + rnd() * (TABLE_W + 44), M - 22 + rnd() * (TABLE_H + 44), 1.6, 1.6);
  }
  const shade = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.42, CW / 2, CH / 2, CW * 0.58);
  shade.addColorStop(0, '#00000000'); shade.addColorStop(1, '#00000059');
  ctx.fillStyle = shade; ctx.fillRect(M - 22, M - 22, TABLE_W + 44, TABLE_H + 44);
  ctx.restore();

  // Tabelas (cushions) com bisel e bocas anguladas nas caçapas
  drawCushions(ctx, feltA, feltB);
  // Linha da saída e pontos clássicos
  ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M + TABLE_W * 0.25, M + 8); ctx.lineTo(M + TABLE_W * 0.25, M + TABLE_H - 8); ctx.stroke();
  ctx.beginPath(); ctx.arc(M + TABLE_W * 0.25, M + TABLE_H / 2, 74, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  ctx.fillStyle = '#ffffff66';
  for (const px of [0.25, 0.5, 0.72]) {
    ctx.beginPath(); ctx.arc(M + TABLE_W * px, M + TABLE_H / 2, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // Losangos de madrepérola nas tabelas
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    diamond(ctx, M + (TABLE_W / 8) * i, M - 37, 6, accent);
    diamond(ctx, M + (TABLE_W / 8) * i, M + TABLE_H + 37, 6, accent);
  }
  for (let i = 1; i < 4; i++) {
    diamond(ctx, M - 37, M + (TABLE_H / 4) * i, 6, accent);
    diamond(ctx, M + TABLE_W + 37, M + (TABLE_H / 4) * i, 6, accent);
  }
  // Caçapas: couro escuro, aro de latão, fundo profundo
  for (const p of POCKETS) {
    const x = M + p.x, y = M + p.y;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2);
    const leather = ctx.createRadialGradient(x - 8, y - 9, 4, x, y, 31);
    leather.addColorStop(0, '#4a3220'); leather.addColorStop(0.7, '#241407'); leather.addColorStop(1, '#120a03');
    ctx.fillStyle = leather; ctx.fill();
    ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2);
    const hole = ctx.createRadialGradient(x, y - 6, 2, x, y, 25);
    hole.addColorStop(0, '#1a1a1a'); hole.addColorStop(0.55, '#050505'); hole.addColorStop(1, '#000');
    ctx.fillStyle = hole; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 24, Math.PI * 0.15, Math.PI * 0.85);
    ctx.strokeStyle = '#ffffff2e'; ctx.lineWidth = 2; ctx.stroke();
  }
  return c;
}

function drawCushions(ctx: CanvasRenderingContext2D, feltA: string, feltB: string) {
  // Cada tabela: polígono com face inclinada e pontas anguladas (mandíbulas)
  // casando com os segmentos da física (bocas de 46 nos cantos, 42 no meio).
  const D = 22; // profundidade visual da tabela
  const polys: [number, number][][] = [];
  const top = (y: number, flip: number): [number, number][][] => [
    [[M + 30, y], [M + 458, y], [M + 446, y + flip * D], [M + 46, y + flip * D]],
    [[M + 542, y], [M + 970, y], [M + 954, y + flip * D], [M + 554, y + flip * D]],
  ];
  polys.push(...top(M - D, 1), ...top(M + TABLE_H + D, -1));
  polys.push(
    [[M - D, M + 30], [M, M + 46], [M, M + 454], [M - D, M + 470]],
    [[M + TABLE_W + D, M + 30], [M + TABLE_W, M + 46], [M + TABLE_W, M + 454], [M + TABLE_W + D, M + 470]],
  );
  for (const poly of polys) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    const g = ctx.createLinearGradient(poly[0][0], poly[0][1], poly[2][0], poly[2][1]);
    g.addColorStop(0, feltB); g.addColorStop(0.55, feltA); g.addColorStop(1, '#0a3d27');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#00000070'; ctx.lineWidth = 1.4; ctx.stroke();
    // Aresta de luz da face
    ctx.beginPath();
    ctx.moveTo(poly[3][0], poly[3][1]); ctx.lineTo(poly[2][0], poly[2][1]);
    ctx.strokeStyle = '#ffffff38'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawCue(ctx: CanvasRenderingContext2D, cx: number, cy: number, angle: number, back: number) {
  const len = 360;
  const bx = cx - Math.cos(angle) * back;
  const by = cy - Math.sin(angle) * back;
  const tx = cx - Math.cos(angle) * (back + len);
  const ty = cy - Math.sin(angle) * (back + len);
  const px = Math.cos(angle + Math.PI / 2), py = Math.sin(angle + Math.PI / 2);
  ctx.save();
  // Sombra do taco sobre o feltro
  ctx.beginPath();
  ctx.moveTo(bx + px * 3 + 7, by + py * 3 + 12);
  ctx.lineTo(tx + px * 9 + 7, ty + py * 9 + 12);
  ctx.lineTo(tx - px * 9 + 7, ty - py * 9 + 12);
  ctx.lineTo(bx - px * 3 + 7, by - py * 3 + 12);
  ctx.closePath();
  ctx.fillStyle = '#00000045'; ctx.fill();
  // Corpo afunilado: ponta clara, virola, cabo escuro com anéis
  ctx.beginPath();
  ctx.moveTo(bx + px * 3.2, by + py * 3.2);
  ctx.lineTo(tx + px * 9, ty + py * 9);
  ctx.lineTo(tx - px * 9, ty - py * 9);
  ctx.lineTo(bx - px * 3.2, by - py * 3.2);
  ctx.closePath();
  const grad = ctx.createLinearGradient(bx, by, tx, ty);
  grad.addColorStop(0, '#f0d3a0'); grad.addColorStop(0.42, '#d9ae72');
  grad.addColorStop(0.5, '#8a5a2e'); grad.addColorStop(0.72, '#3a2410'); grad.addColorStop(1, '#1d1005');
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = '#241407'; ctx.lineWidth = 1.2; ctx.stroke();
  // Brilho ao longo do taco
  ctx.beginPath();
  ctx.moveTo(bx + px * 1.2, by + py * 1.2);
  ctx.lineTo(tx + px * 3.4, ty + py * 3.4);
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1.6; ctx.stroke();
  // Anéis dourados do cabo
  for (const f of [0.52, 0.7, 0.88]) {
    const rx = bx + (tx - bx) * f, ry = by + (ty - by) * f;
    const w = 3.2 + (9 - 3.2) * f;
    ctx.beginPath();
    ctx.moveTo(rx + px * w, ry + py * w);
    ctx.lineTo(rx - px * w, ry - py * w);
    ctx.strokeStyle = '#d9b66d'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  // Sola azul na ponta
  ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#3d6fb8'; ctx.fill();
  ctx.strokeStyle = '#fdfaf2'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.shadowColor = '#00000090'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.68, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.68, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, '#fff3d6'); g.addColorStop(0.5, color); g.addColorStop(1, '#9a7c46');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, id: number, roll: number) {
  // Sombra de contato suave, deslocada da luz
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x + 4, y + 6, BALL_R * 1.02, BALL_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#00000059'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 2, y + 4, BALL_R * 0.8, BALL_R * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#00000040'; ctx.fill();

  ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.clip();
  if (id === 0) {
    ctx.fillStyle = '#fdfaf2'; ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
    // Pontinhos vermelhos girando com o rolamento
    ctx.fillStyle = '#d23b2e';
    for (let i = 0; i < 3; i++) {
      const a = roll + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 7.5, y + Math.sin(a) * 5.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (groupOf(id) === 'stripes') {
    ctx.fillStyle = '#fdfaf2'; ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
    // Faixa com curvatura de esfera
    ctx.fillStyle = BALL_COLORS[id];
    ctx.beginPath();
    ctx.ellipse(x, y, BALL_R + 1, BALL_R * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = BALL_COLORS[id];
    ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
  }
  // Luz: brilho especular + queda para a sombra no lado oposto
  const shade = ctx.createRadialGradient(x - 5.5, y - 6.5, 1, x + 2, y + 3, BALL_R + 4);
  shade.addColorStop(0, '#ffffffd9');
  shade.addColorStop(0.22, '#ffffff40');
  shade.addColorStop(0.55, '#ffffff00');
  shade.addColorStop(0.85, '#00000026');
  shade.addColorStop(1, '#00000059');
  ctx.fillStyle = shade;
  ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
  ctx.beginPath(); ctx.ellipse(x - 5, y - 6.5, 3.4, 2.4, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffffee'; ctx.fill();
  ctx.restore();

  if (id !== 0) {
    ctx.beginPath(); ctx.arc(x, y, 8.4, 0, Math.PI * 2);
    ctx.fillStyle = '#fdfaf2'; ctx.fill();
    ctx.strokeStyle = '#00000030'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = '800 11.5px Oxanium, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(id), x, y + 0.5);
  }
  ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.strokeStyle = '#00000055'; ctx.lineWidth = 1; ctx.stroke();
}
