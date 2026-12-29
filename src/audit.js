// Compare released design intent with the parsed PCB. All readers operate on data
// passed by the caller. Never edit an input file or accept a partial target.
const Audit=(()=>{
  'use strict';
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const read=data=>typeof data==='string'?JSON.parse(data.replace(/^\uFEFF/,'')):data;
  function intent(data){
    const src=read(data),map=new Map();
    check(src?.version==='2.0.0'&&src.components,'需要 2.0.0 版原理图网表 .enet');
    for(const c of Object.values(src.components)){
      if(c.props?.['Convert to PCB']==='no')continue;
      const ref=c.props?.Designator;
      check(typeof ref==='string'&&ref&&c.pinInfoMap,'原理图网表缺少位号或管脚');
      for(const p of Object.values(c.pinInfoMap)){
        check((typeof p.number==='string'||Number.isSafeInteger(p.number))&&String(p.number)&&typeof p.net==='string','原理图管脚记录不完整');
        const name=ref+'.'+p.number;
        check(!map.has(name),'原理图管脚标识重复 '+name);
        map.set(name,p.net);
      }
    }
    check(map.size,'网表没有可比管脚');
    return map;
  }
  function netlist(board,data){
    const expected=intent(data),differences=[];
    let matched=0;
    for(const [pin,p] of board.pins){
      if(expected.get(pin)!==p.net)differences.push({pin,pcb:p.net,enet:expected.get(pin)??null});
      else matched++;
    }
    for(const [pin,net] of expected)if(net&&!board.pins.has(pin))differences.push({pin,pcb:null,enet:net});
    return {type:'enet',ok:!differences.length,pads:board.pins.size,matched,differences};
  }
  // Define a mapping only if a coordinate, face and pin name match uniquely.
  // Preserve repeated pin numbers at distinct physical positions. Collapse
  // duplicate drill-side rows, never distinct pins.
  function probe(board,data){
    const src=read(data),cols=src?.pins?.fields,rows=src?.pins?.rows;
    check(src?.lengthUnit==='mil'&&Array.isArray(cols)&&Array.isArray(rows)&&rows.length,'需要 mil 单位的 FlyingProbeTesting.json');
    const indices=['PIN_NAME','PIN_X','PIN_Y','LAYER','PIN_TYPE','NET_NAME'].map(k=>cols.indexOf(k));
    check(indices.every(i=>i>=0)&&new Set(cols).size===cols.length,'飞针文件缺列或有重复列');
    const items=new Map(),byName=new Map(),differences=[],aliases=[];
    const tolerance=.025;
    for(const row of rows){
      const [name,x,y,layer,type,net]=indices.map(i=>row[i]);
      check(typeof name==='string'&&name&&Number.isFinite(x)&&Number.isFinite(y)&&typeof net==='string'&&['T','B'].includes(layer)&&['DIP','SMD'].includes(type),'不支持的飞针焊盘记录');
      const side=type==='DIP'?3:layer==='T'?1:2;
      const key=JSON.stringify([name,x,y,side]);
      if(items.has(key)){
        check(items.get(key).net===net,'同一飞针位置记录了不同网络 '+name);
        continue;
      }
      const p={name,x,y,side,net};
      if(!byName.has(name))byName.set(name,[]);
      byName.get(name).push(p);items.set(key,p);
    }
    const forward=new Map(),back=new Map(),used=new Set(),unused=[];
    let exact=0,matched=0;
    function associate(x,y){
      if((forward.has(x)&&forward.get(x)!==y)||(back.has(y)&&back.get(y)!==x))return false;
      forward.set(x,y);back.set(y,x);return true;
    }
    for(const p of board.atoms){
      if(p.kind!=='PAD')continue;
      const raw=p.pin.split('@')[0],name=raw.replace(/\.([^.]+)$/,'_$1');
      const candidates=(byName.get(name)||[]).filter(q=>q.side===p.l&&Math.hypot(q.x-p.center[0],q.y-p.center[1])<=tolerance);
      if(candidates.length!==1||used.has(candidates[0])){
        if(p.net)differences.push({pin:p.pin,reason:'没有唯一匹配的焊盘坐标和层'});
        continue;
      }
      const q=candidates[0];used.add(q);
      if(!p.net){unused.push(q);continue}
      if(!q.net||!associate(p.net,q.net)){
        differences.push({pin:p.pin,pcb:p.net,probe:q.net,reason:'网络拆分、合并或缺失'});continue;
      }
      matched++;
      if(q.net===p.net)exact++;
    }
    const unique=new Set();
    for(const p of items.values()){
      if(!used.has(p))differences.push({pin:p.name,reason:'飞针记录未在对应位置匹配 PCB'});
    }
    for(const p of unused)if(p.net){
      if(back.has(p.net)||unique.has(p.net))differences.push({pin:p.name,reason:'无网络焊盘在飞针表中与其他焊盘同网'});
      unique.add(p.net);
    }
    for(const [pcb,probe] of forward)if(pcb!==probe)aliases.push({pcb,probe});
    return {type:'probe',ok:!differences.length,pads:board.pins.size,matched,exact,aliases,differences,
      toleranceMil:tolerance,rows:rows.length,uniquePositions:items.size,unassigned:unused.length};
  }
  function verify(board,{enet,probeData}){
    const results=[];
    if(enet!==undefined)results.push(netlist(board,enet));
    if(probeData!==undefined)results.push(probe(board,probeData));
    return {ok:results.every(r=>r.ok),results};
  }
  function requireMatch(audit){
    const first=audit.results.find(r=>!r.ok);
    if(first)throw Error((first.type==='enet'?'原理图':'飞针')+'对照发现 '+first.differences.length+' 处差异 · '+first.differences[0].pin+'，请检查文件版本和管脚');
  }
  function infer(board,target){
    const {differences}=netlist(board,target);
    check(differences.length,'目标网表与 PCB 的联网焊盘一致，无需改接');
    check(differences.every(d=>d.pcb&&d.enet),'有新增、移除或悬空引脚，不能归纳为已知两网改接');
    let q;
    if(differences.length===1){
      const d=differences[0],p=[...board.pins.values()].find(x=>x.net===d.enet);
      check(p,'目标网络在原板不存在');
      q={mode:'move',from:d.pin,to:p.pin};
    }else{
      const [a,b]=differences;
      check(differences.length===2&&a.enet===b.pcb&&b.enet===a.pcb,'变更超过一次单脚改接或两脚互换，停止自动推断');
      q={mode:'swap',from:a.pin,to:b.pin};
    }
    return {...q,differences};
  }
  return {netlist,probe,verify,requireMatch,infer};
})();
if(typeof module!=='undefined')module.exports=Audit;
