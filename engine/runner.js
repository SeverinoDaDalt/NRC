import {readFile,readdir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {Session} from './session.js';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
export async function runtimes(){
 const manifest=JSON.parse(await readFile(join(root,'rules/manifest.json'))), result={};
 for(const [mode,config] of Object.entries(manifest)){
  const directory=join(root,'rules',mode,'game_rules'),hash=createHash('sha256');
  for(const name of (await readdir(directory)).filter(n=>n.endsWith('.js')&&!n.endsWith('.test.js')).sort()){hash.update(name);hash.update(await readFile(join(directory,name)));}
  if(hash.digest('hex')!==config.fingerprint)throw new Error(`Rules integrity failure: ${mode}`);
  const load=name=>import(pathToFileURL(join(directory,name+'.js')).href);
  const [game,position,analysis,defense,resolution]=await Promise.all(['simultaneous-chess','variant-position','rule-analysis','defense-moves','simultaneous-resolution'].map(load));
  result[mode]={...config,mode,Game:game.SimultaneousChessGame,...position,...analysis,...defense,...resolution};
 }
 return result;
}
export function dispatcher(profiles){
 const sessions=new Map();let sequence=0;
 return request=>{
  if(request.op==='profiles')return Object.fromEntries(Object.entries(profiles).map(([m,p])=>[m,{version:p.version,fingerprint:p.fingerprint}]));
  if(request.op==='create'){
   const runtime=profiles[request.mode];if(!runtime)throw new Error('Unknown mode.');
   if(sessions.size>=64)throw new Error('Engine capacity reached.');
   const id=String(++sequence);sessions.set(id,new Session(runtime,request.fen));return {id};
  }
  const session=sessions.get(request.session);if(!session)throw new Error('Unknown session.');
  switch(request.op){
   case 'close': sessions.delete(request.session);return true;
   case 'state':return session.state(request.color);
   case 'public':return session.publicState();
   case 'observation':return session.observation(request.color);
   case 'preview':return session.preview(request.color,request.attack);
   case 'validate':return session.validatePlan(request.color,request.plan);
   case 'plan':session.plan(request.color,request.plan);return session.state(request.color);
   case 'attack':session.attack(request.color,request.move);return session.state(request.color);
   case 'defend':session.defend(request.color,request.move);return session.state(request.color);
   case 'withdraw':session.withdraw(request.color);return session.state(request.color);
   case 'undo':session.undo();return session.publicState();
   case 'restart':session.restart();return session.publicState();
   default:throw new Error('Unknown operation.');
  }
 };
}
if(process.argv[1] && await realpath(process.argv[1])===fileURLToPath(import.meta.url)){
 const dispatch=dispatcher(await runtimes());
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let request;try{
   if(Buffer.byteLength(line)>2*1024*1024)throw new Error('Request too large.');
   request=JSON.parse(line);process.stdout.write(JSON.stringify({id:request.id,result:dispatch(request)})+'\n');
  }catch(error){process.stdout.write(JSON.stringify({id:request?.id,error:error.message})+'\n');}
 }
}
