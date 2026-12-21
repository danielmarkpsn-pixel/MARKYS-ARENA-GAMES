import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Avatar } from './Perfil';
import { ONLINE_GAMES, ONLINE_GAME_NAMES, onlineApi } from './online';

// Ranking: os melhores, geral ou por jogo. Pontos das partidas online
// encerradas (vitória 100, empate 40, derrota 10 — provisórios).
type Row = {
  position: number; id: string; nickname: string; avatarId: string; avatarCustom?: boolean; avatarVersion?: string | null;
  points: number; wins: number; draws: number;
  losses: number; matches: number;
};

export default function Ranking() {
  const [game, setGame] = useState('geral');
  const [top, setTop] = useState<Row[] | null>(null);
  const [me, setMe] = useState<Row | null>(null);

  useEffect(() => {
    let alive = true;
    setTop(null);
    onlineApi(`/api/ranking?game=${game}`)
      .then((data) => { if (alive) { setTop(data.top as Row[]); setMe(data.me as Row | null); } })
      .catch(() => { if (alive) { setTop([]); setMe(null); } });
    return () => { alive = false; };
  }, [game]);

  const row = (r: Row, highlight = false) => (
    <div className={highlight ? 'amigo-row ranking-me' : 'amigo-row'} key={r.id}>
      <span className="ranking-pos">{r.position}º</span>
      <Avatar nickname={r.nickname} avatarId={r.avatarId} size="md" userId={r.id} avatarCustom={r.avatarCustom} avatarVersion={r.avatarVersion} />
      <div className="amigo-id">
        <b>{r.nickname}{highlight ? ' (você)' : ''}</b>
        <small>{r.wins}V · {r.draws}E · {r.losses}D</small>
      </div>
      <b className="ranking-points">{r.points} pts</b>
    </div>
  );

  return (
    <div className="perfil amigos">
      <section className="perfil-block">
        <div className="amigo-search">
          <select aria-label="Filtrar ranking por jogo" value={game}
            onChange={(e) => setGame(e.target.value)}>
            <option value="geral">Geral</option>
            {ONLINE_GAMES.map((id) => (
              <option key={id} value={id}>{ONLINE_GAME_NAMES[id]}</option>
            ))}
          </select>
        </div>
        {top === null && <p>Carregando…</p>}
        {top !== null && top.length === 0 && (
          <p><Trophy size={16} /> Nenhuma partida registrada ainda.</p>
        )}
        {top?.map((r) => row(r, me?.id === r.id))}
        {me && top !== null && !top.some((r) => r.id === me.id) && row(me, true)}
      </section>
    </div>
  );
}
