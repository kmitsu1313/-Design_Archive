(() => {
  'use strict';

  // 设备版全屏详情布局由这个类启用，与 ESP32 版保持一致。
  document.body.classList.add('drc-device-page');

  /*
   * Leap 手部控制驱动层
   * ------------------------------------------------------------------
   * 作用：向球体页面派发与 ESP32 完全相同的姿态事件，让 experience.js
   *       的死区、四档角速度、详情页滚动、校准流程全部原样复用。
   *
   * 输出事件（与 remote-control.js 一致）：
   *   drc:sphere-attitude  {r, p, y}  单位度，绝对角
   *   drc:sphere-device-button        触发校准请求
   *
   * 两种数据源：
   *   sim   —— 鼠标位置映射成倾斜角，无需任何硬件，用于调手感
   *   live  —— 连接本地 WebSocket 桥，读取 Leap 2 的手掌数据
   */

  // 实机方向相反时，只需把对应符号改为 -1。
  const YAW_SIGN = 1;
  const PITCH_SIGN = 1;

  // 手掌移到边缘时对应的最大倾斜角（度）。大于 30 度会进入最快档。
  const TILT_MAX = 42;

  // 本地桥地址。Ultraleap 旧版驱动直接监听 6437；Hyperion 需要自建桥。
  const BRIDGE_URL = 'ws://127.0.0.1:6437';

  // 原生 Leap 帧是毫米量纲：手掌左右约 ±140mm，上下约 200±110mm。
  const MM_X_RANGE = 140;
  const MM_Y_CENTER = 200;
  const MM_Y_RANGE = 110;

  // 手势判定阈值与冷却时间。
  const PINCH_ON = 0.8;
  const GRAB_ON = 0.85;
  const GESTURE_COOLDOWN = 700;

  // 姿态推送节流到 30Hz 即可；experience.js 以 500ms 判定数据是否新鲜。
  const EMIT_INTERVAL = 33;

  const state = {
    sim: true,
    live: false,
    socket: null,
    socketRetry: 0,
    hand: null,
    lastEmit: 0,
    lastPinch: 0,
    lastGrab: 0,
    pinchDown: false,
    grabDown: false,
    baseline: { r: 0, p: 0 },
    simBaseline: { x: 0, y: 0 },
    simPointer: { x: 0, y: 0, inside: false }
  };

  /* ---------------- 样式与界面 ---------------- */

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'leap-control.css';
  document.head.append(link);

  const dock = document.createElement('div');
  dock.className = 'leap-dock';
  dock.innerHTML = `
    <aside class="leap-panel" aria-label="Leap 手部控制">
      <strong>Leap 手部控制</strong>
      <div class="leap-actions">
        <button type="button" data-action="sim">模拟手</button>
        <button type="button" data-action="connect">连接设备</button>
      </div>
      <div class="leap-actions">
        <button type="button" data-action="calibrate">校准正面</button>
      </div>
      <p role="status">模拟中：移动鼠标即可转动</p>
      <output>Y --° / P --° / R --°</output>
    </aside>
  `;
  document.body.append(dock);

  const panel = dock.querySelector('.leap-panel');
  const simButton = panel.querySelector('[data-action="sim"]');
  const connectButton = panel.querySelector('[data-action="connect"]');
  const calibrateButton = panel.querySelector('[data-action="calibrate"]');
  const statusLine = panel.querySelector('[role="status"]');
  const readout = panel.querySelector('output');

  // 手部光标、中心聚焦环、捏合波纹都是独立覆盖层，不碰球的现有样式。
  const pointer = document.createElement('div');
  pointer.className = 'leap-pointer';
  pointer.innerHTML = '<i></i><b></b>';
  pointer.hidden = true;

  const focusRing = document.createElement('div');
  focusRing.className = 'leap-focus-ring';
  focusRing.hidden = true;

  const ripple = document.createElement('div');
  ripple.className = 'leap-ripple';
  ripple.hidden = true;

  document.body.append(pointer, focusRing, ripple);

  /* ---------------- 工具函数 ---------------- */

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function setStatus(text) {
    statusLine.textContent = text;
  }

  function syncButtons() {
    simButton.textContent = state.sim ? '停用模拟' : '模拟手';
    simButton.classList.toggle('is-on', state.sim);
    connectButton.textContent = state.live ? '断开设备' : '连接设备';
    connectButton.classList.toggle('is-on', state.live);
  }

  function emit(name, detail) {
    window.dispatchEvent(new CustomEvent(name, detail === undefined ? {} : { detail }));
  }

  function pushAttitude(attitude) {
    const now = performance.now();
    if (now - state.lastEmit < EMIT_INTERVAL) return;
    state.lastEmit = now;
    emit('drc:sphere-attitude', attitude);
    readout.textContent =
      `Y ${attitude.y.toFixed(1)}° / P ${attitude.p.toFixed(1)}° / R ${attitude.r.toFixed(1)}°`;
  }

  /* ---------------- 模拟数据源 ---------------- */

  function readSimHand() {
    const { x, y, inside } = state.simPointer;
    if (!inside) return null;
    // 鼠标相对窗口中心的位置映射成倾斜角：中心为 0，边缘为 TILT_MAX。
    const nx = clamp((x / window.innerWidth) * 2 - 1, -1, 1);
    const ny = clamp((y / window.innerHeight) * 2 - 1, -1, 1);
    return {
      r: (nx - state.simBaseline.x) * TILT_MAX * YAW_SIGN,
      p: (ny - state.simBaseline.y) * TILT_MAX * PITCH_SIGN,
      pinch: null,
      grab: null
    };
  }

  window.addEventListener('pointermove', (event) => {
    if (!state.sim) return;
    // 只有真正拖拽时才交给球体自身的拖拽逻辑，其余移动都当作手部输入。
    if (event.buttons) {
      state.simPointer.inside = false;
      return;
    }
    state.simPointer.x = event.clientX;
    state.simPointer.y = event.clientY;
    state.simPointer.inside = true;
    pointer.hidden = false;
    pointer.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
  });

  // 键盘快捷键：空格等于捏合确认，B 等于握拳返回，便于没有硬件时验证整条链路。
  // 方向键交给 experience.js 原有的朝向控制，这里不拦截，避免同一按键被处理两次。
  window.addEventListener('keydown', (event) => {
    if (!state.sim) return;
    if (event.code === 'Space') {
      event.preventDefault();
      pressCenter();
    } else if (event.key === 'b' || event.key === 'B') {
      event.preventDefault();
      goBack();
    }
  });

  /* ---------------- 实机数据源 ---------------- */

  function pickPosition(hand) {
    const raw = hand.palmPosition || hand.palm || hand.position || hand.pointer;
    if (Array.isArray(raw)) return { x: raw[0], y: raw[1] };
    if (raw && typeof raw === 'object') return { x: raw.x, y: raw.y };
    return null;
  }

  function readLiveHand(frame) {
    const hand = frame && (frame.hands?.[0] || frame.hand || frame);
    if (!hand) return null;

    const position = pickPosition(hand);
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return null;

    // 量纲判断：绝对值大于 2 认为是毫米，否则视为已归一化的 -1..1。
    const inMillimeters = Math.abs(position.x) > 2 || Math.abs(position.y) > 2;
    const nx = inMillimeters ? clamp(position.x / MM_X_RANGE, -1, 1) : clamp(position.x, -1, 1);
    const ny = inMillimeters
      ? clamp((position.y - MM_Y_CENTER) / MM_Y_RANGE, -1, 1)
      : clamp(position.y, -1, 1);

    return {
      r: nx * TILT_MAX * YAW_SIGN,
      p: ny * TILT_MAX * PITCH_SIGN,
      pinch: Number.isFinite(hand.pinchStrength) ? hand.pinchStrength
        : Number.isFinite(hand.pinch) ? hand.pinch : null,
      grab: Number.isFinite(hand.grabStrength) ? hand.grabStrength
        : Number.isFinite(hand.grab) ? hand.grab : null
    };
  }

  function connectBridge() {
    if (state.socket) return;
    setStatus('正在连接本地桥…');

    let socket;
    try {
      socket = new WebSocket(BRIDGE_URL);
    } catch {
      setStatus('桥地址无效，请检查 leap-control.js 顶部配置');
      return;
    }

    state.socket = socket;

    socket.addEventListener('open', () => {
      state.live = true;
      state.sim = false;
      state.socketRetry = 0;
      syncButtons();
      setStatus('已连接：请把手放到镜头前');
    });

    socket.addEventListener('message', (event) => {
      let frame;
      try {
        frame = JSON.parse(event.data);
      } catch {
        return;
      }
      const hand = readLiveHand(frame);
      if (hand) state.hand = hand;
      else state.hand = null;
    });

    socket.addEventListener('close', () => {
      state.socket = null;
      state.live = false;
      state.hand = null;
      syncButtons();
      if (state.socketRetry < 3) {
        state.socketRetry += 1;
        setStatus(`连接断开，${state.socketRetry} 秒后重试`);
        setTimeout(() => {
          if (!state.live) connectBridge();
        }, 1000 * state.socketRetry);
      } else {
        setStatus('连接失败，请确认桥服务已启动');
      }
    });

    socket.addEventListener('error', () => {
      setStatus('无法连接 6437 端口，请先启动桥服务');
    });
  }

  function disconnectBridge() {
    if (!state.socket) return;
    const socket = state.socket;
    state.socket = null;
    state.socketRetry = 3;
    try {
      socket.close();
    } catch {
      // 关闭失败的连接无需处理。
    }
    state.live = false;
    state.hand = null;
    state.sim = true;
    syncButtons();
    setStatus('已断开，回到模拟模式');
  }

  /* ---------------- 中心取物与手势确认 ---------------- */

  function tiles() {
    const field = document.querySelector('#field');
    if (!field) return [];
    return [...field.querySelectorAll('button.tile:not(.placeholder)')];
  }

  function centerTile() {
    const tilesList = tiles();
    if (!tilesList.length) return null;

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    let best = null;
    let bestDistance = Infinity;

    for (const tile of tilesList) {
      if (tile.hidden || tile.disabled) continue;
      const rect = tile.getBoundingClientRect();
      if (rect.width < 24 || rect.width > window.innerWidth * 0.9) continue;

      const opacity = Number(getComputedStyle(tile).opacity);
      if (opacity < 0.5) continue;

      const distance = Math.hypot(rect.left + rect.width / 2 - cx, rect.top + rect.height / 2 - cy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = tile;
      }
    }

    return best ? { tile: best, distance: bestDistance } : null;
  }

  function syncFocusRing() {
    const result = centerTile();
    // 距离超过屏高四分之一说明没有真正“正对”的东西，不亮环。
    if (!result || result.distance > Math.min(window.innerWidth, window.innerHeight) * 0.25) {
      focusRing.hidden = true;
      return;
    }

    const rect = result.tile.getBoundingClientRect();
    focusRing.hidden = false;
    focusRing.style.width = `${rect.width + 18}px`;
    focusRing.style.height = `${rect.height + 18}px`;
    focusRing.style.transform = `translate3d(${rect.left - 9}px, ${rect.top - 9}px, 0)`;
  }

  function showRipple() {
    ripple.hidden = false;
    ripple.style.left = `${window.innerWidth / 2}px`;
    ripple.style.top = `${window.innerHeight / 2}px`;
    ripple.getAnimations().forEach((animation) => animation.cancel());
    ripple.animate(
      [
        { opacity: 0.85, transform: 'translate(-50%, -50%) scale(.35)' },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.8)' }
      ],
      { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
    setTimeout(() => {
      ripple.hidden = true;
    }, 560);
  }

  function pressCenter() {
    const dialog = document.querySelector('#detail');

    // 详情打开时，捏合视为继续阅读：不重复触发，交给滚动逻辑。
    if (dialog && dialog.open) return;

    const result = centerTile();
    if (!result) return;

    showRipple();
    // detail 设为 0，绕过 experience.js 里“拖动过就不算点击”的判断。
    result.tile.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  }

  function goBack() {
    const dialog = document.querySelector('#detail');
    if (dialog && dialog.open) {
      const close = document.querySelector('#close');
      if (close) close.click();
      return;
    }
    const back = document.querySelector('#back');
    if (back && !back.hidden) back.click();
  }

  function handleGestures(hand) {
    const now = performance.now();

    if (hand.pinch !== null && hand.pinch > PINCH_ON) {
      if (!state.pinchDown && now - state.lastPinch > GESTURE_COOLDOWN) {
        state.pinchDown = true;
        state.lastPinch = now;
        pressCenter();
      }
    } else {
      state.pinchDown = false;
    }

    if (hand.grab !== null && hand.grab > GRAB_ON) {
      if (!state.grabDown && now - state.lastGrab > GESTURE_COOLDOWN) {
        state.grabDown = true;
        state.lastGrab = now;
        goBack();
      }
    } else {
      state.grabDown = false;
    }
  }

  /* ---------------- 主循环 ---------------- */

  let lastFocusSync = 0;

  function frame(now) {
    const hand = state.live ? state.hand : readSimHand();

    if (hand) {
      const attitude = {
        r: hand.r - state.baseline.r,
        p: hand.p - state.baseline.p,
        y: 0
      };
      pushAttitude(attitude);
      handleGestures(hand);
    } else if (state.live) {
      readout.textContent = '未检测到手';
    }

    // 中心环每 120ms 同步一次即可，避免每帧读取布局。
    if (now - lastFocusSync > 120) {
      lastFocusSync = now;
      syncFocusRing();
    }

    requestAnimationFrame(frame);
  }

  /* ---------------- 校准 ---------------- */

  function calibrate() {
    const hand = state.live ? state.hand : readSimHand();
    if (!hand) {
      setStatus('没有手部数据，无法校准');
      return;
    }
    state.baseline.r = hand.r;
    state.baseline.p = hand.p;
    if (!state.live) {
      state.simBaseline.x = clamp((state.simPointer.x / window.innerWidth) * 2 - 1, -1, 1);
      state.simBaseline.y = clamp((state.simPointer.y / window.innerHeight) * 2 - 1, -1, 1);
    }
    emit('drc:sphere-calibrate', { r: hand.r, p: hand.p, y: 0 });
    setStatus('已校准：当前位置视为正面');
  }

  /* ---------------- 绑定 ---------------- */

  simButton.addEventListener('click', () => {
    state.sim = !state.sim;
    if (state.sim) {
      state.baseline = { r: 0, p: 0 };
      state.simBaseline = { x: 0, y: 0 };
      setStatus('模拟中：移动鼠标即可转动');
    } else {
      setStatus(state.live ? '模拟已关闭，使用手感设备数据' : '模拟已关闭，请连接设备');
    }
    syncButtons();
  });

  connectButton.addEventListener('click', () => {
    if (state.live) disconnectBridge();
    else connectBridge();
  });

  calibrateButton.addEventListener('click', calibrate);

  window.addEventListener('drc:sphere-calibrate-request', calibrate);

  document.addEventListener('pointerleave', () => {
    state.simPointer.inside = false;
    pointer.hidden = true;
  });

  syncButtons();
  requestAnimationFrame(frame);
})();
