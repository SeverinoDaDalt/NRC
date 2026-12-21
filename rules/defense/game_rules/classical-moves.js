import { coordinates, squareAt } from './variant-position.js';

const diagonal = [[1,1],[1,-1],[-1,1],[-1,-1]];
const straight = [[1,0],[-1,0],[0,1],[0,-1]];
const knight = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];

/** Geometry shared by CLA selection and BEF/AFT execution; PATH excludes target. */
export function moveShapes(position, piece) {
  if (!piece || piece.frozenUntil >= position.round) return [];
  const [x,y] = coordinates(piece.square);
  const moves = [];
  function add(to, path = [], flags = {}) {
    if (!to) return;
    const move = {from:piece.square, to, piece:piece.type, color:piece.color, path, ...flags};
    if (piece.type === 'p' && to[1] === (piece.color === 'white' ? '8' : '1')) {
      for (const promotion of ['q','r','b','n']) moves.push({...move,promotion});
    } else moves.push(move);
  }
  if (piece.type === 'p') {
    const step = piece.color === 'white' ? 1 : -1;
    add(squareAt(x,y+step), [], {pawnStraight:true});
    if (y === (piece.color === 'white' ? 1 : 6)) add(squareAt(x,y+2*step), [squareAt(x,y+step)], {pawnStraight:true,doubleStep:true});
    for (const dx of [-1,1]) add(squareAt(x+dx,y+step), [], {pawnDiagonal:true});
  } else if (['n','k'].includes(piece.type)) {
    for (const [dx,dy] of piece.type === 'n' ? knight : [...diagonal,...straight]) add(squareAt(x+dx,y+dy));
    if (piece.type === 'k') {
      const rank = piece.color === 'white' ? '1' : '8';
      if (piece.square === `e${rank}`) for (const [right, rookFile, target, rookTo, files] of [
        [piece.color === 'white' ? 'K' : 'k','h','g','f',['f','g']],
        [piece.color === 'white' ? 'Q' : 'q','a','c','d',['d','c','b']],
      ]) {
        const rook = position.board.find((other) => other.square === `${rookFile}${rank}` && other.type === 'r' && other.color === piece.color && other.frozenUntil < position.round);
        if (position.rights.includes(right) && rook) add(`${target}${rank}`, files.map((file) => `${file}${rank}`), {castle:{id:rook.id,from:rook.square,to:`${rookTo}${rank}`}});
      }
    }
  } else {
    const directions = piece.type === 'b' ? diagonal : piece.type === 'r' ? straight : [...diagonal,...straight];
    for (const [dx,dy] of directions) {
      const path = [];
      for (let distance = 1; distance < 8; distance++) {
        const to = squareAt(x+dx*distance,y+dy*distance);
        if (!to) break;
        add(to,[...path]); path.push(to);
      }
    }
  }
  return moves;
}

export function pathClear(position, move) {
  return !position.board.some((piece) => move.path.includes(piece.square));
}

/** Eligible en-passant target must still be adjacent to the moving pawn. */
export function enPassantTarget(position, move) {
  if (!move.pawnDiagonal || position.board.some((piece) => piece.square === move.to)) return null;
  const entry = position.enPassant.find((entry) => entry.to === move.to && entry.color !== move.color);
  return entry ? position.board.find((piece) => piece.id === entry.id && piece.type === 'p' && piece.color !== move.color && piece.square === `${move.to[0]}${move.from[1]}`) ?? null : null;
}

/** CLA ignores king attack/check, but otherwise requires normal occupancy. */
export function isClassicalMove(position, move) {
  const piece = position.board.find((piece) => piece.square === move.from && piece.type === move.piece && piece.color === move.color);
  if (!piece || piece.frozenUntil >= position.round || !pathClear(position,move)) return false;
  const target = position.board.find((piece) => piece.square === move.to);
  if (move.castle) {
    const rook = position.board.find((piece) => piece.id === move.castle.id && piece.square === move.castle.from && piece.type === 'r' && piece.color === move.color);
    return !target && Boolean(rook && rook.frozenUntil < position.round);
  }
  if (move.pawnStraight) return !target;
  if (move.pawnDiagonal) return Boolean(target ? target.color !== move.color : enPassantTarget(position,move));
  return !target || target.color !== move.color;
}

export function classicalMoves(position, color) {
  return position.board.filter((piece) => piece.color === color).flatMap((piece) => moveShapes(position,piece).filter((move) => isClassicalMove(position,move)));
}
