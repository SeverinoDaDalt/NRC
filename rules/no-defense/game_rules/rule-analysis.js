import { opposite } from './variant-position.js';
import { classicalMoves, moveShapes, isClassicalMove, pathClear, enPassantTarget } from './classical-moves.js';
import { isBefAttacked } from './bef-attacks.js';

/** A hypothetical single move, used only to inspect AFT occupancy. */
export function projectMove(position, move) {
  if (!move || move.pass) return position;
  const piece = position.board.find((piece) => piece.square === move.from && piece.color === move.color);
  if (!piece) throw new Error('Projection requires the original moving piece.');
  const legs = [{piece, to:move.to}, ...(move.castle ? [{piece:position.board.find((piece) => piece.id === move.castle.id),to:move.castle.to}] : [])];
  const moved = new Set(legs.map((leg) => leg.piece.id));
  const targets = new Set(legs.map((leg) => leg.to));
  // A friendly-target prediction does not replace the original friendly piece
  // for the opponent's BEF/AFT target comparison. The arrival is materialized
  // separately after both capture evaluations (e.g. Bf1-c4 with white Pc4).
  const friendlyTargets = new Set(position.board.filter((occupant) => targets.has(occupant.square) && occupant.color === move.color && !moved.has(occupant.id)).map((occupant) => occupant.square));
  const ep = enPassantTarget(position,move);
  const board = position.board.filter((piece) => !moved.has(piece.id) && (!targets.has(piece.square) || friendlyTargets.has(piece.square)) && piece.id !== ep?.id);
  for (const leg of legs) if (!friendlyTargets.has(leg.to)) board.push({...leg.piece, square:leg.to, ...(leg.piece.id === piece.id && move.promotion ? {type:move.promotion} : {})});
  const enPassant = position.enPassant.filter((entry) => board.some((piece) => piece.id === entry.id && piece.type === 'p'));
  if (move.doubleStep) enPassant.push({id:piece.id,color:piece.color,to:`${move.from[0]}${(Number(move.from[1])+Number(move.to[1]))/2}`});
  return {...position,board,enPassant};
}

/** Rule 1: a witness must be a real opponent CLA move, never a private selection. */
const projectionCache = new WeakMap();
const selectionCache = new WeakMap();
function opponentProjections(position, color) {
  if (!projectionCache.has(position)) projectionCache.set(position,new Map());
  const cached = projectionCache.get(position);
  if (!cached.has(color)) {
    const replies = classicalMoves(position,opposite(color));
    // A side unable to make any CLA move must pass so a one-round freeze can expire.
    if (!replies.length) replies.push({pass:true,color:opposite(color)});
    cached.set(color,replies.map((reply) => ({reply,after:projectMove(position,reply)})));
  }
  return cached.get(color);
}

export function selectionWitness(position, move) {
  if (move.piece === 'k' && isBefAttacked(position,move.to,opposite(move.color),move.from)) return null;
  for (const {reply,after} of opponentProjections(position,move.color)) {
    if (isClassicalMove(after,move)) return reply;
  }
  return null;
}

export function selectableMoves(position, color) {
  if (!selectionCache.has(position)) selectionCache.set(position,new Map());
  const cached = selectionCache.get(position);
  if (!cached.has(color)) cached.set(color,position.board.filter((piece) => piece.color === color).flatMap((piece) => moveShapes(position,piece).filter((move) => selectionWitness(position,move))));
  return structuredClone(cached.get(color));
}

const targetAt = (position, square) => position.board.find((piece) => piece.square === square);
const sameTarget = (before,after) => before?.id === after?.id && before?.type === after?.type;

/** Rules 2/3 evaluated against a specified opponent EXE outcome. No ordering. */
export function evaluateExecution(position, move, executingOpponentMove, protectedIds = new Set()) {
  if (move.pass) return {executes:true, captures:[],reason:'Pass'};
  const after = projectMove(position,executingOpponentMove);
  const beforeTarget = targetAt(position,move.to);
  const afterTarget = targetAt(after,move.to);
  if (!pathClear(after,move)) return {executes:false,captures:[],reason:'PATH blocked AFT'};
  if (move.pawnStraight && afterTarget) return {executes:false,captures:[],reason:'Forward pawn target occupied AFT'};
  const unchanged = sameTarget(beforeTarget,afterTarget);
  // Rule 3.2 uses classical target occupancy. Rule 2 has already checked PATH
  // on AFT; BEF is used only for the target-identity comparison below.
  if (unchanged) {
    if (afterTarget?.color === move.color) return {executes:false,captures:[],reason:'Friendly target unchanged'};
    if (move.pawnDiagonal && !afterTarget && !enPassantTarget(after,move)) return {executes:false,captures:[],reason:'Empty diagonal target unchanged'};
  }
  if (afterTarget?.color === move.color) return {executes:false,captures:[],reason:'Friendly target AFT'};
  const captured = afterTarget ?? enPassantTarget(after,move);
  const pieces=protectedIds.ids ?? protectedIds;
  if ([move.to,move.castle?.to].filter(Boolean).some((square)=>protectedIds.squares?.has(`${opposite(move.color)}:${square}`))) return {executes:false,captures:[],reason:'Protected square: attacker frozen'};
  if (captured && pieces.has(captured.id)) return {executes:false,captures:[],reason:'Protected target: attacker frozen'};
  return {executes:true,captures:captured ? [captured.id] : [],reason:unchanged ? 'CLA: target unchanged' : 'AFT: target changed'};
}

/**
 * Enumerate outcomes satisfying the rules, rather than preallowing either move.
 * Deliberately return every consistent outcome: choosing between conflicting
 * valid outcomes requires an explicit game rule, not color/order priority.
 */
export function executionOutcomes(position, moves, protectedIds = new Set()) {
  const outcomes = [];
  for (const executes of [[false,false],[false,true],[true,false],[true,true]]) {
    const protections = typeof protectedIds === 'function' ? protectedIds(executes) : protectedIds;
    const evaluations = moves.map((move,index) => evaluateExecution(position,move,executes[1-index] ? moves[1-index] : null,protections));
    if (evaluations.every((evaluation,index) => evaluation.executes === executes[index])) outcomes.push({executes,evaluations});
  }
  return outcomes;
}

/** Use rule-valid compatible execution, never a provisional allowance or initiative. */
export function decideExecution(position, moves, protectedIds = new Set()) {
  const outcomes = executionOutcomes(position,moves,protectedIds);
  const most = Math.max(-1,...outcomes.map((outcome) => outcome.executes.filter(Boolean).length));
  const best = outcomes.filter((outcome) => outcome.executes.filter(Boolean).length === most);
  if (best.length === 1) return best[0];
  // User's additional collision rule: neither exclusive single-move outcome wins.
  return {executes:moves.map((move) => Boolean(move.pass)),evaluations:moves.map((move) => ({executes:Boolean(move.pass),captures:[],reason:move.pass ? 'Pass' : 'Conflicting execution outcomes: both cancel'}))};
}

/** Merge separately evaluated effects by stable piece identity. */
export function materializeOutcome(position, moves, outcome) {
  const byId = new Map(position.board.map((piece) => [piece.id,piece]));
  const orders = moves.map((move,index) => ({move,executes:outcome.executes[index],evaluation:outcome.evaluations[index],legs:move.pass ? [] : [
    {id:position.board.find((piece) => piece.square === move.from).id, to:move.to},
    ...(move.castle ? [{id:move.castle.id,to:move.castle.to}] : []),
  ]}));
  const captured = new Set(orders.filter((order) => order.executes).flatMap((order) => order.evaluation.captures));
  const moving = orders.filter((order) => order.executes).flatMap((order) => order.legs.map((leg) => ({...leg,order})));
  const board = position.board.filter((piece) => !captured.has(piece.id)).map((piece) => {
    const leg = moving.find((leg) => leg.id === piece.id);
    const frozen = orders.some((order) => !order.executes && order.legs.some((leg) => leg.id === piece.id));
    return {...piece,...(leg ? {square:leg.to,...(leg.id === leg.order.legs[0].id && leg.order.move.promotion ? {type:leg.order.move.promotion} : {})} : {}),...(frozen ? {frozenUntil:position.round+1} : {})};
  });
  // A duplicated final square would mean the rule evaluation missed a conflict.
  if (new Set(board.map((piece) => piece.square)).size !== board.length) throw new Error('Execution produced an unresolved shared square.');
  let rights = position.rights;
  for (const [right,kingSquare,rookSquare,color] of [['K','e1','h1','white'],['Q','e1','a1','white'],['k','e8','h8','black'],['q','e8','a8','black']]) {
    const king = position.board.find((piece) => piece.square === kingSquare && piece.type === 'k' && piece.color === color);
    const rook = position.board.find((piece) => piece.square === rookSquare && piece.type === 'r' && piece.color === color);
    if (!king || !rook || [king.id,rook.id].some((id) => captured.has(id) || moving.some((leg) => leg.id === id))) rights = rights.replace(right,'');
  }
  const enPassant = orders.filter((order) => order.executes && order.move.doubleStep && !captured.has(order.legs[0].id)).map((order) => ({id:order.legs[0].id,color:order.move.color,to:`${order.move.from[0]}${(Number(order.move.from[1])+Number(order.move.to[1]))/2}`}));
  const history = orders.map((order) => {
    const lost = order.legs.some((leg) => captured.has(leg.id));
    const move = order.move;
    return {...move,round:position.round,outcome:move.pass ? 'passed' : !order.executes ? 'cancelled' : lost ? 'captured' : 'moved',reason:order.evaluation.reason,captures:order.evaluation.captures.map((id) => byId.get(id).type),san:move.pass ? 'Pass' : `${move.from}–${move.to}${move.promotion ? `=${move.promotion.toUpperCase()}` : ''}${!order.executes ? ' ×' : lost ? ' †' : ''}`};
  });
  return {position:{...position,board,rights,enPassant,round:position.round+1},history};
}
