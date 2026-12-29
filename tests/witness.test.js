const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../src/board'),S=require('../src/solver'),G=require('../src/geometry'),E=require('../src/witness'),lab=require('../examples/lab');
test('every connected pair has a contiguous path and every open pair has disjoint islands',()=>{
  for(const [k,swap] of [['branch',false],['loop',false],['branch',true],['locked',false]]){
    const {t,solutions:[p]}=S.plan(B.parse(lab(k)),{mode:swap?'swap':'move',from:swap?'J2.2':'R4.2',to:'J2.3'});
    for(let m=0;m<1<<(p.cuts.length+p.wires.length);m++){
      const cuts=p.cuts.filter((_,i)=>m&(1<<i)),wires=p.wires.filter((_,i)=>m&(1<<(p.cuts.length+i)));
      const state=S.connect(t,cuts,wires);
      for(const {a,b,is} of state.pairs){
        const r=E.inspect(state,wires,a,b);
        assert.equal(r.connected,is);
        if(is){
          assert.equal(r.path[0].pin,a);assert.equal(r.path.at(-1).pin,b);
          for(const [j,item] of r.path.entries()){
            if(item.kind==='JUMPER'){
              const w=wires[item.wire];
              assert.deepEqual([w.a,w.b].sort(),[r.path[j-1].pin,r.path[j+1].pin].sort());
            }else if(j&&r.path[j-1].kind!=='JUMPER')
              assert(G.touch(state.pieces[r.path[j-1].index],state.pieces[item.index]));
          }
        }else{
          const [l,h]=r.sides;
          assert.equal(l[0].pin,a);assert.equal(h[0].pin,b);
          assert(!l.some(x=>h.some(y=>x.index===y.index||G.touch(state.pieces[x.index],state.pieces[y.index]))));
        }
      }
    }
  }
});
test('when the underside cut is omitted, the error path includes a bottom trace, two vias and the jumper',()=>{
  const {t,solutions:[p]}=S.plan(B.parse(lab('loop')),{from:'R4.2',to:'J2.3'});
  const state=S.connect(t,p.cuts.filter(c=>c.l===1),p.wires);
  const {path}=E.inspect(state,p.wires,'J2.2','J2.3');
  assert.equal(path.filter(x=>x.kind==='VIA').length,2);
  assert(path.some(x=>x.id==='bypass1'));assert(path.some(x=>x.kind==='JUMPER'));
});
