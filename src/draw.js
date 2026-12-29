// Top view in board coordinates. The bottom side is projected, not mirrored.
const Drawing=(()=>{
  const svg=document.querySelector('#pcb'),$=id=>document.getElementById(id);
  let rect,scale=1,offset=[0,0],drag;
  const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const top=p=>[p[0],-p[1]];
  function view(){
    if(!rect)return;
    const [x,y,w,h]=rect,dx=w/scale,dy=h/scale;
    svg.setAttribute('viewBox',[x+w/2-dx/2+offset[0],y+h/2-dy/2+offset[1],dx,dy].join(' '));
    $('zoom').textContent=Math.round(scale*100)+'%';
  }
  function reset(){scale=1;offset=[0,0];view()}
  function zoom(k){scale=Math.max(0.6,Math.min(12,scale*k));view()}
  $('zoom').onclick=reset;$('minus').onclick=()=>zoom(0.8);$('plus').onclick=()=>zoom(1.25);
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,...offset]};
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=()=>drag=null;
  svg.onpointermove=e=>{
    if(!drag)return;
    const s=svg.getScreenCTM().a;
    offset=[drag[2]+(drag[0]-e.clientX)/s,drag[3]+(drag[1]-e.clientY)/s];view();
  };
  function text(x,y,s,size,fill='#f5f2e6',anchor='middle'){
    return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="600" fill="'+fill+'" stroke="#132c2b" stroke-width="'+size*.23+'" stroke-linejoin="round" paint-order="stroke">'+esc(s)+'</text>';
  }
  function dot([x,y],r,fill,stroke='none',w=0){
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  }
  const colors=['#ffc46a','#52ded9'],wire='#dab7ff',coral='#ff7b64';
  function shape(s,color){
    const path=s.pts.map(p=>top(p).map(v=>+v.toFixed(3)).join(',')).join(' ');
    const dash=s.l===2&&s.kind!=='PAD'?' stroke-dasharray="14 7"':'';
    const title='<title>'+esc([s.pin||s.id,s.net,s.l===2?'底面':s.l===3?'通孔':'顶面'].join(' · '))+'</title>';
    const body=s.pts.length===1||s.pts.length===2&&Geo.dist(...s.pts)===0?dot(top(s.pts[0]),s.r,color):
      s.filled?'<polygon points="'+path+'" fill="'+color+'"/>':
      '<polyline points="'+path+'" stroke="'+color+'" stroke-width="'+(s.r*2)+'" fill="none" stroke-linecap="round" stroke-linejoin="round"'+dash+'/>';
    return '<g>'+title+body+((s.l===3&&s.center)||s.kind==='VIA'?dot(top(s.center||s.pts[0]),s.kind==='VIA'?s.r*.52:Math.min(s.w,s.h)*.24,'#0d2421'):'')+'</g>';
  }
  function draw(board,t,replay,cuts,wires,fit){
    const active=t?.atoms||board.atoms,full=board.uuid?.startsWith('demo-');
    const frame=full?board.atoms:active;
    const minX=Math.min(...frame.map(s=>s.box[0])),minY=-Math.max(...frame.map(s=>s.box[3]));
    const maxX=Math.max(...frame.map(s=>s.box[2])),maxY=-Math.min(...frame.map(s=>s.box[1]));
    const w=maxX-minX,h=maxY-minY,u=Math.max(w/1400,h/800,0.17);
    rect=[minX-105*u,minY-105*u,w+210*u,h+210*u];
    let s='<defs><linearGradient id="brd" x2=".6" y2="1"><stop stop-color="#225048"/><stop offset="1" stop-color="#153832"/></linearGradient></defs>';
    if(full){
      s+='<rect x="-27" y="-775" width="1430" height="777" rx="36" fill="url(#brd)" stroke="#709a81" stroke-width="3"/>';
      for(const c of [[24,-723],[24,-50],[1353,-723],[1353,-43]])s+=dot(c,23,'#0b2924','#9d9c75',7);
      s+='<rect x="205" y="-626" width="230" height="442" rx="10" fill="#182225" stroke="#54716c" stroke-width="3"/>';
      s+=dot([233,-592],11,'#3b4a4b')+text(320,-413,'U1',33)+text(320,-370,'TM16',22,'#a4b6ae');
      for(const [a,x,y] of [['R4',907,685],['D1',1095,685],['C1',634,680],['C2',598,83]]){
        s+='<rect x="'+(x-34)+'" y="'+(-y-19)+'" width="68" height="38" fill="'+(a==='D1'?'#d9b04d':'#162121')+'"/>';
        s+=text(x,-y-39,a,23,'#abc7bc');
      }
      s+=text(1090,-62,'TM–16  /  REV A',24,'#a3c5b2');
      s+=text(98,-659,'J1',22,'#a3c5b2')+text(1330,-640,'J2',22,'#a3c5b2');
    }
    const selected=new Set(active);
    for(const p of board.atoms){
      if(t&&selected.has(p))continue;
      if(p.box[2]<rect[0]||p.box[0]>rect[0]+rect[2]||-p.box[1]<rect[1]||-p.box[3]>rect[1]+rect[3])continue;
      s+=shape(p,p.kind==='PAD'?(full?'#ac9f72':'#686f58'):p.kind==='VIA'?'#587968':full?'#578171':'#38534c');
    }
    if(t){
      const {pieces,root,at}=replay;
      const color=new Map();
      for(const p of t.pins){
        const group=at.get(p.pin),n=t.target.get(p.pin);
        if(!color.has(group))color.set(group,n);else if(color.get(group)!==n)color.set(group,null);
      }
      pieces.forEach((p,i)=>{
        const group=root(i);
        const name=color.has(group)?color.get(group):p.net;
        const hue=(!cuts.length&&!wires.length)?colors[t.nets.indexOf(p.net)]:name?colors[t.nets.indexOf(name)]:coral;
        s+=shape(p,hue);
      });
      for(const [i,c] of cuts.entries()){
        const [x,y]=top(c.c),r=19*u;
        s+=dot([x,y],r*1.55,'#112725',coral,3*u)+'<path d="M'+(x-r*.64)+' '+(y-r*.64)+' l'+(r*1.28)+' '+(r*1.28)+'m0 '+(-r*1.28)+'l'+(-r*1.28)+' '+(r*1.28)+'" stroke="'+coral+'" stroke-width="'+6*u+'" stroke-linecap="round"/>';
        s+=text(x+39*u,y+31*u,'×'+(c.step||i+1),27*u,coral,'start');
      }
      for(const [i,j] of wires.entries()){
        const a=top(board.pins.get(j.a).center),b=top(board.pins.get(j.b).center);
        const dx=b[0]-a[0],dy=b[1]-a[1],d=Geo.dist(a,b),v=(i%2?1:-1)*Math.min(d*.19,u*146);
        const mid=[(a[0]+b[0])/2-v*dy/(d||1),(a[1]+b[1])/2+v*dx/(d||1)];
        const path='M'+a+' Q'+mid+' '+b;
        for(const [c,sw] of [['#112927',19],[wire,9]])s+='<path d="'+path+'" stroke="'+c+'" stroke-linecap="round" stroke-width="'+sw*u+'" fill="none"/>';
        for(const pt of [a,b])s+=dot(pt,12*u,wire,'#412e56',4*u);
      }
      const used=[];
      for(const p of t.pins){
        const [x,y]=top(p.center),d=Math.max(31*u,Math.max(p.w,p.h)/2+10*u);
        const edge=!full&&p.l===3&&(y-minY<h*.22||maxY-y<h*.22);
        if(edge){
          const ty=y+(y-minY<h*.22?-1:1)*(d+13*u)+8*u;
          s+=text(x,ty,p.pin,28*u);
          continue;
        }
        const right=(x-minX)<w*.55||p.ref==='R4';
        let tx=x+(right?1:-1)*(d+7*u),ty=y+(p.ref==='R4'?48:9)*u;
        if(full&&p.ref!=='R4')ty-=24*u;
        if(full&&p.ref==='R4'){tx=x-42*u;ty=y+8*u}
        const anchor=full&&p.ref==='R4'?'end':right?'start':'end';
        while(used.some(q=>Math.abs(tx-q[0])<120*u&&Math.abs(ty-q[1])<33*u))ty+=35*u;
        used.push([tx,ty]);
        if(Math.abs(ty-y)>22*u)s+='<path d="M'+x+' '+y+' L'+tx+' '+(ty-8*u)+'" stroke="#dadbc5" stroke-width="'+1.5*u+'"/>';
        s+=text(tx,ty,p.pin,29*u,'#f5fff9',anchor);
      }
    }
    svg.innerHTML='<g font-family="ui-monospace,Consolas,monospace">'+s+'</g>';
    if(fit)reset();else view();
    $('legend').innerHTML=(t?t.nets.map((n,i)=>'<span><i style="background:'+colors[i]+'"></i>'+esc(n)+'</span>').join(''):'')+
      '<span style="color:'+coral+'">⊗ 断点</span><span><i style="background:'+wire+'"></i>跨接</span><span>顶视 · 底层虚线</span>';
  }
  return {draw,esc};
})();
