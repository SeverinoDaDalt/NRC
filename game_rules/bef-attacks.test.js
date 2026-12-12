import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPosition } from './variant-position.js';
import { isBefAttacked } from './bef-attacks.js';

test('BEF attack rays respect blockers, including the king on its original square', () => {
  const position = createPosition('4r2k/8/8/8/8/8/4K3/8 w - - 0 1');
  assert.equal(isBefAttacked(position,'e3','black'),true);
  assert.equal(isBefAttacked(position,'e1','black'),false);
});

test('knights jump blockers and kings attack adjacent squares', () => {
  const position = createPosition('7k/8/8/8/8/8/5n2/6PK w - - 0 1');
  assert.equal(isBefAttacked(position,'h1','black'),true);
  assert.equal(isBefAttacked(position,'g7','black'),true);
  assert.equal(isBefAttacked(position,'f6','black'),false);
});

test('frozen pieces do not attack during their frozen round', () => {
  const position = createPosition('4r2k/8/8/8/8/8/8/4K3 w - - 0 1');
  position.board.find((piece) => piece.type === 'r').frozenUntil = 1;
  assert.equal(isBefAttacked(position,'e2','black'),false);
  assert.equal(isBefAttacked({...position,round:2},'e2','black'),true);
});
