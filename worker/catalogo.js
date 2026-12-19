// Catálogo da MARKYS STORE — fonte única no servidor (preço/classe).
// Classes de dan: ESPECIAL (promocional, mais barato), RARO
// (intermediário), ÉPICO (mais caro). Vale pra moldura, avatar, tema
// e coins. Preços PROVISÓRIOS, pra dan ajustar. Nenhum item expira,
// nenhum dá vantagem: só visual. Pacote de coins é pago em R$
// (Pix/cartão via Asaas ainda sem integração — sem fingir compra).
export const RARITY_ORDER = { especial: 0, raro: 1, epico: 2 };

export const CATALOG = [
  // Avatares
  { id: 'avatar-dragao-real', type: 'avatar', name: 'Dragão Real', rarity: 'especial', priceCoins: 350,
    image: '/capas/dragao.webp', equipId: 'dragao-real',
    description: 'Avatar do dragão dourado da casa, em preço promocional.' },
  { id: 'avatar-galaga', type: 'avatar', name: 'Piloto Galaga', rarity: 'raro', priceCoins: 700,
    image: '/capas/galaga.webp', equipId: 'galaga',
    description: 'Avatar premium do enxame espacial.' },
  { id: 'avatar-ninja', type: 'avatar', name: 'Ninja Dourado', rarity: 'epico', priceCoins: 1400,
    image: '/capas/ninja.webp', equipId: 'ninja',
    description: 'Avatar épico do ninja da Arena.' },
  // Molduras pagas: quadradas, com detalhes e personalidade (as comuns,
  // grátis, são só cores). Avatar aparece 100% dentro, sem corte.
  { id: 'frame-bronze', type: 'moldura', name: 'Moldura Bronze Real', rarity: 'especial', priceCoins: 300,
    equipId: 'bronze', description: 'Bronze trabalhado com cantos reforçados, preço promocional.' },
  { id: 'frame-fogo', type: 'moldura', name: 'Moldura de Fogo', rarity: 'especial', priceCoins: 350,
    equipId: 'fogo', description: 'Chamas vivas em volta do seu avatar, preço promocional.' },
  { id: 'frame-neon', type: 'moldura', name: 'Moldura Neon', rarity: 'raro', priceCoins: 800,
    equipId: 'neon', description: 'Neon ciano e roxo brilhando em volta do avatar.' },
  { id: 'frame-gelo', type: 'moldura', name: 'Moldura de Gelo', rarity: 'raro', priceCoins: 900,
    equipId: 'gelo', description: 'Cristais de gelo nos cantos, frio e raro.' },
  { id: 'frame-ouro', type: 'moldura', name: 'Moldura Ouro Imperial', rarity: 'epico', priceCoins: 1600,
    equipId: 'ouro', description: 'Ouro imperial com filetes duplos e gemas nos cantos.' },
  { id: 'frame-diamante', type: 'moldura', name: 'Moldura Diamante', rarity: 'epico', priceCoins: 2000,
    equipId: 'diamante', description: 'Diamante lapidado, a moldura mais nobre da Arena.' },
  // Temas
  { id: 'tema-ouro', type: 'tema', name: 'Tema Ouro', rarity: 'especial', priceCoins: 500,
    equipId: 'ouro', description: 'A Arena inteira em preto e ouro reforçado, só na sua conta. Promocional.' },
  { id: 'tema-neon', type: 'tema', name: 'Tema Neon', rarity: 'raro', priceCoins: 1000,
    equipId: 'neon', description: 'Neon roxo e ciano na sua Arena, só na sua conta.' },
  { id: 'tema-galaxia', type: 'tema', name: 'Tema Galáxia', rarity: 'epico', priceCoins: 1800,
    equipId: 'galaxia', description: 'Céu estrelado profundo na sua Arena, só na sua conta.' },
  // Coins
  { id: 'coins-500', type: 'coins', name: '500 MARKYS COINS', rarity: 'especial', priceCoins: null,
    priceBrl: 4.99, coins: 500, description: 'Pacote promocional de 500 MARKYS COINS pra gastar na loja.' },
  { id: 'coins-1500', type: 'coins', name: '1.500 MARKYS COINS', rarity: 'raro', priceCoins: null,
    priceBrl: 11.99, coins: 1500, description: 'Pacote de 1.500 MARKYS COINS pra gastar na loja.' },
  { id: 'coins-5000', type: 'coins', name: '5.000 MARKYS COINS', rarity: 'epico', priceCoins: null,
    priceBrl: 34.99, coins: 5000, description: 'Pacote épico de 5.000 MARKYS COINS pra gastar na loja.' },
];

export const catalogItem = (id) => CATALOG.find((item) => item.id === id) ?? null;
