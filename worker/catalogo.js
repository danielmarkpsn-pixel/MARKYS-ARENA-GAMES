// Catálogo da MARKYS STORE — fonte única no servidor (preço/raridade).
// Preços em MARKYS COINS PROVISÓRIOS, pra dan ajustar. Nenhum item expira,
// nenhum dá vantagem: só visual. Pacote de coins é pago em R$ (Pix/cartão
// via Asaas ainda sem integração — compra honesta, sem fingir).
export const RARITY_ORDER = { comum: 0, raro: 1, epico: 2, lendario: 3 };

export const CATALOG = [
  { id: 'avatar-dragao-real', type: 'avatar', name: 'Dragão Real', rarity: 'raro', priceCoins: 500,
    image: '/capas/dragao.webp', equipId: 'dragao-real',
    description: 'Avatar premium do dragão dourado da casa.' },
  { id: 'avatar-galaga', type: 'avatar', name: 'Piloto Galaga', rarity: 'raro', priceCoins: 600,
    image: '/capas/galaga.webp', equipId: 'galaga',
    description: 'Avatar premium do enxame espacial.' },
  { id: 'avatar-ninja', type: 'avatar', name: 'Ninja Dourado', rarity: 'epico', priceCoins: 800,
    image: '/capas/ninja.webp', equipId: 'ninja',
    description: 'Avatar premium do ninja da Arena.' },
  { id: 'frame-ouro', type: 'moldura', name: 'Moldura de Ouro', rarity: 'raro', priceCoins: 400,
    equipId: 'ouro', description: 'Moldura dourada premium pro seu avatar.' },
  { id: 'frame-neon', type: 'moldura', name: 'Moldura Neon', rarity: 'epico', priceCoins: 700,
    equipId: 'neon', description: 'Moldura neon brilhante pro seu avatar.' },
  { id: 'frame-diamante', type: 'moldura', name: 'Moldura Diamante', rarity: 'lendario', priceCoins: 1500,
    equipId: 'diamante', description: 'Moldura lendária de diamante pro seu avatar.' },
  { id: 'tema-ouro', type: 'tema', name: 'Tema Ouro', rarity: 'raro', priceCoins: 900,
    equipId: 'ouro', description: 'A Arena inteira em preto e ouro reforçado, só na sua conta.' },
  { id: 'tema-neon', type: 'tema', name: 'Tema Neon', rarity: 'epico', priceCoins: 900,
    equipId: 'neon', description: 'Neon roxo e ciano na sua Arena, só na sua conta.' },
  { id: 'tema-galaxia', type: 'tema', name: 'Tema Galáxia', rarity: 'lendario', priceCoins: 1400,
    equipId: 'galaxia', description: 'Céu estrelado profundo na sua Arena, só na sua conta.' },
  { id: 'coins-500', type: 'coins', name: '500 MARKYS COINS', rarity: 'comum', priceCoins: null,
    priceBrl: 4.99, coins: 500, description: 'Pacote de 500 MARKYS COINS pra gastar na loja.' },
  { id: 'coins-1500', type: 'coins', name: '1.500 MARKYS COINS', rarity: 'raro', priceCoins: null,
    priceBrl: 11.99, coins: 1500, description: 'Pacote de 1.500 MARKYS COINS pra gastar na loja.' },
  { id: 'coins-5000', type: 'coins', name: '5.000 MARKYS COINS', rarity: 'epico', priceCoins: null,
    priceBrl: 34.99, coins: 5000, description: 'Pacote de 5.000 MARKYS COINS pra gastar na loja.' },
];

export const catalogItem = (id) => CATALOG.find((item) => item.id === id) ?? null;
