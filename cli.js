#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const B=require('./src/board'),R=require('./src/solver'),Lab=require('./examples/lab'),A=require('./src/audit');
const read=f=>fs.readFileSync(f,'utf8');
function main(args){
  const [src,mode,...rest]=args;
  if(!src||src==='--help'){
    console.log('node cli.js demo:branch move R4.2 J2.3\nnode cli.js <board.epcb2> <move A B|swap A B|audit|eco target.enet> [--project=path.eprj3] [--enet=original.enet] [--probe=FlyingProbeTesting.json] [--max=0..4] [--keep=id,id] [--block=pin,pin] [--margin=mil] [--format=svg]');
    return;
  }
  if(!['move','swap','audit','eco'].includes(mode))throw Error('请选择 move、swap、audit 或 eco');
  const query={},sources={};
  let target,project,svg=false;
  if(mode==='eco')target=read(rest.shift());
  else if(mode!=='audit'){query.mode=mode;query.from=rest.shift();query.to=rest.shift()}
  const seen=new Set();
  for(const opt of rest){
    const [k,...r]=opt.split('='),v=r.join('=');
    if(!v.trim())throw Error('缺少参数值 '+k);
    if(seen.has(k))throw Error('重复参数 '+k);
    seen.add(k);
    if(k==='--project')project=read(v);
    else if(k==='--enet')sources.enet=read(v);
    else if(k==='--probe')sources.probeData=read(v);
    else if(mode==='audit')throw Error('校验模式不支持该参数 '+k);
    else if(k==='--format'&&v==='svg')svg=true;
    else if(k==='--max')query.maxCuts=Number(v);
    else if(k==='--margin')query.margin=Number(v);
    else if(k==='--keep')query.keep=v.split(',');
    else if(k==='--block')query.noSolder=v.split(',');
    else throw Error('未知参数 '+k);
  }
  if(src.startsWith('demo:')&&!['demo:branch','demo:loop','demo:locked','demo:fork'].includes(src))throw Error('没有此教学样例');
  const board=B.parse(src.startsWith('demo:')?Lab(src.slice(5)):read(src),project);
  const audit=A.verify(board,sources);
  if(mode==='audit'){
    if(!audit.results.length)throw Error('请提供 --enet 或 --probe 的对照文件');
    console.log(JSON.stringify({status:audit.ok?'CROSS_CHECK_MATCH':'MISMATCH',board:board.name,...audit},null,2));
    if(!audit.ok)process.exitCode=1;
    return;
  }
  A.requireMatch(audit);
  if(mode==='eco')Object.assign(query,A.infer(board,target));
  board.teaching=src.startsWith('demo:');
  const plan=R.plan(board,query);
  const result=R.report(plan);
  if(svg&&result.best){console.log(require('./src/brief')(plan));return}
  if(audit.results.length)result.crossCheck=audit;
  console.log(JSON.stringify(result,null,2));
  if(!result.best)process.exitCode=2;
}
try{main(process.argv.slice(2))}
catch(e){console.log(JSON.stringify({status:'REFUSED',reason:e.message}));process.exitCode=1}
