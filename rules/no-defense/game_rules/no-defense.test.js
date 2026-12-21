import test from 'node:test';
import assert from 'node:assert/strict';
import {SimultaneousChessGame} from './simultaneous-chess.js';
import {createPosition} from './variant-position.js';

test('no-defense mode resolves immediately after paired attacks and rejects a guard phase',()=>{
  const game=new SimultaneousChessGame();
  game.submitMove('white',{from:'e2',to:'e4',defense:{from:'f1',to:'e2'}});
  assert.equal(game.getState().history.length,0);
  game.submitMove('black',{from:'e7',to:'e5'});
  const state=game.getState();assert.equal(state.rulesVersion,'bef-aft-no-defense-v1');
  assert.equal(state.moveNumber,2);assert.equal(state.phase,undefined);assert.equal(state.history.length,2);
  assert.ok(state.history.every(move=>!move.defense));assert.throws(()=>game.submitDefense('white',{pass:true}));
});

test('no-defense games use threefold repetition and undo restores the game',()=>{
  const game=new SimultaneousChessGame('7k/8/8/8/8/8/8/K7 w - - 0 1');
  const round=(w,b)=>{game.submitMove('white',w);game.submitMove('black',b);};
  for(let i=0;i<2;i++){
    round({from:'a1',to:'a2'},{from:'h8',to:'h7'});
    round({from:'a2',to:'a1'},{from:'h7',to:'h8'});
  }
  assert.equal(game.getState().status.kind,'threefold-repetition');assert.equal(game.getState().repetitionCount,3);
  game.undo();assert.equal(game.getState().status.over,false);
});
