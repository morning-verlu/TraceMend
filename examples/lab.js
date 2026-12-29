// Original reduced fixtures, encoded in the same record grammar as .epcb2.
// These are test circuits, not complete CAD projects or fabricable boards.
const Lab = (variant='branch')=>{
  const rows=[],fork=variant==='fork';
  const put=(type,id,v)=>rows.push(JSON.stringify({type,id})+'||'+JSON.stringify(v)+'|');
  const doc=(docType,uuid)=>put('DOCHEAD',undefined,{docType,uuid});
  function footprint(id,positions){
    doc('FOOTPRINT',id);
    positions.forEach(([x,y,w,h,l=1],i)=>put('PAD','p'+i,{
      num:String(i+1),layerId:l,centerX:x,centerY:y,defaultPad:{padType:l===12?'ELLIPSE':'RECT',width:w,height:h}
    }));
  }
  footprint('SO16',Array.from({length:16},(_,i)=>[i<8?-148:148,(i<8?3.5-i:i-11.5)*50,60,15]));
  footprint('Header',Array.from({length:6},(_,i)=>[0,250-i*100,58,58,12]));
  footprint('Chip',[[-38,0,42,43],[38,0,42,43]]);
  doc('PCB','demo-'+variant);
  put('META','META',{title:'TM–16 / '+variant});
  function place(ref,fp,x,y,angle,nets){
    put('COMPONENT',ref,{x,y,angle,layerId:1,attrs:{Footprint:fp,Designator:ref}});
    nets.forEach((net,i)=>put('PAD_NET',JSON.stringify(['PAD_NET',ref,String(i+1),'p'+i]),{padNet:net}));
  }
  const A='P402',B='P403';
  place('U1','SO16',320,405,0,['','SDA','SCL','ALERT','EN','','','','REF',fork?'':'SENSE','',B,'',A,'','VDD']);
  place('J2','Header',1330,330,0,['',A,B,fork?B:'SENSE','REF','']);
  place('R4','Chip',907,685,180,['LED_K',A]);
  place('D1','Chip',1095,685,0,['LED_K','GND']);
  place('J1','Header',48,405,0,['','SDA','SCL','ALERT','EN','']);
  place('C1','Chip',634,680,0,['VDD','GND']);
  place('C2','Chip',598,83,0,['REF','GND']);
  function route(prefix,netName,coords,layerId=1){
    for(let i=1;i<coords.length;i++){
      const [startX,startY]=coords[i-1],[endX,endY]=coords[i];
      put('LINE',prefix+i,{startX,startY,endX,endY,width:12,layerId,netName,
        locked:variant==='locked'&&prefix==='tap'});
    }
  }
  if(fork){
    // Open both branches of each hub before its assignment can change.
    route('west',A,[[468,480],[608,480],[743,615],[799,615],[869,685]]);
    route('east',A,[[869,685],[869,580],[969,480],[1330,480]]);
    route('south',B,[[1330,380],[1330,280]]);
  }else{
    route('main',A,[[468,480],[869,480],[1330,480]]);
    route('tap',A,[[869,480],[869,685]]);
  }
  route('alt',B,[[468,380],[600,380],[668,312],[1015,312],[1083,380],[1330,380]]);
  route('led','LED_K',[[945,685],[1057,685]]);
  route('v','VDD',[[468,580],[542,580],[596,634],[596,680]]);
  if(!fork)route('a','SENSE',[[468,280],[518,230],[715,230],[748,263],[1313,263],[1330,280]]);
  route('b','REF',[[468,230],[468,175],[560,83]]);
  route('c','REF',[[560,83],[742,83],[839,180],[1330,180]]);
  for(const [i,net] of ['SDA','SCL','ALERT','EN'].entries()){
    route('io'+i+'-',net,[[172,530-i*50],[152,530-i*50],[152-Math.abs(25-i*50)*0.6,555-i*100],[48,555-i*100]]);
  }
  for(const [j,x,y] of [[0,672,680],[1,1133,685],[2,636,83]])
    put('VIA','ground'+j,{netName:'GND',centerX:x,centerY:y,viaDiameter:24,holeDiameter:12});
  route('ret','GND',[[636,83],[636,644],[672,680],[1128,680],[1133,685]],2);
  if(variant==='loop'){
    for(const [i,x,y] of [[1,800,480],[2,869,650]])put('VIA','v'+i+'b',{netName:A,centerX:x,centerY:y,viaDiameter:24,holeDiameter:12,viaType:'NORMAL'});
    route('bypass',A,[[800,480],[800,581],[869,650]],2);
  }
  return rows.join('\n');
};
if(typeof module!=='undefined')module.exports=Lab;
