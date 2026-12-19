import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flag, LogOut, RotateCcw, Swords } from 'lucide-react';
import GameHud from './games/GameHud';
import { Avatar } from './Perfil';
import Chat from './Chat';
import {
  ONLINE_GAME_NAMES, onlineApi, presenceLabel,
  type MatchDetail, type OnlinePlayer,
} from './online';
import VelhaOnline from './online/VelhaOnline';
import DamasOnline from './online/DamasOnline';
import XadrezOnline from './online/XadrezOnline';
import DominoOnline from './online/DominoOnline';
import NavalOnline from './online/NavalOnline';
import VinteUmOnline from './online/VinteUmOnline';
import SinucaOnline from './online/SinucaOnline';
import SnakeOnline from './online/SnakeOnline';
import TetrisOnline from './online/TetrisOnline';
import GalagaOnline from './online/GalagaOnline';

// Sala online genérica dos 10 clássicos: casca comum (jogadores, presença,
// revanche, desistir, reconectar) + tabuleiro/campo de cada jogo.
// Estado vem do servidor por polling de ~1,5s (sem socket fingido); a
// jogada só é mandada, quem valida e grava é o servidor. Voltar é só
// navegação — a partida continua ativa e dá pra reconectar por Amigos.

const POLL_MS = 1500;
const BOARDS: Record<string, React.ComponentType<{
  match: MatchDetail; onMove: (move: unknown) => Promise<void>; busy: boolean;
}>> = {
  velha: VelhaOnline, damas: DamasOnline, xadrez: XadrezOnline,
  domino: DominoOnline, naval: NavalOnline, vinteum: VinteUmOnline,
  sinuca: SinucaOnline, snake: SnakeOnline, tetris: TetrisOnline,
  galaga: GalagaOnline,
};

type Props = {
  matchId: string;
  onBack: () => void;
  notify: (message: string) => void;
};

export default function OnlineRoom({ matchId, onBack, notify }: Props) {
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

  const act = async (path: string, body: unknown, success?: string, silent = false) => {
    setBusy(true);
    try {
      const data = await onlineApi(`/api/online/partidas/${matchId}/${path}`, body);
      if (alive.current) setMatch(data.match as MatchDetail);
      if (success) notify(success);
      return data.match as MatchDetail;
    } catch (e) {
      if (!silent) notify(e instanceof Error ? e.message : 'Não foi possível concluir.');
      if (!silent) void load();
      return null;
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  if (!match) {
    return (
      <section className="damas velha online-sala game-screen">
        <GameHud title="Sala online" onBack={onBack}>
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
          <Avatar nickname={player.nickname} avatarId={player.avatarId} size="md" userId={player.id} avatarCustom={player.avatarCustom} avatarVersion={player.avatarVersion} />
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

  const myRematch = match.rematch[match.mySide];
  const opponentRematch = match.rematch[opponentSide];

  return (
    <section className="damas velha online-sala game-screen">
      <GameHud title={`${ONLINE_GAME_NAMES[match.game] ?? 'Arena'} online`} onBack={onBack}>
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

        {(() => {
          const Board = BOARDS[match.game] ?? VelhaOnline;
          return <Board match={match} busy={busy}
            onMove={async (move: unknown) => {
              const done = await act('jogada', { move }, undefined,
                ['snake', 'tetris', 'galaga'].includes(match.game));
              if (!done) throw new Error('Jogada recusada.');
            }} />;
        })()}

        {error && <p className="online-message" role="alert">{error} Tentando reconectar…</p>}
        {match.status === 'waiting' && (
          <p className="online-message">
            A partida começa quando{' '}
            {opponent.nickname} entrar — ele foi chamado no badge de Amigos.
          </p>
        )}
        {over && match.result !== 'cancelled' && (
          <p className="online-message">
            {myRematch && !opponentRematch
              ? `Revanche pedida. Aguardando ${opponent.nickname} aceitar…`
              : opponentRematch && !myRematch
                ? `${opponent.nickname} pediu revanche. Aceitar troca os lados: quem era O abre a nova rodada.`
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
        <Chat endpoint={`/api/chat/sala/${matchId}`}
          title={`Chat da sala com ${opponent.nickname}`} notify={notify} />
        {!over && (
          <p className="online-note">
            Voltar não encerra a partida: ela fica em Amigos, em partidas ativas, pra você reconectar.
          </p>
        )}
      </div>
    </section>
  );
}
