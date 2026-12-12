import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StandardChessGame } from './standard-chess.js';
import { InvalidMoveError } from './game-rules.js';

const move = (game, from, to, promotion) => game.playMove({ from, to, ...(promotion ? { promotion } : {}) });
const pieceAt = (game, square) => game.getState().board.find((piece) => piece.square === square);

test('initial position, turn enforcement, legal hints, and detached snapshots', () => {
  const game = new StandardChessGame();
  assert.equal(game.getState().board.length, 32);
  assert.equal(game.getState().activeColor, 'white');
  assert.deepEqual(game.legalMoves('e2').map((move) => move.to).sort(), ['e3', 'e4']);
  assert.deepEqual(game.legalMoves('e7'), []);
  assert.deepEqual(game.legalMoves('invalid'), []);
  const before = game.getState();
  assert.throws(() => move(game, 'e2', 'e5'), InvalidMoveError);
  assert.deepEqual(game.getState(), before);
  move(game, 'e2', 'e4');
  assert.equal(game.getState().activeColor, 'black');
  assert.equal(game.getState().lastMove.san, 'e4');
  const snapshot = game.getState();
  snapshot.board[0].color = 'white';
  snapshot.history[0].san = 'tampered';
  snapshot.status.over = true;
  assert.notDeepEqual(game.getState(), snapshot);
  assert.equal(game.getState().lastMove.san, 'e4');
});

test('both castling sides move the rook, and undo restores castling rights', () => {
  const game = new StandardChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const before = game.getState();
  assert.equal(move(game, 'e1', 'g1').san, 'O-O');
  assert.equal(pieceAt(game, 'f1').type, 'r');
  assert.equal(pieceAt(game, 'h1'), undefined);
  assert.equal(move(game, 'e8', 'c8').san, 'O-O-O');
  assert.equal(pieceAt(game, 'd8').type, 'r');
  game.undo(); game.undo();
  assert.deepEqual(game.getState(), before);
});

test('a pinned piece cannot expose its king, and castling through check is illegal', () => {
  const pinned = new StandardChessGame('k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1');
  assert.throws(() => move(pinned, 'e2', 'd2'), InvalidMoveError);
  const castle = new StandardChessGame('k4r2/8/8/8/8/8/8/4K2R w K - 0 1');
  assert.throws(() => move(castle, 'e1', 'g1'), InvalidMoveError);
});

test('en passant captures the passed pawn and can be undone', () => {
  const game = new StandardChessGame();
  move(game, 'e2', 'e4'); move(game, 'a7', 'a6');
  move(game, 'e4', 'e5'); move(game, 'd7', 'd5');
  const before = game.getState();
  assert.equal(move(game, 'e5', 'd6').captured, 'p');
  assert.equal(pieceAt(game, 'd5'), undefined);
  assert.equal(pieceAt(game, 'd6').color, 'white');
  game.undo();
  assert.deepEqual(game.getState(), before);
  assert.ok(game.legalMoves('e5').some((move) => move.to === 'd6'));
});

test('en passant expires after an intervening move', () => {
  const game = new StandardChessGame('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
  move(game, 'e1', 'f1'); move(game, 'e8', 'f8');
  assert.throws(() => move(game, 'e5', 'd6'), InvalidMoveError);
});

test('promotion requires an explicit piece and supports every underpromotion', () => {
  for (const promotion of ['q', 'r', 'b', 'n']) {
    const game = new StandardChessGame('7k/P7/8/8/8/8/8/7K w - - 0 1');
    assert.deepEqual(game.legalMoves('a7').map((move) => move.promotion).sort(), ['b', 'n', 'q', 'r']);
    assert.throws(() => move(game, 'a7', 'a8'), InvalidMoveError);
    assert.throws(() => move(game, 'a7', 'a8', 'k'), InvalidMoveError);
    move(game, 'a7', 'a8', promotion);
    assert.equal(pieceAt(game, 'a8').type, promotion);
    game.undo();
    assert.equal(pieceAt(game, 'a7').type, 'p');
  }
});

test('checkmate ends play, and undo reopens the game', () => {
  const game = new StandardChessGame();
  move(game, 'f2', 'f3'); move(game, 'e7', 'e5');
  move(game, 'g2', 'g4'); move(game, 'd8', 'h4');
  assert.deepEqual(game.getState().status, { kind: 'checkmate', over: true, winner: 'black' });
  assert.deepEqual(game.legalMoves('e1'), []);
  assert.throws(() => move(game, 'a2', 'a3'), InvalidMoveError);
  game.undo();
  assert.equal(game.getState().status.over, false);
});

test('check is reported and only moves resolving it are legal', () => {
  const game = new StandardChessGame('k3r3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(game.getState().status.kind, 'check');
  assert.throws(() => move(game, 'e1', 'e2'), InvalidMoveError);
  move(game, 'e1', 'f1');
  assert.equal(game.getState().status.kind, 'playing');
});

test('stalemate, insufficient material, and the fifty-move rule are distinct draws', () => {
  for (const [fen, kind] of [
    ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'stalemate'],
    ['7k/8/6K1/8/8/8/8/8 w - - 0 1', 'insufficient-material'],
    ['7k/8/6K1/8/8/8/8/R7 w - - 100 51', 'fifty-move'],
  ]) {
    const game = new StandardChessGame(fen);
    assert.deepEqual(game.getState().status, { kind, over: true, winner: null });
  }
});

test('threefold repetition uses full move history and undo restores play', () => {
  const game = new StandardChessGame();
  for (let repetition = 0; repetition < 2; repetition++) {
    move(game, 'g1', 'f3'); move(game, 'g8', 'f6');
    move(game, 'f3', 'g1'); move(game, 'f6', 'g8');
  }
  assert.equal(game.getState().status.kind, 'threefold-repetition');
  game.undo();
  assert.equal(game.getState().status.over, false);
});

test('restart clears history and empty undo is harmless', () => {
  const game = new StandardChessGame();
  const initial = game.getState();
  assert.equal(game.undo(), false);
  move(game, 'e2', 'e4'); move(game, 'e7', 'e5');
  game.restart();
  assert.deepEqual(game.getState(), initial);
});
