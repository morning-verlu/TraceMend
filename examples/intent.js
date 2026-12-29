// Original, reduced ENET teaching fixtures. This manual table intentionally does
// not read the parser or the board generator. No raw third-party data.
const ExampleIntent=(change='before')=>{
  const components={};
  const groups={
    P402:['U1.14','J2.2','R4.2'],P403:['U1.12','J2.3'],GND:['D1.2','C1.2','C2.2'],
    SDA:['U1.2','J1.2'],SCL:['U1.3','J1.3'],ALERT:['U1.4','J1.4'],EN:['U1.5','J1.5'],
    REF:['U1.9','J2.5','C2.1'],SENSE:['U1.10','J2.4'],VDD:['U1.16','C1.1'],LED_K:['R4.1','D1.1']
  };
  for(const [net,pins] of Object.entries(groups))for(const pin of pins){
    const [ref,number]=pin.split('.');
    if(!components[ref])components[ref]={props:{Designator:ref},pinInfoMap:{}};
    components[ref].pinInfoMap[number]={number,net};
  }
  if(change==='move')components.R4.pinInfoMap['2'].net='P403';
  if(change==='swap'){
    components.J2.pinInfoMap['2'].net='P403';components.J2.pinInfoMap['3'].net='P402';
  }
  return {version:'2.0.0',components};
};
if(typeof module!=='undefined')module.exports=ExampleIntent;
