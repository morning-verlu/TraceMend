const {test}=require('node:test'),assert=require('node:assert/strict');
const Board=require('../src/board'),Lab=require('../examples/lab');
const parse=Board.parse;
const record=(type,id,v)=>JSON.stringify({type,id})+'||'+JSON.stringify(v)+'|';
const append=(type,id,v)=>Lab()+'\n'+record(type,id,v);
const pad={layerId:12,netName:'P402',centerX:10,centerY:30,
  defaultPad:{padType:'ELLIPSE',width:24,height:24},plated:true};

test('project index must identify this exact PCB, regardless of title',()=>{
  const idx=id=>JSON.stringify({profile:{pcbs:{[id]:{title:'board'}}}});
  assert.equal(parse(Lab(),idx('demo-branch')).pins.get('R4.2').net,'P402');
  assert.throws(()=>parse(Lab(),idx('different')),/UUID/);
});
test('resolve Device footprint through attributes, mirror local y before rotation on bottom',()=>{
  const src=[
    record('DOCHEAD',null,{docType:'FOOTPRINT',uuid:'f'}),
    record('PAD','p',{...pad,layerId:1,num:'4',padAngle:15}),
    record('DOCHEAD',null,{docType:'DEVICE',uuid:'d'}),
    record('META','META',{attributes:{Footprint:'f'}}),
    record('DOCHEAD',null,{docType:'PCB',uuid:'board'}),
    record('COMPONENT','c',{layerId:2,x:90,y:20,angle:90}),
    record('ATTR','dev',{parentId:'c',key:'Device',value:'d'}),
    record('ATTR','ref',{parentId:'c',key:'Designator',value:'R1'}),
    record('PAD_NET',JSON.stringify(['PAD_NET','c','4','p']),{padNet:'IO'})
  ].join('\n');
  const p=parse(src).pins.get('R1.4');
  assert.equal(p.l,2);
  assert.equal(p.a,75);
  assert(Math.abs(p.center[0]-120)<1e-8&&Math.abs(p.center[1]-30)<1e-8);
});
test('unknown footprints and inconsistent mapping cannot silently vanish',()=>{
  assert.throws(()=>parse(append('COMPONENT','ghost',{x:0,y:0,layerId:1,attrs:{Footprint:'bad'}})),/缺少封装/);
  assert.throws(()=>parse(append('PAD_NET',JSON.stringify(['PAD_NET','R4','3','nonexistent']),{padNet:'P402'})),/映射/);
  assert.throws(()=>parse(append('PAD','x',{...pad,layerId:3})),/焊盘层/);
  assert.throws(()=>parse(append('PAD','x',{...pad,defaultPad:{padType:'POLYGON'}})),/POLYGON/);
});
test('standalone pad rules also distinguish plated vias, offsets and special layers',()=>{
  const base=parse(append('PAD','x',pad));
  assert.equal(base.pins.get('@x').l,3);
  assert(!base.excluded.has('P402'));
  for(const q of [{plated:false},{padOffsetX:10},{specialPad:[{layerId:1}]}])
    assert.match(parse(append('PAD','x',{...pad,...q})).excluded.get('P402'),/特殊/);
});
test('pours and explicit net constraints exclude the target even on generic net names',()=>{
  assert.match(parse(append('POUR','pour',{netName:'P402'})).excluded.get('P402'),/铺铜/);
  const net=JSON.stringify(['NET','P402']);
  assert.match(parse(append('NET',net,{differentialName:'pair'})).excluded.get('P402'),/受约束/);
});
test('apply newer tickets and tombstones before reconstructing copper',()=>{
  const row=(ticket,v)=>'{"type":"VIA","ticket":'+ticket+',"id":"stale"}||'+v+'|';
  const original='{"viaDiameter":24,"centerX":600,"centerY":100,"netName":"P402"}';
  for(const gone of ['','""']){
    const src=Lab()+'\n'+row(8,original)+'\n'+row(10,gone)+'\n'+row(9,original);
    assert(!parse(src).atoms.some(p=>p.id==='stale'));
    assert(parse(src+'\n'+row(11,original)).atoms.some(p=>p.id==='stale'));
  }
  assert.throws(()=>parse(Lab()+'\n'+row(1,'')+'\n'+row(1,original)),/冲突/);
});
test('the smaller document client wins a same-ticket conflict independent of order',()=>{
  const group=(client,x)=>'{"type":"DOCHEAD"}||'+JSON.stringify({uuid:'demo-branch',docType:'PCB',client})+'|\n'+
    '{"type":"VIA","id":"z","ticket":4}||'+JSON.stringify({centerX:x,centerY:100,viaDiameter:24})+'|';
  for(const rows of [[group('aa',20),group('zz',40)],[group('zz',40),group('aa',20)]]){
    const v=parse([Lab(),...rows].join('\n')).atoms.find(p=>p.id==='z');
    assert.equal(v.pts[0][0],20);
  }
  assert.throws(()=>parse(append('DELETE_DOC','id',{})),/删除标记/);
});
