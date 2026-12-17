import { useState } from 'react';
import { Coins, Hand, Plus, RotateCcw } from 'lucide-react';
import type { MatchDetail } from '../online';
import { formatChips, formatHandTotal, type Card } from '../games/vinteUmEngine';
import './vinteum-online.css';

// 21 online: mesa compartilhada contra a banca. Decisões simultâneas e
// independentes (pedir/parar/dobrar), mão aberta como cassino, carta
// fechada da banca só aparece no fechamento. Aposta fixa de 50 fichas
// fictícias, 500 para cada um, partida de 10 rodadas — tudo no servidor;
// aqui só mandamos a intenção e desenhamos a view.
type Seat = {
  hand: Card[]; total: number; soft: boolean;
  status: 'playing' | 'stood' | 'bust' | 'blackjack';
  bet: number; doubled: boolean; chips: number; ready: boolean;
};
type Settlement = {
  dealerTotal: number; dealerBlackjack: boolean;
  per: Record<'x' | 'o', { outcome: string; delta: number; total: number }>;
  winners: ('x' | 'o')[];
};
type VinteUmView = {
  handNumber: number; totalHands: number; bet: number;
  phase: 'deciding' | 'settled'; over: boolean; mySide: 'x' | 'o';
  players: Record<'x' | 'o', Seat>;
  dealer: { cards: (Card | null)[]; total: number; soft: boolean; revealed: boolean };
  settlement: Settlement | null;
};
type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  espadas: '♠', copas: '♥', ouros: '♦', paus: '♣',
};

function PlayingCard({ card }: { card: Card | null }) {
  if (!card) {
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

const STATUS_LABEL: Record<Seat['status'], string> = {
  playing: 'decidindo…', stood: 'parou', bust: 'estourou', blackjack: 'blackjack!',
};

function outcomeText(outcome: string, delta: number): string {
  const signed = delta > 0 ? `+${formatChips(delta)}` : delta < 0 ? `−${formatChips(-delta)}` : '±0';
  const labels: Record<string, string> = {
    blackjack: 'Blackjack', win: 'Venceu a banca', dealerBust: 'Banca estourou',
    push: 'Empate', bust: 'Estourou', lose: 'Perdeu pra banca',
  };
  return `${labels[outcome] ?? outcome} · ${signed}`;
}

export default function VinteUmOnline({ match, onMove, busy }: Props) {
  const [error, setError] = useState('');
  const view = match.state as unknown as VinteUmView;
  const me = view.players[match.mySide];
  const foeSide = match.mySide === 'x' ? 'o' : 'x';
  const foe = view.players[foeSide];
  const foeName = match.players[foeSide].nickname;
  const playing = match.status === 'playing' && !view.over;
  const myDecision = playing && view.phase === 'deciding' && me.status === 'playing';
  const canDouble = myDecision && me.hand.length === 2 && me.chips >= view.bet * 2;

  const send = (type: string) => {
    setError('');
    void onMove({ type }).catch((e: Error) => setError(e.message));
  };

  const seatRow = (label: string, seat: Seat, side: 'x' | 'o') => (
    <div className="v21on-seat" aria-label={`Cartas de ${label}`}>
      <div className="v21on-seat-head">
        <strong>{label}</strong>
        <span className="v21on-chips"><Coins size={14} /> {formatChips(seat.chips)}</span>
        <span className="v21on-status">
          {view.phase === 'settled' && view.settlement
            ? outcomeText(view.settlement.per[side].outcome, view.settlement.per[side].delta)
            : `${STATUS_LABEL[seat.status]}${seat.doubled ? ' · dobrou' : ''}`}
        </span>
      </div>
      <div className="vinteum-hand v21on-hand">
        {seat.hand.map((card, i) => <PlayingCard key={i} card={card} />)}
      </div>
      <div className="vinteum-total" aria-label={`Total de ${label}: ${seat.total}`}>
        {formatHandTotal(seat.hand)}
      </div>
    </div>
  );

  return (
    <div className="vinteum v21on">
      <div className="vinteum-table v21on-table">
        <p className="v21on-meta">
          Rodada {view.handNumber} de {view.totalHands} · aposta fixa de {view.bet} fichas fictícias
        </p>

        <div className="v21on-seat" aria-label="Cartas da banca">
          <div className="v21on-seat-head"><strong>Banca</strong>
            <span className="v21on-status">
              {view.dealer.revealed
                ? (view.settlement?.dealerBlackjack ? 'blackjack!' : `parou em ${view.dealer.total}`)
                : 'carta fechada'}
            </span>
          </div>
          <div className="vinteum-hand v21on-hand">
            {view.dealer.cards.map((card, i) => <PlayingCard key={i} card={card} />)}
          </div>
          <div className="vinteum-total" aria-label={`Total visível da banca: ${view.dealer.total}`}>
            {view.dealer.revealed
              ? formatHandTotal(view.dealer.cards.filter((c): c is Card => !!c))
              : view.dealer.total}
          </div>
        </div>

        {seatRow(foeName, foe, foeSide)}
        {seatRow('Você', me, match.mySide)}

        {error && <p className="v21on-error" role="alert">{error}</p>}

        <div className="v21on-actions">
          {myDecision && (
            <>
              <button className="primary" disabled={busy} onClick={() => send('pedir')}>
                <Plus size={17} /> Pedir carta
              </button>
              <button className="secondary" disabled={busy} onClick={() => send('parar')}>
                <Hand size={17} /> Parar em {formatHandTotal(me.hand)}
              </button>
              <button className="secondary" disabled={busy || !canDouble}
                title={canDouble ? 'Uma carta e para, aposta dobrada' : 'Dobrar só na primeira decisão, com fichas para cobrir'}
                onClick={() => send('dobrar')}>
                <span aria-hidden="true">×2</span> Dobrar
              </button>
            </>
          )}
          {playing && view.phase === 'deciding' && me.status !== 'playing' && (
            <p className="v21on-wait" role="status">
              Sua mão fechou ({STATUS_LABEL[me.status]}). Aguardando {foeName} decidir…
            </p>
          )}
          {playing && view.phase === 'settled' && !me.ready && (
            <button className="primary" disabled={busy} onClick={() => send('nova-rodada')}>
              <RotateCcw size={17} /> Próxima rodada
            </button>
          )}
          {playing && view.phase === 'settled' && me.ready && (
            <p className="v21on-wait" role="status">
              Aguardando {foeName} pedir a próxima rodada…
            </p>
          )}
          {view.over && (
            <p className="v21on-wait" role="status">
              Fim da partida: você {formatChips(me.chips)} × {formatChips(foe.chips)} {foeName}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
