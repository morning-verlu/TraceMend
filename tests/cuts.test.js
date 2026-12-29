const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../src/board'),R=require('../src/solver'),Graph=require('../src/cutgraph'),Lab=require('../examples/lab');
const key=cuts=>cuts.map(c=>c.id).sort().join(',');
test('minimum cut and disjoint paths match brute force over all teaching sites',()=>{
  for(const [k,swap,opt] of [
    ['branch',false,{}],['branch',true,{}],['loop',false,{}],['locked',false,{}],
    ['branch',false,{keep:['tap1','main1']}],['loop',false,{maxCuts:1}]
  ]){
    const {options:o,t,certificate:d}=R.plan(B.parse(Lab(k)),{mode:swap?'swap':'move',from:swap?'J2.2':'R4.2',to:'J2.3',...opt});
    const feasible=[];
    for(let mask=0;mask<1<<o.length;mask++){
      const cuts=o.filter((_,j)=>mask&(1<<j));
      const state=R.connect(t,cuts,[]);
      if(!state.pairs.some(p=>p.is&&!p.want))feasible.push(cuts);
    }
    if(!feasible.length){assert.equal(d.minimum,null);assert.equal(d.blockedPair.length,2);continue}
    const min=Math.min(...feasible.map(x=>x.length));
    assert.equal(d.minimum,min);assert.equal(d.paths.length,min);
    const ids=d.paths.flatMap(p=>p.sites);
    assert.equal(new Set(ids).size,ids.length);
    const minimal=feasible.filter(c=>c.length===min).map(key);
    assert(minimal.includes([...d.oneCut].sort().join(',')));
    const found=[];
    Graph.build(t,o,R.connect).search(min,c=>found.push(key(c)),{tried:0,expanded:0});
    assert.deepEqual(found.sort(),minimal.sort());
    for(const cuts of feasible)for(const p of d.paths)assert(cuts.some(c=>p.sites.includes(c.id)));
  }
});
test('500 deterministic graphs including parallel edges, cycles and residual reroutes',()=>{
  let seed=183;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let i=0;i<500;i++){
    const n=3+random(5),edges=Array.from({length:1+random(10)},()=>[random(n),random(n)]);
    const t={target:new Map([['A','X'],['B','Y']]),nets:['X','Y']};
    const o=edges.map((_,j)=>({id:String(j)}));
    const graph=Graph.build(t,o,()=>({at:new Map([['A',0],['B',n-1]]),root:j=>edges[j>>1][j%2],
      pieces:o.flatMap(({id})=>[{kind:'LINE',id},{kind:'LINE',id}])}));
    // Independent oracle: enumerate all assignments of free vertices to shores.
    let expected=Infinity;
    for(let m=0;m<1<<(n-2);m++){
      const left=j=>j===0||j!==n-1&&!!(m&(1<<(j-1)));
      expected=Math.min(expected,edges.filter(([a,b])=>left(a)!==left(b)).length);
    }
    const {minimum,paths,oneCut}=graph.certificate();
    assert.equal(minimum,expected);assert.equal(oneCut.length,expected);
    const used=new Set();
    for(const p of paths){
      let cur=0;
      for(const k of p.sites){
        assert(!used.has(k));used.add(k);
        const [u,v]=edges[k];assert(u===cur||v===cur);cur=cur===u?v:u;
      }
      assert.equal(cur,n-1);
    }
  }
});
