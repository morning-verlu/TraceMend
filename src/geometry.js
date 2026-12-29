// Coordinates in mil, Y up. A primitive is a filled polygon or a stroked polyline.
const Geo = (() => {
  'use strict';
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const rad=a=>a*Math.PI/180;
  function rotate(p,a,c=[0,0]){
    const s=Math.sin(rad(a)), t=Math.cos(rad(a));
    return [c[0]+t*p[0]-s*p[1],c[1]+s*p[0]+t*p[1]];
  }
  function arc(a,b,degrees){
    if(!Number.isFinite(degrees)||!degrees||Math.abs(degrees)>=360||!dist(a,b)) throw Error('圆弧退化');
    const u=rad(degrees), h=0.5/Math.tan(u/2);
    const c=[(a[0]+b[0])/2-(b[1]-a[1])*h,(a[1]+b[1])/2+(b[0]-a[0])*h];
    const v=[a[0]-c[0],a[1]-c[1]];
    // Limit chord error to 0.01 mil and each sweep to 5 degrees.
    const n=Math.ceil(Math.abs(u)/Math.min(rad(5),Math.sqrt(0.08/dist(c,a))));
    if(n>4096) throw Error('圆弧过大');
    return [a,...Array.from({length:n-1},(_,j)=>rotate(v,(j+1)*degrees/n,c)),b];
  }
  function path(v){
    const out=[[v[0],v[1]]];
    for(let i=2;i<v.length;){
      if(v[i]==='ARC'){
        out.push(...arc(out.at(-1),[v[i+2],v[i+3]],v[i+1]).slice(1));i+=4;
      } else if(v[i]==='L') i++;
      else {if(typeof v[i]!=='number') throw Error('不支持的铜形状');out.push([v[i],v[i+1]]);i+=2}
    }
    return out;
  }
  function atom(meta,pts,r=0,filled=false){
    if(!Number.isFinite(r)||r<0||!pts.length||!pts.every(p=>p.every(Number.isFinite))) throw Error('无效几何 '+meta.id);
    let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
    for(const [a,b] of pts){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}
    const segments=pts.slice(1).map((p,i)=>[pts[i],p]);
    if(filled||!segments.length) segments.push([pts.at(-1),pts[0]]);
    return {...meta,pts,r,filled,segments,box:[x-r,y-r,X+r,Y+r]};
  }
  function rect(meta,c,w,h,a){
    return atom(meta,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>rotate([x*w/2,y*h/2],a,c)),0,true);
  }
  function inside(p,s){
    if(!s.filled)return false;
    let hit=false;
    for(const [[x,y],[u,v]] of s.segments)
      if((y>p[1])!==(v>p[1]) && p[0]<(u-x)*(p[1]-y)/(v-y)+x) hit=!hit;
    return hit;
  }
  function foot(p,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1];
    if(!dx&&!dy)return dist(p,a);
    return dist(p,mix(a,b,Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))));
  }
  function clearance(p,s){
    if(inside(p,s)) return -s.r;
    let d=Infinity;
    for(const [a,b] of s.segments)d=Math.min(d,foot(p,a,b));
    return d-s.r;
  }
  const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  function touch(a,b){
    if(!(a.l&b.l))return false;
    const [x,y,X,Y]=a.box,[u,v,U,V]=b.box,tol=1e-6;
    if(x>U+tol||u>X+tol||y>V+tol||v>Y+tol)return false;
    if(inside(a.pts[0],b)||inside(b.pts[0],a))return true;
    const d=a.r+b.r+tol;
    for(const [p,q] of a.segments)for(const [f,g] of b.segments){
      if(cross(p,q,f)*cross(p,q,g)<0 && cross(f,g,p)*cross(f,g,q)<0)return true;
      if(foot(p,f,g)<=d||foot(q,f,g)<=d||foot(f,p,q)<=d||foot(g,p,q)<=d)return true;
    }
    return false;
  }
  return {dist,mix,rotate,arc,path,atom,rect,clearance,touch};
})();
if(typeof module!=='undefined')module.exports=Geo;
