import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPosition } from './variant-position.js';
import { moveShapes } from './classical-moves.js';
import { selectionWitness, selectableMoves, executionOutcomes, evaluateExecution } from './rule-analysis.js';

function move(position,from,to) {
  const piece = position.board.find((piece) => piece.square === from);
  return moveShapes(position,piece).find((move) => move.to === to);
}

test('four-pawn example has real diagonal CLA witnesses for both forward selections', () => {
  const position = createPosition('7k/8/8/3pp3/3PP3/8/8/7K w - - 0 1');
  const white = move(position,'d4','d5'), black = move(position,'d5','d4');
  assert.deepEqual([selectionWitness(position,white).from,selectionWitness(position,white).to],['d5','e4']);
  assert.deepEqual([selectionWitness(position,black).from,selectionWitness(position,black).to],['d4','e5']);
  assert.ok(selectableMoves(position,'white').some((move) => move.from === 'd4' && move.to === 'd5'));
  const together = executionOutcomes(position,[white,black]).find((outcome) => outcome.executes.every(Boolean));
  assert.ok(together);
  assert.deepEqual(together.evaluations.map((evaluation) => evaluation.captures),[[],[]]);
});

test('facing pawns without diagonal captures cannot select a frontal swap', () => {
  const position = createPosition('7k/8/8/3p4/3P4/8/8/7K w - - 0 1');
  assert.equal(selectionWitness(position,move(position,'d4','d5')),null);
  assert.equal(selectionWitness(position,move(position,'d5','d4')),null);
});

test('two rooks landing on the same square execute and capture each other under AFT', () => {
  const position = createPosition('7k/8/8/8/3r4/8/8/R6K w - - 0 1');
  const outcomes = executionOutcomes(position,[move(position,'a1','d1'),move(position,'d4','d1')]);
  assert.equal(outcomes.length,1);
  assert.deepEqual(outcomes[0].executes,[true,true]);
  assert.deepEqual(outcomes[0].evaluations.map((evaluation) => evaluation.captures),[['d4'],['a1']]);
});

test('a diagonal pawn follows a departing original target without capture', () => {
  const position = createPosition('7k/8/8/8/8/3r4/4P3/7K w - - 0 1');
  const evaluation = evaluateExecution(position,move(position,'e2','d3'),move(position,'d3','d4'));
  assert.equal(evaluation.executes,true);
  assert.deepEqual(evaluation.captures,[]);
});

test('an unchanged empty diagonal cancels a pawn prediction despite its clear PATH', () => {
  const position = createPosition('7k/8/8/3r4/8/8/4P3/7K w - - 0 1');
  const white = move(position,'e2','d3');
  assert.ok(selectionWitness(position,white));
  const evaluation = evaluateExecution(position,white,move(position,'d5','c5'));
  assert.equal(evaluation.executes,false);
});

test('two forward pawns targeting one empty square expose two conflicting valid outcomes', () => {
  const position = createPosition('7k/8/3p4/8/3P4/8/8/7K w - - 0 1');
  const white = move(position,'d4','d5'), black = move(position,'d6','d5');
  assert.ok(selectionWitness(position,white));
  assert.ok(selectionWitness(position,black));
  assert.deepEqual(executionOutcomes(position,[white,black]).map((outcome) => outcome.executes),[[false,true],[true,false]]);
});
