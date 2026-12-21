import { InvalidMoveError } from './game-rules.js';
import { createPosition } from './variant-position.js';
import { candidateMoves } from './variant-moves.js';
import { resolveRound } from './simultaneous-resolution.js';
import { defenseMoves, validateDefense, defensePosition } from './defense-moves.js';
import { isThreefold } from './repetition.js';

/** Owns submissions and round history. Pending move coordinates stay private. */
export class SimultaneousChessGame {
  #position;
  #initial;
  #pending = [];
  #history = [];
  #undo = [];
  #settingsLocked = false;
  #defenseEnabled;
  #defenses = [];

  constructor(fen, { defense = true } = {}) {
    this.#initial = createPosition(fen);
    this.#position = structuredClone(this.#initial);
    this.#defenseEnabled = defense;
  }

  getState() {
    const kings = this.#position.board.filter((piece) => piece.type === 'k');
    const captured = kings.length < 2;
    const repeated = this.#defenseEnabled && isThreefold(this.#position);
    const over = captured || repeated;
    const phase = this.#defenseEnabled && this.#pending.length === 2 ? 'defense' : 'attack';
    const activeColor = (phase === 'defense' ? this.#defenses : this.#pending).some((move) => move.color === 'white') ? 'black' : 'white';
    const canWithdrawAttack = this.#defenseEnabled && this.#pending.some((move) => move.color === activeColor) && !this.#defenses.some((guard) => guard.color === activeColor);
    return structuredClone({
      mode: 'simultaneous', board: this.#position.board,
      rulesVersion: this.#defenseEnabled ? 'bef-aft-defense-v5' : 'bef-aft-v1', canConfigure: !this.#settingsLocked,
      ...(this.#defenseEnabled ? {phase,defenseSubmittedColors:this.#defenses.map((guard) => guard.color),canWithdrawAttack} : {}),
      activeColor, submittedColors: this.#pending.map((move) => move.color),
      status: { kind: captured ? kings.length ? 'king-captured' : 'both-kings-captured' : repeated ? 'threefold-repetition' : 'planning', over, winner: captured && kings.length ? kings[0].color : null },
      ...(this.#defenseEnabled ? {repetitionCount:this.#position.repetitionCount} : {}),
      history: this.#history, lastMove: null, lastRound: this.#history.slice(-2),
      moveNumber: this.#position.round, canUndo: this.#pending.length ? this.#defenseEnabled ? canWithdrawAttack : true : this.#undo.length > 0,
      canPass: !over && (phase === 'defense' || !this.#position.board.some((piece) => piece.color === activeColor && candidateMoves(this.#position, piece).length)),
    });
  }

  /** Viewer-addressed private preview; getState remains free of pending coordinates. */
  defensePreview(color) {
    if (this.getState().phase !== 'defense') return null;
    const attack = this.#pending.find((move) => move.color === color);
    return attack ? structuredClone(defensePosition(this.#position,attack).board) : null;
  }

  legalMoves(square, color = this.getState().activeColor) {
    const state = this.getState();
    if (state.status.over) return [];
    if (state.phase === 'defense') return this.#defenses.some((guard) => guard.color === color) ? [] : defenseMoves(this.#position,color,this.#pending.find((move) => move.color === color)).filter((guard) => guard.from === square);
    if (this.#pending.some((move) => move.color === color)) return [];
    const piece = this.#position.board.find((piece) => piece.square === square && piece.color === color);
    return candidateMoves(this.#position, piece);
  }

  playMove(input) {
    if (this.getState().phase === 'defense') return this.submitDefense(this.getState().activeColor,input);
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
    if (this.#pending.length === 2 && !this.#defenseEnabled) this.#resolve();
    return structuredClone(move);
  }

  submitDefense(color,input) {
    const state = this.getState();
    if (state.status.over || state.phase !== 'defense' || this.#defenses.some((guard) => guard.color === color)) throw new InvalidMoveError('Wait for both attacks, then choose your defense once.');
    const guard = validateDefense(this.#position,color,input,this.#pending.find((move) => move.color === color));
    this.#defenses.push(guard);
    if (this.#defenses.length === 2) this.#resolve();
    return structuredClone(guard);
  }

  /** Withdraw only your attack, while your defense is still uncommitted. */
  withdrawAttack(color) {
    if (this.#defenses.some((guard) => guard.color === color)) throw new InvalidMoveError('Your defense is already committed.');
    const index = this.#pending.findIndex((move) => move.color === color);
    if (index < 0) return false;
    this.#pending.splice(index,1);
    return true;
  }

  #resolve() {
      const result = resolveRound(this.#position, ['white', 'black'].map((color) => this.#pending.find((move) => move.color === color)),this.#defenses);
      this.#undo.push({ position: this.#position, history: this.#history });
      this.#position = result.position;
      this.#history = [...this.#history, ...result.history];
      this.#pending = [];
      this.#defenses = [];
  }

  undo() {
    if (this.#pending.length) {
      if (this.#defenses.length) throw new InvalidMoveError('A defense has been committed; finish the round before undoing it.');
      this.#pending = []; return true;
    }
    const previous = this.#undo.pop();
    if (!previous) return false;
    this.#position = previous.position;
    this.#history = previous.history;
    return true;
  }

  restart() {
    this.#position = structuredClone(this.#initial);
    this.#pending = [];
    this.#defenses = [];
    this.#history = [];
    this.#undo = [];
    this.#settingsLocked = false;
  }

}
