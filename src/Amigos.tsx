import { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Gamepad2, Search, Share2, Swords, Trophy, UserPlus, Users, X } from 'lucide-react';
import type { ArenaUser } from './AuthModal';
import { Avatar } from './Perfil';
import { isOnlineGame, matchStatusLabel, type MatchSummary } from './online';

// Amigos e convites. Letras honestas: convite de Jogo da Velha aceito cria
// a sala online entre os dois (Arena Online passo 1); nos outros jogos o
// online ainda está em construção e aceitar abre o jogo solo.
// Compartilhar vitórias vem no passo de ranking.
// Presença: online = heartbeat nos últimos 3 minutos, não é socket.

export const INVITE_GAMES = [
  { id: 'damas', name: 'Damas Arena' },
  { id: 'domino', name: 'Dominó' },
  { id: 'xadrez', name: 'Xadrez Real' },
  { id: 'velha', name: 'Jogo da Velha' },
  { id: 'vinteum', name: '21' },
  { id: 'sinuca', name: 'Sinuca' },
  { id: 'snake', name: 'Snake' },
  { id: 'tetris', name: 'Tetris' },
  { id: 'naval', name: 'Batalha Naval' },
  { id: 'galaga', name: 'Galaga' },
] as const;
const gameName = (id: string) => INVITE_GAMES.find((g) => g.id === id)?.name ?? id;

type Player = {
  id: string; nickname: string; avatarId: string; frameId: string | null;
  bio: string; online: boolean; lastSeenAt: string | null; relation?: string;
};
type Invite = { id: string; gameId: string; expiresAt: string; from?: Player; to?: Player };
type AmigosData = {
  friends: Player[]; incoming: Player[]; outgoing: Player[]; blocked: Player[];
  invites: Invite[]; sentInvites: Invite[]; activeMatches: MatchSummary[];
  counts: { requests: number; invites: number; matches: number; total: number };
};

function presenceLabel(player: { online: boolean; lastSeenAt: string | null }): string {
  if (player.online) return 'Online agora';
  if (!player.lastSeenAt) return 'Ainda não entrou';
  const minutes = Math.floor((Date.now() - Date.parse(player.lastSeenAt)) / 60000);
  if (minutes < 60) return `Visto há ${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Visto há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Visto ontem' : `Visto há ${days} dias`;
}

async function api(path: string, body?: unknown) {
  const response = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente de novo.');
  return data;
}

type Props = {
  user: ArenaUser;
  notify: (message: string) => void;
  onPlay: (gameId: string) => void;
  onOpenMatch: (matchId: string) => void;
  onCounts: (total: number) => void;
};

export default function Amigos({ user, notify, onPlay, onOpenMatch, onCounts }: Props) {
  const [data, setData] = useState<AmigosData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Player[] | null>(null);
  const [gameByFriend, setGameByFriend] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const fresh = await api('/api/amigos') as AmigosData;
      setData(fresh);
      onCounts(fresh.counts.total);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar.');
    }
  }, [onCounts]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await fn();
      notify(success);
      await load();
      if (results) await search();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    if (query.trim().length < 2) { notify('Busque por pelo menos 2 letras do apelido.'); return; }
    setBusy(true);
    try {
      const found = await api(`/api/amigos/buscar?q=${encodeURIComponent(query.trim())}`);
      setResults(found.players as Player[]);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Busca falhou.');
    } finally {
      setBusy(false);
    }
  };

  const playerRow = (player: Player, actions: React.ReactNode, showPresence = true) => (
    <div className="amigo-row" key={player.id}>
      <span className="amigo-avatar">
        <Avatar nickname={player.nickname} avatarId={player.avatarId} frameId={player.frameId} size="md" />
        {showPresence && <i className={player.online ? 'presence-dot on' : 'presence-dot'} aria-hidden="true" />}
      </span>
      <div className="amigo-id">
        <b>{player.nickname}</b>
        {player.bio && <small className="amigo-bio">{player.bio}</small>}
        {showPresence && <small className={player.online ? 'presence on' : 'presence'}>{presenceLabel(player)}</small>}
      </div>
      <div className="amigo-actions">{actions}</div>
    </div>
  );

  if (!data && !error) return <div className="state-card"><Users size={55} /><h3>Carregando amigos…</h3></div>;
  if (!data) return <div className="state-card"><Users size={55} /><h3>Amigos</h3><p>{error}</p><button className="primary" onClick={() => void load()}>Tentar de novo</button></div>;

  const acceptInvite = async (invite: Invite) => {
    setBusy(true);
    try {
      const res = await api('/api/amigos/convite/responder', { inviteId: invite.id, accept: true });
      if (res.online && res.matchId) {
        notify('Sala criada! Você joga de O contra ' + (invite.from?.nickname ?? 'seu amigo') + '.');
        onOpenMatch(res.matchId as string);
      } else {
        notify('Convite aceito! O online deste jogo está em construção, então o jogo abriu solo.');
        onPlay(res.gameId as string);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível aceitar o convite.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="perfil amigos">
      {data.activeMatches.length > 0 && (
        <section className="perfil-block">
          <h3><Swords size={20} /> Partidas ativas</h3>
          <p>Partida online entre amigos: volte pra sala quando quiser, ela fica salva aqui.</p>
          {data.activeMatches.map((match) => (
            <div className="amigo-row" key={match.id}>
              <span className="amigo-avatar">
                <Avatar nickname={match.opponent.nickname} avatarId={match.opponent.avatarId}
                  frameId={match.opponent.frameId} size="md" />
                <i className={match.opponent.online ? 'presence-dot on' : 'presence-dot'} aria-hidden="true" />
              </span>
              <div className="amigo-id">
                <b>{gameName(match.game)} contra {match.opponent.nickname}</b>
                <small>{matchStatusLabel(match)} · você é o {match.mySide.toUpperCase()}
                  {match.round > 1 ? ` · rodada ${match.round}` : ''}</small>
                <small className={match.opponent.online ? 'presence on' : 'presence'}>
                  {presenceLabel(match.opponent)}
                </small>
              </div>
              <div className="amigo-actions">
                <button className="primary" onClick={() => onOpenMatch(match.id)}>
                  <Swords size={16} /> Entrar na sala
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {data.invites.length > 0 && (
        <section className="perfil-block">
          <h3><Gamepad2 size={20} /> Convites pra jogar</h3>
          {data.invites.map((invite) => invite.from && (
            <div className="amigo-row" key={invite.id}>
              <Avatar nickname={invite.from.nickname} avatarId={invite.from.avatarId} frameId={invite.from.frameId} size="md" />
              <div className="amigo-id">
                <b>{invite.from.nickname}</b>
                <small>chamou você pra <b>{gameName(invite.gameId)}</b></small>
                <small className="presence">{isOnlineGame(invite.gameId)
                  ? 'Aceitar cria a sala online entre vocês: ele abre de X, você joga de O.'
                  : 'Online deste jogo em construção: aceitar abre o jogo solo por enquanto.'}</small>
              </div>
              <div className="amigo-actions">
                <button className="primary" disabled={busy} onClick={() => void acceptInvite(invite)}>
                  <Check size={16} /> {isOnlineGame(invite.gameId) ? 'Aceitar e entrar na sala' : 'Aceitar e jogar'}
                </button>
                <button className="secondary" disabled={busy} onClick={() => void act(
                  () => api('/api/amigos/convite/responder', { inviteId: invite.id, accept: false }),
                  'Convite recusado.')}>
                  <X size={16} /> Recusar
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {data.incoming.length > 0 && (
        <section className="perfil-block">
          <h3><UserPlus size={20} /> Pedidos de amizade</h3>
          {data.incoming.map((player) => playerRow(player, <>
            <button className="primary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/responder', { userId: player.id, accept: true }),
              `${player.nickname} agora é seu amigo!`)}>
              <Check size={16} /> Aceitar
            </button>
            <button className="secondary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/responder', { userId: player.id, accept: false }),
              'Pedido recusado.')}>
              <X size={16} /> Recusar
            </button>
          </>))}
        </section>
      )}

      <section className="perfil-block">
        <h3><Users size={20} /> Meus amigos ({data.friends.length})</h3>
        <p>Online = entrou nos últimos 3 minutos. A lista atualiza sozinha a cada minuto.</p>
        <p>Convite de <b>Jogo da Velha</b> cria partida online entre vocês. Nos outros jogos, o online ainda está em construção e aceitar abre o jogo solo.</p>
        {data.friends.length === 0 && (
          <p>Nenhum amigo ainda, {user.nickname}. Busque um jogador pelo apelido aqui embaixo e envie o pedido.</p>
        )}
        {data.friends.map((player) => playerRow(player, <>
          <select
            aria-label={`Jogo para convidar ${player.nickname}`}
            value={gameByFriend[player.id] ?? 'galaga'}
            onChange={(e) => setGameByFriend({ ...gameByFriend, [player.id]: e.target.value })}>
            {INVITE_GAMES.map((g) => (
              <option key={g.id} value={g.id}>{g.name}{isOnlineGame(g.id) ? ' (online)' : ''}</option>
            ))}
          </select>
          <button className="primary" disabled={busy} onClick={() => void act(
            () => api('/api/amigos/convite', { userId: player.id, gameId: gameByFriend[player.id] ?? 'galaga' }),
            isOnlineGame(gameByFriend[player.id] ?? 'galaga')
              ? `Convite enviado pra ${player.nickname}! Se ele aceitar, a sala online abre e você joga de X. Vale por 10 minutos.`
              : `Convite enviado pra ${player.nickname}! Vale por 10 minutos.`)}>
            <Gamepad2 size={16} /> Convidar
          </button>
          <button className="secondary" disabled={busy} title="Desfazer amizade" onClick={() => void act(
            () => api('/api/amigos/remover', { userId: player.id }),
            `Amizade com ${player.nickname} desfeita.`)}>
            Desfazer
          </button>
          <button className="secondary" disabled={busy} title="Bloquear jogador" onClick={() => void act(
            () => api('/api/amigos/bloquear', { userId: player.id }),
            `${player.nickname} bloqueado.`)}>
            <Ban size={16} />
          </button>
        </>))}
        {data.sentInvites.length > 0 && (
          <p>Convites aguardando resposta: {data.sentInvites.map((i) =>
            `${i.to?.nickname} (${gameName(i.gameId)}${isOnlineGame(i.gameId) ? ' online' : ''})`).join(', ')}.
            {data.sentInvites.some((i) => isOnlineGame(i.gameId))
              ? ' Quando o convite de Velha for aceito, a sala aparece em partidas ativas e o badge te chama.'
              : ''}</p>
        )}
      </section>

      <section className="perfil-block">
        <h3><Search size={20} /> Buscar jogador</h3>
        <div className="amigo-search">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void search(); }}
            placeholder="Apelido do jogador…"
            aria-label="Buscar jogador por apelido"
            maxLength={40}
          />
          <button className="primary" disabled={busy} onClick={() => void search()}>
            <Search size={16} /> Buscar
          </button>
        </div>
        {results !== null && results.length === 0 && <p>Nenhum jogador com esse apelido.</p>}
        <p>
          <button className="secondary" onClick={() => {
            const url = window.location.href;
            if (navigator.share) void navigator.share({ title: 'MARKYS ARENA GAMES', text: 'Jogue grátis na MARKYS ARENA GAMES!', url }).catch(() => {});
            else void navigator.clipboard?.writeText(url).then(() => notify('Link da Arena copiado!'));
          }}>
            <Share2 size={16} /> Compartilhar a Arena
          </button>
        </p>
        {results?.map((player) => playerRow(player, <>
          {player.relation === 'none' && (
            <button className="primary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/pedir', { userId: player.id }),
              `Pedido enviado pra ${player.nickname}!`)}>
              <UserPlus size={16} /> Adicionar
            </button>
          )}
          {player.relation === 'pending-outgoing' && <span className="amigo-tag">Pedido enviado</span>}
          {player.relation === 'pending-incoming' && (
            <button className="primary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/responder', { userId: player.id, accept: true }),
              `${player.nickname} agora é seu amigo!`)}>
              <Check size={16} /> Aceitar pedido
            </button>
          )}
          {player.relation === 'friends' && <span className="amigo-tag">Já é seu amigo</span>}
          {player.relation === 'blocked-by-me' && (
            <button className="secondary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/desbloquear', { userId: player.id }),
              `${player.nickname} desbloqueado.`)}>
              Desbloquear
            </button>
          )}
          {player.relation !== 'blocked-by-me' && (
            <button className="secondary" disabled={busy} title="Bloquear jogador" onClick={() => void act(
              () => api('/api/amigos/bloquear', { userId: player.id }),
              `${player.nickname} bloqueado.`)}>
              <Ban size={16} />
            </button>
          )}
        </>, player.relation === 'friends'))}
      </section>

      {data.outgoing.length > 0 && (
        <section className="perfil-block">
          <h3><UserPlus size={20} /> Pedidos enviados</h3>
          {data.outgoing.map((player) => playerRow(player, (
            <button className="secondary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/remover', { userId: player.id }),
              'Pedido cancelado.')}>
              Cancelar
            </button>
          ), false))}
        </section>
      )}

      {data.blocked.length > 0 && (
        <section className="perfil-block">
          <h3><Ban size={20} /> Bloqueados</h3>
          {data.blocked.map((player) => playerRow(player, (
            <button className="secondary" disabled={busy} onClick={() => void act(
              () => api('/api/amigos/desbloquear', { userId: player.id }),
              `${player.nickname} desbloqueado.`)}>
              Desbloquear
            </button>
          ), false))}
        </section>
      )}

      <section className="perfil-block">
        <h3><Trophy size={20} /> Compartilhar vitórias</h3>
        <p>Em construção: chega com o passo de ranking e pontos, quando suas vitórias passarem a valer pontos na Arena.</p>
      </section>
    </div>
  );
}
