import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Swords, X } from 'lucide-react';
import { Avatar } from './Perfil';
import {
  ONLINE_GAMES, ONLINE_GAME_NAMES, matchStatusLabel, onlineApi,
  type MatchSummary,
} from './online';

// Arena Online: salas abertas + criar sala. Sala pública aceita qualquer
// jogador logado, amigo ou não. Sem texto jogado na tela.
type Room = {
  id: string; game: string; status: string; mine: boolean;
  host: { id: string; nickname: string; avatarId: string; avatarCustom?: boolean; avatarVersion?: string | null; online: boolean };
  matchId: string | null; createdAt: string;
};

type Props = {
  notify: (message: string) => void;
  onOpenMatch: (matchId: string) => void;
};

export default function ArenaOnline({ notify, onOpenMatch }: Props) {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [active, setActive] = useState<MatchSummary[]>([]);
  const [game, setGame] = useState<string>('velha');
  const [busy, setBusy] = useState(false);
  const opened = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [salas, partidas] = await Promise.all([
        onlineApi('/api/online/salas'),
        onlineApi('/api/online/partidas'),
      ]);
      const list = (salas.rooms ?? []) as Room[];
      setRooms(list);
      setActive((partidas.matches ?? []) as MatchSummary[]);
      const started = list.find((r) => r.mine && r.matchId);
      if (started?.matchId && opened.current !== started.matchId) {
        opened.current = started.matchId;
        notify('Um jogador entrou na sua sala!');
        onOpenMatch(started.matchId);
      }
    } catch (e) {
      setRooms([]);
      notify(e instanceof Error ? e.message : 'Não foi possível carregar as salas.');
    }
  }, [notify, onOpenMatch]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally { setBusy(false); }
  };

  const myRoom = rooms?.find((r) => r.mine && r.status === 'open');
  const openRooms = (rooms ?? []).filter((r) => r.status === 'open' && !r.mine);

  return (
    <div className="perfil amigos">
      <section className="perfil-block">
        <h3><Plus size={20} /> Criar sala</h3>
        {myRoom ? (
          <div className="amigo-row">
            <div className="amigo-id">
              <b>{ONLINE_GAME_NAMES[myRoom.game] ?? myRoom.game}</b>
              <small>Aguardando jogador…</small>
            </div>
            <div className="amigo-actions">
              <button className="secondary" disabled={busy} onClick={() => void act(async () => {
                await onlineApi(`/api/online/salas/${myRoom.id}/fechar`, {});
                await load();
              })}><X size={16} /> Fechar sala</button>
            </div>
          </div>
        ) : (
          <div className="amigo-search">
            <select aria-label="Jogo da sala" value={game} onChange={(e) => setGame(e.target.value)}>
              {ONLINE_GAMES.map((id) => (
                <option key={id} value={id}>{ONLINE_GAME_NAMES[id]}</option>
              ))}
            </select>
            <button className="primary" disabled={busy} onClick={() => void act(async () => {
              await onlineApi('/api/online/salas', { game });
              notify('Sala criada! Aguardando jogador.');
              await load();
            })}><Plus size={16} /> Criar sala</button>
          </div>
        )}
      </section>

      <section className="perfil-block">
        <h3><Swords size={20} /> Salas disponíveis</h3>
        {rooms === null && <p>Carregando…</p>}
        {rooms !== null && openRooms.length === 0 && <p>Nenhuma sala aberta agora.</p>}
        {openRooms.map((room) => (
          <div className="amigo-row" key={room.id}>
            <span className="amigo-avatar">
              <Avatar nickname={room.host.nickname} avatarId={room.host.avatarId} size="md" userId={room.host.id} avatarCustom={room.host.avatarCustom} avatarVersion={room.host.avatarVersion} />
              <i className={room.host.online ? 'presence-dot on' : 'presence-dot'} aria-hidden="true" />
            </span>
            <div className="amigo-id">
              <b>{ONLINE_GAME_NAMES[room.game] ?? room.game}</b>
              <small>{room.host.nickname}</small>
            </div>
            <div className="amigo-actions">
              <button className="primary" disabled={busy} onClick={() => void act(async () => {
                const data = await onlineApi(`/api/online/salas/${room.id}/entrar`, {});
                onOpenMatch(data.matchId as string);
              })}><Swords size={16} /> Entrar</button>
            </div>
          </div>
        ))}
      </section>

      {active.length > 0 && (
        <section className="perfil-block">
          <h3><Swords size={20} /> Minhas partidas</h3>
          {active.map((match) => (
            <div className="amigo-row" key={match.id}>
              <Avatar nickname={match.opponent.nickname} avatarId={match.opponent.avatarId} size="md" userId={match.opponent.id} avatarCustom={match.opponent.avatarCustom} avatarVersion={match.opponent.avatarVersion} />
              <div className="amigo-id">
                <b>{ONLINE_GAME_NAMES[match.game] ?? match.game} contra {match.opponent.nickname}</b>
                <small>{matchStatusLabel(match)}</small>
              </div>
              <div className="amigo-actions">
                <button className="primary" onClick={() => onOpenMatch(match.id)}>Entrar</button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
