/* Capas geradas como imagem (emblemas preto/dourado/branco aprovados por dan).
   Arquivos otimizados em public/capas/<id>.webp. */
export function GameCover({ id, name }: { id: string; name: string }) {
  return <img className="game-cover" src={`/capas/${id}.webp`} alt={`Capa de ${name}`} loading="lazy" />;
}

export function ProductIcon({ id }: { id: string }) {
  return <img className="product-svg" src={`/capas/${id}.webp`} alt="" loading="lazy" aria-hidden="true" />;
}
