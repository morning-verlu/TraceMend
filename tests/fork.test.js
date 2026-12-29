const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../src/board'),S=require('../src/solver'),D=require('../src/probes'),Lab=require('../examples/lab');
const b=B.parse(Lab('fork')),q={mode:'swap',from:'R4.2',to:'J2.3',maxCuts:4};
test('double branch fixture requires four cuts and has one indispensable branch',()=>{
  const small=S.plan(b,{...q,maxCuts:3});
  assert.equal(small.solutions.length,0);assert.equal(small.certificate.minimum,4);
  assert.equal(S.plan(b,{...q,keep:['south1']}).certificate.minimum,null);
  const result=S.plan(b,q),expected=[];
  const {t,options}=result;
  assert.equal(options.length,13);
  const key=cuts=>cuts.map(c=>c.id).sort().join(',');
  for(let m=0;m<1<<options.length;m++){
    const c=options.filter((_,i)=>m&(1<<i));
    if(c.length>4)continue;
    if(!S.connect(t,c,[]).pairs.some(p=>p.is&&!p.want))expected.push(key(c));
  }
  assert.equal(expected.length,60);
  assert.deepEqual(result.solutions.map(s=>key(s.cuts)).sort(),expected.sort());
  const alt=S.plan(b,{...q,keep:[result.solutions[0].cuts[0].id]});
  assert(alt.solutions.length&&alt.solutions.length<60);
  assert(alt.solutions.every(s=>s.cuts.every(c=>c.id!==result.solutions[0].cuts[0].id)));
});
test('all 256 edits on two hubs agree across the vector and both raster grids and retain the actual omission',()=>{
  const {t,solutions:[{cuts,wires,diagnostics:d,pairs}]}=S.plan(b,q);
  assert.deepEqual([cuts.length,wires.length,d.masks,d.distinct,d.checks.length],[4,4,256,89,8]);
  const group=['U1.14','J2.2','J2.3'];
  assert.equal(pairs.length,15);
  for(const p of pairs)assert.equal(p.is,group.includes(p.a)===group.includes(p.b));
  for(let m=0;m<256;m++){
    const c=cuts.filter((_,i)=>m&(1<<i)),w=wires.filter((_,i)=>m&(1<<(4+i)));
    const {vector,agree}=S.verify(t,c,w);
    assert(agree);assert.equal(vector.ok,m===255);
    const bits=d.checks.map(q=>+vector.pairs[q.i].is).join('');
    const missed=d.steps.filter((_,j)=>!(m&(1<<j)));
    assert(D.identify(d,bits).some(v=>v.join()===missed.join()));
  }
});
