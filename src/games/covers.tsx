/* Capas geradas como imagem (emblemas preto/dourado/branco aprovados por dan).
   Arquivos otimizados em public/capas/<id>.webp, incluindo os 7 sistemas
   retrô da grade (emu-psx, emu-snes, emu-megadrive, emu-n64,
   emu-mastersystem, emu-gameboy, emu-nes). */
export function GameCover({ id, name }: { id: string; name: string }) {
  return <img className="game-cover" src={`/capas/${id}.webp`} alt={`Capa de ${name}`} loading="lazy" />;
}
