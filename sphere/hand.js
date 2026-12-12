(() => {
  'use strict';
  const sphere = window.DRCSphere;
  const { Controller, chooseTarget } = window.DRCHandInput || {};
  if (!sphere || !Controller) return;
  const input = new Controller();
  const dock = document.createElement('aside');
  dock.className = 'leap-dock';
  dock.setAttribute('aria-label', 'Leap Motion 2 手势控制');
  dock.innerHTML = [
    '<div class="leap-heading"><strong>Leap 2</strong><span class="leap-status" role="status">未连接</span></div>',
    '<div class="leap-actions"><button data-leap="connect">连接手势</button><button data-leap="demo">模拟体验</button><button data-leap="reset">球体复位</button></div>',
    '<label class="leap-sensitivity">灵敏度 <input aria-label="手势灵敏度" type="range" min=".5" max="1.8" step=".1" value="1"></label>',
    '<p class="leap-help">平移手掌拨动 · 双手拉开缩放<br>捏合选取 · 握拳返回</p>',
    '<div class="leap-demo" hidden><div class="leap-pad">在此移动鼠标，模拟手掌</div>',
    '<div class="leap-actions"><button data-leap="pinch">捏合选取</button><button data-leap="fist">握拳返回</button><button data-leap="smaller" aria-label="缩小球体">−</button><button data-leap="larger" aria-label="放大球体">＋</button></div></div>'
  ].join('');
  const reticle = document.createElement('div');
  reticle.className = 'leap-reticle';
  reticle.hidden = true;
  reticle.setAttribute('aria-hidden', 'true');
  const targetLabel = document.createElement('div');
  targetLabel.className = 'leap-target';
  targetLabel.hidden = true;
  document.body.append(dock, reticle, targetLabel);
  const status = dock.querySelector('.leap-status');
  const connectButton = dock.querySelector('[data-leap="connect"]');
  const demoButton = dock.querySelector('[data-leap="demo"]');
  const demoPanel = dock.querySelector('.leap-demo');
  const pad = dock.querySelector('.leap-pad');
  const sensitivity = dock.querySelector('input');
  let socket = null, wantConnection = false, retryTimer = null, retries = 0;
  let connection = 'disconnected', simulation = false, lastReceived = 0;
  let lastOutput = { present: false, kind: '', progress: 0 };
  let lastHandAt = 0, lastRender = performance.now(), velocity = [0, 0];
  let target = null, targetSince = 0, frozenTarget = null;
  let demoPose = 'open', demoUntil = 0, demoPosition = [0, 260, 0];
  let lastFocusId = null, lastLabel = '', message = '未连接';

  function setMessage(text) {
    message = text;
    if (status.textContent !== text) status.textContent = text;
  }
  function clearInput() {
    input.reset();
    lastOutput = { present: false, kind: '', progress: 0 };
    velocity = [0, 0];
    target = null;
    frozenTarget = null;
    lastFocusId = null;
    sphere.focus(null);
    sphere.setHandPresent(false);
    document.body.classList.remove('leap-tracking');
  }
  function accept(frame, now = performance.now()) {
    lastReceived = now;
    const state = sphere.getState();
    const previousKind = lastOutput.kind;
    lastOutput = input.update(frame, now, { mode: state.mode, enabled: state.ready && state.visible && !document.hidden });
    if (lastOutput.present) lastHandAt = now;
    document.body.classList.toggle('leap-tracking', lastOutput.present);
    sphere.setHandPresent(lastOutput.present);
    if (!lastOutput.present) {
      frozenTarget = null;
      if (frame.trackingActive === false) velocity = [0, 0];
      return;
    }
    if (lastOutput.kind) {
      velocity = [0, 0];
      if (lastOutput.kind === 'confirm' && previousKind !== 'confirm') frozenTarget = target;
    } else frozenTarget = null;
    const gain = Number(sensitivity.value);
    if (!lastOutput.moving) velocity = [0, 0];
    for (const action of lastOutput.actions) {
      if (action.type === 'rotate') {
        const dx = action.dx * .008 * gain, dy = action.dy * .008 * gain;
        sphere.rotate(dx, dy);
        velocity = [dx * 1000 / action.dt, dy * 1000 / action.dt];
      } else if (action.type === 'pan') sphere.pan(action.dx * 3.5 * gain, -action.dy * 3.5 * gain);
      else if (action.type === 'zoom') sphere.zoom(action.factor);
      else if (action.type === 'confirm') {
        const chosen = frozenTarget || target;
        if (chosen && now - targetSince >= 160 && sphere.confirm(chosen.id)) {
          ripple();
          target = null;
          frozenTarget = null;
          input.reset();
        }
      } else if (action.type === 'back') {
        if (sphere.back()) ripple();
        input.reset();
      }
      window.dispatchEvent(new CustomEvent('drc:hand-action', { detail: { ...action, source: simulation ? 'simulation' : 'leap2' } }));
    }
  }
  function ripple() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pulse = document.createElement('div');
    pulse.className = 'leap-ripple';
    document.body.append(pulse);
    pulse.addEventListener('animationend', () => pulse.remove(), { once: true });
    setTimeout(() => pulse.remove(), 700);
  }
  function disconnect() {
    wantConnection = false;
    clearTimeout(retryTimer);
    retries = 0;
    const old = socket;
    socket = null;
    old?.close();
    connection = 'disconnected';
    connectButton.textContent = '连接手势';
    clearInput();
    setMessage('未连接');
  }
  function connect() {
    if (simulation) stopDemo();
    wantConnection = true;
    clearTimeout(retryTimer);
    clearInput();
    connection = 'connecting';
    connectButton.textContent = '断开连接';
    setMessage('正在连接手势服务…');
    let current;
    try { current = new WebSocket('ws://127.0.0.1:6437/v6.json'); }
    catch {
      wantConnection = false;
      connection = 'disconnected';
      connectButton.textContent = '连接手势';
      setMessage('请用本地启动器打开手势版');
      return;
    }
    socket = current;
    current.addEventListener('open', () => {
      if (socket !== current) return;
      retries = 0;
      connection = 'connected';
      lastReceived = performance.now();
      setMessage('已连接，等待手进入');
    });
    current.addEventListener('message', event => {
      if (socket !== current || simulation) return;
      try {
        const frame = JSON.parse(event.data);
        if (!Array.isArray(frame.hands)) return;
        accept(frame);
        if (frame.error) setMessage(frame.error);
        else if (sphere.getState().mode === 'intro') setMessage('入场动画播放中');
        else if (!sphere.getState().visible) setMessage('球体控制已暂停');
        else if (lastOutput.present) setMessage(lastOutput.armed ? '手势控制中' : '请先张开手掌');
        else setMessage('已连接，等待手进入');
      } catch { /* A malformed message must not disturb the next tracking frame. */ }
    });
    current.addEventListener('close', () => {
      if (socket !== current) return;
      socket = null;
      clearInput();
      connection = 'disconnected';
      if (!wantConnection) return;
      setMessage('服务未连接，正在重试');
      retryTimer = setTimeout(connect, Math.min(1000 * 2 ** retries++, 10000));
    });
    current.addEventListener('error', () => {
      if (socket === current) setMessage('请先运行 Leap 2 启动器');
    });
  }
  function startDemo() {
    disconnect();
    simulation = true;
    connection = 'simulation';
    demoPanel.hidden = false;
    demoButton.textContent = '退出模拟';
    setMessage('模拟模式 · 未使用设备');
    demoPose = 'open';
    demoUntil = 0;
  }
  function stopDemo() {
    simulation = false;
    connection = 'disconnected';
    demoPanel.hidden = true;
    demoButton.textContent = '模拟体验';
    clearInput();
    setMessage('未连接');
  }
  dock.addEventListener('pointerdown', event => event.stopPropagation());
  dock.addEventListener('click', event => {
    event.stopPropagation();
    const action = event.target.closest('[data-leap]')?.dataset.leap;
    if (action === 'connect') {
      if (wantConnection) disconnect(); else connect();
    } else if (action === 'demo') {
      if (simulation) stopDemo(); else startDemo();
    } else if (action === 'reset') { velocity = [0, 0]; input.reset(); sphere.reset(); }
    else if (action === 'pinch' && simulation) { demoPose = 'pinch'; demoUntil = performance.now() + 250; }
    else if (action === 'fist' && simulation) { demoPose = 'fist'; demoUntil = performance.now() + 650; }
    else if (action === 'smaller') sphere.zoom(.9);
    else if (action === 'larger') sphere.zoom(1.1);
  });
  pad.addEventListener('pointermove', event => {
    const bounds = pad.getBoundingClientRect();
    demoPosition = [(event.clientX - bounds.left - bounds.width / 2) * 1.3, 260 - (event.clientY - bounds.top - bounds.height / 2) * 1.3, 0];
  });
  window.addEventListener('blur', () => { if (!simulation) clearInput(); });
  document.addEventListener('visibilitychange', clearInput);
  window.addEventListener('pagehide', disconnect);

  function render(now) {
    const dt = Math.min(40, now - lastRender);
    lastRender = now;
    const state = sphere.getState();
    dock.hidden = !state.visible;
    if (!state.ready || !state.visible || document.hidden) {
      input.reset();
      velocity = [0, 0];
      sphere.setHandPresent(false);
      target = null;
      frozenTarget = null;
    }
    if (simulation) {
      if (now > demoUntil) demoPose = 'open';
      accept({ hands: [{ id: 1, type: 'right', palmPosition: demoPosition, pinchStrength: demoPose === 'pinch' ? 1 : 0, grabStrength: demoPose === 'fist' ? 1 : 0 }] }, now);
    } else if (connection === 'connected' && now - lastReceived > 350) {
      clearInput();
      setMessage('手部数据中断，等待恢复');
    }
    const active = state.ready && state.visible && (simulation || connection === 'connected') && now - lastHandAt < 500;
    if (active && !lastOutput.present && state.mode === 'sphere') {
      const speed = Math.hypot(...velocity);
      if (speed > .015 && now - lastReceived < 350) {
        sphere.setHandPresent(true);
        sphere.rotate(velocity[0] * dt / 1000, velocity[1] * dt / 1000);
        const decay = Math.exp(-dt / 350);
        velocity = velocity.map(v => v * decay);
      }
    }
    const canSelect = active && state.mode !== 'detail';
    if (canSelect) {
      const candidates = sphere.targets();
      const chosen = frozenTarget || chooseTarget(candidates, innerWidth, innerHeight, target?.id);
      if (chosen?.id !== target?.id) { targetSince = now; target = chosen; }
    } else target = null;
    const id = target?.id ?? null;
    if (id !== lastFocusId) { sphere.focus(id); lastFocusId = id; }
    reticle.hidden = !canSelect;
    targetLabel.hidden = !canSelect;
    reticle.classList.toggle('is-ready', id !== null);
    reticle.style.setProperty('--leap-progress', String(lastOutput.progress || 0));
    const label = target ? target.title + ' · 捏合选取' : '移动手掌，将资料转到中央';
    if (label !== lastLabel) { targetLabel.textContent = label; lastLabel = label; }
    if (simulation) setMessage(state.mode === 'intro' ? '模拟模式 · 等待入场结束' : lastOutput.armed ? '模拟模式 · 未使用设备' : '模拟模式 · 正在准备');
    for (const button of dock.querySelectorAll('[data-leap="pinch"], [data-leap="fist"]')) button.disabled = !state.ready || !lastOutput.armed;
    requestAnimationFrame(render);
  }
  window.DRCLeap = Object.freeze({
    getState: () => ({ connection, simulation, message, handPresent: lastOutput.present, armed: lastOutput.armed, gesture: lastOutput.kind, target: target ? { id: target.id, title: target.title } : null }),
    connect, disconnect,
    // Explicit opt-in only, useful for automated tests without pretending to use hardware.
    simulateFrame(frame) { if (!simulation) return false; accept(frame); return true; }
  });
  requestAnimationFrame(render);
})();
