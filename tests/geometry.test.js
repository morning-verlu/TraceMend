const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),B=require('../src/board');
const line=(a,b,l=1)=>G.atom({l},[a,b],1);
test('internal crossing, layer isolation, edge contact and a gap',()=>{
  const s=line([0,0],[10,0]);
  assert(G.touch(s,line([5,5],[5,-5])));
  assert(!G.touch(s,line([5,5],[5,-5],2)));
  assert(G.touch(s,line([2,2],[4,2])));
  assert(!G.touch(s,line([2,2.05],[4,2.05])));
  assert(G.touch(s,G.rect({l:3},[0,0],40,40,45)));
});
test('arc chord error and direction',()=>{
  for (let a of [90,-90,45,175]){
    const curve=G.arc([100,0],G.rotate([100,0],a),a);
    for(let j=1;j<curve.length;j++)
      assert(Math.abs(G.dist(G.mix(curve[j-1],curve[j],0.5),[0,0])-100)<0.01);
  }
});
test('invalid and ambiguous PCB refused',()=>{
  const h='{"type":"DOCHEAD"}||{"docType":"PCB"}|\n';
  assert.throws(()=>B.parse(h+h),/单张/);
  assert.throws(()=>B.parse(h+'incomplete'),/格式/);
  assert.throws(()=>B.parse(h,'{}'),/索引/);
});
