#!/usr/bin/env node
// Offline-first reproducibility suite. Fetch only named public data at pinned
// revisions. Never install or run anything supplied by a sample repository.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const B=require('../src/board'),S=require('../src/solver'),D=require('../src/probes'),A=require('../src/audit');
const cases=require('./boards.json');
const home=path.resolve(__dirname,'..','local','bench');
function check(data,info){
  assert.equal(data.length,info.size,'文件大小不符 '+info.path);
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),info.sha256,'文件摘要不符 '+info.path);
}
async function read(entry,kind,download){
  const info=entry.files[kind];
  const dir=path.join(home,entry.key),file=path.join(dir,'input'+path.extname(info.path));
  let data;
  if(!fs.existsSync(file)&&download){
    const url='https://raw.githubusercontent.com/'+entry.repo+'/'+entry.commit+'/'+info.path.split('/').map(encodeURIComponent).join('/');
    const response=await fetch(url,{signal:AbortSignal.timeout(65000)});
    assert(response.ok,entry.key+' '+kind+' '+response.status);
    data=Buffer.from(await response.arrayBuffer());
    check(data,info);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,data,{flag:'wx'});
  }else{
    if(!fs.existsSync(file))throw Error('首次使用请加 --fetch，缺少 '+entry.key+'/'+kind);
    data=fs.readFileSync(file);check(data,info);
  }
  if(kind!=='archive')return data.toString('utf8');
  const member='FlyingProbeTesting.json';
  const opts={encoding:'utf8',maxBuffer:2*1024*1024,windowsHide:true};
  // Extract a single named JSON member into memory, never archive paths.
  return process.platform==='win32'
    ?execFileSync('tar.exe',['-xOf',file,member],opts):execFileSync('unzip',['-p',file,member],opts);
}
async function run(download){
  const demos=[],rows=['Board,Pads,ENET,Probe,CutBound,Cuts,Wires,Pairs,Subsets,Distinct,Checks,FullMatches'];
  for(const entry of cases){
    const sample={key:entry.key,title:entry.title,repo:entry.repo};
    const keys=Object.keys(entry.files);
    const files=await Promise.all(keys.map(k=>read(entry,k,download)));
    keys.forEach((k,i)=>{sample[k==='archive'?'probeData':k]=files[i]});
    const b=B.parse(sample.pcb,sample.index);
    const audit=A.verify(b,sample);A.requireMatch(audit);
    const [from,to]=entry.pins;
    const request={mode:'swap',from,to,maxCuts:entry.key==='uart'?4:2};
    const r=S.plan(b,request),{t,certificate,solutions:[plan]}=r;
    assert(plan,entry.key+' 无方案');
    const {cuts,wires,pairs,diagnostics:d}=plan;
    const [first,second]=entry.expected;
    assert.deepEqual([...t.target.keys()].sort(),[...first,...second].sort());
    for(const p of pairs)assert.equal(p.is,first.includes(p.a)===first.includes(p.b));
    assert.equal(certificate.minimum,cuts.length);
    assert.equal(cuts.length,request.maxCuts);
    assert.equal(wires.length,cuts.length);
    assert(d.available);
    const count=1<<(cuts.length+wires.length);
    let matches=0;
    for(let m=0;m<count;m++){
      const c=cuts.filter((_,i)=>m&(1<<i)),w=wires.filter((_,i)=>m&(1<<(i+cuts.length)));
      const {vector,agree}=S.verify(t,c,w);
      assert(agree,entry.key+' 子集 '+m+' 几何不一致');
      const bits=d.checks.map(q=>Number(vector.pairs[q.i].is)).join('');
      const omitted=d.steps.filter((_,i)=>!(m&(1<<i)));
      assert(D.identify(d,bits).some(x=>x.join()===omitted.join()));
      if(vector.ok)matches++;
    }
    assert.equal(matches,1);
    if(entry.key==='uart')assert.equal(S.plan(b,{...request,maxCuts:3}).solutions.length,0);
    if(entry.key==='key')assert.equal(S.plan(b,{mode:'swap',from:'SW1.4',to:'SW2.4',maxCuts:4}).certificate.minimum,null);
    if(entry.key==='joy'){
      const blocked=S.plan(b,{mode:'swap',from:'J201.6',to:'J201.5',maxCuts:4});
      assert.equal(blocked.solutions.length,0);
      assert.equal(blocked.certificate.minimum,2);
      const sides=blocked.certificate.reconnectionExample.sides;
      for(const p of sides[0])for(const q of sides[1])assert.equal(p.layer&q.layer,0);
    }
    if(sample.enet){
      // Create a temporary changed netlist in memory. Never alter the fixture.
      const updated=JSON.parse(sample.enet);
      const pins=new Map();
      for(const v of Object.values(updated.components))for(const p of Object.values(v.pinInfoMap))
        pins.set(v.props.Designator+'.'+p.number,p);
      const a=pins.get(from),z=pins.get(to);
      [a.net,z.net]=[z.net,a.net];
      const inferred=A.infer(b,updated);
      assert.deepEqual([inferred.from,inferred.to].sort(),[from,to].sort());
      assert.equal(inferred.mode,'swap');
      assert.equal(A.netlist(b,updated).ok,false);
      sample.target=JSON.stringify(updated);
    }
    sample.request=request;demos.push(sample);
    const compared=k=>audit.results.find(r=>r.type===k)?.matched||0;
    const row=[entry.key,b.pins.size,compared('enet'),compared('probe'),certificate.minimum,cuts.length,wires.length,pairs.length,count,d.distinct,d.checks.length,matches];
    console.error('Verified '+entry.key+' · '+count+' subsets');rows.push(row.join(','));
  }
  const html=fs.readFileSync(path.resolve(__dirname,'../dist/TraceMend.html'),'utf8');
  const marker='<!-- optional local example -->';
  assert(html.includes(marker));
  const text=JSON.stringify(demos).replaceAll('<','\\u003c');
  fs.writeFileSync(path.join(home,'../Workshop.html'),html.replace(marker,()=>'<script>const LocalBoards='+text+'</script>'));
  console.log(rows.join('\n'));
}
run(process.argv.includes('--fetch')).catch(e=>{console.error(e);process.exitCode=1});
