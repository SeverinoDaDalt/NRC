import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimultaneousChessGame } from '../game_rules/simultaneous-chess.js';
import { LocalGameController } from './game-controller.js';

function setup() {
  const game = new SimultaneousChessGame();
  const view = {render(state) {this.state = state;}, async choosePromotion() {return 'q';}, async confirmNewGame() {return true;}};
  const controller = new LocalGameController(game, view);
  controller.render();
  return {game,view,controller};
}
const plan = async (controller, from, to) => {await controller.selectSquare(from); await controller.selectSquare(to);};

test('planning is editable; locking hides the first move; second lock resolves both', async () => {
  const {game,view,controller} = setup();
  await plan(controller,'e2','e4');
  assert.equal(game.getState().activeColor,'white');
  assert.equal(view.state.draft.to,'e4');
  await plan(controller,'d2','d4');
  assert.equal(view.state.draft.to,'d4');
  controller.lockMove();
  assert.equal(view.state.draft,null);
  assert.equal(view.state.selectedSquare,null);
  assert.deepEqual(view.state.legalMoves,[]);
  assert.equal(game.getState().activeColor,'black');
  assert.equal(game.getState().history.length,0);
  await plan(controller,'e7','e5');
  controller.lockMove();
  assert.equal(game.getState().history.length,2);
  assert.equal(game.getState().moveNumber,2);
});

test('undo first clears a draft, then withdraws a submission, then undoes a round', async () => {
  const {game,view,controller} = setup();
  await plan(controller,'e2','e4'); controller.undo();
  assert.equal(view.state.draft,null);
  assert.equal(game.getState().moveNumber,1);
  await plan(controller,'e2','e4'); controller.lockMove();
  await plan(controller,'e7','e5'); controller.undo();
  assert.equal(game.getState().activeColor,'black');
  assert.equal(view.state.draft,null);
  controller.undo();
  assert.equal(game.getState().activeColor,'white');
  await plan(controller,'e2','e4'); controller.lockMove();
  await plan(controller,'e7','e5'); controller.lockMove();
  controller.undo();
  assert.equal(game.getState().moveNumber,1);
  assert.equal(game.getState().history.length,0);
});

test('Lock preference stays fixed after submitting and can change for a new game', async () => {
  const {game,view,controller} = setup();
  controller.setRequireLock(false);
  await plan(controller,'e2','e3');
  controller.setRequireLock(true);
  assert.equal(view.state.requireLock,false);
  await controller.newGame();
  controller.setRequireLock(true);
  assert.equal(view.state.requireLock,true);
  assert.equal(game.getState().history.length,0);
});

test('optional locking submits on destination selection while still waiting for both sides', async () => {
  const {game,view,controller} = setup();
  controller.setRequireLock(false);
  await plan(controller,'e2','e4');
  assert.equal(view.state.requireLock,false);
  assert.equal(view.state.draft,null);
  assert.equal(game.getState().history.length,0);
  assert.equal(game.getState().board.some((piece) => piece.square === 'e2'),true);
  await plan(controller,'e7','e5');
  assert.equal(game.getState().history.length,2);
  assert.equal(game.getState().moveNumber,2);
});
