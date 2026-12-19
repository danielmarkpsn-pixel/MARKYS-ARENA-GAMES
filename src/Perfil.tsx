import { useRef, useState } from 'react';
import { Camera, Check, LogOut, Swords, Trash2 } from 'lucide-react';
import type { ArenaUser } from './AuthModal';

// Avatares grátis pra todo mundo, na moldura dourada da casa, sem compra. A lista
// espelha a validação do servidor (worker/auth.js FREE_AVATARS) — id
// fora dela é recusado lá. Arte em public/avatares/<id>.webp.
export const AVATARS = [
  { id: 'leao', name: 'Leão' },
  { id: 'lobo', name: 'Lobo' },
  { id: 'aguia', name: 'Águia' },
  { id: 'dragao', name: 'Dragão' },
  { id: 'raposa', name: 'Raposa' },
  { id: 'coruja', name: 'Coruja' },
  { id: 'tigre', name: 'Tigre' },
  { id: 'touro', name: 'Touro' },
  { id: 'panda', name: 'Panda' },
  { id: 'gato', name: 'Gato' },
  { id: 'cachorro', name: 'Cachorro' },
  { id: 'coelho', name: 'Coelho' },
  { id: 'sapo', name: 'Sapo' },
  { id: 'pinguim', name: 'Pinguim' },
  { id: 'tubarao', name: 'Tubarão' },
  { id: 'polvo', name: 'Polvo' },
  { id: 'robo', name: 'Robô' },
  { id: 'alien', name: 'Alien' },
  { id: 'dinossauro', name: 'Dinossauro' },
  { id: 'unicornio', name: 'Unicórnio' },
  { id: 'pirata', name: 'Pirata' },
  { id: 'ninja', name: 'Ninja' },
  { id: 'astronauta', name: 'Astronauta' },
  { id: 'cavaleiro', name: 'Cavaleiro' },
] as const;

// Conta antiga pode ter avatar fora da lista (ex.: premium da loja
// encerrada, ou 'padrao'): cai num válido, igual ao servidor.
export const normalizeAvatarId = (avatarId: string | null | undefined): string =>
  avatarId === 'dragao-real'
    ? 'dragao'
    : AVATARS.some((a) => a.id === avatarId)
      ? (avatarId as string)
      : 'leao';

// Avatar sempre inteiro (object-fit: contain, quadrado) dentro da
// moldura dourada da casa — a moldura é só a borda, nunca corta a imagem.
export function Avatar({ nickname, avatarId, size = 'md', userId, avatarCustom, avatarVersion }: {
  nickname: string; avatarId: string; size?: 'sm' | 'md' | 'lg';
  userId?: string; avatarCustom?: boolean; avatarVersion?: string | null;
}) {
  const id = normalizeAvatarId(avatarId);
  const src = avatarCustom && userId
    ? `/api/avatar/${encodeURIComponent(userId)}?v=${encodeURIComponent(avatarVersion ?? '')}`
    : `/avatares/${id}.webp`;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <span className={`avatar-box avatar-${size}`} aria-hidden="true">
      {failedSrc === src
        ? <span className="avatar-initial-fill">{nickname.trim().charAt(0).toUpperCase()}</span>
        : <img src={src} alt="" loading="lazy" onError={() => setFailedSrc(src)} />}
    </span>
  );
}

// Redimensiona no aparelho pra 256px (quadrado, imagem inteira dentro,
// sem cortar) e devolve data URL leve pro servidor validar e guardar.
async function resizeAvatarImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('sem canvas');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const scale = Math.min(size / bitmap.width, size / bitmap.height);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  ctx.drawImage(bitmap, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}

function AvatarOption({ id, name, selected, disabled, onPick }: {
  id: string; name: string; selected: boolean; disabled: boolean;
  onPick: (id: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className={selected ? 'avatar-option selected' : 'avatar-option'}
      aria-pressed={selected}
      aria-label={'Avatar ' + name}
      disabled={disabled || selected}
      onClick={() => onPick(id)}
    >
      <span className="avatar-option-art">
        {failed
          ? <span className="avatar-initial-fill">{name.charAt(0)}</span>
          : <img src={`/avatares/${id}.webp`} alt="" loading="lazy" onError={() => setFailed(true)} />}
      </span>
      <span>{name}</span>
      {selected && <small><Check size={13} /> Escolhido</small>}
    </button>
  );
}

type Props = {
  user: ArenaUser;
  onUserChange: (user: ArenaUser) => void;
  onLogout: () => void;
  notify: (message: string) => void;
};

// Meu perfil: dados, avatar, apelido e bio. Sem loja, sem inventário.
export default function Perfil({ user, onUserChange, onLogout, notify }: Props) {
  const [nickname, setNickname] = useState(user.nickname);
  const [bio, setBio] = useState(user.bio ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
  const currentAvatar = normalizeAvatarId(user.avatarId);

  return (
    <div className="perfil">
      <section className="perfil-head">
        <Avatar nickname={user.nickname} avatarId={user.avatarId} size="lg"
          userId={user.id} avatarCustom={user.avatarCustom} avatarVersion={user.avatarVersion} />
        <div className="perfil-id">
          <h3>{user.nickname}</h3>
          <p className="perfil-title"><Swords size={15} /> Lutador</p>
          {user.bio && <p className="perfil-bio">“{user.bio}”</p>}
          <p>{user.email}</p>
          {memberSince && <p>Membro desde {memberSince}</p>}
        </div>
        <button className="secondary" onClick={onLogout}><LogOut size={16} /> Sair</button>
      </section>

      <section className="perfil-block">
        <h3>Seu avatar</h3>
        <p>Suba sua própria imagem ou toque num avatar da lista. Todos grátis, na moldura dourada da Arena.</p>
        <div className="avatar-upload">
          <input
            ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp"
            aria-label="Subir sua imagem de avatar" hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                setError('Use uma imagem JPG, PNG ou WebP.');
                return;
              }
              if (file.size > 8 * 1024 * 1024) {
                setError('Imagem grande demais (máximo 8 MB).');
                return;
              }
              void resizeAvatarImage(file)
                .then((image) => save({ avatarImage: image }, 'Sua imagem virou seu avatar!'))
                .catch(() => setError('Não foi possível ler essa imagem. Tente outra.'));
            }}
          />
          <button type="button" className="primary" disabled={busy}
            onClick={() => fileRef.current?.click()}>
            <Camera size={16} /> Subir minha imagem
          </button>
          {user.avatarCustom && (
            <button type="button" className="secondary" disabled={busy}
              onClick={() => void save({ avatarImage: null }, 'Imagem removida. Voltou pros avatares da lista.')}>
              <Trash2 size={16} /> Remover minha imagem
            </button>
          )}
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="avatar-grid">
          {AVATARS.map((avatar) => (
            <AvatarOption
              key={avatar.id}
              id={avatar.id}
              name={avatar.name}
              selected={!user.avatarCustom && currentAvatar === avatar.id}
              disabled={busy}
              onPick={(id) => { void save({ avatarId: id }, 'Avatar salvo!'); }}
            />
          ))}
        </div>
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
