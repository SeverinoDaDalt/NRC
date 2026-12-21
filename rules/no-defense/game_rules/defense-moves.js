import { moveShapes, pathClear, enPassantTarget, classicalMoves } from './classical-moves.js';
import { InvalidMoveError } from './game-rules.js';
import { projectMove } from './rule-analysis.js';
import { opposite } from './variant-position.js';
const cache = new WeakMap();

/** Private expected board: execute only this side's planned attack, including promotion/castling. */
export function defensePosition(position, attack) {
  if (!attack || attack.pass) return position;
  const mover = position.board.find((piece) => piece.square === attack.from && piece.color === attack.color);
  if (!mover) throw new InvalidMoveError('Defense requires your own submitted attack.');
  const legs = [{id:mover.id,to:attack.to}, ...(attack.castle ? [{id:attack.castle.id,to:attack.castle.to}] : [])];
  const destinations = new Set(legs.map((leg) => leg.to)), moving = new Set(legs.map((leg) => leg.id));
  const ep = enPassantTarget(position,attack);
  const board = position.board.filter((piece) => moving.has(piece.id) || !destinations.has(piece.square) && piece.id !== ep?.id).map((piece) => {
    const leg = legs.find((entry) => entry.id === piece.id);
    return leg ? {...piece,square:leg.to,...(piece.id === mover.id && attack.promotion ? {type:attack.promotion} : {})} : piece;
  });
  return {...position,board};
}

/** Guard reach is evaluated after the player's own attack, never the hidden opponent attack. */
export function defenseMoves(position, color, attack) {
  if (attack && attack.color !== color) throw new InvalidMoveError('Use your own attack for defense planning.');
  if (!cache.has(position)) cache.set(position,new Map());
  const key = JSON.stringify([color,attack?.from,attack?.to,attack?.promotion,attack?.castle]);
  if (cache.get(position).has(key)) return structuredClone(cache.get(position).get(key));
  const expected = defensePosition(position,attack);
  const occupied = new Map(expected.board.map((piece) => [piece.square,piece]));
  const defenders = expected.board.filter((piece) => piece.color === color);
  const choices = new Map();
  const replies=classicalMoves(expected,opposite(color));
  const possible=replies.length ? replies.map((reply)=>projectMove(expected,reply)) : [expected];
  for (const piece of defenders) {
    for (const shape of moveShapes(expected,piece)) {
      const target = occupied.get(shape.to);
      if (target && target.color !== color || target?.id === piece.id || shape.castle || piece.type === 'p' && !shape.pawnDiagonal ) continue;
      const witness=possible.some((after)=>after.board.some((candidate)=>candidate.id===piece.id) && (!target || after.board.some((candidate)=>candidate.id===target.id)) && pathClear(after,shape));
      if(!witness)continue;
      choices.set(`${piece.id}/${target ? `piece:${target.id}` : `square:${shape.to}`}`, {from:piece.square,to:shape.to,color,defenderId:piece.id,defenderType:piece.type,targetKind:target ? 'piece' : 'square',...(target ? {protectedId:target.id,protectedType:target.type} : {protectedSquare:shape.to})});
    }
  }
  cache.get(position).set(key,[...choices.values()]);
  return structuredClone(cache.get(position).get(key));
}

export function validateDefense(position,color,input,attack) {
  if (!['white','black'].includes(color)) throw new InvalidMoveError('Choose a valid defense color.');
  if (input?.pass) return {pass:true,color};
  const defense = defenseMoves(position,color,attack).find((choice) => choice.from === input?.from && choice.to === input?.to);
  if (!defense) throw new InvalidMoveError('Choose an unfrozen defender and reachable friendly piece or empty square on your attack preview, or skip defense.');
  return defense;
}

/** A cancelled attack freezes its mover (and castling rook), invalidating guards by/to either. */
export function resolvedDefenses(position,moves,guards,executes,actualPosition) {
  const frozen = new Set(moves.flatMap((move,index) => executes[index] || move.pass ? [] : [position.board.find((piece) => piece.square === move.from && piece.color === move.color)?.id,move.castle?.id].filter(Boolean)));
  return guards.map((guard) => {
    if(guard.pass)return {...guard,status:'skipped'};
    if(frozen.has(guard.defenderId) || frozen.has(guard.protectedId))return {...guard,status:'cancelled',reason:'Guard cancelled: defender or target froze after a failed attack'};
    if(actualPosition){
      const defender={id:guard.defenderId,square:guard.from,type:guard.defenderType,color:guard.color,frozenUntil:0};
      const shape=moveShapes({...actualPosition,round:position.round},defender).find((shape)=>shape.to===guard.to&&!shape.castle&&(defender.type!=='p'||shape.pawnDiagonal));
      if(!shape || !pathClear(actualPosition,shape))return {...guard,status:'cancelled',reason:'Guard cancelled: PATH blocked after actual attacks'};
    }
    return {...guard,status:'applied'};
  });
}
