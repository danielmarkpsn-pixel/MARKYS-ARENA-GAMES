import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const emu = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
test('celular desliza biblioteca pelo touch sem próximo/anterior', () => {
  assert.match(css, /scroll-snap-type: x mandatory/);
  assert.match(css, /scroll-snap-align: center/);
  assert.match(css, /\.emu-carousel-nav button \{ display: none; \}/);
  assert.match(emu, /onScroll/);
  assert.match(emu, /window\.innerWidth > 720/);
});
test('capa central grande no celular, vizinhas espiando', () => {
  assert.match(css, /--emu-cover-w: min\(76vw,/);
  assert.match(css, /flex: 0 0 var\(--emu-cover-w\)/);
  assert.match(css, /padding: 14px calc\(50% - var\(--emu-cover-w\) \/ 2\)/);
  assert.match(css, /\.emu-carousel-card\.selected \{[^}]*transform: scale\(1\) !important/);
});

test('capa enquadrada inteira sem corte, 3:4 centralizada', () => {
  assert.match(css, /\.emu-carousel-card img \{[^}]*object-fit: contain; object-position: center/);
  assert.doesNotMatch(css, /\.emu-carousel-card img \{[^}]*object-fit: cover/);
  assert.match(css, /\.emu-carousel \{[^}]*aspect-ratio: 3 \/ 4/);
  assert.match(css, /height: calc\(var\(--emu-cover-w\) \* 4 \/ 3\); aspect-ratio: 3 \/ 4/);
  assert.match(css, /\.emu-grid-cover img \{[^}]*object-fit: contain/);
  assert.match(css, /\.emu-list-cover img \{[^}]*object-fit: contain/);
});
