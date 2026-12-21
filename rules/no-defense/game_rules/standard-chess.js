import { Chess } from './vendor/chess.js/chess.js';
import { InvalidMoveError } from './game-rules.js';

const colorName = (color) => color === 'w' ? 'white' : 'black';
const isSquare = (square) => typeof square === 'string' && /^[a-h][1-8]$/.test(square);

function describeMove(move) {
  return {
    from: move.from,
    to: move.to,
    color: colorName(move.color),
    piece: move.piece,
    san: move.san,
    ...(move.promotion ? { promotion: move.promotion } : {}),
    ...(move.captured ? { captured: move.captured } : {}),
  };
}

/** Standard chess adapter. No DOM, storage, transport, or player-input logic. */
export class StandardChessGame {
  #engine;
  #initialFen;

  /** Optional FEN supports rules tests and future position setup. */
  constructor(fen) {
    this.#engine = fen ? new Chess(fen) : new Chess();
    this.#initialFen = this.#engine.fen();
  }

  getState() {
    const history = this.#engine.history({ verbose: true }).map(describeMove);
    return {
      board: this.#engine.board().flat().filter(Boolean).map(({ square, type, color }) => ({ square, type, color: colorName(color) })),
      activeColor: colorName(this.#engine.turn()),
      status: this.#status(),
      history,
      lastMove: history.at(-1) ?? null,
      moveNumber: this.#engine.moveNumber(),
      canUndo: history.length > 0,
    };
  }

  legalMoves(square) {
    if (!isSquare(square) || this.#status().over) return [];
    return this.#engine.moves({ square, verbose: true }).map(describeMove);
  }

  playMove(move) {
    if (this.#status().over) throw new InvalidMoveError('The game is over. Undo a move or start a new game.');
    if (!move || !isSquare(move.from) || !isSquare(move.to)) throw new InvalidMoveError();
    // Validate before mutating, including an explicit choice on promotion.
    const legal = this.legalMoves(move.from).find((candidate) =>
      candidate.to === move.to && candidate.promotion === move.promotion);
    if (!legal) throw new InvalidMoveError();
    return describeMove(this.#engine.move({ from: legal.from, to: legal.to, ...(legal.promotion ? { promotion: legal.promotion } : {}) }));
  }

  undo() {
    return this.#engine.undo() !== null;
  }

  restart() {
    this.#engine = new Chess(this.#initialFen);
  }

  #status() {
    let kind = 'playing';
    let winner = null;
    if (this.#engine.isCheckmate()) {
      kind = 'checkmate';
      winner = this.#engine.turn() === 'w' ? 'black' : 'white';
    } else if (this.#engine.isStalemate()) kind = 'stalemate';
    else if (this.#engine.isInsufficientMaterial()) kind = 'insufficient-material';
    else if (this.#engine.isThreefoldRepetition()) kind = 'threefold-repetition';
    else if (this.#engine.isDrawByFiftyMoves()) kind = 'fifty-move';
    else if (this.#engine.isCheck()) kind = 'check';
    return { kind, winner, over: !['playing', 'check'].includes(kind) };
  }
}
