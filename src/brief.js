// Self-contained, shareable review of the verified first plan. Geometry and
// labels come from the workspace renderer. The right pane uses computed data.
'use strict';
const Scene=require('./scene'),Rescue=require('./solver');
module.exports=function brief(result){
  const {t,certificate,solutions:[best]}=result;
  if(!best)throw Error('没有可绘制的首选方案');
  const {board,q,nets}=t,{esc,gold,aqua,purple,red}=Scene;
  const {cuts,wires,diagnostics:d,pairs}=best,swap=q.mode==='swap';
  const replay=Rescue.connect(t,cuts,wires);
  const {body,frame}=Scene.render({board,t,cuts,wires:wires.map((w,i)=>({...w,step:i+1})),replay},
    {width:850,height:478},{group:false});
  const ok='#65e2b6',white='#edf1f6',muted='#a0abb9',orange='#ff9a60';
  const mono='SFMono-Regular, Menlo, Consolas, monospace';
  const short=(s,n)=>[...s].length>n?[...s].slice(0,n-1).join('')+'…':s;
  const label=(x,y,text,size=16,hue=white,weight=500,anchor='start',fixed=false)=>
    '<text x="'+x+'" y="'+y+'" fill="'+hue+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'"'+
    (fixed?' font-family="'+mono+'"':'')+'>'+esc(text)+'</text>';
  const bar=(x,y,w,color)=>'<path stroke="'+color+'" stroke-width="3" stroke-linecap="round" d="M'+x+' '+y+'h'+w+'"/>';
  const input=short(q.from,9)+(swap?'  ↔  ':'  →  ')+short(q.to,9);
  const title='TraceMend · '+q.from+(swap?' ↔ ':' → ')+q.to;
  let s='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="596" viewBox="0 0 1200 596" role="img" aria-labelledby="title" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">'+
    '<title id="title">'+esc(title)+'</title><desc>'+esc(board.name)+' · '+pairs.length+' 对焊盘符合所选目标，仅验证设计连接。</desc>'+
    '<defs><pattern id="grid" width="21" height="21" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#28302f"/></pattern></defs>'+
    '<rect width="1200" height="596" fill="#101419"/><rect y="64" width="850" height="532" fill="url(#grid)"/>'+
    '<rect x="850" width="350" height="596" fill="#191e24"/><rect width="1200" height="64" fill="#181c21"/>'+
    '<path stroke="#333a42" d="M0 64H1200M850 64V596M876 332H1174M876 476H1174"/>'+
    '<g transform="translate(26 14)"><rect width="36" height="36" rx="8" fill="#ff8544"/>'+
    '<path d="M8 11h10l4 4h6M8 24h7l5-5h8M13 11v6" fill="none" stroke="#181919" stroke-width="2.7"/>'+
    '<g fill="#181919"><circle cx="13" cy="18" r="2.8"/><circle cx="27" cy="15" r="2.5"/><circle cx="9" cy="24" r="2.5"/></g></g>'+
    label(73,41,'TraceMend',24,white,700)+label(221,40,'救板台',18,muted)+label(1172,40,
      (board.teaching?'教学电路   /   ':'设计复核   /   ')+short(board.name,28),16,muted,500,'end')+
    '<svg y="68" width="850" height="478" viewBox="'+frame.join(' ')+'">'+body+'</svg>';
  for(const [i,c] of [gold,aqua].entries()){
    const x=34+i*195;s+=bar(x,559,24,c)+label(x+35,565,short(nets[i],9),16,white,500,'start',true);
  }
  s+=label(446,565,'×  断点',16,red,600)+label(555,565,'W  跨接',16,purple,600)+label(820,565,'顶视投影',15,muted,500,'end');
  s+=label(879,111,swap?'互换两个焊盘':'单脚改接',24,white,650)+label(879,149,input,17,orange,600,'start',true);
  s+='<rect x="878" y="179" width="294" height="92" rx="14" fill="#1c292a" stroke="#38544d"/>'+
    '<circle cx="926" cy="225" r="29" fill="none" stroke="'+ok+'" stroke-width="4"/>'+
    '<path d="m913 225 9 9 17-19" stroke="'+ok+'" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'+
    label(974,219,'连接复核通过',19,ok,600)+label(974,245,pairs.length+' / '+pairs.length+' 对符合目标',15,white);
  s+=label(879,309,'矢量与两种栅格结果一致',16,muted);
  for(const [i,[name,value]] of [['候选中最少断点',certificate.minimum+' 处'],['首选跨接',wires.length+' 条'],['跨接直线跨度合计',best.span.toFixed(2)+' mm']].entries()){
    const y=372+i*37;s+=label(879,y,name,16,muted)+label(1172,y,value,17,white,600,'end');
  }
  if(d.available)s+=label(879,515,d.masks+' 种操作组合  ·  '+d.distinct+' 种通断状态',16,white,600)+
    label(879,544,'最少核对 '+d.checks.length+' 对焊盘即可区分状态',15,muted);
  else s+=label(879,515,'本方案未生成漏步反查表',16,muted);
  return s+label(879,576,'仅推演连接关系，未经实板验证',14,orange)+'</svg>';
};
