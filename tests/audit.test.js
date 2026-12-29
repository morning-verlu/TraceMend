const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),{spawnSync}=require('node:child_process');
const B=require('../src/board'),A=require('../src/audit'),R=require('../src/solver'),Lab=require('../examples/lab'),Intent=require('../examples/intent');
const board=B.parse(Lab());
test('independent ENET fixture and source agree, both target diffs become verified plans',()=>{
  for(const mode of ['before','move','swap']){
    const fixture=JSON.parse(fs.readFileSync('examples/'+mode+'.enet','utf8'));
    assert.deepEqual(Intent(mode),fixture);
    if(mode==='before'){
      assert.equal(A.netlist(board,fixture).matched,25);
      assert.throws(()=>A.infer(board,fixture),/无需改接/);
    }else{
      const q=A.infer(board,fixture);
      assert.equal(q.mode,mode);
      const plan=R.plan(board,q);
      assert.equal(plan.solutions[0].cuts.length,mode==='swap'?2:1);
      for(const [pin,net] of plan.t.target){
        const [ref,num]=pin.split('.');
        assert.equal(fixture.components[ref].pinInfoMap[num].net,net);
      }
    }
  }
});
test('unexplained pins, incomplete exports and many changes never silently become a single ECO',()=>{
  const extra=Intent('swap');extra.components.R4.pinInfoMap['2'].net='P403';
  assert.throws(()=>A.infer(board,extra),/变更超过/);
  const lost=Intent('move');delete lost.components.C1;
  assert.throws(()=>A.infer(board,lost),/新增/);
  const dupe=Intent();dupe.components.Copy=dupe.components.C1;
  assert.throws(()=>A.netlist(board,dupe),/重复/);
  assert.throws(()=>A.requireMatch(A.verify(board,{enet:extra})),/差异/);
  assert.throws(()=>A.infer(board,{version:'2.0.0',components:{}}),/没有可比/);
});
const fields=['PIN_NAME','PIN_X','PIN_Y','LAYER','PIN_TYPE','NET_NAME'];
const pads=[['J_IR.1',0,0,'A'],['J_IR.2',0,100,'B'],['R.1',75,0,'A'],['R.2',75,100,'B']].map(([pin,x,y,net])=>({pin,net,center:[x,y],kind:'PAD',l:1}));
const model={pins:new Map(pads.map(p=>[p.pin,p])),atoms:pads};
const source=()=>({lengthUnit:'mil',pins:{fields,rows:[['J_IR_1',0,0,'T','SMD','A'],['J_IR_2',0,100,'T','SMD','NEW'],['R_1',75,0,'T','SMD','A'],['R_2',75,100,'T','SMD','NEW']]}});
test('probe names may be bijectively renamed, but missing, shorted, split or displaced pins fail',()=>{
  const a=A.probe(model,source());assert(a.ok);assert.equal(a.matched,4);assert.equal(a.exact,2);
  assert.deepEqual(a.aliases,[{pcb:'B',probe:'NEW'}]);
  for(const mutate of [r=>r.pop(),r=>r[0][1]+=.1,r=>r[0][5]='other',r=>r[0][5]='NEW',r=>r[0][3]='B',r=>r.push(['X_1',3,3,'T','SMD','A'])]){
    const f=source();mutate(f.pins.rows);assert(!A.probe(model,f).ok);
  }
  const f=source();f.pins.rows.push([...f.pins.rows[0]]);
  assert.equal(A.probe(model,f).uniquePositions,4);
  f.pins.rows.at(-1)[5]='B';assert.throws(()=>A.probe(model,f),/不同网络/);
});
test('CLI audit and inferred plans fail closed on a mismatched baseline',()=>{
  const exec=s=>spawnSync(process.execPath,['cli.js','demo:branch',...s.split(' ')],{encoding:'utf8'});
  for(const [arg,status,code] of [
    ['audit --enet=examples/before.enet','CROSS_CHECK_MATCH',0],
    ['audit --enet=examples/swap.enet','MISMATCH',1],
    ['eco examples/move.enet --enet=examples/before.enet','MODEL_MATCH',0],
    ['eco examples/swap.enet --enet=examples/move.enet','REFUSED',1],
    ['audit','REFUSED',1]
  ]){
    const x=exec(arg);assert.equal(x.status,code);assert.equal(JSON.parse(x.stdout).status,status);
  }
});
