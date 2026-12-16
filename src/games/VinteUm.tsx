import { useEffect, useRef, useState } from 'react';
import { Coins, Hand, Plus } from 'lucide-react';
import GameHud from './GameHud';
import {
  dealerShouldHit, formatChips, formatHandTotal, handValue, isBlackjack, isBust,
  newDeck, settle, type Card, type Outcome,
} from './vinteUmEngine';

const BETS = [10, 25, 50, 100];
const START_CHIPS = 1000;

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  espadas: '♠', copas: '♥', ouros: '♦', paus: '♣',
};

function PlayingCard({ card, hidden = false }: { card?: Card; hidden?: boolean }) {
  if (hidden || !card) {
    return <span className="card21 back" aria-label="Carta virada da banca"><span className="card21-back-pattern" /></span>;
  }
  const red = card.suit === 'copas' || card.suit === 'ouros';
  return (
    <span className={`card21${red ? ' red' : ''}`} aria-label={`${card.rank} de ${card.suit}`}>
      <span className="card21-corner top">{card.rank}<i>{SUIT_SYMBOL[card.suit]}</i></span>
      <span className="card21-suit">{SUIT_SYMBOL[card.suit]}</span>
      <span className="card21-corner bottom">{card.rank}<i>{SUIT_SYMBOL[card.suit]}</i></span>
    </span>
  );
}

type Phase = 'betting' | 'playing' | 'dealer' | 'done';

export default function VinteUm({ onBack }: { onBack: () => void }) {
  const [chips, setChips] = useState(START_CHIPS);
  const [bet, setBet] = useState(25);
  const [deck, setDeck] = useState<Card[]>([]);
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [phase, setPhase] = useState<Phase>('betting');
  const [message, setMessage] = useState('');
  const stateRef = useRef({ deck, player, dealer, bet });
  stateRef.current = { deck, player, dealer, bet };

  const finish = (p: Card[], d: Card[], wager: number) => {
    const { outcome, profit } = settle(p, d, wager);
    // A aposta já saiu do saldo ao distribuir; devolve aposta + lucro.
    setChips(c => c + wager + profit);
    const texts: Record<Outcome, string> = {
      blackjack: `Blackjack · +${formatChips(profit)}`,
      win: `Você venceu · +${formatChips(profit)}`,
      dealerBust: `Banca estourou · +${formatChips(profit)}`,
      push: 'Empate',
      bust: `Estourou · −${formatChips(wager)}`,
      lose: isBlackjack(d) ? `Blackjack da banca · −${formatChips(wager)}` : `Banca venceu · −${formatChips(wager)}`,
    };
    setMessage(texts[outcome]);
    setPhase('done');
  };

  const deal = () => {
    if (bet > chips) { setMessage('Fichas insuficientes'); return; }
    const fresh = newDeck();
    const p = [fresh[0], fresh[2]];
    const d = [fresh[1], fresh[3]];
    setDeck(fresh.slice(4));
    setPlayer(p);
    setDealer(d);
    setChips(c => c - bet);
    if (isBlackjack(p) || isBlackjack(d)) {
      setPhase('dealer');
      window.setTimeout(() => finish(p, d, bet), 900);
      setMessage(isBlackjack(p) ? 'Blackjack' : 'Banca…');
    } else {
      setPhase('playing');
      setMessage('');
    }
  };

  const hit = () => {
    if (phase !== 'playing') return;
    const [card, ...rest] = deck;
    const p = [...player, card];
    setDeck(rest);
    setPlayer(p);
    if (isBust(p)) finish(p, dealer, bet);
    else if (handValue(p).total === 21) stand(p, rest);
    else setMessage('');
  };

  const stand = (p: Card[] = player, remaining: Card[] = deck) => {
    setPhase('dealer');
    setMessage('Banca…');
    window.setTimeout(() => {
      let d = [...dealer];
      let rest = [...remaining];
      const step = () => {
        if (dealerShouldHit(d) && rest.length > 0) {
          d = [...d, rest[0]];
          rest = rest.slice(1);
          setDealer(d);
          setDeck(rest);
          setMessage('Banca…');
          window.setTimeout(step, 700);
        } else {
          finish(p, d, bet);
        }
      };
      step();
    }, 700);
  };

  useEffect(() => () => { /* timers curtos, sem limpeza necessária ao sair */ }, []);

  const playerTotal = player.length ? formatHandTotal(player) : null;
  const dealerVisible = dealer.length
    ? (phase === 'playing' ? formatHandTotal([dealer[0]]) : formatHandTotal(dealer))
    : null;

  return (
    <section className="damas vinteum game-screen">
      <GameHud title="21" onBack={onBack}>
        <span className="vinteum-chips"><Coins size={17} /> {formatChips(chips)}</span>
      </GameHud>

      <div className="damas-table vinteum-table">
        <div className="vinteum-total" aria-label={`Total da banca: ${dealerVisible ?? 0}`}>{dealerVisible ?? ''}</div>
        <div className="vinteum-hand" aria-label="Cartas da banca">
          {dealer.map((card, i) => (
            <PlayingCard key={i} card={card} hidden={phase === 'playing' && i === 1} />
          ))}
        </div>

        {message && <p className="vinteum-result" role="status">{message}</p>}

        <div className="vinteum-hand" aria-label="Suas cartas">
          {player.map((card, i) => <PlayingCard key={i} card={card} />)}
        </div>
        <div className="vinteum-total" aria-label={`Seu total: ${playerTotal ?? 0}`}>{playerTotal ?? ''}</div>

        <div className="dom-actions">
          {(phase === 'betting' || phase === 'done') && (
            <>
              <div className="damas-levels" role="group" aria-label="Aposta em fichas">
                {BETS.map(b => (
                  <button key={b} className={bet === b ? 'level active' : 'level'} aria-pressed={bet === b}
                    disabled={b > chips} onClick={() => setBet(b)}>{b}</button>
                ))}
              </div>
              {chips >= BETS[0]
                ? <button className="primary" onClick={deal}><Coins size={17} /> Apostar {bet} e distribuir</button>
                : <button className="primary" onClick={() => { setChips(START_CHIPS); setMessage(''); }}>Recarregar 1.000 fichas</button>}
            </>
          )}
          {phase === 'playing' && (
            <>
              <button className="primary" onClick={hit}><Plus size={17} /> Pedir carta</button>
              <button className="secondary" onClick={() => stand()}><Hand size={17} /> Parar em {playerTotal}</button>
            </>
          )}
        </div>
      </div>

    </section>
  );
}

