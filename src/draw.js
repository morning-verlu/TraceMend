// All source coordinates use mil, Y up. The reverse side is an overlay in top view.
const Drawing=(()=>{
  'use strict';
  const $=id=>document.getElementById(id),svg=$('pcb'),tip=$('tip');
  const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const xy=([x,y])=>[x,-y],aqua='#42e3db',gold='#ffc05c',purple='#c3a4ff',red='#ff7b6b';
  let layers=3,frame,scale=1,pan=[0,0],drag,state,selected=null;
  const defs=`<defs>
    <linearGradient id="solder" x1=".2" y1="0" x2=".8" y2="1">
      <stop stop-color="#255548"/><stop offset=".55" stop-color="#1a433b"/><stop offset="1" stop-color="#12352f"/>
    </linearGradient>
    <linearGradient id="chip" x2=".85" y2=".5"><stop stop-color="#333c40"/><stop offset=".6" stop-color="#1d2528"/><stop offset="1" stop-color="#131a1c"/></linearGradient>
    <linearGradient id="pad" x2=".3" y2="1"><stop stop-color="#f0dba5"/><stop offset=".38" stop-color="#ccad70"/><stop offset=".97" stop-color="#9f8051"/></linearGradient>
    <linearGradient id="tin" x2="0" y2="1"><stop stop-color="#b3b9ae"/><stop offset=".48" stop-color="#e4e3ce"/><stop offset="1" stop-color="#828f88"/></linearGradient>
    <pattern id="grain" patternUnits="userSpaceOnUse" width="5" height="5"><path d="M0 0h1M3 2h1" stroke="#caebe1" stroke-opacity=".11" stroke-width="1.3"/></pattern>
  </defs>`;
  function rect(x,y,w,h,fill,r=0,stroke='none',sw=1){
    return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" rx="'+r+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
  }
  function dot([x,y],r,fill,stroke='none',w=0){
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  }
  function line(d,c,w,extra=''){
    return '<path d="'+d+'" stroke="'+c+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+w+'" fill="none" '+extra+'/>';
  }
  function label(x,y,v,size,color='#f1f6f3',anchor='middle'){
    return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="600" fill="'+color+'">'+esc(v)+'</text>';
  }
  function example(){
    let s='';
    for(let n=5;n>=1;n--)s+=rect(-27,-775+2*n,1430,777,'#0c221e',40,'#1a342d',3);
    s+=rect(-27,-775,1430,777,'url(#solder)',40,'#55816b',3)+rect(-27,-775,1430,777,'url(#grain)',40);
    s+=rect(-16,-764,1408,755,'none',33,'#85ad962e',2);
    for(const [x,y] of [[24,-723],[24,-50],[1353,-723],[1246,-50]]){
      s+=dot([x,y],29,'none','#cfe1c477',2)+dot([x,y],23,'#101b19','url(#pad)',7)+dot([x,y],17,'#0f1618');
    }
    const silk='#b8d1bc';
    s+=label(106,-713,'TM–16',30,silk,'start')+label(109,-677,'REV  A',18,silk,'start');
    s+=label(313,-664,'U1',22,silk)+label(111,-609,'J1',22,silk)+label(1330,-631,'J2',22,silk);
    s+=rect(8,-693,80,575,'none',9,silk,2);
    s+=rect(1290,-618,80,575,'none',9,silk,2);
    s+=rect(195,-630,250,451,'none',8,silk,2);
    s+=dot([186,-612],7,silk);
    for(const [ref,x,y] of [['R4',907,685],['D1',1095,685],['C1',634,680],['C2',598,83]]){
      s+=label(x,-y-43,ref,21,silk)+rect(x-67,-y-30,134,60,'none',6,'#abc4aa',2);
    }
    s+=label(1169,-59,'SIGNAL LAB',21,'#a8c3ad','end');
    for(let j=0;j<3;j++)s+=line('M'+(932+j*22)+' -72l-12 14',silk,7);
    return s;
  }
  function packages(){
    let s=rect(210,-615,230,446,'#08131488',12);
    for(let j=0;j<8;j++)for(const x of [162,421])
      s+=rect(x,-586+j*50,56,12,'url(#tin)',1)+rect(x+20,-586+j*50,6,12,'#5e6765');
    s+=rect(206,-623,228,436,'url(#chip)',9,'#101a1c',4);
    s+=rect(211,-618,218,425,'none',8,'#434e4f',2);
    s+=dot([241,-588],11,'#171d22','#4d595c',2)+dot([320,-622],17,'#30413e');
    s+=label(320,-425,'TM16',37,'#a5aeab')+label(320,-380,'QF · 08',23,'#758580');
    for(const [x,y,n] of [[907,685,'102'],[1095,685,'LED'],[634,680,''],[598,83,'']]){
      s+=rect(x-36,-y-17,79,43,'#0004',4)+rect(x-41,-y-20,82,40,'url(#tin)',4);
      s+=rect(x-28,-y-20,56,40,n==='LED'?'#f3d992':n?'#172125':'#af8159',3);
      if(n==='LED')s+=rect(x-17,-y-12,26,24,'#f4b13a',3)+rect(x+18,-y-20,6,40,'#586c46');
      else if(n)s+=label(x,-y+6,n,17,'#c4cdc3');
    }
    return s;
  }
  function shape(p,c,quiet=false){
    if(!(p.l&layers))return '';
    const path=p.pts.map(k=>xy(k).map(v=>+v.toFixed(3)).join(',')).join(' ');
    const dash=p.l===2&&p.kind!=='PAD'&&layers===3?'stroke-dasharray="20 19"':'';
    const pin=p.kind==='PAD'&&p.pin&&p.net;
    const hole=p.l===3&&(p.kind==='PAD'||p.kind==='VIA');
    const point=p.pts.length===1||(p.pts.length===2&&Geo.dist(...p.pts)===0);
    const body=point?dot(xy(p.pts[0]),p.r,c):
      p.filled?'<polygon points="'+path+'" fill="'+c+'"/>':line('M'+path,c,p.r*2,dash);
    const center=hole?xy(p.center||p.pts[0]):null;
    const content=body+(hole?dot(center,p.kind==='VIA'?p.r*.52:Math.min(p.w,p.h)*.248,'#10201e','#1d282766',1):'');
    const name=p.pin||p.id;
    return '<g '+(pin?'data-pin="'+esc(p.pin)+'" tabindex="0" role="button" aria-label="查看焊盘 '+esc(p.pin)+'" ':'')+
      'data-tip="'+esc([name,p.net,p.l===2?'底层':p.l===3?'通孔':'顶层'].filter(Boolean).join(' · '))+'"'+(quiet?' opacity=".27"':'')+'>'+content+'</g>';
  }
  function bounds(ps){
    const box=[Infinity,Infinity,-Infinity,-Infinity];
    for(const p of ps){
      box[0]=Math.min(box[0],p.box[0]);box[1]=Math.min(box[1],-p.box[3]);
      box[2]=Math.max(box[2],p.box[2]);box[3]=Math.max(box[3],-p.box[1]);
    }
    return box;
  }
  function view(){
    if(!frame)return;
    const [x,y,w,h]=frame,dx=w/scale,dy=h/scale;
    svg.setAttribute('viewBox',[x+(w-dx)/2+pan[0],y+(h-dy)/2+pan[1],dx,dy].join(' '));
    $('zoom').textContent=Math.round(scale*100)+'%';
  }
  function reset(){if(state)render(true)}
  function focus(center,zoom){
    const [x,y,w,h]=frame;
    pan=[center[0]-x-w/2,-center[1]-y-h/2];scale=Math.min(24,zoom);render(false);
  }
  function zoom(k,c){
    const prev=scale;scale=Math.min(24,Math.max(.55,k*prev));
    if(c)for(let i=0;i<2;i++)pan[i]+=(c[i]-frame[i]-frame[i+2]/2-pan[i])*(1-prev/scale);
    render(false);
  }
  function locate(op,wire,others){
    const [,,w,h]=frame;
    if(wire){
      const a=state.board.pins.get(op.a).center,b=state.board.pins.get(op.b).center;
      focus(Geo.mix(a,b,.5),Math.min(14,.68*w/(Math.abs(a[0]-b[0])||1),.68*h/(Math.abs(a[1]-b[1])||1)));
    }else{
      const closest=Math.min(...others.filter(o=>o!==op).map(o=>Geo.dist(o.c,op.c)));
      focus(op.c,Math.max(2.65,Math.min(18,.23*Math.min(w,h)/closest)));
    }
  }
  function render(fit){
    if(fit){scale=1;pan=[0,0]}
    const lens=$('clusterZoom');lens.hidden=true;
    const {board,t,replay,cuts,wires,evidence}=state;
    const demo=board.uuid?.startsWith('demo-'),active=t?.atoms||board.atoms;
    const [x0,y0,x1,y1]=demo?[-27,-775,1403,2]:bounds(active);
    const w=x1-x0,h=y1-y0,u=Math.max(w/1400,h/800,.17);
    const padX=demo?98:178,padY=demo?78:130;
    frame=[x0-padX*u,y0-padY*u,w+2*padX*u,h+2*padY*u];
    const selectedSet=new Set(t?.atoms||[]),colors=[gold,aqua];
    const canvas=svg.getBoundingClientRect();
    const k=Math.max(frame[2]/Math.max(1,canvas.width),frame[3]/Math.max(1,canvas.height))/scale;
    const fs=(canvas.width<490?10:12)*k;
    const center=[frame[0]+frame[2]/2+pan[0],frame[1]+frame[3]/2+pan[1]];
    const visible=[center[0]-canvas.width*k/2,center[1]-canvas.height*k/2,center[0]+canvas.width*k/2,center[1]+canvas.height*k/2];
    let s=defs+'<g font-family="SFMono-Regular, Menlo, Consolas, monospace">';
    if(demo)s+=example();
    let bg='',pads='';
    for(const p of board.atoms){
      if(selectedSet.has(p))continue;
      if(p.box[2]<frame[0]-w||p.box[0]>frame[0]+frame[2]+w||-p.box[1]<frame[1]-h||-p.box[3]>frame[1]+frame[3]+h)continue;
      if(p.kind==='PAD')pads+=shape(p,demo?'url(#pad)':'#706952',!!evidence);
      else bg+=shape(p,p.kind==='VIA'?'#80a48b':demo?(p.l===2?'#3b7669':'#518879'):'#334c47',!!evidence);
    }
    s+=bg+pads;
    if(demo&&layers&1)s+='<g pointer-events="none" opacity="'+(evidence?.connected ? .45 : 1)+'">'+packages()+'</g>';
    if(t){
      const {pieces,root,at}=replay;
      const path=evidence?.path||[],mark=new Set(path.filter(p=>p.kind!=='JUMPER').map(p=>p.index));
      const wireSet=new Set(path.filter(p=>p.kind==='JUMPER').map(p=>p.wire));
      const left=new Set(evidence?.sides?.[0].map(p=>p.index)),right=new Set(evidence?.sides?.[1].map(p=>p.index));
      const names=new Map();
      for(const p of t.pins){
        const g=at.get(p.pin),n=t.target.get(p.pin);
        if(!names.has(g))names.set(g,n);else if(names.get(g)!==n)names.set(g,null);
      }
      const paint=(p,i)=>{
        const g=root(i),name=names.has(g)?names.get(g):p.net;
        let hue=cuts.length+wires.length===0?colors[t.nets.indexOf(p.net)]:name?colors[t.nets.indexOf(name)]:red;
        if(evidence){
          if(mark.has(i))hue=red;
          else if(left.has(i))hue=gold;
          else if(right.has(i))hue=aqua;
        }
        const faint=evidence&&!(mark.has(i)||left.has(i)||right.has(i));
        return shape(p,hue,faint);
      };
      for(const pass of [0,1,2])pieces.forEach((p,i)=>{
        if((p.kind==='PAD'?2:p.kind==='VIA'?1:0)===pass)s+=paint(p,i);
      });
      let overlay='',leaders='',tags='';
      const marks=[];
      for(const [i,c] of cuts.entries()){
        if(!(c.l&layers))continue;
        const [x,y]=xy(c.c),r=fs*.58;
        overlay+=dot([x,y],r*1.43,'#371f22',red,.14*fs)+line('M'+(x-r*.58)+' '+(y-r*.58)+'l'+r*1.16+' '+r*1.16+'m0 '+(-r*1.16)+'l'+(-r*1.16)+' '+r*1.16,red,fs*.17);
        const off=(i%2===0&&cuts.length>1?-1:1)*fs*2.46;
        marks.push({at:[x,y],pref:[x+off,y],type:'cut',text:'×'+(c.step||i+1),color:red,radius:.93});
      }
      for(const [i,j] of wires.entries()){
        if(!(j.l&layers))continue;
        const a=xy(board.pins.get(j.a).center),b=xy(board.pins.get(j.b).center);
        const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,v=(i%2?1:-1)*Math.min(d*.27,u*174);
        const mid=[(a[0]+b[0])/2-v*dy/d,(a[1]+b[1])/2+v*dx/d];
        const curve='M'+a+' Q'+mid+' '+b,highlight=!evidence?.connected||wireSet.has(i);
        s+='<g pointer-events="none" opacity="'+(highlight?1:.18)+'">'+line(curve,'#151527bf',fs*.75)+line(curve,'#9768e8',fs*.435)+line(curve,'#d9c5ff',fs*.22);
        for(const p of [a,b])s+=dot(p,fs*.5,purple,'#281f3d',.18*fs)+dot(p,fs*.17,'#fff');
        s+='</g>';
        const f=demo&&wires.length===1 ? .34 : .5;
        const at=a.map((z,k)=>(1-f)**2*z+2*f*(1-f)*mid[k]+f*f*b[k]);
        marks.push({at,pref:at,type:'wire',text:'W'+j.step,color:purple,radius:.4});
      }
      const showPins=t.pins.filter(p=>p.l&layers);
      for(const p of showPins){
        const [x,y]=xy(p.center);
        const major=p.pin===t.q.from||p.pin===t.q.to||p.pin===evidence?.a||p.pin===evidence?.b;
        if(showPins.length>10&&!major)continue;
        const far=Math.max((p.w+p.h)*.25+fs*1.26,fs*1.72);
        const side=x<x0+.45*w?1:-1;
        let tx=x+side*(far+fs*1.27),ty=y-fs*1.28;
        if(demo){
          if(p.ref==='U1'){ty=y-fs*1.12;tx=x+fs*2.82}
          if(p.ref==='R4'){ty=y;tx=x-far-fs*1.64}
          if(p.ref==='J2'){ty=y-fs*1.28;tx=x-fs*3.02}
        }else if(p.l===3&&(y<y0+.23*h||y>y1-.23*h)){
          tx=x;ty=y+(y<y0+.23*h?-1:1)*far;
        }
        marks.push({at:[x,y],pref:[tx,ty],type:'pin',text:p.pin,color:major?'#fff':'#c1dbd6',
          radius:Math.max(.45,Math.min(4,Math.min(p.w,p.h)/2/fs))});
      }
      const {labels,cluster}=Annotations.layout(visible,fs,marks,scale<2);
      for(const {m,x,y,w,h} of labels){
        if(Math.hypot(x-m.at[0],y-m.at[1])>.25*fs){
          const c=m.type==='pin'?'#d0ece6a8':m.color;
          leaders+=line('M'+m.at+'L'+x+' '+y,c,.075*fs);
        }
        tags+=rect(x-w/2,y-h/2,w,h,'#0d1b1df7',.4*fs,m.color,.065*fs)+label(x,y+fs*.34,m.text,fs,m.color);
      }
      if(cluster&&scale<23){
        const [cx,cy]=cluster.where,[dx,dy]=cluster.span;
        const radius=Math.max(1.75*fs,Math.hypot(dx,dy)/2+1.3*fs);
        overlay+=dot([cx,cy],radius,'#10161a77','#ffb385',.115*fs);
        lens.innerHTML=Icon('aim')+'放大 '+cluster.dense.length+' 步';
        lens.hidden=false;
        const px=(cx-visible[0])/k,py=(cy-visible[1])/k;
        const left=px+(px>canvas.width/2?-1:1)*(radius/k+12+lens.offsetWidth/2);
        lens.style.left=Math.max(5,Math.min(canvas.width-lens.offsetWidth-5,left-lens.offsetWidth/2))+'px';
        lens.style.top=Math.max(6,Math.min(canvas.height-lens.offsetHeight-6,py-lens.offsetHeight/2))+'px';
        lens.onclick=()=>focus([cx,-cy],scale*cluster.factor);
      }
      s+='<g pointer-events="none">'+leaders+overlay+tags+'</g>';
    }
    if(selected&&board.pins.has(selected)){
      const p=board.pins.get(selected);
      s+=dot(xy(p.center),Math.max(p.w,p.h)/2+10*u,'none','#fff',3*u);
    }
    svg.innerHTML=s+'</g>';
    view();
    $('legend').innerHTML=(t?t.nets.map((n,i)=>'<span><i style="background:'+colors[i]+'"></i>'+esc(n)+'</span>').join(''):'')+
      '<span style="color:'+red+'">'+Icon('cut')+'断点</span><span style="color:'+purple+'">'+Icon('wire')+'跨接</span>';
  }
  function draw(board,t,replay,cuts,wires,fit,evidence){
    selected=null;state={board,t,replay,cuts,wires,evidence};tip.hidden=true;$('pinPopup').hidden=true;render(fit);
  }
  function pick(pin){
    const p=state.board.pins.get(pin);if(!p)return;
    svg.dispatchEvent(new CustomEvent('clearpath'));
    selected=pin;render();tip.hidden=true;
    const box=$('pinPopup');box.hidden=false;
    const denied=state.board.excluded.get(p.net);
    box.innerHTML='<div class="row"><strong>'+esc(pin)+' · '+esc(p.net)+'</strong><button class="icon" aria-label="关闭焊盘信息">'+Icon('x')+'</button></div>'+
      '<p>'+['','顶层','底层','通孔'][p.l]+' &nbsp; '+p.center.map(x=>x.toFixed(2)).join(', ')+' mil</p>'+
      (denied?'<p class="bad">'+esc(denied)+'</p>':'<div class="pinActions"><button data-end="from">设为目标焊盘</button><button data-end="to">设为接入端</button></div>');
    box.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      closePin();
      if(b.dataset.end)svg.dispatchEvent(new CustomEvent('choosepad',{detail:{pin,end:b.dataset.end}}));
    };
  }
  function closePin(){if(!selected)return;selected=null;$('pinPopup').hidden=true;render()}
  const local=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  svg.onpointerdown=e=>{
    if(!frame)return;
    const pin=e.target.closest('[data-pin]')?.dataset.pin;
    drag={x:e.clientX,y:e.clientY,pan:pan.slice(),pin,moved:false};tip.hidden=true;svg.setPointerCapture(e.pointerId);
  };
  svg.onpointerup=()=>{
    if(!drag)return;
    const d=drag;drag=null;
    if(d.moved)render(false);else if(d.pin)pick(d.pin);else closePin()
  };
  svg.onpointercancel=svg.onlostpointercapture=()=>drag=null;
  svg.onpointerleave=()=>{tip.hidden=true;$('location').textContent='拖动平移 · 滚轮缩放 · 点选焊盘'};
  svg.onpointermove=e=>{
    if(!frame)return;
    const c=local(e);
    $('location').textContent='X '+c.x.toFixed(1)+'   Y '+(-c.y).toFixed(1)+'  mil';
    if(drag){
      const dx=drag.x-e.clientX,dy=drag.y-e.clientY;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;$('clusterZoom').hidden=true;
      const m=svg.getScreenCTM().a;
      pan=[drag.pan[0]+dx/m,drag.pan[1]+dy/m];view();return;
    }
    const hit=e.target.closest('[data-tip]');tip.hidden=!hit||e.pointerType==='touch';
    if(!tip.hidden){
      const b=svg.getBoundingClientRect();tip.textContent=hit.dataset.tip;
      tip.style.left=Math.max(2,Math.min(b.width-tip.offsetWidth-5,e.clientX-b.left+14))+'px';
      tip.style.top=Math.max(2,Math.min(b.height-tip.offsetHeight-5,e.clientY-b.top+16))+'px';
    }
  };
  svg.addEventListener('wheel',e=>{
    if(!frame)return;e.preventDefault();
    const c=local(e);zoom(Math.exp(Math.max(-.35,Math.min(.35,-e.deltaY*.003))),[c.x,c.y]);tip.hidden=true;
  },{passive:false});
  svg.onkeydown=e=>{
    const p=e.target.closest('[data-pin]')?.dataset.pin;
    if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pick(p)}
  };
  $('layer').onchange=()=>{
    layers=Number($('layer').value);$('layerName').textContent=$('layer').selectedOptions[0].textContent;
    closePin();render();
  };
  function all(){layers=3;$('layer').value='3';$('layerName').textContent='全部层'}
  $('zoom').onclick=$('fit').onclick=reset;$('plus').onclick=()=>zoom(1.25);$('minus').onclick=()=>zoom(.8);
  $('expand').onclick=()=>{document.body.classList.toggle('focus');reset()};
  new ResizeObserver(()=>{if(state)render()}).observe(svg);
  function snapshot(){
    const node=svg.cloneNode(true);
    node.setAttribute('xmlns','http://www.w3.org/2000/svg');
    node.setAttribute('width','1400');node.setAttribute('height','840');
    const bg=document.createElementNS('http://www.w3.org/2000/svg','rect');
    for(const [k,v] of Object.entries({x:'-1000000',y:'-1000000',width:'2000000',height:'2000000',fill:'#101419'}))bg.setAttribute(k,v);
    node.prepend(bg);return node.outerHTML;
  }
  return {draw,esc,locate,view,reset,closePin,all,snapshot};
})();
