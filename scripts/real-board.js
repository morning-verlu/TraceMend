#!/usr/bin/env node
// Read local samples by default. --fetch requests only these pinned public data files.
'use strict';
const fs=require('node:fs'),path=require('node:path'),hash=require('node:crypto'),assert=require('node:assert/strict');
const R=require('../src/solver'),B=require('../src/board');
const upstream='https://raw.githubusercontent.com/easyeda/easyeda-viewer/7f63cd8ce207f8300eea9dc37fedff44d488d672/samples/RA6E2-eprj3/';
const files={
  'RA6E2.eprj3':'a4b1f839d15161699fb45189b556bd2dc7ce4ab0a65726cb2833e0cefaf7222a',
  'pcb/PCB1.epcb2':'6b115e6b10ff2d6b0508b108bd6fa189b7a0143444cbf2a65760c7d41002a84f',
  'pcb/PCB1_1.epcb2':'0d59ae45be25e6246257ae5cf0502b7adf1e5f06e24a8183c4fe8f1c22ef4f4f',
  'pcb/PCB2.epcb2':'b397d46b568a09f6f320fa3c85cfc04f8d581157b8225bfb5b79c50cb2985ba3',
  'pcb/PCB3.epcb2':'1acde2f870ec1f1be935b5ffb0c300b817afe290c08bf26c2451dc982a90ec7f'
};
async function run(dir,download){
  const src={};
  for(const [name,digest] of Object.entries(files)){
    const f=path.join(dir,name);
    const fresh=!fs.existsSync(f)&&download;
    let buf;
    if(fresh){
      const res=await fetch(upstream+name,{signal:AbortSignal.timeout(60000)});
      assert(res.ok,'下载失败 '+name+' '+res.status);
      buf=Buffer.from(await res.arrayBuffer());
    }else buf=fs.readFileSync(f);
    assert.equal(hash.createHash('sha256').update(buf).digest('hex'),digest,'文件版本不符 '+name);
    if(fresh){fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,buf,{flag:'wx'})}
    src[name]=buf.toString('utf8');
  }
  const rows=[];
  for(const [f,text] of Object.entries(src)){
    if(!f.endsWith('.epcb2'))continue;
    const board=B.parse(text,src['RA6E2.eprj3']);
    assert.equal(board.parts,35);assert.equal(board.pins.size,172);
    for(const [mode,from,to] of [['move','R4.2','H2.17'],['swap','H2.18','H2.17'],['swap','H3.12','H3.13'],['swap','H3.9','H3.8']]){
      const q={mode,from,to};
      if(['PCB2','PCB3'].includes(board.name)){
        assert.throws(()=>R.plan(board,q),/未连通/);
        rows.push([board.name,mode,from,'refused']);continue;
      }
      const result=R.plan(board,q),{t,solutions:[best]}=result;
      const {cuts,wires}=best;
      assert.equal(cuts.length,mode==='move'?1:2);
      assert.equal(wires.length,cuts.length);
      if(mode==='move'){
        assert.equal(cuts[0].id,'e4658');
        assert.equal(t.target.get('H2.18'),'P402');assert.equal(t.target.get('U1.1'),'P402');
        assert.equal(t.target.get('R4.2'),'P403');
        assert.deepEqual([wires[0].a,wires[0].b].sort(),['H2.17','R4.2']);
      }
      const count=1<<(cuts.length+wires.length);
      for(let i=0;i<count;i++){
        const c=cuts.filter((_,k)=>i&(1<<k)),w=wires.filter((_,k)=>i&(1<<(k+cuts.length)));
        const {agree,vector}=R.verify(t,c,w);
        assert(agree,board.name+' '+from+' edit mask '+i);
        assert.equal(vector.ok,i===count-1);
        if(mode==='move'&&i===2)assert.equal(vector.pairs.filter(p=>!p.ok).length,6);
      }
      rows.push([board.name,mode,from,'verified',cuts.map(c=>c.id).join('+'),best.pairs.length,count]);
    }
  }
  console.log('Board,Mode,Pad,Status,Traces,Pairs,Subsets');
  console.log(rows.map(r=>r.join(',')).join('\n'));
}
const arg=process.argv[2];
run(arg&&arg!=='--fetch'?arg:'local/RA6E2',arg==='--fetch').catch(err=>{console.error(err);process.exitCode=1});
