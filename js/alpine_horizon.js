// ALPINE '86 — Upgrade #3: Continuous Sculpted 360° Alpine Mountain Range Horizon
// Replaces 24 disconnected low-poly cones with a seamless 2-tier geological massif:
//   1. Inner Mid-Range Alpine Ridge Ring (glacial cirques, arêtes, hydraulic erosion gullies)
//   2. Outer Grand Mont-Blanc Panorama Ring (multi-plane parallax & atmospheric depth)
// Just 2 draw calls total, 0 floating seams, full compatibility with 2K CC0 rock_face_03 PBR + Triplanar + Snow SSS!
(function () {
  'use strict';

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  /**
   * Builds a continuous 360° elliptical sculpted mountain range ring.
   * Radial parameter v in [0..1]:
   *   v = 0.00 : inner valley skirt (buried deep below valley floor, zero floating seam)
   *   v ~ 0.56 : serrated Alpine crestline with arêtes, saddles, glacial bowls & sub-peaks
   *   v = 1.00 : outer back-slope descending cleanly below horizon
   */
  function buildContinuousRangeGeo(opts) {
    const {
      NoiseKit,
      cx, cz,
      rxIn, rzIn,
      rxPeak, rzPeak,
      rxOut, rzOut,
      segTheta, segRad,
      baseY,
      crestMinH, crestMaxH,
      northClimb,
      seed,
      ridgeFreq,
      gullyAmp,
      peakPower
    } = opts;

    const vertsPerRing = segTheta + 1;
    const totalVerts = (segRad + 1) * vertsPerRing;
    const pos = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const col = new Float32Array(totalVerts * 3);
    const gullyMask = new Float32Array(totalVerts);
    const idx = [];

    // Precompute deterministic major summit anchors around the 360° skyline (Mont Blanc / Grandes Jorasses / Matterhorn silhouette)
    const summits = [];
    const nSummits = 14;
    for (let s = 0; s < nSummits; s++) {
      const ang = (s / nSummits) * Math.PI * 2.0 + Math.sin(s * 3.17 + seed) * 0.22;
      const amp = 0.55 + 0.45 * Math.abs(Math.sin(s * 5.41 + seed * 1.9));
      const width = 0.14 + 0.16 * Math.abs(Math.cos(s * 2.73 + seed));
      summits.push({ ang, amp, width });
    }

    function angularDist(a, b) {
      let d = Math.abs(a - b) % (Math.PI * 2.0);
      return d > Math.PI ? Math.PI * 2.0 - d : d;
    }

    for (let ir = 0; ir <= segRad; ir++) {
      const v = ir / segRad; // 0 = inner valley skirt, ~0.55 = main crest, 1 = outer skirt

      // Smooth 2-stage radial interpolation (inner -> peak -> outer)
      let rx, rz;
      const peakV = 0.54;
      if (v <= peakV) {
        const tv = v / peakV;
        rx = rxIn + (rxPeak - rxIn) * tv;
        rz = rzIn + (rzPeak - rzIn) * tv;
      } else {
        const tv = (v - peakV) / (1.0 - peakV);
        rx = rxPeak + (rxOut - rxPeak) * tv;
        rz = rzPeak + (rzOut - rzPeak) * tv;
      }

      // Asymmetric Alpine ridge profile: dramatic steep valley face -> sharp arête crest -> broad back-slope
      let profile;
      if (v <= peakV) {
        const tv = v / peakV;
        profile = Math.pow(smoothstep(0.02, 1.0, tv), 1.38);
      } else {
        const tv = (v - peakV) / (1.0 - peakV);
        profile = Math.pow(1.0 - smoothstep(0.0, 0.98, tv), 1.15);
      }

      for (let it = 0; it <= segTheta; it++) {
        const u = it / segTheta;
        const theta = u * Math.PI * 2.0;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);

        // Organic meandering ridgeline (domain warp along radial direction so the range isn't a perfect oval!)
        const warpA = NoiseKit.fbm2D(cT * 2.4 + seed, sT * 2.4 + seed * 0.7, 3, 0);
        const warpB = NoiseKit.ridged2D(cT * 4.8 + seed * 1.3, sT * 4.8 - seed * 0.9, 3, 0);
        const radJitter = 1.0 + (warpA - 0.5) * 0.24 * profile + (warpB - 0.5) * 0.10 * profile;

        const wx = cx + cT * rx * radJitter;
        const wz = cz + sT * rz * radJitter;

        // World-space geological noise (continuous across the 360° seam because it samples wx, wz!)
        const nx = wx * ridgeFreq;
        const nz = wz * ridgeFreq;
        const dwX = NoiseKit.fbm2D(nx * 0.55 + seed, nz * 0.55 + 3.1, 3, 0) * 1.45;
        const dwZ = NoiseKit.fbm2D(nx * 0.55 + 7.4, nz * 0.55 + seed, 3, 0) * 1.45;

        // Primary sharp Alpine arête ridges (Ridged Multifractal)
        const rMain = NoiseKit.ridged2D(nx + dwX, nz + dwZ, 5, 0);
        // Secondary fine crag strata & couloir ribs
        const rFine = NoiseKit.ridged2D(nx * 2.6 - dwZ * 0.6, nz * 2.6 + dwX * 0.6, 3, 0);
        // Broad glacial cirque / saddle undulation
        const cirque = NoiseKit.fbm2D(nx * 0.42 + 11.2, nz * 0.42 + seed * 0.5, 3, 0);

        // Summit skyline envelope (creates iconic Alpine peaks & passes/cols between them)
        let summitBoost = 0.0;
        for (let s = 0; s < nSummits; s++) {
          const dA = angularDist(theta, summits[s].ang) / summits[s].width;
          if (dA < 1.6) {
            const bell = Math.exp(-dA * dA * 1.85);
            summitBoost = Math.max(summitBoost, bell * summits[s].amp);
          }
        }

        // Hydraulic erosion gullies running down the valley flank (sinusoidal + ridged channels perpendicular to ridge)
        const flankFactor = Math.sin(Math.min(1, v / peakV) * Math.PI) * (v < peakV ? 1.0 : 0.45);
        const gullyNoise = NoiseKit.ridged2D(cT * 13.0 + warpA * 2.0 + seed, sT * 13.0 + v * 2.6, 3, 0);
        const gullyCarve = Math.pow(1.0 - gullyNoise, 1.8) * gullyAmp * flankFactor;

        // Track elevation climbs northward (toward negative Z), so rise the mountain range naturally with the pass!
        const northT = smoothstep(250.0, -2400.0, wz);
        const elevGain = northT * northClimb;

        // Combine height
        const rawCrest =
          crestMinH +
          (crestMaxH - crestMinH) * (
            0.34 * Math.pow(rMain, peakPower) +
            0.36 * summitBoost +
            0.18 * cirque +
            0.12 * rFine
          );

        // Bury inner & outer skirts cleanly below the valley floor so ZERO floating edges ever appear
        const skirtDrop = (1.0 - smoothstep(0.0, 0.22, v)) * 115.0 + (1.0 - smoothstep(0.0, 0.18, 1.0 - v)) * 95.0;
        const wy = baseY + elevGain * profile + rawCrest * profile - gullyCarve - skirtDrop;

        const vi = ir * vertsPerRing + it;
        pos[vi * 3] = wx;
        pos[vi * 3 + 1] = wy;
        pos[vi * 3 + 2] = wz;

        uv[vi * 2] = u * 24.0;
        uv[vi * 2 + 1] = v * 5.0;

        gullyMask[vi] = gullyCarve / Math.max(1.0, gullyAmp);
      }
    }

    // Build triangle indices
    for (let ir = 0; ir < segRad; ir++) {
      for (let it = 0; it < segTheta; it++) {
        const a = ir * vertsPerRing + it;
        const b = a + 1;
        const c = (ir + 1) * vertsPerRing + it;
        const d = c + 1;
        // Counter-clockwise winding facing upward (+Y)
        idx.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    // Seam normal continuity (stitch normal at it=0 and it=segTheta so 360° ring has zero lighting seam!)
    const norm = geo.attributes.normal.array;
    for (let ir = 0; ir <= segRad; ir++) {
      const i0 = (ir * vertsPerRing) * 3;
      const i1 = (ir * vertsPerRing + segTheta) * 3;
      const nx = norm[i0] + norm[i1];
      const ny = norm[i0 + 1] + norm[i1 + 1];
      const nz = norm[i0 + 2] + norm[i1 + 2];
      const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
      norm[i0] = norm[i1] = nx * inv;
      norm[i0 + 1] = norm[i1 + 1] = ny * inv;
      norm[i0 + 2] = norm[i1 + 2] = nz * inv;
    }
    geo.attributes.normal.needsUpdate = true;

    // Geological Slope + Altitude + Erosion Crevice Vertex Albedo:
    // Steep faces -> dark striated Alpine granite; shoulders/couloirs/summits -> crisp wind-packed snow!
    for (let vi = 0; vi < totalVerts; vi++) {
      const wx = pos[vi * 3];
      const wy = pos[vi * 3 + 1];
      const wz = pos[vi * 3 + 2];
      const ny = norm[vi * 3 + 1];
      const gully = gullyMask[vi];

      // Micro geological strata variation
      const strata = NoiseKit.fbm2D(wx * 0.0045 + seed, wy * 0.018 + wz * 0.0045, 3, 0);

      // Snow accumulation threshold: higher altitude holds snow on steeper slopes; gullies trap snow couloirs!
      const altT = smoothstep(40.0, 320.0, wy);
      const slopeSnow = smoothstep(0.46 - altT * 0.14 - gully * 0.10, 0.72 - altT * 0.12, ny);
      const snowMix = Math.max(0.0, Math.min(1.0, slopeSnow * (0.76 + 0.34 * strata) + gully * 0.24 * altT));

      // Cool Alpine granite with atmospheric blue-grey lift (prevents harsh black cutouts against bright distant peaks)
      const rockR = 0.38 + 0.12 * strata;
      const rockG = 0.43 + 0.12 * strata;
      const rockB = 0.51 + 0.13 * strata;

      const snowR = 0.90 + 0.09 * altT;
      const snowG = 0.94 + 0.06 * altT;
      const snowB = 0.99;

      // Glacial-blue crevice AO in erosion gullies & lower valley flanks
      const ao = (0.84 + 0.16 * smoothstep(-60.0, 220.0, wy)) * (1.0 - gully * 0.14);

      let r = (rockR * (1.0 - snowMix) + snowR * snowMix) * ao;
      let g = (rockG * (1.0 - snowMix) + snowG * snowMix) * ao;
      let b = (rockB * (1.0 - snowMix) + snowB * snowMix) * Math.min(1.04, ao * 1.05);

      col[vi * 3] = Math.min(1.0, r);
      col[vi * 3 + 1] = Math.min(1.0, g);
      col[vi * 3 + 2] = Math.min(1.0, b);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    return geo;
  }

  function buildHorizon(opts) {
    const {
      scene,
      NoiseKit,
      peakMat
    } = opts;

    const horizonGroup = new THREE.Group();
    horizonGroup.name = 'alpine_continuous_horizon';

    // Track corridor center: x in [-120..+150], z in [+40..-2020] -> center (12, -980)
    const cx = 12;
    const cz = -980;

    // TIER 1: Inner Mid-Range Continuous Alpine Massif Ring (220 x 28 -> 12,320 tris, 1 draw call)
    // Wraps cleanly outside the playable valley corridor with zero track intersection & zero floating seams!
    const innerGeo = buildContinuousRangeGeo({
      NoiseKit,
      cx, cz,
      rxIn: 360, rzIn: 1180,
      rxPeak: 680, rzPeak: 1520,
      rxOut: 980, rzOut: 1800,
      segTheta: 220, segRad: 28,
      baseY: -78,
      crestMinH: 215, crestMaxH: 435,
      northClimb: 135,
      seed: 19.86,
      ridgeFreq: 0.0021,
      gullyAmp: 46.0,
      peakPower: 1.25
    });
    const innerMesh = new THREE.Mesh(innerGeo, peakMat);
    innerMesh.frustumCulled = false;
    horizonGroup.add(innerMesh);

    // TIER 2: Outer Grand Mont-Blanc Panorama Range (180 x 20 -> 7,200 tris, 1 draw call)
    // Towering snow-crowned high-Alps skyline behind Tier 1 for deep multi-plane atmospheric parallax!
    const outerGeo = buildContinuousRangeGeo({
      NoiseKit,
      cx, cz,
      rxIn: 840, rzIn: 1620,
      rxPeak: 1180, rzPeak: 1960,
      rxOut: 1520, rzOut: 2280,
      segTheta: 180, segRad: 20,
      baseY: -105,
      crestMinH: 370, crestMaxH: 710,
      northClimb: 165,
      seed: 42.17,
      ridgeFreq: 0.00145,
      gullyAmp: 68.0,
      peakPower: 1.38
    });
    const outerMesh = new THREE.Mesh(outerGeo, peakMat);
    outerMesh.frustumCulled = false;
    horizonGroup.add(outerMesh);

    scene.add(horizonGroup);

    console.log('[AlpineHorizon] Built continuous 2-tier 360° sculpted Alpine massif (Inner: 12.3k tris, Outer Mont-Blanc: 7.2k tris, 2 draw calls)');
    return horizonGroup;
  }

  window.AlpineHorizon = {
    buildHorizon
  };
})();
