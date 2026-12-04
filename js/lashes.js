/* Hanced — "Design your lashes" 3D stage: a closed eye on an under-eye gel pad, as on Cav's lash bed.
   Shot like a macro photo: procedural skin (pores, fine lines, warm scatter, redness at the lash line), lash shadows,
   translucent gel pad, then a lens pass (shallow focus, filmic tone, vignette, grain).
   three.js r160 bundled locally. Draws only on screen and only while something changes. */
import * as THREE from "./three.module.min.js";

const W = window, D = document, R = D.documentElement;
const stage = D.getElementById("stage"), canvas = D.getElementById("lashCanvas");
const ready = () => W.dispatchEvent(new Event("hanced:3d-ready"));
const poster = () => stage.classList.add("is-poster");

// sin-free hash noise (Mali-safe), shared by the skin and pad shaders
const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
vec3 bumpN(vec3 pos, vec3 n, float h){ // derivative bump (no tangents needed)
  vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }
`;

function boot() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", precision: "highp" });
  } catch (e) { poster(); ready(); return; }
  if (!renderer.capabilities.isWebGL2 && !renderer.getContext()) { poster(); ready(); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(28, 1, 0.5, 30);

  /* ---- environment: her studio after the main lights: ring light behind the camera, soft strips, plum walls ---- */
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x24131d);
  const emit = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.36, 16, 80), emit(0xfff6f2, 6)); ring.position.set(0, 0.8, 9); envScene.add(ring);
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 0.2), emit(0xffe2d6, 1.6)); s1.position.set(-8, 2, 3); s1.lookAt(0, 0, 0); envScene.add(s1);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 0.2), emit(0xfff0e4, 1.2)); s2.position.set(2, 8, 0); s2.lookAt(0, 0, 0); envScene.add(s2);
  const box = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), emit(0xfff4ee, 2.2)); box.position.set(0, -3.2, 9); box.lookAt(0, 0, 0); envScene.add(box); // softbox low in front: the glossy band on the pad
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.03).texture;
  scene.add(new THREE.HemisphereLight(0xfff3ee, 0x4a2a30, 0.3));
  const key = new THREE.DirectionalLight(0xfff1e8, 2.7); key.position.set(1.0, 2.8, 7); scene.add(key);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.4, bottom: -2.2, near: 2, far: 14 }); key.shadow.camera.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xffe4dc, 0.5); fill.position.set(-5, -1, 5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffb7d0, 0.7); rim.position.set(-4, 1.5, -3); scene.add(rim);

  /* ---- the face: lid, brow ridge and cheek as one displaced surface ---- */
  const EYE = 1.55;
  const yL = x => -0.12 + 0.2 * (x / EYE) * (x / EYE);               // closed lid margin (lash line)
  function skinZ(x, y) {
    const r2 = (x / 1.8) ** 2 + ((y - 0.12) / 1.2) ** 2;
    const dome = 0.5 * Math.exp(-1.4 * r2 * r2); // super-gaussian lid over the eyeball
    const ridge = 0.32 * Math.exp(-(((y - 1.45) / 0.5) ** 2)) * Math.max(0, 1 - (x / 3.2) ** 2);
    const cheek = 0.18 * Math.exp(-(((y + 1.35) / 0.7) ** 2));
    const inside = Math.max(0, 1 - (x / EYE) ** 4);
    const groove = -0.05 * Math.exp(-(((y - yL(x)) / 0.04) ** 2)) * inside;
    const roll = 0.025 * Math.exp(-(((y - yL(x) - 0.09) / 0.07) ** 2)) * inside;       // the soft roll of lid skin above the margin
    const crease = -0.08 * Math.exp(-(((y - 0.8 + 0.3 * (x / EYE) ** 2) / 0.09) ** 2)) * Math.max(0, 1 - (x / 1.75) ** 2);
    const fold = 0.03 * Math.exp(-(((y - 0.96 + 0.3 * (x / EYE) ** 2) / 0.14) ** 2)) * Math.max(0, 1 - (x / 2) ** 4); // skin above the crease
    return dome + ridge + cheek + groove + roll + crease + fold - 0.09 * x * x;
  }
  const skinGeo = new THREE.PlaneGeometry(7.2, 5.6, 200, 160);
  { const p = skinGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.2; p.setY(i, y); p.setZ(i, skinZ(x, y)); }
    skinGeo.computeVertexNormals(); }
  const skinMat = new THREE.MeshPhysicalMaterial({ color: 0xdca690, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd2c2), specularIntensity: 0.8, envMapIntensity: 0.4 });
  skinMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;" + NOISE + `
float lashD(){ return vP.y - (-0.12 + 0.2 * (vP.x / 1.55) * (vP.x / 1.55)); }
float browD(){ float t = (vP.x - 0.25) / 2.1; return vP.y - (1.38 + 0.22 * (1.0 - t * t)); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float ld = lashD(), inEye = clamp(1.0 - pow(vP.x / 1.75, 2.0), 0.0, 1.0);
      float blot = fbm(vP.xy * 2.6), freck = smoothstep(0.72, 0.9, fbm(vP.xy * 9.0 + 3.0));
      vec3 c = diffuseColor.rgb * mix(vec3(0.9, 0.93, 0.98), vec3(1.07, 0.99, 0.93), blot);
      c *= 1.0 - freck * 0.07 * vec3(0.8, 1.0, 1.15);
      float lid = smoothstep(0.75, 0.0, ld) * step(0.0, ld) * inEye;
      c = mix(c, c * vec3(0.96, 0.9, 0.97), lid * 0.45);                         // thin lid skin: cooler, a little violet
      float red = exp(-pow((ld - 0.02) / 0.1, 2.0)) * inEye;
      c = mix(c, c * vec3(1.02, 0.72, 0.72), red * 0.6);                           // redness along the lash line
      c = mix(c, vec3(0.62, 0.28, 0.28), smoothstep(0.035, 0.0, abs(ld + 0.01)) * inEye * 0.55); // wet lid margin
      c = mix(c, c * vec3(1.0, 0.8, 0.82), exp(-pow(length(vP.xy - vec2(-1.62, -0.05)) / 0.22, 2.0)) * 0.7); // inner corner
      float crz = exp(-pow((vP.y - 0.8 + 0.3 * pow(vP.x / 1.55, 2.0)) / 0.08, 2.0)) * clamp(1.0 - pow(vP.x / 1.75, 2.0), 0.0, 1.0);
      c *= 1.0 - crz * 0.14;
      c *= 1.0 - smoothstep(0.07, 0.0, ld) * step(-0.005, ld) * inEye * 0.35;            // shade of the lash roots
      float sock = smoothstep(0.6, 1.6, length((vP.xy - vec2(0.0, 0.3)) * vec2(0.55, 1.0)));
      c *= mix(vec3(1.0), vec3(0.93, 0.88, 0.88), sock * (1.0 - smoothstep(0.9, 1.6, vP.y)));      // eye socket around the lid
      c *= 1.0 + 0.05 * exp(-pow((vP.y - 1.75) / 0.35, 2.0));                                       // brow bone catches the light
      c = mix(c, c * vec3(1.04, 0.9, 0.9), smoothstep(-0.7, -1.5, vP.y) * 0.5);                     // cheek flush
      float bm = exp(-pow(browD() / 0.24, 2.0)) * smoothstep(-2.0, -1.6, vP.x) * smoothstep(2.45, 2.0, vP.x);
      c = mix(c, c * vec3(0.84, 0.8, 0.8), bm * 0.55);                              // follicles and fine hairs under the brow
      diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      float pore = smoothstep(0.5, 0.9, vn(vP.xy * vec2(26.0, 24.0)));
      float oil = exp(-pow((lashD() - 0.35) / 0.3, 2.0)) * clamp(1.0 - pow(vP.x / 1.6, 2.0), 0.0, 1.0);
      roughnessFactor = clamp(roughnessFactor + pore * 0.12 - oil * 0.16 - smoothstep(0.03, 0.0, abs(lashD() + 0.01)) * 0.25, 0.22, 0.9);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { float ld2 = lashD(), wa = exp(-pow((ld2 - 0.62) / 0.35, 2.0)) * clamp(1.0 - pow(vP.x / 1.9, 2.0), 0.0, 1.0);
        float fade = 1.0 - smoothstep(0.004, 0.02, length(fwidth(vP.xy)));       // pores fade out where they would alias
        float h = -smoothstep(0.5, 0.9, vn(vP.xy * vec2(26.0, 24.0))) * 0.5 * fade
          + vn(vP.xy * 70.0) * 0.22 * fade
          + vn(vec2(vP.x * 5.0 + vP.y * 1.5, vP.y * 58.0)) * wa * 0.35 * (0.3 + fbm(vP.xy * 4.0))     // fine horizontal lid lines
          + vn(vec2(vP.x * 46.0, vP.y * 10.0 - vP.x * 6.0)) * 0.35 * smoothstep(1.4, 2.1, vP.x) * smoothstep(1.2, 0.2, abs(vP.y)); // outer-corner lines
        normal = bumpN(-vViewPosition, normal, h * 0.008); }`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { vec3 irr = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float l = dot(irr, vec3(0.3, 0.59, 0.11));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.5, 0.12, 0.06) * 0.2 * (0.45 + 0.55 * smoothstep(0.0, 0.6, l)); }`); // warm light bleeding through skin
  };
  const skin = new THREE.Mesh(skinGeo, skinMat); skin.receiveShadow = true; scene.add(skin);

  /* ---- under-eye gel pad: translucent hydrogel, glossy, thicker at the rim ---- */
  { const NU = 90, NV = 18, pos = [], rimA = [], idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1, v = j / NV, x = u * 1.75;
      const top = yL(Math.max(-EYE, Math.min(EYE, x))) - 0.08 + 0.06 * Math.abs(u) ** 3;
      const h = 0.78 * Math.sqrt(Math.max(0, 1 - u ** 6)) + 0.02;
      const y = top - h * v, side = Math.sqrt(Math.max(0, 1 - u ** 8)), bulge = Math.pow(Math.sin(Math.PI * v) * side, 0.45);
      pos.push(x, y, skinZ(x, y) + 0.006 + 0.03 * bulge);
      rimA.push(1 - Math.min(1, Math.sin(Math.PI * v) * side * 1.6));
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aR", new THREE.Float32BufferAttribute(rimA, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshPhysicalMaterial({ color: 0xff8fb8, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.8, depthWrite: false, envMapIntensity: 1.3, sheen: 0.3, sheenColor: new THREE.Color(0xffe0ec) });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aR; varying float vR; varying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvR = aR; vP = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vR; varying vec3 vP;" + NOISE)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = bumpN(-vViewPosition, normal, fbm(vP.xy * 5.0) * 0.012);")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0, 0.78, vR) * (0.92 + 0.12 * fbm(vP.xy * 3.0)); diffuseColor.a = mix(0.8, 0.97, smoothstep(0.0, 0.8, vR));");
    };
    const pad = new THREE.Mesh(g, m); pad.receiveShadow = true; pad.renderOrder = 2; scene.add(pad); }

  /* ---- lash template: tapered curved tube with a 0..1 length attribute (tips go translucent brown) ---- */
  function lashGeo(curl, r0, segs = 28, rad = 5) {
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(0, -t * (1 - 0.18 * curl * t), (0.16 + 0.1 * curl) * t + 0.62 * curl * t * t)); }
    const curve = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(curve, segs, r0, rad, false), p = geo.attributes.position, aT = new Float32Array(p.count);
    for (let i = 0; i <= segs; i++) { const c = curve.getPointAt(i / segs), k = Math.pow(1 - i / segs, 0.75) * 0.96 + 0.04;
      for (let j = 0; j <= rad; j++) { const n = i * (rad + 1) + j; aT[n] = i / segs; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); } }
    geo.setAttribute("aT", new THREE.BufferAttribute(aT, 1)); geo.computeVertexNormals(); return geo;
  }
  const keratin = (color, tip) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.15, clearcoatRoughness: 0.35, envMapIntensity: 0.4 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aT; varying float vT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvT = aT;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vT;")
        .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + vec3(${tip}), smoothstep(0.78, 1.0, vT));`);
    }; return m; };
  const lashMat = keratin(0xffffff, "0.016, 0.009, 0.005");
  const N = 108, F = 5, NN = 150;
  const ext = new THREE.InstancedMesh(lashGeo(1, 0.012), lashMat, N * F); ext.instanceMatrix.setUsage(THREE.DynamicDrawUsage); ext.castShadow = true; scene.add(ext);
  const natMat = keratin(0x1a1210, "0.014, 0.008, 0.005");
  const nat = new THREE.InstancedMesh(lashGeo(0.45, 0.0085), natMat, NN); nat.instanceMatrix.setUsage(THREE.DynamicDrawUsage); nat.castShadow = true; scene.add(nat);
  const browGeo = (() => { const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.012, 0.1, 0.006), new THREE.Vector3(0.035, 0.19, 0.014)];
    const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, 8, 0.0055, 4, false), p = g.attributes.position;
    for (let i = 0; i <= 8; i++) { const c = curve.getPointAt(i / 8), k = 1 - 0.85 * i / 8; for (let j = 0; j <= 4; j++) { const n = i * 5 + j; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); } }
    g.computeVertexNormals(); return g; })();
  const B = 1100, browMat = new THREE.MeshStandardMaterial({ color: 0x5a3b2b, roughness: 0.5, envMapIntensity: 0.7 });
  const brows = new THREE.InstancedMesh(browGeo, browMat, B); brows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); brows.castShadow = true; scene.add(brows);

  let rs = 7; const rnd = () => (rs = (rs * 16807) % 2147483647, (rs - 1) / 2147483646);
  const seedE = Array.from({ length: N * F }, () => [rnd(), rnd(), rnd(), rnd()]), seedN = Array.from({ length: NN }, () => [rnd(), rnd(), rnd()]), seedB = Array.from({ length: B }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]);
  const black = new THREE.Color(0x0a0807), brown = new THREE.Color(0x3a2115), pink = new THREE.Color(0xc23f86), plum = new THREE.Color(0x6a2260);
  const tmpC = new THREE.Color();
  for (let i = 0; i < B; i++) { const s = seedB[i]; brows.setColorAt(i, tmpC.setRGB(1, 1, 1).multiplyScalar((0.45 + s[4] * 0.8) * (s[0] < 0.15 ? 1.5 : 1))); }

  /* ---- target state from the builder ---- */
  const H = W.HANCED, cur = { grow: new Float32Array(N), len: new Float32Array(N).fill(0.4), fan: 1, thick: 1, lift: 0, browUp: 0, browNeat: 0.3, browDark: 0, show: 0 };
  let tgt = null, curlNow = 1, placeT = 0, needs = 3, lastLook = "";
  function target(look) {
    const full = look.svc === "full", fill = look.svc === "fill", before = look.mode === "before";
    const lashSvc = full || fill, set = look.set, len = new Float32Array(N);
    const style = full ? look.look : "natural";
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) * 2 - 1, w = (u + 1) / 2; let l = 1 - 0.22 * u * u;
      if (style === "doll") l = 1.14 - 0.42 * u * u;
      if (style === "cateye") l = 0.74 + 0.5 * Math.pow(w, 2.1) - 0.12 * (1 - w) * (1 - w);
      if (style === "wispy") l = (0.95 - 0.2 * u * u) * (i % 5 === 2 ? 1.3 : 1);
      len[i] = l;
    }
    const fan = set === "classic" ? 1 : set === "hybrid" ? 3 : 5, thick = set === "classic" ? 1 : set === "hybrid" ? 0.72 : 0.5;
    return {
      ext: lashSvc && !before ? 1 : 0, len, fan, thick, set, wispy: style === "wispy",
      curl: full ? { C: 0.85, CC: 1.05, D: 1.3 }[look.curl] : 1.05,
      colour: full ? look.colour : "black",
      lift: !before && (look.svc === "lift" || look.svc === "combo") ? 1 : 0,
      browUp: !before && (look.svc === "lami" || look.svc === "combo") ? 1 : 0,
      browNeat: before ? 0.25 : (look.svc === "waxtint" ? 1 : look.svc === "lami" || look.svc === "combo" ? 0.85 : 0.45),
      browDark: !before && (look.svc === "waxtint" || look.svc === "lami" || look.svc === "combo") ? 1 : 0,
      view: look.view
    };
  }
  H.onLook((look, visual) => {
    const t = target(look), sig = JSON.stringify([t.ext, t.fan, t.curl, t.colour, t.set, Array.from(t.len).slice(0, 6), t.lift]);
    if (visual && sig !== lastLook) { placeT = performance.now(); cur.grow.fill(0); }
    lastLook = sig; tgt = t; needs = 90;
    if (Math.abs(t.curl - curlNow) > 0.01) { curlNow = t.curl; ext.geometry.dispose(); ext.geometry = lashGeo(curlNow, 0.012); }
    for (let k = 0; k < N * F; k++) {
      const s = seedE[k];
      if (t.colour === "brown") tmpC.copy(brown); else if (t.colour === "colour") tmpC.copy(k % 3 === 0 ? pink : k % 4 === 1 ? plum : black); else tmpC.copy(black);
      tmpC.offsetHSL(0, 0, (s[2] - 0.5) * 0.015); ext.setColorAt(k, tmpC);
    }
    ext.instanceColor.needsUpdate = true;
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const DX = 2 * EYE * 0.97 / (N - 1);
  function layout() {
    const t = tgt; if (!t) return;
    // clumping: neighbouring tips lean together (wispy makes real spikes)
    const cs = t.wispy ? 5 : t.set === "classic" ? 3 : 4, ck = t.wispy ? 0.6 : t.set === "classic" ? 0.22 : 0.32;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) * 2 - 1, x = u * EYE * 0.97, y = yL(x), z = skinZ(x, y) + 0.01;
      const g = cur.grow[i], splay = u * 0.55, c = t.wispy ? i - (i % 5) + 2 : i - (i % cs) + (cs - 1) / 2;
      for (let f = 0; f < F; f++) {
        const k = i * F + f, s = seedE[k];
        const on = f < (t.fan === 3 ? (i % 2 ? 3 : 1) : t.fan) ? 1 : 0;
        const fanA = t.fan === 1 ? 0 : (f - (Math.min(t.fan, F) - 1) / 2) * (t.fan === 5 ? 0.085 : 0.12);
        const L = cur.len[i] * 1.02 * (f ? 0.88 + s[0] * 0.1 : 0.95 + s[1] * 0.08) * g * on;
        const clump = (c - i) * DX / Math.max(0.5, cur.len[i]) * ck * (0.6 + s[3] * 0.8);
        e.set(-0.1 + (s[0] - 0.5) * 0.14, (s[1] - 0.5) * 0.12, splay + fanA * (1 - 0.3 * ck) + clump + (s[2] - 0.5) * 0.07); q.setFromEuler(e);
        v.set(x + (f ? (s[1] - 0.5) * 0.018 : (s[3] - 0.5) * 0.008), y + (s[0] - 0.5) * 0.012, z + f * 0.002);
        const th = Math.max(0.001, cur.thick * on * Math.min(1, g * 3) * (0.85 + s[2] * 0.3));
        sc.set(th, Math.max(0.001, L), Math.max(0.001, L * (0.86 + s[3] * 0.28))); m4.compose(v, q, sc); ext.setMatrixAt(k, m4);
      }
    }
    // natural lashes in staggered rows (always there; a lash lift curls and darkens them)
    for (let i = 0; i < NN; i++) {
      const sn = seedN[i], u = Math.max(-1, Math.min(1, i / (NN - 1) * 2 - 1 + (sn[2] - 0.5) * 0.01)), x = u * EYE * 0.98, y = yL(x), z = skinZ(x, y);
      const Ln = 0.72 * (1 - 0.32 * u * u) * (0.7 + sn[0] * 0.4) * (i % 3 === 1 ? 0.8 : 1);
      e.set(-0.12 - cur.lift * 0.9 + (sn[1] - 0.5) * 0.22, (sn[2] - 0.5) * 0.1, u * 0.5 + (sn[0] - 0.5) * 0.16); q.setFromEuler(e);
      v.set(x, y + 0.004 + (i % 3) * 0.006, z + 0.008 - (i % 3) * 0.003);
      sc.set(0.8 + sn[2] * 0.4, Ln * (1 + cur.lift * 0.12), Ln * (0.8 + sn[1] * 0.4) * (1 + cur.lift * 0.9)); m4.compose(v, q, sc); nat.setMatrixAt(i, m4);
    }
    ext.instanceMatrix.needsUpdate = true; nat.instanceMatrix.needsUpdate = true;
    natMat.color.setHex(0x2a1c16).lerp(black, cur.lift);
    for (let i = 0; i < B; i++) {
      const s = seedB[i], a = s[0], x = -1.85 + a * 3.95;
      const hgt = 0.42 - 0.3 * a; // tall at the head, thin at the tail
      const yb = 1.22 + 0.3 * Math.sin(Math.PI * Math.pow(a, 0.75)) + (s[1] - 0.5) * hgt * (1.35 - cur.browNeat * 0.4);
      const stray = s[3] > 0.9 && cur.browNeat < 0.7 ? 1 : 0;
      const lean = (1 - cur.browUp) * (a < 0.18 ? 0.12 : -1.15 - a * 0.35 + (s[1] - 0.5) * 0.5) + cur.browUp * (-0.2 - a * 0.2) + (s[2] - 0.5) * 0.6 * (1.1 - cur.browNeat);
      e.set(0.2 + s[4] * 0.2, 0, lean); q.setFromEuler(e);
      const yy = yb + (stray ? (s[2] - 0.5) * 0.4 : 0); v.set(x, yy, skinZ(x, yy) + 0.004);
      const keep = stray && cur.browNeat > 0.7 ? 0 : 1, taper = a > 0.8 ? 1 - (a - 0.8) * 3 : 1, edge = 1 - Math.abs(s[1] - 0.5) * 0.9;
      const L = (1.3 + s[1] * 0.9) * edge * (a < 0.12 ? 0.6 + a * 3 : 1) * taper * keep * (1 + cur.browUp * 0.25) * cur.show;
      sc.set(Math.max(0.001, cur.show * (0.7 + s[4] * 0.6)), Math.max(0.001, L), 1); m4.compose(v, q, sc); brows.setMatrixAt(i, m4);
    }
    brows.instanceMatrix.needsUpdate = true;
    browMat.color.setHex(0x6a4836).lerp(new THREE.Color(0x3a2418), cur.browDark);
  }

  /* ---- lens pass: shallow focus on the lash line, filmic tone, warm grade, vignette, grain ---- */
  const gl2 = renderer.capabilities.isWebGL2;
  const half = gl2 && renderer.extensions.has("EXT_color_buffer_float");
  let rt = null, post = null;
  const lens = () => gl2 && R.getAttribute("data-tier") !== "low";
  if (gl2) {
    rt = new THREE.WebGLRenderTarget(1, 1, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    const taps = []; for (let i = 0; i < 24; i++) { const r = Math.sqrt((i + 0.5) / 24), a = i * 2.39996; taps.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    post = new THREE.ShaderMaterial({
      uniforms: { tCol: { value: rt.texture }, tDep: { value: rt.depthTexture }, px: { value: new THREE.Vector2() }, near: { value: cam.near }, far: { value: cam.far }, focus: { value: 9.8 }, aper: { value: 1 }, maxR: { value: 4 }, taps: { value: taps }, ldr: { value: half ? 0 : 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `precision highp float;
uniform sampler2D tCol, tDep; uniform vec2 px, taps[24]; uniform float near, far, focus, aper, maxR, ldr; varying vec2 vUv;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
float coc(vec2 uv){ float d = texture2D(tDep, uv).r; if (d > 0.9999) return 1.0; float s = lin(d) - focus; return clamp((s > 0.0 ? s * 1.25 : -s * 0.1) * aper, 0.0, 1.0); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  float c0 = coc(vUv); vec4 acc = texture2D(tCol, vUv); float wsum = 1.0;
  if (c0 > 0.04) for (int i = 0; i < 24; i++) { vec2 uv = vUv + taps[i] * px * maxR * c0; float w = clamp(coc(uv) * 2.0, 0.15, 1.0); acc += texture2D(tCol, uv) * w; wsum += w; }
  acc /= wsum;
  vec3 c = acc.a > 0.0 ? acc.rgb / acc.a : vec3(0.0);
  if (ldr < 0.5) c = aces(c * 1.08);
  c = pow(c, vec3(1.0 / 2.2));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, c * vec3(1.03, 1.0, 0.95), smoothstep(0.4, 0.9, lum));       // warm highlights (ring light on skin)
  c = mix(c, c * vec3(0.97, 0.96, 1.04), 1.0 - smoothstep(0.05, 0.4, lum)); // slightly cool shadows
  c = mix(vec3(lum), c, 0.94); c = (c - 0.5) * 1.06 + 0.5; c = c * 0.98 + 0.012;                               // soft photographic blacks, gentle saturation
  vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.55;
  c += (hash(gl_FragCoord.xy) - 0.5) * 0.028 * (1.0 - lum * 0.6);
  gl_FragColor = vec4(c * acc.a, acc.a);
}`,
      depthTest: false, depthWrite: false
    });
  }
  const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  if (post) { const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); quad.frustumCulled = false; postScene.add(quad); }
  const focusPt = new THREE.Vector3(0, yL(0) - 0.3, skinZ(0, yL(0)) + 0.32);
  function draw() {
    if (!post || !lens()) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
    cam.updateMatrixWorld(); v.copy(focusPt).applyMatrix4(cam.matrixWorldInverse);
    post.uniforms.focus.value = -v.z;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  }

  /* ---- camera: front or side, drag to turn (horizontal only; vertical drags scroll the page) ---- */
  let yaw = 0, yawT = 0, drag = null;
  canvas.addEventListener("pointerdown", ev => { drag = { x: ev.clientX, y: ev.clientY, yaw: yawT, h: null, id: ev.pointerId }; });
  canvas.addEventListener("pointermove", ev => {
    if (!drag) return; const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (drag.h === null && Math.hypot(dx, dy) > 8) { drag.h = Math.abs(dx) > Math.abs(dy); if (drag.h) canvas.setPointerCapture(drag.id); }
    if (drag.h) { yawT = Math.max(-0.9, Math.min(0.9, drag.yaw + dx / canvas.clientWidth * 2.2)); needs = 60; }
  });
  const end = () => { drag = null; };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("dblclick", () => { yawT = 0; needs = 60; });

  /* ---- size: real pixels, DPR by tier (1.5 cap for the 3D) ---- */
  let cw = 0, ch = 0;
  function dprFor() { const t = R.getAttribute("data-tier"), d = W.devicePixelRatio || 1; return t === "low" ? 1 : t === "mid" ? Math.min(d, 1.25) : Math.min(d, 1.5); }
  function size() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    const d = dprFor(); if (w === cw && h === ch && renderer.getPixelRatio() === d) return;
    cw = w; ch = h; renderer.setPixelRatio(d); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (rt) { const pw = Math.round(w * d), ph = Math.round(h * d); rt.setSize(pw, ph); post.uniforms.px.value.set(1 / pw, 1 / ph); post.uniforms.maxR.value = 3.2 * ph / 640; }
    key.shadow.mapSize.setScalar(R.getAttribute("data-tier") === "high" ? 2048 : 1024); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
    needs = Math.max(needs, 2);
  }
  new ResizeObserver(size).observe(stage); W.addEventListener("hanced:tier", () => { cw = 0; size(); });

  /* ---- loop: only on screen, only while something changes ---- */
  let visible = false, last = performance.now(), running = false;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (H.tint) H.tint.paused = visible; if (visible) { needs = Math.max(needs, 2); kick(); } }, { rootMargin: "150% 0px" });
  io.observe(stage);
  function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || D.hidden || !tgt) { running = false; return; }
    const kt = 1 - Math.pow(0.0025, dt), ea = (a, b) => a + (b - a) * kt;
    const t = tgt, since = (now - placeT) / 1000;
    for (let i = 0; i < N; i++) {
      const delay = 0.15 + i / N * 0.93, gT = t.ext * (since > delay ? 1 : 0);
      cur.grow[i] = ea(cur.grow[i], gT); cur.len[i] = ea(cur.len[i], t.len[i]);
    }
    cur.thick = ea(cur.thick, t.thick); cur.lift = ea(cur.lift, t.lift); cur.browUp = ea(cur.browUp, t.browUp);
    cur.browNeat = ea(cur.browNeat, t.browNeat); cur.browDark = ea(cur.browDark, t.browDark); cur.show = ea(cur.show, 1);
    yaw += (yawT + (t.view === "side" ? 1.15 : 0) - yaw) * (1 - Math.pow(0.004, dt));
    const r = 10.2, side = t.view === "side";
    cam.position.set(Math.sin(yaw) * r, side ? 0.05 : 0.35, Math.cos(yaw) * r);
    cam.lookAt(side ? 0.6 : 0, side ? -0.25 : 0.35, 0);
    layout();
    draw();
    needs--;
    const moving = Math.abs(yawT + (side ? 1.15 : 0) - yaw) > 0.0005 || since < 0.15 + 0.93 + 1.5;
    if (needs > 0 || moving || drag) requestAnimationFrame(loop); else running = false;
  }
  const wake = () => { needs = Math.max(needs, 60); kick(); };
  H.onLook(wake); canvas.addEventListener("pointerdown", wake); canvas.addEventListener("pointermove", () => { if (drag) kick(); });
  W.addEventListener("hanced:theme", wake);

  canvas.addEventListener("webglcontextlost", ev => { ev.preventDefault(); poster(); });
  canvas.addEventListener("webglcontextrestored", () => { stage.classList.remove("is-poster"); wake(); });

  /* ---- compile, first frame, then let the loader through ---- */
  size();
  const first = () => { cur.show = 1; yaw = 0; cam.position.set(0, 0.35, 10.2); cam.lookAt(0, 0.35, 0); layout(); draw(); ready(); };
  // compile for the target the frames really go to (a render target skips tone mapping, so its programs differ)
  if (post && lens()) renderer.setRenderTarget(rt);
  const compiled = renderer.compileAsync ? renderer.compileAsync(scene, cam).catch(() => {}) : Promise.resolve();
  renderer.setRenderTarget(null);
  compiled.then(first, first);
}

try { boot(); } catch (e) { console.warn("3D builder fallback:", e && e.message); poster(); ready(); }
