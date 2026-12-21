import { initializeRepetition } from './repetition.js';

export const opposite = (color) => color === 'white' ? 'black' : 'white';
export const coordinates = (square) => [square.charCodeAt(0) - 97, Number(square[1]) - 1];
export const squareAt = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8 ? `${String.fromCharCode(97 + x)}${y + 1}` : null;
export const INITIAL_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Parse position setup without imposing standard chess's king/check legality. */
export function createPosition(fen = INITIAL_POSITION) {
  const [placement, , rights = '-'] = fen.split(' ');
  const ranks = placement.split('/');
  if (ranks.length !== 8) throw new Error('Position must contain eight ranks.');
  const board = [];
  ranks.forEach((rank, row) => {
    let file = 0;
    for (const symbol of rank) {
      if (/^[1-8]$/.test(symbol)) file += Number(symbol);
      else {
        if (!/^[prnbqkPRNBQK]$/.test(symbol) || file >= 8) throw new Error('Invalid position.');
        const square = squareAt(file++, 7 - row);
        board.push({ id: square, square, type: symbol.toLowerCase(), color: symbol === symbol.toUpperCase() ? 'white' : 'black', frozenUntil: 0 });
      }
    }
    if (file !== 8) throw new Error('Each rank must contain eight squares.');
  });
  for (const color of ['white', 'black']) {
    if (board.filter((piece) => piece.color === color && piece.type === 'k').length !== 1) throw new Error('Set up exactly one king per side.');
  }
  return initializeRepetition({ board, rights, enPassant: [], round: 1 });
}
