#!/usr/bin/env node
// Slow oracle for the seven pinned local fixtures. Shares the parser, site list
// and vector replay, but never calls the cut graph, bridge selector or probe
// selector when constructing the reference result.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),B=require('../src/board'),S=require('../src/solver');
const id=cuts=>cuts.map(c=>c.id).sort().join(',');
function get(entry,k){
  const file=entry.files[k];
  const f=path.resolve(__dirname,'../local/bench',entry.key,'input'+path.extname(file.path));
  if(!fs.existsSync(f))throw Error('请先运行 node scripts/community.js --fetch');
  const buf=fs.readFileSync(f);
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),file.sha256);
  return buf.toString('utf8');
}
function* choices(items,n,start=0,prefix=[]){
  if(!n){yield prefix;return}
  for(let i=start;i<=items.length-n;i++)yield*choices(items,n-1,i+1,[...prefix,items[i]]);
}
function compare(a,b){
  for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-8)return a[i]-b[i];
  return 0;
}
function score(cuts,wires){
  return [cuts.length,wires.length,wires.filter(w=>w.fine).length,
    wires.reduce((sum,w)=>sum+w.span,0),-Math.min(...cuts.map(c=>c.clearance))];
}
// Search every minimum-size set of allowed direct pad pairs. Connecting n
// islands to two groups requires n-2 edges, if connected at all. Cycles add
// no value under this objective. Physical replay rejects incomplete forests.
function jumperReference(t,cuts,state,expected){
  const edges=[];
  for(const pins of expected)for(const [a,b] of choices(pins,2)){
    const p=t.board.pins.get(a),q=t.board.pins.get(b);
    if(p.locked||q.locked||!(p.l&q.l)||state.at.get(a)===state.at.get(b))continue;
    const span=Math.hypot(p.center[0]-q.center[0],p.center[1]-q.center[1])*.0254;
    edges.push({a,b,span,fine:Math.min(p.w,p.h,q.w,q.h)*.0254<.4});
  }
  const n=new Set(state.at.values()).size-2;
  let best=null;
  for(const wires of choices(edges,n)){
    if(!S.connect(t,cuts,wires).ok)continue;
    const candidate=score(cuts,wires);
    if(!best||compare(candidate,best)<0)best=candidate;
  }
  return best;
}
// Check minimality without discarding equal/complementary columns or relying
// on the searcher's lower bound. Up to 28 physical pairs fit an integer mask.
function checkDiagnosis(t,plan){
  const {cuts,wires,pairs,diagnostics:d}=plan;
  assert(pairs.length<=28);
  const rows=new Set();
  for(let i=0;i<1<<(cuts.length+wires.length);i++){
    const c=cuts.filter((_,j)=>i&(1<<j)),w=wires.filter((_,j)=>i&(1<<(j+cuts.length)));
    rows.add(S.connect(t,c,w).pairs.reduce((a,p,j)=>p.is?a|(1<<j):a,0));
  }
  assert.equal(rows.size,d.distinct);
  const distinguishes=mask=>{
    const seen=new Set();
    for(const row of rows){
      if(seen.has(row&mask))return false;
      seen.add(row&mask);
    }
    return true;
  };
  const toMask=ids=>ids.reduce((mask,j)=>mask|(1<<j),0);
  assert(distinguishes(toMask(d.checks.map(q=>q.i))));
  let tried=0;
  for(let n=0;n<d.checks.length;n++)for(const subset of choices(pairs.map((_,j)=>j),n)){
    tried++;assert(!distinguishes(toMask(subset)),'有更小的检查集合');
  }
  return tried;
}
function compareOne(entry){
  const board=B.parse(get(entry,'pcb'),get(entry,'index'));
  const [from,to]=entry.pins,maxCuts=entry.key==='uart'?4:2;
  const q={mode:'swap',from,to,maxCuts},t=S.task(board,q),options=S.sites(t);
  const feasible=new Map(),byDepth=[];
  let optimum=null;
  for(let n=0;n<=maxCuts;n++){
    let subsets=0,separated=0;
    for(const cuts of choices(options,n)){
      subsets++;
      const state=S.connect(t,cuts,[]);
      if(entry.expected[0].some(a=>entry.expected[1].some(b=>state.at.get(a)===state.at.get(b))))continue;
      separated++;
      const best=jumperReference(t,cuts,state,entry.expected);
      if(!best)continue;
      feasible.set(id(cuts),best);
      if(!optimum||compare(best,optimum)<0)optimum=best;
    }
    byDepth.push({cuts:n,subsets,separated});
  }
  const actual=S.plan(board,q);
  assert(optimum);
  assert.equal(actual.certificate.minimum,byDepth.find(d=>d.separated).cuts);
  const min=[...feasible.keys()].filter(key=>feasible.get(key)[0]===optimum[0]);
  assert.deepEqual(actual.solutions.map(s=>id(s.cuts)).sort(),min.sort());
  for(const s of actual.solutions)assert.equal(compare(score(s.cuts,s.wires),feasible.get(id(s.cuts))),0);
  const first=actual.solutions[0];
  assert.equal(compare(score(first.cuts,first.wires),optimum),0);
  const smaller=checkDiagnosis(t,first);
  return {key:entry.key,sites:options.length,byDepth,exhaustive:byDepth.reduce((n,d)=>n+d.subsets,0),
    expanded:actual.stats.expanded,geometryCandidates:actual.stats.tried,minimumCuts:optimum[0],
    feasibleAtMinimum:min.length,minimumWires:optimum[1],minimumChecks:first.diagnostics.checks.length,
    smallerCheckSetsExcluded:smaller};
}
const entries=require('./boards.json');
console.log(JSON.stringify(entries.map(compareOne),null,2));
