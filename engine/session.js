/** Orchestration only. The pinned rules own every move and resolution. */
export class Session {
  constructor(runtime, fen) {
    this.runtime=runtime; this.fen=fen; this.defense=runtime.mode==='defense';
    this.game=new runtime.Game(fen,{defense:this.defense});
    this.position=runtime.createPosition(fen); this.attacks=new Map(); this.guards=new Map();
  }
  publicState(){return this.game.getState();}
  state(color){
    if(!['white','black'].includes(color))throw new Error('Invalid color.');
    const state=this.publicState(), ownAttack=structuredClone(this.attacks.get(color)??null);
    const committed=this.defense?this.guards.has(color):this.attacks.has(color);
    const availableMoves=committed?[]:this.defense&&ownAttack?this.runtime.defenseMoves(this.position,color,ownAttack):this.moves(color);
    return {...state,ownAttack,activeColor:color,playerColor:color,canConfigure:false,
      canSubmit:!state.status.over&&!committed,availableMoves,
      ...(this.defense?{phase:ownAttack?'defense':'attack',defenseSubmittedColors:[...this.guards.keys()],
        ...(ownAttack?{defenseBoard:this.runtime.defensePosition(this.position,ownAttack).board}:{})}:{}),
      canWithdrawAttack:this.defense&&!!ownAttack&&!committed,
      canUndo:this.attacks.size?this.defense&&!!ownAttack&&!committed:state.canUndo,
      canPass:!state.status.over&&!committed&&(!!ownAttack&&this.defense||availableMoves.length===0)};
  }
  moves(color){return this.runtime.selectableMoves(this.position,color);}
  observation(color){return {protocol:1,mode:this.runtime.mode,rulesVersion:this.runtime.version,rulesFingerprint:this.runtime.fingerprint,
    color,round:this.position.round,position:structuredClone(this.position),legal_attacks:this.moves(color),history:this.publicState().history};}
  canonicalAttack(color,input){
    const moves=this.moves(color);
    const result=input?.pass&&!moves.length?{pass:true,color}:moves.find(m=>m.from===input?.from&&m.to===input?.to&&m.promotion===input?.promotion);
    if(!result)throw new Error('Unavailable attack.');return result;
  }
  preview(color,input){
    const attack=this.canonicalAttack(color,input);
    return {board:this.runtime.defensePosition(this.position,attack).board,legal_defenses:this.defense?this.runtime.defenseMoves(this.position,color,attack):[]};
  }
  validatePlan(color,plan){
    const attack=this.canonicalAttack(color,this.defense?plan.attack:plan);
    return this.defense?{attack,defense:this.runtime.validateDefense(this.position,color,plan.defense??{pass:true},attack)}:attack;
  }
  attack(color,input){const result=this.game.submitMove(color,input);this.attacks.set(color,result);this.settle();return result;}
  defend(color,input){
    if(!this.defense||!this.attacks.has(color)||this.guards.has(color))throw new Error('Choose your attack first, and defense once.');
    this.guards.set(color,this.runtime.validateDefense(this.position,color,input??{pass:true},this.attacks.get(color)));this.settle();
  }
  plan(color,input){
    const plan=this.validatePlan(color,input); // Validate both before changing state.
    this.attack(color,this.defense?plan.attack:plan);if(this.defense)this.defend(color,plan.defense);
  }
  settle(){
    if(this.defense&&this.publicState().submittedColors.length===2)
      for(const [color,guard] of this.guards)if(!this.publicState().defenseSubmittedColors.includes(color))this.game.submitDefense(color,guard);
    const state=this.publicState();
    if(state.moveNumber!==this.position.round){
      this.position=this.runtime.resolveRound(this.position,state.lastRound).position;
      this.attacks.clear();this.guards.clear();
    }
  }
  withdraw(color){if(this.guards.has(color))throw new Error('Defense is committed.');if(!this.game.withdrawAttack(color))throw new Error('No attack.');this.attacks.delete(color);}
  undo(){if(this.attacks.size)throw new Error('Finish this round first.');this.game.undo();this.rebuild();}
  rebuild(){this.position=this.runtime.createPosition(this.fen);const history=this.publicState().history;for(let i=0;i<history.length;i+=2)this.position=this.runtime.resolveRound(this.position,history.slice(i,i+2)).position;}
  restart(){this.game.restart();this.attacks.clear();this.guards.clear();this.rebuild();}
}
