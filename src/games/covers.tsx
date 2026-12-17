/* Capas geradas como imagem (emblemas preto/dourado/branco aprovados por dan).
   Arquivos otimizados em public/capas/<id>.webp.
   Sistemas retrô ainda sem capa gerada usam card tipográfico da casa
   (preto/dourado/branco) até dan aprovar as capas geradas deles. */
const TYPOGRAPHIC_COVERS: Record<string, { emblem: string; name: string }> = {
  'emu-psx': { emblem: 'PS', name: 'PLAYSTATION' },
  'emu-snes': { emblem: 'SN', name: 'SUPER NINTENDO' },
  'emu-megadrive': { emblem: 'MD', name: 'MEGA DRIVE' },
  'emu-n64': { emblem: '64', name: 'NINTENDO 64' },
  'emu-mastersystem': { emblem: 'MS', name: 'MASTER SYSTEM' },
  'emu-gameboy': { emblem: 'GB', name: 'GAME BOY' },
  'emu-nes': { emblem: 'NES', name: 'NINTENDO' },
  'emu-dreamcast': { emblem: 'DC', name: 'DREAMCAST' },
};

export function GameCover({ id, name }: { id: string; name: string }) {
  const typo = TYPOGRAPHIC_COVERS[id];
  if (typo) {
    return (
      <div className="game-cover game-cover-typo" role="img" aria-label={`Capa de ${name}`}>
        <span className="game-cover-typo-emblem">{typo.emblem}</span>
        <span className="game-cover-typo-name">{typo.name}</span>
      </div>
    );
  }
  return <img className="game-cover" src={`/capas/${id}.webp`} alt={`Capa de ${name}`} loading="lazy" />;
}
