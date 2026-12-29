// All source coordinates use mil, Y up. The reverse side is an overlay in top view.
const Drawing=(()=>{
  'use strict';
  const $=id=>document.getElementById(id),svg=$('pcb'),tip=$('tip');
  const {esc,aqua,gold,purple,red}=BoardScene;
  let layers=3,frame,scale=1,pan=[0,0],drag,state,selected=null;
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
    const {t}=state,colors=[gold,aqua],canvas=svg.getBoundingClientRect();
    const scene=BoardScene.render(state,canvas,{scale,pan,layers,selected});
    frame=scene.frame;
    if(scene.zoomTarget){
      const {cluster,visible,k,radius}=scene.zoomTarget,[cx,cy]=cluster.where;
      lens.innerHTML=Icon('aim')+'放大 '+cluster.dense.length+' 步';
      lens.hidden=false;
      const px=(cx-visible[0])/k,py=(cy-visible[1])/k;
      const left=px+(px>canvas.width/2?-1:1)*(radius/k+12+lens.offsetWidth/2);
      lens.style.left=Math.max(5,Math.min(canvas.width-lens.offsetWidth-5,left-lens.offsetWidth/2))+'px';
      lens.style.top=Math.max(6,Math.min(canvas.height-lens.offsetHeight-6,py-lens.offsetHeight/2))+'px';
      lens.onclick=()=>focus([cx,-cy],scale*cluster.factor);
    }
    svg.innerHTML=scene.body;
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
