// Tetris duelo sincronizado: 90s, mesma semente (mesma sequência de
// peças do saco de 7), maior placar.
// Teto de ritmo: um Tetris (4 linhas) vale 800 x nível e hard drop rende
// até ~40/peça; jogador expert sustenta ~1 peça/s com Tetris a cada ~10
// peças. 250 pts/s sustentados fica acima disso com folga, e o burst de
// 900 cobre um Tetris + drop logo no começo sem barrar jogada legítima.
import { createArcadeGame } from './arcade.js';

export const game = createArcadeGame({
  id: 'tetris',
  durationMs: 90000,
  maxScorePerSecond: 250,
  burstPoints: 900,
});
