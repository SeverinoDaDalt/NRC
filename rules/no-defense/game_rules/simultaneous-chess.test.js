import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimultaneousChessGame as VariantGame } from './simultaneous-chess.js';
import { InvalidMoveError } from './game-rules.js';
// Retain the original v1 lifecycle regressions alongside the new defense-phase suite.
class SimultaneousChessGame extends VariantGame { constructor(fen) { super(fen,{defense:false}); } }
const at = (game,square) => game.getState().board.find((piece) => piece.square === square);
const submit = (game,from,to,promotion) => game.playMove({from,to,...(promotion ? {promotion} : {})});
const round = (game,white,black) => {submit(game,...white);submit(game,...black);};

test('private submission does not alter the board until both players submit', () => {
  const game = new SimultaneousChessGame();
  const initial = game.getState();
  submit(game,'e2','e4');
  assert.deepEqual(game.getState().board,initial.board);
  assert.deepEqual(game.getState().history,[]);
  assert.equal(game.getState().activeColor,'black');
  assert.throws(() => game.submitMove('white',{from:'d2',to:'d4'}),InvalidMoveError);
  submit(game,'e7','e5');
  assert.equal(at(game,'e4').color,'white');
  assert.equal(at(game,'e5').color,'black');
  assert.equal(game.getState().rulesVersion,'bef-aft-no-defense-v1');
});





test('rule 2 cancels a BEF-clear move when an opponent blocks its PATH AFT', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/1r6/8/8/R6K w - - 0 1');
  assert.ok(game.legalMoves('a1').some((move) => move.to === 'a8'));
  round(game,['a1','a8'],['b4','a4']);
  // Same starting position and moves as the earlier BEF-or-AFT regression:
  // only its expectation changes under the user's AFT-only rule 2.
  assert.equal(at(game,'a8'),undefined);
  assert.equal(at(game,'a1').color,'white');
  assert.equal(at(game,'a1').frozenUntil,2);
  assert.equal(at(game,'a4').color,'black');
  assert.deepEqual(game.getState().history.map((move) => move.outcome),['cancelled','moved']);
  assert.equal(game.getState().history[0].reason,'PATH blocked AFT');
});

test('AFT-clear path executes; a blocker remaining in PATH causes a freeze', () => {
  const fen = '7k/8/8/8/r7/8/8/R6K w - - 0 1';
  const clear = new SimultaneousChessGame(fen);
  round(clear,['a1','a8'],['a4','b4']);
  assert.equal(at(clear,'a8').color,'white');
  const blocked = new SimultaneousChessGame(fen);
  round(blocked,['a1','a8'],['a4','a5']);
  assert.equal(at(blocked,'a1').frozenUntil,2);
  assert.equal(at(blocked,'a5').color,'black');
});




test('BEF-attacked king destinations are rejected, king capture wins, and two captures draw', () => {
  const checked = new SimultaneousChessGame('7k/8/8/8/8/8/8/r6K w - - 0 1');
  assert.equal(checked.legalMoves('h1').some((move) => move.to === 'g1'),false);
  assert.throws(() => submit(checked,'h1','g1'),InvalidMoveError);
  const win = new SimultaneousChessGame('R6k/1p6/8/8/8/8/8/7K w - - 0 1');
  round(win,['a8','h8'],['b7','b6']);
  assert.deepEqual(win.getState().status,{kind:'king-captured',over:true,winner:'white'});
  const draw = new SimultaneousChessGame('k7/7r/8/8/8/8/R7/7K w - - 0 1');
  round(draw,['a2','a8'],['h7','h1']);
  assert.deepEqual(draw.getState().status,{kind:'both-kings-captured',over:true,winner:null});
});

test('promotion happens only for a surviving executed pawn', () => {
  for (const promotion of ['q','r','b','n']) {
    const game = new SimultaneousChessGame('7k/P7/8/8/8/8/8/7K w - - 0 1');
    round(game,['a7','a8',promotion],['h8','g8']);
    assert.equal(at(game,'a8').type,promotion);
  }
  const blocked = new SimultaneousChessGame('1r5k/P7/8/8/8/8/8/7K w - - 0 1');
  round(blocked,['a7','a8','q'],['b8','a8']);
  assert.equal(at(blocked,'a7').type,'p');
  assert.equal(at(blocked,'a7').frozenUntil,2);
  assert.equal(at(blocked,'a8').type,'r');
});

test('castling may cross a BEF-attacked square when its destination is BEF-safe', () => {
  const game = new SimultaneousChessGame('5r1k/8/8/8/8/8/8/4K2R w K - 0 1');
  const initial = game.getState();
  round(game,['e1','g1'],['h8','g8']);
  assert.equal(at(game,'g1').type,'k');
  assert.equal(at(game,'f1').type,'r');
  game.undo();
  assert.deepEqual(game.getState(),{...initial,canConfigure:false});
});

test('blocked castle freezes both pieces, and a forced pass lets the freeze expire', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/8/8/8/4Kn1R w K - 0 1');
  round(game,['e1','g1'],['h8','g8']);
  assert.equal(at(game,'e1').frozenUntil,2);
  assert.equal(at(game,'h1').frozenUntil,2);
  assert.equal(game.getState().canPass,true);
  game.playMove({pass:true}); submit(game,'g8','f8');
  assert.ok(game.legalMoves('e1').length);
});

test('AFT-only PATH cancels same-round en passant that blocks the double step', () => {
  const game = new SimultaneousChessGame('7k/3p4/8/4P3/8/8/8/7K w - - 0 1');
  round(game,['e5','d6'],['d7','d5']);
  // Previously both executed under BEF-or-AFT PATH. White's arrival on d6
  // now blocks Black's double step AFT; without that step en passant fails.
  assert.equal(at(game,'d6'),undefined);
  assert.equal(at(game,'d5'),undefined);
  assert.equal(at(game,'e5').frozenUntil,2);
  assert.equal(at(game,'d7').frozenUntil,2);
  assert.deepEqual(game.getState().history.map((move) => move.outcome),['cancelled','cancelled']);
  assert.deepEqual(game.getState().history.map((move) => move.captures),[[],[]]);
});

test('undo withdraws a submission or a whole round, and restart restores the initial state', () => {
  const game = new SimultaneousChessGame();
  const initial = game.getState();
  submit(game,'e2','e4'); game.undo();
  assert.deepEqual(game.getState(),{...initial,canConfigure:false});
  round(game,['e2','e4'],['e7','e5']);
  game.undo();
  assert.deepEqual(game.getState(),{...initial,canConfigure:false});
  game.restart(); assert.deepEqual(game.getState(),initial);
});

test('selection and resolution do not depend on which player submits first', () => {
  const whiteFirst = new SimultaneousChessGame(), blackFirst = new SimultaneousChessGame();
  round(whiteFirst,['e2','e4'],['e7','e5']);
  blackFirst.submitMove('black',{from:'e7',to:'e5'});
  assert.equal(blackFirst.getState().history.length,0);
  blackFirst.submitMove('white',{from:'e2',to:'e4'});
  assert.deepEqual(whiteFirst.getState(),blackFirst.getState());
});
