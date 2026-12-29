const test=require('node:test'),assert=require('node:assert/strict');
const Lab=require('../examples/lab'),B=require('../src/board'),S=require('../src/solver'),Raster=require('../src/raster');
test('tiled and dense raster agree on every cell-connected pair after omissions and a via bypass',()=>{
  const {t,solutions:[p]}=S.plan(B.parse(Lab('loop')),{from:'R4.2',to:'J2.3'});
  for(const step of [.5,1,2]){
    for(let m=0;m<8;m++){
      const c=p.cuts.filter((_,i)=>m&(1<<i)),w=m&4?p.wires:[];
      const dense=Raster.inspect(t,c,w,step),tiles=Raster.inspect(t,c,w,step,true);
      assert(tiles.tiled&&!dense.tiled);
      assert.deepEqual(tiles.pairs,dense.pairs);
      assert.deepEqual(tiles.pairs,S.connect(t,c,w).pairs);
    }
  }
});
test('long empty regions do not require allocating a dense bounding box',()=>{
  const t=S.task(B.parse(Lab()),{from:'R4.2',to:'J2.3'});
  const G=require('../src/geometry');
  t.atoms.push(G.atom({kind:'LINE',id:'far',net:'P403',l:2},[[9900,5000],[10000,5100]],6));
  const r=Raster.inspect(t,[],[],.5);
  assert(r.tiled);assert(r.width*r.height>150000000);
  assert(r.gridBytes<4*1024*1024);
  assert.deepEqual(r.pairs,S.connect(t,[],[]).pairs);
});
