/* Capas geradas como imagem (emblemas preto/dourado/branco aprovados por dan).
   Arquivos otimizados em public/capas/<id>.webp, incluindo os 8 sistemas
   retrô (emu-psx, emu-snes, emu-megadrive, emu-n64, emu-mastersystem,
   emu-gameboy, emu-nes, emu-dreamcast). */
export function GameCover({ id, name }: { id: string; name: string }) {
  return <img className="game-cover" src={`/capas/${id}.webp`} alt={`Capa de ${name}`} loading="lazy" />;
}
