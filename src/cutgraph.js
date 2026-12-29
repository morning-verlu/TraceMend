// A cut certificate over *sampled* LINE sites, not over continuous coordinates.
// Split every option once and contract fixed copper. Reclosing a gap is a unit
// edge. We never use this graph as a substitute for the final physical replay.
const CutGraph=(()=>{
  'use strict';
  function build(t,options,connect){
    const base=connect(t,options,[]),adj=new Map(),left=new Map(),right=new Map();
    for(const [pin,root] of base.at){
      const group=t.target.get(pin)===t.nets[0]?left:right;
      if(!group.has(root))group.set(root,pin);
    }
    const ends=new Map(options.map(c=>[c.id,[]]));
    base.pieces.forEach((p,i)=>{if(p.kind==='LINE'&&ends.has(p.id))ends.get(p.id).push(base.root(i))});
    function add(a,b,k,dir){
      if(!adj.has(a))adj.set(a,[]);
      adj.get(a).push({a,b,k,dir});
    }
    const edges=options.map(({id},k)=>{
      const roots=ends.get(id);
      if(roots.length!==2)throw Error('断口端点数量异常 '+id);
      const [a,b]=roots;
      if(a!==b){add(a,b,k,1);add(b,a,k,-1)}
      return {a,b,k};
    });
    function route(valid){
      const queue=[...left.keys()],seen=new Map(queue.map(a=>[a,null]));
      for(let j=0;j<queue.length;j++){
        const u=queue[j];
        if(right.has(u)){
          const path=[];
          let a=u;
          while(seen.get(a)){
            const arc=seen.get(a);path.push(arc);a=arc.a;
          }
          return {path:path.reverse(),from:left.get(a),to:right.get(u)};
        }
        for(const e of adj.get(u)||[]){
          if(seen.has(e.b)||!valid(e))continue;
          seen.set(e.b,e);queue.push(e.b);
        }
      }
      return {seen};
    }
    function certificate(){
      const flow=edges.map(()=>0);
      let count=0,hit;
      // Reverse residual arcs cancel previous choices. Capacities are undirected.
      while((hit=route(e=>flow[e.k]*e.dir<1)).path){
        if(hit.path.length===0)return {minimum:null,blockedPair:[hit.from,hit.to],paths:[],oneCut:[]};
        for(const e of hit.path)flow[e.k]+=e.dir;
        count++;
      }
      const oneCut=edges.filter(e=>hit.seen.has(e.a)!==hit.seen.has(e.b)).map(e=>options[e.k].id);
      const paths=[];
      // Decompose final integral flow, not its potentially overlapping augmentations.
      for(let i=0;i<count;i++){
        const r=route(e=>flow[e.k]===e.dir);
        if(!r.path?.length)throw Error('无法重建断点下界证明');
        paths.push({from:r.from,to:r.to,sites:r.path.map(e=>options[e.k].id)});
        for(const e of r.path)flow[e.k]=0;
      }
      if(oneCut.length!==count)throw Error('最小割与独立路径数不相等');
      return {minimum:count,paths,oneCut};
    }
    function search(limit,check,stats){
      const visited=new Set();
      function visit(removed){
        const keys=[...removed].sort((a,b)=>a-b);
        const key=keys.join(',');
        if(visited.has(key))return;
        visited.add(key);
        if(++stats.expanded>25000)throw Error('超过搜索节点预算，请缩小范围。未判定无解');
        const bad=route(e=>!removed.has(e.k));
        if(!bad.path){
          if(++stats.tried>1000)throw Error('超过几何回放预算，请缩小范围。未判定无解');
          check(keys.map(i=>options[i]));return;
        }
        if(keys.length>=limit)return;
        // Every feasible extension must remove at least one site on this path.
        for(const e of bad.path){
          removed.add(e.k);visit(removed);removed.delete(e.k);
        }
      }
      visit(new Set());
    }
    return {certificate,search};
  }
  return {build};
})();
if(typeof module!=='undefined')module.exports=CutGraph;
