import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimultaneousChessGame } from './simultaneous-chess.js';
import { InvalidMoveError } from './game-rules.js';
const at = (game,square) => game.getState().board.find((piece) => piece.square === square);
const submit = (game,from,to,promotion) => game.playMove({from,to,...(promotion ? {promotion} : {})});
const round = (game,white,black) => {submit(game,...white);submit(game,...black);};

test('user king rule: BEF-attacked destinations cannot be selected, even if an attacker could leave', () => {
  const game = new SimultaneousChessGame('4r2k/8/8/8/8/8/8/4K3 w - - 0 1');
  const before = game.getState();
  assert.equal(game.legalMoves('e1').some((move) => move.to === 'e2'),false);
  assert.throws(() => submit(game,'e1','e2'),InvalidMoveError);
  assert.deepEqual(game.getState(),before);
});

test('user BEF-only king rule: a destination attacked only AFT remains selectable', () => {
  const game = new SimultaneousChessGame('k6r/8/8/8/8/8/8/4K3 w - - 0 1');
  round(game,['e1','d1'],['h8','d8']);
  assert.equal(at(game,'d1').type,'k');
  assert.equal(at(game,'d8').type,'r');
});

test('BEF king captures cannot land on a defended enemy piece', () => {
  const defended = new SimultaneousChessGame('k5r1/8/8/8/8/8/6p1/7K w - - 0 1');
  assert.equal(defended.legalMoves('h1').some((move) => move.to === 'g2'),false);
  const undefended = new SimultaneousChessGame('7k/8/8/8/8/8/6p1/7K w - - 0 1');
  assert.equal(undefended.legalMoves('h1').some((move) => move.to === 'g2'),true);
});

test('BEF king destinations use pawn diagonal attacks, not frontal pawn movement', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/8/8/5p2/7K w - - 0 1');
  assert.equal(game.legalMoves('h1').some((move) => move.to === 'g1'),false);
  assert.equal(game.legalMoves('h1').some((move) => move.to === 'h2'),true);
});

test('castling cannot choose a BEF-attacked destination', () => {
  const game = new SimultaneousChessGame('6rk/8/8/8/8/8/8/4K2R w K - 0 1');
  assert.equal(game.legalMoves('e1').some((move) => move.to === 'g1'),false);
});

test('user Bf1-b5 and b6-b5: bishop arrives, frontal pawn cancels and freezes', () => {
  const game = new SimultaneousChessGame('7k/8/1p6/8/8/8/8/5B1K w - - 0 1');
  round(game,['f1','b5'],['b6','b5']);
  assert.equal(at(game,'b5').type,'b');
  assert.equal(at(game,'b5').color,'white');
  assert.equal(at(game,'b6').type,'p');
  assert.equal(at(game,'b6').frozenUntil,2);
  assert.deepEqual(game.getState().history.map((move) => move.outcome),['moved','cancelled']);
});

test('user b4-b5 and c5xb4: both pawns move without capturing each other', () => {
  const game = new SimultaneousChessGame('7k/8/8/2p5/1P6/8/8/7K w - - 0 1');
  round(game,['b4','b5'],['c5','b4']);
  assert.equal(at(game,'b5').color,'white');
  assert.equal(at(game,'b4').color,'black');
  assert.equal(at(game,'c5'),undefined);
  assert.deepEqual(game.getState().history.map((move) => move.captures),[[],[]]);
});

test('user Bf1xd3 and Bd3xf1: both bishops swap without captures', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/8/3b4/8/5B1K w - - 0 1');
  round(game,['f1','d3'],['d3','f1']);
  assert.equal(at(game,'d3').color,'white');
  assert.equal(at(game,'f1').color,'black');
  assert.deepEqual(game.getState().history.map((move) => move.captures),[[],[]]);
});

test('user Bf1-c4 defending white c4 against d5xc4: bishop is the sole participant survivor', () => {
  const game = new SimultaneousChessGame('7k/8/8/3p4/2P5/8/8/5B1K w - - 0 1');
  round(game,['f1','c4'],['d5','c4']);
  const survivors = game.getState().board.filter((piece) => piece.type !== 'k');
  assert.equal(survivors.length,1);
  assert.equal(survivors[0].square,'c4');
  assert.equal(survivors[0].type,'b');
  assert.equal(survivors[0].color,'white');
  assert.deepEqual(game.getState().history.map((move) => move.captures),[['p'],['p']]);
});

test('user A2/A6 rook position: moving sideways clears the route to A7 or A8', () => {
  for (const target of ['a7','a8']) {
    const game = new SimultaneousChessGame('7k/8/r7/8/8/8/R7/7K w - - 0 1');
    round(game,['a2',target],['a6','b6']);
    assert.equal(at(game,target).color,'white');
    assert.equal(at(game,'b6').color,'black');
  }
});

test('user A2/A6 rook position: AFT-only PATH cancels the mutually dependent following moves', () => {
  const game = new SimultaneousChessGame('7k/8/r7/8/8/8/R7/7K w - - 0 1');
  round(game,['a2','a7'],['a6','a8']);
  // Preserve the original example: BEF-or-AFT allowed both, but A2-A7 now
  // blocks A6-A8's PATH AFT. Without A6-A8, A6 blocks A2-A7. Both freeze.
  assert.equal(at(game,'a7'),undefined);
  assert.equal(at(game,'a8'),undefined);
  assert.equal(at(game,'a2').frozenUntil,2);
  assert.equal(at(game,'a6').frozenUntil,2);
  assert.deepEqual(game.getState().history.map((move) => move.outcome),['cancelled','cancelled']);
});

test('user reciprocal-rook example now follows vacated AFT targets without a special toggle', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/r7/8/8/R6K w - - 0 1');
  round(game,['a1','a4'],['a4','a1']);
  assert.equal(at(game,'a4').color,'white');
  assert.equal(at(game,'a1').color,'black');
  assert.deepEqual(game.getState().history.map((move) => move.captures),[[],[]]);
});

test('user frontal pawn/non-pawn collision: non-pawn arrives while pawn stays and freezes', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/8/3r4/4P3/7K w - - 0 1');
  round(game,['e2','e3'],['d3','e3']);
  assert.equal(at(game,'e2').type,'p');
  assert.equal(at(game,'e2').frozenUntil,2);
  assert.equal(at(game,'e3').type,'r');
});

test('user diagonal pawn/non-pawn collision: both capturing arrivals are removed', () => {
  const game = new SimultaneousChessGame('7k/8/8/3r4/8/8/4P3/7K w - - 0 1');
  round(game,['e2','d3'],['d5','d3']);
  assert.equal(at(game,'e2'),undefined);
  assert.equal(at(game,'d5'),undefined);
  assert.equal(at(game,'d3'),undefined);
  assert.deepEqual(game.getState().history.map((move) => move.outcome),['captured','captured']);
});

// Concrete user-supplied cases. Preserve these positions when rules change;
// update expected outcomes explicitly when a new rule intentionally supersedes one.

test('user four-pawn example selects and executes the frontal swap without capture', () => {
  const game = new SimultaneousChessGame('7k/8/8/3pp3/3PP3/8/8/7K w - - 0 1');
  assert.ok(game.legalMoves('d4').some((move) => move.to === 'd5'));
  round(game,['d4','d5'],['d5','d4']);
  assert.equal(at(game,'d5').color,'white');
  assert.equal(at(game,'d4').color,'black');
  assert.equal(at(game,'e4').color,'white');
  assert.equal(at(game,'e5').color,'black');
  assert.deepEqual(game.getState().history.map((move) => move.captures),[[],[]]);
});

test('without diagonal CLA targets a frontal pawn swap cannot be selected', () => {
  const game = new SimultaneousChessGame('7k/8/8/3p4/3P4/8/8/7K w - - 0 1');
  assert.equal(game.legalMoves('d4').some((move) => move.to === 'd5'),false);
  assert.throws(() => submit(game,'d4','d5'),InvalidMoveError);
});

test('forward pawns competing for one empty square cancel/freeze both and thaw after a round', () => {
  const game = new SimultaneousChessGame('7k/8/3p4/8/3P4/8/8/7K w - - 0 1');
  round(game,['d4','d5'],['d6','d5']);
  assert.equal(at(game,'d5'),undefined);
  assert.equal(at(game,'d4').frozenUntil,2);
  assert.equal(at(game,'d6').frozenUntil,2);
  assert.deepEqual(game.legalMoves('d4'),[]);
  round(game,['h1','g1'],['h8','g8']);
  assert.ok(game.legalMoves('d4').length);
});

test('rooks landing together capture each other through separate AFT evaluations', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/3r4/8/8/R6K w - - 0 1');
  round(game,['a1','d1'],['d4','d1']);
  assert.equal(at(game,'a1'),undefined);
  assert.equal(at(game,'d4'),undefined);
  assert.equal(at(game,'d1'),undefined);
  assert.deepEqual(game.getState().history.map((move) => move.captures),[['r'],['r']]);
});

test('f7 pawn without a diagonal capture cannot provide a CLA witness for Qf3-f8', () => {
  const game = new SimultaneousChessGame('r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
  assert.equal(game.legalMoves('f3').some((move) => move.to === 'f8'),false);
});

test('diagonal pawn keeps moving if its original enemy leaves, but a missed empty prediction freezes', () => {
  const follow = new SimultaneousChessGame('7k/8/8/8/8/3r4/4P3/7K w - - 0 1');
  round(follow,['e2','d3'],['d3','d4']);
  assert.equal(at(follow,'d3').color,'white');
  assert.deepEqual(follow.getState().history[0].captures,[]);
  const miss = new SimultaneousChessGame('7k/8/8/3r4/8/8/4P3/7K w - - 0 1');
  round(miss,['e2','d3'],['d5','c5']);
  assert.equal(at(miss,'e2').frozenUntil,2);
});

test('friendly-square defense preserves the arriving defender through general BEF/AFT target identity', () => {
  const game = new SimultaneousChessGame('7k/8/8/8/2r5/8/8/R1B4K w - - 0 1');
  round(game,['a1','c1'],['c4','c1']);
  // This example exposed an incorrect projection/expectation; BEF/AFT rules
  // are unchanged. The arriving defender never captures its friendly occupant.
  assert.equal(at(game,'c1').type,'r');
  assert.equal(at(game,'c1').color,'white');
  assert.deepEqual(game.getState().history.map((move) => move.captures),[['r'],['b']]);
  assert.equal(at(game,'a1'),undefined);
  assert.equal(at(game,'c4'),undefined);
});
