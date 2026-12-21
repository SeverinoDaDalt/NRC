/** Full-round equivalence: simultaneous turns have no side-to-move distinction. */
export function repetitionKey(position) {
  const pieces = position.board.map((piece) => [piece.square,piece.color,piece.type,
    Math.max(0,(piece.frozenUntil ?? 0)-position.round+1)]).sort((a,b)=>a[0].localeCompare(b[0]));
  const enPassant = position.enPassant.flatMap((entry) => {
    const pawn = position.board.find((piece)=>piece.id===entry.id && piece.type==='p' && piece.color===entry.color);
    if (!pawn || position.board.some((piece)=>piece.square===entry.to)) return [];
    const canCapture = position.board.some((piece)=>piece.type==='p' && piece.color!==entry.color && (piece.frozenUntil ?? 0)<position.round && piece.square[1]===pawn.square[1] && Math.abs(piece.square.charCodeAt(0)-pawn.square.charCodeAt(0))===1);
    return canCapture ? [`${pawn.color}:${pawn.square}:${entry.to}`] : [];
  }).sort();
  return JSON.stringify([pieces,[...position.rights.replaceAll('-','')].sort().join(''),enPassant]);
}

export function initializeRepetition(position) {
  return {...position,repetitionHistory:[repetitionKey(position)],repetitionCount:1};
}

/** Count only completed resolutions, never hypothetical single-move projections or submissions. */
export function recordRepetition(before,after) {
  const key = repetitionKey(after);
  const history = [...(before.repetitionHistory ?? [repetitionKey(before)]),key];
  return {...after,repetitionHistory:history,repetitionCount:history.filter((entry)=>entry===key).length};
}

export function isThreefold(position) { return position.repetitionCount >= 3; }
