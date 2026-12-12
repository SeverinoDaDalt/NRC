import { InvalidMoveError } from '../game_rules/game-rules.js';

/** Coordinates local player input. The injected rules own move legality. */
export class LocalGameController {
  #game;
  #view;
  #selected = null;
  #orientation = 'white';
  #busy = false;
  #draft = null;
  #requireLock = true;

  /** @param {import('../game_rules/game-rules.js').GameRules} game */
  constructor(game, view, { requireLock = true } = {}) {
    this.#game = game;
    this.#view = view;
    this.#orientation = game.getState().playerColor ?? 'white';
    this.#requireLock = requireLock;
  }

  render(message = '') {
    this.#view.render({
      game: this.#game.getState(),
      selectedSquare: this.#selected,
      legalMoves: this.#selected ? this.#game.legalMoves(this.#selected) : [],
      orientation: this.#orientation,
      busy: this.#busy,
      message,
      draft: this.#draft,
      requireLock: this.#requireLock,
    });
  }

  async selectSquare(square) {
    if (this.#busy) return;
    const state = this.#game.getState();
    if (state.status.over || state.canSubmit === false) return;
    if (this.#selected === square) {
      this.#selected = null;
      this.render();
      return;
    }
    const candidates = this.#selected ? this.#game.legalMoves(this.#selected).filter((move) => move.to === square) : [];
    if (candidates.length) {
      let promotion;
      if (candidates.some((move) => move.promotion)) {
        this.#busy = true;
        this.render();
        try {
          promotion = await this.#view.choosePromotion(state.activeColor, candidates.map((move) => move.promotion));
        } finally {
          this.#busy = false;
        }
        if (!promotion) { this.render(); return; }
      }
      try {
        const move = { from: this.#selected, to: square, ...(promotion ? { promotion } : {}) };
        if (state.mode === 'simultaneous' && this.#requireLock) this.#draft = move;
        else this.#game.playMove(move);
        this.#selected = null;
        this.render();
      } catch (error) {
        if (!(error instanceof InvalidMoveError)) throw error;
        this.render(error.message);
      }
      return;
    }
    const piece = state.board.find((piece) => piece.square === square);
    if (piece?.color === state.activeColor) {
      this.#draft = null;
      this.#selected = square;
      this.render();
    } else {
      this.render(this.#selected ? 'Choose a highlighted square, or select another piece.' : `Select a ${state.activeColor} piece to move.`);
    }
  }

  clearSelection() {
    if (this.#busy) return;
    this.#selected = null;
    this.#draft = null;
    this.render();
  }

  undo() {
    if (this.#busy) return;
    if (!this.#draft) this.#game.undo();
    this.#draft = null;
    this.#selected = null;
    this.render();
  }

  flip() {
    if (this.#busy) return;
    this.#orientation = this.#orientation === 'white' ? 'black' : 'white';
    this.render();
  }

  async newGame() {
    if (this.#busy) return;
    if (this.#game.getState().canUndo || this.#draft) {
      this.#busy = true;
      this.render();
      let confirmed;
      try { confirmed = await this.#view.confirmNewGame(); }
      finally { this.#busy = false; }
      if (!confirmed) { this.render(); return; }
    }
    this.#game.restart();
    this.#selected = null;
    this.#draft = null;
    this.render();
  }

  lockMove() {
    if (this.#busy || !this.#draft) return;
    try {
      this.#game.playMove(this.#draft);
      this.#draft = null;
      this.#selected = null;
      this.render();
    } catch (error) {
      if (!(error instanceof InvalidMoveError)) throw error;
      this.render(error.message);
    }
  }

  pass() {
    if (this.#busy || !this.#game.getState().canPass) return;
    this.#game.playMove({ pass: true });
    this.#draft = null;
    this.#selected = null;
    this.render();
  }

  setRequireLock(enabled) {
    const state = this.#game.getState();
    if (this.#busy || !(state.canConfigureControls ?? state.canConfigure)) return;
    this.#requireLock = Boolean(enabled);
    this.#selected = null;
    this.#draft = null;
    this.render();
  }
}
