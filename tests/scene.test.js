const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const Lab=require('../examples/lab'),B=require('../src/board'),S=require('../src/solver'),Scene=require('../src/scene'),brief=require('../src/brief');
test('README graphic is generated from current source and complete verified CLI output',()=>{
  const svg=execFileSync(process.execPath,['cli.js','demo:branch','move','R4.2','J2.3','--format=svg'],{encoding:'utf8'});
  assert.equal(svg,fs.readFileSync('docs/preview.svg','utf8'));
  assert.match(svg,/10 \/ 10 对符合目标/);assert.match(svg,/>W1</);
  assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script|<image|<foreignObject/);
});
test('an external document cannot select teaching artwork by UUID, and SVG text is escaped',()=>{
  const board=B.parse(Lab('fork')),result=S.plan(board,{mode:'swap',from:'R4.2',to:'J2.3',maxCuts:4});
  board.name='</text><script>alert(1)</script>';
  const svg=brief(result);
  assert.doesNotMatch(svg,/<script|SIGNAL LAB/);assert.match(svg,/&#60;script&#62;/);
  assert.match(svg,/256 种操作组合/);
  const {t,solutions:[{cuts,wires}]}=result;
  const state={board,t,cuts,wires:wires.map((w,i)=>({...w,step:i+1})),replay:S.connect(t,cuts,wires)};
  for(const layers of [1,2,3])for(const scale of [.6,1,4,24]){
    const v=Scene.render(state,{width:375,height:210},{scale,layers});
    assert.doesNotMatch(v.body,/NaN|Infinity|undefined/);
  }
});
