// ALPINE '86 — Upgrade #2: Botanical Multi-Archetype 3D Alpine Spruce Forest
// Real CC0 Poly Haven pine_bark 1K Photo-PBR + 1K Botanical Norway Spruce Bough PBR
// 3 distinct tree archetypes (Mature Tall Spruce, Snow-Laden Heavy Spruce, Wind-Swept Timberline Fir)
// Real 3D tapered woody branch limbs + crossed volumetric needle boughs + SpeedTree spherical bent normals
(function () {
  'use strict';

  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function loadTextureSafe(loader, url, isSRGB, repeatX, repeatY, maxAniso) {
    const tex = loader.load(url);
    tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
    if (isSRGB) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = Math.min(maxAniso || 4, 8);
    tex.needsUpdate = true;
    return tex;
  }

  // Build tapered 3D curved trunk + root flare + real 3D woody branch limbs & dead lower snags
  function buildTrunkAndLimbsGeo(cfg) {
    const pos = [], norm = [], uv = [], col = [], idx = [];
    const rnd = makeRng(cfg.seed);
    const segsR = 9, segsH = 10;
    const height = cfg.height;

    function trunkCenter(t) {
      return [
        Math.sin(t * Math.PI * 1.15 + cfg.bendPhase) * cfg.bendX + t * cfg.leanX,
        t * height,
        Math.cos(t * Math.PI * 0.95 + cfg.bendPhase) * cfg.bendZ - Math.cos(cfg.bendPhase) * cfg.bendZ + t * cfg.leanZ
      ];
    }

    // 1. Main fluted trunk
    for (let iy = 0; iy <= segsH; iy++) {
      const t = iy / segsH;
      const [bx, y, bz] = trunkCenter(t);
      const flare = 1.0 + 0.68 * Math.pow(Math.max(0, 1.0 - t / 0.17), 2.1);
      const r = (cfg.baseRadius * (1.0 - t * 0.89) + 0.024) * flare;
      for (let ix = 0; ix <= segsR; ix++) {
        const u = ix / segsR;
        const ang = u * Math.PI * 2.0;
        const flute = 1.0 + 0.18 * Math.sin(ang * 5.0 + cfg.seed) * Math.max(0, 1.0 - t / 0.24);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        pos.push(bx + ca * r * flute, y, bz + sa * r * flute);
        norm.push(ca, 0.10, sa);
        uv.push(u * 2.0, t * (height * 0.65));
        // Darker moss/wet base & darker upper inner-canopy shadow
        const sh = 0.56 + 0.36 * Math.sin(t * Math.PI * 0.7 + 0.2);
        col.push(sh, sh * 0.98, sh * 0.95);
      }
    }
    const stride = segsR + 1;
    for (let iy = 0; iy < segsH; iy++) {
      for (let ix = 0; ix < segsR; ix++) {
        const a = iy * stride + ix, b = a + 1, c = (iy + 1) * stride + ix, d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }

    // Helper: add a curved 3D woody branch limb (3 rings x 5 sides = 30 tris)
    function addWoodyLimb(ox, oy, oz, yaw, len, rBase, rTip, droop, arch, shade) {
      const baseI = pos.length / 3;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const rings = 3, sides = 5;
      for (let ri = 0; ri <= rings; ri++) {
        const rt = ri / rings;
        const dist = 0.10 + rt * len;
        const rr = rBase * (1.0 - rt) + rTip * rt;
        const cx = ox + cy * dist;
        const cyPos = oy - rt * droop - Math.sin(rt * Math.PI * 0.85) * arch;
        const cz = oz + sy * dist;
        for (let k = 0; k < sides; k++) {
          const ka = (k / sides) * Math.PI * 2.0;
          const nx = -sy * Math.cos(ka);
          const ny = Math.sin(ka);
          const nz = cy * Math.cos(ka);
          pos.push(cx + nx * rr, cyPos + ny * rr, cz + nz * rr);
          norm.push(nx, ny, nz);
          uv.push(k / sides, rt * len * 0.7);
          col.push(shade, shade * 0.94, shade * 0.88);
        }
      }
      for (let ri = 0; ri < rings; ri++) {
        for (let k = 0; k < sides; k++) {
          const k2 = (k + 1) % sides;
          const a = baseI + ri * sides + k;
          const b = baseI + ri * sides + k2;
          const c = baseI + (ri + 1) * sides + k;
          const d = baseI + (ri + 1) * sides + k2;
          idx.push(a, b, d, a, d, c);
        }
      }
    }

    // 2. Bare weathered lower dead-snag limbs (characteristic of real Alpine timberline!)
    const nSnags = cfg.deadSnags || 5;
    for (let i = 0; i < nSnags; i++) {
      const sy = cfg.snagMinY + (i / Math.max(1, nSnags - 1)) * (cfg.snagMaxY - cfg.snagMinY) + (rnd() * 0.22 - 0.11);
      const t = Math.min(1, sy / height);
      const [bx, , bz] = trunkCenter(t);
      const yaw = i * 2.39996 + rnd() * 0.55;
      const len = (0.55 + rnd() * 0.65) * cfg.widthScale;
      addWoodyLimb(bx, sy, bz, yaw, len, 0.052, 0.012, 0.28 + rnd() * 0.22, 0.08, 0.52);
    }

    // 3. Real 3D woody structural limbs supporting lower & mid foliage whorls
    for (let wIdx = 0; wIdx < cfg.whorls.length; wIdx++) {
      const [wy, count, length, , dSlope, aDroop, , tt] = cfg.whorls[wIdx];
      if (tt > 0.66) continue; // upper whorls have thin hidden twigs
      const t = Math.min(1, wy / height);
      const [bx, , bz] = trunkCenter(t);
      const yawOff = wIdx * 0.61 + cfg.seed * 0.13;
      const limbCount = Math.min(count, 4);
      for (let k = 0; k < limbCount; k++) {
        const yaw = yawOff + (k / limbCount) * Math.PI * 2.0 + (rnd() * 0.28 - 0.14);
        const limbLen = length * (0.68 + rnd() * 0.14);
        const rB = 0.068 * (1.0 - tt * 0.55);
        addWoodyLimb(bx, wy - 0.06, bz, yaw, limbLen, rB, 0.015, dSlope * 0.85, aDroop * 0.75, 0.56);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // Build volumetric 3D multi-layered needle boughs + SpeedTree spherical bent normals
  function buildFoliageGeo(cfg) {
    const pos = [], norm = [], uv = [], col = [], idx = [];
    const rnd = makeRng(cfg.seed + 777);
    const height = cfg.height;

    function trunkCenter(t) {
      return [
        Math.sin(t * Math.PI * 1.15 + cfg.bendPhase) * cfg.bendX + t * cfg.leanX,
        t * height,
        Math.cos(t * Math.PI * 0.95 + cfg.bendPhase) * cfg.bendZ - Math.cos(cfg.bendPhase) * cfg.bendZ + t * cfg.leanZ
      ];
    }

    function addFrondCard(ox, oy, oz, yaw, length, width, downSlope, archDroop, tipCurl, tierT, roll, cupDepth, vShift) {
      const baseI = pos.length / 3;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const crR = Math.cos(roll), srR = Math.sin(roll);
      const cols = [-1.0, 0.0, 1.0];
      const rows = [0.0, 0.35, 0.70, 1.0];

      for (let rI = 0; rI < 4; rI++) {
        const v = rows[rI];
        const dist = v * length;
        const yCurve = vShift - v * downSlope - Math.sin(v * Math.PI * 0.86) * archDroop + Math.pow(v, 3.0) * tipCurl;
        const wEnv = width * (0.58 + 0.52 * Math.sin(v * Math.PI * 0.86 + 0.14));
        for (let cI = 0; cI < 3; cI++) {
          const sSide = cols[cI];
          // Natural arched cross-section (downward-cupped spruce frond)
          const lyLocal = sSide === 0 ? 0.04 * width : -cupDepth * width * (1.0 - 0.32 * v);
          const lzLocal = sSide * wEnv * 0.5;
          const ly = yCurve + lyLocal * crR - lzLocal * srR;
          const lz = lyLocal * srR + lzLocal * crR;
          const px = ox + cy * dist - sy * lz;
          const py = oy + ly;
          const pz = oz + sy * dist + cy * lz;
          pos.push(px, py, pz);

          // Initial local normal (will be blended with spherical crown normal below)
          const nx = cy * (0.42 + 0.36 * v) - sy * sSide * 0.34;
          const ny = 0.72 - 0.14 * Math.abs(sSide) + 0.18 * tierT;
          const nz = sy * (0.42 + 0.36 * v) + cy * sSide * 0.34;
          const invN = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
          norm.push(nx * invN, ny * invN, nz * invN);

          uv.push(cI * 0.5, v);

          // Deep interior branch AO -> crisp sunlit outer tips
          const radAO = 0.34 + 0.66 * Math.pow(v, 0.68);
          const tierAO = 0.62 + 0.40 * tierT;
          const vRand = 0.94 + rnd() * 0.12;
          // Natural muted deep Alpine spruce green (neutralized so photo-bough color shines!)
          col.push(
            0.88 * radAO * tierAO * vRand,
            0.94 * radAO * tierAO * vRand,
            0.90 * radAO * tierAO * vRand
          );
        }
      }

      for (let rI = 0; rI < 3; rI++) {
        for (let cI = 0; cI < 2; cI++) {
          const a = baseI + rI * 3 + cI, b = a + 1, c = baseI + (rI + 1) * 3 + cI, d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
    }

    // Build irregular multi-whorl volumetric boughs
    cfg.whorls.forEach(([wy, count, length, width, dSlope, aDroop, curl, tt], wIdx) => {
      const yawOff = wIdx * 0.61 + cfg.seed * 0.13;
      for (let k = 0; k < count; k++) {
        // Organic wind-swept gaps on timberline/mature trees
        if (cfg.gapChance > 0 && tt < 0.72 && rnd() < cfg.gapChance) continue;

        const yaw = yawOff + (k / count) * Math.PI * 2.0 + (rnd() * 0.38 - 0.19);
        const lVar = length * (0.78 + rnd() * 0.38);
        const wVar = width * (0.86 + rnd() * 0.26);
        const yVar = wy + (rnd() * 0.30 - 0.15);
        const roll = rnd() * 0.46 - 0.23;
        const th = Math.min(1.0, yVar / height);
        const [ox, , oz] = trunkCenter(th);

        // 1. Primary drooping bough frond
        addFrondCard(ox, yVar, oz, yaw, lVar, wVar, dSlope, aDroop, curl, tt, roll, 0.30, 0.0);

        // 2. Volumetric cross-angled upper fin on lower/mid boughs (kills flat-card look from EVERY angle!)
        if (tt < 0.78 && (k % 2 === 0 || lVar > 1.5)) {
          const crossRoll = (rnd() > 0.5 ? 1 : -1) * (0.58 + rnd() * 0.28);
          addFrondCard(
            ox, yVar + 0.09, oz,
            yaw + (rnd() * 0.22 - 0.11),
            lVar * 0.86, wVar * 0.78,
            dSlope * 0.90, aDroop * 0.82, curl * 1.15,
            Math.min(1.0, tt + 0.06), crossRoll, 0.18, 0.04
          );
        }

        // 3. Outer feathery lateral sub-bough on wide lower whorls
        if (tt < 0.55 && lVar > 1.75) {
          const subSide = (k % 2 === 0 ? 1 : -1);
          const subYaw = yaw + subSide * (0.34 + rnd() * 0.18);
          const sx = ox + Math.cos(yaw) * (lVar * 0.32);
          const sz = oz + Math.sin(yaw) * (lVar * 0.32);
          const sy = yVar - dSlope * 0.30;
          addFrondCard(
            sx, sy, sz, subYaw,
            lVar * 0.62, wVar * 0.68,
            dSlope * 0.72, aDroop * 0.65, curl * 1.1,
            tt, subSide * 0.32, 0.22, 0.0
          );
        }
      }
    });

    // Organic spire leader crown at the very top
    const [topX, topY, topZ] = trunkCenter(0.98);
    for (let k = 0; k < 5; k++) {
      const yaw = k * (Math.PI * 2 / 5) + rnd() * 0.25;
      addFrondCard(topX, topY - 0.18, topZ, yaw, 0.34, 0.34, -0.78, 0.02, 0.05, 1.0, 0.0, 0.12, 0.0);
    }

    // SpeedTree / Forza Horizon Spherical Bent Normals:
    // Blend 55% outward crown-ellipsoid normal so foliage shades as a lush volumetric canopy!
    const crownMidY = height * 0.48;
    const crownHalfH = Math.max(1.0, height * 0.48);
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
      let sx = px;
      let sy = (py - crownMidY) / crownHalfH * 1.65 + 0.42;
      let sz = pz;
      const sLen = Math.hypot(sx, sy, sz) || 1.0;
      sx /= sLen; sy /= sLen; sz /= sLen;

      let nx = norm[i] * 0.45 + sx * 0.55;
      let ny = norm[i + 1] * 0.45 + sy * 0.55;
      let nz = norm[i + 2] * 0.45 + sz * 0.55;
      const nLen = Math.hypot(nx, ny, nz) || 1.0;
      norm[i] = nx / nLen;
      norm[i + 1] = ny / nLen;
      norm[i + 2] = nz / nLen;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }

  // 3 Distinct Botanical Alpine Spruce Archetypes
  const ARCHETYPES = [
    // Archetype 0: Mature Tall Alpine Spruce (Picea abies) — tall, exposed lower snags, deep organic whorls
    {
      name: 'mature_spruce',
      seed: 198601,
      height: 9.4,
      baseRadius: 0.30,
      widthScale: 1.0,
      bendX: 0.09, bendZ: 0.06, bendPhase: 0.4,
      leanX: 0.08, leanZ: -0.04,
      deadSnags: 6, snagMinY: 0.85, snagMaxY: 2.35,
      gapChance: 0.10,
      whorls: [
        [2.35, 7, 2.75, 1.85, 1.05, 0.40, 0.34, 0.05],
        [3.00, 7, 2.55, 1.74, 0.98, 0.36, 0.30, 0.14],
        [3.68, 7, 2.32, 1.62, 0.90, 0.33, 0.28, 0.24],
        [4.36, 6, 2.08, 1.50, 0.82, 0.30, 0.26, 0.35],
        [5.05, 6, 1.82, 1.36, 0.74, 0.26, 0.24, 0.46],
        [5.72, 6, 1.56, 1.22, 0.64, 0.22, 0.20, 0.57],
        [6.38, 5, 1.30, 1.06, 0.54, 0.18, 0.16, 0.68],
        [7.02, 5, 1.02, 0.90, 0.42, 0.14, 0.13, 0.78],
        [7.62, 5, 0.76, 0.74, 0.30, 0.10, 0.10, 0.87],
        [8.18, 4, 0.54, 0.56, 0.18, 0.06, 0.08, 0.93],
        [8.72, 4, 0.34, 0.40, 0.08, 0.03, 0.06, 0.97]
      ]
    },
    // Archetype 1: Heavy Snow-Laden Alpine Spruce — low sweeping skirt, heavier droop, dense snow-catching crown
    {
      name: 'snow_heavy_spruce',
      seed: 198602,
      height: 8.2,
      baseRadius: 0.28,
      widthScale: 1.08,
      bendX: 0.06, bendZ: 0.07, bendPhase: 1.7,
      leanX: -0.05, leanZ: 0.06,
      deadSnags: 4, snagMinY: 0.65, snagMaxY: 1.45,
      gapChance: 0.06,
      whorls: [
        [1.55, 8, 2.85, 1.98, 1.22, 0.48, 0.22, 0.04],
        [2.20, 8, 2.65, 1.88, 1.14, 0.44, 0.22, 0.13],
        [2.85, 7, 2.40, 1.76, 1.04, 0.40, 0.22, 0.23],
        [3.52, 7, 2.12, 1.62, 0.92, 0.35, 0.20, 0.34],
        [4.18, 6, 1.84, 1.46, 0.80, 0.30, 0.18, 0.46],
        [4.84, 6, 1.56, 1.30, 0.68, 0.25, 0.16, 0.58],
        [5.50, 5, 1.26, 1.12, 0.54, 0.20, 0.14, 0.70],
        [6.12, 5, 0.98, 0.94, 0.40, 0.15, 0.12, 0.80],
        [6.72, 5, 0.72, 0.76, 0.26, 0.10, 0.10, 0.89],
        [7.26, 4, 0.48, 0.56, 0.14, 0.05, 0.08, 0.95],
        [7.72, 4, 0.30, 0.38, 0.06, 0.02, 0.06, 0.98]
      ]
    },
    // Archetype 2: Wind-Swept Timberline Fir — gnarly exposed lower trunk, ragged asymmetric mountain crown
    {
      name: 'timberline_fir',
      seed: 198603,
      height: 7.8,
      baseRadius: 0.26,
      widthScale: 0.92,
      bendX: 0.16, bendZ: 0.09, bendPhase: 2.9,
      leanX: 0.24, leanZ: 0.10,
      deadSnags: 7, snagMinY: 0.80, snagMaxY: 2.65,
      gapChance: 0.18,
      whorls: [
        [2.70, 6, 2.30, 1.68, 0.86, 0.32, 0.34, 0.08],
        [3.35, 6, 2.15, 1.60, 0.80, 0.30, 0.32, 0.19],
        [4.00, 6, 1.92, 1.48, 0.72, 0.26, 0.28, 0.32],
        [4.65, 5, 1.68, 1.34, 0.64, 0.22, 0.24, 0.46],
        [5.28, 5, 1.40, 1.18, 0.52, 0.18, 0.20, 0.60],
        [5.90, 5, 1.10, 1.00, 0.40, 0.14, 0.16, 0.74],
        [6.48, 4, 0.80, 0.80, 0.26, 0.10, 0.12, 0.86],
        [7.02, 4, 0.52, 0.58, 0.14, 0.05, 0.08, 0.94],
        [7.44, 4, 0.30, 0.38, 0.06, 0.02, 0.06, 0.98]
      ]
    }
  ];

  function buildForest(opts) {
    const {
      scene,
      renderer,
      treePositions,
      attachAAATrunkWindShader,
      attachFoliageSSSShader,
      getContactAOTexture,
      fallbackBarkMaps,
      fallbackBoughMaps,
      potatoHalfInstanced,
      potatoHideMeshes
    } = opts;

    const maxAniso = (renderer && renderer.capabilities) ? Math.min(renderer.capabilities.getMaxAnisotropy(), 8) : 4;
    const isFileProto = (typeof location !== 'undefined' && location.protocol === 'file:');
    const texLoader = new THREE.TextureLoader();

    // Load real CC0 Poly Haven pine_bark 1K Photo-PBR + 1K Botanical Spruce Bough PBR
    let barkMap, barkNor, barkRough, boughMap, boughNor, boughRough;
    if (!isFileProto) {
      barkMap = loadTextureSafe(texLoader, 'assets/textures/pine_bark_diff_1k.webp', true, 2, 4, maxAniso);
      barkNor = loadTextureSafe(texLoader, 'assets/textures/pine_bark_nor_gl_1k.webp', false, 2, 4, maxAniso);
      barkRough = loadTextureSafe(texLoader, 'assets/textures/pine_bark_rough_1k.webp', false, 2, 4, maxAniso);

      boughMap = loadTextureSafe(texLoader, 'assets/textures/spruce_bough_diff_1k.webp', true, 1, 1, maxAniso);
      boughNor = loadTextureSafe(texLoader, 'assets/textures/spruce_bough_nor_gl_1k.webp', false, 1, 1, maxAniso);
      boughRough = loadTextureSafe(texLoader, 'assets/textures/spruce_bough_rough_1k.webp', false, 1, 1, maxAniso);
    } else {
      barkMap = fallbackBarkMaps.map;
      barkNor = fallbackBarkMaps.normalMap;
      barkRough = null;
      boughMap = fallbackBoughMaps.map;
      boughNor = fallbackBoughMaps.normalMap;
      boughRough = null;
    }

    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkMap,
      normalMap: barkNor,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: barkRough,
      vertexColors: true,
      roughness: barkRough ? 1.0 : 0.94,
      metalness: 0.0,
      envMapIntensity: 0.35
    });
    if (attachAAATrunkWindShader) attachAAATrunkWindShader(trunkMat);

    const leafMat = new THREE.MeshStandardMaterial({
      map: boughMap,
      normalMap: boughNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: boughRough,
      vertexColors: true,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: boughRough ? 1.0 : 0.88,
      metalness: 0.0,
      envMapIntensity: 0.42
    });
    if (attachFoliageSSSShader) attachFoliageSSSShader(leafMat);

    // Partition treePositions deterministically across the 3 archetypes
    const buckets = [[], [], []];
    treePositions.forEach((t, idx) => {
      const h = Math.abs(Math.sin(idx * 12.9898 + t.p.x * 0.17 + t.p.z * 0.31) * 43758.5453) % 1;
      const archIdx = h < 0.44 ? 0 : (h < 0.80 ? 1 : 2);
      buckets[archIdx].push({ t, origIdx: idx, h });
    });

    const dummy = new THREE.Object3D();
    const cTree = new THREE.Color();
    const createdMeshes = [];

    // Ground Contact AO discs (1 shared InstancedMesh for all trees)
    const treeAOGeo = new THREE.PlaneGeometry(6.0, 6.0);
    treeAOGeo.rotateX(-Math.PI / 2);
    const treeAOMat = new THREE.MeshBasicMaterial({
      map: getContactAOTexture(),
      transparent: true,
      opacity: 0.64,
      depthWrite: false
    });
    const treeAOs = new THREE.InstancedMesh(treeAOGeo, treeAOMat, treePositions.length);
    treePositions.forEach((t, idx) => {
      dummy.position.set(t.p.x, t.p.y + 0.12, t.p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      treeAOs.setMatrixAt(idx, dummy.matrix);
    });
    treeAOs.instanceMatrix.needsUpdate = true;
    potatoHideMeshes.push(treeAOs);
    scene.add(treeAOs);

    // Create 3 Trunk+Limb + 3 Foliage InstancedMeshes (just 6 total draw calls!)
    ARCHETYPES.forEach((cfg, archIdx) => {
      const list = buckets[archIdx];
      if (!list.length) return;

      const trunkGeo = buildTrunkAndLimbsGeo(cfg);
      const foliageGeo = buildFoliageGeo(cfg);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
      const leaves = new THREE.InstancedMesh(foliageGeo, leafMat, list.length);

      list.forEach(({ t, origIdx, h }, i) => {
        // Subtle natural non-uniform scale & slight alpine slope lean so every tree is unique
        const sY = t.scale * (0.90 + ((origIdx * 37) % 100) / 420);
        const sXZ = t.scale * (0.88 + ((origIdx * 53) % 100) / 380);
        const tiltX = (((origIdx * 19) % 100) / 100 - 0.5) * 0.08;
        const tiltZ = (((origIdx * 29) % 100) / 100 - 0.5) * 0.08;

        dummy.position.set(t.p.x, t.p.y - 0.18, t.p.z);
        dummy.rotation.set(tiltX, origIdx * 2.39996, tiltZ);
        dummy.scale.set(sXZ, sY, sXZ);
        dummy.updateMatrix();

        trunks.setMatrixAt(i, dummy.matrix);
        leaves.setMatrixAt(i, dummy.matrix);

        // Realistic Alpine spruce per-instance tone (deep blue-spruce -> muted forest fir -> frosty high-alt tint)
        const tint = (h * 7.3) % 1;
        if (tint < 0.35) {
          cTree.setRGB(0.90, 0.97, 0.96); // cool blue-spruce
        } else if (tint < 0.72) {
          cTree.setRGB(0.97, 0.99, 0.93); // classic Norway spruce
        } else {
          cTree.setRGB(1.02, 0.97, 0.89); // sunlit warm mountain pine
        }
        cTree.lerp(new THREE.Color(0xdbe9f8), t.snow * 0.42);
        leaves.setColorAt(i, cTree);
      });

      trunks.instanceMatrix.needsUpdate = true;
      leaves.instanceMatrix.needsUpdate = true;
      if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;

      trunks.castShadow = true;
      trunks.receiveShadow = true;
      leaves.castShadow = true;
      leaves.receiveShadow = true;

      trunks.userData.fullCount = trunks.count;
      leaves.userData.fullCount = leaves.count;
      potatoHalfInstanced.push(trunks, leaves);
      scene.add(trunks, leaves);
      createdMeshes.push(trunks, leaves);
    });

    console.log('[AlpineTrees] Built 3 botanical spruce archetypes (' +
      buckets.map((b, i) => ARCHETYPES[i].name + ':' + b.length).join(', ') +
      ') with CC0 Poly Haven pine_bark PBR + 1K botanical spruce bough PBR');

    return { createdMeshes, treeAOs };
  }

  window.AlpineTrees = {
    buildForest,
    ARCHETYPES
  };
})();
