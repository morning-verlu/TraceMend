// Independent topology check. Scan-convert the original two copper layers, remove
// rectangular swaths, then flood-fill pixels. No use of the vector graph or its cuts.
const PixelProof = (() => {
  'use strict';
  // Allocate only touched 128×32 tiles on wide boards. Linear address space
  // still separates the two sides. BFS queue grows with the frontier only.
  function store(W,H,sparse){
    const size=2*W*H;
    if(!sparse){
      const data=new Uint8Array(size);
      return {get:k=>data[k],set:(k,v)=>data[k]=v,fill:(a,b)=>data.fill(1,a,b),bytes:()=>size};
    }
    const stride=Math.ceil(W/128),tiles=new Array(stride*Math.ceil(2*H/32));
    let count=0;
    function get(k){
      const x=k%W,y=Math.floor(k/W),t=tiles[(y>>5)*stride+(x>>7)];
      return t?t[((y&31)<<7)+(x&127)]:0;
    }
    function set(k,v){
      const x=k%W,y=Math.floor(k/W),key=(y>>5)*stride+(x>>7);
      if(!tiles[key]){
        if(!v)return;
        if(++count>8192)throw Error('本次栅格需要超过 32 MiB 铜区缓存，请缩小范围');
        tiles[key]=new Uint8Array(4096);
      }
      tiles[key][((y&31)<<7)+(x&127)]=v;
    }
    return {get,set,fill(a,b){for(let k=a;k<b;k++)set(k,1)},bytes:()=>count*4096};
  }
  function inspect(task,cuts,wires,step=1,forceTiles=false){
    if(![0.5,1,2].includes(step))throw Error('栅格步长无效');
    const atoms=task.atoms;
    const lo=j=>Math.floor(Math.min(...atoms.map(p=>p.box[j]))/step)-3;
    const x0=lo(0),y0=lo(1);
    const W=Math.ceil(Math.max(...atoms.map(p=>p.box[2]))/step)-x0+4;
    const H=Math.ceil(Math.max(...atoms.map(p=>p.box[3]))/step)-y0+4;
    const size=W*H;
    if(!Number.isSafeInteger(size)||size>256000000||W>200000||H>200000)throw Error('超出独立复算的图幅上限，请缩小范围');
    const tiled=forceTiles||size>6000000;
    const grid=store(W,H,tiled);
    let scans=0;
    function budget(n){
      scans+=n;
      if(scans>45000000)throw Error('超出单次栅格扫描预算，请缩小范围');
    }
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
            for(let k=1;k<xs.length;k+=2){
              const from=base+y*W+Math.ceil(xs[k-1]),to=base+y*W+1+Math.floor(xs[k]);
              budget(to-from);grid.fill(from,to);
            }
          }
        }else{
          for(let i=0;i<Math.max(1,xy.length-1);i++){
            const [a,b]=xy[i],[u,v]=xy[i+1]||xy[i],dx=u-a,dy=v-b,d2=dx*dx+dy*dy;
            for(let y=Math.ceil(Math.min(b,v)-r);y<=Math.max(b,v)+r;y++){
              // Limit the horizontal scan to the y-band that can be within r
              // of the segment, including both rounded ends.
              const low=dy?(y-r-b)/dy:0,high=dy?(y+r-b)/dy:1;
              const clamped=z=>Math.max(0,Math.min(1,z));
              const x1=a+dx*clamped(low),x2=a+dx*clamped(high);
              const xmin=Math.ceil(Math.min(x1,x2)-r-1e-7),xmax=Math.floor(Math.max(x1,x2)+r+1e-7);
              budget(xmax-xmin+1);
              for(let x=xmin;x<=xmax;x++){
                const t=d2?Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/d2)):0;
                if((x-a-t*dx)**2+(y-b-t*dy)**2<=r*r)grid.set(base+y*W+x,1);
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
            grid.set((p.l===2?size:0)+y*W+x,0);
        }
    }
    for(const w of wires)bridge(pins.get(w.a),pins.get(w.b));
    for(const [id,k] of pins)if(!grid.get(k))throw Error('栅格采样遗漏焊盘 '+id);
    let queue=new Int32Array(2048);
    let color=1;
    for(const start of pins.values()){
      if(grid.get(start)!==1)continue;
      color++;let head=0,tail=0;
      function visit(k){
        if(grid.get(k)!==1)return;
        grid.set(k,color);
        if(tail===queue.length){
          if(head>tail/2){queue.copyWithin(0,head,tail);tail-=head;head=0}
          else{const grown=new Int32Array(queue.length*2);grown.set(queue);queue=grown}
        }
        queue[tail++]=k;
      }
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
      const a=names[j],b=names[i],is=grid.get(pins.get(a))===grid.get(pins.get(b)),want=task.target.get(a)===task.target.get(b);
      pairs.push({a,b,is,want,ok:is===want});
    }
    return {stepMil:step,width:W,height:H,tiled,gridBytes:grid.bytes(),ok:pairs.every(p=>p.ok),pairs};
  }
  return {inspect};
})();
if(typeof module!=='undefined')module.exports=PixelProof;
