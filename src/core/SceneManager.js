// ============================================================
// SceneManager — renderer, camera, post-processing & quality.
// ============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const QUALITY_PRESETS = {
  low: {
    name: '流畅', dpr: 1, bloomRes: 0.5, bloomStrength: 0.3, shadows: false, shadowSize: 512,
    lampLights: 0, snowFactor: 0.34, grain: 0.01,
    hint: '流畅：适合集成显卡与老设备，保留 Bloom 柔光与基础飘雪。',
  },
  medium: {
    name: '均衡', dpr: 1.35, bloomRes: 0.65, bloomStrength: 0.36, shadows: true, shadowSize: 1024,
    lampLights: 2, snowFactor: 0.62, grain: 0.013,
    hint: '均衡：开启月光阴影与 65% 飘雪，适合主流轻薄本。',
  },
  high: {
    name: '电影', dpr: 2, bloomRes: 1.0, bloomStrength: 0.42, shadows: true, shadowSize: 2048,
    lampLights: 4, snowFactor: 1.0, grain: 0.016,
    hint: '电影：全特效、高清阴影、全部街灯点光源与完整密度飘雪。',
  },
};

// Final colour grade: vignette, teal-shadow / warm-highlight split tone, fine film grain.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.62 },
    uGrain: { value: 0.015 },
    uAspect: { value: 1.777 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAspect;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      // very subtle lens chromatic aberration toward the frame edges
      vec2 dirq = vUv - 0.5;
      float r2 = dot(dirq, dirq);
      vec2 ca = dirq * r2 * 0.0075;
      vec4 c = vec4(
        texture2D(tDiffuse, vUv + ca).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - ca).b,
        1.0
      );
      vec2 q = vUv - 0.5;
      q.x *= mix(1.0, uAspect, 0.55);
      float vig = smoothstep(0.88, 0.22, length(q));
      c.rgb *= mix(1.0, vig, uVignette);

      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // gentle filmic S-curve
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.16);
      // cool lift in shadows, gentle warmth in highlights
      c.rgb += vec3(0.004, 0.009, 0.024) * (1.0 - smoothstep(0.0, 0.42, l));
      c.rgb *= mix(vec3(1.0), vec3(1.045, 1.0, 0.955), smoothstep(0.45, 1.0, l));

      float n = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 71.3) - 0.5;
      c.rgb += n * uGrain;
      gl_FragColor = vec4(c.rgb, 1.0);
    }`,
};

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.qualityKey = 'high';
    this.quality = QUALITY_PRESETS.high;
    this.bloomEnabled = true;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d20);
    this.scene.fog = new THREE.FogExp2(0x0b1530, 0.0105);

    this.camera = new THREE.PerspectiveCamera(52, 1, 0.15, 900);
    this.camera.position.set(0, 8, 26);

    // ---- post-processing chain: Scene → Bloom → ToneMap/Output → Grade ----
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.95);
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this.resize();

    // --- GPU tier auto detection (first launch only) ---
    let auto = 'high';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      this.gpuName = name;
      if (/swiftshader|llvmpipe|software|basic render/i.test(name)) auto = 'low';
      else if (/intel.*(hd|uhd) graphics|mali|adreno/i.test(name)) auto = 'medium';
    } catch (e) { /* ignore */ }
    this.autoQuality = auto;
  }

  get aspect() { return this.camera.aspect; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const bloomW = Math.max(64, Math.round(w * 0.5 * this.quality.bloomRes));
    const bloomH = Math.max(64, Math.round(h * 0.5 * this.quality.bloomRes));
    this.bloomPass.setSize(bloomW, bloomH);
    this.gradePass.uniforms.uAspect.value = w / h;
  }

  /** Apply a quality preset. Returns the preset so callers can adapt lights/weather. */
  applyQuality(key) {
    if (!QUALITY_PRESETS[key]) key = 'high';
    this.qualityKey = key;
    this.quality = QUALITY_PRESETS[key];
    this.bloomPass.strength = this.quality.bloomStrength;
    this.gradePass.uniforms.uGrain.value = this.quality.grain;
    this.resize();
    return this.quality;
  }

  setBloomEnabled(on) {
    this.bloomEnabled = on;
    this.bloomPass.enabled = on;
  }

  setExposure(v) { this.renderer.toneMappingExposure = v; }

  render(dt, t) {
    this.gradePass.uniforms.uTime.value = t;
    this.composer.render(dt);
  }
}