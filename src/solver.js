const Rescue = ((G,P,D,C) => {
  'use strict';
  const mil=0.0254, gap=6;
  function ensure(ok,why){if(!ok)throw Error(why)}
  function groups(n){
    const parents=Array.from({length:n},(_,i)=>i);
    function root(i){while(i!==parents[i]){parents[i]=parents[parents[i]];i=parents[i]}return i}
    function join(i,j){i=root(i);j=root(j);if(i===j)return false;parents[j]=i;return true}
    return {root,join};
  }
  function task(board,q){
    const {from,to,mode='move'}=q,a=board.pins.get(from),b=board.pins.get(to);
    ensure(a&&b,'找不到指定的焊盘');
    ensure(a.net!==b.net,'两个焊盘已经属于同一网络');
    ensure(['move','swap'].includes(mode),'未知任务类型');
    for(const id of q.keep||[])ensure(board.atoms.some(p=>p.kind==='LINE'&&p.id===id),'请核对不可切断的线段 ID · '+id);
    for(const id of q.noSolder||[])ensure(board.pins.has(id),'请核对不可跨接的焊盘 · '+id);
    const nets=[a.net,b.net];
    for(const n of nets)ensure(!board.excluded.has(n),n+' · '+board.excluded.get(n));
    const atoms=board.atoms.filter(s=>nets.includes(s.net)),pins=atoms.filter(s=>s.kind==='PAD');
    ensure(pins.length<=32&&atoms.length<=500,'超过局部模型上限（32 焊盘、500 个铜对象）');
    ensure(nets.every(n=>pins.filter(p=>p.net===n).length>=2),'每个网络至少需要两个已知焊盘');
    const target=new Map(pins.map(p=>[p.pin,p.net]));
    target.set(from,b.net);
    if(mode==='swap')target.set(to,a.net);
    // A named foreign trace touching either edited net invalidates the model.
    for(const s of board.atoms)if(!nets.includes(s.net))
      for(const p of atoms)ensure(!G.touch(p,s),'邻接铜有冲突 '+p.id+' / '+s.id);
    const t={board,q:{...q,mode},nets,target,pins,atoms};
    const orig=connect(t,[],[]);
    for(const [i,p] of pins.entries())for(const m of pins.slice(i+1)){
      const same=orig.at.get(p.pin)===orig.at.get(m.pin);
      ensure(same===(p.net===m.net),'原板几何与网名不一致 · '+p.pin+' / '+m.pin+(same?' 已经相连':' 未连通'));
    }
    return t;
  }
  function split(s,c){
    const [a,b]=s.pts,k=(s.r+gap/2)/G.dist(a,b);
    ensure(c.t>k&&c.t<1-k,'断点越界');
    return [G.atom(s,[a,G.mix(a,b,c.t-k)],s.r),G.atom(s,[G.mix(a,b,c.t+k),b],s.r)];
  }
  // Connectivity comes only from geometry and the currently enabled jumpers.
  function connect(t,cuts,wires){
    const remove=new Map(cuts.map(c=>[c.id,c]));
    const pieces=t.atoms.flatMap(s=>s.kind==='LINE'&&remove.has(s.id)?split(s,remove.get(s.id)):[s]);
    const g=groups(pieces.length),pinIndex=new Map();
    for(const [i,p] of pieces.entries()){
      if(p.kind==='PAD')pinIndex.set(p.pin,i);
      for(let j=0;j<i;j++)if(G.touch(p,pieces[j]))g.join(i,j);
    }
    for(const {a,b} of wires){
      ensure(pinIndex.has(a)&&pinIndex.has(b),'跨接点越界');
      g.join(pinIndex.get(a),pinIndex.get(b));
    }
    const at=new Map([...pinIndex].map(([p,i])=>[p,g.root(i)]));
    const pairs=[];
    for(const [i,p] of t.pins.entries())for(const k of t.pins.slice(i+1)){
      const a=p.pin,b=k.pin,want=t.target.get(a)===t.target.get(b),is=at.get(a)===at.get(b);
      pairs.push({a,b,want,is,ok:want===is});
    }
    return {at,pairs,pieces,ok:pairs.every(p=>p.ok),root:g.root};
  }
  function sites(t){
    const blocked=new Set(t.q.keep||[]),out=[];
    const margin=t.q.margin??3;
    ensure(Number.isFinite(margin)&&margin>=0&&margin<=1000,'净空参数无效');
    for(const s of t.atoms){
      if(s.kind!=='LINE'||s.locked||blocked.has(s.id))continue;
      const [a,b]=s.pts,len=G.dist(a,b), radius=s.r+gap/2;
      if(len<=2*(radius+margin))continue;
      let best;
      // One point per straight element, selected among 19 interior samples.
      for(let j=1;j<20;j++){
        const f=j/20, c=G.mix(a,b,f);
        let space=Math.min(f,1-f)*len-radius;
        if(space<margin)continue;
        for(const p of t.board.atoms){
          if(p===s||!(s.l&p.l))continue;
          const [x,y,X,Y]=p.box,r=space+radius;
          if(c[0]<x-r||c[0]>X+r||c[1]<y-r||c[1]>Y+r)continue;
          space=Math.min(space,G.clearance(c,p)-radius);
          if(space<margin)break;
        }
        if(space>=margin && (!best||space>best.clearance))best={id:s.id,l:s.l,t:f,c,clearance:space,net:s.net};
      }
      if(best)out.push(best);
    }
    return out.sort((a,b)=>a.id.localeCompare(b.id,'en'));
  }
  // Kruskal on the post-cut islands, using only allowed, same-face pads.
  function bridges(t,state){
    const g=groups(state.pieces.length),pin=p=>t.board.pins.get(p),at=p=>state.at.get(p);
    const stop=new Set(t.q.noSolder||[]),wires=[];
    const edges=state.pairs.filter(p=>p.want&&!p.is).map(({a,b})=>{
      const p=pin(a),q=pin(b);
      if(p.locked||q.locked||stop.has(a)||stop.has(b)||!(p.l&q.l))return null;
      const span=G.dist(p.center,q.center)*mil;
      const fine=Math.min(p.w,p.h,q.w,q.h)*mil<0.4;
      return {a,b,span,fine,l:p.l&q.l&1?1:2};
    }).filter(Boolean).sort((a,b)=>Number(a.fine)-Number(b.fine)||a.span-b.span);
    for(const e of edges)if(g.join(at(e.a),at(e.b)))wires.push(e);
    const component=p=>g.root(at(p));
    const gap=state.pairs.find(p=>p.want&&component(p.a)!==component(p.b));
    if(!gap)return {wires};
    // Every admissible edge was visited. Even using all of them leaves
    // these two sets apart for this particular set of cuts.
    const pair=[gap.a,gap.b];
    const sides=pair.map(p=>t.pins.filter(q=>component(q.pin)===component(p)).map(q=>({
      pin:q.pin,layer:q.l,excluded:q.locked?'locked':stop.has(q.pin)?'blocked':null
    })));
    return {failure:{pair,sides}};
  }
  function verify(t,cuts,wires){
    const vector=connect(t,cuts,wires);
    const checks=[1,0.5].map(step=>P.inspect(t,cuts,wires,step));
    const agree=checks.every(test=>test.pairs.every((p,i)=>{
      const v=vector.pairs[i];
      return v&&p.a===v.a&&p.b===v.b&&p.is===v.is;
    }));
    return {vector,agree,checks:checks.map(({pairs,...info})=>info)};
  }
  function plan(board,q){
    const t=task(board,q),options=sites(t), stats={sites:options.length,tried:0,expanded:0};
    ensure(options.length<=96,'候选过多，请缩小网络或锁定不可动线段');
    const max=q.maxCuts??2;
    ensure(Number.isInteger(max)&&max>=0&&max<=4,'断点上限应为 0 到 4 的整数');
    const graph=C.build(t,options,connect),certificate=graph.certificate();
    const solutions=[];
    let example;
    const test=cuts=>{

      const state=connect(t,cuts,[]);
      ensure(!state.pairs.some(p=>p.is&&!p.want),'候选断口与物理铜路结论不一致，停止推演');
      const {wires,failure}=bridges(t,state);
      if(failure){
        example??={cuts:cuts.map(c=>c.id),...failure};
        return;
      }
      const replay=connect(t,cuts,wires);
      ensure(replay.ok,'内部复核未通过');
      solutions.push({cuts,wires,span:wires.reduce((a,b)=>a+b.span,0),fine:wires.filter(w=>w.fine).length,
        space:Math.min(...cuts.map(c=>c.clearance)),pairs:replay.pairs});
    };
    if(certificate.minimum!==null)for(let depth=certificate.minimum;depth<=max&&!solutions.length;depth++){
      graph.search(depth,test,stats);
    }
    solutions.sort((a,b)=>a.wires.length-b.wires.length||a.fine-b.fine||a.span-b.span||b.space-a.space);
    if(solutions.length){
      const {cuts,wires}=solutions[0];
      const replay=verify(t,cuts,wires);
      ensure(replay.agree&&replay.vector.ok,'矢量与双精度栅格推演不一致，拒绝给出首选方案');
      solutions[0].raster=replay.checks;
      solutions[0].diagnostics=D.build(t,solutions[0],connect);
    }
    if(!solutions.length&&example)certificate.reconnectionExample=example;
    const reason=solutions.length?'':certificate.minimum===null?
      certificate.blockedPair.join(' 与 ')+' 在断开全部候选后仍然连通，请核对锁定段或净空。':
      certificate.minimum>max?'存在 '+certificate.minimum+' 条不共用候选断点的冲突路径，至少需要 '+certificate.minimum+' 个断点，当前只允许 '+max+' 个。':
      example?'可以分开两组，但可用的同面焊盘不足以完成跨接。示例中 '+example.pair.join(' 与 ')+' 仍断开。':
      '在当前断点上限和可用焊盘范围内未找到可复核方案';
    return {t,options,stats,solutions,reason,certificate};
  }
  function report(result){
    const {t,stats,solutions,reason}=result;
    const best=solutions[0];
    return {schema:'tracemend/1',board:t.board.name,uuid:t.board.uuid,units:{geometry:'mil',span:'mm'},
      assumptions:'PAD/LINE/ARC/VIA/TEARDROP, 6 mil virtual gap. Connectivity only. No process sign-off.',
      warnings:t.board.warnings,request:t.q,nets:t.nets,target:Object.fromEntries(t.target),stats,certificate:result.certificate,
      candidates:solutions.length,status:best?'MODEL_MATCH':'NO_PLAN',reason,best:best||null};
  }
  return {task,sites,connect,verify,plan,report};
})(typeof module==='undefined'?Geo:require('./geometry'),typeof module==='undefined'?PixelProof:require('./raster'),
   typeof module==='undefined'?Probes:require('./probes'),
   typeof module==='undefined'?CutGraph:require('./cutgraph'));
if(typeof module!=='undefined')module.exports=Rescue;
