import { selectableMoves } from './rule-analysis.js';

/** Rule 1: selectable iff CLA-valid after at least one opponent CLA move. */
export function candidateMoves(position, piece) {
  return piece ? selectableMoves(position,piece.color).filter((move) => move.from === piece.square) : [];
}
