(() => {
  'use strict';
  const sphere = window.DRCSphere;
  const { TiltController, chooseTarget } = window.DRCHandInput || {};
  if (!sphere || !TiltController || window.DRCLeap) return;
  const config = window.DRCLeapConfig || {};
  const input = new TiltController();
  const dock = document.createElement('aside');
  dock.className = 'leap-dock';
  dock.setAttribute('aria-label', '首页球体手势控制');
  dock.innerHTML = [
    '<div class="leap-heading"><strong>Leap 2 · 首页球体</strong><span class="leap-status" role="status">未连接</span></div>',
    '<div class="leap-actions"><button data-leap="connect">连接手势</button><button data-leap="demo">模拟体验</button><button data-leap="reset">球体复位</button></div>',
    '<label class="leap-sensitivity">灵敏度 <input aria-label="手势灵敏度" type="range" min=".3" max="1.5" step=".1" value=".7"></label>',
    '<div class="leap-actions"><button data-leap="calibrate">校准自然手姿</button></div>',
    '<div class="leap-directions"><label><input type="checkbox" data-flip="roll">左右反向</label><label><input type="checkbox" data-flip="pitch">前后反向</label></div>',
    '<p class="leap-help">小幅倾斜：控制转向 · 握拳：停转<br>张手：恢复 · 连续双抓：打开详情</p>',
    '<div class="leap-demo" hidden><div class="leap-pad">移动鼠标模拟 ±16° 的轻微倾斜</div>',
    '<div class="leap-actions"><button data-leap="grab">抓握一次</button><button data-leap="double-grab">连续双抓</button><button data-leap="pause">保持握拳</button></div></div>'
  ].join('');
  document.body.append(dock);
  const reticle = document.createElement('div'); reticle.className = 'leap-reticle'; reticle.hidden = true; reticle.setAttribute('aria-hidden','true');
  const targetLabel = document.createElement('div'); targetLabel.className = 'leap-target'; targetLabel.hidden = true;
  document.body.append(reticle, targetLabel);
  const status = dock.querySelector('.leap-status');
  const connectButton = dock.querySelector('[data-leap="connect"]');
  const demoButton = dock.querySelector('[data-leap="demo"]');
  const demoPanel = dock.querySelector('.leap-demo');
  const pad = dock.querySelector('.leap-pad');
  const sensitivity = dock.querySelector('input');
  let transport = null, wantConnection = false, retryTimer = null, retries = 0;
  let connection = 'disconnected', simulation = false, lastReceived = 0, lastFrameId = null, lastNewFrame = 0;
  let output = { present: false, armed: false, kind: '', paused: true }, message = '未连接';
  let demoAngles = [0, 0], demoPaused = false, lastGesture = '', demoGrabAt = -Infinity, demoDouble = false;
  let lastRender = performance.now(), target = null, focusId = null, feedback = '', feedbackUntil = 0;
  let errorMessage = '', lastAction = null, frameCount = 0, fps = 0, fpsStart = performance.now(), lastTelemetry = 0, posting = false;

  function setMessage(text) {
    message = text;
    if (status.textContent !== text) status.textContent = text;
  }
  function enabled() {
    const state = sphere.getState();
    return state.ready && state.visible && state.mode === 'sphere' && !document.hidden;
  }
  function clearInput() {
    input.reset();
    output = { present: false, armed: false, kind: '' };
    sphere.setHandPresent(false);
    sphere.focus(null);
    target = null; focusId = null;
  }
  function activityLabel() {
    const state = sphere.getState();
    if (state.mode === 'intro') return '等待入场动画结束';
    if (!state.visible || state.mode !== 'sphere') return '离开首页球体，手势已暂停';
    if (!state.ready) return '页面切换中，手势已暂停';
    if (errorMessage) return errorMessage;
    if (!output.present) return '已连接，等待张手';
    if (!output.armed) return '保持自然张手，正在校准';
    if (output.phase === 'angle-limit') return '倾斜角度过大，请轻轻回正';
    if (output.phase === 'paused') return output.grabCount ? '已停转 · 再抓一次打开详情' : '握拳停转，张手继续';
    if (output.phase === 'neutral') return '已回正，球体静止';
    return '轻微倾斜控制中';
  }
  function accept(frame, now = performance.now()) {
    lastReceived = now;
    errorMessage = typeof frame.error === 'string' ? frame.error : '';
    if (frame.trackingActive === false) { lastFrameId = null; clearInput(); return; }
    if (frame.id !== undefined) {
      if (frame.id !== lastFrameId) { lastFrameId = frame.id; lastNewFrame = now; }
      else if (now - lastNewFrame > 200) { clearInput(); errorMessage = '追踪数据中断，已停止'; return; }
    }
    output = input.update(frame, now, { mode: 'sphere', enabled: enabled() });
    sphere.setHandPresent(output.present);
    // Only a deliberate pair of separate grips may open a sphere item's detail.
    for (const action of output.actions) {
      if (action.type === 'open-detail' && enabled()) {
        const chosen = chooseTarget(sphere.targets(), innerWidth, innerHeight, target?.id);
        const applied = chosen && sphere.openDetail(chosen.id);
        feedback = applied ? '已打开：' + chosen.title : '中央没有可打开的资料'; feedbackUntil = now + 1200;
        if (!applied) continue;
        lastAction = { type: 'open-detail', target: chosen.title, at: Date.now() };
        clearInput();
        window.dispatchEvent(new CustomEvent('drc:hand-action', { detail: { ...action, source: simulation ? 'simulation' : 'leap2' } }));
      }
    }
    lastGesture = output.kind;
  }
  function disconnect() {
    wantConnection = false;
    clearTimeout(retryTimer);
    retries = 0;
    const old = transport;
    transport = null;
    old?.close();
    connection = 'disconnected';
    connectButton.textContent = '连接手势';
    clearInput();
    sphere.setGestureEnabled(false);
    errorMessage = '';
    setMessage('未连接');
  }
  function connect() {
    if (simulation) stopDemo();
    wantConnection = true;
    clearTimeout(retryTimer);
    clearInput();
    errorMessage = '';
    connection = 'connecting';
    connectButton.textContent = '停用手势';
    setMessage('正在连接追踪服务…');
    let current;
    const sse = Boolean(config.stream);
    try { current = sse ? new EventSource(config.stream) : new WebSocket('ws://127.0.0.1:6437/v6.json'); }
    catch { disconnect(); setMessage('请通过本地启动器打开'); return; }
    transport = current;
    current.addEventListener('open', () => {
      if (transport !== current) return;
      connection = 'connected'; retries = 0;
      lastReceived = performance.now(); lastFrameId = null; lastNewFrame = lastReceived;
      setMessage('已连接，等待张手');
    });
    current.addEventListener('message', event => {
      if (transport !== current || simulation) return;
      try {
        const frame = JSON.parse(event.data);
        if (!Array.isArray(frame.hands)) return;
        accept(frame);
        setMessage(activityLabel());
      } catch { /* Ignore malformed packets; keep a strict stale-frame timeout. */ }
    });
    const lost = () => {
      if (transport !== current) return;
      transport = null;
      current.close();
      clearInput();
      connection = 'disconnected';
      setMessage('连接已中断，球体已停止');
      if (wantConnection) retryTimer = setTimeout(connect, Math.min(500 * 2 ** retries++, 5000));
    };
    current.addEventListener('error', lost);
    if (!sse) current.addEventListener('close', lost);
  }
  function startDemo() {
    disconnect();
    simulation = true;
    connection = 'simulation';
    demoPanel.hidden = false;
    demoButton.textContent = '退出模拟';
    demoPaused = false;
  }
  function stopDemo() {
    simulation = false;
    connection = 'disconnected';
    demoPanel.hidden = true;
    demoButton.textContent = '模拟体验';
    clearInput();
    sphere.setGestureEnabled(false);
    setMessage('未连接');
  }
  dock.addEventListener('pointerdown', event => event.stopPropagation());
  dock.addEventListener('click', event => {
    event.stopPropagation();
    const action = event.target.closest('[data-leap]')?.dataset.leap;
    if (action === 'connect') { if (wantConnection) disconnect(); else connect(); }
    else if (action === 'demo') { if (simulation) stopDemo(); else startDemo(); }
    else if (action === 'reset' && enabled()) { input.reset(); sphere.reset(); }
    else if (action === 'calibrate') { input.calibrate(); clearInput(); feedback = '请保持自然张手'; feedbackUntil = performance.now() + 1000; }
    else if (action === 'grab' || action === 'double-grab') { demoGrabAt = performance.now(); demoDouble = action === 'double-grab'; }
    else if (action === 'pause') {
      demoPaused = !demoPaused;
      event.target.textContent = demoPaused ? '张开手掌' : '保持握拳';
    }
  });
  pad.addEventListener('pointermove', event => {
    const r = pad.getBoundingClientRect();
    demoAngles = [(event.clientX - r.left - r.width / 2) / r.width * 32, (r.height / 2 - event.clientY + r.top) / r.height * 32];
  });
  addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', clearInput);
  addEventListener('pagehide', disconnect);
  addEventListener('error', event => { errorMessage = String(event.message || '页面错误').slice(0, 180); });
  addEventListener('unhandledrejection', event => { errorMessage = String(event.reason?.message || event.reason || '异步错误').slice(0, 180); });

  function telemetry(now) {
    if (!config.telemetry || posting || now - lastTelemetry < 300) return;
    lastTelemetry = now;
    const state = sphere.getState();
    posting = true;
    fetch(config.telemetry, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      mode: state.mode, visible: state.visible, ready: state.ready, yaw: state.yaw, pitch: state.pitch, zoom: state.zoom,
      connection, simulation, handPresent: output.present, armed: output.armed, gesture: lastGesture, fps,
      message, error: errorMessage, lastAction, scope: 'sphere-only',
      roll: output.roll || 0, pitchOffset: output.pitch || 0, yawRate: output.yawRate || 0, pitchRate: output.pitchRate || 0, grabCount: output.grabCount || 0
    }) }).catch(() => {}).finally(() => { posting = false; });
  }
  function render(now) {
    const dt = Math.min(40, now - lastRender); lastRender = now;
    frameCount++;
    if (now - fpsStart > 1000) { fps = Math.round(frameCount * 1000 / (now - fpsStart)); frameCount = 0; fpsStart = now; }
    const state = sphere.getState();
    dock.hidden = !state.visible;
    const controlled = (simulation || wantConnection) && state.visible && state.mode === 'sphere';
    sphere.setGestureEnabled(controlled);
    if (!enabled()) clearInput();
    if (simulation) {
      const r = demoAngles[0] * Math.PI / 180, p = demoAngles[1] * Math.PI / 180, elapsed = now - demoGrabAt;
      const grab = demoPaused || elapsed < 170 || demoDouble && elapsed > 320 && elapsed < 490;
      accept({ hands: [{ id: 1, type: 'right', palmPosition: [0,260,0], palmNormal: [Math.sin(r)*Math.cos(p),-Math.cos(r)*Math.cos(p),Math.sin(p)], pinchStrength: 0, grabStrength: grab ? 1 : 0 }] }, now);
    } else if (connection === 'connected' && now - lastReceived > 150) { clearInput(); errorMessage = '手部数据中断，已停止'; }
    if (enabled() && output.present && output.armed && !output.paused && now - lastReceived < 150) {
      const gain = Number(sensitivity.value), rollSign = dock.querySelector('[data-flip="roll"]').checked ? -1 : 1, pitchSign = dock.querySelector('[data-flip="pitch"]').checked ? -1 : 1;
      const dx = (output.yawRate || 0) * gain * rollSign * dt / 1000, dy = (output.pitchRate || 0) * gain * pitchSign * dt / 1000;
      if (dx || dy) { sphere.rotate(dx,dy); lastAction = { type:'tilt', dx,dy,at:Date.now() }; }
    }
    const selecting = state.ready && state.visible && state.mode === 'sphere' && (simulation || wantConnection);
    target = selecting ? chooseTarget(sphere.targets(),innerWidth,innerHeight,target?.id) : null;
    if ((target?.id ?? null) !== focusId) { focusId = target?.id ?? null; sphere.focus(focusId); }
    reticle.hidden = !selecting; targetLabel.hidden = !selecting;
    reticle.classList.toggle('is-ready',Boolean(target)); reticle.style.setProperty('--leap-progress',String(output.progress || 0));
    targetLabel.textContent = now < feedbackUntil ? feedback : target ? target.title + ' · 连续双抓打开详情' : '轻轻倾斜，让资料靠近中央';
    if (simulation) setMessage('模拟模式 · ' + activityLabel());
    else if (wantConnection && connection === 'connected') setMessage(activityLabel());
    for (const button of dock.querySelectorAll('[data-leap="reset"],[data-leap="grab"],[data-leap="double-grab"],[data-leap="pause"]')) button.disabled = !enabled();
    telemetry(now);
    requestAnimationFrame(render);
  }
  window.DRCLeap = Object.freeze({
    getState: () => ({ connection, simulation, message, handPresent: output.present, armed: output.armed, gesture: output.kind, phase:output.phase, scope: 'sphere-only', fps, roll:output.roll||0,pitch:output.pitch||0,yawRate:output.yawRate||0,pitchRate:output.pitchRate||0,grabCount:output.grabCount||0,target:target?{id:target.id,title:target.title}:null }),
    connect, disconnect,
    simulateFrame(frame) { if (!simulation) return false; accept(frame); return true; }
  });
  requestAnimationFrame(render);
  if (config.autoConnect) connect();
})();
