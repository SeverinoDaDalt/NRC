import { evaluateExecution, materializeOutcome } from './rule-analysis.js';
import { validateDefense, resolvedDefenses } from './defense-moves.js';
import { InvalidMoveError } from './game-rules.js';
import { recordRepetition } from './repetition.js';

/** Rules 2/3: separate BEF/AFT evaluations, then merge captures by identity. */
export function resolveRound(position, submitted, defenses = submitted.map((move) => move.defense).filter(Boolean)) {
  if (new Set(defenses.map((defense) => defense.color)).size !== defenses.length) throw new InvalidMoveError('Only one defense per side is allowed.');
  const guards = defenses.map((defense) => validateDefense(position, defense.color, defense, submitted.find((move) => move.color === defense.color)));
  const protection=(active)=>({ids:new Set(active.filter((guard)=>guard.targetKind!=='square').map((guard)=>guard.protectedId)),squares:new Set(active.filter((guard)=>guard.targetKind==='square').map((guard)=>`${guard.color}:${guard.protectedSquare}`))});
  const candidates=[];
  for(const executes of [[false,false],[false,true],[true,false],[true,true]]){
    const eligible=resolvedDefenses(position,submitted,guards,executes).filter((guard)=>guard.status==='applied');
    for(let mask=0;mask<2**eligible.length;mask++){
      const active=eligible.filter((_,index)=>mask&(1<<index));
      const protectedTargets=protection(active);
      const evaluations=submitted.map((move,index)=>evaluateExecution(position,move,executes[1-index]?submitted[1-index]:null,protectedTargets));
      if(!evaluations.every((evaluation,index)=>evaluation.executes===executes[index]))continue;
      const outcome={executes,evaluations};
      const result=materializeOutcome(position,submitted,outcome);
      const resolved=resolvedDefenses(position,submitted,guards,executes,result.position);
      if(!resolved.every((guard)=>guard.status==='applied' ? active.some((chosen)=>chosen.color===guard.color) : !active.some((chosen)=>chosen.color===guard.color)))continue;
      candidates.push({outcome,result,resolved});
    }
  }
  const most=Math.max(-1,...candidates.map(({outcome})=>outcome.executes.filter(Boolean).length));
  const best=candidates.filter(({outcome})=>outcome.executes.filter(Boolean).length===most);
  let result,resolved;
  if(best.length===1)({result,resolved}=best[0]);
  else {
    // Preserve the established collision/no-initiative fallback for incompatible outcomes.
    const executes=submitted.map((move)=>Boolean(move.pass));
    result=materializeOutcome(position,submitted,{executes,evaluations:submitted.map((move)=>({executes:Boolean(move.pass),captures:[],reason:move.pass?'Pass':'Conflicting execution outcomes: both cancel'}))});
    resolved=resolvedDefenses(position,submitted,guards,executes,result.position);
  }
  if (guards.length) result.history = result.history.map((move) => ({...move,defense:resolved.find((guard) => guard.color === move.color) ?? {pass:true,color:move.color,status:'skipped'}}));
  result.position = recordRepetition(position,result.position);
  return result;
}
