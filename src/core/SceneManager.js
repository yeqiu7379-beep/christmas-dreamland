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
    name: '流畅', dpr: 1.25, bloomRes: 0.6, bloomStrength: 0.44, bloomRadius: 0.54, bloomThreshold: 0.88,
    shadows: false, shadowSize: 512, lampLights: 0, accentLights: 0, snowFactor: 0.34, grain: 0.012,
    edgeBlur: 0.0, contrast: 0.2, saturation: 1.07, volumetrics: 0.55,
    hint: '流畅：适合集成显卡与老设备，保留 Bloom 柔光、极光天空与基础飘雪。',
  },
  medium: {
    name: '均衡', dpr: 1.35, bloomRes: 0.7, bloomStrength: 0.47, bloomRadius: 0.58, bloomThreshold: 0.87,
    shadows: true, shadowSize: 1024, lampLights: 2, accentLights: 2, snowFactor: 0.62, grain: 0.014,
    edgeBlur: 0.22, contrast: 0.22, saturation: 1.09, volumetrics: 0.85,
    hint: '均衡：开启月光阴影、暖光溢散、体积光束与 65% 飘雪，适合主流轻薄本。',
  },
  high: {
    name: '电影', dpr: 2, bloomRes: 1.0, bloomStrength: 0.47, bloomRadius: 0.6, bloomThreshold: 0.87,
    shadows: true, shadowSize: 2048, lampLights: 4, accentLights: 3, snowFactor: 1.0, grain: 0.016,
    edgeBlur: 0.42, contrast: 0.24, saturation: 1.1, volumetrics: 1.0,
    hint: '电影：全特效、高清阴影、街灯与建筑暖光、体积光束、镜头柔焦与完整密度飘雪。',
  },
};

// Final colour grade (applied after tone-mapping to sRGB):
// fast-lens edge softness, teal-shadow / amber-highlight split tone,
// filmic S-curve, vignette and fine animated film grain.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.7 },
    uGrain: { value: 0.015 },
    uAspect: { value: 1.777 },
    uPx: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uEdgeBlur: { value: 0.4 },
    uContrast: { value: 0.23 },
    uSat: { value: 1.09 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAspect, uEdgeBlur, uContrast, uSat;
    uniform vec2 uPx;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 dirq = vUv - 0.5;
      float r2 = dot(dirq, dirq);
      // very subtle lens chromatic aberration toward the frame edges
      vec2 ca = dirq * r2 * 0.009;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + ca).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - ca).b
      );
      // dreamy fast-lens softness creeping in toward the corners (4 extra taps)
      if (uEdgeBlur > 0.001) {
        float w = smoothstep(0.05, 0.46, r2) * uEdgeBlur;
        vec2 px = uPx * (3.0 + 16.0 * r2);
        vec3 b = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb
               + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb
               + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb
               + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
        col = mix(col, b * 0.25, w);
      }
      // vignette
      vec2 q = vUv - 0.5;
      q.x *= mix(1.0, uAspect, 0.55);
      float vig = smoothstep(0.93, 0.2, length(q));
      col *= mix(1.0, vig, uVignette);

      // ---- teal & amber film grade ----
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      // filmic S-curve
      col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
      float sh = 1.0 - smoothstep(0.0, 0.36, l);
      float hi = smoothstep(0.42, 1.0, l);
      // lifted teal-blue shadows
      col += vec3(0.005, 0.019, 0.042) * sh;
      col.b += 0.014 * (1.0 - smoothstep(0.0, 0.55, l));
      // amber warmth in the highlights
      col *= mix(vec3(1.0), vec3(1.075, 1.005, 0.925), hi);

      float n = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 71.3) - 0.5;
      col += n * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class SceneManager {
  constructor(canvas, preferredKey = null) {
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

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.62, 0.85);
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);

    // --- GPU tier auto detection (runs before the first resize, so the
    //     post-processing targets are allocated once — at the final quality) ---
    let auto = 'high';
    let gpuName = '';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      gpuName = name;
      if (/swiftshader|llvmpipe|software|basic render/i.test(name)) auto = 'low';
      else if (/intel.*(hd|uhd) graphics|mali|adreno/i.test(name)) auto = 'medium';
    } catch (e) { /* ignore */ }
    this.gpuName = gpuName;
    this.autoQuality = auto;
    const key = (preferredKey && QUALITY_PRESETS[preferredKey]) ? preferredKey : auto;
    this.qualityKey = key;
    this.quality = QUALITY_PRESETS[key];
    this._applyPresetToPasses(this.quality);

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  _applyPresetToPasses(q) {
    this.bloomPass.strength = q.bloomStrength;
    this.bloomPass.radius = q.bloomRadius ?? 0.5;
    this.bloomPass.threshold = q.bloomThreshold ?? 0.95;
    const gu = this.gradePass.uniforms;
    gu.uGrain.value = q.grain;
    gu.uEdgeBlur.value = q.edgeBlur ?? 0;
    gu.uContrast.value = q.contrast ?? 0.16;
    gu.uSat.value = q.saturation ?? 1.0;
  }

  get aspect() { return this.camera.aspect; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dpr);
    const bloomW = Math.max(64, Math.round(w * 0.5 * this.quality.bloomRes));
    const bloomH = Math.max(64, Math.round(h * 0.5 * this.quality.bloomRes));
    // skip when nothing changed — re-sizing the composer reallocates every HDR target
    if (this._rw === w && this._rh === h && this._rdpr === dpr && this._rbw === bloomW && this._rbh === bloomH) return;
    this._rw = w; this._rh = h; this._rdpr = dpr; this._rbw = bloomW; this._rbh = bloomH;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.bloomPass.setSize(bloomW, bloomH);
    this.gradePass.uniforms.uAspect.value = w / h;
    this.gradePass.uniforms.uPx.value.set(1 / (w * dpr), 1 / (h * dpr));
  }

  /** Apply a quality preset. Returns the preset so callers can adapt lights/weather. */
  applyQuality(key) {
    if (!QUALITY_PRESETS[key]) key = 'high';
    this.qualityKey = key;
    this.quality = QUALITY_PRESETS[key];
    this._applyPresetToPasses(this.quality);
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