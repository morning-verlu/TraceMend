// A diagnostic codebook for the chosen plan only. Each bit is one pad-pair
// observation. Different edit masks can have the same electrical outcome.
const Probes=(()=>{
  'use strict';
  function build(t,plan,connect){
    const {cuts,wires,pairs}=plan;
    const n=cuts.length+wires.length;
    if(n>8)return {available:false,reason:'操作超过 8 步，未枚举遗漏组合'};
    const ops=cuts.map((_,i)=>'×'+(i+1)).concat(wires.map((_,i)=>'W'+(i+1)));
    const groups=new Map();
    for(let mask=0;mask<1<<n;mask++){
      const c=cuts.filter((_,i)=>mask&(1<<i));
      const w=wires.filter((_,i)=>mask&(1<<(cuts.length+i)));
      const bits=connect(t,c,w).pairs.map(x=>Number(x.is)).join('');
      if(!groups.has(bits))groups.set(bits,[]);
      groups.get(bits).push(ops.filter((_,i)=>!(mask&(1<<i))));
    }
    const rows=[...groups.keys()],columns=new Map();
    function score(pin){
      const p=t.board.pins.get(pin);
      return (p.l===3?0:1)+(Math.min(p.w,p.h)*0.0254<0.4?3:0);
    }
    pairs.forEach(({a,b},i)=>{
      // Identical/complementary columns split the outcomes in the same way.
      const key=rows.map(r=>Number(r[i]!==rows[0][i])).join('');
      if(!key.includes('1'))return;
      const rank=score(a)+score(b);
      if(!columns.has(key)||rank<columns.get(key).rank)columns.set(key,{i,rank});
    });
    if(columns.size>16)return {available:false,reason:'不同的观测列过多，未做最少对数搜索'};
    const options=[...columns.values()].sort((a,b)=>a.rank-b.rank||a.i-b.i);
    const code=(row,choices)=>choices.map(i=>row[i]).join('');
    function search(start,count,pick){
      const size=new Set(rows.map(r=>code(r,pick))).size;
      if(size===rows.length)return pick;
      if(size*(2**count)<rows.length||count===0)return null;
      for(let j=start;j<=options.length-count;j++){
        const found=search(j+1,count-1,[...pick,options[j].i]);
        if(found)return found;
      }
      return null;
    }
    for(let count=Math.ceil(Math.log2(rows.length));count<=options.length;count++){
      const best=search(0,count,[]);
      if(best)return {
        available:true,steps:ops,masks:1<<n,distinct:rows.length,
        checks:best.map(i=>({i,a:pairs[i].a,b:pairs[i].b,want:pairs[i].want})),
        outcomes:rows.map(r=>({code:code(r,best),omitted:groups.get(r)}))
      };
    }
    throw Error('无法区分可观测状态');
  }
  function identify(table,bits){
    if(!table.available||bits.length!==table.checks.length||/[^01?]/.test(bits))throw Error('无效的通断记录');
    return table.outcomes.filter(o=>[...bits].every((v,j)=>v==='?'||o.code[j]===v)).flatMap(o=>o.omitted);
  }
  // Keep electrical observations separate from user-confirmed history.
  // First split by an unanswered observation. Only if no such split exists
  // ask about one step. Minimize the larger branch for the next answer only.
  function narrow(table,bits,done={}){
    if(!table.available||bits.length!==table.checks.length||/[^01?]/.test(bits))throw Error('无效的通断记录');
    const known=Object.entries(done);
    for(const [step,value] of known)if(!table.steps.includes(step)||typeof value!=='boolean')throw Error('无效的步骤记录');
    const keep=table.outcomes.filter(o=>[...bits].every((v,j)=>v==='?'||o.code[j]===v))
      .flatMap(o=>o.omitted.filter(m=>known.every(([k,v])=>v!==m.includes(k))).map(m=>({m,code:o.code})));
    let next=null;
    function consider(kind,key,yes){
      const no=keep.length-yes;
      if(!yes||!no)return;
      if(!next||Math.max(no,yes)<Math.max(next.no,next.yes))next={kind,key,yes,no};
    }
    if(keep.length>1){
      for(const [i,b] of [...bits].entries())if(b==='?'){
        consider('pair',i,keep.filter(o=>o.code[i]==='1').length);
      }
      if(!next)for(const step of table.steps)if(!Object.hasOwn(done,step)){
        consider('step',step,keep.filter(o=>!o.m.includes(step)).length);
      }
    }
    return {possible:keep.map(o=>o.m).sort((a,b)=>a.length-b.length),next};
  }
  return {build,identify,narrow};
})();
if(typeof module!=='undefined')module.exports=Probes;
