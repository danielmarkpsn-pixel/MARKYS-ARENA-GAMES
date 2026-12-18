import { useState } from 'react';
import { Backpack, Check, Coins, LayoutDashboard, LockKeyhole, LogOut, Swords } from 'lucide-react';
import type { ArenaUser } from './AuthModal';

// Avatares e molduras grátis: todo jogador já possui. A lista espelha a
// validação do servidor (worker/auth.js) — id fora dela é recusado lá.
export const AVATARS = [
  { id: 'padrao', name: 'Inicial' },
  { id: 'leao', name: 'Leão' },
  { id: 'lobo', name: 'Lobo' },
  { id: 'aguia', name: 'Águia' },
  { id: 'dragao', name: 'Dragão' },
  { id: 'raposa', name: 'Raposa' },
  { id: 'coruja', name: 'Coruja' },
  { id: 'tigre', name: 'Tigre' },
  { id: 'touro', name: 'Touro' },
] as const;
// Grátis é infantil e colorido; dourado é premium, da loja (em construção).
export const FRAMES = [
  { id: null, name: 'Sem moldura' },
  { id: 'azul', name: 'Azul' },
  { id: 'verde', name: 'Verde' },
  { id: 'rosa', name: 'Rosa' },
] as const;
// Ids antigos das molduras grátis, de antes da correção de dan.
const LEGACY_FRAMES: Record<string, string> = { classica: 'azul', dupla: 'verde', prata: 'rosa' };
export const normalizeFrameId = (frameId: string | null) =>
  frameId ? (LEGACY_FRAMES[frameId] ?? frameId) : null;

export function Avatar({ nickname, avatarId, frameId, size = 'md' }: {
  nickname: string; avatarId: string; frameId: string | null; size?: 'sm' | 'md' | 'lg';
}) {
  const known = AVATARS.some((a) => a.id === avatarId) && avatarId !== 'padrao';
  return (
    <span className={`avatar-frame frame-${normalizeFrameId(frameId) ?? 'nenhuma'} avatar-${size}`} aria-hidden="true">
      {known
        ? <img src={`/avatares/${avatarId}.webp`} alt="" loading="lazy" />
        : <span className="avatar-initial-fill">{nickname.trim().charAt(0).toUpperCase()}</span>}
    </span>
  );
}

type Props = {
  user: ArenaUser;
  mode: 'perfil' | 'inventario';
  onUserChange: (user: ArenaUser) => void;
  onLogout: () => void;
  notify: (message: string) => void;
  onOpenAdmin?: () => void;
};

export default function Perfil({ user, mode, onUserChange, onLogout, notify, onOpenAdmin }: Props) {
  const [nickname, setNickname] = useState(user.nickname);
  const [bio, setBio] = useState(user.bio ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (patch: Record<string, unknown>, success: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/perfil', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.user) {
        setError(data.error || 'Não foi possível salvar. Tente de novo.');
        return false;
      }
      onUserChange(data.user as ArenaUser);
      notify(success);
      return true;
    } catch {
      setError('Sem conexão com a Arena. Confira sua internet e tente de novo.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const memberSince = user.createdAt
    ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Manaus' })
      .format(new Date(user.createdAt))
    : null;

  const avatarGrid = (
    <div className="perfil-grid" role="listbox" aria-label="Escolher avatar">
      {AVATARS.map((avatar) => (
        <button key={avatar.id} type="button" role="option" aria-selected={user.avatarId === avatar.id}
          className={user.avatarId === avatar.id ? 'perfil-item equipped' : 'perfil-item'}
          disabled={busy || user.avatarId === avatar.id}
          onClick={() => void save({ avatarId: avatar.id }, `Avatar ${avatar.name} equipado!`)}>
          <Avatar nickname={user.nickname} avatarId={avatar.id} frameId={user.frameId} size="md" />
          <span>{avatar.name}</span>
          {user.avatarId === avatar.id && <small><Check size={13} /> Equipado</small>}
        </button>
      ))}
    </div>
  );

  const frameGrid = (
    <div className="perfil-grid" role="listbox" aria-label="Escolher moldura">
      {FRAMES.map((frame) => (
        <button key={frame.id ?? 'nenhuma'} type="button" role="option" aria-selected={normalizeFrameId(user.frameId) === frame.id}
          className={normalizeFrameId(user.frameId) === frame.id ? 'perfil-item equipped' : 'perfil-item'}
          disabled={busy || normalizeFrameId(user.frameId) === frame.id}
          onClick={() => void save({ frameId: frame.id }, frame.id ? `Moldura ${frame.name} equipada!` : 'Moldura removida.')}>
          <Avatar nickname={user.nickname} avatarId={user.avatarId} frameId={frame.id} size="md" />
          <span>{frame.name}</span>
          {normalizeFrameId(user.frameId) === frame.id && <small><Check size={13} /> Equipada</small>}
        </button>
      ))}
    </div>
  );

  const inventorySections = (<>
        <section className="perfil-block">
          <h3><Backpack size={18} /> Meu inventário — avatares</h3>
          <p>Os 9 avatares grátis já são seus — bem infantis e engraçados. Toque para equipar.</p>
          {avatarGrid}
        </section>
        <section className="perfil-block">
          <h3>Meu inventário — molduras</h3>
          <p>Molduras grátis coloridas. Toque para equipar.</p>
          {frameGrid}
        </section>
        <section className="perfil-block">
          <h3>Premium e temas dos jogos</h3>
          <p><LockKeyhole size={15} /> Em construção. Avatares e molduras dourados serão itens premium da loja; quando ela abrir, o que você comprar fica aqui, ligado à sua conta — só visual, sem vantagem.</p>
        </section>
      </>);
  if (mode === 'inventario') {
    return (
      <div className="perfil">
        {inventorySections}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="perfil">
      <section className="perfil-head">
        <Avatar nickname={user.nickname} avatarId={user.avatarId} frameId={user.frameId} size="lg" />
        <div className="perfil-id">
          <h3>{user.nickname}</h3>
          <p className="perfil-title"><Swords size={15} /> Lutador</p>
          {user.bio && <p className="perfil-bio">“{user.bio}”</p>}
          <p>{user.email}</p>
          {memberSince && <p>Membro desde {memberSince}</p>}
          <p><Coins size={15} /> {user.coins} MARKYS COINS</p>
          <p className="perfil-note">Lutador é o título inicial de todo jogador. Pontuação, títulos maiores e ranking chegam no passo do ranking.</p>
        </div>
        <button className="secondary" onClick={onLogout}><LogOut size={16} /> Sair</button>
      </section>

      {user.isAdmin && onOpenAdmin && (
        <section className="perfil-block perfil-admin">
          <h3><LayoutDashboard size={18} /> Painel admin</h3>
          <p>Você é o administrador da Arena: contas, cadastros, sessões e MARKYS COINS em circulação.</p>
          <button className="primary" onClick={onOpenAdmin}>Abrir o painel admin</button>
        </section>
      )}

      {inventorySections}

      <section className="perfil-block">
        <h3>Apelido e bio</h3>
        <form className="auth-form perfil-form" onSubmit={(event) => {
          event.preventDefault();
          void save({ nickname: nickname.trim(), bio: bio.trim() }, 'Perfil salvo!');
        }}>
          <label>
            Apelido na Arena
            <input value={nickname} onChange={(e) => setNickname(e.target.value)}
              minLength={3} maxLength={20} required autoComplete="nickname" />
          </label>
          <label>
            Bio curta <small>({bio.length}/80)</small>
            <input value={bio} onChange={(e) => setBio(e.target.value)} maxLength={80}
              placeholder="Ex.: Rei da sinuca de Manaus" />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="primary auth-submit" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar perfil'}
          </button>
        </form>
      </section>
    </div>
  );
}
