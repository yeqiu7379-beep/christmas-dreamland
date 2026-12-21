// ============================================================
// VolumetricLights — lightweight fake volumetrics for the snow night:
//   • one soft additive light cone under every street lantern (instanced)
//   • a wide warm glow cone enveloping the hero tree once it is lit
//   • a slender pillar of light rising from the star when lit
// Open-ended cones with fresnel edge fade, height falloff, animated
// snow-dust shimmer and near-camera fade. Two draw calls total.
// ============================================================
import * as THREE from 'three';
import { LAYOUT } from '../world/Layout.js?v=mxxgmrqc';

const coneVert = /* glsl */`
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying float vFade;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    #else
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
    #endif
    vec3 toCam = cameraPosition - wp.xyz;
    float cd = length(toCam);
    vV = toCam / max(cd, 0.0001);
    vFade = smoothstep(2.2, 6.0, cd) * (1.0 - smoothstep(75.0, 115.0, cd));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const coneFrag = /* glsl */`
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying float vFade;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));
    float edge = pow(facing, 1.7);
    // vUv.y = 1 at the apex (light source), 0 at the ground
    float along = pow(clamp(vUv.y, 0.0, 1.0), 1.9) * smoothstep(0.0, 0.18, vUv.y);
    float shimmer = 0.8 + 0.2 * sin(uTime * 0.62 + vUv.x * 21.0 + vUv.y * 8.0) * sin(uTime * 0.29 + vUv.x * 9.0);
    float a = edge * along * uOpacity * shimmer * vFade;
    gl_FragColor = vec4(uColor, a);
  }`;

export class VolumetricLights {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Volumetrics';
    this.level = 1;
    this.uTime = { value: 0 };
    this._warm = new THREE.Color(0xffe2b8);

    const geo = new THREE.ConeGeometry(1, 1, 22, 5, true);

    // ---------- lantern cones (instanced) ----------
    const conePositions = [];
    LAYOUT.lamps.forEach((l) => conePositions.push({ x: l.x, z: l.z, h: 4.45, r: 2.55 }));
    LAYOUT.dockLamps.forEach((l) => conePositions.push({ x: l.x, z: l.z, h: 3.75, r: 2.1 }));

    this.lampMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(1.0, 0.68, 0.36) },
        uOpacity: { value: 0.16 },
        uTime: this.uTime,
      },
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this.lampCones = new THREE.InstancedMesh(geo, this.lampMat, conePositions.length);
    const dummy = new THREE.Object3D();
    conePositions.forEach((c, i) => {
      dummy.position.set(c.x, c.h * 0.5, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(c.r, c.h, c.r);
      dummy.updateMatrix();
      this.lampCones.setMatrixAt(i, dummy.matrix);
    });
    this.lampCones.instanceMatrix.needsUpdate = true;
    this.lampCones.frustumCulled = false;
    this.lampCones.renderOrder = 2;
    this.group.add(this.lampCones);

    // ---------- hero tree halo cone ----------
    this.treeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(1.0, 0.76, 0.46) },
        uOpacity: { value: 0 },
        uTime: this.uTime,
      },
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this.treeCone = new THREE.Mesh(geo, this.treeMat);
    this.treeCone.position.set(LAYOUT.tree.x, 8.6, LAYOUT.tree.z);
    this.treeCone.scale.set(9.8, 17.2, 9.8);
    this.treeCone.frustumCulled = false;
    this.treeCone.renderOrder = 2;
    this.group.add(this.treeCone);

    // ---------- star beam (apex down at the star, widening to the sky) ----------
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(1.0, 0.86, 0.62) },
        uOpacity: { value: 0 },
        uTime: this.uTime,
      },
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this.starBeam = new THREE.Mesh(geo, this.beamMat);
    this.starBeam.position.set(LAYOUT.tree.x, 21.4, LAYOUT.tree.z);
    this.starBeam.scale.set(2.2, 9.0, 2.2);
    this.starBeam.rotation.x = Math.PI; // flip so the apex points down at the star
    this.starBeam.frustumCulled = false;
    this.starBeam.renderOrder = 2;
    this.group.add(this.starBeam);

    scene.add(this.group);
  }

  applyQuality(key) {
    this.level = key === 'high' ? 1 : key === 'medium' ? 0.85 : 0.55;
    this.lampMat.uniforms.uOpacity.value = 0.17 * this.level;
  }

  update(dt, t, { treeLit = 0, treeColor = null } = {}) {
    this.uTime.value = t;
    const breathe = 0.93 + 0.07 * Math.sin(t * 2.1);
    this.treeMat.uniforms.uOpacity.value = 0.055 * this.level * treeLit * breathe;
    if (treeColor) {
      this.treeMat.uniforms.uColor.value.copy(treeColor).lerp(this._warm, 0.45);
    }
    this.beamMat.uniforms.uOpacity.value = 0.045 * this.level * treeLit * (0.85 + 0.15 * Math.sin(t * 1.4));
  }
}