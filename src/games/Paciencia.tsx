import { useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import {
  SUIT_SYMBOL, autoFoundation, createPaciencia, drawStock, isRed, moveCards, rankLabel,
  type Card, type PacienciaState, type Source, type Target,
} from './pacienciaEngine';

type Selection = { from: Source; ids: string[] };

function PlayingCard({ card, selected, style, onClick, onDoubleClick }: {
  card: Card; selected?: boolean; style?: React.CSSProperties;
  onClick?: () => void; onDoubleClick?: () => void;
}) {
  if (!card.faceUp)
    return <button type="button" className="pac-card back" style={style} onClick={onClick} aria-label="Carta virada"><span className="card21-back-pattern" /></button>;
  return (
    <button type="button" style={style} onClick={onClick} onDoubleClick={onDoubleClick}
      className={`pac-card${isRed(card.suit) ? ' red' : ''}${selected ? ' selected' : ''}`}
      aria-label={`${rankLabel(card.rank)} de ${SUIT_SYMBOL[card.suit]}`}>
      <span className="pac-corner">{rankLabel(card.rank)}<i>{SUIT_SYMBOL[card.suit]}</i></span>
      <span className="pac-suit">{SUIT_SYMBOL[card.suit]}</span>
    </button>
  );
}

export default function Paciencia({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<PacienciaState>(() => createPaciencia());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [message, setMessage] = useState('Toque numa carta para selecionar e toque no destino. Duplo toque manda pra fundação.');
  const history = useRef<PacienciaState[]>([]);
  const lastTap = useRef<{ id: string; at: number }>({ id: '', at: 0 });

  const apply = (next: PacienciaState, okMessage?: string) => {
    if (next === state) { setMessage('Esse movimento não é permitido nas regras da Paciência.'); return false; }
    history.current.push(state);
    if (history.current.length > 200) history.current.shift();
    setState(next);
    setSelection(null);
    setMessage(next.won ? 'Você venceu! Todas as cartas nas fundações. Rei da paciência!' : okMessage ?? 'Movimento feito.');
    return true;
  };

  const tryMove = (to: Target) => {
    if (!selection) return false;
    return apply(moveCards(state, selection.from, to));
  };

  const tapCard = (from: Source, ids: string[]) => {
    const now = Date.now();
    const id = ids[0];
    if (lastTap.current.id === id && now - lastTap.current.at < 350) {
      lastTap.current = { id: '', at: 0 };
      if (apply(autoFoundation(state, from), 'Carta enviada pra fundação.')) return;
    } else lastTap.current = { id, at: now };
    if (selection && selection.ids[0] === id) { setSelection(null); return; }
    setSelection({ from, ids });
    setMessage('Carta selecionada. Toque numa coluna ou fundação de destino.');
  };

  const undo = () => {
    const prev = history.current.pop();
    if (!prev) return;
    setState(prev);
    setSelection(null);
    setMessage('Movimento desfeito.');
  };

  const newGame = () => {
    history.current = [];
    setState(createPaciencia());
    setSelection(null);
    setMessage('Novo jogo distribuído. Boa sorte!');
  };

  const foundationCount = state.foundations.reduce((n, p) => n + p.length, 0);

  return (
    <section className="damas paciencia">
      <div className="damas-top">
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Paciência</h2><p>O Klondike clássico: do ás ao rei nas fundações.</p></div>
        <span className="vinteum-chips"><Trophy size={17} /> {foundationCount}/52</span>
      </div>
      <div className="damas-table paciencia-table">
        <div className="pac-board">
          <div className="pac-top">
            {state.stock.length > 0
              ? <PlayingCard card={{ id: 'stock', suit: 'spades', rank: 1, faceUp: false }}
                  onClick={() => apply(drawStock(state), 'Carta virada do monte.')} />
              : <button type="button" className="pac-slot" aria-label="Reciclar descarte"
                  onClick={() => apply(drawStock(state), 'Monte reciclado do descarte.')}><RotateCcw size={20} /></button>}
            {state.waste.length > 0
              ? <PlayingCard card={state.waste[state.waste.length - 1]}
                  selected={selection?.from.type === 'waste'}
                  onClick={() => tapCard({ type: 'waste' }, [state.waste[state.waste.length - 1].id])} />
              : <span className="pac-slot" aria-hidden="true" />}
            <span className="pac-spacer" />
            {state.foundations.map((pile, i) => pile.length > 0
              ? <PlayingCard key={i} card={pile[pile.length - 1]}
                  selected={selection?.from.type === 'foundation' && selection.from.pile === i}
                  onClick={() => {
                    if (selection && selection.from.type !== 'foundation') tryMove({ type: 'foundation', pile: i });
                    else tapCard({ type: 'foundation', pile: i }, [pile[pile.length - 1].id]);
                  }} />
              : <button key={i} type="button" className="pac-slot foundation" aria-label="Fundação vazia, comece pelo ás"
                  onClick={() => tryMove({ type: 'foundation', pile: i })}>A</button>)}
          </div>
          <div className="pac-tableau">
            {state.tableau.map((pile, col) => (
              <div key={col} className="pac-column"
                style={{ height: `calc(var(--pac-card-h) + ${Math.max(0, pile.length - 1)} * var(--pac-offset))` }}
                onClick={e => { if (e.target === e.currentTarget) tryMove({ type: 'tableau', col }); }}>
                {pile.length === 0 &&
                  <button type="button" className="pac-slot" aria-label="Coluna vazia, só rei entra"
                    onClick={() => tryMove({ type: 'tableau', col })}>K</button>}
                {pile.map((card, index) => (
                  <PlayingCard key={card.id} card={card}
                    selected={!!selection && selection.ids.includes(card.id)}
                    style={{ top: `calc(${index} * var(--pac-offset))` }}
                    onClick={() => {
                      if (!card.faceUp) return;
                      if (selection && !(selection.from.type === 'tableau' && selection.from.col === col)
                        && index === pile.length - 1) { tryMove({ type: 'tableau', col }); return; }
                      tapCard({ type: 'tableau', col, index }, pile.slice(index).map(c => c.id));
                    }} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <p className="damas-status" role="status">{message}</p>
        <div className="dom-actions">
          <button className="secondary" onClick={undo} disabled={history.current.length === 0}><Undo2 size={16} /> Desfazer</button>
          <span className="vinteum-chips">{state.moves} movimentos</span>
          <button className="primary" onClick={newGame}><RotateCcw size={16} /> Novo jogo</button>
        </div>
        <p className="damas-rules">Colunas alternam vermelho e preto em ordem decrescente; coluna vazia só recebe rei. Fundações sobem do ás ao rei por naipe. Toque no monte para virar carta; quando ele acabar, toque de novo para reciclar o descarte.</p>
      </div>
    </section>
  );
}
