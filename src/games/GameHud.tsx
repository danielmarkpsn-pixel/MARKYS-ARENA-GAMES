import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

// HUD compacto compartilhado das telas dedicadas de jogo.
// A informação sobre o jogo vive no modal Detalhes do catálogo;
// aqui só entra o essencial para jogar: voltar, título curto,
// status/placar e ações da partida.
export default function GameHud({ title, onBack, children }: {
  title: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="game-hud">
      <button type="button" className="hud-btn" onClick={onBack} aria-label="Voltar ao catálogo" title="Voltar ao catálogo">
        <ArrowLeft size={19} />
      </button>
      <span className="hud-title">{title}</span>
      <div className="hud-slot">{children}</div>
    </div>
  );
}
