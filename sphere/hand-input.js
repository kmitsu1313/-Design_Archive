/* Hand data -> interaction intents. No DOM dependencies; reusable for later site control. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DRCHandInput = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const distance = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
  function validHands(frame) {
    if (!frame || !Array.isArray(frame.hands)) return [];
    return frame.hands.filter(hand =>
      hand && (typeof hand.id === 'number' || typeof hand.id === 'string') &&
      Array.isArray(hand.palmPosition) && hand.palmPosition.length === 3 &&
      hand.palmPosition.every(n => Number.isFinite(n) && Math.abs(n) < 3000) &&
      Number.isFinite(hand.pinchStrength) && Number.isFinite(hand.grabStrength)
    ).slice(0, 2).map(hand => ({
      id: hand.id, type: hand.type,
      position: hand.palmPosition.slice(),
      pinch: clamp(hand.pinchStrength, 0, 1),
      grab: clamp(hand.grabStrength, 0, 1)
    }));
  }
  class Controller {
    constructor() { this.reset(); }
    reset() {
      this.id = null;
      this.position = null;
      this.time = null;
      this.neutralSince = null;
      this.armed = false;
      this.kind = '';
      this.since = 0;
      this.fired = false;
      this.zoomDistance = null;
      this.zoomIds = '';
      this.context = '';
    }
    update(frame, now, context) {
      const output = { actions: [], present: false, moving: false, kind: '', progress: 0, armed: false };
      const hands = validHands(frame);
      if (!Number.isFinite(now) || !context?.enabled || !hands.length) { this.reset(); return output; }
      const key = context.mode;
      const hand = hands.find(h => h.id === this.id) || hands.find(h => h.type === 'right') || hands[0];
      const fresh = this.id !== hand.id || !this.position || this.context !== key ||
        this.time === null || now - this.time > 200 || now < this.time;
      if (fresh) {
        this.reset();
        this.id = hand.id;
        this.position = hand.position.slice();
        this.time = now;
        this.context = key;
      }
      const dt = clamp(now - this.time, 1, 80);
      this.time = now;
      output.present = true;
      output.handId = hand.id;
      const neutral = hand.pinch < .45 && hand.grab < .45;
      if (!this.armed) {
        if (neutral) {
          if (this.neutralSince === null) this.neutralSince = now;
          if (now - this.neutralSince >= 180) this.armed = true;
        } else this.neutralSince = null;
      }
      output.armed = this.armed;
      let kind = hand.grab >= .85 ? 'back' : hand.pinch >= .8 && hand.grab < .7 ? 'confirm' : '';
      if (this.kind === 'back' && hand.grab > .55) kind = 'back';
      if (this.kind === 'confirm' && hand.pinch > .45 && hand.grab < .7) kind = 'confirm';
      if (kind !== this.kind) { this.kind = kind; this.since = now; this.fired = false; }
      if (kind) {
        const duration = kind === 'back' ? 450 : 120;
        output.kind = kind;
        output.progress = clamp((now - this.since) / duration, 0, 1);
        if (this.armed && !this.fired && now - this.since >= duration) {
          output.actions.push({ type: kind });
          this.fired = true;
        }
      }
      const old = this.position;
      const alpha = 1 - Math.exp(-dt / 70);
      this.position = hand.position.map((value, i) => old[i] + (value - old[i]) * alpha);
      if (!neutral || !this.armed || fresh) {
        this.position = hand.position.slice();
        this.zoomDistance = null;
        return output;
      }
      if (context.mode === 'sphere' && hands.length === 2 && hands.every(h => h.pinch < .45 && h.grab < .45)) {
        const ids = hands.map(h => String(h.id)).sort().join(':');
        const next = distance(hands[0].position, hands[1].position);
        if (this.zoomDistance !== null && this.zoomIds === ids) {
          const delta = clamp(next - this.zoomDistance, -30, 30);
          if (Math.abs(delta) > .3) output.actions.push({ type: 'zoom', factor: Math.exp(delta * .003) });
        }
        this.zoomDistance = next;
        this.zoomIds = ids;
        this.position = hand.position.slice();
        output.kind = 'zoom';
        return output;
      }
      if (this.zoomDistance !== null) {
        this.zoomDistance = null;
        this.position = hand.position.slice();
        return output;
      }
      const delta = this.position.map((v, i) => clamp(v - old[i], -25, 25));
      const dx = Math.abs(delta[0]) > .18 ? delta[0] : 0;
      const dy = Math.abs(delta[1]) > .18 ? delta[1] : 0;
      if (dx || dy) {
        output.moving = true;
        output.actions.push({ type: context.mode === 'sphere' ? 'rotate' : 'pan', dx, dy, dt });
      }
      return output;
    }
  }
  function chooseTarget(candidates, width, height, currentId) {
    const radius = Math.min(width, height) * .27;
    const eligible = candidates.filter(item =>
      item.front && item.opacity > .5 && Number.isFinite(item.x) && Number.isFinite(item.y) &&
      Math.hypot(item.x - width / 2, item.y - height / 2) < radius
    );
    const score = item => Math.hypot(item.x - width / 2, item.y - height / 2);
    eligible.sort((a, b) => score(a) - score(b) || b.rank - a.rank);
    const best = eligible[0];
    if (!best) return null;
    const current = eligible.find(item => item.id === currentId);
    return current && score(current) <= score(best) + 22 ? current : best;
  }
  return { Controller, validHands, chooseTarget };
});
