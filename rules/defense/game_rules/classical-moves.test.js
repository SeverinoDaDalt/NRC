import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPosition } from './variant-position.js';
import { classicalMoves, moveShapes, pathClear } from './classical-moves.js';

test('CLA starts with the normal twenty chess moves per side', () => {
  const position = createPosition();
  assert.equal(classicalMoves(position,'white').length,20);
  assert.equal(classicalMoves(position,'black').length,20);
});

test('CLA king may enter check, while frozen pieces cannot move', () => {
  const position = createPosition('7k/8/8/8/8/8/8/r6K w - - 0 1');
  assert.ok(classicalMoves(position,'white').some((move) => move.to === 'g1'));
  position.board.find((piece) => piece.color === 'white').frozenUntil = 1;
  assert.deepEqual(classicalMoves(position,'white'),[]);
});

test('CLA pawn diagonals require an enemy; frontal pawn destinations must be empty', () => {
  const position = createPosition('7k/8/8/8/8/3rp3/4P3/7K w - - 0 1');
  const pawnMoves = classicalMoves(position,'white').filter((move) => move.from === 'e2');
  assert.deepEqual(pawnMoves.map((move) => move.to),['d3']);
});

test('PATH excludes a rook target but includes all intervening squares', () => {
  const position = createPosition('7k/8/r7/8/8/8/R7/7K w - - 0 1');
  const rook = position.board.find((piece) => piece.square === 'a2');
  const target = moveShapes(position,rook).find((move) => move.to === 'a6');
  assert.deepEqual(target.path,['a3','a4','a5']);
  assert.equal(pathClear(position,target),true);
  assert.equal(pathClear(position,moveShapes(position,rook).find((move) => move.to === 'a7')),false);
});
