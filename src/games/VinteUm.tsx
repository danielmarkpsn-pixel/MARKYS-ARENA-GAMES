import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Coins, Crown, Hand, Plus, RotateCcw, Trophy } from 'lucide-react';
import {
  dealerShouldHit, handValue, isBlackjack, isBust, newDeck, settle,
  type Card, type Outcome,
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
  const [message, setMessage] = useState('Escolha a aposta em fichas da Arena e distribua as cartas.');
  const [stats, setStats] = useState({ wins: 0, losses: 0, pushes: 0, blackjacks: 0 });
  const stateRef = useRef({ deck, player, dealer, bet });
  stateRef.current = { deck, player, dealer, bet };

  const finish = (p: Card[], d: Card[], wager: number) => {
    const { outcome, profit } = settle(p, d, wager);
    // A aposta já saiu do saldo ao distribuir; devolve aposta + lucro.
    setChips(c => c + wager + profit);
    setStats(s => ({
      wins: s.wins + (profit > 0 ? 1 : 0),
      losses: s.losses + (profit < 0 ? 1 : 0),
      pushes: s.pushes + (outcome === 'push' ? 1 : 0),
      blackjacks: s.blackjacks + (outcome === 'blackjack' ? 1 : 0),
    }));
    const texts: Record<Outcome, string> = {
      blackjack: `Blackjack! Você fez 21 de primeira e ganhou ${profit} fichas (paga 3:2).`,
      win: `Você venceu com ${handValue(p).total} contra ${handValue(d).total} e ganhou ${profit} fichas.`,
      dealerBust: `A banca estourou com ${handValue(d).total}. Você ganhou ${profit} fichas.`,
      push: `Empate em ${handValue(p).total}. Sua aposta voltou.`,
      bust: `Você estourou com ${handValue(p).total} e perdeu ${wager} fichas.`,
      lose: isBlackjack(d)
        ? `A banca fez blackjack. Você perdeu ${wager} fichas.`
        : `A banca venceu com ${handValue(d).total} contra ${handValue(p).total}. Você perdeu ${wager} fichas.`,
    };
    setMessage(texts[outcome]);
    setPhase('done');
  };

  const deal = () => {
    if (bet > chips) { setMessage('Saldo menor que a aposta: reduza a aposta ou recarregue as fichas.'); return; }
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
      setMessage(isBlackjack(p) ? 'Blackjack na mão!' : 'A banca revela as cartas…');
    } else {
      setPhase('playing');
      setMessage(`Você tem ${handValue(p).total}. Pedir outra carta ou parar?`);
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
    else setMessage(`Você tem ${handValue(p).total}. Pedir outra ou parar?`);
  };

  const stand = (p: Card[] = player, remaining: Card[] = deck) => {
    setPhase('dealer');
    setMessage('A banca revela a carta virada…');
    window.setTimeout(() => {
      let d = [...dealer];
      let rest = [...remaining];
      const step = () => {
        if (dealerShouldHit(d) && rest.length > 0) {
          d = [...d, rest[0]];
          rest = rest.slice(1);
          setDealer(d);
          setDeck(rest);
          setMessage(`A banca comprou e tem ${handValue(d).total}.`);
          window.setTimeout(step, 700);
        } else {
          finish(p, d, bet);
        }
      };
      step();
    }, 700);
  };

  useEffect(() => () => { /* timers curtos, sem limpeza necessária ao sair */ }, []);

  const playerTotal = player.length ? handValue(player).total : null;
  const dealerVisible = dealer.length
    ? (phase === 'playing' ? handValue([dealer[0]]).total : handValue(dealer).total)
    : null;

  return (
    <section className="damas vinteum">
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>21</h2><p>Contra a banca, com fichas fictícias da Arena.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <span className="vinteum-chips"><Coins size={18} /> {chips.toLocaleString('pt-BR')} fichas da Arena</span>
        <button className="secondary" onClick={() => { setChips(START_CHIPS); setPhase('betting'); setPlayer([]); setDealer([]); setMessage('Saldo recarregado: 1.000 fichas da Arena.'); }}>
          <RotateCcw size={17} /> Recarregar fichas
        </button>
      </div>

      <div className="damas-table vinteum-table">
        <div className="damas-player">
          <span className="damas-avatar cpu"><Crown size={20} /></span>
          <div><b>Banca da Arena</b><small>{dealerTotalLabel(dealerVisible, phase)}</small></div>
          <span className="dom-score"><small>Vitórias</small><b>{stats.losses}</b></span>
        </div>
        <div className="vinteum-hand" aria-label="Cartas da banca">
          {dealer.length === 0 && <span className="vinteum-empty">A banca aguarda a aposta</span>}
          {dealer.map((card, i) => (
            <PlayingCard key={i} card={card} hidden={phase === 'playing' && i === 1} />
          ))}
        </div>

        <div className="vinteum-center">
          <span className="vinteum-badge">21</span>
          <p role="status">{message}</p>
        </div>

        <div className="vinteum-hand" aria-label="Suas cartas">
          {player.length === 0 && <span className="vinteum-empty">Suas cartas aparecem aqui</span>}
          {player.map((card, i) => <PlayingCard key={i} card={card} />)}
        </div>
        <div className="damas-player">
          <span className="damas-avatar you"><Trophy size={20} /></span>
          <div><b>Você</b><small>{playerTotal === null ? 'sem cartas' : `${playerTotal} pontos`}{stats.blackjacks > 0 ? ` · ${stats.blackjacks} blackjack${stats.blackjacks > 1 ? 's' : ''}` : ''} · empates: {stats.pushes}</small></div>
          <span className="dom-score"><small>Vitórias</small><b>{stats.wins}</b></span>
        </div>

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
                : <button className="primary" onClick={() => { setChips(START_CHIPS); setMessage('Saldo recarregado: 1.000 fichas da Arena.'); }}>Recarregar 1.000 fichas grátis</button>}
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

      <p className="damas-rules">21 clássico contra a banca: ás vale 1 ou 11, a banca compra até 17 e para, blackjack paga 3:2. As fichas são fictícias, só da brincadeira — sem dinheiro real e sem aposta de verdade; zerou, recarrega grátis.</p>
    </section>
  );
}

function dealerTotalLabel(total: number | null, phase: Phase): string {
  if (total === null) return 'sem cartas';
  return phase === 'playing' ? `mostrando ${total}` : `${total} pontos`;
}
