/**
 * UI-facing rules contract. Implementations own all game state and legality.
 * The UI depends on these plain data objects, never on a third-party engine.
 *
 * @typedef {'white'|'black'} Color
 * @typedef {'p'|'n'|'b'|'r'|'q'|'k'} PieceType
 * @typedef {{square: string, type: PieceType, color: Color}} Piece
 * @typedef {{from: string, to: string, promotion?: string}} MoveInput
 * @typedef {{from: string, to: string, color: Color, defenderId: string, protectedId: string}} DefenseMove
 * @typedef {MoveInput & {color: Color, piece: PieceType}} CandidateMove
 * @typedef {CandidateMove & {san: string, captured?: PieceType, captures?: PieceType[], round?: number, outcome?: string, reason?: string}} PlayedMove
 * @typedef {{kind: string, over: boolean, winner: Color|null}} GameStatus
 * @typedef {{board: Piece[], activeColor: Color, status: GameStatus, history: PlayedMove[], lastMove: PlayedMove|null, moveNumber: number, canUndo: boolean, mode?: 'simultaneous', submittedColors?: Color[], lastRound?: PlayedMove[], canPass?: boolean, rulesVersion?: string, canConfigure?: boolean}} GameState
 *
 * @typedef {object} GameRules
 * @property {() => GameState} getState Returns a detached snapshot.
 * @property {(square: string) => CandidateMove[]} legalMoves Returns available candidates. Variant predictions may fail on resolution.
 * @property {(move: MoveInput|{pass: true}) => CandidateMove} playMove Applies a standard move or privately submits a variant move; throws InvalidMoveError on invalid input.
 * @property {() => boolean|Promise<void>} undo Takes back a local move/submission/round, or requests a consensual network undo.
 * @property {() => void} restart Restores the initial position.
 * @property {(color: Color, defense: MoveInput|{pass: true}) => DefenseMove} [submitDefense] Commits a private guard or skip after both attacks.
 * @property {(color: Color) => boolean} [withdrawAttack] Changes an attack until that player's defense is committed.
 */

export class InvalidMoveError extends Error {
  constructor(message = 'That move is not legal.') {
    super(message);
    this.name = 'InvalidMoveError';
  }
}
