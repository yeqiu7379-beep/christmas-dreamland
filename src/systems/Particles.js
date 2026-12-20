// ============================================================
// SparkBurstSystem — pooled additive point sparks used for
// ornaments, gifts, the star ignition, stockings and fireworks.
// ============================================================
import * as THREE from 'three';

const MAX = 1100;

export class SparkBurstSystem {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.baseSize = new Float32Array(MAX);
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);

    this.uniforms = { uPix: { value: Math.min(window.devicePixelRatio || 1, 2) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uPix;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPix * (330.0 / max(1.0, -mv.z));
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          a = pow(a, 2.2);
          if (a * vAlpha < 0.008) discard;
          gl_FragColor = vec4(vColor * (1.0 + a * 1.6), a * vAlpha);
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.geo = geo;
    this._c = new THREE.Color();
  }

  setPixelRatio(dpr) { this.uniforms.uPix.value = Math.min(dpr, 2); }

  /**
   * Emit a burst of sparks.
   * @param {THREE.Vector3} origin
   */
  burst(origin, {
    count = 26, colors = [0xffd27a, 0xffe9b8, 0xffb04a], speed = 3.2, spread = 0.35,
    life = 0.95, gravity = -3.6, size = 0.28, upBias = 1.4, dir = null, cone = 1,
  } = {}) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(1 - Math.random() * cone * 2);
      let vx = Math.sin(phi) * Math.cos(theta);
      let vy = Math.cos(phi) + upBias * 0.4;
      let vz = Math.sin(phi) * Math.sin(theta);
      if (dir) { vx += dir.x; vy += dir.y; vz += dir.z; }
      const sp = speed * (0.35 + Math.random() * 0.9);
      this.pos[i * 3] = origin.x + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 1] = origin.y + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * spread;
      this.vel[i * 3] = vx * sp;
      this.vel[i * 3 + 1] = vy * sp + upBias * 0.4;
      this.vel[i * 3 + 2] = vz * sp;
      this._c.set(colors[Math.floor(Math.random() * colors.length)]);
      this.col[i * 3] = this._c.r * 1.6;
      this.col[i * 3 + 1] = this._c.g * 1.6;
      this.col[i * 3 + 2] = this._c.b * 1.6;
      const l = life * (0.6 + Math.random() * 0.7);
      this.life[i] = l; this.maxLife[i] = l;
      this.grav[i] = gravity * (0.7 + Math.random() * 0.6);
      this.drag[i] = 1.4 + Math.random() * 1.6;
      this.baseSize[i] = size * (0.55 + Math.random() * 0.9);
      this.size[i] = this.baseSize[i];
      this.alpha[i] = 1;
    }
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      let l = this.life[i];
      if (l <= 0) continue;
      any = true;
      l -= dt;
      this.life[i] = l;
      const ix = i * 3;
      const dragK = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[ix] *= dragK; this.vel[ix + 1] = this.vel[ix + 1] * dragK + this.grav[i] * dt; this.vel[ix + 2] *= dragK;
      this.pos[ix] += this.vel[ix] * dt;
      this.pos[ix + 1] += this.vel[ix + 1] * dt;
      this.pos[ix + 2] += this.vel[ix + 2] * dt;
      if (l <= 0) {
        this.alpha[i] = 0; this.size[i] = 0;
      } else {
        const f = l / this.maxLife[i];
        this.alpha[i] = f < 0.75 ? f / 0.75 : 1;
        this.size[i] = this.baseSize[i] * (0.4 + 0.6 * f);
        // twinkle
        this.alpha[i] *= 0.7 + 0.3 * Math.sin(l * 40 + i);
      }
    }
    if (any) {
      const a = this.geo.attributes;
      a.position.needsUpdate = true;
      a.aColor.needsUpdate = true;
      a.aSize.needsUpdate = true;
      a.aAlpha.needsUpdate = true;
    }
  }
}