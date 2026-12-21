import {SimultaneousChessGame} from './simultaneous-chess.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPosition} from './variant-position.js';
import {selectableMoves} from './rule-analysis.js';
import {defenseMoves,resolvedDefenses} from './defense-moves.js';

const planned=(position,color,from,to)=>selectableMoves(position,color).find(move=>move.from===from&&move.to===to);

test('empty guard can cover the own attack origin without binding to the moving piece',()=>{
  const position=createPosition('7k/8/8/8/8/8/4P3/4K3 w - - 0 1');
  const attack=planned(position,'white','e2','e4'),opponent=planned(position,'black','h8','g8');
  const choices=defenseMoves(position,'white',attack);
  const originGuard=choices.find(guard=>guard.from==='e1'&&guard.to==='e2');
  assert.equal(originGuard.targetKind,'square');assert.equal(originGuard.protectedSquare,'e2');
  assert.equal(originGuard.protectedId,undefined);
  assert.equal(resolvedDefenses(position,[attack,opponent],[originGuard],[false,true])[0].status,'applied');
  const movingDefender=choices.find(guard=>guard.from==='e4'&&guard.to==='d5');
  assert.equal(movingDefender.targetKind,'square');
  assert.equal(resolvedDefenses(position,[attack,opponent],[movingDefender],[false,true])[0].status,'cancelled');
});

test('empty-square guards use normal reach and preserve blockers, pawn diagonals and frozen eligibility',()=>{
  const position=createPosition('7k/8/8/8/2P5/3P4/4P3/5B1K w - - 0 1');
  const guards=defenseMoves(position,'white');
  assert.ok(guards.some(guard=>guard.from==='e2'&&guard.to==='f3'&&guard.targetKind==='square'));
  assert.ok(!guards.some(guard=>guard.from==='e2'&&guard.to==='e3'));
  assert.ok(!guards.some(guard=>guard.from==='f1'&&guard.to==='b5'));
  const frozen={...position,board:position.board.map(piece=>({...piece,...(piece.square==='e2'?{frozenUntil:1}:{})}))};
  assert.ok(!defenseMoves(frozen,'white').some(guard=>guard.from==='e2'));
});


const at=(game,square)=>game.getState().board.find(piece=>piece.square===square);
const attacks=(game,white,black)=>{game.submitMove('white',white);game.submitMove('black',black);};

test('guarded empty square blocks ordinary enemy entry and freezes its attacker',()=>{
  const game=new SimultaneousChessGame('7k/8/8/8/3r4/8/8/R6K w - - 0 1',{defense:true});
  attacks(game,{from:'h1',to:'g1'},{from:'d4',to:'a4'});
  game.submitDefense('white',{from:'a1',to:'a4'});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'a4'),undefined);assert.equal(at(game,'d4').frozenUntil,2);
  assert.equal(game.getState().lastRound[1].reason,'Protected square: attacker frozen');
});

test('vacated-origin guard still saves the frozen piece when its own attack fails',()=>{
  const game=new SimultaneousChessGame('4r2k/8/6b1/8/8/8/4P3/4K3 w - - 0 1',{defense:true});
  attacks(game,{from:'e2',to:'e4'},{from:'e8',to:'e2'});
  game.submitDefense('white',{from:'e1',to:'e2'});game.submitDefense('black',{from:'g6',to:'e4'});
  assert.equal(at(game,'e2').color,'white');assert.equal(at(game,'e2').frozenUntil,2);
  assert.equal(at(game,'e8').frozenUntil,2);assert.equal(at(game,'e4'),undefined);
  assert.deepEqual(game.getState().lastRound.map(move=>move.defense.status),['applied','applied']);
  assert.ok(game.getState().lastRound.every(move=>move.reason==='Protected square: attacker frozen'));
});

test('a frozen moving defender loses its square guard and the opponent can enter it',()=>{
  const game=new SimultaneousChessGame('5r1k/4p3/8/8/8/8/8/6NK w - - 0 1',{defense:true});
  attacks(game,{from:'g1',to:'f3'},{from:'e7',to:'e5'});
  game.submitDefense('white',{from:'f3',to:'e5'});game.submitDefense('black',{from:'f8',to:'f3'});
  assert.equal(at(game,'g1').frozenUntil,2);assert.equal(at(game,'e5').color,'black');
  assert.equal(game.getState().lastRound[0].defense.status,'cancelled');
  assert.equal(game.getState().lastRound[1].outcome,'moved');
});

test('guarding the castling rook arrival square cancels and freezes both castle pieces',()=>{
  const game=new SimultaneousChessGame('k7/8/8/1b6/8/8/8/4K2R w K - 0 1',{defense:true});
  attacks(game,{from:'e1',to:'g1'},{from:'a8',to:'b8'});
  game.submitDefense('white',{pass:true});game.submitDefense('black',{from:'b5',to:'f1'});
  assert.equal(at(game,'e1').frozenUntil,2);assert.equal(at(game,'h1').frozenUntil,2);
  assert.equal(game.getState().lastRound[0].reason,'Protected square: attacker frozen');
});

test('guarded empty en-passant landing square prevents the capture and freezes the pawn',()=>{
  const game=new SimultaneousChessGame('5b1k/3p4/8/4P3/8/8/8/7K w - - 0 1',{defense:true});
  attacks(game,{from:'h1',to:'g1'},{from:'d7',to:'d5'});
  game.submitDefense('white',{pass:true});game.submitDefense('black',{pass:true});
  attacks(game,{from:'e5',to:'d6'},{from:'h8',to:'g8'});
  game.submitDefense('white',{pass:true});game.submitDefense('black',{from:'f8',to:'d6'});
  assert.equal(at(game,'e5').frozenUntil,3);assert.equal(at(game,'d5').color,'black');
  assert.equal(game.getState().lastRound[0].reason,'Protected square: attacker frozen');
});
