import { InvalidMoveError } from '../game_rules/game-rules.js';

export async function roomRequest(path, { token, data } = {}) {
  const response = await fetch(path, { method: data === undefined ? 'GET' : 'POST', headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
  }, ...(data !== undefined ? { body: JSON.stringify(data) } : {}), signal: AbortSignal.timeout(6000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not reach the host.');
  return result;
}

/** Client projection. It never executes rules or reveals an opponent's submission. */
export class RemoteChessGame {
  #session;
  #state;
  #timer;
  #posting = false;
  #polling = false;
  #closed = false;
  #submitted = false;
  onChange = () => {};

  constructor(session, state) { this.#session = session; this.#state = state; }
  getState() { return structuredClone({ ...this.#state, canSubmit: this.#state.canSubmit && !this.#posting, canConfigureControls: !this.#submitted && !this.#state.submittedColors.includes(this.#state.playerColor) && this.#state.moveNumber === 1 }); }
  legalMoves(square) { return this.#state.canSubmit && !this.#posting ? this.#state.availableMoves.filter((move) => move.from === square) : []; }
  start() { this.#timer = setInterval(() => void this.#poll(), 800); }
  stop() { this.#closed = true; clearInterval(this.#timer); }
  #accept(state) {
    if (this.#closed || state.revision < this.#state.revision) return;
    this.#state = state;
    this.onChange();
  }
  async #poll() {
    if (this.#posting || this.#polling || this.#closed) return;
    this.#polling = true;
    try { this.#accept(await roomRequest(`/api/rooms/${this.#session.code}/state`, {token:this.#session.token})); }
    catch (error) { this.#state.canSubmit = false; this.onChange(`Connection lost. Retrying… ${error.message}`); }
    finally { this.#polling = false; }
  }
  playMove(move) {
    if (this.#posting || !this.#state.canSubmit) throw new InvalidMoveError('Wait for the opponent or the next round.');
    this.#posting = true; this.#submitted = true;
    this.#state.canSubmit = false;
    void roomRequest(`/api/rooms/${this.#session.code}/move`, {token:this.#session.token, data:{round:this.#state.moveNumber, move}})
      .then((state) => this.#accept(state))
      .catch(async (error) => {
        if (this.#closed) return;
        // A dropped reply may follow an accepted move; fetch authoritative state,
        // never retry a move into the next round.
        try { this.#accept(await roomRequest(`/api/rooms/${this.#session.code}/state`, {token:this.#session.token})); } catch {}
        this.onChange(error.message);
      }).finally(() => { this.#posting = false; if (!this.#closed) this.onChange(); });
    return move;
  }
  undo() { return false; }
  restart() { throw new InvalidMoveError('Leave this match and create a new room for a new game.'); }
}
