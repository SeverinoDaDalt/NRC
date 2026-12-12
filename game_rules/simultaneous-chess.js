import { InvalidMoveError } from './game-rules.js';
import { createPosition } from './variant-position.js';
import { candidateMoves } from './variant-moves.js';
import { resolveRound } from './simultaneous-resolution.js';

/** Owns submissions and round history. Pending move coordinates stay private. */
export class SimultaneousChessGame {
  #position;
  #initial;
  #pending = [];
  #history = [];
  #undo = [];
  #settingsLocked = false;

  constructor(fen) {
    this.#initial = createPosition(fen);
    this.#position = structuredClone(this.#initial);
  }

  getState() {
    const kings = this.#position.board.filter((piece) => piece.type === 'k');
    const over = kings.length < 2;
    const activeColor = this.#pending.some((move) => move.color === 'white') ? 'black' : 'white';
    return structuredClone({
      mode: 'simultaneous', board: this.#position.board,
      rulesVersion: 'bef-aft-v1', canConfigure: !this.#settingsLocked,
      activeColor, submittedColors: this.#pending.map((move) => move.color),
      status: { kind: over ? kings.length ? 'king-captured' : 'both-kings-captured' : 'planning', over, winner: over && kings.length ? kings[0].color : null },
      history: this.#history, lastMove: null, lastRound: this.#history.slice(-2),
      moveNumber: this.#position.round, canUndo: this.#pending.length > 0 || this.#undo.length > 0,
      canPass: !over && !this.#position.board.some((piece) => piece.color === activeColor && candidateMoves(this.#position, piece).length),
    });
  }

  legalMoves(square, color = this.getState().activeColor) {
    const state = this.getState();
    if (state.status.over || this.#pending.some((move) => move.color === color)) return [];
    const piece = this.#position.board.find((piece) => piece.square === square && piece.color === color);
    return candidateMoves(this.#position, piece);
  }

  playMove(input) {
    return this.submitMove(this.getState().activeColor, input);
  }

  /** Color-addressed API accepts either submission order for future remote players. */
  submitMove(color, input) {
    const state = this.getState();
    if (state.status.over) throw new InvalidMoveError('The game is over.');
    if (!['white', 'black'].includes(color) || this.#pending.some((move) => move.color === color)) throw new InvalidMoveError('This side has already submitted or is invalid.');
    let move;
    const canPass = !this.#position.board.some((piece) => piece.color === color && candidateMoves(this.#position, piece).length);
    if (input?.pass && canPass) move = { pass: true, color };
    else move = this.legalMoves(input?.from, color).find((candidate) => candidate.to === input?.to && candidate.promotion === input?.promotion);
    if (!move) throw new InvalidMoveError('Choose an available piece and a valid move shape.');
    this.#settingsLocked = true;
    this.#pending.push(structuredClone(move));
    if (this.#pending.length === 2) {
      const result = resolveRound(this.#position, ['white', 'black'].map((color) => this.#pending.find((move) => move.color === color)));
      this.#undo.push({ position: this.#position, history: this.#history });
      this.#position = result.position;
      this.#history = [...this.#history, ...result.history];
      this.#pending = [];
    }
    return structuredClone(move);
  }

  undo() {
    if (this.#pending.length) { this.#pending = []; return true; }
    const previous = this.#undo.pop();
    if (!previous) return false;
    this.#position = previous.position;
    this.#history = previous.history;
    return true;
  }

  restart() {
    this.#position = structuredClone(this.#initial);
    this.#pending = [];
    this.#history = [];
    this.#undo = [];
    this.#settingsLocked = false;
  }

}
