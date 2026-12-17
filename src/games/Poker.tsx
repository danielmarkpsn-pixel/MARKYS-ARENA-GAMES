import { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, RotateCcw } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import Carta, { CartaVazia } from './Carta';
import {
  applyAction, createHand, decideBot, legalActions, potTotal,
  type Action, type BotLevel, type HandState, type SeatSetup,
} from './pokerEngine';

const LEVELS = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'dificil', label: 'Difícil' },
] as const;
const START_STACK = 1000;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;
const BOT_NAMES = ['Vulcão', 'Trovão', 'Falcão', 'Lobo', 'Tigre'];
const STREET_LABEL: Record<string, string> = {
  preflop: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Showdown',
};
// Assentos ao redor da mesa oval (herói embaixo, ação em sentido horário)
const SEAT_POS = [
  { left: 50, top: 87 },
  { left: 14, top: 74 },
  { left: 11, top: 36 },
  { left: 50, top: 9 },
  { left: 89, top: 36 },
  { left: 86, top: 74 },
];

const fmt = (n: number) => n.toLocaleString('pt-BR');

const CHIP_DENOMS: { value: number; className: string }[] = [
  { value: 1000, className: 'chip-1000' },
  { value: 500, className: 'chip-500' },
  { value: 100, className: 'chip-100' },
  { value: 25, className: 'chip-25' },
  { value: 5, className: 'chip-5' },
];

function ChipStack({ amount }: { amount: number }) {
  if (amount <= 0) return null;
  const chips: string[] = [];
  let rest = amount;
  for (const denom of CHIP_DENOMS) {
    while (rest >= denom.value && chips.length < 8) {
      chips.push(denom.className);
      rest -= denom.value;
    }
  }
  if (chips.length === 0) chips.push('chip-5');
  return (
    <span className="pk-chips" aria-hidden="true">
      {chips.map((className, i) => (
        <span key={i} className={`pk-chip ${className}`} style={{ bottom: i * 4 }} />
      ))}
    </span>
  );
}

export default function Poker({ onBack, nickname }: { onBack: () => void; nickname?: string }) {
  const [level, setLevel] = useState<BotLevel>('medio');
  const [stacks, setStacks] = useState<number[]>(Array(6).fill(START_STACK));
  const [hand, setHand] = useState<HandState | null>(null);
  const [raiseTo, setRaiseTo] = useState(BIG_BLIND * 2);
  const [notice, setNotice] = useState('');
  const handRef = useRef<HandState | null>(null);
  handRef.current = hand;
  const levelRef = useRef(level);
  levelRef.current = level;

  const seats = (currentStacks: number[]): SeatSetup[] => [
    { id: 'voce', name: nickname?.trim() || 'Você', isBot: false, stack: currentStacks[0] },
    ...BOT_NAMES.map((name, i) => ({ id: `bot-${i}`, name, isBot: true, stack: currentStacks[i + 1] })),
  ];

  const startHand = (currentStacks: number[], dealerIdx: number) => {
    const notes: string[] = [];
    const adjusted = currentStacks.map((stack, i) => {
      if (i > 0 && stack < BIG_BLIND) {
        notes.push(`${BOT_NAMES[i - 1]} recarregou ${fmt(START_STACK)} fichas fictícias`);
        return START_STACK;
      }
      return stack;
    });
    setStacks(adjusted);
    setNotice(notes.join(' · '));
    setHand(createHand(seats(adjusted), dealerIdx, SMALL_BLIND, BIG_BLIND));
  };

  // Primeira mão ao entrar
  useEffect(() => {
    startHand(Array(6).fill(START_STACK), Math.floor(Math.random() * 6));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = (action: Action) => {
    const current = handRef.current;
    if (!current || current.toAct === null) return;
    const next = applyAction(current, current.toAct, action);
    setHand(next);
    if (next.street === 'showdown') setStacks(next.players.map(p => p.stack));
  };

  // Ritmo dos bots: pensa um instante, age, próximo
  useEffect(() => {
    if (!hand || hand.toAct === null || hand.street === 'showdown') return;
    const idx = hand.toAct;
    if (!hand.players[idx].isBot) return;
    const timer = window.setTimeout(() => {
      const current = handRef.current;
      if (!current || current.toAct !== idx) return;
      act(decideBot(current, idx, levelRef.current));
    }, 650 + Math.random() * 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand]);

  const heroTurn = hand !== null && hand.toAct === 0 && hand.street !== 'showdown';
  const legal = useMemo(
    () => (hand && heroTurn ? legalActions(hand, 0) : null),
    [hand, heroTurn],
  );
  useEffect(() => {
    if (legal) setRaiseTo(legal.minRaiseTo);
  }, [legal?.minRaiseTo, legal?.maxRaiseTo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hand) return <section className="game-screen poker" />;

  const pot = potTotal(hand);
  const winners = new Set(hand.pots.flatMap(p => p.winners));
  const heroBroke = hand.street === 'showdown' && stacks[0] < BIG_BLIND;
  const lastActor = [...hand.players].reverse().find(p => p.lastAction && hand.toAct !== hand.players.indexOf(p));
  const status = hand.street === 'showdown'
    ? hand.resultText
    : heroTurn
      ? 'Sua vez'
      : `${STREET_LABEL[hand.street]} · vez de ${hand.toAct !== null ? hand.players[hand.toAct].name : '…'}`;

  const shortcut = (kind: 'min' | 'half' | 'pot' | 'allin') => {
    if (!legal) return;
    const toCall = legal.toCall;
    const target = kind === 'min' ? legal.minRaiseTo
      : kind === 'allin' ? legal.maxRaiseTo
      : kind === 'half' ? hand.currentBet + Math.round((pot + toCall) / 2 / 5) * 5
      : hand.currentBet + pot + toCall;
    setRaiseTo(Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, target)));
  };

  const nextHand = () => {
    const nextDealer = (hand.dealerIdx + 1) % 6;
    startHand(stacks, nextDealer);
  };
  const reloadHero = () => {
    const adjusted = [...stacks];
    adjusted[0] = START_STACK;
    setNotice(`Você recarregou ${fmt(START_STACK)} fichas fictícias, grátis`);
    const nextDealer = (hand.dealerIdx + 1) % 6;
    startHand(adjusted, nextDealer);
  };

  return (
    <section className="game-screen poker">
      <GameHud title="Poker" onBack={onBack}>
        <span className="hud-status" role="status">{status}</span>
        <span className="pk-blinds">Blinds {SMALL_BLIND}/{BIG_BLIND}</span>
        <LevelSwitch levels={LEVELS} value={level} onChange={setLevel} />
      </GameHud>

      <div className="pk-stage">
        <div className="pk-table-rim">
          <div className="pk-table">
            <div className="pk-center">
              <div className="pk-pot">
                <ChipStack amount={pot} />
                <span>Pote <b>{fmt(pot)}</b></span>
              </div>
              <div className="pk-board" aria-label="Cartas comunitárias">
                {Array.from({ length: 5 }, (_, i) => (
                  hand.board[i]
                    ? <Carta key={i} card={hand.board[i]} className="pk-board-card" />
                    : <CartaVazia key={i} className="pk-board-card" />
                ))}
              </div>
              <div className="pk-street">{STREET_LABEL[hand.street]} · fichas fictícias</div>
            </div>

            {hand.players.map((player, i) => {
              const pos = SEAT_POS[i];
              const isHero = i === 0;
              const acting = hand.toAct === i && hand.street !== 'showdown';
              const reveal = isHero || (hand.showdown && !player.folded);
              const betPos = {
                left: `${pos.left + (50 - pos.left) * 0.34}%`,
                top: `${pos.top + (47 - pos.top) * 0.34}%`,
              };
              return (
                <div key={player.id}>
                  {player.bet > 0 && (
                    <div className="pk-bet" style={betPos}>
                      <ChipStack amount={player.bet} />
                      <span>{fmt(player.bet)}</span>
                    </div>
                  )}
                  <div
                    className={`pk-seat${isHero ? ' hero' : ''}${acting ? ' acting' : ''}${player.folded ? ' folded' : ''}${winners.has(i) ? ' winner' : ''}`}
                    style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
                  >
                    <div className={isHero ? 'pk-hole hero-hole' : 'pk-hole'}>
                      {player.hole.map((card, c) => (
                        <Carta
                          key={c}
                          card={card}
                          hidden={!reveal}
                          className={isHero ? 'pk-hero-card' : 'pk-bot-card'}
                        />
                      ))}
                    </div>
                    <div className="pk-plate">
                      <span className="pk-avatar" aria-hidden="true">
                        {player.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="pk-plate-text">
                        <b>{player.name}</b>
                        <small><Coins size={11} /> {fmt(player.stack)}{player.allIn ? ' · ALL-IN' : ''}</small>
                      </span>
                      {hand.dealerIdx === i && <span className="pk-dealer" title="Dealer">D</span>}
                    </div>
                    {player.lastAction && hand.street !== 'showdown' && (
                      <span className="pk-action-tag">{player.lastAction}</span>
                    )}
                    {winners.has(i) && <span className="pk-action-tag win">Venceu</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pk-actions">
        {notice && hand.street !== 'showdown' && <span className="pk-notice">{notice}</span>}
        {heroTurn && legal && (
          <>
            <button className="secondary pk-btn fold" onClick={() => act({ type: 'fold' })}>Fold</button>
            {legal.canCheck
              ? <button className="primary pk-btn" onClick={() => act({ type: 'check' })}>Check</button>
              : (
                <button className="primary pk-btn" onClick={() => act({ type: 'call' })}>
                  Call {fmt(Math.min(legal.toCall, hand.players[0].stack))}
                </button>
              )}
            {legal.canRaise && (
              <div className="pk-raise">
                <div className="pk-raise-shortcuts" role="group" aria-label="Valores rápidos">
                  <button onClick={() => shortcut('min')}>Mínimo</button>
                  <button onClick={() => shortcut('half')}>½ pote</button>
                  <button onClick={() => shortcut('pot')}>Pote</button>
                  <button onClick={() => shortcut('allin')}>All-in</button>
                </div>
                <input
                  type="range"
                  min={legal.minRaiseTo}
                  max={legal.maxRaiseTo}
                  step={5}
                  value={raiseTo}
                  onChange={e => setRaiseTo(Number(e.target.value))}
                  aria-label="Valor do aumento"
                />
                <button
                  className="primary pk-btn raise"
                  onClick={() => act({ type: 'raise', to: raiseTo })}
                >
                  {hand.currentBet === 0 ? 'Apostar' : 'Raise'} {fmt(raiseTo)}
                </button>
              </div>
            )}
          </>
        )}
        {hand.street === 'showdown' && (
          heroBroke
            ? (
              <button className="primary pk-btn" onClick={reloadHero}>
                <RotateCcw size={16} /> Recarregar {fmt(START_STACK)} fichas fictícias
              </button>
            )
            : (
              <button className="primary pk-btn" onClick={nextHand}>
                Próxima mão
              </button>
            )
        )}
        {!heroTurn && hand.street !== 'showdown' && (
          <span className="pk-waiting">
            {lastActor ? `${lastActor.name}: ${lastActor.lastAction}` : 'Distribuindo…'}
          </span>
        )}
      </div>
    </section>
  );
}
