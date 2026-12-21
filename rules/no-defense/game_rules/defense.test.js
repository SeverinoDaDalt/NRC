import test from 'node:test';
import assert from 'node:assert/strict';
import { SimultaneousChessGame } from './simultaneous-chess.js';
import { defenseMoves } from './defense-moves.js';
import { createPosition } from './variant-position.js';
import { resolveRound } from './simultaneous-resolution.js';

const at = (game,square) => game.getState().board.find((piece) => piece.square === square);
const setup = () => new SimultaneousChessGame('7k/8/8/3p4/2P5/8/8/5B1K w - - 0 1',{defense:true});
const attacks = (game) => {game.submitMove('white',{from:'h1',to:'g1'});game.submitMove('black',{from:'d5',to:'c4'});};

test('default round stages attacks then private optional defenses before any execution', () => {
  const game=setup(),before=game.getState(); attacks(game);
  assert.equal(game.getState().phase,'defense'); assert.equal(game.getState().rulesVersion,'bef-aft-defense-v5');
  assert.deepEqual(game.getState().board,before.board); assert.deepEqual(game.getState().history,[]);
  game.submitDefense('white',{from:'f1',to:'c4'});
  assert.deepEqual(game.getState().board,before.board); assert.deepEqual(game.getState().defenseSubmittedColors,['white']);
  assert.equal(JSON.stringify(game.getState()).includes('protectedId'),false);
  assert.throws(()=>game.withdrawAttack('white'),/committed/);
  game.submitDefense('black',{pass:true});
  assert.equal(at(game,'c4').color,'white'); assert.equal(at(game,'d5').frozenUntil,2);
  assert.equal(at(game,'f1').type,'b'); assert.equal(at(game,'g1').type,'k');
  assert.equal(game.getState().lastRound[1].reason,'Protected target: attacker frozen');
});

test('skip gives the ordinary capture; guard expires and attacker freezes one complete round', () => {
  const skipped=setup(); attacks(skipped);skipped.submitDefense('white',{pass:true});skipped.submitDefense('black',{pass:true});
  assert.equal(at(skipped,'c4').color,'black');
  const game=setup();attacks(game);game.submitDefense('white',{from:'f1',to:'c4'});game.submitDefense('black',{pass:true});
  assert.deepEqual(game.legalMoves('d5','black'),[]);
  game.submitMove('white',{from:'g1',to:'h1'});game.submitMove('black',{from:'h8',to:'g8'});
  game.submitDefense('white',{pass:true});game.submitDefense('black',{pass:true});
  assert.ok(game.legalMoves('d5','black').some((move)=>move.to==='c4'));
  game.submitMove('white',{from:'h1',to:'g1'});game.submitMove('black',{from:'d5',to:'c4'});
  game.submitDefense('white',{pass:true});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'c4').color,'black');
});

test('defense uses friendly target, BEF rays, frozen defender, pawn diagonals and no self-guard', () => {
  const position=createPosition('7k/8/8/8/2P5/3P4/4P3/5B1K w - - 0 1');
  const guards=defenseMoves(position,'white');
  assert.ok(guards.some((guard)=>guard.from==='f1'&&guard.to==='e2'));
  assert.ok(!guards.some((guard)=>guard.from==='f1'&&guard.to==='c4'));
  assert.ok(guards.some((guard)=>guard.from==='e2'&&guard.to==='d3'));
  assert.ok(!guards.some((guard)=>guard.from===guard.to));
  const frozen={...position,board:position.board.map((piece)=>({...piece,...(piece.square==='f1'?{frozenUntil:1}:{})}))};
  assert.ok(!defenseMoves(frozen,'white').some((guard)=>guard.from==='f1'));
  const game=setup();attacks(game);
  for(const guard of [{from:'c4',to:'d5'},{from:'f1',to:'f1'},{from:'f1',to:'h8'}]) assert.throws(()=>game.submitDefense('white',guard));
});

test('an uncommitted attack can change without altering the opponent committed defense', () => {
  const game=setup();attacks(game);game.submitDefense('black',{pass:true});
  assert.equal(game.withdrawAttack('white'),true);assert.equal(game.getState().phase,'attack');
  assert.deepEqual(game.getState().defenseSubmittedColors,['black']);
  game.submitMove('white',{from:'h1',to:'h2'});
  assert.equal(game.getState().phase,'defense');
  game.submitDefense('white',{from:'f1',to:'c4'});
  assert.equal(game.getState().moveNumber,2);assert.equal(at(game,'h2').type,'k');
});

test('history replay, undo and restart preserve defense effects and original position', () => {
  const game=setup(),start=game.getState().board;attacks(game);
  game.submitDefense('white',{from:'f1',to:'c4'});game.submitDefense('black',{pass:true});
  const replay=resolveRound(createPosition('7k/8/8/3p4/2P5/8/8/5B1K w - - 0 1'),game.getState().history);
  assert.deepEqual(replay.position.board,game.getState().board);
  assert.equal(game.undo(),true);assert.deepEqual(game.getState().board,start);
  attacks(game);game.restart();assert.deepEqual(game.getState().submittedColors,[]);assert.deepEqual(game.getState().defenseSubmittedColors,[]);
});

test('a moving defender guards from its expected destination, not its starting square', () => {
  const game=new SimultaneousChessGame('k7/8/1b6/8/8/8/7R/6K1 w - - 0 1',{defense:true});
  game.submitMove('white',{from:'h2',to:'g2'});game.submitMove('black',{from:'b6',to:'g1'});
  assert.throws(()=>game.submitDefense('white',{from:'h2',to:'h1'}));
  assert.ok(game.legalMoves('g2','white').some((guard)=>guard.to==='g1'));
  game.submitDefense('white',{from:'g2',to:'g1'});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'g1').type,'k');assert.equal(at(game,'g2').type,'r');
  assert.equal(at(game,'b6').frozenUntil,2);assert.equal(game.getState().lastRound[0].defense.status,'applied');
});

test('protection follows the friendly identity when both attacks compete for its destination', () => {
  const game=new SimultaneousChessGame('k2r4/8/8/8/1BN5/8/8/7K w - - 0 1',{defense:true});
  game.submitMove('white',{from:'c4',to:'d6'});game.submitMove('black',{from:'d8',to:'d6'});
  game.submitDefense('white',{from:'b4',to:'d6'});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'d6').type,'n');assert.equal(at(game,'d6').color,'white');assert.equal(at(game,'d8').frozenUntil,2);
});

test('both guarded rooks competing for a destination cancel rather than capture either protected identity', () => {
  const game=new SimultaneousChessGame('7k/8/8/8/3r4/1B3b2/8/R6K w - - 0 1',{defense:true});
  game.submitMove('white',{from:'a1',to:'d1'});game.submitMove('black',{from:'d4',to:'d1'});
  game.submitDefense('white',{from:'b3',to:'d1'});game.submitDefense('black',{from:'f3',to:'d1'});
  assert.equal(at(game,'a1').frozenUntil,2);assert.equal(at(game,'d4').frozenUntil,2);assert.equal(at(game,'d1'),undefined);
});


test('failed attack cancels defense by its mover and defense to its mover, but leaves unrelated guards active',()=>{
  for(const [fen,guard,cancelled] of [
    ['7k/7K/r7/8/8/8/R7/8 w - - 0 1',{from:'a7',to:'h7'},true],
    ['7k/8/rB6/8/8/8/R7/7K w - - 0 1',{from:'b6',to:'a7'},true],
    ['7k/8/r7/8/2P5/8/R7/5B1K w - - 0 1',{from:'f1',to:'c4'},false],
  ]) {
    const game=new SimultaneousChessGame(fen,{defense:true});
    game.submitMove('white',{from:'a2',to:'a7'});game.submitMove('black',{from:'a6',to:'a8'});
    game.submitDefense('white',guard);game.submitDefense('black',{pass:true});
    assert.equal(at(game,'a2').frozenUntil,2);assert.equal(at(game,'a6').frozenUntil,2);
    assert.equal(game.getState().lastRound[0].defense.status,cancelled?'cancelled':'applied');
  }
});

test('private defense preview contains only own attack, never opponent attack or defense',()=>{
  const game=new SimultaneousChessGame('k7/8/1b6/8/8/8/7R/6K1 w - - 0 1',{defense:true});
  game.submitMove('white',{from:'h2',to:'g2'});game.submitMove('black',{from:'b6',to:'g1'});
  const white=game.defensePreview('white'),black=game.defensePreview('black');
  assert.ok(white.some((piece)=>piece.square==='g2'&&piece.color==='white'));
  assert.ok(white.some((piece)=>piece.square==='b6'&&piece.color==='black'));
  assert.ok(black.some((piece)=>piece.square==='g1'&&piece.color==='black'));
  assert.ok(black.some((piece)=>piece.square==='h2'&&piece.color==='white'));
  assert.ok(game.getState().board.some((piece)=>piece.square==='h2'&&piece.color==='white'));
  game.submitDefense('white',{from:'g2',to:'g1'});
  assert.deepEqual(game.defensePreview('black'),black);
  game.withdrawAttack('black');assert.equal(game.defensePreview('white'),null);
});


test('castling preview moves both pieces and failed castle cancels a guard by its rook',()=>{
  const game=new SimultaneousChessGame('k4r2/8/8/8/8/8/8/4K2R w K - 0 1',{defense:true});
  game.submitMove('white',{from:'e1',to:'g1'});game.submitMove('black',{from:'f8',to:'f1'});
  const preview=game.defensePreview('white');
  assert.equal(preview.find((piece)=>piece.square==='g1').type,'k');
  assert.equal(preview.find((piece)=>piece.square==='f1').type,'r');
  game.submitDefense('white',{from:'f1',to:'g1'});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'e1').frozenUntil,2);assert.equal(at(game,'h1').frozenUntil,2);
  assert.equal(at(game,'f1').color,'black');assert.equal(game.getState().lastRound[0].defense.status,'cancelled');
});

test('promotion defense uses the chosen promoted piece reach',()=>{
  const game=new SimultaneousChessGame('7k/P7/8/8/8/8/8/R6K w - - 0 1',{defense:true});
  game.submitMove('white',{from:'a7',to:'a8',promotion:'r'});game.submitMove('black',{from:'h8',to:'g8'});
  assert.equal(game.defensePreview('white').find((piece)=>piece.square==='a8').type,'r');
  assert.ok(game.legalMoves('a8','white').some((guard)=>guard.to==='a1'));
  game.submitDefense('white',{from:'a8',to:'a1'});game.submitDefense('black',{pass:true});
  assert.equal(at(game,'a8').type,'r');assert.equal(game.getState().lastRound[0].defense.status,'applied');
});
