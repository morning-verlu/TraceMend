(()=>{
  'use strict';
  const $=id=>document.getElementById(id),esc=Drawing.esc;
  const input=$('file'),scenario=$('scenario'),modes=[...document.querySelectorAll('[data-mode]')];
  let board,result,report,fileBoard,cuts,wires,chosen,mode;
  const official=typeof LocalExample==='undefined'?null:LocalExample;
  if(official)scenario.add(new Option('RA6E2　官方示例','real'),0);
  const list=x=>x.split(/[ ,，]+/).filter(Boolean);
  function load(){
    const k=scenario.value;
    board=k==='real'?BoardFile.parse(official.pcb,official.index):k==='file'?fileBoard:BoardFile.parse(Lab(k));
    const demo=k!=='file'&&k!=='real',real=k==='real';
    const pins=[...board.pins.values()];
    const avail=pins.filter(p=>!board.excluded.has(p.net));
    const first=real?'R4.2':demo?(k==='swap'?'J2.2':'R4.2'):avail[0]?.pin||pins[0].pin;
    const other=real?'H2.17':demo?'J2.3':avail.find(p=>p.net!==board.pins.get(first).net)?.pin||pins.at(-1).pin;
    const opts=pins.sort((a,b)=>a.pin.localeCompare(b.pin,'en',{numeric:true})).map(p=>'<option value="'+esc(p.pin)+'">'+esc(p.pin+'  ·  '+p.net)+(board.excluded.has(p.net)?' ⚠':'')+'</option>').join('');
    $('from').innerHTML=$('to').innerHTML=opts;
    $('from').value=first;$('to').value=other;$('type').value=k==='swap'?'swap':'move';
    $('block').value=$('keep').value='';$('margin').value='3';$('limit').value=k==='locked'?'1':'2';
    $('source').textContent=(demo?'教学电路  /  ':real?'官方示例  /  RA6E2  /  ':'本地文件  /  ')+board.name+'   ·   '+board.parts+' 个器件';
    updateLabel();calculate();
  }
  function updateLabel(){$('toLabel').firstElementChild.textContent=$('type').value==='swap'?'与此焊盘互换':'接入此焊盘所在网络'}
  $('type').onchange=updateLabel;
  function calculate(){
    $('save').disabled=false;$('save').textContent='导出报告 ↓';
    const from=$('from').value,to=$('to').value,swap=$('type').value==='swap',a=board.pins.get(from),b=board.pins.get(to);
    const req={mode:$('type').value,from,to,keep:list($('keep').value),noSolder:list($('block').value),maxCuts:Number($('limit').value),margin:Number($('margin').value)};
    const led=scenario.value!=='file'&&from==='R4.2'&&!swap;
    $('headline').textContent=swap?'互换 '+from+' 和 '+to:led?'把指示灯改接到 '+b.net:'把 '+from+' 改接到 '+b.net;
    $('subtitle').textContent=(swap?'交换两脚所属的网络':'仅移动 '+from+'，从 '+a.net+' 接到 '+b.net)+'。其余引脚的连接必须保持原样。';
    try{
      result=Rescue.plan(board,req);
      report=Rescue.report(result);
      chosen=result.solutions[0];
      if(chosen){
        chosen.cuts.forEach((c,i)=>c.step=i+1);
        show('after',true);
      }
      else empty(result.reason);
    }catch(e){
      result=null;report={status:'REFUSED',reason:e.message,request:req};empty(e.message);
    }
  }
  function empty(msg){
    chosen=null;$('diagnose').hidden=true;
    for(const b of modes){b.disabled=true;b.classList.remove('active')}
    $('proof').className='warn';
    $('proof').innerHTML='<div class="row"><h2>连接复核</h2><span class="pill">停止推演</span></div><h1>未给出方案</h1><p>'+esc(msg)+'</p>';
    $('steps').innerHTML='<p>检查原版布线、目标网络及下方的限制条件。未找到候选不代表无法改接。</p>';
    $('checks').textContent='无已验证方案。';$('method').textContent='';
    $('note').innerHTML='<p>'+esc(board.warnings.join('。')||'只读分析，原始文件保持不变。')+'</p>';
    Drawing.draw(board,result?.t,result?Rescue.connect(result.t,[],[]):null,[],[],true);
  }
  function diagnose(){
    const d=chosen.diagnostics;
    $('diagnose').hidden=false;
    $('observations').innerHTML='';$('verdict').textContent='';
    $('diagActions').hidden=!d.available;
    $('diagCount').textContent=d.available?d.masks+' 种操作组合 · '+d.distinct+' 种通断状态':'未生成';
    $('diagHelp').textContent=d.available?'区分这 '+d.distinct+' 种状态最少需要核对 '+d.checks.length+' 对焊盘。可改动下面的模拟结果，观察哪些漏步能解释它。':d.reason;
    if(!d.available)return;
    $('observations').innerHTML=d.checks.map(p=>'<label><span>'+esc(p.a)+' ↔ '+esc(p.b)+'　'+(p.want?'应通':'应断')+'</span><select><option value="?">未知</option><option value="1">通</option><option value="0">断</option></select></label>').join('');
    const values=[...$('observations').querySelectorAll('select')];
    function answer(){
      const code=values.map(el=>el.value).join(''),possible=Probes.identify(d,code);
      const names=possible.map(m=>m.length?'漏 '+m.join('、'):'全部完成');
      const note=possible.length===0?'没有相符组合，请核对输入或考虑模型以外的原因。':
        (possible.length===1?'唯一相符的操作组合':possible.length+' 种可能'+(code.includes('?')?'，继续填写可缩小范围':'，仅凭焊盘通断无法区分'))+'　'+names.join(' / ');
      $('verdict').textContent=note;
      report.observation={source:'simulated',code,possibleOmissions:possible};
    }
    function set(fill){
      values.forEach((el,i)=>el.value=fill?String(+report.replay.pairs[d.checks[i].i].is):'?');
      answer();
    }
    $('observations').onchange=answer;
    $('autoFill').onclick=()=>set(true);$('clearChecks').onclick=()=>set(false);
    set(true);
  }
  function show(which,fit=false){
    if(!chosen)return;
    if(which!=='custom'){
      const {cuts:c,wires:w}=chosen;
      cuts=which==='before'?[]:which==='cut'?c.slice(1):[...c];
      wires=which==='before'?[]:which==='wire'?w.slice(1):[...w];
    }
    mode=which;
    const {t}=result;
    const {vector,agree,checks}=Rescue.verify(t,cuts,wires);
    const fail=vector.pairs.filter(p=>!p.ok),n=vector.pairs.length,ok=!fail.length&&agree;
    const detail=fail[0];
    const why=!agree?'两种算法结论不同，请人工复核。':ok?'所选网络的全部焊盘对符合改接目标。':detail.a+' 和 '+detail.b+(detail.is?' 意外连通。':' 应通却断开。');
    for(const b of modes){b.disabled=false;b.classList.toggle('active',which===b.dataset.mode)}
    $('proof').className=ok?'':'warn';
    $('proof').innerHTML='<div class="row"><h2>连接复核</h2><span class="pill">'+(ok?'符合目标':!agree?'需人工复核':which==='before'?'尚未改接':fail.length+' 对不符')+'</span></div>'+
      '<div class="total"><div><b>'+(n-fail.length)+'</b><span> / '+n+'</span></div><small>符合目标的焊盘对</small></div>'+
      '<div class="meter">'+[...vector.pairs].sort((a,b)=>b.ok-a.ok).map(p=>'<i class="'+(p.ok?'':'fail')+'"></i>').join('')+'</div><p>'+esc(why)+'</p>';
    function item(op,index,wire){
      const on=(wire?wires:cuts).includes(op);
      const head=wire?op.a+' ↔ '+op.b:op.id+' · '+(op.l===1?'顶层':'底层');
      const body=wire?'直线跨度 '+op.span.toFixed(2)+' mm'+(op.fine?' · 含窄焊盘':''):'('+op.c.map(x=>x.toFixed(1)).join(', ')+') mil';
      return '<div class="step"><i class="'+(wire?'w':'')+'">'+(wire?'W':'×')+(index+1)+'</i><span><b>'+esc(head)+'</b><small>'+esc(body)+'</small></span><button data-index="'+index+'" data-wire="'+(+wire)+'" class="'+(on?'':'off')+'" aria-label="'+(on?'跳过':'恢复')+esc(head)+'">'+(on?'跳过':'恢复')+'</button></div>';
    }
    $('steps').innerHTML='<div class="row"><h2>推演步骤</h2><small>'+cuts.length+' 处断开 · '+wires.length+' 处跨接</small></div>'+chosen.cuts.map((v,i)=>item(v,i,false)).join('')+chosen.wires.map((v,i)=>item(v,i,true)).join('');
    $('note').innerHTML='<p><b>'+result.stats.tried+'</b> 组断点组合 · <b>'+result.solutions.length+'</b> 组矢量可行解</p><p>'+(agree?'矢量与 1 / 0.5 mil 栅格结论一致':'栅格与矢量存在分歧')+'</p>';
    $('checks').innerHTML=[...vector.pairs].sort((a,b)=>a.ok-b.ok).map(p=>'<div class="pair '+(p.ok?'':'bad')+'"><b>'+esc(p.a)+'</b>↔<b>'+esc(p.b)+'</b><span>'+(p.ok?'✓ ':'✕ ')+(p.want?'应通':'应断')+' · '+(p.is?'已通':'已断')+'</span></div>').join('');
    $('method').textContent='当前状态 / '+(board.warnings.length?'未计覆铜与装配空间':'设计文件连通性');
    Drawing.draw(board,t,vector,cuts,wires,fit);
    report.replay={mode,enabledCuts:cuts.map(c=>c.id),enabledWires:wires,agree,checks,ok,pairs:vector.pairs};
    diagnose();
  }
  $('steps').onclick=e=>{
    const b=e.target.closest('button');if(!b||!chosen)return;
    const isW=+b.dataset.wire,arr=isW?wires:cuts,op=(isW?chosen.wires:chosen.cuts)[+b.dataset.index];
    const j=arr.indexOf(op);if(j===-1)arr.push(op);else arr.splice(j,1);
    cuts.sort((a,b)=>chosen.cuts.indexOf(a)-chosen.cuts.indexOf(b));
    wires.sort((a,b)=>chosen.wires.indexOf(a)-chosen.wires.indexOf(b));
    show('custom');
  };
  modes.forEach(b=>b.onclick=()=>show(b.dataset.mode));
  scenario.onchange=load;$('reset').onclick=load;
  $('setup').oninput=()=>{$('save').disabled=true;$('save').textContent='请先重新计算'};
  $('setup').onsubmit=e=>{e.preventDefault();calculate()};
  $('open').onclick=()=>input.click();
  input.onchange=async()=>{
    try{
      const fs=[...input.files],boards=fs.filter(f=>/\.epcb2$/i.test(f.name)),ix=fs.filter(f=>/\.eprj3$/i.test(f.name));
      if(boards.length!==1||ix.length>1)throw Error('请选择一张 pcb/*.epcb2，可附带一份 .eprj3 索引。');
      fileBoard=BoardFile.parse(await boards[0].text(),ix.length?await ix[0].text():null);
      if(!scenario.querySelector('option[value=file]'))scenario.add(new Option('本地工程','file'));
      scenario.value='file';load();
    }catch(e){alert('未导入文件。'+e.message+'。保留上一个案例。')}
    input.value='';
  };
  $('save').onclick=()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    a.download='TraceMend-'+(report.board||'check')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  if(official)scenario.value='real';
  load();
})();
