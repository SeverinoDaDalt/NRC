import { coordinates } from './variant-position.js';

/**
 * BEF attacks, optionally ignoring the selecting king's vacated origin as a blocker.
 * Other pieces keep their BEF squares; frozen pieces block paths but cannot attack.
 */
export function isBefAttacked(position, square, byColor, vacatedSquare = null) {
  const [tx,ty] = coordinates(square);
  const occupied = new Set(position.board.filter((piece) => piece.square !== vacatedSquare).map((piece) => piece.square));
  return position.board.some((piece) => {
    if (piece.color !== byColor || piece.frozenUntil >= position.round) return false;
    const [x,y] = coordinates(piece.square);
    const dx = tx-x, dy = ty-y;
    if (!dx && !dy) return false;
    if (piece.type === 'p') return Math.abs(dx) === 1 && dy === (byColor === 'white' ? 1 : -1);
    if (piece.type === 'n') return Math.abs(dx)*Math.abs(dy) === 2;
    if (piece.type === 'k') return Math.max(Math.abs(dx),Math.abs(dy)) === 1;
    const diagonal = Math.abs(dx) === Math.abs(dy);
    const straight = dx === 0 || dy === 0;
    if (!(piece.type === 'q' ? diagonal || straight : piece.type === 'b' ? diagonal : straight)) return false;
    const steps = Math.max(Math.abs(dx),Math.abs(dy));
    for (let distance = 1; distance < steps; distance++) {
      const file = String.fromCharCode(97+x+Math.sign(dx)*distance);
      const rank = y+Math.sign(dy)*distance+1;
      if (occupied.has(`${file}${rank}`)) return false;
    }
    return true;
  });
}
