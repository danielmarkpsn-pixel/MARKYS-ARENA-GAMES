import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flag, LogOut, RotateCcw, Swords } from 'lucide-react';
import GameHud from './games/GameHud';
import { Avatar } from './Perfil';
import {
  onlineApi, presenceLabel, type MatchDetail, type OnlinePlayer,
} from './online';

// Sala online do Jogo da Velha: tabuleiro grande e limpo, só o essencial.
// Estado vem do servidor por polling de ~1,5s (sem socket fingido); a
// jogada só é mandada, quem valida e grava é o servidor. Voltar é só
// navegação — a partida continua ativa e dá pra reconectar por Amigos.

const POLL_MS = 1500;

type Props = {
  matchId: string;
  onBack: () => void;
  notify: (message: string) => void;
};

export default function OnlineVelha({ matchId, onBack, notify }: Props) {
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await onlineApi(`/api/online/partidas/${matchId}`);
      if (alive.current) { setMatch(data.match as MatchDetail); setError(''); }
    } catch (e) {
      if (alive.current) {
        setError(e instanceof Error ? e.message : 'Não foi possível carregar a sala.');
      }
    }
  }, [matchId]);

  useEffect(() => {
    alive.current = true;
    // Entrar marca presença na sala; os dois dentro, a partida começa.
    // Voltar pra uma partida ativa é este mesmo caminho (reconectar).
    onlineApi(`/api/online/partidas/${matchId}/entrar`, {})
      .then((data) => { if (alive.current) setMatch(data.match as MatchDetail); })
      .catch(() => { void load(); });
    const timer = window.setInterval(() => { void load(); }, POLL_MS);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, [matchId, load]);

  const act = async (path: string, body: unknown, success?: string) => {
    setBusy(true);
    try {
      const data = await onlineApi(`/api/online/partidas/${matchId}/${path}`, body);
      if (alive.current) setMatch(data.match as MatchDetail);
      if (success) notify(success);
      return data.match as MatchDetail;
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível concluir.');
      void load();
      return null;
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  if (!match) {
    return (
      <section className="damas velha online-sala game-screen">
        <GameHud title="Jogo da Velha online" onBack={onBack}>
          <span className="hud-status" role="status">
            {error || 'Entrando na sala…'}
          </span>
        </GameHud>
        <div className="damas-table velha-table online-table">
          <p className="online-message">
            {error
              ? 'A sala não carregou. Confira sua conexão ou volte e entre de novo por Amigos, em partidas ativas.'
              : 'Conectando com a sala da partida…'}
          </p>
          <div className="online-actions">
            <button className="primary" onClick={() => void load()}>Tentar de novo</button>
            <button className="secondary" onClick={onBack}><ArrowLeft size={16} /> Voltar</button>
          </div>
        </div>
      </section>
    );
  }

  const me = match.players[match.mySide];
  const opponentSide = match.mySide === 'x' ? 'o' : 'x';
  const opponent = match.players[opponentSide];
  const over = match.status === 'finished';
  const iWon = match.winnerId === me.id;
  const status = match.status === 'waiting'
    ? `Aguardando ${opponent.nickname} entrar na sala…`
    : match.status === 'playing'
      ? (match.myTurn ? 'Sua vez' : `Vez de ${opponent.nickname}`)
      : match.result === 'draw' ? 'Empate'
        : match.result === 'cancelled' ? 'Partida cancelada'
          : iWon
            ? (match.result === 'resigned' || match.result === 'left'
              ? `${opponent.nickname} desistiu — você venceu` : 'Você venceu')
            : (match.result === 'resigned' || match.result === 'left'
              ? 'Você desistiu' : `${opponent.nickname} venceu`);

  const playerCard = (player: OnlinePlayer, side: 'x' | 'o') => {
    const isTurn = match.status === 'playing' && match.turn === side;
    const isWinner = over && match.winnerSide === side;
    return (
      <div className={`online-player${isTurn ? ' turn' : ''}${isWinner ? ' winner' : ''}`}>
        <span className="amigo-avatar">
          <Avatar nickname={player.nickname} avatarId={player.avatarId}
            frameId={player.frameId} size="md" />
          <i className={player.online ? 'presence-dot on' : 'presence-dot'} aria-hidden="true" />
        </span>
        <div className="online-player-id">
          <b>{player.nickname}{side === match.mySide ? ' (você)' : ''}</b>
          <small>
            <span className={`online-mark ${side}`}>{side.toUpperCase()}</span>
            {' · '}{presenceLabel(player)}
            {isTurn ? ' · jogando agora' : ''}
          </small>
        </div>
      </div>
    );
  };

  const canPlay = match.status === 'playing' && match.myTurn && !busy;
  const myRematch = match.rematch[match.mySide];
  const opponentRematch = match.rematch[opponentSide];

  return (
    <section className="damas velha online-sala game-screen">
      <GameHud title="Jogo da Velha online" onBack={onBack}>
        <span className={`hud-status${over ? ' winner' : ''}`} role="status">{status}</span>
        <span className="hud-score" title="Rodada da sala">
          <small>Rodada</small> {match.round}
        </span>
      </GameHud>

      <div className="damas-table velha-table online-table">
        <div className="online-players">
          {playerCard(match.players.x, 'x')}
          <span className="online-vs" aria-hidden="true"><Swords size={18} /></span>
          {playerCard(match.players.o, 'o')}
        </div>

        <div className="velha-board" role="grid" aria-label="Tabuleiro do jogo da velha online">
          {match.state.board.map((cell, i) => (
            <button key={i} role="gridcell"
              className={`velha-cell${match.state.line?.includes(i) ? ' win' : ''}`}
              onClick={() => void act('jogada', { move: { cell: i } })}
              disabled={!canPlay || !!cell}
              aria-label={`Casa ${i + 1}${cell ? `, ${cell}` : ', vazia'}`}>
              {cell === 'X' && <svg viewBox="0 0 60 60" className="velha-mark x" aria-hidden="true"><path d="M14 14 L46 46 M46 14 L14 46" /></svg>}
              {cell === 'O' && <svg viewBox="0 0 60 60" className="velha-mark o" aria-hidden="true"><circle cx="30" cy="30" r="17" /></svg>}
            </button>
          ))}
        </div>

        {error && <p className="online-message" role="alert">{error} Tentando reconectar…</p>}
        {match.status === 'waiting' && (
          <p className="online-message">
            Você é o {match.mySide.toUpperCase()}. A partida começa quando{' '}
            {opponent.nickname} entrar — ele foi chamado no badge de Amigos.
          </p>
        )}
        {over && match.result !== 'cancelled' && (
          <p className="online-message">
            {myRematch && !opponentRematch
              ? `Revanche pedida. Aguardando ${opponent.nickname} aceitar…`
              : opponentRematch && !myRematch
                ? `${opponent.nickname} pediu revanche. Aceitar troca os lados: quem era O abre de X.`
                : 'Revanche só começa com os dois aceitando, trocando os lados.'}
          </p>
        )}

        <div className="online-actions">
          {over && match.result !== 'cancelled' && (
            <button className="primary" disabled={busy || myRematch}
              onClick={() => void act('revanche', {},
                opponentRematch ? 'Revanche aceita! Lados trocados.' : 'Revanche pedida!')}>
              <RotateCcw size={16} />
              {myRematch ? 'Revanche pedida' : opponentRematch ? 'Aceitar revanche' : 'Pedir revanche'}
            </button>
          )}
          {match.status === 'playing' && (
            <button className="secondary" disabled={busy}
              onClick={() => {
                if (window.confirm(`Desistir da partida contra ${opponent.nickname}?`)) {
                  void act('desistir', {}, 'Você desistiu da partida.');
                }
              }}>
              <Flag size={16} /> Desistir
            </button>
          )}
          {match.status === 'waiting' && (
            <button className="secondary" disabled={busy}
              onClick={() => void act('sair', {}, 'Partida cancelada.')}>
              <LogOut size={16} /> Cancelar partida
            </button>
          )}
          {over && (
            <button className="secondary" disabled={busy}
              onClick={() => void act('sair', {}).then((done) => { if (done) onBack(); })}>
              <LogOut size={16} /> Sair da sala
            </button>
          )}
          <button className="secondary" onClick={onBack}>
            <ArrowLeft size={16} /> Voltar
          </button>
        </div>
        {!over && (
          <p className="online-note">
            Voltar não encerra a partida: ela fica em Amigos, em partidas ativas, pra você reconectar.
          </p>
        )}
      </div>
    </section>
  );
}
