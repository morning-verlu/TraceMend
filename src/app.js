(()=>{
  'use strict';
  const $=id=>document.getElementById(id),esc=Drawing.esc;
  const scenario=$('scenario'),modes=[...document.querySelectorAll('[data-mode]')],tabs=[...document.querySelectorAll('[role=tab]')];
  const official=typeof LocalExample==='undefined'?null:LocalExample;
  const collection=new Map((typeof LocalBoards==='undefined'?[]:LocalBoards).map(p=>['case-'+p.key,p]));
  if(collection.size){
    const group=document.createElement('optgroup');group.label='公开工程 · 假设变更';
    for(const [key,item] of collection)group.append(new Option(item.title,key));
    scenario.prepend(group);
  }
  if(official)scenario.add(new Option('RA6E2　官方示例','real'),0);
  const list=x=>x.split(/[ ,，]+/).filter(Boolean);
  let board,fileBoard,result,report,chosen,cuts=[],wires=[],replay,openPair=null,sourceTag='';
  let committed,external=null,fileCheck=null,fileChange=null,change=null;
  const titles={fork:'双支路换脚',eco:'自动识别网表改版',branch:'指示灯改接',loop:'背面有旁路',locked:'断点受限',swap:'排针换脚',real:'RA6E2 · 指示灯改接'};
  function tab(id){
    if(id!=='planTab')clearStep();
    for(const b of tabs){
      const on=b.id===id;
      b.setAttribute('aria-selected',String(on));$(b.getAttribute('aria-controls')).hidden=!on;
    }
  }
  tabs.forEach((b,i)=>{
    b.onclick=()=>tab(b.id);
    b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      const j=(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
      tabs[j].focus();tabs[j].click();
    };
  });
  const settings=$('settings');
  const ids=['from','to','type','limit','margin','block','keep'];
  const capture=()=>Object.fromEntries(ids.map(id=>[id,$(id).value]));
  const put=values=>{for(const id of ids)$(id).value=values[id];updateLabel()};
  function defaults(){
    const k=scenario.value;
    if(collection.has(k)){
      const r=collection.get(k).request;
      return {from:change?.from||r.from,to:change?.to||r.to,type:r.mode,limit:String(r.maxCuts),margin:'3',keep:'',block:''};
    }
    const pins=[...board.pins.values()];
    const avail=pins.filter(p=>!board.excluded.has(p.net)&&pins.some(other=>p!==other&&other.net===p.net));
    const first=k==='file'?avail[0]?.pin||pins[0].pin:k==='swap'?'J2.2':'R4.2';
    const other=k==='file'?avail.find(p=>p.net!==board.pins.get(first).net)?.pin||pins.at(-1).pin:k==='real'?'H2.17':'J2.3';
    return {from:change?.from||first,to:change?.to||other,type:change?.mode||(k==='swap'||k==='fork'?'swap':'move'),limit:k==='fork'?'4':k==='locked'?'1':'2',margin:'3',keep:'',block:''};
  }
  function load(){
    const k=scenario.value;
    const loaded=collection.get(k);
    board=loaded?BoardFile.parse(loaded.pcb,loaded.index):k==='real'?BoardFile.parse(official.pcb,official.index):k==='file'?fileBoard:BoardFile.parse(Lab(k==='eco'?'branch':k));
    board.teaching=!loaded&&k!=='file'&&k!=='real';
    external=loaded?Audit.verify(board,loaded):k==='file'?fileCheck:k==='eco'?Audit.verify(board,{enet:ExampleIntent()}):null;
    if(external)Audit.requireMatch(external);
    change=loaded?.target?Audit.infer(board,loaded.target):k==='file'?fileChange:k==='eco'?Audit.infer(board,ExampleIntent('swap')):null;
    const sorted=[...board.pins.values()].sort((a,b)=>a.pin.localeCompare(b.pin,'en',{numeric:true}));
    const opts=sorted.map(p=>'<option value="'+esc(p.pin)+'">'+esc(p.pin+'  ·  '+p.net)+(board.excluded.has(p.net)?' ⚠':'')+'</option>').join('');
    $('from').innerHTML=$('to').innerHTML=opts;put(defaults());
    $('projectName').textContent=loaded?.title||(k==='file'?board.name:titles[k]);
    sourceTag=loaded?'公开工程 · 假设改版':k==='file'?'本地工程':k==='real'?'官方示例':'教学电路';
    $('source').textContent=sourceTag+'   /   '+(loaded?loaded.repo.split('/')[1]:k==='file'||k==='real'?board.name:'TM–16');
    $('boardInfo').textContent=board.parts+' 个器件　·　'+board.nets.size+' 个网络　·　'+board.pins.size+' 个联网焊盘';
    Drawing.all();calculate();
  }
  function updateLabel(){$('toLabel').firstElementChild.textContent=$('type').value==='swap'?'与此焊盘互换':'接入此焊盘所在网络'}
  function edit(which){
    put(committed);settings.showModal();
    if(which)$(which).focus();
  }
  $('type').onchange=updateLabel;$('edit').onclick=()=>edit();
  $('setup').onsubmit=e=>{e.preventDefault();settings.close();calculate()};
  $('reset').onclick=()=>put(defaults());
  $('pcb').addEventListener('choosepad',e=>{
    const {pin,end}=e.detail;edit();$(end).value=pin;$(end==='from'?'to':'from').focus();
  });
  const revisions=[],popup=$('stepPopup');
  function revise(field,token){
    revisions.push({...committed});
    put({...committed,[field]:[...list(committed[field]),token].join(',')});
    calculate(true);
    if(matchMedia('(max-width:850px)').matches)$('proof').scrollIntoView({block:'center'});
  }
  $('undo').onclick=()=>{
    if(!revisions.length)return;
    put(revisions.pop());calculate(true);
  };
  function clearStep(){
    popup.hidden=true;
    for(const btn of $('steps').querySelectorAll('[aria-expanded=true]'))btn.setAttribute('aria-expanded','false');
  }
  $('pcb').addEventListener('pointerdown',clearStep);
  $('pcb').addEventListener('clearpath',clearStep);
  for(const id of ['fit','zoom','layer'])$(id).addEventListener('click',clearStep);
  function calculate(revising=false){
    if(!revising)revisions.length=0;
    clearStep();committed=capture();
    $('revisions').hidden=!revisions.length;
    const edits=[];
    if(committed.keep)edits.push('保留 '+list(committed.keep).length+' 段走线');
    if(committed.block)edits.push('禁接 '+list(committed.block).length+' 个焊盘');
    $('changes').textContent=edits.join(' · ');
    const {from,to,type,limit,margin,block,keep}=committed;
    const a=board.pins.get(from),b=board.pins.get(to),swap=type==='swap';
    const inferred=change&&change.from===from&&change.to===to&&change.mode===type;
    const req={mode:type,from,to,keep:list(keep),noSolder:list(block),maxCuts:Number(limit),margin:Number(margin)};
    if(inferred)req.differences=change.differences;
    const led=!collection.has(scenario.value)&&scenario.value!=='file'&&from==='R4.2'&&!swap;
    $('headline').textContent=inferred?(swap?'网表改版 · 互换两脚':'网表改版 · 单脚改接'):swap?'互换两个焊盘':led?'把指示灯改接到 '+b.net:'将 '+from+' 改接到 '+b.net;
    $('subtitle').textContent=swap?'仅交换这两个焊盘，其余连接保持原样。':'仅移动 '+from+'，保留其余焊盘的连接。';
    function end(p,which,c){
      return '<button data-end="'+which+'" style="--tone:'+c+'" title="更换焊盘"><b>'+esc(p.pin)+'</b><small>'+esc(p.net)+'</small>'+Icon('down')+'</button>';
    }
    $('pairBar').innerHTML=end(a,'from','var(--a)')+Icon(swap?'swap':'arrow')+end(b,'to','var(--b)');
    $('pairBar').onclick=e=>{const el=e.target.closest('button');if(el)edit(el.dataset.end)};
    tab('planTab');$('trace').hidden=true;openPair=null;replay=null;
    $('dataLink').textContent='';$('pairTotal').textContent='';Drawing.all();
    try{
      result=Rescue.plan(board,req);report=Rescue.report(result);
      chosen=result.solutions[0];
      if(chosen){
        chosen.cuts.forEach((op,i)=>op.step=i+1);
        chosen.wires.forEach((op,i)=>op.step=i+1);
        show('after',true);
      }else empty(result.reason);
    }catch(e){
      result=null;report={status:'REFUSED',reason:e.message,request:req,board:board.name,best:null};empty(e.message);
    }
    const messages=[];
    if(external?.results.length){
      report.crossCheck=external;
      for(const c of external.results){
        const kind=c.type==='enet'?'原版网表':'飞针文件';
        const suffix=c.aliases?.length?' · '+c.aliases.length+' 组改名':'';
        const summary=Icon('pass')+kind+'匹配 '+c.matched+' / '+c.pads+' 个焊盘'+suffix;
        if(!suffix)messages.push('<div class="stamp">'+summary+'</div>');
        else messages.push('<details><summary class="stamp">'+summary+Icon('down')+'</summary>'+
          c.aliases.map(a=>'<p>'+esc(a.pcb+' ↔ '+a.probe)+'</p>').join('')+'</details>');
      }
    }
    if(change){
      if(inferred)messages.push(...change.differences.map(d=>'<p>'+esc(d.pin+'　'+d.pcb+' → '+d.enet)+'</p>'));
      else messages.push('<p class="bad">手动设置已偏离新版网表。恢复默认可回到识别结果。</p>');
      report.targetNetlist={applied:!!inferred,differences:change.differences};
    }
    $('dataLink').innerHTML=messages.join('');
    document.querySelector('aside').scrollTop=0;
  }
  function empty(reason){
    chosen=null;cuts=[];wires=[];
    for(const b of modes){b.disabled=true;b.classList.remove('active');b.setAttribute('aria-pressed','false')}
    $('proof').className='warn';
    $('proof').innerHTML='<div class="status"><div><strong>'+Icon('warn')+'未给出方案</strong><p>'+esc(reason)+'</p><button class="link" id="change">调整条件 '+Icon('right')+'</button></div></div>';
    $('change').onclick=()=>edit('limit');
    const required=result?.certificate.minimum;
    const relax=required!=null&&required>+committed.limit&&required<=4;
    $('steps').innerHTML='<p style="margin:12px 0">请确认原板布线、目标焊盘及可用端点。未找到方案仅对当前候选集有效。</p>'+
      (relax?'<button id="relax">最多允许 '+required+' 个断点并重算</button>':'');
    if(relax)$('relax').onclick=()=>{put({...committed,limit:String(required)});calculate(true)};
    $('checks').textContent='没有经复核的操作方案。';$('method').textContent='';
    $('diagnose').hidden=true;$('whyTab').disabled=true;
    const blocked=result?.certificate.reconnectionExample;
    const describe=p=>p.pin+' · '+['','顶层','底层','通孔'][p.layer]+(p.excluded==='locked'?' · 已锁定':p.excluded?' · 已禁接':'');
    const example=blocked?'<details class="bound" open><summary>'+Icon('warn')+'为什么接不回去？'+Icon('down')+'</summary>'+
      '<p>以断开 '+esc(blocked.cuts.join('、'))+' 为例。用尽允许的同面跨接后，下面两组仍然分离。</p>'+
      blocked.sides.map((side,i)=>'<div><b>第 '+(i+1)+' 组</b>'+side.map(p=>'<small>'+esc(describe(p))+'</small>').join('')+'</div>').join('')+'</details>':'';
    $('note').innerHTML=example+certificate()+'<p>'+esc(board.warnings.join('。'))+'</p>';
    Drawing.draw(board,result?.t,result?Rescue.connect(result.t,[],[]):null,[],[],true);
  }
  function diagnose(){
    const d=chosen.diagnostics;
    $('diagnose').hidden=false;
    $('observations').innerHTML='';$('verdict').textContent='';
    $('diagActions').hidden=$('readings').hidden=!d.available;
    $('diagCount').textContent=d.available?d.masks+' 种操作组合 · '+d.distinct+' 种通断状态':'未生成';
    $('diagHelp').textContent=d.available?'最少核对 '+d.checks.length+' 对焊盘可区分这些通断状态。':d.reason;
    if(!d.available){delete report.observation;return}
    $('observations').innerHTML=d.checks.map(p=>'<label><span>'+esc(p.a)+' ↔ '+esc(p.b)+'　'+(p.want?'应通':'应断')+'</span><select><option value="?">未知</option><option value="1">通</option><option value="0">断</option></select></label>').join('');
    const values=[...$('observations').querySelectorAll('select')];
    const verdict=$('verdict'),readings=$('readings');
    readings.open=d.checks.length<=2;
    let done={},source='simulated';
    function answer(){
      const code=values.map(el=>el.value).join(''),{possible,next}=Probes.narrow(d,code,done);
      const known=Object.entries(done);
      const count=possible.length;
      const origin=source==='simulated'?'模拟读数':'手动读数';
      $('readTitle').textContent=origin+'　'+code.replaceAll('?','').length+' / '+d.checks.length+' 对';
      const summary=!count?'没有相符组合':count===1?possible[0].length?'唯一相符 · 漏 '+possible[0].join('、'):'全部完成':count+' 种相符组合';
      let content='<strong>'+esc(summary)+'</strong>';
      if(!count)content+='<p>请核对读数和步骤记录，也可能存在模型以外的故障。</p>';
      if(count===1)content+='<p>'+(known.length?'结合读数和步骤记录后只剩这一种。':'在本方案的漏步假设内，当前读数只有这一种解释。')+'</p>';
      if(next){
        const step=next.kind==='step',q=step?null:d.checks[next.key];
        const prompt=step?'通断结果相同。请查步骤记录，'+next.key+' 做了吗？':'先核对 '+q.a+' 和 '+q.b+' 的通断。';
        content+='<p>'+esc(prompt)+'</p><div class="choices">'+[true,false].map(v=>
          '<button data-answer="'+(+v)+'">'+(step?(v?'已做':'漏做'):(v?'通':'断'))+'<small>剩 '+(v?next.yes:next.no)+' 种</small></button>').join('')+'</div>';
      }
      if(known.length)content+='<div class="confirmed">'+known.map(([k,v])=>'<button title="移除此项确认" data-revoke="'+esc(k)+'">'+esc(k)+(v?' 已做':' 漏做')+Icon('x')+'</button>').join('')+'</div>';
      if(count>1)content+='<details class="possibilities"><summary>查看 '+count+' 种组合'+Icon('down')+'</summary><div>'+
        possible.map(m=>'<p>'+esc(m.length?'漏 '+m.join('、'):'全部完成')+'</p>').join('')+'</div></details>';
      verdict.innerHTML=content;
      verdict.onclick=e=>{
        const btn=e.target.closest('button');if(!btn)return;
        if(btn.dataset.revoke)delete done[btn.dataset.revoke];
        else if(next?.kind==='step')done[next.key]=btn.dataset.answer==='1';
        else if(next){values[next.key].value=btn.dataset.answer;source='manual'}
        answer();
        verdict.querySelector('button')?.focus({preventScroll:true});
      };
      report.observation={source,code,confirmedSteps:{...done},possibleOmissions:possible,nextQuestion:next};
    }
    function set(fill){
      done={};source=fill?'simulated':'manual';
      values.forEach((el,i)=>el.value=fill?String(+report.replay.pairs[d.checks[i].i].is):'?');
      answer();
    }
    $('observations').onchange=()=>{source='manual';answer()};
    $('autoFill').onclick=()=>set(true);$('clearChecks').onclick=()=>set(false);
    set(true);
  }
  function certificate(){
    const d=result?.certificate;
    if(!d||d.minimum==null)return '';
    return '<details class="bound"><summary>'+Icon('spark')+'为什么至少需要 '+d.minimum+' 个断点？'+Icon('down')+'</summary>'+
      '<p>在当前候选中，下列冲突路径不共用断点。每条都要断开至少一次。</p>'+
      d.paths.map((p,i)=>'<div><b>'+esc(p.from+' ↔ '+p.to)+'</b><small>'+esc(p.sites.join(' → '))+'</small></div>').join('')+
      '<p>切断 '+esc(d.oneCut.join('、'))+' 即可隔离两组。实际跨接还需满足同面和禁接限制。</p></details>';
  }
  function show(which,fit=false){
    clearStep();
    if(!chosen)return;
    if(which!=='custom'){
      const {cuts:c,wires:w}=chosen;
      cuts=which==='before'?[]:which==='cut'?c.slice(1):[...c];
      wires=which==='before'?[]:which==='wire'?w.slice(1):[...w];
    }
    openPair=null;$('trace').hidden=true;
    const {t}=result;
    let verified;
    try{verified=Rescue.verify(t,cuts,wires)}
    catch(e){
      report.replay={mode:which,ok:false,error:e.message};delete report.observation;
      empty('当前回放无法复核 · '+e.message);return;
    }
    const {vector,agree,checks}=verified;
    replay=vector;
    const fail=vector.pairs.filter(p=>!p.ok),n=vector.pairs.length,ok=!fail.length&&agree;
    const detail=fail[0];
    const why=!agree?'两种算法有分歧，停止采信。':ok?'全部焊盘对符合目标连接。':detail.a+' 和 '+detail.b+(detail.is?' 意外连通。':' 应通却断开。');
    for(const b of modes){b.disabled=false;b.classList.toggle('active',which===b.dataset.mode);b.setAttribute('aria-pressed',String(which===b.dataset.mode))}
    $('proof').className=ok?'':'warn';
    const score=n-fail.length;
    const dial='<div class="dial" aria-label="'+score+' / '+n+' 对符合"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="#353f45" stroke-width="4"/><circle cx="32" cy="32" r="28" fill="none" pathLength="100" stroke="currentColor" stroke-width="4" stroke-dasharray="'+score/n*100+' 100" stroke-linecap="round"/></svg><b>'+score+'</b><small>/ '+n+' 对</small></div>';
    $('proof').innerHTML='<div class="status">'+dial+'<div><strong>'+Icon(ok?'pass':'warn')+(ok?'连接复核通过':!agree?'需人工复核':which==='before'?'原板 · 尚未改接':fail.length+' 对连接不符')+'</strong><p>'+esc(why)+'</p>'+
      (detail?'<button class="link" id="inspect">查看'+(detail.is?'误连路径':'断开位置')+Icon('right')+'</button>':'')+'</div></div>';
    if(detail)$('inspect').onclick=()=>{tab('checkTab');inspect(vector.pairs.indexOf(detail))};
    function item(op,index,wire){
      const on=(wire?wires:cuts).includes(op);
      const head=wire?op.a+' ↔ '+op.b:op.id;
      const body=wire?'直线跨度 '+op.span.toFixed(2)+' mm'+(op.fine?' · 含窄焊盘':''):'('+op.c.map(x=>x.toFixed(1)).join(', ')+') mil';
      const k=(wire?'W':'×')+(index+1);
      return '<div class="step '+(on?'':'off')+'" data-index="'+index+'" data-wire="'+(+wire)+'"><span class="mark" style="color:var(--'+(wire?'wire':'bad')+')">'+k+'</span>'+
        '<button class="stepMain" aria-controls="stepPopup" aria-expanded="false" title="定位或设置限制 · '+esc(head)+'"><b>'+(wire?'跨接':'断开')+' &nbsp;<code>'+esc(head)+'</code></b><small>'+(op.l===1?'顶层':'底层')+' · '+esc(body)+'</small></button>'+
        '<button class="toggle" role="switch" aria-checked="'+on+'" title="'+(on?'跳过此步':'恢复此步')+'" aria-label="'+(on?'跳过':'恢复')+esc(head)+'"></button></div>';
    }
    $('steps').innerHTML=chosen.cuts.map((v,i)=>item(v,i,false)).join('')+chosen.wires.map((v,i)=>item(v,i,true)).join('');
    $('note').innerHTML='<div class="stamp">'+Icon(agree?'pass':'warn')+(agree?'矢量与两种栅格结果一致':'矢量和栅格结果不同')+'</div>'+
      '<p>'+result.stats.sites+' 个候选点 · '+result.stats.tried+' 组几何回放 · '+result.solutions.length+' 组矢量可行解</p>'+certificate()+
      '<p>点步骤定位或加限制，关闭开关模拟遗漏。</p>'+
      (board.warnings.length?'<p>未模拟相邻铺铜与装配空间。</p>':'');
    $('pairTotal').textContent=n;
    $('method').textContent='点选任一对，查看导通路径或两侧铜岛。';
    $('checks').innerHTML=vector.pairs.map((p,i)=>({...p,i})).sort((a,b)=>a.ok-b.ok).map(p=>'<button data-pair="'+p.i+'" class="pair '+(p.ok?'':'bad')+'" aria-pressed="false"><code>'+esc(p.a)+' ↔ '+esc(p.b)+'</code><small>'+(p.ok?'✓ ':'× ')+(p.want?'应通':'应断')+' · '+(p.is?'已通':'已断')+'</small></button>').join('');
    Drawing.draw(board,t,vector,cuts,wires,fit);
    delete report.evidence;
    report.replay={mode:which,enabledCuts:cuts.map(c=>c.id),enabledWires:wires,agree,checks,ok,pairs:vector.pairs};
    $('whyTab').disabled=!agree;$('diagnose').hidden=!agree;
    if(agree)diagnose();else{delete report.observation;tab('planTab')}
  }
  function inspect(i){
    clearStep();
    const p=replay.pairs[i];
    if(openPair===i){clearTrace();return}
    const r=Evidence.inspect(replay,wires,p.a,p.b);
    report.evidence=r;openPair=i;
    const path=r.path?.map(x=>x.kind==='JUMPER'?'W'+wires[x.wire].step:x.pin||x.id).join(' → ');
    const text=r.connected?'导通路径 · '+p.a+' ↔ '+p.b:'铜岛分离 · '+p.a+' / '+p.b;
    const detail=path||r.sides.map(s=>s.filter(x=>x.pin).map(x=>x.pin).join('、')).join('　　 / 　　');
    $('trace').hidden=false;
    $('trace').innerHTML='<div class="row"><strong>'+esc(text)+'</strong><button class="icon" aria-label="取消追踪">'+Icon('x')+'</button></div><p>'+esc(detail)+'</p>';
    $('trace').querySelector('button').onclick=clearTrace;
    for(const b of $('checks').children)b.setAttribute('aria-pressed',String(+b.dataset.pair===i));
    Drawing.all();Drawing.draw(board,result.t,replay,cuts,wires,true,r);
    if(matchMedia('(max-width:850px)').matches)$('stage').scrollIntoView({block:'center'});
  }
  function clearTrace(){
    if(openPair==null)return;
    openPair=null;delete report.evidence;$('trace').hidden=true;
    for(const b of $('checks').children)b.setAttribute('aria-pressed','false');
    Drawing.draw(board,result.t,replay,cuts,wires,false);
  }
  $('pcb').addEventListener('clearpath',clearTrace);
  $('checks').onclick=e=>{const b=e.target.closest('button');if(b)inspect(+b.dataset.pair)};
  $('steps').onclick=e=>{
    const el=e.target.closest('button'),row=el?.closest('.step');if(!row||!chosen)return;
    const isW=+row.dataset.wire,arr=isW?wires:cuts,op=(isW?chosen.wires:chosen.cuts)[+row.dataset.index];
    if(el.classList.contains('stepMain')){
      if(el.getAttribute('aria-expanded')==='true'){clearStep();Drawing.reset();return}
      clearStep();clearTrace();Drawing.all();Drawing.draw(board,result.t,replay,cuts,wires,false);
      Drawing.locate(op,isW,chosen.cuts);
      const name=isW?'W'+op.step+' · '+op.a+' ↔ '+op.b:'×'+op.step+' · '+op.net+' / '+op.id;
      const detail=(op.l===1?'顶层':'底层')+' · '+(isW?'直线跨度 '+op.span.toFixed(2)+' mm':'候选净空 '+op.clearance.toFixed(2)+' mil');
      const actions=isW?['禁接 '+op.a,'禁接 '+op.b]:['保留这段走线并重算'];
      popup.innerHTML='<div class="row"><strong>'+esc(name)+'</strong><button class="icon" aria-label="关闭步骤详情">'+Icon('x')+'</button></div>'+
        '<p>'+esc(detail)+(arr.includes(op)?'':' · 当前已跳过')+'</p>'+
        '<div class="pinActions">'+actions.map((label,i)=>'<button data-choice="'+i+'">'+esc(label)+'</button>').join('')+'</div>';
      popup.hidden=false;el.setAttribute('aria-expanded','true');
      popup.onclick=e=>{
        const btn=e.target.closest('button');if(!btn)return;
        if(btn.classList.contains('icon')){clearStep();Drawing.reset();return}
        revise(isW?'block':'keep',isW?[op.a,op.b][+btn.dataset.choice]:op.id);
      };
      if(matchMedia('(max-width:850px)').matches)$('stage').scrollIntoView({block:'center'});
      return;
    }
    const j=arr.indexOf(op);if(j===-1)arr.push(op);else arr.splice(j,1);
    cuts.sort((a,b)=>chosen.cuts.indexOf(a)-chosen.cuts.indexOf(b));
    wires.sort((a,b)=>chosen.wires.indexOf(a)-chosen.wires.indexOf(b));
    show('custom');
  };
  modes.forEach(b=>b.onclick=()=>show(b.dataset.mode));
  scenario.onchange=load;
  $('help').onclick=()=>$('guide').showModal();
  document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const kinds=[['.epcb2','PCB 源文件 · 必选'],['.eprj3','工程索引 · 可选'],['.enet','原版网表 · 可选'],['.enet','新版网表 · 可选'],['.json','原版飞针表 · 可选']];
  $('files').innerHTML=kinds.map(([ext,label],i)=>'<label>'+label+' '+ext+'<input type="file" id="pick'+i+'" accept="'+ext+'"></label>').join('');
  const importer=$('importer');
  $('open').onclick=()=>{
    $('fileError').textContent='';
    kinds.forEach((_,i)=>$('pick'+i).value='');
    importer.showModal();
  };
  async function read(files){
    const text=[];
    for(const [i,f] of files.entries()){
      if(!f)continue;
      if(f.size>48000000)throw Error('单文件上限为 48 MB');
      if(!f.name.toLowerCase().endsWith(kinds[i][0]))throw Error(kinds[i][1]+' 的文件类型应为 '+kinds[i][0]);
      text[i]=await f.text();
    }
    const [pcb,idx,enet,target,probeData]=text;
    if(!pcb)throw Error('请先提供一张 pcb/*.epcb2。');
    if(idx!==undefined&&!idx.trim())throw Error('工程索引为空');
    const b=BoardFile.parse(pcb,idx);
    const audit=Audit.verify(b,{enet,probeData});
    Audit.requireMatch(audit);
    const diff=target===undefined?null:Audit.infer(b,target);
    fileBoard=b;fileCheck=audit;fileChange=diff;
    if(!scenario.querySelector('option[value=file]'))scenario.add(new Option('本地工程','file'));
    scenario.value='file';importer.close();load();if(!diff)edit('from');
  }
  async function attempt(files){
    $('importGo').disabled=true;
    try{await read(files)}
    catch(e){
      $('fileError').textContent='导入停止 · '+e.message;
      if(!importer.open)importer.showModal();
    }finally{$('importGo').disabled=false}
  }
  $('importGo').onclick=()=>attempt(kinds.map((_,i)=>$('pick'+i).files[0]));
  document.addEventListener('dragover',e=>{e.preventDefault();$('ghost').hidden=false});
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('ghost').hidden=true});
  document.addEventListener('drop',e=>{
    e.preventDefault();$('ghost').hidden=true;
    if(document.querySelector('dialog[open]'))return;
    const files=[];
    for(const f of e.dataTransfer.files){
      const i=kinds.findIndex(([ext])=>f.name.toLowerCase().endsWith(ext));
      if(i===2||i===-1||files[i]){
        $('open').click();$('fileError').textContent='请在此分别指定原版与新版网表，避免混用。';return;
      }
      files[i]=f;
    }
    attempt(files);
  });
  const download=(data,type,ext)=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));
    a.download='TraceMend-'+String(board.name).replace(/[^a-zA-Z0-9_.一-龥-]/g,'_')+'.'+ext;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);$('exporter').close();
  };
  $('save').onclick=()=>{
    $('exportDetail').textContent=sourceTag+' · '+board.name+' · '+(report.replay?.ok?'符合目标':report.replay?'当前状态需复核':'尚无方案');
    $('exporter').showModal();
  };
  $('json').onclick=()=>download(JSON.stringify(report,null,2),'application/json','json');
  $('svgOut').onclick=()=>download(Drawing.snapshot(),'image/svg+xml','svg');
  function sheet(){
    const r=report.replay,rows=r?.pairs||[];
    const items=cuts.map(c=>'断开 '+c.id+' · '+(c.l===1?'顶':'底')+'层 ('+c.c.map(x=>x.toFixed(2)).join(', ')+') mil').concat(
      wires.map(w=>'跨接 '+w.a+' ↔ '+w.b+' · 直线跨度 '+w.span.toFixed(2)+' mm'+(w.fine?' · 含窄焊盘':'')));
    const title=report.status!=='MODEL_MATCH'?'未给出方案':r?.ok?'连接符合目标':'当前状态需复核';
    const description=r?.error||report.reason||('符合目标 '+rows.filter(p=>p.ok).length+' / '+rows.length+' 对'+(r?.agree?' · 通过三组计算复核':' · 算法结论有分歧'));
    const head='TraceMend　改接复核单 · '+title;
    $('sheet').innerHTML='<h1>'+esc(head)+'</h1><p>'+esc(sourceTag+' · '+board.name+'　'+$('headline').textContent+'　'+$('layerName').textContent)+'</p>'+
      '<p>'+esc(description)+'</p><p>'+esc($('dataLink').innerText)+'</p>'+Drawing.snapshot()+'<h2>当前启用的步骤</h2>'+
      (items.length?items.map(x=>'<p>'+esc(x)+'</p>').join(''):'<p>未启用改接步骤。</p>')+
      (rows.length?'<h2>焊盘关系</h2><table><tr><th>焊盘 A</th><th>焊盘 B</th><th>目标</th><th>推演</th><th>结论</th></tr>'+
        [...rows].sort((a,b)=>a.ok-b.ok).map(p=>'<tr><td>'+esc(p.a)+'</td><td>'+esc(p.b)+'</td><td>'+(p.want?'通':'断')+'</td><td>'+(p.is?'通':'断')+'</td><td>'+(p.ok?'符合':'不符')+'</td></tr>').join('')+'</table>':'')+
      '<h2>适用边界</h2><p>顶视投影，仅计算所选网络的理想铜路。未验证相邻覆铜、阻焊、装配、电气与工艺条件。不可按图直接操作。</p>';
  }
  $('print').onclick=()=>{$('exporter').close();sheet();window.print()};
  window.addEventListener('beforeprint',sheet);
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    if(['1','2','3','4'].includes(e.key))modes[+e.key-1].click();
    if(e.key==='0'){clearStep();Drawing.reset()}
    if(e.key.toLowerCase()==='f')$('expand').click();
    if(e.key==='?')$('help').click();
    if(e.key==='Escape'){
      if(!popup.hidden){clearStep();Drawing.reset()}
      else if(!$('pinPopup').hidden)Drawing.closePin();
      else if(openPair!=null)clearTrace();
      else document.body.classList.remove('focus');
    }
  });
  if(official)scenario.value='real';
  if(collection.size)scenario.value='case-irDock';
  load();
})();
