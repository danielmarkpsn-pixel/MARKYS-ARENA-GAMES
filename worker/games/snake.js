// Snake duelo sincronizado: 90s, mesma semente (comidas), maior placar.
// Teto de ritmo: cada comida vale 10 e a serpente anda no máximo ~13
// casas/s; comer a cada ~0,33s sustentado já é além do plausível com
// comida sorteada no campo 20x20 — 30 pts/s com burst de 30 (três
// comidas seguidas de sorte) é teto generoso, não alvo.
import { createArcadeGame } from './arcade.js';

export const game = createArcadeGame({
  id: 'snake',
  durationMs: 90000,
  maxScorePerSecond: 30,
  burstPoints: 30,
});
