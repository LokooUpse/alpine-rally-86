// ALPINE '86 — Upgrade #4: Roadside Alpine Rally Set Dressing
// Adds lived-in Dirt Rally 2.0 Monte Carlo / GTA 5 pass details in ~9 batched draw calls:
//   1. Sculpted snow-plow berms (roadside snowbanks with slushy inner edge + sunlit snow crest)
//   2. Iconic French/Swiss orange-tipped Alpine snow-marker poles (Balises de neige)
//   3. Hairpin Group B rally red/white spectator tape + stakes + hay bales & tire buffers
//   4. Weathered timber Alpine utility poles with cross-arms & sagging catenary wires near villages
//   5. Cut-corner rally tire ruts in shoulder snow on sweeping curves & hairpins
(function () {
  'use strict';

  function makeRallyTapeTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#d62222';
    for (let x = -64; x < 320; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 32, 0);
      ctx.lineTo(x + 12, 64);
      ctx.lineTo(x - 20, 64);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle grime / crease
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillRect(0, 58, 256, 6);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function makeSnowPoleTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const ctx = c.getContext('2d');
    // Weathered timber lower shaft
    ctx.fillStyle = '#8b7359';
    ctx.fillRect(0, 92, 64, 164);
    // Subtle wood grain streaks
    ctx.fillStyle = 'rgba(42,30,18,0.22)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i * 7) % 60, 92, 2, 164);
    }
    // High-vis fluorescent Alpine orange top section
    ctx.fillStyle = '#ff5412';
    ctx.fillRect(0, 0, 64, 92);
    // Crisp black & retro-reflective white snow-depth bands
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 28, 64, 14);
    ctx.fillStyle = '#f5f8fc';
    ctx.fillRect(0, 42, 64, 18);
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 60, 64, 12);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function makeHayBaleTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b9934c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      const len = 14 + (i % 24);
      const ang = ((i % 11) - 5) * 0.08;
      ctx.strokeStyle = i % 3 === 0 ? '#d8b468' : (i % 3 === 1 ? '#8d6c31' : '#cfa85b');
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    // Baling twine straps
    ctx.fillStyle = '#4f3a20';
    ctx.fillRect(0, 68, 256, 7);
    ctx.fillRect(0, 182, 256, 7);
    // Light alpine snow dusting on top edge
    const g = ctx.createLinearGradient(0, 0, 0, 48);
    g.addColorStop(0, 'rgba(236,244,252,0.78)');
    g.addColorStop(1, 'rgba(236,244,252,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function makeTireRutTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);
    // Twin slushy tire tracks cutting into snow shoulder
    const drawTrack = (cx) => {
      const g = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
      g.addColorStop(0, 'rgba(72,82,94,0.0)');
      g.addColorStop(0.28, 'rgba(54,64,76,0.55)');
      g.addColorStop(0.5, 'rgba(38,46,56,0.72)');
      g.addColorStop(0.72, 'rgba(54,64,76,0.55)');
      g.addColorStop(1, 'rgba(72,82,94,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 24, 0, 48, 256);
      // Rally tread chevrons
      ctx.fillStyle = 'rgba(28,34,42,0.38)';
      for (let y = 0; y < 256; y += 16) {
        ctx.fillRect(cx - 12, y, 10, 5);
        ctx.fillRect(cx + 2, y + 8, 10, 5);
      }
    };
    drawTrack(34);
    drawTrack(94);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function buildSetDressing(opts) {
    const {
      scene,
      trackFrames,
      TRACK_SAMPLES,
      ROAD_HALF_WIDTH,
      NoiseKit,
      attachSnowSSSShader,
      potatoHalfInstanced,
      potatoHideMeshes
    } = opts;

    const group = new THREE.Group();
    group.name = 'alpine_set_dressing';
    const dummy = new THREE.Object3D();
    const tmpP = new THREE.Vector3();
    const tmpQ = new THREE.Vector3();

    // =========================================================================
    // 1. SCULPTED PLOWED ROADSIDE SNOWBANKS (1 merged draw call, both sides)
    // =========================================================================
    {
      const pos = [], uv = [], col = [], idx = [];
      let vOff = 0;
      const profile = [
        // [latExtra, heightMul, colorR, colorG, colorB]
        [0.05, -0.06, 0.82, 0.86, 0.91], // soft feathered snow-slush apron blending into shoulder
        [0.55,  0.42, 0.91, 0.95, 0.99], // gentle wind-swept snowbank rise
        [1.22,  0.96, 0.97, 0.99, 1.00], // soft rounded sunlit snowdrift crest
        [2.05,  0.62, 0.93, 0.96, 0.99], // wide outer drift pillow
        [3.10, -0.45, 0.86, 0.90, 0.96]  // buried deeply into slope terrain
      ];
      const nProf = profile.length;

      for (const side of [-1, 1]) {
        // Build continuous strips, breaking cleanly before bridges & tunnels
        let run = [];
        const flushRun = () => {
          if (run.length < 3) { run = []; return; }
          const base = vOff;
          for (let r = 0; r < run.length; r++) {
            const f = run[r];
            // Taper smoothly at start & end of each snowbank strip
            const endFade = Math.min(1, r / 2.5, (run.length - 1 - r) / 2.5);
            const nDrift = NoiseKit.fbm2D(f.pos.x * 0.048 + side * 3.1, f.pos.z * 0.048, 3, 0);
            const nWave  = NoiseKit.fbm2D(f.pos.x * 0.13 - side * 5.7, f.pos.z * 0.13, 2, 0);
            // Organic undulating snowdrifts (tall pillowy drifts on mountain wall, low soft berms under guardrails)
            const isCliff = (side === f.cliffSide);
            const driftBreak = Math.max(0.18, Math.pow(nDrift, 1.35) * 1.45);
            const bankH = (isCliff ? 0.28 : 0.68) * driftBreak * (0.75 + 0.50 * nWave) * endFade;
            const latBase = ROAD_HALF_WIDTH + (isCliff ? 0.72 : 0.56) + (nWave - 0.5) * 0.55;

            for (let k = 0; k < nProf; k++) {
              const [dLat, hMul, cr, cg, cb] = profile[k];
              const lat = side * (latBase + dLat * (0.78 + 0.52 * nDrift));
              const wx = f.pos.x + f.right.x * lat;
              const wz = f.pos.z + f.right.z * lat;
              const wy = f.pos.y - 0.05 + hMul * bankH;
              pos.push(wx, wy, wz);
              uv.push(k / (nProf - 1), r * 0.45);
              col.push(cr, cg, cb);
            }
          }
          for (let r = 0; r < run.length - 1; r++) {
            for (let k = 0; k < nProf - 1; k++) {
              const a = base + r * nProf + k;
              const b = a + 1;
              const c = base + (r + 1) * nProf + k;
              const d = c + 1;
              if (side > 0) idx.push(a, c, b, b, c, d);
              else idx.push(a, b, c, b, d, c);
            }
          }
          vOff += run.length * nProf;
          run = [];
        };

        for (let i = 4; i < TRACK_SAMPLES - 4; i += 2) {
          const f = trackFrames[i];
          const blocked = f.isBridge || f.isTunnel || f.bridgeBlend > 0.08 || f.tunnelBlend > 0.08;
          if (blocked) {
            flushRun();
          } else {
            run.push(f);
          }
        }
        flushRun();
      }

      if (pos.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(idx);
        g.computeVertexNormals();

        const isFileProto = (typeof location !== 'undefined' && location.protocol === 'file:');
        let snowMap = null, snowNor = null, snowRough = null;
        if (!isFileProto) {
          const tl = new THREE.TextureLoader();
          const mkTex = (u, srgb) => {
            const tx = tl.load(u);
            tx.wrapS = THREE.RepeatWrapping; tx.wrapT = THREE.RepeatWrapping;
            tx.repeat.set(1.5, 1.5);
            if (srgb) tx.encoding = THREE.sRGBEncoding;
            return tx;
          };
          snowMap = mkTex('assets/textures/snow_02_diff_2k.webp', true);
          snowNor = mkTex('assets/textures/snow_02_nor_gl_2k.webp', false);
          snowRough = mkTex('assets/textures/snow_02_rough_2k.webp', false);
        }
        const bankMat = new THREE.MeshStandardMaterial({
          map: snowMap,
          normalMap: snowNor,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: snowRough,
          vertexColors: true,
          roughness: snowRough ? 1.0 : 0.74,
          metalness: 0.0,
          envMapIntensity: 0.52
        });
        if (attachSnowSSSShader) attachSnowSSSShader(bankMat, 0.0);
        const bankMesh = new THREE.Mesh(g, bankMat);
        bankMesh.receiveShadow = true;
        bankMesh.castShadow = false;
        group.add(bankMesh);
      }
    }

    // =========================================================================
    // 2. ICONIC ORANGE-TIPPED ALPINE SNOW-MARKER POLES (Balises de neige)
    // =========================================================================
    {
      const poleList = [];
      for (let i = 8; i < TRACK_SAMPLES - 8; i += 5) {
        const f = trackFrames[i];
        if (f.isBridge || f.isTunnel || f.bridgeBlend > 0.12 || f.tunnelBlend > 0.12) continue;
        // Alternate sides on straights, both sides on sweeping bends for crisp Alpine road-reading
        const sharp = Math.abs(f.curvature) > 0.04;
        const sides = sharp ? [-1, 1] : [(i % 10 === 0) ? 1 : -1];
        for (const s of sides) {
          const lat = s * (ROAD_HALF_WIDTH + 0.62);
          poleList.push({
            x: f.pos.x + f.right.x * lat,
            y: f.pos.y - 0.12,
            z: f.pos.z + f.right.z * lat,
            leanX: ((i * 17 + s * 5) % 10 - 5) * 0.012,
            leanZ: ((i * 23 + s * 7) % 10 - 5) * 0.012,
            yaw: i * 1.3 + s
          });
        }
      }

      if (poleList.length > 0) {
        const poleGeo = new THREE.CylinderGeometry(0.036, 0.046, 2.35, 6, 1);
        poleGeo.translate(0, 1.175, 0);
        const poleMat = new THREE.MeshStandardMaterial({
          map: makeSnowPoleTexture(),
          roughness: 0.62,
          metalness: 0.05
        });
        const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleList.length);
        poleList.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.leanX, p.yaw, p.leanZ);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poles.setMatrixAt(i, dummy.matrix);
        });
        poles.instanceMatrix.needsUpdate = true;
        poles.castShadow = true;
        poles.userData.fullCount = poles.count;
        potatoHalfInstanced.push(poles);
        group.add(poles);
      }
    }

    // =========================================================================
    // 3. HAIRPIN GROUP B RALLY TAPE, STAKES & HAY-BALE BUFFERS
    // =========================================================================
    {
      const stakePositions = [];
      const balePositions = [];
      const tapePos = [], tapeUV = [], tapeIdx = [];
      let tapeVOff = 0;

      // Collect contiguous hairpin outside arcs
      let arc = [];
      const flushArc = () => {
        if (arc.length < 3) { arc = []; return; }
        const pts = [];
        for (let a = 0; a < arc.length; a++) {
          const { f, outside } = arc[a];
          const lat = outside * (ROAD_HALF_WIDTH + 1.65);
          const px = f.pos.x + f.right.x * lat;
          const py = f.pos.y - 0.08;
          const pz = f.pos.z + f.right.z * lat;
          pts.push(new THREE.Vector3(px, py, pz));
          stakePositions.push({ x: px, y: py, z: pz, yaw: Math.atan2(f.tangent.x, f.tangent.z) });

          // Place weathered Group B hay bales in pairs near the hairpin apex
          if (a % 2 === 1 && a > 0 && a < arc.length - 1) {
            const bLat = outside * (ROAD_HALF_WIDTH + 1.28);
            balePositions.push({
              x: f.pos.x + f.right.x * bLat,
              y: f.pos.y + 0.24,
              z: f.pos.z + f.right.z * bLat,
              yaw: Math.atan2(f.tangent.x, f.tangent.z) + ((a % 3) - 1) * 0.09
            });
          }
        }

        // String red/white striped FIA rally tape with natural catenary sag between stakes
        for (let a = 0; a < pts.length - 1; a++) {
          const p0 = pts[a], p1 = pts[a + 1];
          const segDist = p0.distanceTo(p1);
          if (segDist > 18) continue;
          const sub = 4;
          const base = tapeVOff;
          for (let s = 0; s <= sub; s++) {
            const t = s / sub;
            const sag = Math.sin(t * Math.PI) * Math.min(0.14, segDist * 0.018);
            const x = p0.x + (p1.x - p0.x) * t;
            const y = p0.y + (p1.y - p0.y) * t + 0.92 - sag;
            const z = p0.z + (p1.z - p0.z) * t;
            tapePos.push(x, y + 0.055, z);
            tapePos.push(x, y - 0.055, z);
            tapeUV.push(t * (segDist * 0.65), 1);
            tapeUV.push(t * (segDist * 0.65), 0);
          }
          for (let s = 0; s < sub; s++) {
            const i0 = base + s * 2;
            tapeIdx.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
          }
          tapeVOff += (sub + 1) * 2;
        }
        arc = [];
      };

      for (let i = 10; i < TRACK_SAMPLES - 10; i += 2) {
        const f = trackFrames[i];
        const valid = !f.isBridge && !f.isTunnel && f.bridgeBlend < 0.12 && f.tunnelBlend < 0.12 && Math.abs(f.curvature) > 0.068;
        if (valid) {
          const outside = f.curvature > 0 ? -1 : 1;
          if (arc.length > 0 && arc[arc.length - 1].outside !== outside) flushArc();
          arc.push({ f, outside });
        } else {
          flushArc();
        }
      }
      flushArc();

      if (stakePositions.length > 0) {
        const stakeGeo = new THREE.CylinderGeometry(0.03, 0.032, 1.15, 5);
        stakeGeo.translate(0, 0.575, 0);
        const stakeMat = new THREE.MeshStandardMaterial({ color: 0xe64a19, roughness: 0.55 });
        const stakes = new THREE.InstancedMesh(stakeGeo, stakeMat, stakePositions.length);
        stakePositions.forEach((s, i) => {
          dummy.position.set(s.x, s.y, s.z);
          dummy.rotation.set(0, s.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stakes.setMatrixAt(i, dummy.matrix);
        });
        stakes.instanceMatrix.needsUpdate = true;
        stakes.userData.fullCount = stakes.count;
        potatoHalfInstanced.push(stakes);
        group.add(stakes);
      }

      if (tapePos.length > 0) {
        const tapeGeo = new THREE.BufferGeometry();
        tapeGeo.setAttribute('position', new THREE.Float32BufferAttribute(tapePos, 3));
        tapeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tapeUV, 2));
        tapeGeo.setIndex(tapeIdx);
        tapeGeo.computeVertexNormals();
        const tapeMat = new THREE.MeshStandardMaterial({
          map: makeRallyTapeTexture(),
          side: THREE.DoubleSide,
          roughness: 0.48
        });
        const tapeMesh = new THREE.Mesh(tapeGeo, tapeMat);
        potatoHideMeshes.push(tapeMesh);
        group.add(tapeMesh);
      }

      if (balePositions.length > 0) {
        const baleGeo = new THREE.BoxGeometry(1.35, 0.64, 0.78);
        const baleMat = new THREE.MeshStandardMaterial({
          map: makeHayBaleTexture(),
          roughness: 0.92
        });
        const bales = new THREE.InstancedMesh(baleGeo, baleMat, balePositions.length);
        balePositions.forEach((b, i) => {
          dummy.position.set(b.x, b.y, b.z);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bales.setMatrixAt(i, dummy.matrix);
        });
        bales.instanceMatrix.needsUpdate = true;
        bales.castShadow = true;
        bales.receiveShadow = true;
        bales.userData.fullCount = bales.count;
        potatoHalfInstanced.push(bales);
        group.add(bales);
      }
    }

    // =========================================================================
    // 4. WOODEN ALPINE UTILITY POLES & SAGGING CATENARY POWER LINES (Villages)
    // =========================================================================
    {
      const wireSegs = [
        { start: 3, end: Math.floor(TRACK_SAMPLES * 0.14), step: 11 },
        { start: Math.floor(TRACK_SAMPLES * 0.85), end: TRACK_SAMPLES - 4, step: 11 }
      ];
      const uPoles = [];
      const wireLinesPos = [];

      for (const seg of wireSegs) {
        let prevLeft = null, prevRight = null;
        for (let i = seg.start; i <= seg.end; i += seg.step) {
          const f = trackFrames[i];
          if (!f || f.isBridge || f.isTunnel) { prevLeft = null; prevRight = null; continue; }
          // Place on mountain-wall side so it frames the village & never floats off the cliff
          const side = -f.cliffSide;
          const lat = side * (ROAD_HALF_WIDTH + 3.4);
          const px = f.pos.x + f.right.x * lat;
          const py = f.pos.y - 0.35;
          const pz = f.pos.z + f.right.z * lat;
          const yaw = Math.atan2(f.tangent.x, f.tangent.z);
          uPoles.push({ x: px, y: py, z: pz, yaw });

          // Cross-arm wire attachment points (±0.85m along f.right at y + 7.55m)
          const curLeft = new THREE.Vector3(px - f.right.x * 0.85, py + 7.55, pz - f.right.z * 0.85);
          const curRight = new THREE.Vector3(px + f.right.x * 0.85, py + 7.55, pz + f.right.z * 0.85);

          if (prevLeft && prevLeft.distanceTo(curLeft) < 65) {
            const sub = 8;
            for (const [a, b] of [[prevLeft, curLeft], [prevRight, curRight]]) {
              const dist = a.distanceTo(b);
              const sagAmt = Math.min(1.35, dist * 0.032);
              for (let k = 0; k < sub; k++) {
                const t0 = k / sub, t1 = (k + 1) / sub;
                tmpP.lerpVectors(a, b, t0);
                tmpP.y -= Math.sin(t0 * Math.PI) * sagAmt;
                tmpQ.lerpVectors(a, b, t1);
                tmpQ.y -= Math.sin(t1 * Math.PI) * sagAmt;
                wireLinesPos.push(tmpP.x, tmpP.y, tmpP.z, tmpQ.x, tmpQ.y, tmpQ.z);
              }
            }
          }
          prevLeft = curLeft;
          prevRight = curRight;
        }
      }

      if (uPoles.length > 0) {
        // Tapered wooden pole + horizontal cross-arm merged into 1 BufferGeometry
        const shaftGeo = new THREE.CylinderGeometry(0.11, 0.17, 8.2, 7);
        shaftGeo.translate(0, 4.1, 0);
        const armGeo = new THREE.BoxGeometry(2.1, 0.13, 0.13);
        armGeo.translate(0, 7.52, 0);

        const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c4734, roughness: 0.92 });
        const poleInst = new THREE.InstancedMesh(shaftGeo, poleMat, uPoles.length);
        const armInst = new THREE.InstancedMesh(armGeo, poleMat, uPoles.length);

        uPoles.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poleInst.setMatrixAt(i, dummy.matrix);
          armInst.setMatrixAt(i, dummy.matrix);
        });
        poleInst.instanceMatrix.needsUpdate = true;
        armInst.instanceMatrix.needsUpdate = true;
        poleInst.castShadow = true;
        poleInst.userData.fullCount = poleInst.count;
        armInst.userData.fullCount = armInst.count;
        potatoHalfInstanced.push(poleInst, armInst);
        group.add(poleInst, armInst);

        if (wireLinesPos.length > 0) {
          const wGeo = new THREE.BufferGeometry();
          wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireLinesPos, 3));
          const wMat = new THREE.LineBasicMaterial({ color: 0x1a1e24, transparent: true, opacity: 0.78 });
          const wires = new THREE.LineSegments(wGeo, wMat);
          potatoHideMeshes.push(wires);
          group.add(wires);
        }
      }
    }

    // =========================================================================
    // 5. CUT-CORNER RALLY TIRE RUTS IN SHOULDER SNOW (Inside Apexes)
    // =========================================================================
    {
      const rutPos = [], rutUV = [], rutIdx = [];
      let rutV = 0;
      let seg = [];
      const flushRut = () => {
        if (seg.length < 3) { seg = []; return; }
        const base = rutV;
        let distAcc = 0;
        for (let r = 0; r < seg.length; r++) {
          const { f, inside } = seg[r];
          if (r > 0) distAcc += f.pos.distanceTo(seg[r - 1].f.pos);
          // Cuts right along the snowy asphalt/shoulder seam
          const latCenter = inside * (ROAD_HALF_WIDTH - 0.15);
          const halfW = 0.78;
          const pL = f.pos.clone().addScaledVector(f.right, latCenter - halfW);
          const pR = f.pos.clone().addScaledVector(f.right, latCenter + halfW);
          rutPos.push(pL.x, f.pos.y + 0.035, pL.z);
          rutPos.push(pR.x, f.pos.y + 0.035, pR.z);
          rutUV.push(0, distAcc * 0.25);
          rutUV.push(1, distAcc * 0.25);
        }
        for (let r = 0; r < seg.length - 1; r++) {
          const i0 = base + r * 2;
          rutIdx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
        }
        rutV += seg.length * 2;
        seg = [];
      };

      for (let i = 10; i < TRACK_SAMPLES - 10; i += 2) {
        const f = trackFrames[i];
        const valid = !f.isBridge && !f.isTunnel && f.bridgeBlend < 0.12 && f.tunnelBlend < 0.12 && Math.abs(f.curvature) > 0.055;
        if (valid) {
          const inside = f.curvature > 0 ? 1 : -1;
          if (seg.length > 0 && seg[seg.length - 1].inside !== inside) flushRut();
          seg.push({ f, inside });
        } else {
          flushRut();
        }
      }
      flushRut();

      if (rutPos.length > 0) {
        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rutPos, 3));
        rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rutUV, 2));
        rGeo.setIndex(rutIdx);
        rGeo.computeVertexNormals();
        const rMat = new THREE.MeshStandardMaterial({
          map: makeTireRutTexture(),
          transparent: true,
          opacity: 0.72,
          roughness: 0.65,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2
        });
        const rMesh = new THREE.Mesh(rGeo, rMat);
        rMesh.receiveShadow = true;
        potatoHideMeshes.push(rMesh);
        group.add(rMesh);
      }
    }

    scene.add(group);
    console.log('[AlpineSetDressing] Built roadside snowbanks, orange Alpine snow poles, hairpin rally tape/hay bales, village utility poles/wires, and snow tire ruts');
    return group;
  }

  window.AlpineSetDressing = {
    buildSetDressing
  };
})();
