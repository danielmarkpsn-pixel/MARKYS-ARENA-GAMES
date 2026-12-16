import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

// Barra mínima das telas de jogo: voltar + somente controles/feedback
// indispensáveis. Nome e informações do jogo ficam no Detalhes.
export default function GameHud({ title, onBack, children }: {
  title: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="game-hud" aria-label={title}>
      <button type="button" className="hud-btn" onClick={onBack} aria-label="Voltar ao catálogo" title="Voltar ao catálogo">
        <ArrowLeft size={18} />
      </button>
      <div className="hud-slot">{children}</div>
    </div>
  );
}

export function LevelSwitch<T extends string>({ levels, value, onChange }: {
  levels: readonly { readonly id: T; readonly label: string }[];
  value: T;
  onChange: (level: T) => void;
}) {
  const shortLabel = (label: string) => ({
    'Fácil': 'Fác.', 'Médio': 'Méd.', 'Difícil': 'Dif.',
  } as Record<string, string>)[label] ?? label;
  return (
    <div className="level-switch" role="group" aria-label="Nível da CPU">
      {levels.map(level => (
        <button
          key={level.id}
          type="button"
          className={value === level.id ? 'level active' : 'level'}
          aria-pressed={value === level.id}
          aria-label={`Nível ${level.label}`}
          title={`Nível ${level.label}`}
          onClick={() => onChange(level.id)}
        >
          <span className="level-label-full">{level.label}</span>
          <span className="level-label-short" aria-hidden="true">{shortLabel(level.label)}</span>
        </button>
      ))}
    </div>
  );
}
