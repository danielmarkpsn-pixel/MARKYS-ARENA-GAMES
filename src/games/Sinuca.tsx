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
const M = 46; // moldura de madeira ao redor do feltro
const CW = TABLE_W + M * 2;
const CH = TABLE_H + M * 2;

export default function Sinuca({ onBack }: { onBack: () => void }) {
  const [match, setMatch] = useState<MatchState>(() => newMatch('you'));
  const [level, setLevel] = useState<Level>('medio');
  const [score, setScore] = useState({ you: 0, cpu: 0 });
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(85);
  const [spin, setSpin] = useState<Spin>({ x: 0, y: 0 });
  const [rolling, setRolling] = useState(false);
  const [breaker, setBreaker] = useState<Player>('you');

  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matchRef = useRef(match);
  matchRef.current = match;
  const aimRef = useRef({ angle, power, spin, rolling });
  aimRef.current = { angle, power, spin, rolling };
  const sessionRef = useRef<ShotSession | null>(null);
  const beforeRef = useRef<MatchState | null>(null);
  const ghostRef = useRef<{ x: number; y: number } | null>(null);
  const cpuBusyRef = useRef('');
  const countedRef = useRef(-1);
  const matchIdRef = useRef(0);

  const myTurn = match.turn === 'you' && !match.winner && !rolling;
  const placing = myTurn && match.ballInHand;

  const shoot = (a: number, p: number, sp: Spin) => {
    if (sessionRef.current) return;
    beforeRef.current = { ...matchRef.current, balls: matchRef.current.balls.map(b => ({ ...b })), groups: { ...matchRef.current.groups } };
    sessionRef.current = beginShot(matchRef.current, a, p, sp);
    setRolling(true);
  };

  // Loop de desenho + física
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const session = sessionRef.current;
      if (session && stepShot(session, dt)) {
        sessionRef.current = null;
        const resolved = resolveShot(beforeRef.current!, session);
        beforeRef.current = null;
        setRolling(false);
        setMatch(resolved);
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
      draw();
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
      if (s.turn !== 'cpu' || s.winner || sessionRef.current) return;
      const shot = cpuShot(s, level);
      if (shot.place) {
        placeCue(s, shot.place.x, shot.place.y);
        setMatch({ ...s });
      } else if (s.ballInHand) {
        // Defensiva sem ponto calculado: coloca num lugar livre qualquer.
        outer: for (let x = 120; x < TABLE_W - 80; x += 40) {
          for (let y = 70; y < TABLE_H - 40; y += 40) {
            if (placeCue(s, x, y)) break outer;
          }
        }
        setMatch({ ...s });
      }
      setAngle(shot.angle);
      window.setTimeout(() => shoot(shot.angle, shot.power, { x: 0, y: 0 }), 650);
    }, 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, rolling, level]);

  const toTable = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CW - M,
      y: ((e.clientY - rect.top) / rect.height) * CH - M,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toTable(e);
    if (placing) { ghostRef.current = p; return; }
    if (!myTurn) return;
    const cue = matchRef.current.balls[0];
    if (Math.hypot(p.x - cue.x, p.y - cue.y) > BALL_R) setAngle(Math.atan2(p.y - cue.y, p.x - cue.x));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = toTable(e);
    if (placing) {
      if (validPlacement(matchRef.current, p.x, p.y)) {
        placeCue(matchRef.current, p.x, p.y);
        ghostRef.current = null;
        setMatch({ ...matchRef.current });
      }
      return;
    }
    onPointerMove(e);
  };

  const restart = (nextBreaker: Player, resetScore: boolean) => {
    sessionRef.current = null;
    cpuBusyRef.current = '';
    matchIdRef.current += 1;
    setBreaker(nextBreaker);
    setRolling(false);
    setSpin({ x: 0, y: 0 });
    setPower(nextBreaker === 'you' ? 85 : 55);
    setAngle(0);
    if (resetScore) setScore({ you: 0, cpu: 0 });
    setMatch(newMatch(nextBreaker));
  };

  const draw = () => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const vars = getComputedStyle(section);
    const v = (name: string, fallback: string) => vars.getPropertyValue(name).trim() || fallback;
    const feltA = v('--sin-felt-a', '#177a52'), feltB = v('--sin-felt-b', '#0b4a31');
    const woodA = v('--sin-wood-a', '#5a3a1e'), woodB = v('--sin-wood-b', '#3a2410');
    const accent = v('--sin-accent', '#e7c77f');
    const s = matchRef.current;
    const aim = aimRef.current;

    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    // Moldura de madeira
    const wood = ctx.createLinearGradient(0, 0, CW, CH);
    wood.addColorStop(0, woodA); wood.addColorStop(1, woodB);
    ctx.fillStyle = wood;
    roundRect(ctx, 2, 2, CW - 4, CH - 4, 34); ctx.fill();
    ctx.strokeStyle = '#00000088'; ctx.lineWidth = 2; ctx.stroke();
    // Tabelas (cushion) e feltro
    ctx.fillStyle = feltB;
    roundRect(ctx, M - 20, M - 20, TABLE_W + 40, TABLE_H + 40, 26); ctx.fill();
    const felt = ctx.createRadialGradient(CW / 2, CH / 2 - 60, 80, CW / 2, CH / 2, CW * 0.62);
    felt.addColorStop(0, feltA); felt.addColorStop(1, feltB);
    ctx.fillStyle = felt;
    ctx.fillRect(M, M, TABLE_W, TABLE_H);
    ctx.strokeStyle = '#00000055'; ctx.lineWidth = 2;
    ctx.strokeRect(M, M, TABLE_W, TABLE_H);
    // Linha da saída e pontos clássicos
    ctx.strokeStyle = '#ffffff2e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(M + TABLE_W * 0.25, M + 6); ctx.lineTo(M + TABLE_W * 0.25, M + TABLE_H - 6); ctx.stroke();
    ctx.fillStyle = '#ffffff55';
    for (const px of [0.25, 0.5, 0.72]) {
      ctx.beginPath(); ctx.arc(M + TABLE_W * px, M + TABLE_H / 2, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    // Losangos das tabelas
    ctx.fillStyle = accent;
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      diamond(ctx, M + (TABLE_W / 8) * i, M - 33, 5);
      diamond(ctx, M + (TABLE_W / 8) * i, M + TABLE_H + 33, 5);
    }
    for (let i = 1; i < 4; i++) {
      diamond(ctx, M - 33, M + (TABLE_H / 4) * i, 5);
      diamond(ctx, M + TABLE_W + 33, M + (TABLE_H / 4) * i, 5);
    }
    // Caçapas
    for (const p of POCKETS) {
      ctx.beginPath(); ctx.arc(M + p.x, M + p.y, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0a0a'; ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(M + p.x, M + p.y, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#000'; ctx.fill();
    }

    const cue = s.balls[0];
    const aiming = !aim.rolling && !s.winner && cue.active && !s.ballInHand;
    const legal = aiming ? legalTargets(s, s.turn) : [];

    // Linha guia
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
      // Taco
      const back = BALL_R + 16 + aim.power * 0.35;
      const bx = M + cue.x - Math.cos(aim.angle) * back;
      const by = M + cue.y - Math.sin(aim.angle) * back;
      const tx = M + cue.x - Math.cos(aim.angle) * (back + 330);
      const ty = M + cue.y - Math.sin(aim.angle) * (back + 330);
      const px = Math.cos(aim.angle + Math.PI / 2), py = Math.sin(aim.angle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(bx + px * 3, by + py * 3);
      ctx.lineTo(tx + px * 8, ty + py * 8);
      ctx.lineTo(tx - px * 8, ty - py * 8);
      ctx.lineTo(bx - px * 3, by - py * 3);
      ctx.closePath();
      const cueGrad = ctx.createLinearGradient(bx, by, tx, ty);
      cueGrad.addColorStop(0, '#e8c491'); cueGrad.addColorStop(0.55, '#c99a5b'); cueGrad.addColorStop(1, '#3a2410');
      ctx.fillStyle = cueGrad; ctx.fill();
      ctx.strokeStyle = '#241407'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#3d6fb8'; ctx.fill();
    }

    // Bolas
    for (const b of s.balls) {
      if (!b.active) continue;
      drawBall(ctx, M + b.x, M + b.y, b.id);
      if (aiming && legal.includes(b.id)) {
        ctx.beginPath(); ctx.arc(M + b.x, M + b.y, BALL_R + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#e7c77f99'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    // Fantasma da bola na mão
    if (s.ballInHand && s.turn === 'you' && !s.winner && ghostRef.current) {
      const g = ghostRef.current;
      const valid = validPlacement(s, g.x, g.y);
      ctx.save();
      ctx.globalAlpha = 0.75;
      drawBall(ctx, M + g.x, M + g.y, 0);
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
      <div className="damas-player">
        <span className={`damas-avatar ${p === 'you' ? 'you' : 'cpu'}`}>{p === 'you' ? <Trophy size={20} /> : <Crown size={20} />}</span>
        <div>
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
        <span className="dom-score"><small>Vitórias</small><b>{score[p]}</b></span>
      </div>
    );
  };

  const hint = match.winner
    ? match.message
    : rolling
      ? 'Bolas rolando…'
      : placing
        ? 'Bola na mão: toque na mesa para colocar a branca.'
        : match.turn === 'cpu'
          ? match.message
          : match.breakShot
            ? 'Saída sua: mire no triângulo, força alta e tacada.'
            : `${match.message} Mire com o mouse ou o dedo e ajuste a força.`;

  return (
    <section className="damas sinuca" ref={sectionRef}>
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Sinuca</h2><p>Bola 8 completa, com mira guiada, força e efeito.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-levels" role="group" aria-label="Nível da CPU">
          {LEVELS.map(l => (
            <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id}
              onClick={() => setLevel(l.id)}>{l.label}</button>
          ))}
        </div>
        <button className="secondary" onClick={() => restart(breaker === 'you' ? 'cpu' : 'you', false)}>
          <RotateCcw size={17} /> Nova partida
        </button>
      </div>

      <div className="damas-table sinuca-table">
        {panel('cpu')}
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
        {panel('you')}

        <div className="sinuca-controls">
          <div className="sinuca-aim">
            <button className="secondary" aria-label="Ajustar mira para a esquerda" disabled={!myTurn || placing}
              onClick={() => setAngle(a => a - 0.004)}><ChevronLeft size={18} /></button>
            <button className="secondary" aria-label="Ajustar mira para a direita" disabled={!myTurn || placing}
              onClick={() => setAngle(a => a + 0.004)}><ChevronRight size={18} /></button>
          </div>
          <label className="sinuca-power">
            <span>Força {power}%</span>
            <input type="range" min={5} max={100} value={power} disabled={!myTurn || placing}
              onChange={e => setPower(Number(e.target.value))} aria-label="Força da tacada" />
          </label>
          <div className="sinuca-spin" role="group" aria-label="Efeito na bola branca">
            {([0.7, 0, -0.7] as const).map(y => (
              <span key={y} className="sinuca-spin-row">
                {([-0.7, 0, 0.7] as const).map(x => (
                  <button key={x} aria-label={`Efeito ${y > 0 ? 'alto' : y < 0 ? 'baixo' : 'centro'}${x < 0 ? ' esquerdo' : x > 0 ? ' direito' : ''}`}
                    aria-pressed={spin.x === x && spin.y === y}
                    className={spin.x === x && spin.y === y ? 'active' : ''}
                    disabled={!myTurn || placing}
                    onClick={() => setSpin({ x, y })} />
                ))}
              </span>
            ))}
            <small>efeito</small>
          </div>
          <button className="primary sinuca-shoot" disabled={!myTurn || placing}
            onClick={() => shoot(angle, power / 100, spin)}>
            Tacar
          </button>
        </div>

        {match.winner && (
          <div className="dom-actions">
            <button className="primary" onClick={() => restart(breaker === 'you' ? 'cpu' : 'you', false)}>Próxima partida</button>
            <button className="secondary" onClick={() => restart('you', true)}>
              <RotateCcw size={17} /> Nova partida (zera o placar)
            </button>
          </div>
        )}
      </div>

      <p className={`damas-status${match.winner ? ' winner' : ''}`} role="status">{hint}</p>
      <p className="damas-rules">
        Sinuca clássica bola 8 contra a CPU: mesa aberta até a primeira encaçapada definir lisas e listradas,
        encaçapar do seu grupo mantém você na mesa, falta (branca na caçapa, contato errado ou nenhum contato)
        dá bola na mão ao adversário, e a 8 só depois de limpar o grupo — antes da hora ou com falta, perde.
        Simplificações desta versão: sem chamada de caçapa, a 8 na saída volta ao ponto e a bola na mão vai
        para qualquer lugar da mesa. Temas de mesa, taco e bolas chegam depois, como itens cosméticos.
      </p>
    </section>
  );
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

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y);
  ctx.closePath(); ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, id: number) {
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x + 3, y + 5, BALL_R * 0.95, BALL_R * 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#00000055'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.clip();
  if (id === 0) {
    ctx.fillStyle = '#fdfaf2'; ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
    ctx.fillStyle = '#d23b2e';
    ctx.beginPath(); ctx.arc(x + 6, y - 4, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (groupOf(id) === 'stripes') {
    ctx.fillStyle = '#fdfaf2'; ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
    ctx.fillStyle = BALL_COLORS[id];
    ctx.fillRect(x - BALL_R, y - BALL_R * 0.58, BALL_R * 2, BALL_R * 1.16);
  } else {
    ctx.fillStyle = BALL_COLORS[id];
    ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
  }
  const shine = ctx.createRadialGradient(x - 5, y - 6, 1, x, y, BALL_R + 2);
  shine.addColorStop(0, '#ffffffcc'); shine.addColorStop(0.35, '#ffffff33'); shine.addColorStop(1, '#00000038');
  ctx.fillStyle = shine;
  ctx.fillRect(x - BALL_R, y - BALL_R, BALL_R * 2, BALL_R * 2);
  ctx.restore();
  if (id !== 0) {
    ctx.beginPath(); ctx.arc(x, y, 7.6, 0, Math.PI * 2);
    ctx.fillStyle = '#fdfaf2'; ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = 'bold 10px Oxanium, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(id), x, y + 0.5);
  }
  ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.strokeStyle = '#00000066'; ctx.lineWidth = 1; ctx.stroke();
}
