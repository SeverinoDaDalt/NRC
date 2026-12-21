import test from 'node:test';
import assert from 'node:assert/strict';
import { createPosition } from './variant-position.js';
import { repetitionKey } from './repetition.js';
import { SimultaneousChessGame } from './simultaneous-chess.js';

const round=(game,white,black)=>{game.submitMove('white',white);game.submitMove('black',black);game.submitDefense('white',{pass:true});game.submitDefense('black',{pass:true});};

test('third completed-round occurrence draws, including the initial board; undo and restart restore counting', () => {
  const game=new SimultaneousChessGame('7k/8/8/8/8/8/8/K7 w - - 0 1',{defense:true});
  assert.equal(game.getState().status.over,false); // No insufficient-material or stalemate draw.
  const out=()=>round(game,{from:'a1',to:'a2'},{from:'h8',to:'h7'});
  const back=()=>round(game,{from:'a2',to:'a1'},{from:'h7',to:'h8'});
  out();back();assert.equal(game.getState().repetitionCount,2);assert.equal(game.getState().status.over,false);
  out();back();assert.deepEqual(game.getState().status,{kind:'threefold-repetition',over:true,winner:null});
  assert.equal(game.getState().repetitionCount,3);assert.deepEqual(game.legalMoves('a1'),[]);
  assert.throws(()=>game.submitMove('white',{from:'a1',to:'a2'}),/over/);
  game.undo();assert.equal(game.getState().status.over,false);back();assert.equal(game.getState().status.kind,'threefold-repetition');
  game.restart();assert.equal(game.getState().repetitionCount,1);assert.equal(game.getState().status.over,false);
});

test('private attacks and guards never count as completed repetitions', () => {
  const game=new SimultaneousChessGame(undefined,{defense:true});
  game.submitMove('white',{from:'e2',to:'e4'});assert.equal(game.getState().repetitionCount,1);
  game.submitMove('black',{from:'e7',to:'e5'});game.submitDefense('white',{pass:true});
  assert.equal(game.getState().repetitionCount,1);assert.equal(game.getState().history.length,0);
  game.submitDefense('black',{pass:true});assert.equal(game.getState().repetitionCount,1);
});

test('position equivalence includes rights and relative freeze eligibility, not IDs or round number', () => {
  const position=createPosition();const renamed=structuredClone(position);
  renamed.round=20;renamed.board=renamed.board.map((piece)=>({...piece,id:'new-'+piece.id}));
  assert.equal(repetitionKey(position),repetitionKey(renamed));
  assert.notEqual(repetitionKey(position),repetitionKey({...position,rights:'KQ'}));
  const frozen={...position,board:position.board.map((piece)=>({...piece,frozenUntil:1}))};
  const later={...frozen,round:30,board:frozen.board.map((piece)=>({...piece,frozenUntil:30}))};
  assert.notEqual(repetitionKey(position),repetitionKey(frozen));assert.equal(repetitionKey(frozen),repetitionKey(later));
});

test('only usable en-passant rights distinguish a repeated position', () => {
  const position=createPosition('7k/8/8/3pP3/8/8/8/K7 w - - 0 1');
  const eligible={...position,enPassant:[{id:'d5',color:'black',to:'d6'}]};
  assert.notEqual(repetitionKey(position),repetitionKey(eligible));
  const absentPawn={...position,board:position.board.filter((piece)=>piece.square!=='e5')};
  assert.equal(repetitionKey(absentPawn),repetitionKey({...absentPawn,enPassant:eligible.enPassant}));
});
