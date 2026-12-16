/* Capas geradas como imagem (emblemas preto/dourado/branco aprovados por dan).
   Arquivos otimizados em public/capas/<id>.webp. */
export function GameCover({ id, name }: { id: string; name: string }) {
  return <img className="game-cover" src={`/capas/${id}.webp`} alt={`Capa de ${name}`} loading="lazy" />;
}
