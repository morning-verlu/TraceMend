const BoardFile = ((G) => {
  'use strict';
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  // Replay the per-document change log before interpreting objects. A deleted
  // via is not a zero-diameter via. Never substitute an empty shape.
  function docs(text){
    let current,client;
    const all=new Map();
    for(const [line,s0] of text.split(/\r?\n/).entries()){
      const s=s0.trim();
      if(!s)continue;
      const j=s.indexOf('||');
      check(j>0,'记录格式错误，第 '+(line+1)+' 行');
      const {type,id,ticket}=JSON.parse(s.slice(0,j));
      const raw=s.slice(j+2).replace(/\|$/,'');
      const v=raw===''?'':JSON.parse(raw);
      if(type==='DOCHEAD'){
        check(v&&v.docType,'文档头缺少类型');
        client=v.client||'';
        const key=v.uuid?JSON.stringify([v.docType,v.uuid]):'unkeyed'+line;
        if(!all.has(key))all.set(key,{...v,latest:new Map()});
        current=all.get(key);continue;
      }
      check(current,'缺少 DOCHEAD');
      check(type!=='DELETE_DOC','文档有删除标记，请使用清理后的工程副本');
      if(ticket!=null)check(Number.isSafeInteger(ticket)&&ticket>=0,'无效的记录版本');
      check(v===''||(v&&typeof v==='object'),'无效的对象记录');
      const key=id==null?'row'+line:JSON.stringify([type,id]);
      const old=current.latest.get(key);
      if(old){
        check(old.ticket!=null&&ticket!=null,'缺少版本号的重复记录 '+id);
        if(ticket<old.ticket||(ticket===old.ticket&&client>old.client))continue;
        if(ticket===old.ticket&&client===old.client)
          check(JSON.stringify(old.v)===JSON.stringify(v),'同版本内容冲突 '+id);
      }
      current.latest.set(key,{type,id,ticket,client,v});
    }
    return [...all.values()].map(({latest,...header})=>({...header,rows:[...latest.values()].filter(r=>r.v!=='')}));
  }
  function padShape(meta,p,part){
    check([1,2,12].includes(p.layerId),'焊盘层超出范围 '+meta.id);
    const back=part.layerId===2, angle=part.angle??0;
    const center=G.rotate([p.centerX,back?-p.centerY:p.centerY],angle,[part.x,part.y]);
    const a=angle+(back?-1:1)*(p.padAngle??0), {width:w,height:h,padType:t,radius}=p.defaultPad;
    check(t!=='POLYGON','不支持异形焊盘 POLYGON · '+meta.id+'，无法核验完整铜形状');
    check(w>0&&h>0,'焊盘尺寸缺失 '+meta.id);
    const l=p.layerId===12?3:back?3-p.layerId:p.layerId;
    check(l===1||l===2||l===3,'焊盘层超出范围');
    const m={...meta,center,l,w,h,a,t};
    if(t==='RECT' && !radius)return G.rect(m,center,w,h,a);
    if(t==='OVAL'||(t==='ELLIPSE'&&w===h)){
      const r=Math.min(w,h)/2;
      return G.atom(m,[-1,1].map(k=>G.rotate([k*(w/2-r),k*(h/2-r)],a,center)),r);
    }
    throw Error('不支持的焊盘轮廓 '+meta.id+' '+t);
  }
  function parse(text,project){
    const all=docs(text),pcbs=all.filter(d=>d.docType==='PCB');
    check(pcbs.length===1,'请选择包含单张 PCB 的 .epcb2 文件');
    const board=pcbs[0], meta=d=>d.rows.find(o=>o.type==='META')?.v;
    if(project){
      const list=JSON.parse(project.replace(/^\uFEFF/,'')).profile?.pcbs;
      check(list&&Object.hasOwn(list,board.uuid),'PCB 的 UUID 不在此 .eprj3 索引中');
    }
    const devices=new Map(),footprints=new Map(), parts=new Map(),attrs=new Map(), binding=new Map();
    const atoms=[],excluded=new Map(),warnings=new Set(),protectedNets=new Set(),labels=new Map(),nets=new Set();
    const deny=(name,reason)=>{if(name)excluded.set(name,reason)};
    function checkPad(v,net){
      if(v.specialPad?.length||(v.plated===false&&v.layerId===12)||Math.hypot(v.padOffsetX||0,v.padOffsetY||0)>0.01)
        deny(net,'有特殊、非电镀或偏心焊盘');
    }
    for(const d of all){
      if(d.docType==='DEVICE')devices.set(d.uuid,meta(d)?.attributes||{});
      if(d.docType==='FOOTPRINT')footprints.set(d.uuid,d.rows.filter(o=>o.type==='PAD'));
    }
    const idSet=new Set();
    for(const {id,type,v} of board.rows){
      if(type==='COMPONENT'){check(!parts.has(id),'器件 ID 重复');parts.set(id,v)}
      if(type==='ATTR'){
        if(!attrs.has(v.parentId))attrs.set(v.parentId,new Map());
        attrs.get(v.parentId).set(v.key,v.value);
      }
      if(type==='PAD_NET'){
        const [,owner,num,key]=JSON.parse(id),k=owner+'/'+key;
        check(!binding.has(k),'焊盘映射重复 '+id);
        binding.set(k,{num:String(num),net:v.padNet||''});
      }
      if(type==='NET' && (v.differentialName||v.equalLengthGroupName))protectedNets.add(JSON.parse(id)[1]);
      if(type==='CANVAS'&&v.unit && v.unit!=='mil') warnings.add('源图显示单位为 '+v.unit+'，按专业版原始 mil 坐标解析，请核对已知距离');
      if(['POUR','POURED','FILL','POLY','REGION'].includes(type)){
        if(v.netName)deny(v.netName,'含铺铜或特殊铜面，无法验证全部通路');
        if(type==='POUR'||type==='POURED')warnings.add('未模拟铺铜轮廓，涉及铺铜的网络禁用。邻近覆铜、阻焊和安装空间须人工检查');
      }
      if(type==='PAD'){
        const net=v.netName||'';
        checkPad(v,net);
        if(net)nets.add(net);
        atoms.push(padShape({kind:'PAD',id,pin:'@'+id,net,locked:!!v.locked},v,{x:0,y:0,layerId:1,angle:0}));
      }
      if(!['LINE','ARC','VIA','TEARDROP'].includes(type))continue;
      if(type!=='VIA'&&v.layerId!==1&&v.layerId!==2){
        deny(v.netName,'含内层或非外层走线');continue;
      }
      check(!idSet.has(id),'铜对象 ID 重复 '+id);idSet.add(id);
      const m={kind:type,id,l:v.layerId,net:v.netName||'',locked:!!v.locked};
      if(type==='VIA'){
        if(v.viaType!=='NORMAL'&&v.viaType)deny(m.net,'非普通通孔');
        check(v.viaDiameter>0,'过孔缺直径');
        atoms.push(G.atom({...m,l:3},[[v.centerX,v.centerY]],v.viaDiameter/2));
      }else if(type==='TEARDROP'){
        atoms.push(G.atom(m,G.path(v.path),0,true));
      }else{
        const a=[v.startX,v.startY],b=[v.endX,v.endY];
        check(v.width>0,'导线缺宽度');
        atoms.push(G.atom(m,type==='LINE'?[a,b]:G.arc(a,b,v.angle),v.width/2));
      }
    }
    const seen=new Map();
    for(const [key,part] of parts){
      const attr=k=>attrs.get(key)?.get(k)??part.attrs?.[k];
      const device=devices.get(attr('Device')),fp=footprints.get(attr('Footprint')||device?.Footprint);
      const ref=attr('Designator')||key;
      check([1,2].includes(part.layerId),'元件层不支持 '+ref);
      labels.set(ref,[part.x,part.y]);
      check(fp,'缺少封装 '+ref+'，无法排除未解析的邻近焊盘');
      for(const {id,v} of fp){
        const k=key+'/'+id,link=binding.get(k),net=link?.net||'',base=ref+'.'+(link?.num||v.num);
        let pin=base;
        if(link){
          check(String(v.num)===link.num,'封装管脚编号不一致 '+pin);
          binding.delete(k);
        }
        checkPad(v,net);
        if(net){
          if(seen.has(pin)){
            deny(net,'多个焊盘共用管脚编号 '+pin);deny(seen.get(pin),'多个焊盘共用管脚编号 '+pin);
            pin+='@'+key+'/'+id;
          }
          seen.set(pin,net);nets.add(net);
        }
        atoms.push(padShape({kind:'PAD',id:k,pin,ref,net,locked:!!part.locked||!!v.locked},v,part));
      }
    }
    check(!binding.size,'缺少封装或焊盘映射 '+[...binding.keys()].slice(0,3).join(' '));
    const padIds=new Set();
    for(const a of atoms)if(a.kind==='PAD'&&a.net){
      check(!padIds.has(a.pin),'焊盘标识冲突 '+a.pin);
      padIds.add(a.pin);
    }
    for(const name of nets){
      if(protectedNets.has(name)||/(?:GND|VCC|VDD|VEE|VBAT|VBUS|VSS|VIN|VOUT|VLED|VISO|CHASSIS|VREF|AGND|BAT_|CAN[0-9]*_[HL]$|_DP$|_DM$|BCLK|^BCK$|_CLK|^RST$|USB|HDMI|MIPI|DDR|PCIE|SWCLK|SWDIO|CLOCK|CLK|XTAL|^X(?:IN|CIN|OUT)|NRST|RESET|^[-+]|\d+V\d*|_D[PNM]$)/i.test(name))
        deny(name,'电源、时钟、复位、高速或受约束网络');
    }
    check(nets.size>0,'没有可识别的焊盘网络');
    return {name:meta(board)?.title||'PCB',uuid:board.uuid,atoms,labels,nets,excluded,warnings:[...warnings],parts:parts.size,
      pins:new Map(atoms.filter(a=>a.kind==='PAD'&&a.net).map(a=>[a.pin,a]))};
  }
  return {parse};
})(typeof module==='undefined'?Geo:require('./geometry'));
if(typeof module!=='undefined')module.exports=BoardFile;
