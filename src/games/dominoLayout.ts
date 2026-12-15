// Geometria da cadeia em cobra: coordenadas em "meias-peças" (a metade
// de uma pedra é um quadrado 1x1; a pedra inteira mede 2x1). Cada braço
// sai da pedra de abertura, anda reto e dobra em L ao bater na borda da
// mesa (braço direito dobra para baixo, esquerdo para cima, como na
// referência de dan), sem nunca sobrepor outra pedra. Carroça fica
// atravessada, perpendicular à cadeia.
import type { PlacedTile, Tile } from './dominoEngine';

export type Dir = { x: number; y: number };
export type Rect = { cx: number; cy: number; w: number; h: number };
export type LaidTile = {
  index: number; // posição na cadeia
  rect: Rect;
  angle: number; // graus, orientação do eixo longo da pedra
  near: number; // valor da metade voltada para o centro da cadeia
  far: number; // valor da metade da ponta
  double: boolean;
};

const EAST: Dir = { x: 1, y: 0 };
const SOUTH: Dir = { x: 0, y: 1 };
const WEST: Dir = { x: -1, y: 0 };
const NORTH: Dir = { x: 0, y: -1 };
const CLOCKWISE: Dir[] = [EAST, SOUTH, WEST, NORTH];

// Limites da mesa em meias-peças a partir do centro.
const BOUND_X = 10.6;
const BOUND_Y = 7.6;

const angleOf = (d: Dir): number => (d === EAST ? 0 : d === SOUTH ? 90 : d === WEST ? 180 : 270);
const turn = (d: Dir, steps: number): Dir => CLOCKWISE[(CLOCKWISE.indexOf(d) + steps + 4) % 4];

function rectFor(center: { x: number; y: number }, dir: Dir, double: boolean): Rect {
  // Pedra comum: eixo longo na direção da cadeia. Carroça: atravessada.
  const alongX = (dir.x !== 0) !== double;
  return { cx: center.x, cy: center.y, w: alongX ? 2 : 1, h: alongX ? 1 : 2 };
}

function overlaps(a: Rect, b: Rect): boolean {
  const eps = 0.02; // encostar pode, sobrepor não
  return Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 - eps
    && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 - eps;
}

function fits(rect: Rect, placed: Rect[]): boolean {
  if (Math.abs(rect.cx) + rect.w / 2 > BOUND_X) return false;
  if (Math.abs(rect.cy) + rect.h / 2 > BOUND_Y) return false;
  return !placed.some(p => overlaps(rect, p));
}

// Centro da próxima pedra saindo do ponto de encaixe P (centro da metade
// da ponta atual, ou centro da carroça) na direção dir.
function nextCenter(p: { x: number; y: number }, dir: Dir, double: boolean, turning: boolean, prevDouble: boolean) {
  // Reta: a metade de encaixe encosta na ponta. Dobrando: a metade de
  // encaixe fica ao lado da metade da ponta, formando o L da referência.
  // Dobrando logo depois de uma carroça, sai pela lateral dela inteira.
  const dist = turning && prevDouble ? (double ? 1.5 : 2) : double ? 1 : 1.5;
  return { x: p.x + dir.x * dist, y: p.y + dir.y * dist };
}

function nextAnchor(center: { x: number; y: number }, dir: Dir, double: boolean) {
  // Novo ponto de encaixe: centro da metade da ponta (ou da carroça).
  return double ? center : { x: center.x + dir.x * 0.5, y: center.y + dir.y * 0.5 };
}

type ArmTile = { index: number; near: number; far: number; double: boolean };

function layArm(
  tiles: ArmTile[],
  startAnchor: { x: number; y: number },
  startDir: Dir,
  occupied: Rect[],
  out: LaidTile[],
) {
  // Busca com retrocesso: reto primeiro, depois dobra no sentido do
  // braço, por último para o outro lado. A cadeia inteira é conhecida,
  // então dá para achar um caminho que caiba sem sobrepor.
  let budget = 60000;
  const chosen: LaidTile[] = [];
  const search = (
    i: number,
    anchor: { x: number; y: number },
    dir: Dir,
    prevDouble: boolean,
  ): boolean => {
    if (i >= tiles.length) return true;
    if (budget-- <= 0) return false;
    const tile = tiles[i];
    for (const steps of [0, 1, 3]) {
      const candDir = turn(dir, steps);
      const center = nextCenter(anchor, candDir, tile.double, steps !== 0, prevDouble);
      const rect = rectFor(center, candDir, tile.double);
      if (!fits(rect, occupied)) continue;
      occupied.push(rect);
      chosen.push({
        index: tile.index, rect,
        angle: angleOf(candDir) + (tile.double ? 90 : 0),
        near: tile.near, far: tile.far, double: tile.double,
      });
      if (search(i + 1, nextAnchor(center, candDir, tile.double), candDir, tile.double)) return true;
      occupied.pop();
      chosen.pop();
    }
    return false;
  };
  if (search(0, startAnchor, startDir, false)) {
    out.push(...chosen);
    return;
  }
  // Sem caminho dentro dos limites (cadeia extrema): deita reto e a
  // escala da tela encolhe tudo, sem sobrepor o centro.
  let anchor = startAnchor;
  for (const tile of tiles) {
    const center = nextCenter(anchor, startDir, tile.double, false, false);
    const rect = rectFor(center, startDir, tile.double);
    occupied.push(rect);
    out.push({
      index: tile.index, rect,
      angle: angleOf(startDir) + (tile.double ? 90 : 0),
      near: tile.near, far: tile.far, double: tile.double,
    });
    anchor = nextAnchor(center, startDir, tile.double);
  }
}

// Deita a cadeia inteira a partir da pedra de abertura (identificada
// pela chave, única no jogo). Retorna uma entrada por pedra da cadeia,
// na mesma ordem.
export function layoutChain(chain: PlacedTile[], opening: Tile): LaidTile[] {
  if (chain.length === 0) return [];
  const openKey = `${Math.min(opening.a, opening.b)}-${Math.max(opening.a, opening.b)}`;
  let openIndex = chain.findIndex(p => `${Math.min(p.left, p.right)}-${Math.max(p.left, p.right)}` === openKey);
  if (openIndex < 0) openIndex = 0;
  const open = chain[openIndex];
  const openDouble = open.left === open.right;

  const out: LaidTile[] = [];
  const occupied: Rect[] = [];
  const openRect: Rect = openDouble
    ? { cx: 0, cy: 0, w: 1, h: 2 }
    : { cx: 0, cy: 0, w: 2, h: 1 };
  occupied.push(openRect);
  out.push({
    index: openIndex,
    rect: openRect,
    angle: openDouble ? 90 : 0,
    near: open.left,
    far: open.right,
    double: openDouble,
  });

  // Braço direito: pedras depois da abertura, encaixe pelo valor left.
  const rightTiles: ArmTile[] = [];
  for (let i = openIndex + 1; i < chain.length; i++) {
    const p = chain[i];
    rightTiles.push({ index: i, near: p.left, far: p.right, double: p.left === p.right });
  }
  layArm(rightTiles, openDouble ? { x: 0, y: 0 } : { x: 0.5, y: 0 }, EAST, occupied, out);

  // Braço esquerdo: pedras antes da abertura, da mais perto para a ponta;
  // o encaixe é pelo valor right e a ponta é o left.
  const leftTiles: ArmTile[] = [];
  for (let i = openIndex - 1; i >= 0; i--) {
    const p = chain[i];
    leftTiles.push({ index: i, near: p.right, far: p.left, double: p.left === p.right });
  }
  layArm(leftTiles, openDouble ? { x: 0, y: 0 } : { x: -0.5, y: 0 }, WEST, occupied, out);

  return out.sort((a, b) => a.index - b.index);
}

export function layoutBounds(laid: LaidTile[]): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = -1, maxX = 1, minY = -1, maxY = 1;
  for (const t of laid) {
    minX = Math.min(minX, t.rect.cx - t.rect.w / 2);
    maxX = Math.max(maxX, t.rect.cx + t.rect.w / 2);
    minY = Math.min(minY, t.rect.cy - t.rect.h / 2);
    maxY = Math.max(maxY, t.rect.cy + t.rect.h / 2);
  }
  return { minX, maxX, minY, maxY };
}
