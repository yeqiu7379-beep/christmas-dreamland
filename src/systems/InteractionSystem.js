// ============================================================
// InteractionSystem — orbit-style explorer camera, keyboard
// roaming, wall collision, pointer raycasting & click dispatch.
// ============================================================
import * as THREE from 'three';
import { clamp, damp } from '../core/Utils.js?v=mxxgmrqc';
import { LAYOUT } from '../world/Layout.js?v=mxxgmrqc';
import { walkHeight } from '../world/Ground.js?v=mxxgmrqc';

const PLAYER_RADIUS = 0.6;
const EYE = LAYOUT.eyeHeight;

export class InteractionSystem {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.mode = 'cinematic';
    this.enabled = false;

    // camera rig state (smoothed)
    this.target = new THREE.Vector3(0, 3.4, 0);
    this.goal = new THREE.Vector3(0, 3.4, 0);
    this.yaw = 0.6; this.yawGoal = 0.6;
    this.pitch = 0.3; this.pitchGoal = 0.3;
    this.dist = 27; this.distGoal = 27;
    this.lookUp = 1.6;

    this.keys = new Set();
    this.pointer = { x: 0, y: 0, nx: 0, ny: 0, inside: false, down: false, moved: 0, lastX: 0, lastY: 0, downX: 0, downY: 0, downT: 0 };
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 260;
    this.outdoorTargets = [];
    this.interiorTargets = [];
    this.colliders = [];
    this.hoverInfo = null;
    this.hoverClient = { x: 0, y: 0 };
    this.onHover = null;
    this.onClick = null;
    this.onOrbitChange = null;
    this._hoverTimer = 0;

    // touch controls (virtual joystick + two-finger pinch zoom)
    this.pointers = new Map();
    this.joy = { x: 0, y: 0 };
    this.pinch = { dist: 0, active: false };
    this.joyEl = null;
    this._joyKnob = null;

    this._bind();
    this._buildJoystick();
  }

  // ---------- virtual joystick (touch devices) ----------
  _buildJoystick() {
    if (typeof document === 'undefined' || !document.body) return;
    const el = document.createElement('div');
    el.id = 'joystick';
    el.className = 'joystick is-hidden';
    el.setAttribute('aria-label', '移动摇杆');
    el.innerHTML = '<div class="joystick-ring"></div><div class="joystick-knob"></div>';
    (document.getElementById('hud') || document.body).appendChild(el);
    this.joyEl = el;
    this._joyKnob = el.querySelector('.joystick-knob');
    const R = 42;
    let activeId = null;
    let cx = 0, cy = 0;
    const setFrom = (e) => {
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      const k = len > R ? R / len : 1;
      const kx = dx * k, ky = dy * k;
      this._joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
      const dead = 0.12;
      const jx = kx / R, jy = -ky / R;
      const jl = Math.hypot(jx, jy);
      if (jl < dead) { this.joy.x = 0; this.joy.y = 0; return; }
      const s = Math.min(1, (jl - dead) / (1 - dead)) / jl;
      this.joy.x = jx * s; this.joy.y = jy * s;
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (activeId !== null) return;
      activeId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      el.classList.add('is-active');
      setFrom(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      setFrom(e);
    });
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      this.joy.x = 0; this.joy.y = 0;
      this._joyKnob.style.transform = 'translate(0px, 0px)';
      el.classList.remove('is-active');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  // ---------- registration ----------
  addOutdoor(obj, info) {
    obj.userData.interact = info;
    this.outdoorTargets.push(obj);
  }
  addInterior(obj, info) {
    obj.userData.interact = info;
    this.interiorTargets.push(obj);
  }
  setColliders(list) { this.colliders = list; }

  // ---------- events ----------
  _bind() {
    const dom = this.dom;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled || (e.button !== 0 && e.pointerType === 'mouse')) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        // second finger down → pinch-zoom; cancel the drag/click in progress
        const pts = [...this.pointers.values()];
        this.pinch.active = true;
        this.pinch.dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const pp = this.pointer;
        pp.down = false; pp.moved = 999;
        dom.classList.remove('is-dragging');
        return;
      }
      if (this.pointers.size > 2) return;
      const p = this.pointer;
      p.down = true; p.moved = 0;
      p.lastX = p.downX = e.clientX; p.lastY = p.downY = e.clientY; p.downT = performance.now();
      try { dom.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      dom.classList.add('is-dragging');
    });
    dom.addEventListener('pointermove', (e) => {
      const p = this.pointer;
      p.x = e.clientX; p.y = e.clientY; p.inside = true;
      p.nx = (e.clientX / window.innerWidth) * 2 - 1;
      p.ny = -(e.clientY / window.innerHeight) * 2 + 1;
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch.active && this.pointers.size >= 2) {
        const pts = [...this.pointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const dd = d - this.pinch.dist;
        this.pinch.dist = d;
        if (this.enabled) {
          if (this.mode === 'orbit') this.distGoal = clamp(this.distGoal - dd * 0.035, 4.5, 31);
          else if (this.mode === 'interior') this.distGoal = clamp(this.distGoal - dd * 0.012, 0.7, 3.3);
        }
        return;
      }
      if (p.down) {
        const dx = e.clientX - p.lastX, dy = e.clientY - p.lastY;
        p.lastX = e.clientX; p.lastY = e.clientY;
        p.moved += Math.abs(dx) + Math.abs(dy);
        if (p.moved > 5 && this.enabled) {
          const sens = e.pointerType === 'touch' ? 0.0052 : 0.0042;
          this.yawGoal -= dx * sens;
          this.pitchGoal = clamp(this.pitchGoal + dy * (e.pointerType === 'touch' ? 0.0036 : 0.0032), this.mode === 'interior' ? 0.0 : 0.1, this.mode === 'interior' ? 0.55 : 1.12);
          if (this.mode === 'interior') this.yawGoal = clamp(this.yawGoal, -0.85, 0.85);
        }
      }
      if (this.enabled) this._hoverTimer = 0; // refresh hover promptly
    });
    const endPointer = (e) => {
      const p = this.pointer;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch.active = false;
      if (!p.down) return;
      p.down = false;
      dom.classList.remove('is-dragging');
      try { dom.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      const dt = performance.now() - p.downT;
      if (this.enabled && p.moved < 8 && dt < 650 && e.type === 'pointerup') {
        this._click(e.clientX, e.clientY);
      }
    };
    dom.addEventListener('pointerup', endPointer);
    dom.addEventListener('pointercancel', endPointer);
    dom.addEventListener('pointerleave', () => { this.pointer.inside = false; if (this.onHover) this.onHover(null, 0, 0); this.dom.classList.remove('is-pointing'); });
    dom.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const k = Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 120);
      if (this.mode === 'orbit') this.distGoal = clamp(this.distGoal + k * 1.9, 4.5, 31);
      else if (this.mode === 'interior') this.distGoal = clamp(this.distGoal + k * 0.35, 0.7, 3.3);
    }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  // ---------- modes ----------
  startCinematic() {
    this.mode = 'cinematic';
    this.enabled = false;
    this.goal.set(0, 4.2, 0);
    this.dist = 30; this.distGoal = 30;
    this.pitch = 0.24; this.pitchGoal = 0.24;
    this.yaw = 0.35;
    this.lookUp = 2.2;
  }

  startOrbit() {
    this.mode = 'orbit';
    this.enabled = true;
    this.joy.x = 0; this.joy.y = 0;
    this.goal.set(0, EYE, 2.4);
    this.target.copy(this.goal);
    this.yaw = this.yawGoal = 1.15;
    this.pitch = this.pitchGoal = 0.16;
    this.dist = this.distGoal = 26;
    this.lookUp = 2.9;
  }

  enterInterior() {
    const I = LAYOUT.interior;
    this.mode = 'interior';
    this.enabled = true;
    this.joy.x = 0; this.joy.y = 0;
    this.pointers.clear(); this.pinch.active = false; this.pointer.down = false;
    this.goal.set(I.x, 1.95, I.z - 0.3);
    this.target.copy(this.goal);
    this.yaw = this.yawGoal = 0;
    this.pitch = this.pitchGoal = 0.07;
    this.dist = this.distGoal = 2.4;
    this.lookUp = 0.15;
    this.keys.clear();
  }

  exitInterior() {
    const C = LAYOUT.specials.cabin;
    this.mode = 'orbit';
    this.enabled = true;
    this.joy.x = 0; this.joy.y = 0;
    this.pointers.clear(); this.pinch.active = false; this.pointer.down = false;
    // step out onto the porch side of the cabin (local +Z → world (sin rot, cos rot));
    // the camera settles on the plaza side and looks back at the warm cabin facade
    const fx = Math.sin(C.rot), fz = Math.cos(C.rot);
    const px = C.x + fx * 6.0, pz = C.z + fz * 6.0;
    this.goal.set(px, walkHeight(px, pz) + EYE, pz);
    this.target.copy(this.goal);
    this.yaw = this.yawGoal = Math.atan2(fx, fz);
    this.pitch = this.pitchGoal = 0.14;
    this.dist = this.distGoal = 12;
    this.lookUp = 2.8;
    this.keys.clear();
  }

  resetView() {
    if (this.mode !== 'orbit') return;
    this.goal.set(0, EYE, 2.4);
    this.yawGoal = 1.15; this.pitchGoal = 0.16; this.distGoal = 26;
  }

  /** Smoothly frame a given spot (used by hints) */
  frameAt(x, z, yaw = null) {
    if (this.mode !== 'orbit') return;
    this.goal.x = x; this.goal.z = z;
    this.goal.y = walkHeight(x, z) + EYE;
    if (yaw !== null) this.yawGoal = yaw;
  }

  // ---------- raycasting ----------
  _activeTargets() {
    if (this.mode === 'interior') return this.interiorTargets;
    return this.outdoorTargets;
  }
  _raycastAt(clientX, clientY) {
    const nx = (clientX / window.innerWidth) * 2 - 1;
    const ny = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    const targets = this._activeTargets();
    if (!targets.length) return null;
    const hits = this.raycaster.intersectObjects(targets, true);
    if (!hits.length) return null;
    for (const h of hits) {
      let o = h.object;
      while (o) {
        if (o.userData && o.userData.interact) return { info: o.userData.interact, hit: h };
        o = o.parent;
      }
    }
    return null;
  }

  _click(cx, cy) {
    const r = this._raycastAt(cx, cy);
    if (r && this.onClick) this.onClick(r.info, r.hit);
  }

  _updateHover(dt) {
    this._hoverTimer -= dt;
    if (this._hoverTimer > 0) return;
    this._hoverTimer = 0.07;
    if (!this.enabled || !this.pointer.inside) {
      if (this.hoverInfo) { this.hoverInfo = null; this.onHover && this.onHover(null, 0, 0); }
      this.dom.classList.remove('is-pointing');
      return;
    }
    const r = this._raycastAt(this.pointer.x, this.pointer.y);
    const info = r ? r.info : null;
    if (info !== this.hoverInfo || info) {
      this.hoverInfo = info;
      if (this.onHover) this.onHover(info, this.pointer.x, this.pointer.y);
    }
    this.dom.classList.toggle('is-pointing', !!info);
  }

  // ---------- per frame ----------
  update(dt) {
    const mode = this.mode;
    // joystick only makes sense while roaming (orbit / interior)
    if (this.joyEl) {
      const show = this.enabled && (mode === 'orbit' || mode === 'interior');
      this.joyEl.classList.toggle('is-hidden', !show);
    }
    if (mode === 'cinematic') {
      this.yaw += dt * 0.055;
      this.goal.set(0, 4.0, 0);
      this.distGoal = 30;
      this.pitchGoal = 0.24;
    } else if (mode === 'orbit') {
      this._updateOrbitMove(dt);
    } else if (mode === 'interior') {
      this._updateInteriorMove(dt);
    }

    // smooth rig
    this.target.x = damp(this.target.x, this.goal.x, 7.5, dt);
    this.target.z = damp(this.target.z, this.goal.z, 7.5, dt);
    this.target.y = damp(this.target.y, this.goal.y, 7.5, dt);
    this.yaw = damp(this.yaw, this.yawGoal, 12, dt);
    this.pitch = damp(this.pitch, this.pitchGoal, 12, dt);
    this.dist = damp(this.dist, this.distGoal, 7, dt);

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const px = this.target.x + Math.sin(this.yaw) * cp * this.dist;
    const py = this.target.y + sp * this.dist;
    const pz = this.target.z + Math.cos(this.yaw) * cp * this.dist;
    this.camera.position.set(px, py, pz);
    if (mode === 'orbit') {
      // keep the camera from sinking into the snow
      const minY = walkHeight(px, pz) + 1.1;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
    }
    this.camera.lookAt(this.target.x, this.target.y + this.lookUp, this.target.z);

    this._updateHover(dt);
  }

  _moveInput() {
    const k = this.keys;
    let f = this.joy.y || 0, r = this.joy.x || 0;
    if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) r += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) r -= 1;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    return { mx, mz, moving: len > 0.08 };
  }

  _updateOrbitMove(dt) {
    const { mx, mz, moving } = this._moveInput();
    if (!moving) return;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprint ? 12.5 : 7.2;
    let gx = this.goal.x + mx * speed * dt;
    let gz = this.goal.z + mz * speed * dt;
    // world bounds (circle)
    const R = LAYOUT.boundsRadius;
    const rr = Math.hypot(gx, gz);
    if (rr > R) { gx = (gx / rr) * R; gz = (gz / rr) * R; }
    // circular colliders
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        const dx = gx - c.x, dz = gz - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + PLAYER_RADIUS;
        if (d < min && d > 1e-4) {
          gx = c.x + (dx / d) * min;
          gz = c.z + (dz / d) * min;
        }
      }
    }
    this.goal.x = gx; this.goal.z = gz;
    this.goal.y = walkHeight(gx, gz) + EYE;
  }

  _updateInteriorMove(dt) {
    const I = LAYOUT.interior;
    const { mx, mz, moving } = this._moveInput();
    let lx = this.goal.x - I.x;
    let lz = this.goal.z - I.z;
    if (moving) {
      lx += mx * 2.5 * dt;
      lz += mz * 2.5 * dt;
    }
    lx = clamp(lx, -4.6, 4.6);
    lz = clamp(lz, -2.1, 2.3);
    this.goal.x = I.x + lx;
    this.goal.z = I.z + lz;
    this.goal.y = 2.15;
  }
}