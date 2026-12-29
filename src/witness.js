// A traceable witness for a single pad pair. Rebuild edges from the active pieces,
// independently of the disjoint-set labels. Each step names an original PCB object.
const Evidence=((G)=>{
  'use strict';
  function inspect(state,wires,a,b){
    const parts=state.pieces,adj=parts.map(()=>[]),pins=new Map();
    function link(i,j,wire=null){
      adj[i].push({j,wire});adj[j].push({j:i,wire});
    }
    for(let i=0;i<parts.length;i++){
      const p=parts[i];
      if(p.kind==='PAD')pins.set(p.pin,i);
      for(let j=0;j<i;j++)if(G.touch(p,parts[j]))link(i,j);
    }
    wires.forEach(({a,b},i)=>link(pins.get(a),pins.get(b),i));
    if(a===b||!pins.has(a)||!pins.has(b))throw Error('请选择两个不同的任务焊盘');
    const start=pins.get(a),end=pins.get(b);
    function walk(seed){
      const queue=[seed],seen=new Map([[seed,null]]);
      for(let k=0;k<queue.length;k++){
        const i=queue[k];
        for(const {j,wire} of adj[i]){
          if(seen.has(j))continue;
          seen.set(j,{prev:i,wire});queue.push(j);
        }
      }
      return seen;
    }
    const s=walk(start),ok=s.has(end);
    if(ok!==(state.at.get(a)===state.at.get(b)))throw Error('逐段追踪与连通分量不一致');
    const entry=i=>({index:i,id:parts[i].id,kind:parts[i].kind,pin:parts[i].pin,layer:parts[i].l});
    const island=m=>[...m.keys()].map(entry);
    if(!ok)return {a,b,connected:false,sides:[island(s),island(walk(end))]};
    const path=[entry(end)];
    for(let j=end;j!==start;){
      const {prev,wire}=s.get(j);
      if(wire!==null)path.push({kind:'JUMPER',wire,a:wires[wire].a,b:wires[wire].b,layer:wires[wire].l});
      path.push(entry(prev));j=prev;
    }
    return {a,b,connected:true,path:path.reverse()};
  }
  return {inspect};
})(typeof module==='undefined'?Geo:require('./geometry'));
if(typeof module!=='undefined')module.exports=Evidence;
