import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { boardInSpanish } from '../../../vite/boardInSpanish.mts';

it('finds every English text it replaces in the vendored board, and refuses a board whose language it cannot switch', () => {
  const board = boardInSpanish(readFileSync('vendor/tabletop/tabletop-player-board.js', 'utf8'));
  expect(board.missing).toEqual([]);
  expect(board.code).toContain('="es",');
  expect(() => boardInSpanish('export {}')).toThrow(/language/);
});
