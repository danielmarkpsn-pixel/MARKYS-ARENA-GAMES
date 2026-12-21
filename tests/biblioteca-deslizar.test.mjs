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
  assert.match(css, /--emu-cover-w: min\(80vw,/);
  assert.match(css, /flex: 0 0 var\(--emu-cover-w\)/);
  assert.match(css, /padding: 14px calc\(50% - var\(--emu-cover-w\) \/ 2\)/);
  assert.match(css, /\.emu-carousel-card\.selected \{[^}]*transform: scale\(1\) !important/);
});
