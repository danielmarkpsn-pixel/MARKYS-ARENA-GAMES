import { useCallback, useEffect, useState } from 'react';
import { Coins, Search, ShieldCheck, Users } from 'lucide-react';
import { Avatar } from './Perfil';

type Resumo = {
  totalContas: number;
  cadastrosHoje: number;
  cadastros7Dias: number;
  cadastros30Dias: number;
  sessoesAtivas: number;
  coinsEmCirculacao: number;
};

type AdminUsuario = {
  id: string;
  apelido: string;
  email: string;
  criadoEm: string;
  coins: number;
  avatarId: string;
  frameId: string | null;
  isAdmin: boolean;
  ultimaSessao: string | null;
};

const PAGE_SIZE = 50;

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Manaus',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(date);
}

export default function AdminPanel() {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [usuarios, setUsuarios] = useState<AdminUsuario[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (q: string, off: number) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(off) });
      if (q) params.set('q', q);
      const [resumoRes, usuariosRes] = await Promise.all([
        fetch('/api/admin/resumo'),
        fetch(`/api/admin/usuarios?${params.toString()}`),
      ]);
      if (!resumoRes.ok || !usuariosRes.ok) {
        setError('Não foi possível carregar o painel. Tente de novo.');
        return;
      }
      const resumoData = await resumoRes.json();
      const usuariosData = await usuariosRes.json();
      setResumo(resumoData.resumo as Resumo);
      setUsuarios((usuariosData.usuarios || []) as AdminUsuario[]);
      setTotal(Number(usuariosData.total) || 0);
    } catch {
      setError('Não foi possível carregar o painel. Tente de novo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(appliedQuery, offset); }, [load, appliedQuery, offset]);

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    setOffset(0);
    setAppliedQuery(query.trim());
  };

  const cards: { label: string; value: number }[] = resumo ? [
    { label: 'Contas', value: resumo.totalContas },
    { label: 'Cadastros hoje', value: resumo.cadastrosHoje },
    { label: 'Últimos 7 dias', value: resumo.cadastros7Dias },
    { label: 'Últimos 30 dias', value: resumo.cadastros30Dias },
    { label: 'Sessões ativas', value: resumo.sessoesAtivas },
    { label: 'Coins em circulação', value: resumo.coinsEmCirculacao },
  ] : [];

  return (
    <section className="admin-panel">
      <p className="admin-note">
        <ShieldCheck size={16} /> Só você vê esta tela. Números reais do banco de contas —
        sem métrica inventada.
      </p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <div className="admin-cards">
        {cards.map((card) => (
          <article className="admin-card" key={card.label}>
            <strong>{card.value.toLocaleString('pt-BR')}</strong>
            <span>{card.label}</span>
          </article>
        ))}
        {!resumo && !error && <p className="empty">Carregando…</p>}
      </div>

      <form className="admin-search" onSubmit={search}>
        <label>
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por apelido ou e-mail…"
            aria-label="Buscar contas por apelido ou e-mail"
          />
        </label>
        <button className="secondary" type="submit">Buscar</button>
      </form>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Apelido</th><th>E-mail</th><th>Cadastro</th>
              <th>Coins</th><th>Avatar / moldura</th><th>Última sessão</th><th>Admin</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id}>
                <td><b>{u.apelido}</b></td>
                <td>{u.email}</td>
                <td>{formatDate(u.criadoEm)}</td>
                <td><Coins size={14} /> {u.coins.toLocaleString('pt-BR')}</td>
                <td><span className="admin-avatar"><Avatar nickname={u.apelido} avatarId={u.avatarId} frameId={u.frameId} size="sm" /> {u.avatarId}{u.frameId ? ` · ${u.frameId}` : ''}</span></td>
                <td>{formatDate(u.ultimaSessao)}</td>
                <td>{u.isAdmin ? 'Sim' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && usuarios.length === 0 && (
          <p className="empty"><Users size={16} /> Nenhuma conta encontrada.</p>
        )}
      </div>

      <div className="admin-pager">
        <span>
          {total === 0 ? '0 contas' : `${offset + 1}–${Math.min(offset + usuarios.length, total)} de ${total.toLocaleString('pt-BR')}`}
        </span>
        <button
          className="secondary" type="button" disabled={loading || offset === 0}
          onClick={() => setOffset((v) => Math.max(0, v - PAGE_SIZE))}
        >Anterior</button>
        <button
          className="secondary" type="button" disabled={loading || offset + PAGE_SIZE >= total}
          onClick={() => setOffset((v) => v + PAGE_SIZE)}
        >Próxima</button>
      </div>
    </section>
  );
}
