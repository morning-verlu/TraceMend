const test=require('node:test'),assert=require('node:assert/strict');
const Lab=require('../examples/lab'),B=require('../src/board'),R=require('../src/solver'),D=require('../src/probes');
const solve=(k,swap=false)=>R.plan(B.parse(Lab(k)),{mode:swap?'swap':'move',from:swap?'J2.2':'R4.2',to:'J2.3'});
test('the shortest probe list keeps all distinguishable outcomes including ambiguous bypasses',()=>{
  for(const [k,swap,count,size] of [['branch',false,4,2],['loop',false,4,2],['branch',true,12,4],['locked',false,10,4]]){
    const {t,solutions:[p]}=solve(k,swap),d=p.diagnostics;
    assert.equal(d.distinct,count);assert.equal(d.checks.length,size);
    // Independent enumeration of every shorter subset of the original 10 pairs.
    const rows=[];
    for(let i=0;i<d.masks;i++){
      const c=p.cuts.filter((_,j)=>i&(1<<j));
      const w=p.wires.filter((_,j)=>i&(1<<(p.cuts.length+j)));
      const pairs=R.connect(t,c,w).pairs;
      rows.push(pairs.map(x=>Number(x.is)));
      const omitted=d.steps.filter((_,j)=>!(i&(1<<j)));
      const found=D.identify(d,d.checks.map(x=>Number(pairs[x.i].is)).join(''));
      assert(found.some(x=>x.join()===omitted.join()));
    }
    assert.equal(new Set(rows.map(row=>row.join(''))).size,count);
    for(let m=0;m<1<<p.pairs.length;m++){
      if(m.toString(2).replaceAll('0','').length>=size)continue;
      const result=new Set(rows.map(r=>r.filter((_,j)=>m&(1<<j)).join('')));
      assert(result.size<count,k+' shorter subset '+m);
    }
  }
});
test('incomplete or inconsistent observations never force a unique diagnosis',()=>{
  const d=solve('loop').solutions[0].diagnostics;
  assert.deepEqual(D.identify(d,'11'),[['×1','×2'],['×2'],['×1']]);
  assert.deepEqual(D.identify(d,'01'),[[]]);
  assert.equal(D.identify(d,'??').length,8);
  assert.equal(D.identify(d,'?0').length,4);
  const other=solve('branch',true).solutions[0].diagnostics;
  const impossible=Array.from({length:16},(_,i)=>i.toString(2).padStart(4,'0')).find(x=>!other.outcomes.some(r=>r.code===x));
  assert.deepEqual(D.identify(other,impossible),[]);
  assert.throws(()=>D.identify(d,'101'));
});
