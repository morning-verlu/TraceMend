// Independent topology check. Scan-convert the original two copper layers, remove
// rectangular swaths, then flood-fill pixels. No use of the vector graph or its cuts.
const PixelProof = (() => {
  'use strict';
  function inspect(task,cuts,wires,step=1){
    if(![0.5,1,2].includes(step))throw Error('栅格步长无效');
    const atoms=task.atoms;
    const lo=j=>Math.floor(Math.min(...atoms.map(p=>p.box[j]))/step)-3;
    const x0=lo(0),y0=lo(1);
    const W=Math.ceil(Math.max(...atoms.map(p=>p.box[2]))/step)-x0+4;
    const H=Math.ceil(Math.max(...atoms.map(p=>p.box[3]))/step)-y0+4;
    const size=W*H;
    if(size>12000000)throw Error('超出独立复算的图幅上限，请缩小范围');
    const grid=new Uint8Array(size*2);
    const local=([x,y])=>[x/step-x0,y/step-y0];
    const at=(p,l)=>{const [x,y]=local(p);return Math.round(x)+Math.round(y)*W+(l===2?size:0)};
    const links=new Map();
    function bridge(a,b){
      if(!links.has(a))links.set(a,[]);
      if(!links.has(b))links.set(b,[]);
      links.get(a).push(b);links.get(b).push(a);
    }
    const pins=new Map();
    for(const p of atoms){
      const xy=p.pts.map(local),r=p.r/step;
      for(const layer of [1,2]){
        if(!(p.l&layer))continue;
        const base=layer===1?0:size;
        if(p.filled){
          for(let y=Math.ceil(p.box[1]/step-y0); y<=p.box[3]/step-y0;y++){
            const xs=[];
            for(let i=0;i<xy.length;i++){
              const [u,v]=xy[i],[a,b]=xy[(i+1)%xy.length];
              if((v>y)!==(b>y))xs.push(u+(a-u)*(y-v)/(b-v));
            }
            xs.sort((a,b)=>a-b);
            for(let k=1;k<xs.length;k+=2)grid.fill(1,base+y*W+Math.ceil(xs[k-1]),base+y*W+1+Math.floor(xs[k]));
          }
        }else{
          for(let i=0;i<Math.max(1,xy.length-1);i++){
            const [a,b]=xy[i],[u,v]=xy[i+1]||xy[i],dx=u-a,dy=v-b,d2=dx*dx+dy*dy;
            for(let y=Math.ceil(Math.min(b,v)-r);y<=Math.max(b,v)+r;y++){
              for(let x=Math.ceil(Math.min(a,u)-r);x<=Math.max(a,u)+r;x++){
                const t=d2?Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/d2)):0;
                if((x-a-t*dx)**2+(y-b-t*dy)**2<=r*r)grid[base+y*W+x]=1;
              }
            }
          }
        }
      }
      if(p.l===3){
        const c=p.center||p.pts[0];
        bridge(at(c,1),at(c,2));
      }
      if(p.kind==='PAD')pins.set(p.pin,at(p.center,p.l===2?2:1));
    }
    for(const cut of cuts){
      const p=atoms.find(a=>a.kind==='LINE'&&a.id===cut.id);
      if(!p)throw Error('断点未对应直线');
      const [[u,v],[a,b]]=p.pts, len=Math.hypot(a-u,b-v);
      const dx=(a-u)/len,dy=(b-v)/len;
      const [cx,cy]=local(cut.c),e=Math.ceil((p.r+6)/step);
      for(let y=Math.max(1,Math.floor(cy-e));y<=Math.min(H-2,cy+e);y++)
        for(let x=Math.max(1,Math.floor(cx-e));x<=Math.min(W-2,cx+e);x++){
          if(Math.abs((x-cx)*dx+(y-cy)*dy)*step<=3&&Math.abs((x-cx)*dy-(y-cy)*dx)*step<=p.r+1)
            grid[(p.l===2?size:0)+y*W+x]=0;
        }
    }
    for(const w of wires)bridge(pins.get(w.a),pins.get(w.b));
    for(const [id,k] of pins)if(!grid[k])throw Error('栅格采样遗漏焊盘 '+id);
    const queue=new Int32Array(size*2);
    let color=1;
    for(const start of pins.values()){
      if(grid[start]!==1)continue;
      color++;let head=0,tail=0;
      function visit(k){if(grid[k]===1){grid[k]=color;queue[tail++]=k}}
      visit(start);
      while(head<tail){
        const k=queue[head++];
        visit(k-1);visit(k+1);visit(k+W);visit(k-W);
        if(links.has(k))for(const j of links.get(k))visit(j);
      }
    }
    const pairs=[];
    const names=[...pins.keys()];
    for(let j=0;j<names.length;j++)for(let i=j+1;i<names.length;i++){
      const a=names[j],b=names[i],is=grid[pins.get(a)]===grid[pins.get(b)],want=task.target.get(a)===task.target.get(b);
      pairs.push({a,b,is,want,ok:is===want});
    }
    return {stepMil:step,width:W,height:H,ok:pairs.every(p=>p.ok),pairs};
  }
  return {inspect};
})();
if(typeof module!=='undefined')module.exports=PixelProof;
