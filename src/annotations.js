// Label geometry is calculated in screen-sized units independent of PCB magnification.
const Annotations=(()=>{
  'use strict';
  function layout(view,fs,marks,overview=true){
    const [left,top,right,bottom]=view;
    const visible=([x,y])=>x>=left&&x<=right&&y>=top&&y<=bottom;
    const items=marks.filter(m=>visible(m.at));
    const jobs=items.filter(m=>m.type!=='pin');
    const dense=jobs.map(m=>jobs.filter(p=>Math.hypot(m.at[0]-p.at[0],m.at[1]-p.at[1])<5*fs))
      .sort((a,b)=>b.length-a.length)[0]||[];
    let cluster=null;
    if(overview&&dense.length>=3){
      const axes=[0,1].map(i=>dense.map(m=>m.at[i]));
      const where=axes.map(a=>(Math.min(...a)+Math.max(...a))/2);
      const span=axes.map(a=>Math.max(...a)-Math.min(...a));
      const factor=Math.min(10,(right-left)*.55/Math.max(span[0],fs*2),(bottom-top)*.55/Math.max(span[1],fs*2));
      if(factor>=1.6)cluster={where,span,factor,dense};
    }
    const labels=[];
    const costs=(cx,cy,w,h,own)=>{
      const gap=fs*.24;
      if(cx-w/2<left+gap||cy-h/2<top+gap||cx+w/2>right-gap||cy+h/2>bottom-gap)return Infinity;
      if(labels.some(b=>Math.abs(cx-b.x)<(w+b.w)/2+gap&&Math.abs(cy-b.y)<(h+b.h)/2+gap))return Infinity;
      for(const p of items){
        if(p===own&&p.type==='wire')continue;
        const dx=Math.max(0,Math.abs(cx-p.at[0])-w/2),dy=Math.max(0,Math.abs(cy-p.at[1])-h/2);
        if(Math.hypot(dx,dy)<(p.radius??.85)*fs)return Infinity;
      }
      return 0;
    };
    for(const m of items){
      const [ax,ay]=m.at,[tx,ty]=m.pref;
      if(cluster&&(dense.includes(m)||m.type==='pin'&&Math.hypot(ax-cluster.where[0],ay-cluster.where[1])<5*fs))continue;
      const w=(.61*m.text.length+1.12)*fs,h=1.65*fs;
      let best=Infinity,label;
      function place(x,y){
        const score=Math.hypot(x-tx,y-ty)+.45*Math.hypot(x-ax,y-ay);
        if(score>=best||costs(x,y,w,h,m)===Infinity)return;
        label={m,x,y,w,h};best=score;
      }
      place(tx,ty);
      if(!label){
        for(const r of [2.3,3,4,5.25,6.75,8.5,11]){
          for(let i=0;i<16;i++){
            const a=i*Math.PI/8;place(ax+Math.cos(a)*r*fs,ay+Math.sin(a)*r*fs);
          }
        }
      }
      if(label)labels.push(label);
    }
    return {labels,cluster};
  }
  return {layout};
})();
if(typeof module!=='undefined')module.exports=Annotations;
