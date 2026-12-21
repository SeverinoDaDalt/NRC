import test from 'node:test';
import assert from 'node:assert/strict';
import {runtimes,dispatcher} from '../engine/runner.js';
import {mkdtemp,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const profiles=await runtimes();
test('release current symlink starts the JSON-lines engine',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'nrc-release-'));
 try{
  await symlink(fileURLToPath(new URL('../',import.meta.url)),join(directory,'current'),'dir');
  const result=spawnSync(process.execPath,[join(directory,'current/engine/runner.js')],{
   input:JSON.stringify({id:1,op:'profiles'})+'\n',encoding:'utf8',timeout:10000
  });
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  const reply=JSON.parse(result.stdout);
  assert.equal(reply.id,1);
  for(const mode of ['defense','no-defense']) assert.equal(reply.result[mode].fingerprint,profiles[mode].fingerprint);
 }finally{await rm(directory,{recursive:true,force:true});}
});
for(const mode of ['defense','no-defense']){
 test(`${mode}: private complete plans, canonical validation and undo`,()=>{
  const dispatch=dispatcher(profiles),session=dispatch({op:'create',mode}).id;
  const call=(op,args={})=>dispatch({op,session,...args});
  const white={from:'g1',to:'f3'},black={from:'g8',to:'f6'};
  if(mode==='defense'){
   assert.throws(()=>call('plan',{color:'white',plan:{attack:white,defense:{from:'a1',to:'h8'}}}));
   assert.equal(call('state',{color:'white'}).ownAttack,null);
   call('attack',{color:'white',move:white});
   const state=call('state',{color:'white'});assert.equal(state.phase,'defense');
   assert.ok(state.availableMoves.some(m=>m.from==='f3'&&m.to==='d2'));
   call('defend',{color:'white',move:{from:'f3',to:'d2'}});
   const enemy=call('state',{color:'black'});assert.equal(enemy.ownAttack,null);assert.ok(!JSON.stringify(enemy).includes('defenderId'));
  }else call('plan',{color:'white',plan:white});
  const observation=call('observation',{color:'black'});assert.equal(observation.position.board.find(p=>p.square==='g1')?.type,'n');
  assert.equal(observation.ownAttack,undefined);assert.equal(observation.rulesFingerprint,profiles[mode].fingerprint);
  call('plan',{color:'black',plan:mode==='defense'?{attack:black,defense:null}:black});
  assert.equal(call('public').moveNumber,2);assert.equal(call('state',{color:'white'}).ownAttack,null);
  call('undo');assert.equal(call('public').moveNumber,1);
 });
}
