const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../src/solver'),B=require('../src/board'),Lab=require('../examples/lab');
const req={from:'R4.2',to:'J2.3'};
const solve=(variant='branch',opt={})=>R.plan(B.parse(Lab(variant)),{...req,...opt});
test('a branch is isolated, the connector stays on the original net',()=>{
  const {solutions:[p],t}=solve();
  assert.deepEqual(p.cuts.map(c=>c.id),['tap1']);
  assert.equal(p.wires.length,1);
  assert.deepEqual([p.wires[0].a,p.wires[0].b],['J2.3','R4.2']);
  assert.equal(p.pairs.length,10);assert(p.pairs.every(w=>w.ok));
  assert.equal(t.target.get('J2.2'),'P402');
  assert.equal(R.connect(t,[],p.wires).pairs.filter(w=>!w.ok).length,6);
  assert.equal(R.connect(t,p.cuts,[]).pairs.filter(w=>!w.ok).length,2);
});
test('bypass forces a second cut on the reverse side',()=>{
  assert.equal(solve('loop',{maxCuts:1}).solutions.length,0);
  const {solutions:[p],t}=solve('loop');
  assert.deepEqual(p.cuts.map(c=>c.l).sort(),[1,2]);
  for(const c of p.cuts)assert(!R.connect(t,[c],p.wires).ok);
  assert(R.connect(t,p.cuts,p.wires).ok);
});
test('swap two pins, compare results and repeat deterministically',()=>{
  const opt={from:'J2.2',mode:'swap'};
  const r=solve('branch',opt),p=r.solutions[0];
  assert.equal(p.cuts.length,2);assert.equal(p.wires.length,2);
  assert.deepEqual(R.report(solve('branch',opt)),R.report(r));
  for(const w of p.wires)assert(!R.connect(r.t,p.cuts,[w]).ok);
});
test('locked trace, protected pin, insufficient space or budget',()=>{
  for(const [k,q] of [['locked',{maxCuts:1}],['branch',{keep:['tap1','main1']}],['branch',{noSolder:['R4.2']}],
    ['branch',{margin:300}],['branch',{maxCuts:0}]]){
    assert.equal(solve(k,q).solutions.length,0);
  }
});
test('reject missing connectivity even when labels agree',()=>{
  const src=Lab().split('\n').filter(r=>!r.includes('"id":"tap1"')).join('\n');
  assert.throws(()=>R.plan(B.parse(src),req),/未连通/);
  assert.throws(()=>solve('branch',{to:'C1.2'}),/电源/);
  assert.throws(()=>solve('branch',{to:'J2.2'}),/同一网络/);
  assert.throws(()=>solve('branch',{to:'404'}),/找不到/);
});
test('foreign copper intersects an edited net on one side only',()=>{
  const overlay=l=>Lab()+'\n{"type":"LINE","id":"x"}||'+JSON.stringify({
    netName:'N',layerId:l,width:6,startX:720,endX:720,startY:440,endY:560})+'|';
  assert.throws(()=>R.plan(B.parse(overlay(1)),req),/冲突/);
  assert(R.plan(B.parse(overlay(2)),req).solutions.length>0);
});
test('locking only the preferred segment still allows an alternate reconstruction',()=>{
  const r=solve('locked');
  assert.deepEqual(r.solutions[0].cuts.map(s=>s.id),['main1','main2']);
  assert.equal(r.solutions[0].wires.length,2);
  assert.equal(solve('locked',{noSolder:['U1.14']}).solutions.length,0);
});
const raster=require('../src/raster');
test('independent raster, replay every subset of edits in each winning plan',()=>{
  for(const [k,opt] of [['branch',{}],['branch',{mode:'swap',from:'J2.2'}],['loop',{}],['locked',{}]]){
    const {t,solutions}=solve(k,opt);
    for(const {cuts,wires} of solutions){
      for(let bits=0;bits<1<<(cuts.length+wires.length);bits++){
        const c=cuts.filter((_,i)=>bits&(1<<i)),w=wires.filter((_,i)=>bits&(1<<(i+cuts.length)));
        const expect=R.connect(t,c,w);
        const pixels=raster.inspect(t,c,w);
        assert.deepEqual(pixels.pairs,expect.pairs,k+' '+bits);
      }
    }
  }
});
test('refuse unknown constraint identifiers instead of ignoring typos',()=>{
  assert.throws(()=>solve('branch',{keep:['TAP1']}),/线段 ID/);
  assert.throws(()=>solve('branch',{noSolder:['J2.03']}),/不可跨接/);
});
test('no-plan evidence separates blocked anchors from a cut budget or an inseparable pair',()=>{
  const blocked=solve('locked',{noSolder:['U1.14']});
  const e=blocked.certificate.reconnectionExample;
  assert.deepEqual(e.cuts.sort(),['main1','main2']);
  assert.deepEqual(e.pair.sort(),['J2.2','U1.14']);
  assert(e.sides.flat().some(p=>p.pin==='U1.14'&&p.excluded==='blocked'));
  assert(!solve('loop',{maxCuts:1}).certificate.reconnectionExample);
  assert(!solve('branch',{margin:300}).certificate.reconnectionExample);
  assert(!solve().certificate.reconnectionExample);
});
