import { decideExecution, materializeOutcome } from './rule-analysis.js';

/** Rules 2/3: separate BEF/AFT evaluations, then merge captures by identity. */
export function resolveRound(position, submitted) {
  return materializeOutcome(position,submitted,decideExecution(position,submitted));
}
