(() => {
  'use strict';
  const sphere=window.DRCSphere;
  const {ExploreController,chooseTarget,targetAt,edgePan,FULL_THROW}=window.DRCHandInput||{};
  if(!sphere||!ExploreController||window.DRCLeap)return;
  const config=window.DRCLeapConfig||{},input=new ExploreController();
  const dock=document.createElement('aside');dock.className='leap-dock';dock.setAttribute('aria-label','首页馆藏手势控制');
  dock.innerHTML=[
    '<div class="leap-heading"><strong>Leap 2 · 馆藏探索</strong><span class="leap-status" role="status">未连接</span></div>',
    '<div class="leap-actions"><button data-leap="connect">连接设备</button><button data-leap="demo">模拟体验</button><button data-leap="reset">回到球体</button></div>',
    '<label class="leap-sensitivity">旋转灵敏度 <input aria-label="手势灵敏度" type="range" min=".4" max="2.5" step=".1" value="1"></label>',
    '<div class="leap-directions"><label><input type="checkbox" data-flip="x">左右反向</label><label><input type="checkbox" data-flip="y">上下反向</label></div>',
    '<div class="leap-mount" hidden><select aria-label="上下控制方向"><option value="desk">平放 · 抬高放低</option><option value="front">朝向人 · 沿屏幕上下</option><option value="custom" hidden>按手势校准</option></select><button data-leap="calibrate">校准上下</button></div>',
    '<div class="leap-guide" hidden><span role="status"></span><progress max="1" value="0" aria-label="手掌停稳进度"></progress></div>',
    '<div class="leap-steering" hidden><span class="leap-axis" aria-hidden="true"><i></i></span><span class="leap-readout"></span><button data-leap="center" disabled>设为中心</button></div>',
    '<p class="leap-help">张手偏移持续转球，越远越快，回中停转<br>握拳展开当前分类，移动放大镜<br>食指打开高亮资料 · 握拳返回<br>张手恢复球体</p>',
    '<div class="leap-demo" hidden><div class="leap-pad">在这里移动鼠标，模拟手掌平移</div>',
    '<div class="leap-actions"><button data-pose="open" aria-pressed="true">五指张开</button><button data-pose="fist" aria-pressed="false">握拳</button><button data-pose="index" aria-pressed="false">伸出食指</button></div></div>'
  ].join('');document.body.append(dock);
  const status=dock.querySelector('.leap-status'),connectButton=dock.querySelector('[data-leap="connect"]'),demoButton=dock.querySelector('[data-leap="demo"]');
  const fallback=document.createElement('a');
  fallback.href='http://127.0.0.1:8766/';
  fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.hidden=true;
  fallback.textContent='打开本地演示';
  if(config.status)dock.append(fallback);
  const demoPanel=dock.querySelector('.leap-demo'),pad=dock.querySelector('.leap-pad'),sensitivity=dock.querySelector('input[type="range"]');
  const steering=dock.querySelector('.leap-steering'),dot=steering.querySelector('i'),readout=steering.querySelector('.leap-readout'),centerButton=steering.querySelector('button');
  const mount=dock.querySelector('.leap-mount'),axisChoice=mount.querySelector('select'),calibrate=mount.querySelector('button');
  const guide=dock.querySelector('.leap-guide'),prompt=guide.querySelector('span'),meter=guide.querySelector('progress');
  const flipX=dock.querySelector('[data-flip="x"]'),flipY=dock.querySelector('[data-flip="y"]');
  const axisKey='drc.leap.vertical.v1',axes={desk:[1,0],front:[0,-1]};
  try{
    const saved=JSON.parse(localStorage.getItem(axisKey));
    if(saved&&['desk','front','custom'].includes(saved.mode)){
      if(input.setUpAxis(saved.custom)){
        axes.custom=input.upAxis.slice();axisChoice.querySelector('[value="custom"]').hidden=false;
      }
      if(input.setUpAxis(axes[saved.mode]))axisChoice.value=saved.mode;
    }
  }catch{/* Storage may be unavailable in an embedded preview. */}
  function saveAxis(){
    try{localStorage.setItem(axisKey,JSON.stringify({mode:axisChoice.value,custom:axes.custom}));}catch{}
  }
  const guideText={center:'1/4　张开手掌，在中间停稳',up:'2/4　向上移约 6 厘米，停稳',
    down:'3/4　移到中心下方约 6 厘米，停稳',return:'4/4　回到中间停稳，完成校准'};
  const signed=(pair)=>[flipX.checked?-pair[0]:pair[0],flipY.checked?-pair[1]:pair[1]];
  const reticle=document.createElement('div');reticle.className='leap-reticle';reticle.hidden=true;reticle.setAttribute('aria-hidden','true');
  const targetLabel=document.createElement('div');targetLabel.className='leap-target';targetLabel.hidden=true;
  const lens=document.createElement('div');lens.className='leap-lens';lens.hidden=true;lens.setAttribute('aria-hidden','true');lens.inert=true;
  const lensScene=document.createElement('div');lensScene.className='leap-lens-scene';lens.append(lensScene);
  document.body.append(reticle,targetLabel,lens);
  const originals=Array.from(document.querySelectorAll('#field > .tile')),copies=new Map();
  let lensCategory=null;
  let transport=null,probe=null,wantConnection=false,retryTimer=null,retries=0,connection='disconnected',simulation=false;
  let lastReceived=0,lastFrameId=null,lastNewFrame=0,streamActive=false,output={present:false,armed:false,gesture:'unknown',cursor:[.5,.5]};
  let message='未连接',errorMessage='',lastAction=null,feedback='',feedbackUntil=0,target=null,focusId=null;
  let demoPose='open',demoPosition=[0,260,0],manualDemoUntil=0;
  let lastRender=performance.now(),frameCount=0,fps=0,fpsStart=performance.now(),lastTelemetry=0,posting=false;
  let appliedRates=[0,0],lossRates=[0,0],lossAt=null,previousPresent=false,panRate=[0,0];

  function active(){return simulation||wantConnection&&streamActive;}
  function view(){return sphere.viewport?sphere.viewport():{left:0,top:0,width:innerWidth,height:innerHeight};}
  function context(){
    const state=sphere.getState();
    return {mode:state.mode,ready:state.ready,enabled:active()&&state.visible&&!state.searchOpen&&!document.hidden};
  }
  function live(now){return simulation||connection==='connected'&&streamActive&&now-lastReceived<=150;}
  function setMessage(value){message=value;if(status.textContent!==value)status.textContent=value;}
  function clearInput(){
    input.reset(true);output={present:false,armed:false,gesture:'unknown',cursor:input.cursor.slice()};
    appliedRates=[0,0];lossRates=[0,0];lossAt=null;previousPresent=false;panRate=[0,0];
    sphere.setHandPresent(false);sphere.focus(null);sphere.freezePan();target=null;focusId=null;lens.hidden=true;
  }
  function chosenAt(state,cursor){
    const v=view(),targets=sphere.targets();
    return state.mode==='sphere'?chooseTarget(targets,v.width,v.height,target?.id):
      targetAt(targets,cursor[0]*v.width,cursor[1]*v.height,Math.min(100,Math.min(v.width,v.height)*.14),target?.id);
  }
  function execute(action,now){
    const state=sphere.getState();if(!state.ready)return;
    const chosen=chosenAt(state,output.cursor||input.cursor);
    let applied=false,label='';
    if(action.type==='enter-category'&&state.mode==='sphere'){
      applied=Boolean(chosen&&sphere.confirm(chosen.id));label=chosen?'已展开 '+chosen.title+' 所属分类':'中心没有可展开的资料';
    }else if(action.type==='open-detail'&&state.mode==='category'){
      applied=Boolean(chosen&&sphere.confirm(chosen.id));label=chosen?'已打开 '+chosen.title:'把放大镜中心移到一本资料上，再握拳伸食指';
    }else if(action.type==='return-plane'&&state.mode==='detail'){
      applied=sphere.back();label='已返回，保留原来的浏览位置';
    }else if(action.type==='return-sphere'&&(state.mode==='category'||state.mode==='detail')){
      sphere.freezePan();applied=sphere.back();
      if(sphere.getState().mode==='category')applied=sphere.back()||applied;
      label='已恢复球体';
    }
    feedback=label;feedbackUntil=now+1300;
    if(applied){
      appliedRates=[0,0];sphere.focus(null);target=null;focusId=null;
      lastAction={...action,target:chosen?.title||null,at:Date.now()};
      window.dispatchEvent(new CustomEvent('drc:hand-action',{detail:{...action,source:simulation?'simulation':'leap2'}}));
    }
  }
  function accept(frame,now=performance.now()){
    lastReceived=now;errorMessage=typeof frame.error==='string'?frame.error:'';
    if(frame.trackingActive===false){
      if(streamActive)clearInput();
      streamActive=false;lastFrameId=null;return;
    }
    streamActive=true;
    if(frame.id!==undefined){
      if(frame.id!==lastFrameId){lastFrameId=frame.id;lastNewFrame=now;}
      else if(now-lastNewFrame>200){streamActive=false;clearInput();errorMessage='数据帧已停止更新';return;}
    }
    output=input.update(frame,now,context());
    if(output.calibrated){
      axes.custom=input.upAxis.slice();
      axisChoice.querySelector('[value="custom"]').hidden=false;axisChoice.value='custom';
      flipY.checked=false;
      saveAxis();feedback='上下已校准 · 已居中';feedbackUntil=now+1700;
    }
    sphere.setHandPresent(output.present);
    for(const action of output.actions)execute(action,now);
  }
  function disconnect(){
    probe?.abort();probe=null;fallback.hidden=true;
    wantConnection=false;clearTimeout(retryTimer);retries=0;const old=transport;transport=null;old?.close();
    connection='disconnected';streamActive=false;connectButton.textContent='连接设备';clearInput();sphere.setGestureEnabled(false);errorMessage='';setMessage('未连接');
  }
  function retryConnection(){
    if(!wantConnection)return;
    if(config.status){
      fallback.hidden=false;
      if(retries>=3){
        disconnect();fallback.hidden=false;
        setMessage('请运行 start-leap.cmd，允许访问本地网络后重试');
        return;
      }
    }
    setMessage('本地服务未连接，正在重试');
    retryTimer=setTimeout(connect,Math.min(1000*2**retries++,5000));
  }
  async function connect(){
    if(transport||probe)return;
    if(simulation)stopDemo();
    wantConnection=true;clearTimeout(retryTimer);clearInput();errorMessage='';connection='connecting';connectButton.textContent='停用手势';setMessage('正在连接本地服务');
    if(config.status){
      const request=new AbortController();
      probe=request;
      const timeout=setTimeout(()=>request.abort(),12000);
      try{
        const response=await fetch(config.status,{cache:'no-store',credentials:'omit',redirect:'error',signal:request.signal});
        const data=response.ok&&await response.json();
        if(probe!==request)return;
        if(data.service!=='design-archive-leap'||data.version!==1||!data.device)throw Error('Unknown bridge');
        setMessage(data.device.tracking?'正在接收手势':'服务已连接，请检查设备和追踪软件');
      }catch{
        if(probe===request){connection='disconnected';retryConnection();}
        return;
      }finally{
        clearTimeout(timeout);
        if(probe===request)probe=null;
      }
    }
    const sse=Boolean(config.stream);let current;
    try{current=sse?new EventSource(config.stream):new WebSocket('ws://127.0.0.1:6437/v6.json');}
    catch{disconnect();setMessage('请先运行 start-leap.cmd');return;}
    transport=current;
    current.addEventListener('open',()=>{
      if(transport!==current)return;connection='connected';lastReceived=performance.now();lastFrameId=null;lastNewFrame=lastReceived;setMessage('已连接，等待手部');
    });
    current.addEventListener('message',event=>{
      if(transport!==current||simulation)return;
      try{
        const frame=JSON.parse(event.data);
        if(Array.isArray(frame.hands)){fallback.hidden=true;retries=0;accept(frame);}
      }catch{/* Incomplete packets expire through the same timeout. */}
    });
    const lost=()=>{
      if(transport!==current)return;transport=null;current.close();clearInput();streamActive=false;connection='disconnected';
      retryConnection();
    };
    current.addEventListener('error',lost);if(!sse)current.addEventListener('close',lost);
  }
  function startDemo(){
    disconnect();simulation=true;connection='simulation';demoPanel.hidden=false;demoButton.textContent='退出模拟';demoPose='open';demoPosition=[0,260,0];manualDemoUntil=0;
    for(const button of dock.querySelectorAll('[data-pose]'))button.setAttribute('aria-pressed',String(button.dataset.pose==='open'));
  }
  function stopDemo(){simulation=false;connection='disconnected';demoPanel.hidden=true;demoButton.textContent='模拟体验';clearInput();sphere.setGestureEnabled(false);setMessage('未连接');}
  function activity(){
    const state=sphere.getState();
    if(state.mode==='intro')return '等待入场动画结束';
    if(!state.visible||state.searchOpen)return '当前页面暂停手势';
    if(!state.ready)return '正在展开 / 恢复馆藏';
    if(errorMessage)return errorMessage;
    if(!streamActive&&!simulation)return '服务已连接，请检查设备和追踪软件';
    if(input.calibration)return '校准中 · 球体暂停';
    if(!output.present)return state.mode==='sphere'?'未检测到手，球体缓慢待机':'未检测到手，保留浏览位置';
    if(output.phase==='centering')return '张手停稳，正在设置中心';
    if(!output.armed)return '请自然张手或握拳，等待手型稳定';
    if(state.mode==='detail')return '握拳返回平面 · 张手返回球体';
    if(state.mode==='category')return Math.hypot(...panRate)>0?'靠近边缘，正在平移浏览':'握拳移动放大镜 · 食指打开资料';
    if(output.phase==='moving')return '持续旋转 · 回中停转';
    return output.phase==='stationary'?'已居中 · 球体静止':'等待手型稳定';
  }
  function showSteering(state,available){
    const hidden=!active()||state.mode!=='sphere'||!state.ready;
    mount.hidden=hidden||simulation;
    const calibration=input.calibration;
    axisChoice.disabled=Boolean(calibration);flipY.disabled=Boolean(calibration);
    calibrate.disabled=!available&&!calibration;
    const label=calibration?'取消校准':'校准上下';
    if(calibrate.textContent!==label)calibrate.textContent=label;
    guide.hidden=hidden||!calibration;
    if(calibration){
      const hint=output.candidate==='open'?guideText[calibration.step]:'请保持同一只手张开';
      if(prompt.textContent!==hint)prompt.textContent=hint;
      meter.value=calibration.progress;
    }
    steering.hidden=hidden||Boolean(calibration);
    if(steering.hidden)return;
    const offset=available&&output.offset&&signed(output.offset);
    centerButton.disabled=!offset;
    dot.hidden=!offset;
    let value='请张手停稳';
    if(offset){
      const distance=Math.hypot(...offset),scale=17/Math.max(FULL_THROW,distance);
      dot.style.transform='translate('+offset[0]*scale+'px,'+(-offset[1]*scale)+'px)';
      const speed=Math.hypot(...appliedRates)*180/Math.PI;
      const direction=['→','↗','↑','↖','←','↙','↓','↘'][(Math.round(Math.atan2(offset[1],offset[0])*4/Math.PI)+8)%8];
      value=output.phase==='stationary'?'中心区 · 0°/s':direction+' '+(distance/10).toFixed(1)+' cm · '+speed.toFixed(1)+'°/s';
    }
    if(readout.textContent!==value)readout.textContent=value;
  }
  axisChoice.addEventListener('change',()=>{
    if(!input.setUpAxis(axes[axisChoice.value]))return;
    flipY.checked=false;saveAxis();clearInput();
  });
  dock.addEventListener('pointerdown',event=>event.stopPropagation());
  dock.addEventListener('click',event=>{
    event.stopPropagation();const action=event.target.closest('[data-leap]')?.dataset.leap,pose=event.target.closest('[data-pose]')?.dataset.pose;
    if(action==='connect'){if(wantConnection)disconnect();else connect();}
    else if(action==='demo'){if(simulation)stopDemo();else startDemo();}
    else if(action==='reset'){sphere.reset();clearInput();}
    else if(action==='calibrate'&&!simulation&&context().ready){
      const cancel=Boolean(input.calibration);
      clearInput();
      if(!cancel)input.startCalibration();
      feedbackUntil=0;
    }
    else if(action==='center'&&live(performance.now())&&context().ready&&output.offset){
      input.resetCenter();
      Object.assign(output,{yawRate:0,pitchRate:0,offset:null,phase:'centering'});
      appliedRates=[0,0];feedbackUntil=0;
    }
    if(pose&&simulation){demoPose=pose;manualDemoUntil=0;for(const button of dock.querySelectorAll('[data-pose]'))button.setAttribute('aria-pressed',String(button.dataset.pose===pose));}
  });
  pad.addEventListener('pointermove',event=>{
    const r=pad.getBoundingClientRect();
    const height=(.5-(event.clientY-r.top)/r.height)*300;
    demoPosition=[((event.clientX-r.left)/r.width-.5)*360,260+height*input.upAxis[0],height*input.upAxis[1]];manualDemoUntil=0;
  });
  addEventListener('blur',clearInput);document.addEventListener('visibilitychange',clearInput);addEventListener('pagehide',disconnect);
  addEventListener('error',event=>{errorMessage=String(event.message||'页面错误').slice(0,180);});
  addEventListener('unhandledrejection',event=>{errorMessage=String(event.reason?.message||event.reason||'异步错误').slice(0,180);});

  function drawLens(cursor,state){
    const v=view(),radius=Math.min(108,v.width*.17,v.height*.17),scale=1.65,x=cursor[0]*v.width,y=cursor[1]*v.height;
    if(lensCategory!==state.category){lensScene.replaceChildren();copies.clear();lensCategory=state.category;}
    lens.hidden=false;lens.style.width=lens.style.height=radius*2+'px';lens.style.left=v.left+x-radius+'px';lens.style.top=v.top+y-radius+'px';
    lens.style.setProperty('--lens-scale',scale);lens.dataset.x=String(x);lens.dataset.y=String(y);
    lensScene.style.width=v.width+'px';lensScene.style.height=v.height+'px';lensScene.style.transform='translate('+(radius-x*scale)+'px,'+(radius-y*scale)+'px) scale('+scale+')';
    const visible=new Set();
    for(const item of sphere.targets()){
      const original=originals[item.id];if(!original)continue;visible.add(item.id);
      let copy=copies.get(item.id);
      if(!copy){copy=original.cloneNode(true);copy.removeAttribute('id');copy.removeAttribute('aria-label');copy.tabIndex=-1;copy.disabled=true;copy.setAttribute('aria-hidden','true');lensScene.append(copy);copies.set(item.id,copy);}
      if(copy.className!==original.className)copy.className=original.className;
      if(copy.style.cssText!==original.style.cssText)copy.style.cssText=original.style.cssText;
    }
    for(const [id,copy] of copies)if(!visible.has(id))copy.style.visibility='hidden';
  }
  function telemetry(now){
    if(!config.telemetry||posting||now-lastTelemetry<300)return;lastTelemetry=now;posting=true;
    const state=sphere.getState();
    fetch(config.telemetry,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      mode:state.mode,visible:state.visible,ready:state.ready,yaw:state.yaw,pitch:state.pitch,zoom:state.zoom,scrollX:state.scrollX,scrollY:state.scrollY,
      connection,simulation,handPresent:output.present,armed:output.armed,gesture:output.gesture,candidate:output.candidate,fps,message,error:errorMessage,lastAction,scope:'sphere-only',
      palm:output.palm||null,velocity:output.velocity||[0,0],cursor:output.cursor||input.cursor,yawRate:appliedRates[0],pitchRate:appliedRates[1],panRate,
      target:target?{id:target.id,title:target.title,type:target.type}:null
    })}).catch(()=>{}).finally(()=>{posting=false;});
  }
  function render(now){
    const dt=Math.min(40,now-lastRender);lastRender=now;frameCount++;
    if(now-fpsStart>1000){fps=Math.round(frameCount*1000/(now-fpsStart));frameCount=0;fpsStart=now;}
    let state=sphere.getState();dock.hidden=!state.visible;sphere.setGestureEnabled(active()&&state.visible);
    if(simulation&&now>=manualDemoUntil){
      const fingers=demoPose==='index'?[false,true,false,false,false]:new Array(5).fill(demoPose==='open');
      accept({trackingActive:true,hands:[{id:1,type:'right',palmPosition:demoPosition,pinchStrength:0,grabStrength:demoPose==='fist'?1:0,extendedFingers:fingers}]},now);
    }else if(connection==='connected'&&streamActive&&now-lastReceived>150){streamActive=false;clearInput();errorMessage='设备数据已中断，已停止控制';}
    state=sphere.getState();
    const available=live(now)&&context().enabled&&state.ready;
    if(!context().enabled&&(output.present||output.armed)){clearInput();}
    const present=available&&output.present;
    if(previousPresent&&!present){lossAt=now;lossRates=appliedRates.slice();}
    if(present)lossAt=null;
    appliedRates=[0,0];panRate=[0,0];
    if(available&&state.mode==='sphere'&&!input.calibration){
      if(present&&output.armed&&output.gesture==='open'&&output.candidate==='open'){
        const gain=Number(sensitivity.value);
        appliedRates=signed([(output.yawRate||0)*gain,(output.pitchRate||0)*gain]);
      }else if(!present){
        const elapsed=lossAt===null?1500:now-lossAt,decay=Math.exp(-elapsed/260),idle=.006*Math.min(1,Math.max(0,(elapsed-650)/600));
        appliedRates=[lossRates[0]*decay+idle,lossRates[1]*decay];
      }
      if(appliedRates.some(Boolean))sphere.rotate(appliedRates[0]*dt/1000,appliedRates[1]*dt/1000);
    }else if(available&&state.mode==='category'&&present&&output.armed&&output.gesture==='fist'&&output.candidate==='fist'){
      const v=view();panRate=edgePan(output.cursor,v.width,v.height);
      if(panRate.some(Boolean))sphere.pan(panRate[0]*dt/1000,panRate[1]*dt/1000);
      else sphere.freezePan();
    }else if(active()&&state.mode==='category')sphere.freezePan();
    previousPresent=present;
    showSteering(state,available);
    const selecting=active()&&state.visible&&state.ready&&!state.searchOpen&&!document.hidden;
    target=selecting&&(state.mode==='sphere'||state.mode==='category')?chosenAt(state,output.cursor||input.cursor):null;
    if((target?.id??null)!==focusId){focusId=target?.id??null;sphere.focus(focusId);}
    reticle.hidden=!selecting||state.mode!=='sphere';targetLabel.hidden=!selecting||state.mode==='detail';
    reticle.classList.toggle('is-ready',Boolean(target));reticle.style.setProperty('--leap-progress',String(output.progress||0));
    if(selecting&&state.mode==='category'&&present&&output.armed)drawLens(output.cursor,state);else lens.hidden=true;
    targetLabel.textContent=input.calibration?prompt.textContent:now<feedbackUntil?feedback:target?target.title+(state.mode==='sphere'?' · 握拳展开所属分类':' · 伸出食指打开'):(state.mode==='category'?'移动放大镜，让中心对准资料':'张手移动，选择中心资料');
    if(simulation)setMessage('模拟模式 · '+activity());else if(wantConnection&&connection==='connected')setMessage(activity());
    dock.querySelector('[data-leap="reset"]').disabled=!state.ready;
    telemetry(now);requestAnimationFrame(render);
  }
  window.DRCLeap=Object.freeze({
    getState:()=>({connection,simulation,message,handPresent:output.present,armed:output.armed,gesture:output.gesture,candidate:output.candidate,phase:output.phase,scope:'sphere-only',fps,
      yawRate:appliedRates[0],pitchRate:appliedRates[1],offset:output.offset?signed(output.offset):null,upAxis:input.upAxis.slice(),calibration:input.calibration?.step||null,cursor:(output.cursor||input.cursor).slice(),panRate:panRate.slice(),velocity:output.velocity||[0,0],
      target:target?{id:target.id,title:target.title,type:target.type}:null,lensVisible:!lens.hidden}),
    connect,disconnect,
    simulateFrame(frame){if(!simulation)return false;manualDemoUntil=performance.now()+1000;accept(frame);return true;}
  });
  requestAnimationFrame(render);if(config.autoConnect)connect();
})();
