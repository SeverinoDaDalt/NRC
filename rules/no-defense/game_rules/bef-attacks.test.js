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


test('king destination rays ignore only the departing king, across rook, bishop and queen lines', () => {
  for (const [fen,from,to] of [
    ['8/8/8/3k4/8/8/8/3R3K w - - 0 1','d5','d6'],
    ['8/8/8/8/3K4/8/8/3r3k w - - 0 1','d4','d5'],
    ['7k/8/8/8/3K4/8/8/b7 w - - 0 1','d4','e5'],
    ['7k/8/8/8/3K4/8/8/q7 w - - 0 1','d4','e5'],
  ]) {
    const position = createPosition(fen);
    const king = position.board.find((piece) => piece.square === from);
    const byColor = king.color === 'white' ? 'black' : 'white';
    const before = structuredClone(position);
    assert.equal(isBefAttacked(position,to,byColor),false);
    assert.equal(isBefAttacked(position,to,byColor,from),true);
    assert.deepEqual(position,before);
  }
});

test('vacating the king keeps other BEF blockers and frozen-attacker eligibility', () => {
  const blocked = createPosition('8/8/8/3k4/8/3p4/8/3R3K w - - 0 1');
  assert.equal(isBefAttacked(blocked,'d6','white','d5'),false);
  const frozen = createPosition('8/8/8/3k4/8/8/8/3R3K w - - 0 1');
  frozen.board.find((piece) => piece.type === 'r').frozenUntil = frozen.round;
  assert.equal(isBefAttacked(frozen,'d6','white','d5'),false);
});
