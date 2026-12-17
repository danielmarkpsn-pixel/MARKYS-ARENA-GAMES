// Galaga duelo sincronizado: 90s, mesma semente (mesmo enxame inicial),
// maior placar. Morrer (perder as vidas) encerra a sua corrida; o tempo
// também.
// Teto de ritmo: abate vale 50–400 conforme espécie/estado e a fase tem
// 40 inimigos; limpar a fase inteira em mergulho renderia ~6 mil, mas
// leva bem mais que 50s. 120 pts/s sustentados com burst de 400 (um
// chefão em mergulho) é teto generoso para 90s de jogo real.
import { createArcadeGame } from './arcade.js';

export const game = createArcadeGame({
  id: 'galaga',
  durationMs: 90000,
  maxScorePerSecond: 120,
  burstPoints: 400,
});
