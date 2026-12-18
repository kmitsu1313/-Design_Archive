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

  // Small-angle tilt control with an explicit open/closed-hand state machine.
  class TiltController {
    constructor() { this.reset(); }
    reset() {
      this.id = null; this.time = null; this.baseline = null; this.filtered = null;
      this.armSince = null; this.armed = false; this.closeSince = null;
      this.closeLatched = false; this.countedClose = false; this.openSince = null;
      this.firstGrabAt = null; this.rates = [0, 0]; this.lastAngles = null;
    }
    calibrate() { this.reset(); }
    update(frame, now, context) {
      const result = { actions: [], present: false, armed: false, paused: true, phase: 'waiting',
        kind: '', progress: 0, grabCount: 0, roll: 0, pitch: 0, yawRate: 0, pitchRate: 0 };
      if (!context?.enabled || !Number.isFinite(now)) { this.reset(); return result; }
      const hands = validHands(frame).filter(hand => {
        const original = frame.hands.find(h => h.id === hand.id);
        const normal = original?.palmNormal || original?.normal;
        if (!Array.isArray(normal) || normal.length !== 3 || !normal.every(Number.isFinite) || Math.hypot(...normal) < .5) return false;
        hand.normal = normal.slice();
        return true;
      });
      if (!hands.length) { this.reset(); return result; }
      const hand = hands.find(h => h.id === this.id) || hands.find(h => h.type === 'right') || hands[0];
      const changed = hand.id !== this.id || this.time === null || now - this.time > 200 || now < this.time;
      if (changed) { this.reset(); this.id = hand.id; this.time = now; }
      const dt = clamp(now - this.time, 1, 60);
      this.time = now;
      result.present = true; result.handId = hand.id;
      const [nx, ny, nz] = hand.normal;
      const angles = [Math.atan2(nx, -ny) * 180 / Math.PI, Math.atan2(nz, Math.hypot(nx, ny)) * 180 / Math.PI];
      const difference = (a, b) => ((a - b + 180) % 360 + 360) % 360 - 180;
      const open = hand.grab <= .32;
      const closing = hand.grab >= .55;
      if (!this.armed) {
        const stable = this.lastAngles && angles.every((angle, i) => Math.abs(difference(angle, this.lastAngles[i])) < 2);
        if (open && (stable || !this.lastAngles)) {
          if (this.armSince === null) this.armSince = now;
          if (now - this.armSince >= 220) {
            this.armed = true;
            this.baseline = angles.slice();
            this.filtered = angles.slice();
          }
        } else this.armSince = null;
        this.lastAngles = angles.slice();
        result.armed = this.armed;
        result.phase = this.armed ? 'neutral' : 'arming';
        return result;
      }
      result.armed = true;
      if (this.firstGrabAt !== null && now - this.firstGrabAt > 900) this.firstGrabAt = null;
      if (hand.grab >= .75 && !this.closeLatched) {
        this.closeLatched = true; this.closeSince = now; this.countedClose = false; this.openSince = null;
      }
      if (this.closeLatched && !this.countedClose && hand.grab >= .75 && now - this.closeSince >= 90) {
        this.countedClose = true;
        if (this.firstGrabAt !== null && now - this.firstGrabAt <= 900) {
          result.actions.push({ type: 'open-detail' });
          this.firstGrabAt = null;
          result.grabCount = 2;
        } else {
          this.firstGrabAt = now;
          result.grabCount = 1;
        }
      }
      if (open) {
        if (this.openSince === null) this.openSince = now;
        if (now - this.openSince >= 75) {
          this.closeLatched = false; this.countedClose = false; this.closeSince = null;
        }
      } else this.openSince = null;
      result.grabCount = result.grabCount || (this.firstGrabAt === null ? 0 : 1);
      result.progress = this.firstGrabAt === null ? 0 : clamp(1 - (now - this.firstGrabAt) / 900, 0, 1);
      if (closing || !open || this.closeLatched || this.openSince === null || now - this.openSince < 75) {
        this.rates = [0, 0];
        this.filtered = angles.slice();
        result.phase = 'paused'; result.kind = 'grab';
        return result;
      }
      const alpha = 1 - Math.exp(-dt / 55);
      this.filtered = angles.map((angle, i) => this.filtered[i] + difference(angle, this.filtered[i]) * alpha);
      const offset = this.filtered.map((angle, i) => difference(angle, this.baseline[i]));
      result.roll = offset[0]; result.pitch = offset[1];
      if (Math.hypot(...offset) > 35) {
        this.rates = [0, 0];
        result.phase = 'angle-limit';
        return result;
      }
      const speed = degrees => {
        const u = clamp((Math.abs(degrees) - 3) / 15, 0, 1);
        if (u === 0) return 0;
        return Math.sign(degrees) * Math.pow(u, 1.35) * 28 * Math.PI / 180;
      };
      result.yawRate = speed(offset[0]);
      result.pitchRate = speed(offset[1]);
      result.paused = false;
      result.phase = result.yawRate || result.pitchRate ? 'tilting' : 'neutral';
      return result;
    }
  }
  // Open palm steers by offset from a fixed center. A fist enters the existing
  // category plane, and an index finger confirms the lens target.
  function handPose(hand) {
    const extended = hand.extendedFingers;
    if (Array.isArray(extended) && extended.length === 5 && extended.every(v => typeof v === 'boolean' || v === 0 || v === 1)) {
      const fingers = extended.map(Boolean);
      if (fingers[1] && !fingers[2] && !fingers[3] && !fingers[4]) return 'index';
      if (fingers.slice(1).every(Boolean) && hand.grabStrength < .45) return 'open';
      if (!fingers.slice(1).some(Boolean) && hand.grabStrength >= .7) return 'fist';
      return 'unknown';
    }
    // Older senders can still move and enter a collection, but cannot invent
    // an index gesture from grip strength alone.
    return hand.grabStrength >= .8 ? 'fist' : hand.grabStrength <= .25 ? 'open' : 'unknown';
  }
  function targetAt(targets, x, y, radius = 75, previousId = null) {
    const candidates = targets.filter(t => t.front && t.opacity > .5 &&
      [t.x,t.y,t.size].every(Number.isFinite) && !t.placeholder).map(t => {
      const width=t.width||t.size, height=t.height||t.size*(t.type==='images'?.9:1.3);
      const distance=Math.hypot(t.x-x,t.y-y);
      const inside=Math.abs(t.x-x)<=width/2+8 && Math.abs(t.y-y)<=height/2+8;
      return {...t,distance,inside};
    }).filter(t => t.distance <= radius && t.inside).sort((a,b) => a.distance-b.distance || (b.rank||0)-(a.rank||0));
    const next=candidates[0];
    const previous=candidates.find(t=>t.id===previousId);
    return previous && next && previous.distance<=next.distance+12 ? previous : next||null;
  }
  function edgePan(cursor, width, height, maximum = 260) {
    const speed = coordinate => {
      const offset = coordinate < .16 ? (coordinate-.16)/.14 : coordinate > .84 ? (coordinate-.84)/.14 : 0;
      // Moving the viewport right moves the collection left, as with scrolling.
      return -clamp(offset,-1,1)*maximum;
    };
    return [speed(cursor[0]),speed(cursor[1])].map(value=>value===0?0:value);
  }
  // Leap coordinates are millimetres. A radial curve keeps diagonal steering
  // at the same speed as horizontal steering for the same distance.
  const CENTER_RADIUS = 7, FULL_THROW = 110, MAX_RATE = 70 * Math.PI / 180;
  // Horizontal movement follows the camera baseline. Screen-up may point
  // anywhere in the camera's Y/Z plane, depending on how the device is tilted.
  const vertical = (point, origin, axis) =>
    (point[1]-origin[1])*axis[0]+(point[2]-origin[2])*axis[1];
  function measuredUp(center, high, low) {
    const hy=high[1]-center[1],hz=high[2]-center[2],ly=low[1]-center[1],lz=low[2]-center[2];
    const raise=Math.hypot(hy,hz),lower=Math.hypot(ly,lz);
    if(raise<25||lower<25||Math.hypot(hy-ly,hz-lz)<70)return null;
    // Give both gestures equal weight, even if one also travelled farther
    // away from the camera. Common motion cancels in the difference.
    const y=hy/raise-ly/lower,z=hz/raise-lz/lower,span=Math.hypot(y,z);
    if(span<.3)return null;
    // Snap nearly level mounts to their principal axis to reject depth drift.
    const axis=Math.abs(y)<span*.15?[0,Math.sign(z)]:
      Math.abs(z)<span*.15?[Math.sign(y),0]:[y/span,z/span];
    if(vertical(high,center,axis)<25||vertical(low,center,axis)>-25)return null;
    return axis;
  }
  // Average the whole steady interval, so a single frame cannot set the center.
  function steadyPoint(sample, point, now, tolerance) {
    if(!sample||distance(point,sample.first)>tolerance)
      return {at:now,first:point.slice(),mean:point.slice(),count:1};
    sample.count++;
    point.forEach((v,i)=>{sample.mean[i]+=(v-sample.mean[i])/sample.count;});
    return sample;
  }
  class VerticalCalibration {
    constructor(){this.step='center';this.sample=null;this.progress=0;}
    pause(){this.sample=null;this.progress=0;}
    update(point,now){
      const nextAxis=this.step==='down'?measuredUp(this.center,this.high,point):null;
      const eligible=this.step==='center'||
        (this.step==='up'&&Math.hypot(point[1]-this.center[1],point[2]-this.center[2])>=35)||
        (this.step==='down'&&nextAxis)||
        (this.step==='return'&&Math.abs(vertical(point,this.center,this.axis))<=25);
      if(!eligible){this.pause();return null;}
      this.sample=steadyPoint(this.sample,point,now,9);
      this.progress=clamp((now-this.sample.at)/350,0,1);
      if(this.progress<1||this.sample.count<4)return null;
      const mean=this.sample.mean;
      this.pause();
      if(this.step==='center'){this.center=mean;this.step='up';}
      else if(this.step==='up'){this.high=mean;this.step='down';}
      else if(this.step==='down'){
        this.axis=measuredUp(this.center,this.high,mean);
        if(this.axis)this.step='return';
      }else return {axis:this.axis,center:mean};
      return null;
    }
  }
  class ExploreController {
    constructor() { this.cursor=[.5,.5]; this.upAxis=[1,0]; this.reset(); }
    reset(keepCursor = false) {
      if (!keepCursor) this.cursor=[.5,.5];
      this.id=null; this.position=null; this.time=null; this.enteredAt=null;
      this.missingAt=null; this.mode=''; this.candidate='unknown'; this.candidateAt=0;
      this.gesture='unknown'; this.latched=null; this.armed=false; this.canSelect=false;
      this.calibration=null;
      this.resetCenter();
    }
    setUpAxis(axis){
      if(!Array.isArray(axis)||axis.length!==2||!axis.every(Number.isFinite)||Math.abs(Math.hypot(...axis)-1)>.001)return false;
      this.upAxis=axis.slice();
      this.calibration=null;
      this.resetCenter();
      return true;
    }
    startCalibration(){
      this.resetCenter();
      this.calibration=new VerticalCalibration();
    }
    cancelCalibration(){
      this.calibration=null;
      this.resetCenter();
    }
    resetCenter() {
      this.center=null;
      this.centerSample=null;
      this.rates=[0,0];
      this.lastHeight=null;
    }
    recenter(point=this.position) {
      if(this.calibration||this.mode!=='sphere'||!point||!this.armed||this.gesture!=='open'||this.candidate!=='open')return false;
      this.center=point.slice();
      this.centerSample=null;
      this.rates=[0,0];
      this.lastHeight=0;
      return true;
    }
    steer(output, dt) {
      const x=this.position[0]-this.center[0], height=vertical(this.position,this.center,this.upAxis);
      // Suppress isolated tracking spikes beyond full speed. A genuine
      // sustained displacement is accepted on the following consistent frame.
      const spike=Math.abs(height)>FULL_THROW&&Math.abs(height-this.lastHeight)>Math.max(85,dt*3.5);
      this.lastHeight=height;
      const offset=[x,spike||Math.abs(height)<=5?0:height];
      const radius=Math.hypot(...offset);
      output.offset=offset;
      if(radius<=CENTER_RADIUS){
        // Returning to neutral must brake immediately, even after a fast turn.
        this.rates=[0,0];
        output.phase='stationary';
        return;
      }
      const amount=clamp((radius-CENTER_RADIUS)/(FULL_THROW-CENTER_RADIUS),0,1);
      const speed=MAX_RATE*Math.pow(amount,1.25);
      const alpha=1-Math.exp(-dt/45);
      this.rates=offset.map((distance,i)=>{
        const target=speed*distance/radius;
        // Skip residual motion in the old direction when crossing the origin.
        const previous=target*this.rates[i]>0?this.rates[i]:0;
        return previous+(target-previous)*alpha;
      });
      [output.yawRate,output.pitchRate]=this.rates;
      output.phase='moving';
    }
    update(frame, now, context) {
      const output={actions:[],present:false,armed:false,gesture:'unknown',candidate:'unknown',
        phase:'waiting',progress:0,yawRate:0,pitchRate:0,cursor:this.cursor.slice(),velocity:[0,0],offset:null};
      if (!Number.isFinite(now) || !context?.enabled) { this.reset(true); return output; }
      if(this.calibration&&(context.mode!=='sphere'||!context.ready))this.cancelCalibration();
      const hands=(Array.isArray(frame?.hands)?frame.hands:[]).filter(h=>h &&
        (typeof h.id==='number'||typeof h.id==='string') && Array.isArray(h.palmPosition) && h.palmPosition.length===3 &&
        h.palmPosition.every(v=>Number.isFinite(v)&&Math.abs(v)<3000) && Number.isFinite(h.grabStrength));
      let hand=hands.find(h=>h.id===this.id);
      if (this.id===null) hand=hands.find(h=>h.type==='right')||hands[0];
      if (!hand || frame?.trackingActive===false) {
        if(this.missingAt===null)this.missingAt=now;
        this.calibration?.pause();
        if(this.calibration&&this.id!==null&&(now-this.missingAt>350||frame?.trackingActive===false))this.startCalibration();
        if(now-this.missingAt>350||frame?.trackingActive===false){this.id=null;this.resetCenter();}
        this.position=null;this.time=null;this.enteredAt=null;this.armed=false;
        this.candidate='unknown';this.gesture='unknown';this.canSelect=false;this.rates=[0,0];this.latched=null;
        this.centerSample=null;
        return output;
      }
      const briefLoss=this.missingAt!==null&&now-this.missingAt<=350&&hand.id===this.id;
      this.missingAt=null;
      const changedMode=this.mode!==context.mode;
      if(changedMode && context.mode==='category' && this.mode==='sphere')this.cursor=[.5,.5];
      this.mode=context.mode;
      const gap=this.time===null || now-this.time>150 || now<this.time;
      if(gap){this.enteredAt=now;this.position=null;this.candidate='unknown';this.gesture='unknown';this.armed=false;this.canSelect=false;this.latched=null;}
      if(changedMode||(gap&&!briefLoss)||!context.ready)this.resetCenter();
      this.id=hand.id;
      const dt=this.time===null?16:clamp(now-this.time,1,60), position=hand.palmPosition.slice();
      const delta=this.position&&!changedMode ? [position[0]-this.position[0],vertical(position,this.position,this.upAxis)] : [0,0];
      this.position=position;this.time=now;
      const raw=handPose(hand), duration=raw==='index'?240:180;
      if(raw!==this.candidate){this.candidate=raw;this.candidateAt=now;}
      const held=now-this.candidateAt;
      if(held>=duration && raw!==this.gesture){this.gesture=raw;this.latched=null;}
      if((this.gesture==='open'||this.gesture==='fist') && now-this.enteredAt>=180)this.armed=true;
      Object.assign(output,{present:true,handId:this.id,palm:position,armed:this.armed,
        gesture:this.gesture,candidate:raw,progress:clamp(held/duration,0,1),cursor:this.cursor.slice(),
        phase:context.ready?'settling':'transition'});
      if(this.calibration){
        if(gap&&!briefLoss)this.startCalibration();
        if(raw!=='open'||this.gesture!=='open')this.calibration.pause();
        else{
          const result=this.calibration.update(position,now);
          if(result){
            this.setUpAxis(result.axis);
            this.recenter(result.center);
            output.calibrated=true;
            output.phase='stationary';output.offset=[0,0];
            return output;
          }
        }
        output.phase='calibrating';
        return output;
      }
      if(context.mode==='sphere'&&context.ready&&raw==='open'&&!this.center){
        // Only acquire a neutral point while the palm is steady. Never adapt
        // the center to a held offset, however long the user keeps it there.
        this.centerSample=steadyPoint(this.centerSample,position,now,6);
        if(now-this.centerSample.at<180||this.centerSample.count<3||!this.recenter(this.centerSample.mean)){
          output.phase='centering';
          return output;
        }
      }else this.centerSample=null;
      if(!this.armed || !context.ready || raw!==this.gesture || raw==='unknown') {
        this.rates=[0,0]; return output;
      }
      let action=null;
      if(context.mode==='sphere' && raw==='fist') action='enter-category';
      if(context.mode==='category' && raw==='fist')this.canSelect=true;
      if(context.mode==='category' && raw==='index' && this.canSelect)action='open-detail';
      if(context.mode==='detail' && raw==='fist')action='return-plane';
      if((context.mode==='category'||context.mode==='detail') && raw==='open')action='return-sphere';
      const signature=context.mode+':'+raw;
      if(action && this.latched!==signature){this.latched=signature;output.actions.push({type:action});}
      if(context.mode==='sphere' && raw==='open') {
        output.velocity=delta.map(v=>v*1000/dt); // Telemetry only.
        this.steer(output,dt);
      }else{
        this.rates=[0,0];
        if(context.mode==='category' && raw==='fist'){
          this.cursor=[clamp(this.cursor[0]+delta[0]/260,.02,.98),clamp(this.cursor[1]-delta[1]/220,.02,.98)];
          output.cursor=this.cursor.slice();output.phase='browsing';
        }else output.phase=context.mode==='detail'?'detail':'confirming';
      }
      return output;
    }
  }
  return { Controller, TiltController, ExploreController, handPose, targetAt, edgePan, validHands, chooseTarget, FULL_THROW };
});
