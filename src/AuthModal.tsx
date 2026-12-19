import { useState } from 'react';
import { CircleUserRound, LogIn, UserPlus, X } from 'lucide-react';

export type ArenaUser = {
  id: string;
  email: string;
  nickname: string;
  avatarId: string;
  frameId: string | null;
  bio: string;
  createdAt: string | null;
  coins: number;
  themeId?: string | null;
  isAdmin: boolean;
};

type Props = {
  googleConfigured: boolean;
  pendingGame: boolean;
  onClose: () => void;
  onAuthenticated: (user: ArenaUser) => void;
};

export default function AuthModal({ googleConfigured, pendingGame, onClose, onAuthenticated }: Props) {
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(mode === 'criar' ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(mode === 'criar' ? { nickname, email, password } : { email, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.user) {
        setError(data.error || 'Não foi possível entrar. Tente de novo.');
        return;
      }
      onAuthenticated(data.user as ArenaUser);
    } catch {
      setError('Sem conexão com a Arena. Confira sua internet e tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="auth-title" className="modal auth-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fechar"><X /></button>
        <span className="eyebrow subdued"><CircleUserRound size={15} /> MARKYS ARENA GAMES</span>
        <h2 id="auth-title">{mode === 'criar' ? 'Criar sua conta' : 'Entrar na Arena'}</h2>
        <p className="auth-intro">
          {pendingGame
            ? 'Navegar é livre; para jogar, entre ou crie sua conta grátis. Depois você continua direto para o jogo.'
            : 'Conta grátis para jogar, guardar seu perfil e, em breve, amigos, ranking e temas.'}
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Entrar ou criar conta">
          <button type="button" role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'active' : ''} onClick={() => { setMode('entrar'); setError(''); }}>
            <LogIn size={16} /> Entrar
          </button>
          <button type="button" role="tab" aria-selected={mode === 'criar'} className={mode === 'criar' ? 'active' : ''} onClick={() => { setMode('criar'); setError(''); }}>
            <UserPlus size={16} /> Criar conta
          </button>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'criar' && (
            <label>
              Apelido na Arena
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} autoComplete="nickname"
                minLength={3} maxLength={20} required placeholder="Ex.: Gladiador" />
            </label>
          )}
          <label>
            E-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
              required placeholder="voce@exemplo.com" />
          </label>
          <label>
            Senha
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
              minLength={8} maxLength={128} required placeholder="Mínimo de 8 caracteres" />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="primary auth-submit" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'criar' ? 'Criar conta e jogar' : 'Entrar e jogar'}
          </button>
        </form>
        <div className="auth-divider"><span>ou</span></div>
        {googleConfigured ? (
          <a className="secondary auth-google" href="/api/auth/google/start">
            <span className="google-g" aria-hidden="true">G</span> Continuar com Google
          </a>
        ) : (
          <button type="button" className="secondary auth-google" disabled title="O cliente OAuth do Google ainda será criado">
            <span className="google-g" aria-hidden="true">G</span> Google em configuração
          </button>
        )}
      </div>
    </div>
  );
}
