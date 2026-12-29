#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const B=require('./src/board'),R=require('./src/solver'),Lab=require('./examples/lab');
function main(args){
  const [src,mode,from,to,...params]=args;
  if(!src||src==='--help'){
    console.log('node cli.js demo:branch move R4.2 J2.3\nnode cli.js <board.epcb2> <move|swap> <from> <to> [--project=path.eprj3] [--max=0..4] [--keep=id,id] [--block=pin,pin] [--margin=mil]');
    return;
  }
  const query={mode,from,to};
  let project;
  for(const opt of params){
    const [k,...r]=opt.split('='),v=r.join('=');
    if(!v)throw Error('缺少参数值 '+k);
    if(k==='--max')query.maxCuts=Number(v);
    else if(k==='--margin')query.margin=Number(v);
    else if(k==='--keep')query.keep=v.split(',');
    else if(k==='--block')query.noSolder=v.split(',');
    else if(k==='--project')project=fs.readFileSync(v,'utf8');
    else throw Error('未知参数 '+k);
  }
  if(src.startsWith('demo:')&&!['demo:branch','demo:loop','demo:locked'].includes(src))throw Error('没有此教学样例');
  const source=src.startsWith('demo:')?Lab(src.slice(5)):fs.readFileSync(path.resolve(src),'utf8');
  const result=R.report(R.plan(B.parse(source,project),query));
  console.log(JSON.stringify(result,null,2));
  if(!result.best)process.exitCode=2;
}
try{main(process.argv.slice(2))}
catch(e){console.log(JSON.stringify({status:'REFUSED',reason:e.message}));process.exitCode=1}
