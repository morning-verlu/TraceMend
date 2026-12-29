const test=require('node:test'),assert=require('node:assert/strict'),A=require('../src/annotations');
const job=(type,text,x,y)=>({type,text,at:[x,y],pref:[x,y]});
test('group dense operations only at overview, recompute on zoom and pan',()=>{
  const marks=[job('cut','×1',30,36),job('wire','W1',38,40),job('cut','×2',64,48),job('pin','J1.3',40,50),job('pin','J2.3',300,170)];
  const start=A.layout([0,0,400,200],10,marks);
  assert.equal(start.cluster.dense.length,3);
  assert.deepEqual(start.labels.map(l=>l.m.text),['J2.3']);
  assert.equal(A.layout([0,0,400,200],10,marks,false).labels.length,5);
  const close=A.layout([10,20,90,60],2,marks);
  assert.equal(close.cluster,null);
  assert.equal(close.labels.length,4);
  for(const l of close.labels){
    assert(l.x-l.w/2>=10&&l.x+l.w/2<=90&&l.y-l.h/2>=20&&l.y+l.h/2<=60);
    for(const p of close.labels)if(p!==l)assert(Math.abs(p.x-l.x)>=(l.w+p.w)/2||Math.abs(p.y-l.y)>=(l.h+p.h)/2);
  }
});
test('a wire badge cannot hide a cut and pin marks never hide each other',()=>{
  const marks=[job('wire','W1',155,100),job('cut','×1',154,100),job('pin','U1.1',148,90),job('pin','U1.2',148,92)];
  const {labels,cluster}=A.layout([0,0,380,240],12,marks);
  assert.equal(cluster,null);assert.equal(labels.length,4);
  for(const l of labels)assert(Math.abs(l.x-154)>l.w/2||Math.abs(l.y-100)>l.h/2);
});
