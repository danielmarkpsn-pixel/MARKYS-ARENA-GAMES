import { useState } from 'react';
import { Coins, LogOut, Swords } from 'lucide-react';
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
// Molduras comuns: somente cores, quadradas. Pagas (loja) têm detalhes.
export const FRAMES = [
  { id: null, name: 'Sem moldura' },
  { id: 'azul', name: 'Azul' },
  { id: 'verde', name: 'Verde' },
  { id: 'rosa', name: 'Rosa' },
  { id: 'vermelho', name: 'Vermelho' },
  { id: 'amarelo', name: 'Amarelo' },
  { id: 'roxo', name: 'Roxo' },
  { id: 'branco', name: 'Branco' },
] as const;
// Ids antigos das molduras grátis, de antes da correção de dan.
const LEGACY_FRAMES: Record<string, string> = { classica: 'azul', dupla: 'verde', prata: 'rosa' };
export const normalizeFrameId = (frameId: string | null) =>
  frameId ? (LEGACY_FRAMES[frameId] ?? frameId) : null;

// Avatares premium da loja (imagem própria); grátis moram em /avatares.
export const PREMIUM_AVATAR_IMAGES: Record<string, string> = {
  'dragao-real': '/capas/dragao.webp',
  galaga: '/capas/galaga.webp',
  ninja: '/capas/ninja.webp',
};
export function Avatar({ nickname, avatarId, frameId, size = 'md' }: {
  nickname: string; avatarId: string; frameId: string | null; size?: 'sm' | 'md' | 'lg';
}) {
  const premium = PREMIUM_AVATAR_IMAGES[avatarId];
  const known = AVATARS.some((a) => a.id === avatarId) && avatarId !== 'padrao';
  return (
    <span className={`avatar-frame frame-${normalizeFrameId(frameId) ?? 'nenhuma'} avatar-${size}`} aria-hidden="true">
      {premium
        ? <img src={premium} alt="" loading="lazy" />
        : known
          ? <img src={`/avatares/${avatarId}.webp`} alt="" loading="lazy" />
          : <span className="avatar-initial-fill">{nickname.trim().charAt(0).toUpperCase()}</span>}
    </span>
  );
}

type Props = {
  user: ArenaUser;
  onUserChange: (user: ArenaUser) => void;
  onLogout: () => void;
  notify: (message: string) => void;
};

// Meu perfil: só dados + apelido/bio. Inventário e painel têm telas próprias.
export default function Perfil({ user, onUserChange, onLogout, notify }: Props) {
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
        </div>
        <button className="secondary" onClick={onLogout}><LogOut size={16} /> Sair</button>
      </section>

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
