(function () {
  'use strict';

  /* ============================================================
     1. CAR CATALOG (1980s GROUP B RALLY LEGENDS)
  ============================================================ */
  const CARS = [
    {
      id: 'vaz2108',
      name: "ВАЗ-2108 РАЛЛИ #13",
      shortName: "ВАЗ-2108 #13",
      year: '1986 • Группа B / Ралли',
      specs: 'AWD • 300 л.с. • 960 кг',
      desc: 'Легендарная раллийная «Восьмёрка» #13 в боевом широком обвесе с каркасом безопасности, жёсткой раллийной подвеской и цепким полным приводом для альпийских серпантинов.',
      drive: 'AWD',
      number: '13',
      bodyColor: '#f1f5f9',
      accent1: '#e11d48',
      accent2: '#18181b',
      accent3: '#f59e0b',
      swatch: 'linear-gradient(90deg, #f1f5f9 36%, #e11d48 36%, #e11d48 70%, #18181b 70%)',
      shape: 'vaz2108',
      stats: { speed: 93, accel: 94, grip: 92, drift: 90 },
      physics: {
        maxSpeed: 55.0, // m/s (~198 km/h)
        accel: 25.8,
        brake: 37.5,
        grip: 8.9,
        driftGrip: 3.5,
        turnRate: 2.50,
        handbrakeYaw: 1.70,
        engineBaseHz: 72
      }
    }
  ];

  /* ============================================================
     2. PERSISTENT STATE & SETTINGS (SAFE LOCALSTORAGE)
  ============================================================ */
  const STORAGE_KEY = 'alpine86_rally_save_v1';
  const state = {
    mode: 'menu', // 'menu' | 'garage' | 'countdown' | 'racing' | 'paused' | 'finished'
    selectedCarIndex: 0,
    bestTimeMs: null,
    settings: {
      quality: 'med', // 'potato' | 'low' | 'med' | 'high'
      steerMode: 'buttons', // 'buttons' | 'slider'
      audio: 'on',
      skyPreset: 'golden', // 'golden' | 'noon' | 'sunset'
      roadWetness: 'damp', // 'dry' | 'damp' | 'wet'
      motionBlur: 'med', // 'off' | 'med' | 'high'
      colorGrade: 'kodak86' // 'kodak86' | 'alpine' | 'warm' | 'vhs86'
    },
    camMode: 0 // 0: Chase, 1: Far Chase, 2: Hood
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.selectedCarIndex === 'number' && parsed.selectedCarIndex >= 0 && parsed.selectedCarIndex < CARS.length) {
        state.selectedCarIndex = parsed.selectedCarIndex;
      }
      if (typeof parsed.bestTimeMs === 'number' && parsed.bestTimeMs > 10000) {
        state.bestTimeMs = parsed.bestTimeMs;
      }
      if (parsed.settings) {
        if (['potato', 'low', 'med', 'high'].includes(parsed.settings.quality)) state.settings.quality = parsed.settings.quality;
        if (['buttons', 'slider'].includes(parsed.settings.steerMode)) state.settings.steerMode = parsed.settings.steerMode;
        if (['on', 'off'].includes(parsed.settings.audio)) state.settings.audio = parsed.settings.audio;
        if (['golden', 'noon', 'sunset'].includes(parsed.settings.skyPreset)) state.settings.skyPreset = parsed.settings.skyPreset;
        if (['dry', 'damp', 'wet'].includes(parsed.settings.roadWetness)) state.settings.roadWetness = parsed.settings.roadWetness;
        if (['off', 'med', 'high'].includes(parsed.settings.motionBlur)) state.settings.motionBlur = parsed.settings.motionBlur;
        if (['kodak86', 'alpine', 'warm', 'vhs86'].includes(parsed.settings.colorGrade)) state.settings.colorGrade = parsed.settings.colorGrade;
      }
    } catch (_) {}
  }

  function writeSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        selectedCarIndex: state.selectedCarIndex,
        bestTimeMs: state.bestTimeMs,
        settings: state.settings
      }));
    } catch (_) {}
  }

  function formatTime(ms) {
    if (ms == null || !isFinite(ms)) return '--:--.--';
    const totalCs = Math.floor(ms / 10);
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const sec = totalSec % 60;
    const min = Math.floor(totalSec / 60);
    return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '.' + String(cs).padStart(2, '0');
  }

  /* ============================================================
     3. PROCEDURAL WEB AUDIO ENGINE (80s TURBO RALLY SOUND)
  ============================================================ */
  const audio = {
    ctx: null,
    started: false,
    muted: false,
    masterGain: null,
    engOsc1: null,
    engOsc2: null,
    engGain: null,
    engFilter: null,
    turboOsc: null,
    turboGain: null,
    skidNode: null,
    skidFilter: null,
    skidGain: null,
    prevThrottle: 0,
    lastFlutterTime: 0,

    init() {
      if (this.started) {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = new AC();
        this.ctx = ctx;
        this.masterGain = ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(ctx.destination);

        // Engine dual sawtooth + triangle through resonant lowpass
        this.engFilter = ctx.createBiquadFilter();
        this.engFilter.type = 'lowpass';
        this.engFilter.frequency.value = 320;
        this.engFilter.Q.value = 2.6;

        this.engGain = ctx.createGain();
        this.engGain.gain.value = 0.0;

        this.engOsc1 = ctx.createOscillator();
        this.engOsc1.type = 'sawtooth';
        this.engOsc1.frequency.value = 65;

        this.engOsc2 = ctx.createOscillator();
        this.engOsc2.type = 'triangle';
        this.engOsc2.frequency.value = 130;

        this.engOsc1.connect(this.engFilter);
        this.engOsc2.connect(this.engFilter);
        this.engFilter.connect(this.engGain);
        this.engGain.connect(this.masterGain);
        this.engOsc1.start();
        this.engOsc2.start();

        // Turbo whine
        this.turboOsc = ctx.createOscillator();
        this.turboOsc.type = 'sine';
        this.turboOsc.frequency.value = 1400;
        this.turboGain = ctx.createGain();
        this.turboGain.gain.value = 0;
        this.turboOsc.connect(this.turboGain);
        this.turboGain.connect(this.masterGain);
        this.turboOsc.start();

        // Noise buffer for tire screech / gravel
        const bufSize = ctx.sampleRate * 2;
        const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

        this.skidNode = ctx.createBufferSource();
        this.skidNode.buffer = noiseBuf;
        this.skidNode.loop = true;

        this.skidFilter = ctx.createBiquadFilter();
        this.skidFilter.type = 'bandpass';
        this.skidFilter.frequency.value = 950;
        this.skidFilter.Q.value = 3.2;

        this.skidGain = ctx.createGain();
        this.skidGain.gain.value = 0;

        this.skidNode.connect(this.skidFilter);
        this.skidFilter.connect(this.skidGain);
        this.skidGain.connect(this.masterGain);
        this.skidNode.start();

        this.started = true;
      } catch (_) {}
    },

    setMuted(m) {
      this.muted = m;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
      }
    },

    updateEngine(rpmNorm, throttle, turbo, slip, isGravel, baseHz, active) {
      if (!this.started || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!active) {
        this.engGain.gain.setTargetAtTime(0, now, 0.08);
        this.turboGain.gain.setTargetAtTime(0, now, 0.08);
        this.skidGain.gain.setTargetAtTime(0, now, 0.08);
        return;
      }
      const freq = baseHz * (0.75 + rpmNorm * 2.7);
      this.engOsc1.frequency.setTargetAtTime(freq, now, 0.03);
      this.engOsc2.frequency.setTargetAtTime(freq * 1.98, now, 0.03);
      this.engFilter.frequency.setTargetAtTime(220 + rpmNorm * 1150 + throttle * 450, now, 0.04);
      this.engGain.gain.setTargetAtTime(0.11 + throttle * 0.13 + rpmNorm * 0.07, now, 0.04);

      this.turboOsc.frequency.setTargetAtTime(1200 + turbo * 2400, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turbo * 0.032, now, 0.05);

      // Turbo flutter (stu-tu-tu) on sudden throttle lift at high boost
      if (this.prevThrottle > 0.6 && throttle < 0.2 && turbo > 0.45 && now - this.lastFlutterTime > 0.45) {
        this.lastFlutterTime = now;
        this.playTurboFlutter();
      }
      this.prevThrottle = throttle;

      // Tire screech / gravel roar
      const skidAmt = Math.min(1, Math.max(0, (slip - 0.14) * 1.6));
      this.skidFilter.frequency.setTargetAtTime(isGravel ? 420 : 1250, now, 0.05);
      this.skidFilter.Q.setTargetAtTime(isGravel ? 1.1 : 4.2, now, 0.05);
      this.skidGain.gain.setTargetAtTime(skidAmt * (isGravel ? 0.22 : 0.16), now, 0.04);
    },

    playTurboFlutter() {
      if (!this.started || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const t0 = now + i * 0.065;
        osc.frequency.setValueAtTime(1900 - i * 240, t0);
        osc.frequency.exponentialRampToValueAtTime(700, t0 + 0.055);
        g.gain.setValueAtTime(0.06 * (1 - i * 0.2), t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.06);
      }
    },

    playBeep(freq, dur) {
      if (!this.started || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    },

    playCrash(intensity) {
      if (!this.started || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
      g.gain.setValueAtTime(Math.min(0.32, 0.12 + intensity * 0.2), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  };

  /* ============================================================
     4. PROCEDURAL NOISE ENGINE (fBM, RIDGED, WORLEY, DOMAIN WARP)
        & HIGH-DETAIL PROCEDURAL CANVAS TEXTURES
  ============================================================ */
  const NoiseKit = (function () {
    // Deterministic permutation table (Ken Perlin style, seeded for Alpine '86)
    const perm = new Uint8Array(512);
    const grad2 = [
      [1, 1], [-1, 1], [1, -1], [-1, -1],
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];
    let seed = 19860412;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + t * (b - a); }

    // 2D Gradient Perlin Noise (-1..1) with optional seamless tile period
    function noise2D(x, y, period) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;

      const x0 = period ? ((xi % period) + period) % period : (xi & 255);
      const y0 = period ? ((yi % period) + period) % period : (yi & 255);
      const x1 = period ? (x0 + 1) % period : ((x0 + 1) & 255);
      const y1 = period ? (y0 + 1) % period : ((y0 + 1) & 255);

      const aa = perm[(perm[x0 & 255] + (y0 & 255)) & 255] & 7;
      const ba = perm[(perm[x1 & 255] + (y0 & 255)) & 255] & 7;
      const ab = perm[(perm[x0 & 255] + (y1 & 255)) & 255] & 7;
      const bb = perm[(perm[x1 & 255] + (y1 & 255)) & 255] & 7;

      const u = fade(xf);
      const v = fade(yf);

      const gAA = grad2[aa][0] * xf + grad2[aa][1] * yf;
      const gBA = grad2[ba][0] * (xf - 1) + grad2[ba][1] * yf;
      const gAB = grad2[ab][0] * xf + grad2[ab][1] * (yf - 1);
      const gBB = grad2[bb][0] * (xf - 1) + grad2[bb][1] * (yf - 1);

      return lerp(lerp(gAA, gBA, u), lerp(gAB, gBB, u), v);
    }

    // 3D Fast Value Noise (-1..1) for boulders & 3D rock displacement
    function hash3(x, y, z) {
      return perm[(perm[(perm[x & 255] + (y & 255)) & 255] + (z & 255)) & 255] / 127.5 - 1.0;
    }
    function noise3D(x, y, z) {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
      const n000 = hash3(xi, yi, zi),     n100 = hash3(xi + 1, yi, zi);
      const n010 = hash3(xi, yi + 1, zi), n110 = hash3(xi + 1, yi + 1, zi);
      const n001 = hash3(xi, yi, zi + 1), n101 = hash3(xi + 1, yi, zi + 1);
      const n011 = hash3(xi, yi + 1, zi + 1), n111 = hash3(xi + 1, yi + 1, zi + 1);
      return lerp(
        lerp(lerp(n000, n100, u), lerp(n010, n110, u), v),
        lerp(lerp(n001, n101, u), lerp(n011, n111, u), v),
        w
      );
    }

    // Fractal Brownian Motion (fBM) — seamlessly tileable when period > 0
    function fbm2D(x, y, octaves, period) {
      let val = 0, amp = 0.5, freq = 1, norm = 0;
      for (let o = 0; o < octaves; o++) {
        val += amp * noise2D(x * freq, y * freq, period ? period * freq : 0);
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      return val / norm;
    }

    // Ridged Multifractal Noise (0..1) — sharp Alpine granite crags & ridges
    function ridged2D(x, y, octaves, period) {
      let val = 0, amp = 0.5, freq = 1, weight = 1, norm = 0;
      for (let o = 0; o < octaves; o++) {
        let n = 1.0 - Math.abs(noise2D(x * freq, y * freq, period ? period * freq : 0));
        n = n * n * weight;
        weight = Math.max(0.15, Math.min(1.0, n * 1.6));
        val += n * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      return val / norm;
    }

    // Domain-Warped fBM — organic snowdrifts, moss patches & cloud banks
    function warpedFbm2D(x, y, octaves, period) {
      const qx = fbm2D(x + 1.7, y + 9.2, 2, period);
      const qy = fbm2D(x + 8.3, y + 2.8, 2, period);
      return fbm2D(x + qx * 1.45, y + qy * 1.45, octaves, period);
    }

    // Tileable Worley / Cellular edge distance (for cracks & stonework)
    function worleyEdge2D(x, y, period) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let d1 = 99, d2 = 99;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = period ? (((xi + dx) % period) + period) % period : (xi + dx);
          const cy = period ? (((yi + dy) % period) + period) % period : (yi + dy);
          const h1 = perm[(perm[cx & 255] + (cy & 255)) & 255] / 255;
          const h2 = perm[(perm[(cx + 37) & 255] + ((cy + 17) & 255)) & 255] / 255;
          const px = (xi + dx) + 0.15 + h1 * 0.7;
          const py = (yi + dy) + 0.15 + h2 * 0.7;
          const dist = Math.hypot(px - x, py - y);
          if (dist < d1) { d2 = d1; d1 = dist; }
          else if (dist < d2) { d2 = dist; }
        }
      }
      return d2 - d1; // Near 0 = cell border (crack / mortar line!)
    }

    // Tileable Worley F1 distance (0..1) — angular crushed aggregate & granite crystals
    function worleyF1(x, y, period) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let d1 = 99;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = period ? (((xi + dx) % period) + period) % period : (xi + dx);
          const cy = period ? (((yi + dy) % period) + period) % period : (yi + dy);
          const h1 = perm[(perm[cx & 255] + (cy & 255)) & 255] / 255;
          const h2 = perm[(perm[(cx + 37) & 255] + ((cy + 17) & 255)) & 255] / 255;
          const px = (xi + dx) + 0.15 + h1 * 0.7;
          const py = (yi + dy) + 0.15 + h2 * 0.7;
          const dist = Math.hypot(px - x, py - y);
          if (dist < d1) d1 = dist;
        }
      }
      return Math.min(1.0, d1);
    }

    // Smooth geological terracing for stepped Alpine rock strata
    function terrace(v, steps, sharpness) {
      const s = v * steps;
      const f = Math.floor(s);
      const frac = s - f;
      const smooth = frac - Math.sin(frac * Math.PI * 2) * (sharpness / (Math.PI * 2));
      return (f + smooth) / steps;
    }

    return { noise2D, noise3D, fbm2D, ridged2D, warpedFbm2D, worleyEdge2D, worleyF1, terrace };
  })();

  // =========================================================================
  // AAA TANGENT-SPACE NORMAL MAP PIPELINE:
  // - Isotropic 3x3 Scharr gradient kernel (zero diagonal aliasing vs Sobel)
  // - Reoriented Normal Mapping (RNM) for lossless Macro + Micro detail fusion
  // - Distance-faded Detail Normal shader injection (zero far-field shimmer)
  // =========================================================================
  function heightToNormalField(heightBuf, size, strength, flipY) {
    const out = new Float32Array(size * size * 3);
    const ySign = flipY ? -1 : 1;

    function hAt(x, y) {
      const wx = ((x % size) + size) % size;
      const wy = ((y % size) + size) % size;
      return heightBuf[wy * size + wx];
    }

    // Scharr weights (3, 10, 3) normalized by 1/16 -> rotationally isotropic gradients
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tl = hAt(x - 1, y - 1), tc = hAt(x, y - 1), tr = hAt(x + 1, y - 1);
        const ml = hAt(x - 1, y),                         mr = hAt(x + 1, y);
        const bl = hAt(x - 1, y + 1), bc = hAt(x, y + 1), br = hAt(x + 1, y + 1);

        const dX = ((3 * tr + 10 * mr + 3 * br) - (3 * tl + 10 * ml + 3 * bl)) * 0.0625;
        const dY = ((3 * bl + 10 * bc + 3 * br) - (3 * tl + 10 * tc + 3 * tr)) * 0.0625;

        let nx = -dX * strength;
        let ny = -dY * strength * ySign;
        let nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);
        const o = (y * size + x) * 3;
        out[o]     = nx * inv;
        out[o + 1] = ny * inv;
        out[o + 2] = nz * inv;
      }
    }
    return out;
  }

  // Reoriented Normal Mapping (RNM - Barre-Brisebois & Hill):
  // Rotates micro detail normal `u` into the tangent frame of macro base normal `t`
  function blendNormalFieldsRNM(baseN, detailN, size, detailWeight) {
    const out = new Float32Array(size * size * 3);
    for (let i = 0; i < size * size; i++) {
      const o = i * 3;
      const tx = baseN[o],     ty = baseN[o + 1], tz = baseN[o + 2] + 1.0;
      const ux = -detailN[o] * detailWeight;
      const uy = -detailN[o + 1] * detailWeight;
      const uz = detailN[o + 2];

      const dot = tx * ux + ty * uy + tz * uz;
      let rx = tx * dot - tz * ux;
      let ry = ty * dot - tz * uy;
      let rz = tz * dot - tz * uz;
      const inv = 1.0 / (Math.hypot(rx, ry, rz) || 1);
      out[o]     = rx * inv;
      out[o + 1] = ry * inv;
      out[o + 2] = rz * inv;
    }
    return out;
  }

  function normalFieldToTexture(field, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const out = img.data;
    for (let i = 0; i < size * size; i++) {
      const o = i * 3;
      const p = i * 4;
      out[p]     = Math.max(0, Math.min(255, Math.round(field[o] * 127.5 + 127.5)));
      out[p + 1] = Math.max(0, Math.min(255, Math.round(field[o + 1] * 127.5 + 127.5)));
      out[p + 2] = Math.max(0, Math.min(255, Math.round(field[o + 2] * 127.5 + 127.5)));
      out[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 12;
    return tex;
  }

  function heightToNormalTexture(heightBuf, size, strength, flipY) {
    return normalFieldToTexture(heightToNormalField(heightBuf, size, strength, flipY), size);
  }

  // Copies `uv` -> `uv2` required by Three.js r128 MeshStandardMaterial.aoMap
  function ensureUV2(geometry) {
    if (geometry && geometry.attributes && geometry.attributes.uv && !geometry.attributes.uv2) {
      geometry.setAttribute('uv2', new THREE.BufferAttribute(geometry.attributes.uv.array, 2));
    }
    return geometry;
  }

  // Horizon-Based Cavity AO Generator from seamless float heightfield (multi-ring sampling)
  function heightToAOTexture(heightBuf, size, strength) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const out = img.data;

    // 8 compass directions x 2 rings (fast, isotropic crevice & horizon occlusion)
    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [-1, 1], [1, -1], [-1, -1]
    ];
    const r1 = Math.max(1, Math.round(size / 64));
    const r2 = Math.max(2, Math.round(size / 24));

    function hAt(x, y) {
      const wx = ((x % size) + size) % size;
      const wy = ((y % size) + size) % size;
      return heightBuf[wy * size + wx];
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const hc = hAt(x, y);
        let occ = 0;
        for (let d = 0; d < 8; d++) {
          const dx = dirs[d][0], dy = dirs[d][1];
          const h1 = hAt(x + dx * r1, y + dy * r1);
          const h2 = hAt(x + dx * r2, y + dy * r2);
          if (h1 > hc) occ += (h1 - hc) * 0.65;
          if (h2 > hc) occ += (h2 - hc) * 0.35;
        }
        const ao = Math.max(0.18, Math.min(1.0, 1.0 - (occ / 8.0) * strength));
        const v = Math.round(ao * 255);
        const p = (y * size + x) * 4;
        out[p] = v; out[p + 1] = v; out[p + 2] = v; out[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 12;
    return tex;
  }

  // Soft radial Contact AO texture for grounded vehicles & alpine pines
  let _cachedContactAOTex = null;
  function getContactAOTexture() {
    if (_cachedContactAOTex) return _cachedContactAOTex;
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.49);
    g.addColorStop(0.0, 'rgba(8, 12, 22, 0.88)');
    g.addColorStop(0.45, 'rgba(10, 15, 26, 0.62)');
    g.addColorStop(0.75, 'rgba(12, 18, 30, 0.22)');
    g.addColorStop(1.0, 'rgba(12, 18, 30, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    _cachedContactAOTex = new THREE.CanvasTexture(c);
    return _cachedContactAOTex;
  }

  // Jimenez Multi-Bounce Colored AO GLSL snippet (prevents muddy grey shadows in PBR crevices!)
  const MULTI_BOUNCE_AO_GLSL = `
    #ifdef USE_AOMAP
      float _rawAO = ( texture2D( aoMap, vUv2 ).r - 1.0 ) * aoMapIntensity + 1.0;
      vec3 _albedoAO = diffuseColor.rgb;
      vec3 _aAO =  2.0404 * _albedoAO - 0.3324;
      vec3 _bAO = -4.7951 * _albedoAO + 0.6417;
      vec3 _cAO =  2.7552 * _albedoAO + 0.6903;
      vec3 _mbAO = max( vec3( _rawAO ), ( ( _rawAO * _aAO + _bAO ) * _rawAO + _cAO ) * _rawAO );
      reflectedLight.indirectDiffuse *= _mbAO;
      float _dotNV_ao = saturate( dot( geometry.normal, geometry.viewDir ) );
      float _specAO = clamp( pow( _dotNV_ao + _rawAO, exp2( -16.0 * material.specularRoughness - 1.0 ) ) - 1.0 + _rawAO, 0.0, 1.0 );
      reflectedLight.indirectSpecular *= _specAO;
    #endif
  `;

  function attachMultiBounceAO(material) {
    const prevCompile = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', MULTI_BOUNCE_AO_GLSL);
    };
  }

  // AAA Shadow-Aware IBL & Sky Occlusion (Forza / EA WRC / GT7 style)
  // Attenuates indirectDiffuse (hemi/env) & indirectSpecular (envMap) in cast shadows and unlit back-sides,
  // shifting shadow regions into cool Alpine sky blue so cars, chalets & cliffs react dramatically to shadows!
  const SHADOW_IBL_CHUNK = `
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    {
      float _sunVis = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow _dSh = directionalLightShadows[ 0 ];
        _sunVis = receiveShadow ? getShadow(
          directionalShadowMap[ 0 ],
          _dSh.shadowMapSize,
          _dSh.shadowBias,
          _dSh.shadowRadius,
          vDirectionalShadowCoord[ 0 ]
        ) : 1.0;
        vec2 _shUV = vDirectionalShadowCoord[ 0 ].xy / max(0.0001, vDirectionalShadowCoord[ 0 ].w);
        float _edgeD = max(abs(_shUV.x - 0.5), abs(_shUV.y - 0.5));
        float _shFade = 1.0 - smoothstep(0.36, 0.49, _edgeD);
        _sunVis = mix(1.0, _sunVis, _shFade);
      #endif
      float _nDotL = dot(geometry.normal, directionalLights[ 0 ].direction);
      // Gentle normal wrap so back-lit rear of car & shaded cliffs stay readable via Alpine snow bounce,
      // while cast shadows (_sunVis) still produce crisp, dramatic light-to-shadow transitions!
      float _sunFacing = mix(0.76, 1.0, smoothstep(-0.15, 0.35, _nDotL));
      float _lit = _sunVis * _sunFacing;
      float _diffOcc = mix(uShadowDiffMin, 1.0, _lit);
      float _specOcc = mix(uShadowSpecMin, 1.0, _lit);
      vec3 _coolTint = mix(vec3(0.92, 0.96, 1.05), vec3(1.0), _lit);
      reflectedLight.indirectDiffuse *= _diffOcc * _coolTint;
      reflectedLight.indirectSpecular *= _specOcc * _coolTint;
    }
    #endif
  `;

  function attachShadowAwareIBL(material, diffMin = 0.44, specMin = 0.30) {
    if (!material || !material.isMeshStandardMaterial || material._hasShadowIBL) return;
    material._hasShadowIBL = true;
    const prevCompile = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uShadowDiffMin = { value: diffMin };
      shader.uniforms.uShadowSpecMin = { value: specMin };
      if (shader.fragmentShader.indexOf('uShadowDiffMin') === -1) {
        shader.fragmentShader = 'uniform float uShadowDiffMin;\nuniform float uShadowSpecMin;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', SHADOW_IBL_CHUNK);
      }
    };
    material.needsUpdate = true;
  }

  // =========================================================================
  // TECH #6: AAA ANALYTICAL HEIGHT FOG + HENYEY-GREENSTEIN MIE SCATTERING
  // - Inigo Quilez / Crytek exact analytical exponential height-density optical depth
  //   (thick Alpine mist pools in valley gorges; thin crisp air on high sunlit peaks)
  // - Henyey-Greenstein Mie forward-scattering solar haze + Rayleigh cool-blue anti-solar haze
  // - Per-material onBeforeCompile (never mutates global THREE.ShaderChunk.fog_fragment!)
  // - 100% Potato preset bypass (sharedHeightFogUniform = 0.0 -> standard FogExp2)
  // =========================================================================
  function attachAAAHeightFog(material) {
    if (!material || !material.isMeshStandardMaterial || material._hasHeightFog) return;
    material._hasHeightFog = true;
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'aaa_hfog_mie';
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uHFogEnabled = sharedHeightFogUniform;
      shader.uniforms.uHFogSunDir = sharedSunDirUniform;
      shader.uniforms.uHFogSunCol = sharedSunColorUniform;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHFogWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 _hfLocalP = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          _hfLocalP = instanceMatrix * _hfLocalP;
        #endif
        vHFogWorldPos = ( modelMatrix * _hfLocalP ).xyz;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uHFogEnabled;
        uniform vec3 uHFogSunDir;
        uniform vec3 uHFogSunCol;
        varying vec3 vHFogWorldPos;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          if ( uHFogEnabled > 0.5 ) {
            vec3 _hfRay = vHFogWorldPos - cameraPosition;
            float _hfDist = length( _hfRay );
            vec3 _hfDir = _hfRay / max( _hfDist, 0.0001 );

            // Analytical exponential height-fog integral (Inigo Quilez / Crytek)
            // Dense mist sits in lower valley gorges (y0 = 18m), thinning cleanly on high mountain peaks!
            float _hfFalloff = 0.0115;
            float _hfBaseY = 18.0;
            float _hfCamH = clamp( cameraPosition.y - _hfBaseY, -35.0, 260.0 );
            float _hfDeltaY = clamp( _hfRay.y, -260.0, 260.0 );
            float _hfArg = _hfFalloff * _hfDeltaY;
            float _hfHeightInt = abs( _hfArg ) > 0.001
              ? ( 1.0 - exp( -_hfArg ) ) / _hfArg
              : ( 1.0 - 0.5 * _hfArg );

            // Combine valley height-density mist + high-altitude Rayleigh aerial perspective
            float _hfBaseDens = 0.00235;
            #ifdef FOG_EXP2
              _hfBaseDens = max( fogDensity * 1.18, 0.0012 );
            #endif
            // Decima Engine (SIGGRAPH 2017) & Frostbite (Hillaire SIGGRAPH 2016) altitude-stratified aerial perspective:
            // Keeps valley gorges misty while preserving crisp cerulean-indigo silhouettes on distant Alpine massifs!
            float _hfValleyOpt = _hfDist * _hfBaseDens * exp( -_hfFalloff * _hfCamH ) * _hfHeightInt * 0.88;
            float _hfAltThin = exp( -max( vHFogWorldPos.y - 35.0, 0.0 ) * 0.0042 );
            float _hfAerialOpt = _hfDist * ( _hfBaseDens * 0.27 ) * ( 0.45 + 0.55 * _hfAltThin );
            // Keep immediate foreground (<14m around car) crystal clear
            float _hfNearFade = smoothstep( 12.0, 42.0, _hfDist );
            float _hfFactor = clamp( 1.0 - exp( -( _hfValleyOpt + _hfAerialOpt ) * _hfNearFade ), 0.0, 0.84 );

            // Henyey-Greenstein Mie forward-scattering phase function (g = 0.78) with controlled solar lobe
            float _hfCosT = dot( _hfDir, normalize( uHFogSunDir ) );
            float _g = 0.78;
            float _g2 = _g * _g;
            float _hgDenom = max( 1.0 + _g2 - 2.0 * _g * _hfCosT, 0.001 );
            float _hfMiePhase = ( 1.0 - _g2 ) / ( 4.0 * 3.14159265 * _hgDenom * sqrt( _hgDenom ) );
            float _hfSunGlow = clamp( _hfMiePhase * 0.30 + pow( max( _hfCosT, 0.0 ), 6.0 ) * 0.36, 0.0, 0.85 );

            // Rich Alpine cerulean-indigo Rayleigh scatter away from sun -> soft warm amber Mie scatter toward sun
            vec3 _hfCoolCol = fogColor * vec3( 0.80, 0.90, 1.07 );
            vec3 _hfWarmCol = mix( fogColor * vec3( 0.94, 0.92, 0.88 ), uHFogSunCol * vec3( 1.02, 0.91, 0.76 ), 0.62 );
            vec3 _hfFinalCol = mix( _hfCoolCol, _hfWarmCol, _hfSunGlow * smoothstep( 45.0, 310.0, _hfDist ) );

            gl_FragColor.rgb = mix( gl_FragColor.rgb, _hfFinalCol, _hfFactor );
          } else {
            #ifdef FOG_EXP2
              float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogDepth * fogDepth );
            #else
              float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
            #endif
            gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
          }
        #endif`
      );
    };
    material.needsUpdate = true;
  }

  // Physically calibrated single-channel PBR Roughness Map generator (0.04..1.0)
  function roughnessFieldToTexture(roughBuf, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const out = img.data;
    for (let i = 0; i < size * size; i++) {
      const v = Math.max(10, Math.min(255, Math.round(roughBuf[i] * 255)));
      const p = i * 4;
      out[p] = v; out[p + 1] = v; out[p + 2] = v; out[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 12;
    return tex;
  }

  // Shared 512x512 Micro-Detail Normal Map (Worley crushed mineral + ridged facets)
  let _cachedMicroDetailNormal = null;
  function getMicroDetailNormalMap() {
    if (_cachedMicroDetailNormal) return _cachedMicroDetailNormal;
    const size = 512;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const w1 = (1.0 - NoiseKit.worleyF1(nx * 28, ny * 28, 28)) * 0.52;
        const g1 = NoiseKit.noise2D(nx * 48, ny * 48, 48) * 0.42;
        const g2 = NoiseKit.noise2D(nx * 96, ny * 96, 96) * 0.28;
        const g3 = NoiseKit.ridged2D(nx * 20, ny * 20, 2, 20) * 0.44;
        hBuf[y * size + x] = 0.5 + w1 + g1 + g2 + g3;
      }
    }
    _cachedMicroDetailNormal = heightToNormalTexture(hBuf, size, 5.4, true);
    return _cachedMicroDetailNormal;
  }

  const sharedCloudTimeUniform = { value: 0 };
  const sharedTriplanarUniform = { value: 1.0 };
  const sharedTriplanarDetailUniform = { value: 1.0 };
  const sharedSplatUniform = { value: 1.0 };
  const sharedFoliageWindUniform = { value: 1.0 };
  const sharedFoliageSnowUniform = { value: 1.0 };
  const sharedAsphaltAAAUniform = { value: 1.0 };
  const sharedCarCoatUniform = { value: 1.0 };
  const sharedHeightFogUniform = { value: 1.0 };
  const sharedSpecAAUniform = { value: 1.0 };
  const sharedContactAOUniform = { value: 1.0 };
  const sharedCarAOPosUniform = { value: new THREE.Vector4(0, 0, 0, 1.0) };
  const sharedCarAOBasisUniform = { value: new THREE.Vector4(-1, 0, 0, -1) };

  // =========================================================================
  // TECHNOLOGY #8: AAA CONTACT AMBIENT OCCLUSION
  // - Jorge Jimenez (SIGGRAPH 2016) Multi-Bounce Colored AO polynomial
  // - Sebastien Lagarde (Frostbite PBR, SIGGRAPH 2014) Specular Occlusion
  // - VAZ-2108 Self-Contact AO (lower sills & 4 wheel-arch cavities)
  // - World Prop Ground-Contact AO (chalets, arches, guardrails, boulders)
  // - 100% Potato preset bypass (sharedContactAOUniform = 0.0)
  // =========================================================================
  function attachAAACarContactAO(material) {
    if (!material || !material.isMeshStandardMaterial || material._hasContactAO) return;
    material._hasContactAO = true;
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      return (prevKey ? prevKey.call(this) : '') + '_aaaCarContactAO';
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uContactAOEnable = sharedContactAOUniform;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCaoLocalPos;
        varying vec3 vCaoLocalNorm;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCaoLocalPos = position;
        vCaoLocalNorm = normalize( normal );`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uContactAOEnable;
        varying vec3 vCaoLocalPos;
        varying vec3 vCaoLocalNorm;

        // Jorge Jimenez (SIGGRAPH 2016) Multi-Bounce Colored AO
        vec3 _caoMultiBounce( float ao, vec3 albedo ) {
          vec3 a =  2.0404 * albedo - 0.3324;
          vec3 b = -4.7951 * albedo + 0.6417;
          vec3 c =  2.7552 * albedo + 0.6903;
          return max( vec3( ao ), ( ( ao * a + b ) * ao + c ) * ao );
        }
        // Sebastien Lagarde (Frostbite PBR) Specular Occlusion
        float _caoSpecOcclusion( float ndv, float ao, float rough ) {
          return clamp( pow( ndv + ao, exp2( -16.0 * rough - 1.0 ) ) - 1.0 + ao, 0.0, 1.0 );
        }`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        if ( uContactAOEnable > 0.5 ) {
          // Lower-sill & underbody ground-cavity contact AO (VAZ-2108 chassis)
          float _downFace = smoothstep( 0.25, -0.70, vCaoLocalNorm.y );
          float _lowSill = 1.0 - smoothstep( 0.06, 0.52, vCaoLocalPos.y );
          float _sillOcc = _lowSill * ( 0.38 + 0.44 * _downFace );

          // 4-wheel-arch cavity proximity AO (exact VAZ-2108 FL/FR/RL/RR pivot coords)
          float _wFL = length( ( vCaoLocalPos - vec3( -0.736, 0.296, -1.170 ) ) * vec3( 1.45, 1.15, 1.15 ) );
          float _wFR = length( ( vCaoLocalPos - vec3(  0.736, 0.296, -1.170 ) ) * vec3( 1.45, 1.15, 1.15 ) );
          float _wRL = length( ( vCaoLocalPos - vec3( -0.735, 0.296,  1.330 ) ) * vec3( 1.45, 1.15, 1.15 ) );
          float _wRR = length( ( vCaoLocalPos - vec3(  0.735, 0.296,  1.330 ) ) * vec3( 1.45, 1.15, 1.15 ) );
          float _wDist = min( min( _wFL, _wFR ), min( _wRL, _wRR ) );
          float _archOcc = ( 1.0 - smoothstep( 0.28, 0.58, _wDist ) ) * ( 1.0 - smoothstep( 0.45, 0.72, vCaoLocalPos.y ) ) * 0.44;

          float _carAO = clamp( 1.0 - max( _sillOcc, _archOcc ), 0.22, 1.0 );
          vec3 _mbAO = _caoMultiBounce( _carAO, diffuseColor.rgb );
          float _ndvC = clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 );
          float _specAO = _caoSpecOcclusion( _ndvC, _carAO, material.specularRoughness );

          reflectedLight.indirectDiffuse *= _mbAO;
          reflectedLight.indirectSpecular *= _specAO;
          reflectedLight.directDiffuse *= mix( 0.72, 1.0, _carAO );
        }`
      );
    };
    material.needsUpdate = true;
  }

  function attachAAAGroundContactAO(material, heightSpan, strength) {
    if (!material || !material.isMeshStandardMaterial || material._hasContactAO) return;
    material._hasContactAO = true;
    const hSpan = (typeof heightSpan === 'number') ? heightSpan : 1.15;
    const aoStr = (typeof strength === 'number') ? strength : 0.46;
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      return (prevKey ? prevKey.call(this) : '') + '_aaaGroundAO_' + hSpan.toFixed(2);
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uContactAOEnable = sharedContactAOUniform;
      shader.uniforms.uGroundAOSpan = { value: hSpan };
      shader.uniforms.uGroundAOStr = { value: aoStr };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying float vGaoLocalY;
        varying float vGaoNormY;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGaoLocalY = position.y;
        vGaoNormY = normal.y;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uContactAOEnable;
        uniform float uGroundAOSpan;
        uniform float uGroundAOStr;
        varying float vGaoLocalY;
        varying float vGaoNormY;

        vec3 _gaoMultiBounce( float ao, vec3 albedo ) {
          vec3 a =  2.0404 * albedo - 0.3324;
          vec3 b = -4.7951 * albedo + 0.6417;
          vec3 c =  2.7552 * albedo + 0.6903;
          return max( vec3( ao ), ( ( ao * a + b ) * ao + c ) * ao );
        }
        float _gaoSpecOcclusion( float ndv, float ao, float rough ) {
          return clamp( pow( ndv + ao, exp2( -16.0 * rough - 1.0 ) ) - 1.0 + ao, 0.0, 1.0 );
        }`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        if ( uContactAOEnable > 0.5 ) {
          // Ground-base contact seam occlusion (walls/footings/posts meeting terrain) + under-eave occlusion
          float _baseProx = 1.0 - smoothstep( -0.15, uGroundAOSpan, vGaoLocalY );
          float _underEave = smoothstep( 0.05, -0.65, vGaoNormY ) * 0.36;
          float _gAO = clamp( 1.0 - max( _baseProx * uGroundAOStr, _underEave ), 0.38, 1.0 );
          vec3 _mbGAO = _gaoMultiBounce( _gAO, diffuseColor.rgb );
          float _ndvG = clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 );
          float _specGAO = _gaoSpecOcclusion( _ndvG, _gAO, material.specularRoughness );

          reflectedLight.indirectDiffuse *= _mbGAO;
          reflectedLight.indirectSpecular *= _specGAO;
        }`
      );
    };
    material.needsUpdate = true;
  }
  // =========================================================================
  // TECHNOLOGY #7B: AAA GEOMETRIC SPECULAR ANTI-ALIASING (Kaplanyan / Tokuyoshi)
  // - Screen-space shading-normal derivative variance -> perceptual roughness floor
  // - Eliminates specular pixel-shimmering on guardrails, chalets, arches, road & VAZ-2108
  // - 100% Potato preset bypass (sharedSpecAAUniform = 0.0)
  // =========================================================================
  function attachAAASpecularAA(material, varianceScale, maxRoughSq) {
    if (!material || !material.isMeshStandardMaterial || material._hasSpecAA) return;
    material._hasSpecAA = true;
    const vScale = (typeof varianceScale === 'number') ? varianceScale : 0.45;
    const vClamp = (typeof maxRoughSq === 'number') ? maxRoughSq : 0.22;
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      return (prevKey ? prevKey.call(this) : '') + '_aaaSpecAA_' + vScale.toFixed(2) + '_' + vClamp.toFixed(2);
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uSpecAAEnable = sharedSpecAAUniform;
      shader.uniforms.uSpecAAVarScale = { value: vScale };
      shader.uniforms.uSpecAAClamp = { value: vClamp };

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uSpecAAEnable;
        uniform float uSpecAAVarScale;
        uniform float uSpecAAClamp;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if ( uSpecAAEnable > 0.5 ) {
          vec3 _saaDx = dFdx( normal );
          vec3 _saaDy = dFdy( normal );
          float _saaVar = max( dot( _saaDx, _saaDx ), dot( _saaDy, _saaDy ) );
          float _saaKernelR2 = min( 2.0 * uSpecAAVarScale * _saaVar, uSpecAAClamp );
          roughnessFactor = clamp( sqrt( roughnessFactor * roughnessFactor + _saaKernelR2 ), 0.04, 1.0 );
        }`
      );
    };
    material.needsUpdate = true;
  }
  const sharedSunDirUniform = { value: new THREE.Vector3(0.55, 0.28, -0.78).normalize() };
  const sharedSunColorUniform = { value: new THREE.Color(0xffe2b5) };

  // =========================================================================
  // STAGE 8: AAA SUBSURFACE SCATTERING (BARRE-BRISEBOIS GDC TRANSLUCENCY)
  // - Snowdrifts & Alpine Peaks: glacial cyan wrap-scatter + backlit golden crest glow + crystal sparkle
  // - Alpine Pine Foliage: backlit emerald-gold needle transmission through thin tips
  // =========================================================================
  // =========================================================================
  // TECH #5: AAA AUTOMOTIVE DUAL-LOBE CLEARCOAT + FRESNEL RIM (VAZ-2108 #13)
  // - Google Filament Clear Coat BRDF: GGX NDF + Kelemen Visibility + Schlick Fresnel (F0=0.04)
  // - Energy-Conserving Base Coat Attenuation (1.0 - Fc) + Separate Orange-Peel Clearcoat Normal
  // - Grazing-Angle Alpine Sky/Horizon Fresnel Rim + Warm Sun Rim Highlight (Shadow-Aware!)
  // - Rally Lower-Sill Grime Attenuation (mirror roof & hood, dust-dulled lower rocker sills)
  // - 100% Potato preset bypass (sharedCarCoatUniform = 0.0)
  // =========================================================================
  function attachAAACarPaintShader(material, opts) {
    const cfg = Object.assign({
      coatStrength: 1.0,
      coatRoughness: 0.075,
      orangePeel: 0.0085,
      fresnelRim: 0.72,
      sillGrime: 1.0,
      cacheTag: 'body'
    }, opts || {});

    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'aaa_car_coat_' + cfg.cacheTag;
    };

    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uCarCoatEnabled = sharedCarCoatUniform;
      shader.uniforms.uSunDirW = sharedSunDirUniform;
      shader.uniforms.uSunColW = sharedSunColorUniform;
      shader.uniforms.uCoatStrength = { value: cfg.coatStrength };
      shader.uniforms.uCoatRough = { value: cfg.coatRoughness };
      shader.uniforms.uOrangePeel = { value: cfg.orangePeel };
      shader.uniforms.uFresnelRim = { value: cfg.fresnelRim };
      shader.uniforms.uSillGrime = { value: cfg.sillGrime };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCarLocalPos;
        varying vec3 vCarWorldNorm;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCarLocalPos = position;
        vec3 _carNv = normalize( transformedNormal );
        vCarWorldNorm = normalize( vec3(
          dot( viewMatrix[0].xyz, _carNv ),
          dot( viewMatrix[1].xyz, _carNv ),
          dot( viewMatrix[2].xyz, _carNv )
        ) );`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uCarCoatEnabled;
        uniform vec3 uSunDirW;
        uniform vec3 uSunColW;
        uniform float uCoatStrength;
        uniform float uCoatRough;
        uniform float uOrangePeel;
        uniform float uFresnelRim;
        uniform float uSillGrime;
        varying vec3 vCarLocalPos;
        varying vec3 vCarWorldNorm;

        // Google Filament Clear Coat GGX NDF
        float _ccD_GGX( float NoH, float a ) {
          float a2 = a * a;
          float f = ( NoH * a2 - NoH ) * NoH + 1.0;
          return a2 / max( 3.14159265 * f * f, 0.0001 );
        }
        // Kelemen (2001) Clear Coat Visibility Term (Filament)
        float _ccV_Kelemen( float LoH ) {
          return 0.25 / max( LoH * LoH, 0.001 );
        }
        // Polyurethane Clear Coat Schlick Fresnel (IOR 1.5 -> F0 = 0.04)
        float _ccF_Schlick( float u ) {
          float m = clamp( 1.0 - u, 0.0, 1.0 );
          float m2 = m * m;
          return 0.04 + 0.96 * ( m2 * m2 * m );
        }`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        if ( uCarCoatEnabled > 0.5 ) {
          // Rally lower-sill dust/spray attenuation (roof & hood stay 100% mirror-lacquered)
          float _sillMask = mix( 1.0, mix( 0.32, 1.0, smoothstep( 0.16, 0.52, vCarLocalPos.y ) ), uSillGrime );
          float _ccWeight = uCoatStrength * _sillMask;

          // Subtle automotive clearcoat orange-peel micro-normal (distinct from base coat)
          vec3 _ccN = geometry.normal;
          if ( uOrangePeel > 0.0001 ) {
            float _op1 = sin( vCarLocalPos.x * 78.0 + vCarLocalPos.z * 64.0 ) * cos( vCarLocalPos.y * 72.0 - vCarLocalPos.z * 58.0 );
            float _op2 = sin( vCarLocalPos.x * 134.0 - vCarLocalPos.y * 118.0 + vCarLocalPos.z * 96.0 );
            _ccN = normalize( _ccN + vec3( _op1 * uOrangePeel, _op2 * uOrangePeel * 0.75, 0.0 ) );
          }

          vec3 _V = normalize( geometry.viewDir );
          vec3 _L = normalize( ( viewMatrix * vec4( uSunDirW, 0.0 ) ).xyz );
          vec3 _H = normalize( _V + _L );
          float _NoV = clamp( dot( _ccN, _V ), 0.001, 1.0 );
          float _NoL = clamp( dot( _ccN, _L ), 0.0, 1.0 );
          float _NoH = clamp( dot( _ccN, _H ), 0.0, 1.0 );
          float _LoH = clamp( dot( _L, _H ), 0.001, 1.0 );

          // Shadow-map awareness so clearcoat sun lobe disappears cleanly in tunnel & mountain shadows
          float _sunVisCC = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            DirectionalLightShadow _dShCC = directionalLightShadows[ 0 ];
            _sunVisCC = receiveShadow ? getShadow(
              directionalShadowMap[ 0 ],
              _dShCC.shadowMapSize,
              _dShCC.shadowBias,
              _dShCC.shadowRadius,
              vDirectionalShadowCoord[ 0 ]
            ) : 1.0;
          #endif

          // 1. Filament Direct Dual-Lobe Clear Coat Specular + Energy Conservation (1 - Fc)
          float _ccAlpha = max( 0.006, uCoatRough * uCoatRough );
          float _Fc = _ccF_Schlick( _LoH ) * _ccWeight;
          float _Frc = _ccD_GGX( _NoH, _ccAlpha ) * _ccV_Kelemen( _LoH ) * _Fc;
          reflectedLight.directDiffuse *= ( 1.0 - _Fc );
          reflectedLight.directSpecular = reflectedLight.directSpecular * ( 1.0 - _Fc )
            + uSunColW * ( _Frc * _NoL * _sunVisCC * 1.15 );

          // 2. Grazing-Angle Alpine Sky/Horizon Fresnel Rim + Warm Sun-Edge Rim
          float _FcView = _ccF_Schlick( _NoV ) * _ccWeight;
          vec3 _wn = normalize( vCarWorldNorm );
          float _upRim = smoothstep( -0.25, 0.75, _wn.y );
          vec3 _alpineSkyRim = mix( vec3( 0.28, 0.36, 0.48 ), vec3( 0.78, 0.88, 1.0 ), _upRim );
          float _sunEdge = pow( clamp( dot( -_V, _L ) * 0.5 + 0.5, 0.0, 1.0 ), 3.0 ) * _sunVisCC;
          vec3 _rimTint = mix( _alpineSkyRim, uSunColW * 1.15, _sunEdge * 0.52 );
          reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * ( 1.0 - _FcView * 0.35 )
            + _rimTint * ( _FcView * uFresnelRim * mix( 0.38, 1.0, _sunVisCC ) );
        }`
      );
    };
  }

  function attachSnowSSSShader(material, sparkleStrength) {
    const prevCompile = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uSunDirW = sharedSunDirUniform;
      shader.uniforms.uSunColW = sharedSunColorUniform;
      shader.uniforms.uSparkleAmt = { value: sparkleStrength };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSssWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSssWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDirW;
        uniform vec3 uSunColW;
        uniform float uSparkleAmt;
        varying vec3 vSssWorldPos;
        float _snowHash(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // Detect Alpine snow coverage from bright cool diffuse color & altitude
        float _snowLuma = dot( diffuseColor.rgb, vec3( 0.25, 0.35, 0.40 ) );
        float _snowMask = smoothstep( 0.48, 0.78, _snowLuma );
        if ( _snowMask > 0.01 ) {
          vec3 _sunView = normalize( ( viewMatrix * vec4( uSunDirW, 0.0 ) ).xyz );
          float _ndl = dot( geometry.normal, _sunView );

          // 1. Wrap-diffuse glacial cyan subsurface scatter across shadow terminator
          float _wrap = clamp( ( _ndl + 0.55 ) / 1.55, 0.0, 1.0 );
          float _shadowSide = smoothstep( 0.35, -0.35, _ndl );
          vec3 _iceTint = vec3( 0.46, 0.74, 0.98 );
          reflectedLight.indirectDiffuse += _iceTint * ( 0.22 * _wrap + 0.16 * _shadowSide ) * _snowMask;

          // 2. Backlit snow-crest warm golden translucency (Barre-Brisebois view-dependent SSS)
          vec3 _backH = normalize( _sunView + geometry.normal * 0.42 );
          float _backLit = pow( clamp( dot( geometry.viewDir, -_backH ), 0.0, 1.0 ), 3.5 );
          float _rim = pow( 1.0 - clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 ), 2.5 );
          reflectedLight.directDiffuse += uSunColW * ( _backLit * 0.42 + _rim * 0.14 ) * _snowMask;

          // 3. Physically-Based Stochastic Micro-Facet Snow Glints (John Edwards, Journey GDC 2013 / Zucconi 2019)
          if ( uSparkleAmt > 0.01 && _ndl > 0.08 ) {
            float _camDist = length( vViewPosition );
            float _distFade = smoothstep( 54.0, 4.5, _camDist );
            if ( _distFade > 0.01 ) {
              vec2 _gCoord = vSssWorldPos.xz * 22.0 + vec2( vSssWorldPos.y * 13.0, -vSssWorldPos.y * 9.0 );
              vec2 _gCell = floor( _gCoord );
              vec2 _gFrac = fract( _gCoord ) - 0.5;
              // Soft circular crystal footprint eliminates square-grid blockiness
              float _circ = smoothstep( 0.48, 0.12, length( _gFrac ) );
              float _h1 = _snowHash( _gCell );
              float _h2 = _snowHash( _gCell + vec2( 17.3, 41.7 ) );
              float _h3 = _snowHash( _gCell + vec2( 53.1, 11.9 ) );
              // Random micro-facet ice crystal normal tilted around surface normal
              vec3 _facetOff = normalize( vec3( _h1 - 0.5, _h2 - 0.5, _h3 - 0.5 ) );
              vec3 _facetN = normalize( geometry.normal + _facetOff * 0.55 );
              vec3 _halfV = normalize( _sunView + geometry.viewDir );
              float _microSpec = pow( clamp( dot( _facetN, _halfV ), 0.0, 1.0 ), 84.0 );
              float _sparse = step( 0.86, _h1 );
              float _glint = _microSpec * _sparse * _circ * _distFade * clamp( _ndl * 1.4, 0.0, 1.0 );
              reflectedLight.directSpecular += uSunColW * vec3( 1.05, 1.08, 1.15 ) * ( _glint * uSparkleAmt * 2.1 * _snowMask );
            }
          }
        }`
      );
    };
  }

  // =========================================================================
  // TECH #3: AAA FOLIAGE SSS + VOLUMETRIC SNOW-CAP + CRYTEK GPU GEMS 3 WIND SWAY
  // - Synchronized Primary Trunk Bending (length-preserving arc, Tiago Sousa Listing 16-3)
  // - Vectorized 4-Wave SmoothTriangleWave Detail Branch Sway & Edge Flutter (Listing 16-1/16-2)
  // - Double-Sided Up-Normal Snow-Cap Cushions (top snowy, underside dark emerald pine, PBR shift)
  // - Barré-Brisebois (GDC 2011) Thickness/Tip Backlit Needle SSS + Snow Glacial SSS + Shadow Respect
  // =========================================================================
  const CRYTEK_WIND_VERT_PARS = `
    uniform float uWindTime;
    uniform float uWindStrength;
    vec4 _smoothCurve( vec4 x ) { return x * x * ( 3.0 - 2.0 * x ); }
    vec4 _triWave( vec4 x ) { return abs( fract( x + 0.5 ) * 2.0 - 1.0 ); }
    vec4 _smoothTriWave( vec4 x ) { return _smoothCurve( _triWave( x ) ); }
  `;

  function attachAAATrunkWindShader(material) {
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'aaa_trunk_wind';
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uWindTime = sharedCloudTimeUniform;
      shader.uniforms.uWindStrength = sharedFoliageWindUniform;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        ${CRYTEK_WIND_VERT_PARS}`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if ( uWindStrength > 0.01 ) {
          vec3 _instPos = vec3( 0.0 );
          vec2 _windLocalXZ = vec2( 0.82, 0.57 );
          #ifdef USE_INSTANCING
            _instPos = instanceMatrix[3].xyz;
            _windLocalXZ = normalize( vec2(
              dot( instanceMatrix[0].xyz, vec3( 0.82, 0.0, 0.57 ) ),
              dot( instanceMatrix[2].xyz, vec3( 0.82, 0.0, 0.57 ) )
            ) + vec2( 0.0001 ) );
          #endif
          float _objPhase = dot( _instPos, vec3( 0.37, 0.19, 0.43 ) );
          float _gust = 0.62 + 0.48 * sin( uWindTime * 0.68 + _instPos.x * 0.022 + _instPos.z * 0.018 )
                             + 0.24 * sin( uWindTime * 1.55 + _objPhase );
          float _hNorm = clamp( transformed.y / 7.8, 0.0, 1.0 );
          float _fBF = _hNorm * 0.40;
          _fBF += 1.0;
          _fBF *= _fBF;
          _fBF = _fBF * _fBF - _fBF;
          float _origLen = length( transformed );
          if ( _origLen > 0.01 ) {
            vec3 _bent = transformed;
            _bent.xz += _windLocalXZ * ( _fBF * _gust * 0.19 * uWindStrength );
            transformed = normalize( _bent ) * _origLen;
          }
        }`
      );
    };
  }

  function attachFoliageSSSShader(material) {
    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'aaa_foliage_sss_snow_wind';
    };
    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.uniforms.uSunDirW = sharedSunDirUniform;
      shader.uniforms.uSunColW = sharedSunColorUniform;
      shader.uniforms.uWindTime = sharedCloudTimeUniform;
      shader.uniforms.uWindStrength = sharedFoliageWindUniform;
      shader.uniforms.uSnowCapAmt = sharedFoliageSnowUniform;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        ${CRYTEK_WIND_VERT_PARS}
        varying vec3 vFolWorldPos;
        varying vec3 vFolWorldNorm;
        varying float vFolTipMask;
        varying float vFolHeightNorm;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFolHeightNorm = clamp( position.y / 7.8, 0.0, 1.0 );
        vFolTipMask = clamp( length( position.xz ) / 2.15, 0.0, 1.0 );

        if ( uWindStrength > 0.01 ) {
          vec3 _instPos = vec3( 0.0 );
          vec2 _windLocalXZ = vec2( 0.82, 0.57 );
          #ifdef USE_INSTANCING
            _instPos = instanceMatrix[3].xyz;
            _windLocalXZ = normalize( vec2(
              dot( instanceMatrix[0].xyz, vec3( 0.82, 0.0, 0.57 ) ),
              dot( instanceMatrix[2].xyz, vec3( 0.82, 0.0, 0.57 ) )
            ) + vec2( 0.0001 ) );
          #endif

          // Level 1: Synchronized Primary Trunk Arc Bending (matches trunkMat 1:1)
          float _objPhase = dot( _instPos, vec3( 0.37, 0.19, 0.43 ) );
          float _gust = 0.62 + 0.48 * sin( uWindTime * 0.68 + _instPos.x * 0.022 + _instPos.z * 0.018 )
                             + 0.24 * sin( uWindTime * 1.55 + _objPhase );
          float _fBF = vFolHeightNorm * 0.40;
          _fBF += 1.0;
          _fBF *= _fBF;
          _fBF = _fBF * _fBF - _fBF;
          float _origLen = length( transformed );
          if ( _origLen > 0.01 ) {
            vec3 _bent = transformed;
            _bent.xz += _windLocalXZ * ( _fBF * _gust * 0.19 * uWindStrength );
            transformed = normalize( _bent ) * _origLen;
          }

          // Level 2 & 3: Crytek 4-Wave SmoothTriangleWave Detail Branch Bob & Needle-Tip Edge Flutter
          if ( uWindStrength > 0.75 ) {
            float _branchPhase = _objPhase + floor( position.y * 1.7 ) * 1.37;
            float _vtxPhase = dot( position.xyz, vec3( 0.85 ) ) + _branchPhase;
            vec2 _wavesIn = uWindTime * 0.72 + vec2( _vtxPhase, _branchPhase );
            vec4 _waves = ( fract( _wavesIn.xxyy * vec4( 1.975, 0.793, 0.375, 0.193 ) ) * 2.0 - 1.0 );
            _waves = _smoothTriWave( _waves ) * 2.0 - 1.0;
            vec2 _wavesSum = _waves.xz + _waves.yw;
            float _detailAmp = vFolTipMask * ( 0.45 + 0.55 * vFolHeightNorm ) * _gust * uWindStrength;
            transformed.y += _wavesSum.y * _detailAmp * 0.055;
            transformed.xz += objectNormal.xz * ( _wavesSum.x * _detailAmp * 0.045 );
          }
        }

        vec4 _folLocalP = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          _folLocalP = instanceMatrix * _folLocalP;
        #endif
        vFolWorldPos = ( modelMatrix * _folLocalP ).xyz;
        vec3 _folNv = normalize( transformedNormal );
        vFolWorldNorm = normalize( vec3(
          dot( viewMatrix[0].xyz, _folNv ),
          dot( viewMatrix[1].xyz, _folNv ),
          dot( viewMatrix[2].xyz, _folNv )
        ) );`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDirW;
        uniform vec3 uSunColW;
        uniform float uSnowCapAmt;
        varying vec3 vFolWorldPos;
        varying vec3 vFolWorldNorm;
        varying float vFolTipMask;
        varying float vFolHeightNorm;
        float _folSnowClump( vec3 wp ) {
          float n1 = sin( wp.x * 1.45 + sin( wp.z * 1.15 ) * 1.3 ) * cos( wp.z * 1.35 - wp.y * 0.95 );
          float n2 = sin( wp.x * 3.10 - wp.z * 2.85 + wp.y * 2.15 ) * 0.45;
          return clamp( 0.5 + n1 * 0.36 + n2 * 0.24, 0.0, 1.0 );
        }`
      );

      // 1) Volumetric Up-Normal Alpine Snow-Cap Cushions on upper bough faces (undersides stay dark emerald!)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float _folSnowCap = 0.0;
        vec3 _folWN = normalize( vFolWorldNorm );
        if ( uSnowCapAmt > 0.01 ) {
          // DoubleSide awareness: only top face of boughs catches falling snow!
          float _boughUp = clamp( gl_FrontFacing ? _folWN.y : -_folWN.y, 0.0, 1.0 );
          float _altFactor = smoothstep( 12.0, 78.0, vFolWorldPos.y );
          float _clump = _folSnowClump( vFolWorldPos );
          float _exposure = 0.28 + 0.42 * vFolHeightNorm + 0.30 * vFolTipMask;
          float _snowSignal = _boughUp * 0.88 + _altFactor * 0.30 + _exposure * 0.24 + ( _clump - 0.5 ) * 0.30;
          _folSnowCap = smoothstep( 0.72, 1.04, _snowSignal ) * uSnowCapAmt;

          // Rich deep Alpine snow cushion color (cool shadow base -> bright sunlit crest)
          vec3 _snowCol = mix( vec3( 0.75, 0.84, 0.94 ), vec3( 0.94, 0.97, 1.0 ), smoothstep( 0.35, 0.92, _boughUp ) );
          // Subtle dark frost rim right where snow meets pine needles
          float _frostRim = clamp( _folSnowCap * ( 1.0 - _folSnowCap ) * 3.6, 0.0, 1.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - _frostRim * 0.14 ), _snowCol, _folSnowCap );
        }`
      );

      // 2) PBR Roughness Shift (waxy pine needles 0.84 vs sparkling snow cushions 0.48)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if ( _folSnowCap > 0.01 ) {
          roughnessFactor = mix( roughnessFactor, 0.48, _folSnowCap );
        }`
      );

      // 3) Fluffy Snow-Cushion Normal Softening (smooths harsh needle bumps under thick snow)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if ( _folSnowCap > 0.01 ) {
          vec3 _geomN = normalize( ( viewMatrix * vec4( gl_FrontFacing ? _folWN : -_folWN, 0.0 ) ).xyz );
          normal = normalize( mix( normal, _geomN, _folSnowCap * 0.62 ) );
        }`
      );

      // 4) Barré-Brisebois (GDC 2011) Thickness/Tip Backlit Needle SSS + Glacial Snow SSS + Shadow Occlusion
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec3 _sunViewF = normalize( ( viewMatrix * vec4( uSunDirW, 0.0 ) ).xyz );
        float _sunVisF = 1.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow _dShF = directionalLightShadows[ 0 ];
          _sunVisF = receiveShadow ? getShadow(
            directionalShadowMap[ 0 ],
            _dShF.shadowMapSize,
            _dShF.shadowBias,
            _dShF.shadowRadius,
            vDirectionalShadowCoord[ 0 ]
          ) : 1.0;
        #endif

        // Thinness mask: outer bough tips & upper shoots transmit golden-emerald sunlight; inner core & thick snow block it
        float _thinMask = ( 0.22 + 0.50 * vFolTipMask + 0.28 * vFolHeightNorm ) * ( 1.0 - _folSnowCap * 0.88 );
        vec3 _folLt = normalize( _sunViewF + geometry.normal * 0.45 );
        float _folTrans = pow( clamp( dot( geometry.viewDir, -_folLt ), 0.0, 1.0 ), 3.2 );
        float _folBackDiff = clamp( dot( -geometry.normal, _sunViewF ) * 0.6 + 0.4, 0.0, 1.0 );
        vec3 _needleGlow = vec3( 0.38, 0.68, 0.16 ) * uSunColW;
        reflectedLight.directDiffuse += _needleGlow * ( _folTrans * 0.85 + _folBackDiff * 0.20 ) * _thinMask * mix( 0.25, 1.0, _sunVisF );

        // Snow-cap glacial cyan wrap scatter & golden rim glow so snowy branches harmonize with Alpine cliffs
        if ( _folSnowCap > 0.02 ) {
          float _ndlS = dot( geometry.normal, _sunViewF );
          float _wrapS = clamp( ( _ndlS + 0.55 ) / 1.55, 0.0, 1.0 );
          float _rimS = pow( 1.0 - clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 ), 2.6 );
          reflectedLight.indirectDiffuse += vec3( 0.46, 0.74, 0.98 ) * ( 0.22 * _wrapS ) * _folSnowCap;
          reflectedLight.directDiffuse += uSunColW * ( _rimS * 0.22 ) * _folSnowCap * mix( 0.3, 1.0, _sunVisF );
        }`
      );
    };
  }

  // =========================================================================
  // STAGE 7: AAA REAL-TIME PLANAR REFLECTION SYSTEM
  // - Dynamic local-road-plane mirrored virtual camera (follows Alpine climb!)
  // - Projective texture matrix (zero winding flip, exact law of reflection)
  // - Fresnel + PBR roughness wet-puddle masking + normal-map ripple distortion
  // =========================================================================
  const planarRefl = {
    enabled: true,
    rt: null,
    virtCam: new THREE.PerspectiveCamera(62, 1, 0.3, 1200),
    matrix: new THREE.Matrix4(),
    biasMatrix: new THREE.Matrix4().set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    ),
    uniforms: {
      uPlanarReflMap: { value: null },
      uPlanarReflMatrix: { value: new THREE.Matrix4() },
      uPlanarReflStrength: { value: 0.95 },
      uRoadWetLevel: { value: 0.55 }, // 0.0 dry, 0.55 damp puddles, 1.0 soaked rain
      uReflTexelSize: { value: new THREE.Vector2(1 / 480, 1 / 270) }
    },
    roadMeshRef: null,
    _planePt: new THREE.Vector3(),
    _planeN: new THREE.Vector3(),
    _camFwd: new THREE.Vector3(),
    _lookPt: new THREE.Vector3(),
    _tmpV: new THREE.Vector3(),

    init(quality) {
      if (this.rt) {
        this.rt.dispose();
        this.rt = null;
      }
      if (quality === 'potato' || quality === 'low') {
        this.enabled = false;
        this.uniforms.uPlanarReflStrength.value = 0.0;
        if (quality === 'potato') {
          this.uniforms.uRoadWetLevel.value = 0.0;
        } else {
          this.applyWetness(state.settings.roadWetness);
        }
        return;
      }
      this.enabled = true;
      const w = quality === 'high' ? 560 : 384;
      const h = quality === 'high' ? 315 : 216;
      this.rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false
      });
      this.uniforms.uPlanarReflMap.value = this.rt.texture;
      this.uniforms.uReflTexelSize.value.set(1 / w, 1 / h);
      this.uniforms.uPlanarReflStrength.value = quality === 'high' ? 1.0 : 0.90;
      this.applyWetness(state.settings.roadWetness);
    },

    applyWetness(mode) {
      this.uniforms.uRoadWetLevel.value = mode === 'wet' ? 1.0 : (mode === 'dry' ? 0.08 : 0.58);
    },

    render() {
      if (!this.enabled || !this.rt || !this.roadMeshRef) return;
      const f = trackFrames[car.trackIdx];
      if (!f) return;

      // Local road tangent plane right under the player's car
      this._planePt.set(car.pos.x, car.pos.y - 0.04, car.pos.z);
      this._planeN.copy(f.up).normalize();

      // Mirror main camera position across local road plane
      this._tmpV.subVectors(camera.position, this._planePt);
      const distCam = this._tmpV.dot(this._planeN);
      if (distCam <= 0.05) return; // Camera below road plane -> skip

      this.virtCam.fov = camera.fov;
      this.virtCam.aspect = camera.aspect;
      this.virtCam.near = camera.near;
      this.virtCam.far = camera.far;
      this.virtCam.updateProjectionMatrix();

      this.virtCam.position.copy(camera.position).addScaledVector(this._planeN, -2 * distCam);

      // Mirror a point along camera's forward look ray (sync matrixWorld for zero 1-frame lag)
      camera.updateMatrixWorld();
      camera.getWorldDirection(this._camFwd);
      this._lookPt.copy(camera.position).addScaledVector(this._camFwd, 14);
      this._tmpV.subVectors(this._lookPt, this._planePt);
      const distLook = this._tmpV.dot(this._planeN);
      this._lookPt.addScaledVector(this._planeN, -2 * distLook);

      this.virtCam.up.set(0, 1, 0);
      this.virtCam.lookAt(this._lookPt);
      this.virtCam.updateMatrixWorld();

      // Eric Lengyel (2005) Oblique View Frustum Near-Plane Clipping:
      // Clips all sub-road terrain/embankment geometry below the reflection plane cleanly on the GPU!
      if (!this._clipPlane) {
        this._clipPlane = new THREE.Plane();
        this._clipVec4 = new THREE.Vector4();
        this._qVec4 = new THREE.Vector4();
        this._clipNormMat = new THREE.Matrix3();
      }
      this._clipPlane.setFromNormalAndCoplanarPoint(this._planeN, this._planePt);
      this._clipPlane.applyMatrix4(this.virtCam.matrixWorldInverse);
      // Ensure normal faces away from virtual camera (plane.w < 0) before modifying row 3
      const cn = this._clipPlane.normal;
      let cw = this._clipPlane.constant + 0.14; // 14cm below plane avoids clipping tire bottoms on slopes
      if (cw < -0.02) {
        this._clipVec4.set(cn.x, cn.y, cn.z, cw);
        const pm = this.virtCam.projectionMatrix;
        const pe = pm.elements;
        this._qVec4.x = (Math.sign(this._clipVec4.x) + pe[8]) / pe[0];
        this._qVec4.y = (Math.sign(this._clipVec4.y) + pe[9]) / pe[5];
        this._qVec4.z = -1.0;
        this._qVec4.w = (1.0 + pe[10]) / pe[14];
        const dotCQ = this._clipVec4.dot(this._qVec4);
        if (Math.abs(dotCQ) > 1e-4) {
          this._clipVec4.multiplyScalar(2.0 / dotCQ);
          pe[2]  = this._clipVec4.x;
          pe[6]  = this._clipVec4.y;
          pe[10] = this._clipVec4.z + 1.0;
          pe[14] = this._clipVec4.w;
        }
      }

      // Build projective reflection UV matrix: bias * P_virt * V_virt (already maps NDC [-1,1] -> UV [0,1]!)
      this.matrix.copy(this.biasMatrix)
        .multiply(this.virtCam.projectionMatrix)
        .multiply(this.virtCam.matrixWorldInverse);
      this.uniforms.uPlanarReflMatrix.value.copy(this.matrix);

      // Render reflected scene into offscreen RT (hide road & contact AO, freeze shadow re-render for speed!)
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      this.roadMeshRef.visible = false;
      if (activeCarObj && activeCarObj.contactAOGroup) activeCarObj.contactAOGroup.visible = false;
      if (skyDomeMesh) skyDomeMesh.position.copy(this.virtCam.position);

      renderer.setRenderTarget(this.rt);
      renderer.clear();
      renderer.render(scene, this.virtCam);
      renderer.setRenderTarget(null);

      // Restore main pass state
      this.roadMeshRef.visible = true;
      if (activeCarObj && activeCarObj.contactAOGroup) activeCarObj.contactAOGroup.visible = !car.falling;
      if (skyDomeMesh) skyDomeMesh.position.copy(camera.position);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
    }
  };

  // Injects distance-faded RNM Micro-Detail Normal Map into Three.js r128 MeshStandardMaterial
  function attachDetailNormalShader(material, detailMap, repeatScale, detailStrength, fadeStart, fadeEnd) {
    material._hasSpecAA = true;
    material.onBeforeCompile = function (shader) {
      shader.uniforms.uDetailNormalMap = { value: detailMap };
      shader.uniforms.uDetailRepeat = { value: repeatScale };
      shader.uniforms.uDetailStrength = { value: detailStrength };
      shader.uniforms.uDetailFade = { value: new THREE.Vector2(fadeStart, fadeEnd) };
      shader.uniforms.uCloudTime = sharedCloudTimeUniform;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloudWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCloudWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normalmap_pars_fragment>',
        `#include <normalmap_pars_fragment>
        uniform sampler2D uDetailNormalMap;
        uniform float uDetailRepeat;
        uniform float uDetailStrength;
        uniform vec2 uDetailFade;
        uniform float uCloudTime;
        varying vec3 vCloudWorldPos;
        float _cShadowWave(vec2 p) {
          float w1 = sin(p.x * 0.014 + p.y * 0.009) * cos(p.y * 0.012 - p.x * 0.007);
          float w2 = sin(p.x * 0.027 - p.y * 0.019 + 1.7) * 0.5;
          return smoothstep(-0.35, 0.72, w1 + w2);
        }`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        'vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;',
        `vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;
        float _camDist = length( vViewPosition );
        float _detFade = smoothstep( uDetailFade.y, uDetailFade.x, _camDist ) * uDetailStrength;
        if ( _detFade > 0.01 ) {
          vec3 _detN = texture2D( uDetailNormalMap, vUv * uDetailRepeat ).xyz * 2.0 - 1.0;
          _detN.xy *= _detFade;
          vec3 _t = mapN + vec3( 0.0, 0.0, 1.0 );
          vec3 _u = vec3( -_detN.xy, _detN.z );
          mapN = normalize( _t * dot( _t, _u ) - _u * _t.z );
        }`
      );

      // Geometric Specular Anti-Aliasing (Kaplanyan screen-space normal variance -> roughness floor)
      // Injected after <normal_fragment_maps> where both perturbed `normal` and `roughnessFactor` are in scope
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 _dndx = dFdx( normal );
        vec3 _dndy = dFdy( normal );
        float _nVar = max( dot( _dndx, _dndx ), dot( _dndy, _dndy ) );
        float _kernelRough = min( 2.0 * _nVar, 0.18 );
        roughnessFactor = clamp( sqrt( roughnessFactor * roughnessFactor + _kernelRough ), 0.04, 1.0 );`
      );

      // Soft drifting Alpine cloud shadows modulating direct sunlight across mountain pass
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float _cloudSh = _cShadowWave( vCloudWorldPos.xz + vec2( uCloudTime * 5.5, uCloudTime * 2.8 ) );
        reflectedLight.directDiffuse *= mix( 0.78, 1.0, _cloudSh );
        reflectedLight.directSpecular *= mix( 0.68, 1.0, _cloudSh );`
      );
    };
  }

  // =========================================================================
  // AAA TRIPLANAR PBR + HEIGHT-BLENDED 3-LAYER TERRAIN SPLATTING SHADER
  // Tech #1: Ben Golus RNM Triplanar + Height-Modulated Axis Weights + UV Sign-Flip
  // Tech #2: Andrey Mishkinis Height-Blended Splatting (Granite Rock / Alpine Moss-Loam /
  //          Wind-Packed Snow) with Slope-Physics Snow Shedding, Meltwater Rim Wetness,
  //          Per-Layer Roughness & Normal Smoothing (Sastrugi Snow Ripples), Potato Bypass
  // =========================================================================
  function attachAAATriplanarShader(material, opts) {
    material._hasSpecAA = true;
    material._hasContactAO = true;
    const cfg = Object.assign({
      scale: 0.068,
      sharpness: 5.5,
      heightBias: 0.85,
      transition: 0.28,
      detailMap: null,
      detailRepeat: 5.5,
      detailStrength: 0.85,
      fadeStart: 4.0,
      fadeEnd: 82.0,
      macroStrata: 0.14,
      splatDepth: 0.15,
      splatSnowCap: 0.20,
      splatMossBoost: 1.0,
      splatRippleScale: 0.28,
      cacheTag: 'rock'
    }, opts || {});

    const prevCompile = material.onBeforeCompile;
    const prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'aaa_tri_splat_' + cfg.cacheTag;
    };

    material.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);

      shader.uniforms.uTriEnabled = sharedTriplanarUniform;
      shader.uniforms.uTriDetailEnabled = sharedTriplanarDetailUniform;
      shader.uniforms.uSplatEnabled = sharedSplatUniform;
      shader.uniforms.uContactAOEnable = sharedContactAOUniform;
      shader.uniforms.uTriScale = { value: cfg.scale };
      shader.uniforms.uTriSharpness = { value: cfg.sharpness };
      shader.uniforms.uTriHeightBias = { value: cfg.heightBias };
      shader.uniforms.uTriTransition = { value: cfg.transition };
      shader.uniforms.uTriMacroStrata = { value: cfg.macroStrata };
      shader.uniforms.uSplatDepth = { value: cfg.splatDepth };
      shader.uniforms.uSplatSnowCap = { value: cfg.splatSnowCap };
      shader.uniforms.uSplatMossBoost = { value: cfg.splatMossBoost };
      shader.uniforms.uSplatRippleScale = { value: cfg.splatRippleScale };
      shader.uniforms.uDetailNormalMap = { value: cfg.detailMap || getMicroDetailNormalMap() };
      shader.uniforms.uDetailRepeat = { value: cfg.detailRepeat };
      shader.uniforms.uDetailStrength = { value: cfg.detailStrength };
      shader.uniforms.uDetailFade = { value: new THREE.Vector2(cfg.fadeStart, cfg.fadeEnd) };
      shader.uniforms.uCloudTime = sharedCloudTimeUniform;

      // Vertex shader: exact world position & world normal (static, non-uniform scale & InstancedMesh)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriWorldPos;
        varying vec3 vTriWorldNorm;
        varying vec3 vCloudWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 _triLocalP = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          _triLocalP = instanceMatrix * _triLocalP;
        #endif
        vec4 _triWp = modelMatrix * _triLocalP;
        vTriWorldPos = _triWp.xyz;
        vCloudWorldPos = _triWp.xyz;
        vec3 _triNv = normalize( transformedNormal );
        vTriWorldNorm = normalize( vec3(
          dot( viewMatrix[0].xyz, _triNv ),
          dot( viewMatrix[1].xyz, _triNv ),
          dot( viewMatrix[2].xyz, _triNv )
        ) );`
      );

      // Fragment shader declarations & RNM / Height-Splat / Macro-Strata / Sastrugi Snow helpers
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uTriEnabled;
        uniform float uTriDetailEnabled;
        uniform float uSplatEnabled;
        uniform float uContactAOEnable;
        uniform float uTriScale;
        uniform float uTriSharpness;
        uniform float uTriHeightBias;
        uniform float uTriTransition;
        uniform float uTriMacroStrata;
        uniform float uSplatDepth;
        uniform float uSplatSnowCap;
        uniform float uSplatMossBoost;
        uniform float uSplatRippleScale;
        uniform sampler2D uDetailNormalMap;
        uniform float uDetailRepeat;
        uniform float uDetailStrength;
        uniform vec2 uDetailFade;
        uniform float uCloudTime;
        varying vec3 vTriWorldPos;
        varying vec3 vTriWorldNorm;
        varying vec3 vCloudWorldPos;

        // Reoriented Normal Mapping (RNM) blend — preserves steep cliff relief without UDN flattening
        vec3 _triRnmBlend( vec3 n1, vec3 n2 ) {
          n1.z += 1.0;
          n2.xy = -n2.xy;
          return normalize( n1 * dot( n1, n2 ) / max( 0.0001, n1.z ) - n2 );
        }

        // Andrey Mishkinis Height-Based Depth-Window Splat Blend (Rock, Moss, Snow)
        vec3 _splatDepthBlend( vec3 w, vec3 h, float depth ) {
          vec3 s = h + w;
          float ma = max( s.x, max( s.y, s.z ) ) - depth;
          vec3 b = max( s - ma, vec3( 0.0 ) );
          b *= step( 0.002, w );
          return b / max( dot( b, vec3( 1.0 ) ), 0.0001 );
        }

        // World-space Alpine strata & macro mineral anti-tiling (zero texture fetches)
        float _triMacroMod( vec3 wp ) {
          float strata = sin( wp.y * 0.19 + sin( wp.x * 0.032 + wp.z * 0.029 ) * 2.2 ) * 0.5
                       + sin( wp.y * 0.43 - wp.x * 0.055 + wp.z * 0.048 ) * 0.25;
          float patchV = sin( wp.x * 0.017 + wp.z * 0.021 ) * cos( wp.z * 0.019 - wp.x * 0.014 );
          return clamp( 1.0 + ( strata * 0.55 + patchV * 0.45 ) * uTriMacroStrata, 0.78, 1.22 );
        }

        // Wind-sculpted Alpine snow sastrugi ripples (height + analytical derivative for normal)
        vec3 _snowSastrugi( vec3 wp, float sc ) {
          vec2 p = wp.xz * sc + vec2( wp.y * sc * 0.35, -wp.y * sc * 0.22 );
          float warp = sin( p.x * 0.41 + p.y * 0.27 ) * 1.35;
          float ph1 = p.x * 0.85 + p.y * 0.48 + warp;
          float ph2 = p.x * 1.95 - p.y * 1.15 - warp * 0.5;
          float h = sin( ph1 ) * 0.58 + sin( ph2 ) * 0.28 + cos( p.x * 0.31 - p.y * 0.37 ) * 0.14;
          float dhx = cos( ph1 ) * 0.49 + cos( ph2 ) * 0.54;
          float dhz = cos( ph1 ) * 0.28 - cos( ph2 ) * 0.32;
          return vec3( h * 0.5 + 0.5, dhx * 0.14, dhz * 0.14 );
        }

        // Organic pine-needle / Alpine moss clump field
        float _mossClump( vec3 wp ) {
          float m1 = sin( wp.x * 0.38 + sin( wp.z * 0.29 ) * 1.6 ) * cos( wp.z * 0.34 - wp.x * 0.21 );
          float m2 = sin( wp.x * 0.92 - wp.z * 0.84 + wp.y * 0.45 ) * 0.5;
          return clamp( 0.5 + m1 * 0.36 + m2 * 0.24, 0.0, 1.0 );
        }

        float _cShadowWave( vec2 p ) {
          float w1 = sin( p.x * 0.014 + p.y * 0.009 ) * cos( p.y * 0.012 - p.x * 0.007 );
          float w2 = sin( p.x * 0.027 - p.y * 0.019 + 1.7 ) * 0.5;
          return smoothstep( -0.35, 0.72, w1 + w2 );
        }`
      );

      // 1) Triplanar Albedo + Height-Modulated Axis Weights (saves _triRockHeight for Height-Blended Splatting)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec3 _triWN = normalize( vTriWorldNorm );
        vec3 _triSign = vec3(
          _triWN.x < 0.0 ? -1.0 : 1.0,
          _triWN.y < 0.0 ? -1.0 : 1.0,
          _triWN.z < 0.0 ? -1.0 : 1.0
        );
        vec2 _triUvX = vTriWorldPos.zy * uTriScale;
        vec2 _triUvY = vTriWorldPos.xz * uTriScale + vec2( 0.33, 0.17 );
        vec2 _triUvZ = vTriWorldPos.xy * uTriScale + vec2( 0.67, 0.41 );
        _triUvX.x *= _triSign.x;
        _triUvY.x *= _triSign.y;
        _triUvZ.x *= -_triSign.z;
        vec3 _triW = vec3( 0.0, 1.0, 0.0 );
        float _triRockHeight = 0.5;
        vec3 _splatW = vec3( 1.0, 0.0, 0.0 );
        float _splatMeltRim = 0.0;
        vec3 _splatSnowInfo = vec3( 0.5, 0.0, 0.0 );

        #ifdef USE_MAP
          if ( uTriEnabled > 0.5 ) {
            vec3 _triBaseW = pow( max( abs( _triWN ), vec3( 0.0001 ) ), vec3( uTriSharpness ) );
            _triBaseW /= max( dot( _triBaseW, vec3( 1.0 ) ), 0.0001 );

            vec4 _triColX = texture2D( map, _triUvX );
            vec4 _triColY = texture2D( map, _triUvY );
            vec4 _triColZ = texture2D( map, _triUvZ );

            vec3 _triH = vec3(
              dot( _triColX.rgb, vec3( 0.299, 0.587, 0.114 ) ),
              dot( _triColY.rgb, vec3( 0.299, 0.587, 0.114 ) ),
              dot( _triColZ.rgb, vec3( 0.299, 0.587, 0.114 ) )
            );
            vec3 _triBlend = _triBaseW + _triH * ( uTriHeightBias * _triBaseW );
            float _triMaxB = max( _triBlend.x, max( _triBlend.y, _triBlend.z ) );
            _triW = max( _triBlend - ( _triMaxB - uTriTransition ), vec3( 0.0 ) );
            _triW /= max( dot( _triW, vec3( 1.0 ) ), 0.0001 );

            _triRockHeight = dot( _triH, _triW );
            vec4 texelColor = _triColX * _triW.x + _triColY * _triW.y + _triColZ * _triW.z;
            texelColor = mapTexelToLinear( texelColor );
            texelColor.rgb *= _triMacroMod( vTriWorldPos );
            diffuseColor *= texelColor;
          } else {
            vec4 texelColor = texture2D( map, vUv );
            texelColor = mapTexelToLinear( texelColor );
            diffuseColor *= texelColor;
          }
        #endif`
      );

      // 2) Height-Blended 3-Layer Terrain Splatting (Granite Rock / Alpine Moss-Loam / Wind-Packed Snow)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR )
          if ( uSplatEnabled > 0.5 && uTriEnabled > 0.5 ) {
            float _up = clamp( _triWN.y, 0.0, 1.0 );
            _splatSnowInfo = _snowSastrugi( vTriWorldPos, uSplatRippleScale );
            float _mossFld = _mossClump( vTriWorldPos );
            float _windFace = dot( normalize( _triWN.xz + vec2( 0.0001 ) ), vec2( 0.78, 0.62 ) );

            // Decode macro biome intent from vertex color + slope/wind accumulation physics
            float _vcLuma = dot( vColor.rgb, vec3( 0.25, 0.35, 0.40 ) );
            float _vcSnow = smoothstep( 0.46, 0.84, _vcLuma );
            float _slopeHold = smoothstep( 0.22, 0.62, _up + ( _splatSnowInfo.x - 0.5 ) * 0.18 + _windFace * 0.08 );
            float _ledgeBonus = smoothstep( 0.58, 0.90, _up + ( _splatSnowInfo.x - 0.5 ) * 0.16 ) * uSplatSnowCap;
            float _wSnowRaw = clamp( _vcSnow * mix( 0.22, 1.15, _slopeHold ) + _ledgeBonus, 0.0, 1.0 );

            float _vcGreen = smoothstep( 0.015, 0.105, vColor.g - max( vColor.r, vColor.b ) * 0.88 );
            float _wMossRaw = clamp( _vcGreen * uSplatMossBoost * smoothstep( 0.34, 0.72, _up ) * ( 1.0 - _wSnowRaw * 0.82 ), 0.0, 0.95 );
            float _wRockRaw = max( 0.0, 1.0 - clamp( _wSnowRaw + _wMossRaw, 0.0, 1.0 ) );

            // Per-layer physical micro-height fields:
            // - Rock ribs protrude high, crevices sink low so snow & moss fill fractures FIRST!
            float _hRock = clamp( _triRockHeight * 0.88 + 0.08, 0.04, 0.98 );
            float _hMoss = clamp( 0.34 + _mossFld * 0.36 + ( 1.0 - _triRockHeight ) * 0.18, 0.05, 0.95 );
            float _hSnow = clamp( 0.44 + _splatSnowInfo.x * 0.30 + smoothstep( 0.55, 0.92, _up ) * 0.18, 0.08, 0.99 );

            _splatW = _splatDepthBlend( vec3( _wRockRaw, _wMossRaw, _wSnowRaw ), vec3( _hRock, _hMoss, _hSnow ), uSplatDepth );

            // Wet meltwater rim where snow edge meets exposed granite (darkens & polishes rock edge)
            _splatMeltRim = clamp( _splatW.x * _splatW.z * 5.2, 0.0, 1.0 );

            // Preserve subtle baked cliff-foot / gorge AO without crushing bright snow
            float _bakedAO = clamp( max( vColor.r, max( vColor.g, vColor.b ) ) / 0.34, 0.76, 1.0 );

            // Layer 1: Exposed Alpine Granite (uses triplanar rock texture + mineral tint + meltwater darkening)
            vec3 _rockTint = mix( vec3( 0.46, 0.50, 0.57 ), vec3( 0.66, 0.63, 0.58 ), smoothstep( 0.35, 0.75, _triRockHeight ) );
            vec3 _colRock = diffuseColor.rgb * _rockTint * ( 1.0 - _splatMeltRim * 0.24 ) * _bakedAO;

            // Layer 2: Alpine Pine-Needle & Mossy Scree (tactile organic micro-variation)
            vec3 _mossBase = mix( vec3( 0.13, 0.22, 0.11 ), vec3( 0.24, 0.33, 0.17 ), _mossFld );
            vec3 _colMoss = _mossBase * mix( 0.72, 1.18, _triRockHeight ) * _bakedAO;

            // Layer 3: Wind-Packed Glacial Snow (crisp bright crests + cool blue-slate ripple troughs)
            vec3 _colSnow = mix( vec3( 0.76, 0.85, 0.95 ), vec3( 0.94, 0.97, 1.0 ), smoothstep( 0.18, 0.85, _splatSnowInfo.x ) );
            // Subtle dark rock-crevice contact shadow right at thin snow edges
            _colSnow *= mix( 0.86, 1.0, smoothstep( 0.15, 0.75, _splatW.z ) ) * mix( 0.90, 1.0, _bakedAO );

            diffuseColor.rgb = _colRock * _splatW.x + _colMoss * _splatW.y + _colSnow * _splatW.z;
          } else {
            diffuseColor.rgb *= vColor;
          }
        #elif defined( USE_COLOR_ALPHA )
          diffuseColor *= vColor;
        #endif`
      );

      // 3) Per-Layer Triplanar Roughness (Granite + Wet Melt Rim / Matte Moss / Crystalline Snow)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          if ( uTriEnabled > 0.5 ) {
            float _rX = texture2D( roughnessMap, _triUvX ).g;
            float _rY = texture2D( roughnessMap, _triUvY ).g;
            float _rZ = texture2D( roughnessMap, _triUvZ ).g;
            float _rockR = roughnessFactor * ( _rX * _triW.x + _rY * _triW.y + _rZ * _triW.z );
            if ( uSplatEnabled > 0.5 ) {
              float _rockWetR = clamp( _rockR - _splatMeltRim * 0.28, 0.36, 0.98 );
              float _mossR = 0.92;
              float _snowR = mix( 0.44, 0.64, _splatSnowInfo.x );
              roughnessFactor = _rockWetR * _splatW.x + _mossR * _splatW.y + _snowR * _splatW.z;
            } else {
              roughnessFactor = _rockR;
            }
          } else {
            vec4 texelRoughness = texture2D( roughnessMap, vUv );
            roughnessFactor *= texelRoughness.g;
          }
        #endif`
      );

      // 4) Triplanar RNM Normal + Per-Layer Height-Splat Normal Blending (Pillowy Snow Sastrugi vs Sharp Granite) + Specular AA
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#ifdef TANGENTSPACE_NORMALMAP
          if ( uTriEnabled > 0.5 ) {
            vec3 _tnX = texture2D( normalMap, _triUvX ).xyz * 2.0 - 1.0;
            vec3 _tnY = texture2D( normalMap, _triUvY ).xyz * 2.0 - 1.0;
            vec3 _tnZ = texture2D( normalMap, _triUvZ ).xyz * 2.0 - 1.0;
            _tnX.xy *= normalScale;
            _tnY.xy *= normalScale;
            _tnZ.xy *= normalScale;

            // Close-range Triplanar Micro-Detail RNM (axis-culled by _triW > 0.02 & skipped under deep snow)
            if ( uTriDetailEnabled > 0.5 && _splatW.z < 0.92 ) {
              float _camDist = length( vViewPosition );
              float _detFade = smoothstep( uDetailFade.y, uDetailFade.x, _camDist ) * uDetailStrength * ( 1.0 - _splatW.z * 0.75 );
              if ( _detFade > 0.01 ) {
                if ( _triW.x > 0.02 ) {
                  vec3 _dX = texture2D( uDetailNormalMap, _triUvX * uDetailRepeat ).xyz * 2.0 - 1.0;
                  _dX.xy *= _detFade;
                  _tnX = _triRnmBlend( _tnX, _dX );
                }
                if ( _triW.y > 0.02 ) {
                  vec3 _dY = texture2D( uDetailNormalMap, _triUvY * uDetailRepeat ).xyz * 2.0 - 1.0;
                  _dY.xy *= _detFade;
                  _tnY = _triRnmBlend( _tnY, _dY );
                }
                if ( _triW.z > 0.02 ) {
                  vec3 _dZ = texture2D( uDetailNormalMap, _triUvZ * uDetailRepeat ).xyz * 2.0 - 1.0;
                  _dZ.xy *= _detFade;
                  _tnZ = _triRnmBlend( _tnZ, _dZ );
                }
              }
            }

            // Compensate tangent-space X for mirrored negative-axis UVs before RNM
            _tnX.x *= _triSign.x;
            _tnY.x *= _triSign.y;
            _tnZ.x *= -_triSign.z;

            // Reorient each plane's tangent normal onto world geometry normal via RNM
            vec3 _absWN = abs( _triWN );
            vec3 _rnmX = _triRnmBlend( vec3( _triWN.zy, _absWN.x ), _tnX );
            vec3 _rnmY = _triRnmBlend( vec3( _triWN.xz, _absWN.y ), _tnY );
            vec3 _rnmZ = _triRnmBlend( vec3( _triWN.xy, _absWN.z ), _tnZ );

            _rnmX.z *= _triSign.x;
            _rnmY.z *= _triSign.y;
            _rnmZ.z *= _triSign.z;

            vec3 _rockWorldN = normalize( _rnmX.zyx * _triW.x + _rnmY.xzy * _triW.y + _rnmZ.xyz * _triW.z );
            vec3 _worldN = _rockWorldN;

            if ( uSplatEnabled > 0.5 ) {
              // Moss softens harsh granite facets; thick snow blankets crevices with gentle wind-ripple sastrugi!
              vec3 _mossWorldN = normalize( mix( _rockWorldN, _triWN, 0.42 ) );
              vec3 _snowWorldN = normalize( mix( _rockWorldN, _triWN, 0.78 ) + vec3( _splatSnowInfo.y, 0.0, _splatSnowInfo.z ) );
              _worldN = normalize( _rockWorldN * _splatW.x + _mossWorldN * _splatW.y + _snowWorldN * _splatW.z );
            }

            normal = normalize( ( viewMatrix * vec4( _worldN, 0.0 ) ).xyz );
          } else {
            vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;
            mapN.xy *= normalScale;
            #ifdef USE_TANGENT
              normal = normalize( vTBN * mapN );
            #else
              normal = perturbNormal2Arb( -vViewPosition, normal, mapN, faceDirection );
            #endif
          }
          // Geometric Specular Anti-Aliasing (Kaplanyan screen-space normal variance -> roughness floor)
          vec3 _dndx = dFdx( normal );
          vec3 _dndy = dFdy( normal );
          float _nVar = max( dot( _dndx, _dndx ), dot( _dndy, _dndy ) );
          float _kernelRough = min( 2.0 * _nVar, 0.18 );
          roughnessFactor = clamp( sqrt( roughnessFactor * roughnessFactor + _kernelRough ), 0.04, 1.0 );
        #endif`
      );

      // 5) Soft drifting Alpine cloud shadows across mountain pass
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float _cloudSh = _cShadowWave( vCloudWorldPos.xz + vec2( uCloudTime * 5.5, uCloudTime * 2.8 ) );
        reflectedLight.directDiffuse *= mix( 0.78, 1.0, _cloudSh );
        reflectedLight.directSpecular *= mix( 0.68, 1.0, _cloudSh );
        // Technology #8: Terrain Fissure & Snow-Rock Seam Contact AO (Jimenez Multi-Bounce + Frostbite Specular AO)
        if ( uContactAOEnable > 0.5 && uTriEnabled > 0.5 ) {
          float _fissureAO = mix( 0.62, 1.0, smoothstep( 0.08, 0.62, _triRockHeight ) );
          float _seamAO = 1.0 - _splatMeltRim * 0.24;
          float _tAO = clamp( _fissureAO * _seamAO, 0.45, 1.0 );
          vec3 _tA =  2.0404 * diffuseColor.rgb - 0.3324;
          vec3 _tB = -4.7951 * diffuseColor.rgb + 0.6417;
          vec3 _tC =  2.7552 * diffuseColor.rgb + 0.6903;
          vec3 _tMbAO = max( vec3( _tAO ), ( ( _tAO * _tA + _tB ) * _tAO + _tC ) * _tAO );
          float _tNdv = clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 );
          float _tSpecAO = clamp( pow( _tNdv + _tAO, exp2( -16.0 * material.specularRoughness - 1.0 ) ) - 1.0 + _tAO, 0.0, 1.0 );
          reflectedLight.indirectDiffuse *= _tMbAO;
          reflectedLight.indirectSpecular *= _tSpecAO;
        }`
      );
    };
  }

  // ============================================================
  // PRE-BAKED HIGH-RES WORLD PBR TEXTURES (1536px ASPHALT / 1024px ROCK & MOUNTAINS)
  // ============================================================
  const WORLD_PBR_DATA = window.WORLD_PBR_DATA;

  function makeBakedWorldTexture(dataUri, aniso) {
    const tex = new THREE.Texture();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (aniso) tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const img = new Image();
    img.onload = function () {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = dataUri;
    return tex;
  }

  let _cachedAsphaltMaps = null;
  function createAsphaltMaps() {
    if (_cachedAsphaltMaps) return _cachedAsphaltMaps;
    const d = WORLD_PBR_DATA.asphalt;
    _cachedAsphaltMaps = {
      map: makeBakedWorldTexture(d.map, true),
      normalMap: makeBakedWorldTexture(d.normalMap, true),
      roughnessMap: makeBakedWorldTexture(d.roughnessMap, false),
      aoMap: null
    };
    return _cachedAsphaltMaps;
  }

  let _cachedRockMaps = null;
  function getAlpineRockMaps() {
    if (_cachedRockMaps) return _cachedRockMaps;
    const d = WORLD_PBR_DATA.rock;
    _cachedRockMaps = {
      map: makeBakedWorldTexture(d.map, true),
      normalMap: makeBakedWorldTexture(d.normalMap, true),
      roughnessMap: makeBakedWorldTexture(d.roughnessMap, false),
      aoMap: null
    };
    return _cachedRockMaps;
  }

  let _cachedMountainMaps = null;
  function getAlpineMountainMaps() {
    if (_cachedMountainMaps) return _cachedMountainMaps;
    const d = WORLD_PBR_DATA.mountain;
    _cachedMountainMaps = {
      map: makeBakedWorldTexture(d.map, true),
      normalMap: makeBakedWorldTexture(d.normalMap, true),
      roughnessMap: makeBakedWorldTexture(d.roughnessMap, false)
    };
    return _cachedMountainMaps;
  }

  function createStoneMasonryMaps() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const macroH = new Float32Array(size * size);
    const microH = new Float32Array(size * size);
    const roughBuf = new Float32Array(size * size);
    const rows = 8, cols = 4;

    function blkHash(cx, cy, salt) {
      let n = ((cx * 374761393) ^ (cy * 668265263) ^ (salt * 1442695041)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const wobX = NoiseKit.noise2D(nx * 10, ny * 10, 10) * 0.011;
        const wobY = NoiseKit.noise2D(nx * 10 + 4.3, ny * 10 + 1.9, 10) * 0.009;
        let gy = (ny + wobY) * rows;
        if (gy < 0) gy += rows;
        const rowI = Math.floor(gy) % rows;
        const rowF = gy - Math.floor(gy);
        let gx = (nx + wobX) * cols + (rowI & 1) * 0.5;
        if (gx < 0) gx += cols;
        const colI = Math.floor(gx) % cols;
        const colF = gx - Math.floor(gx);

        const bh1 = blkHash(colI, rowI, 17);
        const bh2 = blkHash(colI, rowI, 53);
        const bh3 = blkHash(colI, rowI, 97);

        const dxEdge = Math.min(colF, 1.0 - colF) * (rows / cols);
        const dyEdge = Math.min(rowF, 1.0 - rowF);
        const dJoint = Math.min(dxEdge, dyEdge);

        const mortarW = 0.052 + NoiseKit.noise2D(nx * 28, ny * 28, 28) * 0.010;
        const isMortar = dJoint < mortarW;
        const bev = Math.max(0, Math.min(1, (dJoint - mortarW) / 0.11));
        const bevS = bev * bev * (3.0 - 2.0 * bev);

        const chisel = NoiseKit.fbm2D(nx * 24 + bh1 * 4, ny * 24 + bh2 * 4, 3, 24);
        const speck = NoiseKit.noise2D(nx * 96, ny * 96, 96);

        const stoneLuma = 114 + (bh1 - 0.5) * 44 + chisel * 26 + speck * 18;
        let r = isMortar ? (62 + speck * 20) : (stoneLuma + (bh2 - 0.45) * 18 + 4) * (0.76 + 0.24 * bevS);
        let g = isMortar ? (60 + speck * 18) : (stoneLuma + (bh2 - 0.50) * 10 + 2) * (0.76 + 0.24 * bevS);
        let b = isMortar ? (55 + speck * 16) : (stoneLuma - (bh2 - 0.50) * 16 - 3) * (0.76 + 0.24 * bevS);

        const blkDepth = 0.68 + (bh3 - 0.5) * 0.16;
        const mh = isMortar ? 0.12 : (0.18 + (blkDepth - 0.18) * bevS);
        let rough = isMortar ? 0.96 : Math.max(0.45, Math.min(0.92, 0.78 - chisel * 0.14 + speck * 0.08));

        // Alpine moss in damp mortar crevices
        const mossPatch = Math.max(0, Math.min(1, (NoiseKit.fbm2D(nx * 8 + 3.7, ny * 8 + 9.1, 2, 8) - 0.06) * 3.0));
        const crevice = Math.max(0, Math.min(1, (0.12 - dJoint) / 0.12));
        const moss = Math.min(0.82, mossPatch * crevice * (0.65 + 0.35 * (speck + 0.5)));
        if (moss > 0.01) {
          r = r * (1 - moss) + 46 * moss;
          g = g * (1 - moss) + 76 * moss;
          b = b * (1 - moss) + 34 * moss;
          rough = rough * (1 - moss) + 0.95 * moss;
        }

        // Vertical damp meltwater seepage & subtle white lime efflorescence
        const seep = Math.max(0, Math.min(1, (NoiseKit.noise2D(nx * 36, ny * 4, 36) - 0.08) * 2.2));
        r *= (1 - seep * 0.28);
        g *= (1 - seep * 0.26);
        b *= (1 - seep * 0.22);
        rough = rough * (1 - seep * 0.32) + 0.34 * (seep * 0.32);

        const eff = Math.max(0, Math.min(0.40, (NoiseKit.noise2D(nx * 44 + 5.1, ny * 5, 44) - 0.32) * 3.2)) * (1 - crevice * 0.5);
        r = r * (1 - eff) + 196 * eff;
        g = g * (1 - eff) + 199 * eff;
        b = b * (1 - eff) + 193 * eff;

        const pIdx = y * size + x;
        macroH[pIdx] = mh;
        microH[pIdx] = 0.5 + chisel * 0.30 + speck * 0.16;
        roughBuf[pIdx] = Math.max(0.28, Math.min(0.98, rough));
        const idx = pIdx * 4;
        data[idx]     = Math.max(24, Math.min(235, r));
        data[idx + 1] = Math.max(24, Math.min(235, g));
        data[idx + 2] = Math.max(24, Math.min(235, b));
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const macroN = heightToNormalField(macroH, size, 8.8, true);
    const microN = heightToNormalField(microH, size, 4.6, true);
    const normalMap = normalFieldToTexture(blendNormalFieldsRNM(macroN, microN, size, 0.85), size);
    const roughnessMap = roughnessFieldToTexture(roughBuf, size);
    const aoMap = heightToAOTexture(macroH, size, 4.6);
    return { map, normalMap, roughnessMap, aoMap };
  }

  // 512x512 1980s Group B Rally Body Panel Normal Map (shutlines, NACA vents, louvers, rivets)
  let _cachedCarPanelNormal = null;
  function getCarPanelNormalMap() {
    if (_cachedCarPanelNormal) return _cachedCarPanelNormal;
    const size = 512;
    const hBuf = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        let h = 0.5 + NoiseKit.noise2D(nx * 96, ny * 96, 96) * 0.004;

        // Crisp beveled shoulder character crease
        const crease = Math.abs(ny - 0.46);
        if (crease < 0.012) h += Math.cos((crease / 0.012) * Math.PI * 0.5) * 0.22;

        // Recessed door shutlines & fender panel gaps
        for (const sx of [0.27, 0.73]) {
          const d = Math.abs(nx - sx);
          if (d < 0.0055) h -= Math.cos((d / 0.0055) * Math.PI * 0.5) * 0.48;
        }
        // Horizontal rocker skirt groove + Group B fender flare rivets
        const rocker = Math.abs(ny - 0.76);
        if (rocker < 0.0065) h -= Math.cos((rocker / 0.0065) * Math.PI * 0.5) * 0.36;
        if (Math.abs(ny - 0.72) < 0.009) {
          const rCell = (nx * 26) % 1;
          const dRiv = Math.hypot((rCell - 0.5) / 26, ny - 0.72);
          if (dRiv < 0.0055) h += Math.cos((dRiv / 0.0055) * Math.PI * 0.5) * 0.26;
        }

        // Group B cooling louver slats (front & rear brake vents)
        if (((nx > 0.08 && nx < 0.22) || (nx > 0.78 && nx < 0.90)) && ny > 0.22 && ny < 0.40) {
          const slat = ((ny - 0.22) * 44) % 1;
          h += slat < 0.45 ? 0.26 : -0.26;
        }

        // Recessed flush door handle pocket
        if (nx > 0.58 && nx < 0.67 && ny > 0.49 && ny < 0.54) {
          h -= 0.32;
        }

        hBuf[y * size + x] = h;
      }
    }
    _cachedCarPanelNormal = heightToNormalTexture(hBuf, size, 5.4, true);
    return _cachedCarPanelNormal;
  }

  // 512x512 Sculpted 1980s OZ/Speedline Rally Turbofan Rim Normal Map (radial fins + lug bolts)
  let _cachedRimNormal = null;
  function getRallyRimNormalMap() {
    if (_cachedRimNormal) return _cachedRimNormal;
    const size = 512;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = (y / size) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1;
        const r = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);
        let h = 0.5;
        if (r > 0.82 && r < 0.96) {
          h = 0.80 + Math.sin((r - 0.82) / 0.14 * Math.PI) * 0.08;
        } else if (r >= 0.34 && r <= 0.82) {
          const spoke = Math.sin(ang * 12);
          const chamfer = Math.tanh(spoke * 2.2);
          h = 0.42 + chamfer * 0.28;
        } else if (r < 0.34) {
          h = 0.30;
          for (let k = 0; k < 5; k++) {
            const la = (k / 5) * Math.PI * 2;
            const dLug = Math.hypot(nx - Math.cos(la) * 0.20, ny - Math.sin(la) * 0.20);
            if (dLug < 0.055) h = 0.78;
          }
          if (r < 0.09) h = 0.75;
        }
        hBuf[y * size + x] = h;
      }
    }
    _cachedRimNormal = heightToNormalTexture(hBuf, size, 6.0, true);
    return _cachedRimNormal;
  }

  // 256x256 Chunky 80s Gravel/Tarmac Rally Tire Tread Normal Map
  let _cachedTireNormal = null;
  function getTireTreadNormalMap() {
    if (_cachedTireNormal) return _cachedTireNormal;
    const size = 256;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const centerGroove = Math.abs(nx - 0.5) < 0.045;
        const sideGroove = Math.abs(Math.abs(nx - 0.5) - 0.24) < 0.030;
        const chevron = ((ny * 22 + Math.abs(nx - 0.5) * 3.6) % 1);
        const sipe = Math.abs(chevron - 0.56) < 0.035;
        const isBlock = !centerGroove && !sideGroove && chevron > 0.22 && chevron < 0.88;
        const bevel = isBlock ? Math.min(1, Math.min(chevron - 0.22, 0.88 - chevron) * 16) : 0;
        hBuf[y * size + x] = 0.20 + bevel * (sipe ? 0.44 : 0.68) + NoiseKit.noise2D(nx * 96, ny * 96, 96) * 0.05;
      }
    }
    _cachedTireNormal = heightToNormalTexture(hBuf, size, 6.2, true);
    return _cachedTireNormal;
  }

  // 256x256 Corrugated W-Beam Galvanized Steel Guardrail Normal Map
  let _cachedGuardrailNormal = null;
  function createGuardrailNormalMap() {
    if (_cachedGuardrailNormal) return _cachedGuardrailNormal;
    const size = 256;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      // Classic twin-wave W-beam steel corrugation profile
      const rib1 = Math.exp(-Math.pow((ny - 0.26) / 0.11, 2));
      const rib2 = Math.exp(-Math.pow((ny - 0.74) / 0.11, 2));
      const centerDip = -0.35 * Math.exp(-Math.pow((ny - 0.50) / 0.09, 2));
      const profile = 0.5 + (rib1 + rib2) * 0.42 + centerDip;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const grain = NoiseKit.noise2D(nx * 48, ny * 24, 48) * 0.035;
        const splice = Math.abs(nx - 0.5) < 0.015 ? -0.14 : 0;
        const bolt = (Math.abs(nx - 0.5) < 0.03 && (Math.abs(ny - 0.26) < 0.03 || Math.abs(ny - 0.74) < 0.03)) ? 0.18 : 0;
        hBuf[y * size + x] = profile + grain + splice + bolt;
      }
    }
    _cachedGuardrailNormal = heightToNormalTexture(hBuf, size, 5.2, true);
    return _cachedGuardrailNormal;
  }

  // 256x256 Group B Rally Car Roughness Map:
  // Glossy automotive clearcoat (0.17) + Satin vinyl stripes/number (0.46) + Matte alpine road grime on lower sills (0.88)
  let _cachedCarRoughness = null;
  function getCarRoughnessMap() {
    if (_cachedCarRoughness) return _cachedCarRoughness;
    const size = 256;
    const rBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        // Glossy 80s enamel paint base
        let r = 0.18 + NoiseKit.noise2D(nx * 48, ny * 48, 48) * 0.025;

        // Satin-matte rally sponsor stripes (matches livery band y = 118..174 / 256 => 0.46..0.68)
        if (ny > 0.46 && ny < 0.68) r = 0.44;
        // Matte white racing number door sticker
        if (nx > 0.42 && nx < 0.58 && ny > 0.15 && ny < 0.45) r = 0.52;

        // Procedural alpine road dust / gravel grime splattered along lower sills (ny > 0.72)
        const grimeNoise = NoiseKit.warpedFbm2D(nx * 6, ny * 6, 3, 6) * 0.5 + 0.5;
        const grimeHeight = 0.72 + (grimeNoise - 0.5) * 0.18;
        if (ny > grimeHeight) {
          const gf = Math.min(1, (ny - grimeHeight) * 6.5);
          r = r * (1 - gf) + (0.86 + grimeNoise * 0.10) * gf;
        }

        // Non-reflective recessed door shutlines & louver vents
        for (const sx of [0.27, 0.73]) {
          if (Math.abs(nx - sx) < 0.008) r = 0.94;
        }
        if (((nx > 0.08 && nx < 0.22) || (nx > 0.78 && nx < 0.90)) && ny > 0.22 && ny < 0.40) {
          r = Math.max(r, 0.78);
        }
        rBuf[y * size + x] = Math.max(0.12, Math.min(0.98, r));
      }
    }
    _cachedCarRoughness = roughnessFieldToTexture(rBuf, size);
    return _cachedCarRoughness;
  }

  // Sculpted Rally Rim Roughness Map (polished alloy lip 0.18, satin spokes 0.34, dusty brake hub 0.78)
  let _cachedRimRoughness = null;
  function getRallyRimRoughnessMap() {
    if (_cachedRimRoughness) return _cachedRimRoughness;
    const size = 256;
    const rBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = (y / size) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1;
        const r = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);
        let rough = 0.36;
        if (r > 0.82) rough = 0.18; // Machined outer alloy lip
        else if (r >= 0.34) {
          const spoke = Math.sin(ang * 12);
          rough = spoke > 0 ? 0.32 : 0.72; // Brake dust in recessed fan gaps
        } else {
          rough = 0.78; // Dusty center hub
        }
        rBuf[y * size + x] = rough;
      }
    }
    _cachedRimRoughness = roughnessFieldToTexture(rBuf, size);
    return _cachedRimRoughness;
  }

  // Rally Tire Roughness Map (scuffed rubber blocks 0.72 vs dusty deep grooves 0.96)
  let _cachedTireRoughness = null;
  function getTireTreadRoughnessMap() {
    if (_cachedTireRoughness) return _cachedTireRoughness;
    const size = 128;
    const rBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const centerGroove = Math.abs(nx - 0.5) < 0.048;
        const sideGroove = Math.abs(Math.abs(nx - 0.5) - 0.24) < 0.032;
        const chevron = ((ny * 20 + Math.abs(nx - 0.5) * 3.4) % 1);
        const isBlock = !centerGroove && !sideGroove && chevron > 0.24 && chevron < 0.88;
        rBuf[y * size + x] = isBlock ? 0.70 : 0.96;
      }
    }
    _cachedTireRoughness = roughnessFieldToTexture(rBuf, size);
    return _cachedTireRoughness;
  }

  // Rally Car Body Cavity AO Map (dark shutlines, louver slots, rocker recess)
  let _cachedCarAO = null;
  function getCarAOMap() {
    if (_cachedCarAO) return _cachedCarAO;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    // Lower skirt ground-bounce occlusion gradient
    const g = ctx.createLinearGradient(0, size * 0.70, 0, size);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, size * 0.70, size, size * 0.30);
    // Door shutlines & cooling louvers
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(Math.round(size * 0.265), 0, 3, size);
    ctx.fillRect(Math.round(size * 0.725), 0, 3, size);
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.fillRect(Math.round(size * 0.08), Math.round(size * 0.22), Math.round(size * 0.14), Math.round(size * 0.18));
    ctx.fillRect(Math.round(size * 0.78), Math.round(size * 0.22), Math.round(size * 0.12), Math.round(size * 0.18));
    _cachedCarAO = new THREE.CanvasTexture(c);
    return _cachedCarAO;
  }

  // Sculpted Rally Rim Cavity AO Map (dark recessed cooling fan pockets & center hub)
  let _cachedRimAO = null;
  function getRallyRimAOMap() {
    if (_cachedRimAO) return _cachedRimAO;
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const out = img.data;
    for (let y = 0; y < size; y++) {
      const ny = (y / size) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1;
        const r = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);
        let ao = 1.0;
        if (r >= 0.34 && r <= 0.82) {
          ao = 0.62 + Math.max(0, Math.sin(ang * 12)) * 0.38;
        } else if (r < 0.34) {
          ao = 0.50;
          if (r < 0.09) ao = 0.92;
        }
        const v = Math.round(ao * 255);
        const p = (y * size + x) * 4;
        out[p] = v; out[p + 1] = v; out[p + 2] = v; out[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    _cachedRimAO = new THREE.CanvasTexture(c);
    return _cachedRimAO;
  }

  // Brushed Galvanized Guardrail Roughness Map (weathered steel + oxidation patches)
  // 1024x512 AAA Weathered Galvanized Armco Steel PBR Suite (Albedo + Roughness + Normal)
  let _cachedGuardrailPBR = null;
  function getGuardrailPBRMaps() {
    if (_cachedGuardrailPBR) return _cachedGuardrailPBR;
    const w = 1024, h = 512;
    const cA = document.createElement('canvas'); cA.width = w; cA.height = h;
    const ctxA = cA.getContext('2d');
    const imgA = ctxA.createImageData(w, h); const dA = imgA.data;

    const cR = document.createElement('canvas'); cR.width = w; cR.height = h;
    const ctxR = cR.getContext('2d');
    const imgR = ctxR.createImageData(w, h); const dR = imgR.data;

    const hBuf = new Float32Array(w * h);

    function hashCell(ix, iy) {
      return (NoiseKit.noise2D(ix * 0.73 + 1.1, iy * 0.73 + 2.3, 0) * 0.5 + 0.5);
    }

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const crestMask = Math.exp(-Math.pow((ny - 0.24) / 0.11, 2)) + Math.exp(-Math.pow((ny - 0.76) / 0.11, 2));
      const edgeBand = Math.pow(Math.max(0, (ny - 0.76) / 0.24), 1.4) + Math.pow(Math.max(0, (0.12 - ny) / 0.12), 1.6) * 0.65;
      const dripFade = Math.max(0, 1.0 - ny * 0.85);
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        // Crystalline galvanized zinc spangle
        const cx = Math.floor(nx * 56.0 + NoiseKit.noise2D(nx * 28, ny * 14, 28) * 1.4);
        const cy = Math.floor(ny * 28.0 + NoiseKit.noise2D(nx * 28 + 7.3, ny * 14 + 3.1, 28) * 1.4);
        const spangle = hashCell(cx, cy) * 0.65 + hashCell(cx * 2 + 11, cy * 2 + 5) * 0.35;
        const fine = NoiseKit.noise2D(nx * 160, ny * 80, 160) * 0.5 + 0.5;
        const brush = NoiseKit.noise2D(nx * 18, ny * 140, 18) * 0.5 + 0.5;

        const base = 130 + (spangle - 0.5) * 40 + (brush - 0.5) * 18 + (fine - 0.5) * 14;
        let r = base - 2, g = base + 1, b = base + 6;
        let rough = 0.34 + (1.0 - spangle) * 0.22 + (fine - 0.5) * 0.08;
        let hv = 0.50 + (spangle - 0.5) * 0.08 + (brush - 0.5) * 0.06;

        // Horizontal rally-car bare-metal scratches & rubber tire rubs on W-beam crests
        const scrN = NoiseKit.noise2D(nx * 6 + 1.2, ny * 180, 0) * 0.5 + 0.5;
        const scrEnv = Math.max(0, Math.min(1, NoiseKit.fbm2D(nx * 4.5 + 3.0, ny * 8.0, 2, 0) + 0.25));
        const scratches = Math.max(0, Math.min(1, (scrN - 0.72) * 5.0)) * crestMask * scrEnv;
        r = r * (1 - scratches * 0.75) + 225 * scratches * 0.75;
        g = g * (1 - scratches * 0.75) + 228 * scratches * 0.75;
        b = b * (1 - scratches * 0.75) + 235 * scratches * 0.75;
        rough = rough * (1 - scratches * 0.7) + 0.14 * scratches * 0.7;
        hv -= scratches * 0.22;

        const rubEnv = Math.max(0, Math.min(1, (NoiseKit.fbm2D(nx * 3.5 + 8.1, ny * 6.0 + 2.0, 3, 0) - 0.10) * 2.2));
        const rubStr = NoiseKit.noise2D(nx * 10, ny * 80, 0) * 0.5 + 0.5;
        const rubber = Math.max(0, Math.min(0.85, rubEnv * rubStr * crestMask * 1.4));
        r = r * (1 - rubber * 0.78) + 26 * rubber * 0.78;
        g = g * (1 - rubber * 0.78) + 27 * rubber * 0.78;
        b = b * (1 - rubber * 0.78) + 30 * rubber * 0.78;
        rough = rough * (1 - rubber * 0.6) + 0.82 * rubber * 0.6;

        // Heavy alpine oxide rust around splice seam (nx=0.5), edges, and vertical drip streaks
        const rustFbm = NoiseKit.fbm2D(nx * 12 + 4.2, ny * 8 + 1.7, 3, 0) * 0.5 + 0.5;
        const rustFine = NoiseKit.noise2D(nx * 64, ny * 48, 64) * 0.5 + 0.5;
        const spliceBand = Math.exp(-Math.pow((nx - 0.50) / 0.045, 2));
        const dripCol = NoiseKit.noise2D(nx * 90, ny * 5, 0) * 0.5 + 0.5;
        const drips = Math.max(0, Math.min(1, (dripCol - 0.62) * 3.2)) * (0.28 + spliceBand * 0.72) * dripFade;
        const rustRaw = (spliceBand * 0.72 * rustFbm + edgeBand * 0.68 * rustFbm + Math.max(0, (rustFbm - 0.56) * 2.8) * 0.52 + drips * 0.48) * (0.65 + 0.55 * rustFine);
        const rust = Math.max(0, Math.min(1, (rustRaw - 0.18) * 2.1));

        r = r * (1 - rust) + (114 + rustFine * 56 - rust * 22) * rust;
        g = g * (1 - rust) + (52 + rustFine * 30 - rust * 16) * rust;
        b = b * (1 - rust) + (26 + rustFine * 16 - rust * 10) * rust;
        rough = rough * (1 - rust) + (0.86 + rustFine * 0.12) * rust;
        hv += rust * (rustFine - 0.35) * 0.34;

        // Splice seam shadow line
        const spLine = Math.exp(-Math.pow((nx - 0.50) / 0.004, 2));
        r *= (1 - spLine * 0.68); g *= (1 - spLine * 0.68); b *= (1 - spLine * 0.68);
        hv -= spLine * 0.35;

        // Lower winter alpine slush/mud splatter
        const mudN = NoiseKit.fbm2D(nx * 24 + 9.4, ny * 18 + 3.2, 2, 0) * 0.5 + 0.5;
        const mudSp = NoiseKit.noise2D(nx * 100, ny * 64, 0) * 0.5 + 0.5;
        const mud = Math.max(0, Math.min(0.78, Math.max(0, (ny - 0.62) / 0.38) * mudN * (0.5 + 0.9 * mudSp) - 0.14));
        r = r * (1 - mud) + 74 * mud;
        g = g * (1 - mud) + 68 * mud;
        b = b * (1 - mud) + 62 * mud;
        rough = rough * (1 - mud) + 0.94 * mud;
        hv += mud * 0.12;

        const p = (y * w + x) * 4;
        dA[p] = Math.max(0, Math.min(255, r));
        dA[p + 1] = Math.max(0, Math.min(255, g));
        dA[p + 2] = Math.max(0, Math.min(255, b));
        dA[p + 3] = 255;

        const rv = Math.max(30, Math.min(250, Math.round(rough * 255)));
        dR[p] = rv; dR[p + 1] = rv; dR[p + 2] = rv; dR[p + 3] = 255;
        hBuf[y * w + x] = hv;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const map = new THREE.CanvasTexture(cA);
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping; map.anisotropy = 12;
    const roughnessMap = new THREE.CanvasTexture(cR);
    roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.ClampToEdgeWrapping; roughnessMap.anisotropy = 12;

    // Rectangular 1024x512 normal map from hBuf
    const cN = document.createElement('canvas'); cN.width = w; cN.height = h;
    const ctxN = cN.getContext('2d');
    const imgN = ctxN.createImageData(w, h); const dN = imgN.data;
    for (let y = 0; y < h; y++) {
      const ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w, xp = (x + 1) % w;
        const dx = (hBuf[y * w + xp] - hBuf[y * w + xm]) * 5.2;
        const dy = (hBuf[yp * w + x] - hBuf[ym * w + x]) * 5.2;
        const inv = 1.0 / Math.hypot(dx, dy, 1.0);
        const p = (y * w + x) * 4;
        dN[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        dN[p + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        dN[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        dN[p + 3] = 255;
      }
    }
    ctxN.putImageData(imgN, 0, 0);
    const normalMap = new THREE.CanvasTexture(cN);
    normalMap.wrapS = THREE.RepeatWrapping; normalMap.wrapT = THREE.ClampToEdgeWrapping; normalMap.anisotropy = 12;

    _cachedGuardrailPBR = { map, roughnessMap, normalMap };
    return _cachedGuardrailPBR;
  }

  function createGuardrailRoughnessMap() {
    const size = 128;
    const rBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const brush = NoiseKit.fbm2D(nx * 2, ny * 24, 2, 24) * 0.14;
        const rust = NoiseKit.fbm2D(nx * 6, ny * 6, 3, 6);
        rBuf[y * size + x] = Math.max(0.24, Math.min(0.92, 0.42 + brush + Math.max(0, rust) * 0.45));
      }
    }
    return roughnessFieldToTexture(rBuf, size);
  }

  // Timber Plank Normal Map for Alpine Chalets
  // 512x512 Procedural Alpine Spruce Bark (Albedo + RNM Normal)
  let _cachedSpruceBarkMaps = null;
  function getSpruceBarkMaps() {
    if (_cachedSpruceBarkMaps) return _cachedSpruceBarkMaps;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const n1 = NoiseKit.fbm2D(nx * 14, ny * 4, 2, 14);
        const n2 = NoiseKit.ridged2D(nx * 24 + n1 * 0.9, ny * 8, 3, 0);
        const n3 = NoiseKit.noise2D(nx * 64, ny * 24, 64);
        const h = Math.max(0, Math.min(1, 0.22 + n2 * 0.62 + n3 * 0.16));
        hBuf[y * size + x] = h;
        const lichen = Math.max(0, Math.min(1, (NoiseKit.fbm2D(nx * 12 + 7.1, ny * 12 + 3.2, 2, 12) - 0.28) * 3.8));
        const r = (34 + h * 48) * (1 - lichen * 0.35) + 122 * lichen * 0.35;
        const g = (24 + h * 33) * (1 - lichen * 0.35) + 132 * lichen * 0.35;
        const b = (18 + h * 24) * (1 - lichen * 0.35) + 116 * lichen * 0.35;
        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, r);
        data[idx + 1] = Math.min(255, g);
        data[idx + 2] = Math.min(255, b);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    const normalMap = heightToNormalTexture(hBuf, size, 5.2, true);
    _cachedSpruceBarkMaps = { map, normalMap };
    return _cachedSpruceBarkMaps;
  }

  // 512x512 Procedural Norway Spruce Bough Frond (Dense radiating needles + alpha cutout + Alpine frost)
  let _cachedSpruceBoughMaps = null;
  function getSpruceBoughMaps() {
    if (_cachedSpruceBoughMaps) return _cachedSpruceBoughMaps;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    const cx = size * 0.5;
    let seed = 8602;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    function drawShoot(x0, y0, angle, length, wScale, dTint, snowProb) {
      const x1 = x0 + Math.cos(angle) * length;
      const y1 = y0 + Math.sin(angle) * length;
      ctx.strokeStyle = `rgb(${Math.round(56 * dTint)},${Math.round(38 * dTint)},${Math.round(26 * dTint)})`;
      ctx.lineWidth = Math.max(2, size * 0.009 * wScale);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

      const steps = Math.max(16, Math.floor(length * 0.58));
      for (let s = 0; s < steps; s++) {
        const t = s / Math.max(1, steps - 1);
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t;
        const nLen = (size * 0.068 * wScale) * (0.50 + 0.60 * Math.sin(t * Math.PI * 0.85 + 0.25));
        for (const side of [-1, 1]) {
          for (let layer = 0; layer < 2; layer++) {
            const spread = (0.50 + (rnd() * 0.42 - 0.18)) * side;
            const na = angle + spread;
            const nl = nLen * (0.75 + rnd() * 0.47);
            const nx = px + Math.cos(na) * nl;
            const ny = py + Math.sin(na) * nl;
            const tipBoost = 0.72 + 0.40 * t + (rnd() * 0.18 - 0.08);
            const r = Math.max(10, Math.min(96, Math.round((19 + 17 * t) * dTint * tipBoost)));
            const g = Math.max(26, Math.min(148, Math.round((56 + 44 * t) * dTint * tipBoost)));
            const b = Math.max(14, Math.min(84, Math.round((30 + 18 * t) * dTint * tipBoost)));
            const lw = Math.max(2, size * (layer === 0 ? 0.0085 : 0.006) * wScale);
            ctx.strokeStyle = `rgb(${r},${g},${b})`;
            ctx.lineWidth = lw;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
            if (snowProb > 0 && t > 0.25 && rnd() < snowProb * (0.4 + 0.6 * t)) {
              const sx = px + (nx - px) * 0.42;
              const sy = py + (ny - py) * 0.42;
              ctx.strokeStyle = 'rgba(235,244,252,0.96)';
              ctx.lineWidth = lw + 0.8;
              ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(nx, ny); ctx.stroke();
            }
          }
        }
      }
    }

    const numPairs = 13;
    for (let i = 0; i < numPairs; i++) {
      const t = i / (numPairs - 1);
      const yPos = size * (0.96 - t * 0.86);
      const env = Math.sin(Math.min(1.0, t * 1.12 + 0.18) * Math.PI * 0.88) * (1.0 - 0.44 * t);
      const sLen = size * (0.43 * env + 0.09);
      for (const side of [-1, 1]) {
        const ang = -Math.PI * 0.5 + side * (0.68 - t * 0.28) + (rnd() * 0.12 - 0.06);
        drawShoot(cx, yPos, ang, sLen, 1.15 - t * 0.30, 0.68 + t * 0.14, 0.0);
      }
    }
    ctx.strokeStyle = 'rgb(54,36,24)';
    ctx.lineWidth = size * 0.022;
    ctx.beginPath(); ctx.moveTo(cx, size * 0.99); ctx.lineTo(cx, size * 0.08); ctx.stroke();

    for (let i = 0; i < numPairs + 2; i++) {
      const t = i / (numPairs + 1);
      const yPos = size * (0.94 - t * 0.87);
      const env = Math.sin(Math.min(1.0, t * 1.10 + 0.15) * Math.PI * 0.90) * (1.0 - 0.42 * t);
      const sLen = size * (0.39 * env + 0.08);
      for (const side of [-1, 1]) {
        const ang = -Math.PI * 0.5 + side * (0.58 - t * 0.25) + (rnd() * 0.14 - 0.07);
        drawShoot(cx + side * 3, yPos, ang, sLen, 1.05 - t * 0.28, 0.92 + t * 0.24, 0.28);
      }
    }
    drawShoot(cx, size * 0.24, -Math.PI * 0.5, size * 0.22, 0.88, 1.10, 0.35);

    const imgData = ctx.getImageData(0, 0, size, size).data;
    const hBuf = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const p = i * 4;
      hBuf[i] = (imgData[p] * 0.3 + imgData[p + 1] * 0.6 + imgData[p + 2] * 0.1) / 255.0 * (imgData[p + 3] / 255.0);
    }
    const map = new THREE.CanvasTexture(c);
    map.anisotropy = 8;
    const normalMap = heightToNormalTexture(hBuf, size, 3.2, true);
    _cachedSpruceBoughMaps = { map, normalMap };
    return _cachedSpruceBoughMaps;
  }

  function createWoodPlankNormalMap() {
    const size = 512;
    const hBuf = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      const plankPhase = (ny * 10) % 1;
      const seam = plankPhase < 0.07 ? -0.40 : 0.0;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const grain = NoiseKit.fbm2D(nx * 4, ny * 32, 3, 32) * 0.16;
        hBuf[y * size + x] = 0.55 + grain + seam;
      }
    }
    return heightToNormalTexture(hBuf, size, 4.8, true);
  }

  // =========================================================================
  // STAGE 5: AAA PHYSICAL ATMOSPHERIC HDRI SKY & GPU PMREM IBL
  // - Rayleigh + Mie (Henyey-Greenstein) scattering + HDR sun disc (>6.0 radiance)
  // - 2-layer domain-warped animated Alpine clouds with solar silver-lining
  // - GPU PMREMGenerator bakes true multi-roughness HDRI into scene.environment
  // =========================================================================
  const SKY_PRESETS = {
    golden: {
      sunDir: new THREE.Vector3(0.55, 0.28, -0.78).normalize(),
      zenithColor: new THREE.Color(0x1b4b8c),
      horizonColor: new THREE.Color(0xe6be94),
      sunColor: new THREE.Color(0xffdfa6),
      groundColor: new THREE.Color(0x3a4654),
      fogColor: new THREE.Color(0xb8c0cc),
      sunLightColor: 0xffe3b5,
      sunIntensity: 1.68,
      hemiSky: 0xaad2fa,
      hemiGround: 0x627082,
      hemiIntensity: 0.58,
      exposure: 0.98
    },
    noon: {
      sunDir: new THREE.Vector3(0.38, 0.68, -0.62).normalize(),
      zenithColor: new THREE.Color(0x1652a8),
      horizonColor: new THREE.Color(0xb3d6f2),
      sunColor: new THREE.Color(0xfff8e8),
      groundColor: new THREE.Color(0x465566),
      fogColor: new THREE.Color(0xa6c7e6),
      sunLightColor: 0xfff8ec,
      sunIntensity: 1.62,
      hemiSky: 0xc2e2ff,
      hemiGround: 0x6c7a8c,
      hemiIntensity: 0.64,
      exposure: 0.96
    },
    sunset: {
      sunDir: new THREE.Vector3(0.45, 0.16, -0.88).normalize(),
      zenithColor: new THREE.Color(0x1d2552),
      horizonColor: new THREE.Color(0xe07850),
      sunColor: new THREE.Color(0xff9b54),
      groundColor: new THREE.Color(0x282738),
      fogColor: new THREE.Color(0x9a7076),
      sunLightColor: 0xffad6e,
      sunIntensity: 1.80,
      hemiSky: 0x9486c2,
      hemiGround: 0x52485c,
      hemiIntensity: 0.52,
      exposure: 1.02
    }
  };

  const HDRI_SKY_VERT = `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const HDRI_SKY_FRAG = `
    uniform vec3 uSunDir;
    uniform vec3 uZenithColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uSunColor;
    uniform vec3 uGroundColor;
    uniform float uTime;
    uniform sampler2D uHdriTex;
    uniform float uHdriMix;
    varying vec3 vWorldDir;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbmCloud(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p = rot * p * 2.05;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float y = dir.y;
      float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);

      // 1. Rayleigh vertical atmospheric gradient
      float horizonPow = pow(1.0 - clamp(y, 0.0, 1.0), 2.3);
      vec3 sky = mix(uZenithColor, uHorizonColor, horizonPow);

      // Warm azimuthal scatter near the sun
      float sunHaze = pow(sunDot, 3.0) * (0.28 + 0.35 * horizonPow);
      sky += uSunColor * sunHaze * 0.45;

      // 2. Mie forward-scattering solar aureole + sun disc (clamped safely for mobile ACES)
      float mieGlow = pow(sunDot, 16.0) * 0.45 + pow(sunDot, 120.0) * 0.95;
      float sunDisc = smoothstep(0.9982, 0.9995, sunDot) * 1.8;
      sky += uSunColor * (mieGlow + sunDisc);

      // 3. Two-layer domain-warped Alpine clouds with solar silver-lining
      if (y > 0.015) {
        vec2 cUV = dir.xz / (y + 0.16) * 0.58;
        vec2 drift = vec2(uTime * 0.008, uTime * 0.004);
        float warp = fbmCloud(cUV * 1.2 + drift);
        float cDensity = fbmCloud(cUV * 1.8 + warp * 0.65 - drift * 0.5);
        float cloudMask = smoothstep(0.47, 0.78, cDensity) * smoothstep(0.015, 0.22, y);

        float silverLining = pow(sunDot, 6.0) * 0.75 + 0.20;
        vec3 cloudLit = mix(vec3(0.88, 0.92, 0.97), uSunColor * 1.08, clamp(silverLining, 0.0, 1.0));
        vec3 cloudShade = mix(uZenithColor * 0.85, uHorizonColor * 0.78, horizonPow);
        vec3 cloudCol = mix(cloudShade, cloudLit, smoothstep(0.45, 0.72, cDensity + sunDot * 0.2));
        sky = mix(sky, cloudCol, cloudMask * 0.78);
      }

      // 4. Below-horizon Alpine snow/slate bounce hemisphere
      if (y < 0.0) {
        float gFade = smoothstep(0.0, -0.25, y);
        sky = mix(uHorizonColor * 0.80, uGroundColor, gFade);
      }

      // 5. Real 360° CC0 Poly Haven Alpine HDRI Photographic Sky Dome (sun-azimuth aligned!)
      if (uHdriMix > 0.01) {
        vec2 eqUV = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 hdriCol = texture2D(uHdriTex, eqUV).rgb;
        // Convert sRGB photographic sky to linear energy for ACES post-pipeline + gentle solar halo continuity
        hdriCol = pow(max(hdriCol, vec3(0.0001)), vec3(2.2)) * 1.18;
        // Blend smoothly into atmospheric horizon fog band right near y <= 0.02 so real clouds sit cleanly behind peaks
        float skyBand = smoothstep(-0.04, 0.10, y);
        vec3 horizonBlend = mix(uGroundColor, mix(uHorizonColor * 0.92, hdriCol, skyBand), smoothstep(-0.22, 0.02, y));
        // Add subtle physical sun disc boost aligned to sunLight
        float realSunDisc = smoothstep(0.9985, 0.9996, sunDot) * 1.15;
        sky = mix(sky, horizonBlend + uSunColor * realSunDisc, uHdriMix);
      }

      gl_FragColor = vec4(clamp(sky, 0.0, 2.4), 1.0);
    }
  `;

  // Mobile-safe Equirectangular HDRI Environment Canvas for PMREMGenerator.fromEquirectangular
  // (100% immune to Three.js r128 mobile RGBE/fromScene white-out bugs & 5x faster!)
  function buildEquirectangularIBLTexture(preset) {
    const w = 256, h = 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const out = img.data;

    const sDir = preset.sunDir;
    const zC = preset.zenithColor, hC = preset.horizonColor, sC = preset.sunColor, gC = preset.groundColor;

    for (let y = 0; y < h; y++) {
      const theta = (y / (h - 1)) * Math.PI; // 0 = zenith, PI = nadir
      const sinT = Math.sin(theta);
      const dirY = Math.cos(theta);
      for (let x = 0; x < w; x++) {
        const phi = (x / w) * Math.PI * 2;
        const dirX = Math.cos(phi) * sinT;
        const dirZ = Math.sin(phi) * sinT;
        const sunDot = Math.max(0, dirX * sDir.x + dirY * sDir.y + dirZ * sDir.z);

        let r, g, b;
        if (dirY >= 0) {
          const hp = Math.pow(1 - dirY, 2.2);
          r = zC.r * (1 - hp) + hC.r * hp;
          g = zC.g * (1 - hp) + hC.g * hp;
          b = zC.b * (1 - hp) + hC.b * hp;
          // Soft cloud tint + solar aureole
          const cloud = Math.max(0, NoiseKit.fbm2D((x / w) * 6, (y / h) * 4, 2, 6) - 0.05) * (1 - hp) * 0.45;
          r += cloud * 0.65; g += cloud * 0.65; b += cloud * 0.7;
          const sunGlow = Math.pow(sunDot, 12) * 0.45 + Math.pow(sunDot, 90) * 1.15;
          r += sC.r * sunGlow; g += sC.g * sunGlow; b += sC.b * sunGlow;
        } else {
          const gf = Math.min(1, -dirY * 4.0);
          r = hC.r * 0.65 * (1 - gf) + gC.r * gf;
          g = hC.g * 0.65 * (1 - gf) + gC.g * gf;
          b = hC.b * 0.65 * (1 - gf) + gC.b * gf;
        }
        // Keep IBL energy smoothly calibrated (0..1) so mobile PBR never overexposes
        const idx = (y * w + x) * 4;
        out[idx]     = Math.max(0, Math.min(255, Math.round(Math.min(1, r) * 255)));
        out[idx + 1] = Math.max(0, Math.min(255, Math.round(Math.min(1, g) * 255)));
        out[idx + 2] = Math.max(0, Math.min(255, Math.round(Math.min(1, b) * 255)));
        out[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  let skyDomeMesh = null;
  let skyUniforms = null;
  let pmremGen = null;
  let currentEnvRT = null;
  let activeSunDir = SKY_PRESETS.golden.sunDir.clone();

  function createAlpineSkyDome() {
    const _dummyHdri = new THREE.DataTexture(new Uint8Array([128, 160, 210, 255]), 1, 1, THREE.RGBAFormat);
    _dummyHdri.needsUpdate = true;
    skyUniforms = {
      uSunDir: { value: SKY_PRESETS.golden.sunDir.clone() },
      uZenithColor: { value: SKY_PRESETS.golden.zenithColor.clone() },
      uHorizonColor: { value: SKY_PRESETS.golden.horizonColor.clone() },
      uSunColor: { value: SKY_PRESETS.golden.sunColor.clone() },
      uGroundColor: { value: SKY_PRESETS.golden.groundColor.clone() },
      uTime: { value: 0 },
      uHdriTex: { value: _dummyHdri },
      uHdriMix: { value: 0.0 }
    };

    const domeGeo = new THREE.SphereGeometry(2800, 32, 20);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: HDRI_SKY_VERT,
      fragmentShader: HDRI_SKY_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    skyDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    scene.add(skyDomeMesh);

    pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    applySkyPreset(state.settings.skyPreset);
  }

  function applySkyPreset(presetKey) {
    const p = SKY_PRESETS[presetKey] || SKY_PRESETS.golden;
    activeSunDir.copy(p.sunDir);

    if (skyUniforms) {
      skyUniforms.uSunDir.value.copy(p.sunDir);
      skyUniforms.uZenithColor.value.copy(p.zenithColor);
      skyUniforms.uHorizonColor.value.copy(p.horizonColor);
      skyUniforms.uSunColor.value.copy(p.sunColor);
      skyUniforms.uGroundColor.value.copy(p.groundColor);
    }

    // Update live scene directional + hemisphere lights & aerial fog
    sunLight.color.setHex(p.sunLightColor);
    sunLight.intensity = p.sunIntensity;
    if (csmRig) csmRig.syncPreset(p.sunLightColor, p.sunIntensity, state.settings.quality);
    sharedSunDirUniform.value.copy(p.sunDir);
    sharedSunColorUniform.value.setHex(p.sunLightColor);
    volSharedUniforms.uSunShaftOpacity.value = presetKey === 'sunset' ? 0.46 : (presetKey === 'golden' ? 0.36 : 0.22);
    alignAlpineSunGodRays();
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;
    scene.fog.color.copy(p.fogColor);
    renderer.setClearColor(p.fogColor, 1);
    renderer.toneMappingExposure = p.exposure;

    // Instant procedural fallback IBL while real 360° CC0 Poly Haven .hdr loads asynchronously
    if (pmremGen) {
      const equirectTex = buildEquirectangularIBLTexture(p);
      if (currentEnvRT) currentEnvRT.dispose();
      currentEnvRT = pmremGen.fromEquirectangular(equirectTex);
      scene.environment = currentEnvRT.texture;
      equirectTex.dispose();

      if (window.AlpineHDRI) {
        window.AlpineHDRI.applyPreset(
          presetKey,
          p.sunDir,
          renderer,
          pmremGen,
          scene,
          skyUniforms,
          state.settings.quality
        );
      }
    }
  }

  // 1024x512 AAA Retro-Reflective Alpine Chevron Sign PBR (Front + Back)
  let _cachedChevronPBR = null;
  function getChevronSignPBR() {
    if (_cachedChevronPBR) return _cachedChevronPBR;
    const w = 1024, h = 512;
    const cF = document.createElement('canvas'); cF.width = w; cF.height = h;
    const ctxF = cF.getContext('2d');
    const imgF = ctxF.createImageData(w, h); const dF = imgF.data;
    const cR = document.createElement('canvas'); cR.width = w; cR.height = h;
    const ctxR = cR.getContext('2d');
    const imgR = ctxR.createImageData(w, h); const dR = imgR.data;
    const hBuf = new Float32Array(w * h);

    const bolts = [[0.22, 0.24], [0.78, 0.24], [0.22, 0.76], [0.78, 0.76]];
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const mudY = Math.max(0, (ny - 0.64) / 0.36);
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const border = (nx < 0.022 || nx > 0.978 || ny < 0.045 || ny > 0.955);
        const innerTrim = (nx < 0.036 || nx > 0.964 || ny < 0.072 || ny > 0.928);
        const chevX = (nx * 3.15 - Math.abs(ny - 0.5) * 0.92 + 4.0) % 1.0;
        const isRed = (chevX < 0.52) && !innerTrim;

        const hcX = Math.sin(nx * 240 * Math.PI);
        const hcY = Math.sin(ny * 120 * Math.PI + Math.floor(nx * 240) * 1.57);
        const prism = 0.92 + 0.08 * (hcX * hcY);

        let r = (isRed ? 218 : 238) * prism;
        let g = (isRed ? 26 : 240) * prism;
        let b = (isRed ? 24 : 236) * prism;
        if (border) { r = 24; g = 27; b = 32; }
        let rough = border ? 0.52 : (0.22 + (1.0 - prism) * 0.12);
        let hv = border ? 0.65 : (0.50 + (prism - 0.92) * 0.35);

        const fade = NoiseKit.fbm2D(nx * 6, ny * 4, 2, 0) * 0.5 + 0.5;
        const fMul = 0.90 + 0.14 * fade;
        r *= fMul; g *= fMul; b *= (0.88 + 0.14 * fade);

        // 4 rusted bolts + vertical rust weep streaks
        for (const [bx, by] of bolts) {
          const dist = Math.hypot((nx - bx) * 2.0, ny - by);
          const halo = Math.exp(-Math.pow((dist - 0.024) / 0.028, 2)) * (0.55 + 0.45 * (NoiseKit.noise2D(nx * 60, ny * 60, 0) * 0.5 + 0.5));
          let drip = 0;
          if (ny > by && Math.abs(nx - bx) < 0.03) {
            const sx = Math.exp(-Math.pow((nx - bx) / 0.009, 2));
            const sy = Math.exp(-(ny - by) / 0.22);
            const sn = 0.5 + 0.5 * NoiseKit.noise2D(nx * 90, ny * 18, 0);
            drip = sx * sy * sn * 1.35;
          }
          const rd = Math.min(0.95, drip + halo * 0.85);
          if (rd > 0.01) {
            r = r * (1 - rd) + 124 * rd;
            g = g * (1 - rd) + 54 * rd;
            b = b * (1 - rd) + 26 * rd;
            rough = rough * (1 - rd) + 0.90 * rd;
          }
          if (dist < 0.024) { r = 84; g = 62; b = 50; hv = 0.88; rough = 0.65; }
        }

        // Gravel stone chips
        if (!border) {
          const cn = (NoiseKit.noise2D(nx * 46 + 3.1, ny * 24 + 7.2, 0) * 0.5 + 0.5) * (NoiseKit.noise2D(nx * 92, ny * 48, 0) * 0.5 + 0.5);
          const chip = Math.max(0, Math.min(1, (cn - 0.62) * 8.5));
          if (chip > 0.01) {
            r = r * (1 - chip * 0.85) + 138 * chip * 0.85;
            g = g * (1 - chip * 0.85) + 142 * chip * 0.85;
            b = b * (1 - chip * 0.85) + 148 * chip * 0.85;
            rough = rough * (1 - chip) + 0.45 * chip;
            hv -= chip * 0.24;
          }
        }

        // Perimeter edge rust
        const eDist = Math.min(Math.min(nx, 1 - nx) * 2.0, Math.min(ny, 1 - ny));
        if (eDist < 0.065) {
          const er = ((0.065 - eDist) / 0.065) * Math.max(0, Math.min(1, NoiseKit.fbm2D(nx * 24, ny * 16, 2, 0) + 0.35));
          r = r * (1 - er * 0.72) + 96 * er * 0.72;
          g = g * (1 - er * 0.72) + 48 * er * 0.72;
          b = b * (1 - er * 0.72) + 28 * er * 0.72;
          rough = rough * (1 - er) + 0.92 * er;
        }

        // Lower alpine mud splatter
        if (mudY > 0) {
          const mN = NoiseKit.fbm2D(nx * 18 + 2.4, ny * 14 + 6.1, 2, 0) * 0.5 + 0.5;
          const mS = NoiseKit.noise2D(nx * 96, ny * 64, 0) * 0.5 + 0.5;
          const mud = Math.max(0, Math.min(0.82, mudY * mN * (0.45 + 0.95 * mS) - 0.14));
          if (mud > 0.01) {
            r = r * (1 - mud) + 72 * mud;
            g = g * (1 - mud) + 66 * mud;
            b = b * (1 - mud) + 60 * mud;
            rough = rough * (1 - mud) + 0.95 * mud;
            hv += mud * 0.12;
          }
        }

        const p = (y * w + x) * 4;
        dF[p] = Math.max(0, Math.min(255, r));
        dF[p + 1] = Math.max(0, Math.min(255, g));
        dF[p + 2] = Math.max(0, Math.min(255, b));
        dF[p + 3] = 255;
        const rv = Math.max(35, Math.min(250, Math.round(rough * 255)));
        dR[p] = rv; dR[p + 1] = rv; dR[p + 2] = rv; dR[p + 3] = 255;
        hBuf[y * w + x] = hv;
      }
    }
    ctxF.putImageData(imgF, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const frontMap = new THREE.CanvasTexture(cF); frontMap.anisotropy = 12;
    const frontRough = new THREE.CanvasTexture(cR); frontRough.anisotropy = 12;

    const cN = document.createElement('canvas'); cN.width = w; cN.height = h;
    const ctxN = cN.getContext('2d');
    const imgN = ctxN.createImageData(w, h); const dN = imgN.data;
    for (let y = 0; y < h; y++) {
      const ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1);
        const dx = (hBuf[y * w + xp] - hBuf[y * w + xm]) * 4.5;
        const dy = (hBuf[yp * w + x] - hBuf[ym * w + x]) * 4.5;
        const inv = 1.0 / Math.hypot(dx, dy, 1.0);
        const p = (y * w + x) * 4;
        dN[p] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        dN[p + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        dN[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        dN[p + 3] = 255;
      }
    }
    ctxN.putImageData(imgN, 0, 0);
    const frontNormal = new THREE.CanvasTexture(cN); frontNormal.anisotropy = 12;

    // Back stenciled aluminum plate
    const cB = document.createElement('canvas'); cB.width = 512; cB.height = 256;
    const ctxB = cB.getContext('2d');
    ctxB.fillStyle = '#868c94';
    ctxB.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 180; i++) {
      ctxB.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
      ctxB.fillRect(0, (i / 180) * 256, 512, 2);
    }
    ctxB.fillStyle = 'rgba(0,0,0,0.18)';
    ctxB.fillRect(0, 52, 512, 18);
    ctxB.fillRect(0, 186, 512, 18);
    ctxB.fillStyle = 'rgba(38,42,48,0.82)';
    ctxB.font = 'bold 22px sans-serif';
    ctxB.textAlign = 'center';
    ctxB.fillText('DDE 74 • HAUTE-SAVOIE', 256, 122);
    ctxB.font = 'bold 14px sans-serif';
    ctxB.fillText('COL DU MONT-BLANC • 1984', 256, 146);
    const backMap = new THREE.CanvasTexture(cB); backMap.anisotropy = 8;

    _cachedChevronPBR = { frontMap, frontRough, frontNormal, backMap };
    return _cachedChevronPBR;
  }

  function createChevronTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#dc2626';
    for (let x = -128; x < 560; x += 168) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 84, 0);
      ctx.lineTo(x + 168, 128);
      ctx.lineTo(x + 84, 256);
      ctx.lineTo(x, 256);
      ctx.lineTo(x + 84, 128);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle retro-reflective micro-beads & riveted steel border
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 8; y < 256; y += 16) ctx.fillRect(0, y, 512, 2);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, 512, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 12;
    return tex;
  }

  function createBannerTexture(titleText, isFinish) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d');

    if (isFinish) {
      for (let y = 0; y < 256; y += 48) {
        for (let x = 0; x < 1024; x += 48) {
          ctx.fillStyle = ((Math.floor(x / 48) + Math.floor(y / 48)) % 2 === 0) ? '#f8fafc' : '#0f172a';
          ctx.fillRect(x, y, 48, 48);
        }
      }
      ctx.fillStyle = 'rgba(220, 38, 38, 0.94)';
      ctx.fillRect(212, 52, 600, 152);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(218, 58, 588, 140);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#0a1224');
      bg.addColorStop(0.5, '#13213d');
      bg.addColorStop(1, '#0a1224');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 256);
      // Iconic 1986 FIA rally stripes
      ctx.fillStyle = '#0033a0'; ctx.fillRect(0, 0, 1024, 26);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, 26, 1024, 16);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 42, 1024, 5);
      ctx.fillStyle = '#e63946'; ctx.fillRect(0, 226, 1024, 30);
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(0, 218, 1024, 8);
      // Corner sponsor crests
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.font = '800 22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('FIA GROUP B', 32, 82);
      ctx.textAlign = 'right';
      ctx.fillText('COL DU MONT-BLANC', 992, 82);
    }

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 12;
    ctx.font = 'italic 900 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, 512, 134);
    ctx.shadowBlur = 0;

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 12;
    return tex;
  }

  function createCarLiveryTexture(spec) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Base metallic enamel paint
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0, spec.bodyColor);
    baseGrad.addColorStop(0.78, spec.bodyColor);
    baseGrad.addColorStop(1, '#262930'); // subtle lower-sill rally grime & stone-chip guard
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Classic 1986 Group B multi-band racing stripes + crisp pinstripes
    ctx.fillStyle = spec.accent1;
    ctx.fillRect(0, 232, 1024, 54);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 226, 1024, 6);
    ctx.fillStyle = spec.accent2;
    ctx.fillRect(0, 286, 1024, 38);
    ctx.fillStyle = spec.accent3;
    ctx.fillRect(0, 324, 1024, 24);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 348, 1024, 6);

    // Subtle body panel seam lines & hood louver cooling slats
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 18, 984, 476);
    ctx.beginPath();
    ctx.moveTo(310, 0); ctx.lineTo(310, 512);
    ctx.moveTo(714, 0); ctx.lineTo(714, 512);
    ctx.stroke();

    // Hood / Fender cooling louvers
    ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(88 + i * 26, 62, 16, 48);
      ctx.fillRect(790 + i * 26, 62, 16, 48);
    }

    // Authentic 1986 FIA Monte Carlo Rally door number plate
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(422, 62, 180, 158);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(422, 62, 180, 34);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(422, 62, 180, 158);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("ALPINE '86", 512, 80);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 104px sans-serif';
    ctx.fillText(spec.number, 512, 160);

    // Sponsor lettering along lower doors
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = 'italic 900 32px sans-serif';
    ctx.fillText('TURBO 16V', 175, 260);
    ctx.fillText('GROUP B', 850, 260);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('MICHELIN • BILSTEIN • BREMBO', 512, 392);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 12;
    return tex;
  }

  /* ============================================================
     5. THREE.JS LEGACY WEBGL2 SCENE SETUP
  ============================================================ */
  // =========================================================================
  // STAGE 6: AAA SOFT SHADOWS (IGN-ROTATED 12-TAP VOGEL DISK PENUMBRA)
  // Patches Three.js r128 PCFSoftShadowMap with organic golden-angle Vogel Disk
  // sampling rotated per-pixel via Jimenez Interleaved Gradient Noise!
  // =========================================================================
  (function patchAAASoftShadows() {
    if (!THREE.ShaderChunk || !THREE.ShaderChunk.shadowmap_pars_fragment) return;
    const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
    const target = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
    const nextBranch = '#elif defined( SHADOWMAP_TYPE_VSM )';
    const iStart = chunk.indexOf(target);
    const iEnd = chunk.indexOf(nextBranch);
    if (iStart === -1 || iEnd === -1) return;

    const vogelSoftBranch = `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
      // Jimenez Interleaved Gradient Noise for per-pixel disk rotation (zero banding)
      float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      float rotAngle = ign * 6.2831853;
      float sRot = sin( rotAngle );
      float cRot = cos( rotAngle );
      mat2 diskRot = mat2( cRot, -sRot, sRot, cRot );
      vec2 filterRadius = texelSize * shadowRadius * 2.15;

      float sum = 0.0;
      const float GOLDEN_ANGLE = 2.39996323;
      for ( int i = 0; i < 12; i++ ) {
        float fi = float( i );
        float r = sqrt( ( fi + 0.5 ) / 12.0 );
        float theta = fi * GOLDEN_ANGLE;
        vec2 offset = diskRot * ( vec2( cos( theta ), sin( theta ) ) * r ) * filterRadius;
        sum += texture2DCompare( shadowMap, shadowCoord.xy + offset, shadowCoord.z );
      }
      shadow = sum / 12.0;
    `;
    THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, iStart) + vogelSoftBranch + chunk.slice(iEnd);
  })();

  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x8db6db, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x9abde0, 0.0021);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 3200);

  // Alpine crisp sunlit sky lighting
  const hemiLight = new THREE.HemisphereLight(0xcbe5ff, 0x3b4238, 0.82);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
  sunLight.position.set(140, 220, 80);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 360;
  const sBounds = 34;
  sunLight.shadow.camera.left = -sBounds;
  sunLight.shadow.camera.right = sBounds;
  sunLight.shadow.camera.top = sBounds;
  sunLight.shadow.camera.bottom = -sBounds;
  sunLight.shadow.bias = -0.00022;
  sunLight.shadow.normalBias = 0.032;
  sunLight.shadow.radius = 2.0;
  scene.add(sunLight);
  scene.add(sunLight.target);
  const csmRig = window.AlpinePCRender ? window.AlpinePCRender.createDualCascadeRig(scene, sunLight) : null;

  // Dynamic Volumetric Local Lights (reused globally = zero shader recompile on car swap!)
  const carHeadlightLight = new THREE.PointLight(0xfff0c2, 0.0, 32, 1.7);
  const carRearLight = new THREE.PointLight(0xff2233, 0.0, 11, 2.0);
  const tunnelSodiumLight = new THREE.PointLight(0xffaa38, 0.0, 26, 1.6);
  scene.add(carHeadlightLight, carRearLight, tunnelSodiumLight);

  const potatoHideMeshes = [];
  const potatoHalfInstanced = [];
  let _lastShadowMapEnabled = renderer.shadowMap.enabled;

  function applyQualitySetting() {
    const q = state.settings.quality;
    const isPotato = (q === 'potato');
    sharedTriplanarUniform.value = isPotato ? 0.0 : 1.0;
    sharedTriplanarDetailUniform.value = (isPotato || q === 'low') ? 0.0 : 1.0;
    sharedSplatUniform.value = isPotato ? 0.0 : 1.0;
    sharedFoliageWindUniform.value = isPotato ? 0.0 : (q === 'low' ? 0.65 : 1.0);
    sharedFoliageSnowUniform.value = isPotato ? 0.0 : 1.0;
    sharedAsphaltAAAUniform.value = isPotato ? 0.0 : 1.0;
    sharedCarCoatUniform.value = isPotato ? 0.0 : 1.0;
    sharedHeightFogUniform.value = isPotato ? 0.0 : 1.0;
    sharedSpecAAUniform.value = isPotato ? 0.0 : 1.0;
    sharedContactAOUniform.value = isPotato ? 0.0 : 1.0;
    const dpr = window.devicePixelRatio || 1;
    const targetShadowRes = q === 'high' ? 2048 : 1536;

    if (isPotato) {
      renderer.setPixelRatio(Math.min(dpr, 0.72));
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      sunLight.castShadow = false;
      camera.far = 650;
    } else if (q === 'low') {
      renderer.setPixelRatio(Math.min(dpr, 1.35));
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      sunLight.castShadow = false;
      camera.far = 3200;
    } else {
      renderer.setPixelRatio(Math.min(dpr, q === 'high' ? 2.6 : 2.0));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      sunLight.castShadow = true;
      sunLight.shadow.radius = q === 'high' ? 2.8 : 2.2;
      if (sunLight.shadow.mapSize.width !== targetShadowRes) {
        sunLight.shadow.mapSize.width = targetShadowRes;
        sunLight.shadow.mapSize.height = targetShadowRes;
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
      camera.far = 3200;
    }

    // Recompile scene materials cleanly if shadowMap toggled so switching potato <-> high never breaks lighting/shadows
    if (_lastShadowMapEnabled !== renderer.shadowMap.enabled) {
      _lastShadowMapEnabled = renderer.shadowMap.enabled;
      scene.traverse((obj) => {
        if (!obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          if (mats[i]) mats[i].needsUpdate = true;
        }
      });
    }

    // Toggle expensive non-essential visual layers cleanly (100% reversible)
    if (typeof skyDomeMesh !== 'undefined' && skyDomeMesh) skyDomeMesh.visible = !isPotato;
    if (typeof weatherPoints !== 'undefined' && weatherPoints) weatherPoints.visible = !isPotato;
    if (typeof partPoints !== 'undefined' && partPoints) partPoints.visible = !isPotato;
    if (typeof skidMesh !== 'undefined' && skidMesh) skidMesh.visible = !isPotato;
    if (typeof sunShaftsGroup !== 'undefined' && sunShaftsGroup) sunShaftsGroup.visible = !isPotato;

    for (let i = 0; i < potatoHideMeshes.length; i++) {
      potatoHideMeshes[i].visible = !isPotato;
    }
    for (let i = 0; i < potatoHalfInstanced.length; i++) {
      const im = potatoHalfInstanced[i];
      const full = im.userData.fullCount || im.count;
      im.count = isPotato ? Math.max(1, Math.floor(full * 0.38)) : full;
    }

    if (isPotato) {
      carHeadlightLight.intensity = 0;
      carRearLight.intensity = 0;
      tunnelSodiumLight.intensity = 0;
    }

    planarRefl.init(q);
    resizeRenderer();
  }

  function resizeRenderer() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (typeof motionBlurPost !== 'undefined') motionBlurPost.resize();
  }

  /* ============================================================
     6. ALPINE MOUNTAIN TRACK GENERATOR ("COL DU MONT-BLANC")
  ============================================================ */
  const ROAD_HALF_WIDTH = 5.0;
  const TRACK_SAMPLES = 600;
  const trackFrames = [];
  let totalTrackLength = 0;

  // Spatial hash for O(1) nearest-track-point queries (used by watertight terrain + zero-overlap props)
  const TRACK_GRID_CELL = 28;
  const trackSpatialGrid = new Map();
  let trackBBox = { minX: -200, maxX: 200, minZ: -1800, maxZ: 100 };

  function buildTrackData() {
    // BRAND-NEW AAA ALPINE SPECIAL STAGE: "COL DU GALIBIER '86" (~2.65 km)
    // Mathematically clean spline: guaranteed wide turn radii (R_min >= 28m) -> ZERO terrain folding!
    // 4 distinct sectors:
    //   S1 (0.00-0.25): Savoyard Village Start plateau -> fast pine forest S-sweepers
    //   S2 (0.25-0.44): Deep glacial canyon + straight Monumental Stone Viaduct Bridge
    //   S3 (0.44-0.70): 3 dramatic wide-visibility Alpine switchback hairpins
    //   S4 (0.70-1.00): Solid Granite Mountain Tunnel -> high-altitude summit sprint & Finish Village
    const ctrlPts = [
      // Sector 1: Flat Start Village Plateau (y = 0..2m)
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.4, -75),
      new THREE.Vector3(12, 2.5, -155),
      // Flowing Pine Forest Sweepers
      new THREE.Vector3(58, 9, -235),
      new THREE.Vector3(44, 17, -325),
      new THREE.Vector3(-22, 25, -405),
      new THREE.Vector3(-48, 33, -490),
      // Sector 2: Approach & Straight Monumental Stone Viaduct Bridge over Glacial Gorge
      new THREE.Vector3(-12, 40, -575),
      new THREE.Vector3(28, 44, -665),
      new THREE.Vector3(52, 46, -760),
      // Post-bridge sweeping climb
      new THREE.Vector3(88, 52, -850),
      new THREE.Vector3(132, 60, -930),
      // Sector 3: Hairpin 1 (Wide Left Switchback)
      new THREE.Vector3(145, 68, -1005),
      new THREE.Vector3(88, 75, -1048),
      new THREE.Vector3(-18, 82, -1065),
      // Hairpin 2 (Wide Right Switchback)
      new THREE.Vector3(-102, 89, -1105),
      new THREE.Vector3(-118, 96, -1178),
      new THREE.Vector3(-55, 102, -1225),
      // Flowing ridge into Hairpin 3 (Left)
      new THREE.Vector3(38, 108, -1268),
      new THREE.Vector3(96, 113, -1332),
      new THREE.Vector3(54, 118, -1402),
      // Sector 4: Straight Solid Granite Mountain Tunnel Massif
      new THREE.Vector3(-8, 122, -1475),
      new THREE.Vector3(-42, 126, -1565),
      new THREE.Vector3(-56, 129, -1660),
      // High-Altitude Summit Sprint & Flat Finish Village Plateau
      new THREE.Vector3(-24, 132, -1755),
      new THREE.Vector3(18, 134, -1845),
      new THREE.Vector3(24, 135, -1935),
      new THREE.Vector3(24, 135, -2015)
    ];

    const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'catmullrom', 0.45);
    const spacedPoints = curve.getSpacedPoints(TRACK_SAMPLES);
    totalTrackLength = curve.getLength();

    const worldUp = new THREE.Vector3(0, 1, 0);
    let accumDist = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const pos = spacedPoints[i];
      if (i > 0) accumDist += pos.distanceTo(spacedPoints[i - 1]);
      if (pos.x < minX) minX = pos.x;
      if (pos.x > maxX) maxX = pos.x;
      if (pos.z < minZ) minZ = pos.z;
      if (pos.z > maxZ) maxZ = pos.z;

      const prev = spacedPoints[Math.max(0, i - 1)];
      const next = spacedPoints[Math.min(TRACK_SAMPLES, i + 1)];
      const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

      let curvature = 0;
      if (i >= 3 && i <= TRACK_SAMPLES - 3) {
        const tA = new THREE.Vector3().subVectors(spacedPoints[i], spacedPoints[i - 3]).setY(0).normalize();
        const tB = new THREE.Vector3().subVectors(spacedPoints[i + 3], spacedPoints[i]).setY(0).normalize();
        curvature = tA.x * tB.z - tA.z * tB.x; // + = Right turn, - = Left turn
      }

      const frac = i / TRACK_SAMPLES;
      // Bridge sits cleanly on the straight canyon crossing (ctrlPts 7..9)
      const isBridge = frac > 0.255 && frac < 0.325;
      // Tunnel sits cleanly on the straight mountain massif bore (ctrlPts 21..23)
      const isTunnel = frac > 0.725 && frac < 0.795;

      // Smooth logical cliffSide: +1 = drop on right (wall on left), -1 = drop on left (wall on right)
      const cliffSide = (frac > 0.45 && frac < 0.62) ? -1 : 1;

      // Continuous Armco guardrails on exposed cliff drop-offs (small dramatic open sections only on gentle slopes)
      const isOpenView = (frac > 0.14 && frac < 0.18) || (frac > 0.85 && frac < 0.89);
      const hasGuardrail = !isBridge && !isTunnel && !isOpenView && frac > 0.045 && frac < 0.955;

      const snowFactor = Math.max(0, Math.min(1, (pos.y - 62) / 56));
      const villageFlat = (frac < 0.055) ? (1.0 - frac / 0.055) : ((frac > 0.945) ? ((frac - 0.945) / 0.055) : 0.0);

      trackFrames.push({
        idx: i,
        frac,
        dist: accumDist,
        pos,
        tangent,
        right,
        up,
        curvature,
        isBridge,
        isTunnel,
        cliffSide,
        cliffDropL: cliffSide === -1 ? 1.0 : 0.0,
        cliffDropR: cliffSide === 1 ? 1.0 : 0.0,
        bridgeBlend: isBridge ? 1.0 : 0.0,
        tunnelBlend: isTunnel ? 1.0 : 0.0,
        villageFlat,
        hasGuardrail,
        snowFactor
      });
    }

    trackBBox = { minX, maxX, minZ, maxZ };

    // Smooth C2 cosine blending for cliff flips, bridge gorge entry, and tunnel massif arch
    const smoothR = 16;
    const rawL = trackFrames.map(fr => fr.cliffDropL);
    const rawR = trackFrames.map(fr => fr.cliffDropR);
    const rawB = trackFrames.map(fr => fr.bridgeBlend);
    const rawT = trackFrames.map(fr => fr.tunnelBlend);
    for (let i = 0; i < trackFrames.length; i++) {
      let sL = 0, sR = 0, sB = 0, sT = 0, wSum = 0;
      for (let k = -smoothR; k <= smoothR; k++) {
        const idx = Math.max(0, Math.min(trackFrames.length - 1, i + k));
        const t = 1.0 - Math.abs(k) / (smoothR + 1);
        const w = t * t * (3.0 - 2.0 * t);
        sL += rawL[idx] * w;
        sR += rawR[idx] * w;
        sB += rawB[idx] * w;
        sT += rawT[idx] * w;
        wSum += w;
      }
      trackFrames[i].cliffDropL = sL / wSum;
      trackFrames[i].cliffDropR = sR / wSum;
      trackFrames[i].bridgeBlend = sB / wSum;
      trackFrames[i].tunnelBlend = sT / wSum;
    }

    // Build 2D spatial hash for O(1) nearest-track queries
    trackSpatialGrid.clear();
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const p = trackFrames[i].pos;
      const gx = Math.floor(p.x / TRACK_GRID_CELL);
      const gz = Math.floor(p.z / TRACK_GRID_CELL);
      const key = gx + ',' + gz;
      let bucket = trackSpatialGrid.get(key);
      if (!bucket) { bucket = []; trackSpatialGrid.set(key, bucket); }
      bucket.push(i);
    }
  }

  // O(1) Nearest Track Point & Signed Lateral Offset Query (used by Heightfield + ALL Props)
  function queryNearestTrack(x, z) {
    const gx = Math.floor(x / TRACK_GRID_CELL);
    const gz = Math.floor(z / TRACK_GRID_CELL);
    let bestIdx = -1;
    let bestD2 = Infinity;

    // Search expanding ring up to 4 cells (~112m) in spatial grid
    for (let rad = 1; rad <= 5; rad += 2) {
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dz = -rad; dz <= rad; dz++) {
          const bucket = trackSpatialGrid.get((gx + dx) + ',' + (gz + dz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const idx = bucket[b];
            const fp = trackFrames[idx].pos;
            const d2 = (x - fp.x) * (x - fp.x) + (z - fp.z) * (z - fp.z);
            if (d2 < bestD2) { bestD2 = d2; bestIdx = idx; }
          }
        }
      }
      if (bestIdx !== -1) break;
    }

    // Fallback linear scan for very distant edge vertices (>140m from road)
    if (bestIdx === -1) {
      for (let i = 0; i <= TRACK_SAMPLES; i += 3) {
        const fp = trackFrames[i].pos;
        const d2 = (x - fp.x) * (x - fp.x) + (z - fp.z) * (z - fp.z);
        if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
    }

    // Refine smoothly with adjacent segment projection
    const f = trackFrames[bestIdx];
    const rx = x - f.pos.x;
    const rz = z - f.pos.z;
    const signedLat = rx * f.right.x + rz * f.right.z;
    const dist = Math.sqrt(bestD2);
    return { idx: bestIdx, frame: f, dist, signedLat };
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  // SINGLE SOURCE OF TRUTH: Watertight Continuous World-Space Alpine Heightfield y = f(x, z)
  // Every terrain vertex, spruce tree, granite boulder, and chalet samples THIS exact function!
  function sampleAlpineTerrainY(x, z, cachedQ) {
    const q = cachedQ || queryNearestTrack(x, z);
    const f = q.frame;
    const d = q.dist;
    const signedLat = q.signedLat;

    const wx = x * 0.015;
    const wz = z * 0.015;
    const fbm = NoiseKit.fbm2D(wx, wz, 4, 0);
    const ridge = NoiseKit.ridged2D(wx * 1.15 + 3.1, wz * 1.15 + 7.4, 4, 0);

    // 1. Wide flat road corridor clearance (>= 1 full heightfield grid cell wide so triangles NEVER slice across asphalt!)
    const roadEdge = ROAD_HALF_WIDTH + 4.8;
    const outDist = Math.max(0, d - roadEdge);

    // 2. Smooth side blend: mountain wall vs valley drop-off
    const isLeft = signedLat < 0;
    const dropT = isLeft ? f.cliffDropL : f.cliffDropR;

    // High-frequency craggy granite ribs & alpine ledges (strictly outside road corridor)
    const crag = NoiseKit.ridged2D(wx * 3.3 + 9.2, wz * 3.3 - 4.7, 3, 0);
    const cragLedge = smoothstep(16, 54, outDist) * (crag - 0.36) * 7.4;
    // Gentle S-curve ramp out of road corridor so slope never protrudes over asphalt edge
    const wallRamp = smoothstep(0.0, 6.5, outDist);
    const wallRise = wallRamp * (Math.pow(outDist, 1.08) * 0.56 + smoothstep(4, 55, outDist) * (ridge * 24.0 + fbm * 8.5) + cragLedge);
    const valleyDrop = -wallRamp * Math.pow(outDist, 1.04) * 0.44 + smoothstep(4, 55, outDist) * (fbm * 10.0 - ridge * 7.0) + cragLedge * 0.40;
    const slopeOffset = wallRise * (1.0 - dropT) + valleyDrop * dropT;

    // 3. Start & Finish Village flat snowy terraces (out to ~32m from road, keeps finish chalets clean!)
    const flatMask = f.villageFlat * (1.0 - smoothstep(20, 40, outDist));
    const baseTerrainY = f.pos.y - 0.55 + slopeOffset * (1.0 - flatMask * 0.95) + (flatMask > 0.01 ? fbm * 0.25 : 0);

    // 4. Bridge Glacial Canyon Gorge (smoothly carves -28m deep ravine beneath viaduct piers!)
    let y = baseTerrainY;
    if (f.bridgeBlend > 0.001) {
      const gorgeDepth = -28.0 - Math.min(26, outDist * 0.28) + ridge * 6.0 + fbm * 4.5;
      const gorgeY = f.pos.y + gorgeDepth;
      y = y + (gorgeY - y) * f.bridgeBlend;
    }

    // 5. Mountain Tunnel Solid Granite Dome (arches cleanly +19m OVER the tunnel barrel!)
    if (f.tunnelBlend > 0.001) {
      // Only raise rock dome over the interior of the tunnel (leave crisp clearance right at entry/exit portals)
      const domeT = smoothstep(0.32, 0.72, f.tunnelBlend);
      const domeH = 18.5 + ridge * 13.0 + fbm * 5.0 + Math.min(24, outDist * 0.32);
      const tunnelRoofY = f.pos.y + domeH;
      y = y + (tunnelRoofY - y) * domeT;
    }

    return y;
  }

  function getTerrainSlope(x, z) {
    const eps = 2.0;
    const hx1 = sampleAlpineTerrainY(x + eps, z);
    const hx0 = sampleAlpineTerrainY(x - eps, z);
    const hz1 = sampleAlpineTerrainY(x, z + eps);
    const hz0 = sampleAlpineTerrainY(x, z - eps);
    return Math.hypot((hx1 - hx0) / (2 * eps), (hz1 - hz0) / (2 * eps));
  }

  // Global Spatial Collision Registry (ZERO overlapping props, ZERO road clipping!)
  const placedProps = [];
  function registerProp(x, z, r) {
    placedProps.push({ x, z, r });
  }
  function canPlaceProp(x, z, r, roadMargin) {
    const q = queryNearestTrack(x, z);
    if (q.dist < ROAD_HALF_WIDTH + r + roadMargin) return null;
    if (q.frame.bridgeBlend > 0.08 || q.frame.tunnelBlend > 0.08) return null;
    for (let i = 0; i < placedProps.length; i++) {
      const p = placedProps[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const minD = r + p.r + 0.65;
      if (dx * dx + dz * dz < minD * minD) return null;
    }
    return q;
  }

  function buildTrackGeometry() {
    const asphaltMaps = createAsphaltMaps();
    const asphaltTex = asphaltMaps.map;
    asphaltTex.repeat.set(1, 1);

    // 1. ROAD RIBBON MESH (crisp asphalt + subtle snow-dusted shoulder curbs)
    const roadPos = [];
    const roadNorm = [];
    const roadUV = [];
    const roadCol = [];
    const roadIdx = [];

    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const f = trackFrames[i];
      const leftP = new THREE.Vector3().copy(f.pos).addScaledVector(f.right, -ROAD_HALF_WIDTH);
      const rightP = new THREE.Vector3().copy(f.pos).addScaledVector(f.right, ROAD_HALF_WIDTH);

      roadPos.push(leftP.x, leftP.y + 0.05, leftP.z, rightP.x, rightP.y + 0.05, rightP.z);
      roadNorm.push(f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z);
      const v = f.dist / 12;
      roadUV.push(0, v, 1, v);

      let aoL = 1.0, aoR = 1.0;
      if (f.isTunnel) {
        aoL = 0.34; aoR = 0.34;
      } else if (f.isBridge) {
        aoL = 0.88; aoR = 0.88;
      } else {
        if (f.cliffSide === 1) { aoL = 0.72; aoR = 0.96; }
        else { aoL = 0.96; aoR = 0.72; }
      }
      roadCol.push(aoL * 0.96, aoL * 0.98, aoL, aoR * 0.96, aoR * 0.98, aoR);

      if (i < TRACK_SAMPLES) {
        const base = i * 2;
        roadIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
    roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(roadCol, 3));
    roadGeo.setIndex(roadIdx);
    ensureUV2(roadGeo);

    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      normalMap: asphaltMaps.normalMap,
      normalScale: new THREE.Vector2(1.22, 1.22),
      roughnessMap: asphaltMaps.roughnessMap,
      aoMap: asphaltMaps.aoMap,
      aoMapIntensity: 0.95,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.68
    });
    attachDetailNormalShader(roadMat, getMicroDetailNormalMap(), 8.5, 0.78, 3.0, 58.0);
    attachMultiBounceAO(roadMat);
    // =========================================================================
    // TECH #4: AAA MACRO-DETAIL ASPHALT + LAGARDE POROSITY PUDDLES + PLANAR REFLECTIONS
    // - Macro bitumen weathering & anti-tiling + 4 polished rally wheel-track ruts
    // - Alpine road-shoulder frost/grit bleed (suppressed inside tunnel)
    // - Sébastien Lagarde (Water drop 2b/3b) non-linear porosity darkening & gloss tightening
    // - Height-filled standing puddles (cracks & ruts fill first) + capillary damp halo
    // - Puddle normal flattening toward geometric road plane + subtle breeze water ripples
    // - 100% Potato preset bypass (sharedAsphaltAAAUniform = 0.0)
    // =========================================================================
    (function attachPlanarReflectionToRoad(mat) {
      const prevCompile = mat.onBeforeCompile;
      const prevKey = mat.customProgramCacheKey;
      mat.customProgramCacheKey = function () {
        const base = prevKey ? prevKey.call(this) : '';
        return (base ? base + '_' : '') + 'aaa_asphalt_porosity_puddles';
      };
      mat.onBeforeCompile = function (shader, rendererRef) {
        if (prevCompile) prevCompile.call(this, shader, rendererRef);
        shader.uniforms.uPlanarReflMap = planarRefl.uniforms.uPlanarReflMap;
        shader.uniforms.uPlanarReflMatrix = planarRefl.uniforms.uPlanarReflMatrix;
        shader.uniforms.uPlanarReflStrength = planarRefl.uniforms.uPlanarReflStrength;
        shader.uniforms.uRoadWetLevel = planarRefl.uniforms.uRoadWetLevel;
        shader.uniforms.uReflTexelSize = planarRefl.uniforms.uReflTexelSize;
        shader.uniforms.uAsphaltAAA = sharedAsphaltAAAUniform;
        shader.uniforms.uContactAOEnable = sharedContactAOUniform;
        shader.uniforms.uCarAOPos = sharedCarAOPosUniform;
        shader.uniforms.uCarAOBasis = sharedCarAOBasisUniform;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
          uniform mat4 uPlanarReflMatrix;
          varying vec4 vPlanarReflCoord;
          varying vec3 vRoadGeomNormV;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPlanarReflCoord = uPlanarReflMatrix * modelMatrix * vec4( transformed, 1.0 );
          vRoadGeomNormV = normalize( transformedNormal );`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uPlanarReflMap;
          uniform float uPlanarReflStrength;
          uniform float uRoadWetLevel;
          uniform vec2 uReflTexelSize;
          uniform float uAsphaltAAA;
          uniform float uContactAOEnable;
          uniform vec4 uCarAOPos;
          uniform vec4 uCarAOBasis;
          varying vec4 vPlanarReflCoord;

          // Jorge Jimenez (SIGGRAPH 2016) Multi-Bounce Colored AO
          vec3 _roadMultiBounceAO( float ao, vec3 albedo ) {
            vec3 a =  2.0404 * albedo - 0.3324;
            vec3 b = -4.7951 * albedo + 0.6417;
            vec3 c =  2.7552 * albedo + 0.6903;
            return max( vec3( ao ), ( ( ao * a + b ) * ao + c ) * ao );
          }
          // Sebastien Lagarde (Frostbite PBR) Specular Occlusion
          float _roadSpecOcclusion( float ndv, float ao, float rough ) {
            return clamp( pow( ndv + ao, exp2( -16.0 * rough - 1.0 ) ) - 1.0 + ao, 0.0, 1.0 );
          }
          varying vec3 vRoadGeomNormV;

          // Domain-warped world-space noise for macro asphalt patches & organic puddle basins
          float _roadWave2( vec2 p ) {
            float a = sin( p.x * 0.73 + sin( p.y * 0.51 ) * 1.45 ) * cos( p.y * 0.67 - cos( p.x * 0.43 ) * 1.15 );
            float b = sin( p.x * 1.61 - p.y * 1.29 + 1.2 ) * 0.42;
            float c = cos( p.x * 3.15 + p.y * 2.74 - 0.7 ) * 0.18;
            return clamp( 0.5 + a * 0.36 + b * 0.24 + c * 0.16, 0.0, 1.0 );
          }`
        );

        // 1) Macro-Detail Asphalt Weathering + Wheel Ruts + Shoulder Frost + Lagarde Porosity Darkening
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float _roadPuddleFill = 0.0;
          float _roadDampHalo = 0.0;
          float _roadRutMask = 0.0;
          float _roadPorosity = 0.65;
          if ( uAsphaltAAA > 0.5 ) {
            vec2 _wpXZ = vCloudWorldPos.xz;
            float _uLat = vUv.x;
            float _edgeDist = abs( _uLat - 0.5 ) * 2.0;

            // Detect tunnel interior from baked dark vertex AO so tunnel stays mostly dry & frost-free
            #if defined( USE_COLOR )
              float _inTunnel = smoothstep( 0.58, 0.40, vColor.r );
            #else
              float _inTunnel = 0.0;
            #endif

            // Preserve crisp painted road markings (high-brightness paint has low porosity)
            float _maxC = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
            float _isPaint = smoothstep( 0.42, 0.66, _maxC );
            _roadPorosity = mix( 0.78, 0.12, _isPaint );

            // Macro-scale bitumen resurfacing patches & sun-bleached aggregate anti-tiling (18m..65m)
            float _macroPatch = _roadWave2( _wpXZ * 0.032 + vec2( 2.3, -1.7 ) );
            float _tarRepair = smoothstep( 0.64, 0.80, _roadWave2( _wpXZ * 0.068 - vec2( 4.1, 3.2 ) ) );
            float _macroMod = mix( 0.88, 1.11, _macroPatch ) * mix( 1.0, 0.84, _tarRepair * ( 1.0 - _isPaint ) );

            // 4 rally tire-track wheel ruts (polished & slightly darker rubber tracks in both lanes)
            float _r1 = exp( -pow( ( _uLat - 0.21 ) / 0.068, 2.0 ) );
            float _r2 = exp( -pow( ( _uLat - 0.37 ) / 0.068, 2.0 ) );
            float _r3 = exp( -pow( ( _uLat - 0.63 ) / 0.068, 2.0 ) );
            float _r4 = exp( -pow( ( _uLat - 0.79 ) / 0.068, 2.0 ) );
            float _rutVar = 0.72 + 0.28 * sin( vUv.y * 0.45 + _wpXZ.x * 0.04 );
            _roadRutMask = clamp( ( _r1 + _r2 + _r3 + _r4 ) * _rutVar, 0.0, 1.0 );

            // Apply macro weathering + subtle tire-track darkening
            diffuseColor.rgb *= _macroMod * ( 1.0 - _roadRutMask * 0.11 * ( 1.0 - _isPaint ) );

            // Alpine shoulder road-salt / frost-slush & fine grit bleed along outer road curbs
            float _frostNoise = _roadWave2( _wpXZ * 0.24 + vec2( _uLat * 4.5, 0.0 ) );
            float _edgeFrost = smoothstep( 0.76, 0.99, _edgeDist + ( _frostNoise - 0.5 ) * 0.18 ) * ( 1.0 - _inTunnel );
            vec3 _slushCol = mix( vec3( 0.44, 0.48, 0.54 ), vec3( 0.76, 0.83, 0.91 ), _frostNoise );
            diffuseColor.rgb = mix( diffuseColor.rgb, _slushCol, _edgeFrost * 0.52 );

            // Domain-warped puddle basins + wheel-rut & curb-gutter water accumulation (Lagarde Water drop 2b/3b)
            float _wetBase = uRoadWetLevel * ( 1.0 - _inTunnel * 0.82 );
            if ( _wetBase > 0.02 ) {
              float _basin = _roadWave2( _wpXZ * 0.072 + vec2( _uLat * 0.65, 0.0 ) );
              float _gutter = smoothstep( 0.74, 0.94, _edgeDist ) * 0.14;
              float _puddleField = _basin * 0.78 + _roadRutMask * 0.15 + _gutter + ( _wetBase - 0.52 ) * 0.42;

              // Height-filled waterline: low asphalt pores & cracks fill first, proud stone aggregate pokes through!
              float _asphH = clamp( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) * 1.55, 0.04, 0.95 );
              float _waterDepth = _puddleField - ( 0.44 + _asphH * 0.30 );

              _roadPuddleFill = smoothstep( 0.01, 0.11, _waterDepth );
              _roadDampHalo = smoothstep( -0.20, 0.04, _waterDepth ) * clamp( _wetBase * 1.35, 0.0, 1.0 );

              // Sébastien Lagarde non-linear porosity darkening & saturation increase in wet pores
              float _wetSat = clamp( _wetBase * 0.48 + _roadDampHalo * 0.42 + _roadPuddleFill * 0.28, 0.0, 1.0 );
              float _darkK = mix( 1.0, mix( 1.0, 0.44, _roadPorosity ), _wetSat );
              vec3 _satBoost = pow( max( diffuseColor.rgb, vec3( 0.002 ) ), vec3( 1.0 + 0.16 * _roadPorosity * _wetSat ) );
              diffuseColor.rgb = mix( diffuseColor.rgb, _satBoost, 0.55 * _wetSat ) * _darkK;
            }
          }`
        );

        // 2) Per-Zone Roughness (Polished Wheel Ruts / Lagarde Damp Porosity Halo / Mirror Puddle)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          if ( uAsphaltAAA > 0.5 ) {
            // Polished rubber wheel-track ruts
            roughnessFactor = clamp( roughnessFactor - _roadRutMask * 0.13, 0.18, 0.98 );
            if ( uRoadWetLevel > 0.001 ) {
              // Lagarde porosity gloss tightening in damp halo
              float _haloR = mix( roughnessFactor, min( roughnessFactor, 0.24 ), _roadDampHalo * _roadPorosity );
              // Standing water puddles drop smoothly to mirror-like 0.038 roughness
              roughnessFactor = mix( _haloR, 0.038, _roadPuddleFill );
            }
          } else if ( uRoadWetLevel > 0.001 ) {
            float rainGloss = smoothstep( 0.56, 0.14, roughnessFactor );
            roughnessFactor = mix( roughnessFactor, max( 0.04, roughnessFactor * 0.30 ), uRoadWetLevel * ( 0.42 + 0.58 * rainGloss ) );
          }`
        );

        // 3) Puddle Normal Flattening (Lagarde / Angelo Pesce) + Subtle Animated Breeze Water Ripples
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if ( uAsphaltAAA > 0.5 && _roadPuddleFill > 0.01 ) {
            vec3 _flatRoadN = normalize( vRoadGeomNormV );
            // Multi-directional micro wind ripples across standing Alpine meltwater
            float _rip1 = sin( vCloudWorldPos.x * 5.8 + vCloudWorldPos.z * 4.2 + uCloudTime * 3.4 );
            float _rip2 = cos( vCloudWorldPos.x * 8.4 - vCloudWorldPos.z * 6.7 - uCloudTime * 2.7 );
            vec3 _ripOffset = vec3( ( _rip1 + _rip2 ) * 0.0075, 0.0, ( _rip1 - _rip2 ) * 0.0075 );
            vec3 _waterN = normalize( _flatRoadN + _ripOffset * _roadPuddleFill );
            normal = normalize( mix( normal, _waterN, _roadPuddleFill * 0.94 ) );
            // Keep mirror roughness crisp after Specular AA inside flattened puddles
            roughnessFactor = mix( roughnessFactor, 0.042, _roadPuddleFill * 0.85 );
          }`
        );

        // 3B) Technology #8: Real-Time Analytical Car Chassis + 4-Wheel Contact AO & Curb-Seam AO
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          float _roadContactAO = 1.0;
          float _roadSpecAO = 1.0;
          if ( uContactAOEnable > 0.5 ) {
            // A. Analytical Oriented Rounded-Box Underbody + 4-Tire Contact Patch AO for VAZ-2108 #13
            vec3 _dCar = vCloudWorldPos - uCarAOPos.xyz;
            float _distSqXZ = dot( _dCar.xz, _dCar.xz );
            if ( uCarAOPos.w > 0.01 && _distSqXZ < 20.0 ) {
              float _lx = dot( _dCar.xz, uCarAOBasis.xy );
              float _lz = dot( _dCar.xz, uCarAOBasis.zw );
              float _hLift = max( -_dCar.y, 0.0 );
              float _hFade = exp( -_hLift * 1.45 ) * uCarAOPos.w;

              // Oriented rounded-box SDF for VAZ-2108 floorpan (half-width 0.84m, half-length 1.96m, center z=+0.08m)
              vec2 _bp = abs( vec2( _lx, _lz - 0.08 ) ) - vec2( 0.62, 1.72 );
              float _dBox = length( max( _bp, 0.0 ) ) + min( max( _bp.x, _bp.y ), 0.0 ) - 0.24;

              // Tight dark underbody core + wide cosine-hemisphere penumbra
              float _coreOcc = smoothstep( 0.44, -0.18, _dBox ) * 0.78;
              float _softOcc = smoothstep( 1.32, -0.05, _dBox ) * 0.34;
              float _bodyOcc = max( _coreOcc, _softOcc ) * _hFade;

              // 4 individual razor-tight tire contact patch ellipses at exact VAZ-2108 wheel pivots
              vec2 _tRad = vec2( 1.0 / 0.25, 1.0 / 0.42 );
              float _tFL = length( ( vec2( _lx, _lz ) - vec2( -0.736, -1.170 ) ) * _tRad );
              float _tFR = length( ( vec2( _lx, _lz ) - vec2(  0.736, -1.170 ) ) * _tRad );
              float _tRL = length( ( vec2( _lx, _lz ) - vec2( -0.735,  1.330 ) ) * _tRad );
              float _tRR = length( ( vec2( _lx, _lz ) - vec2(  0.735,  1.330 ) ) * _tRad );
              float _tMin = min( min( _tFL, _tFR ), min( _tRL, _tRR ) );
              float _tireOcc = smoothstep( 1.28, 0.32, _tMin ) * 0.88 * exp( -_hLift * 3.2 ) * uCarAOPos.w;

              float _carTotalOcc = max( _bodyOcc, _tireOcc );
              _roadContactAO = min( _roadContactAO, 1.0 - _carTotalOcc );
            }

            // B. Road-Edge Curb / Guardrail / Cliff-Embankment Contact Seam AO
            float _curbDist = abs( vUv.x - 0.5 ) * 2.0;
            float _curbOcc = smoothstep( 0.80, 1.0, _curbDist ) * 0.32;
            _roadContactAO = clamp( _roadContactAO * ( 1.0 - _curbOcc ), 0.09, 1.0 );

            // Apply Jimenez Multi-Bounce AO + Frostbite Specular Occlusion + Direct-Light Core Occlusion
            vec3 _roadMbAO = _roadMultiBounceAO( _roadContactAO, diffuseColor.rgb );
            float _ndvR = clamp( dot( geometry.normal, geometry.viewDir ), 0.0, 1.0 );
            _roadSpecAO = _roadSpecOcclusion( _ndvR, _roadContactAO, material.specularRoughness );

            reflectedLight.indirectDiffuse *= _roadMbAO;
            reflectedLight.indirectSpecular *= _roadSpecAO;
            // Under the car body & tires, block direct sun leakage cleanly (works even on Low with shadows off!)
            float _directCore = smoothstep( 0.14, 0.72, _roadContactAO );
            reflectedLight.directDiffuse *= mix( 0.16, 1.0, _directCore );
            reflectedLight.directSpecular *= mix( 0.06, 1.0, _directCore );
          }`
        );

        // 4) Real-Time Planar Reflection Blending driven by Height-Filled Puddle Mask + Fresnel + Contact AO
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `if ( uPlanarReflStrength > 0.001 && vPlanarReflCoord.w > 0.05 ) {
            // uPlanarReflMatrix already includes biasMatrix ([-1,1] -> [0,1]); no double-bias!
            vec2 prUV = vPlanarReflCoord.xy / vPlanarReflCoord.w;
            if ( prUV.x > 0.002 && prUV.x < 0.998 && prUV.y > 0.002 && prUV.y < 0.998 ) {
              vec2 prPerturb = normal.xy * ( 0.007 + 0.018 * roughnessFactor );
              vec2 sUV = clamp( prUV + prPerturb, vec2( 0.003 ), vec2( 0.997 ) );
              vec3 prCol = texture2D( uPlanarReflMap, sUV ).rgb;
              if ( roughnessFactor > 0.18 ) {
                vec2 tap = uReflTexelSize * ( 1.6 + roughnessFactor * 4.0 );
                prCol = prCol * 0.44
                  + texture2D( uPlanarReflMap, clamp( sUV + vec2( tap.x, 0.0 ), vec2( 0.003 ), vec2( 0.997 ) ) ).rgb * 0.14
                  + texture2D( uPlanarReflMap, clamp( sUV - vec2( tap.x, 0.0 ), vec2( 0.003 ), vec2( 0.997 ) ) ).rgb * 0.14
                  + texture2D( uPlanarReflMap, clamp( sUV + vec2( 0.0, tap.y ), vec2( 0.003 ), vec2( 0.997 ) ) ).rgb * 0.14
                  + texture2D( uPlanarReflMap, clamp( sUV - vec2( 0.0, tap.y ), vec2( 0.003 ), vec2( 0.997 ) ) ).rgb * 0.14;
              }
              // Sky-ambient floor prevents pitch-black void leaks on steep uphill curvature
              prCol = max( prCol, vec3( 0.07, 0.09, 0.13 ) );
              float puddleMask = uAsphaltAAA > 0.5
                ? clamp( _roadPuddleFill * 0.96 + _roadDampHalo * 0.34, 0.0, 1.0 )
                : smoothstep( 0.56, 0.08, roughnessFactor );
              float wetSheen = uRoadWetLevel * ( uAsphaltAAA > 0.5 ? 0.15 : 0.22 );
              float nDotV = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );
              float fresnel = 0.04 + 0.96 * pow( 1.0 - nDotV, 4.2 );
              float edgeFade = smoothstep( 0.0, 0.08, prUV.x ) * smoothstep( 1.0, 0.92, prUV.x )
                             * smoothstep( 0.0, 0.08, prUV.y ) * smoothstep( 1.0, 0.92, prUV.y );
              // Fade planar reflection gracefully on far uphill/downhill curves where flat plane diverges
              float distFade = smoothstep( 68.0, 16.0, length( vViewPosition ) );
              float reflAmt = clamp( ( puddleMask * 0.92 + wetSheen ) * ( 0.22 + 0.78 * fresnel ) * uPlanarReflStrength * edgeFade * distFade * _roadSpecAO, 0.0, 0.80 );
              gl_FragColor.rgb = mix( gl_FragColor.rgb, prCol * ( 0.92 + 0.18 * fresnel ), reflAmt );
            }
          }
          #include <dithering_fragment>`
        );
      };
      mat._hasContactAO = true;
      mat.needsUpdate = true;
    })(roadMat);

    window._alpinePhotoTargets = window._alpinePhotoTargets || {};
    window._alpinePhotoTargets.roadMat = roadMat;
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // 1B. NARROW NON-FOLDING ROAD SHOULDER EMBANKMENT (seals road edge cleanly into heightfield!)
    const shPos = [], shUV = [], shCol = [], shIdx = [];
    const shOffsets = [-ROAD_HALF_WIDTH - 6.2, -ROAD_HALF_WIDTH - 0.06, ROAD_HALF_WIDTH + 0.06, ROAD_HALF_WIDTH + 6.2];
    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const f = trackFrames[i];
      for (let k = 0; k < 4; k++) {
        const off = shOffsets[k];
        const px = f.pos.x + f.right.x * off;
        const pz = f.pos.z + f.right.z * off;
        let py;
        if (k === 1 || k === 2) {
          py = f.pos.y - 0.04;
        } else {
          // Outer lip drops cleanly into the heightfield without ever rising above road level
          const terrY = sampleAlpineTerrainY(px, pz);
          py = f.bridgeBlend > 0.35 ? (f.pos.y - 1.4) : Math.min(f.pos.y - 0.12, terrY - 0.20);
        }
        shPos.push(px, py, pz);
        shUV.push(k * 0.5, f.dist * 0.08);
        const snow = f.snowFactor;
        const rC = 0.42 + snow * 0.45;
        const gC = 0.44 + snow * 0.46;
        const bC = 0.48 + snow * 0.47;
        shCol.push(rC, gC, bC);
      }
      if (i < TRACK_SAMPLES && !f.isBridge && !f.isTunnel) {
        const b = i * 4;
        // Left shoulder strip (0-1) and Right shoulder strip (2-3)
        shIdx.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
        shIdx.push(b + 2, b + 3, b + 6, b + 3, b + 7, b + 6);
      }
    }
    const rockMaps = getAlpineRockMaps();
    const terrMat = new THREE.MeshStandardMaterial({
      map: rockMaps.map,
      normalMap: rockMaps.normalMap,
      normalScale: new THREE.Vector2(1.85, 1.85),
      roughnessMap: rockMaps.roughnessMap,
      aoMap: null,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.42
    });
    attachAAATriplanarShader(terrMat, {
      scale: 0.068,
      sharpness: 5.5,
      heightBias: 0.85,
      transition: 0.28,
      detailMap: getMicroDetailNormalMap(),
      detailRepeat: 5.5,
      detailStrength: 0.88,
      fadeStart: 4.0,
      fadeEnd: 82.0,
      macroStrata: 0.14,
      splatDepth: 0.15,
      splatSnowCap: 0.22,
      splatMossBoost: 1.0,
      splatRippleScale: 0.28,
      cacheTag: 'terr'
    });
    attachSnowSSSShader(terrMat, 0.95);

    const shGeo = new THREE.BufferGeometry();
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shPos, 3));
    shGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shUV, 2));
    shGeo.setAttribute('color', new THREE.Float32BufferAttribute(shCol, 3));
    shGeo.setIndex(shIdx);
    shGeo.computeVertexNormals();
    ensureUV2(shGeo);
    const shMesh = new THREE.Mesh(shGeo, terrMat);
    shMesh.castShadow = true;
    shMesh.receiveShadow = true;
    scene.add(shMesh);

    // 2. WATERTIGHT CONTINUOUS WORLD-SPACE ALPINE HEIGHTFIELD (ZERO HOLES, ZERO FOLDING!)
    const padX = 210, padZ = 180;
    const minX = trackBBox.minX - padX;
    const maxX = trackBBox.maxX + padX;
    const minZ = trackBBox.minZ - padZ;
    const maxZ = trackBBox.maxZ + padZ;
    const nx = 120;
    const nz = 296;
    const dx = (maxX - minX) / nx;
    const dz = (maxZ - minZ) / nz;

    const terrPos = new Float32Array((nx + 1) * (nz + 1) * 3);
    const terrUV = new Float32Array((nx + 1) * (nz + 1) * 2);
    const terrCol = new Float32Array((nx + 1) * (nz + 1) * 3);
    const terrTunnelCut = new Uint8Array((nx + 1) * (nz + 1));
    const terrIdx = [];

    const cRockDark = new THREE.Color(0x4a525e);
    const cRockWarm = new THREE.Color(0x6d675f);
    const cPineSlope = new THREE.Color(0x2f4d2e);
    const cSnow = new THREE.Color(0xf6faff);
    const tmpC = new THREE.Color();

    let vi = 0;
    for (let iz = 0; iz <= nz; iz++) {
      const z = maxZ - iz * dz; // progress from +Z toward -Z
      for (let ix = 0; ix <= nx; ix++) {
        const x = minX + ix * dx;
        const q = queryNearestTrack(x, z);
        const y = sampleAlpineTerrainY(x, z, q);

        terrPos[vi * 3] = x;
        terrPos[vi * 3 + 1] = y;
        terrPos[vi * 3 + 2] = z;
        // Balanced world-space UV tiling (eliminates diagonal zebra banding on left cliff walls)
        terrUV[vi * 2] = x * 0.036 + z * 0.014;
        terrUV[vi * 2 + 1] = z * 0.036 + y * 0.018;

        // Organic Alpine biome coloring (snow-capped ridges, pine valley, dark granite cliffs)
        const wx = x * 0.015, wz = z * 0.015;
        const warp = NoiseKit.warpedFbm2D(wx * 1.4, wz * 1.4, 3, 0);
        const ridge = NoiseKit.ridged2D(wx * 1.2, wz * 1.2, 3, 0);
        const localSnow = Math.max(0, Math.min(1, ((y - 54) / 58) + warp * 0.34 + (ridge - 0.45) * 0.25 + q.frame.villageFlat * 0.45));
        const isWall = (q.signedLat * q.frame.cliffSide) < 0;

        if (q.frame.bridgeBlend > 0.35 && q.dist < 32) {
          // Deep rocky canyon walls & river gorge
          tmpC.copy(cRockDark).lerp(cRockWarm, 0.35);
          tmpC.lerp(cSnow, localSnow * 0.45);
        } else if (isWall) {
          tmpC.copy(cRockDark).lerp(cRockWarm, Math.max(0, Math.min(1, warp * 0.5 + 0.5)));
          tmpC.lerp(cSnow, Math.min(1, localSnow * 0.85));
        } else {
          tmpC.copy(cPineSlope).lerp(cRockDark, Math.max(0, Math.min(0.7, ridge * 0.78)));
          tmpC.lerp(cSnow, Math.min(1, localSnow * 0.92));
        }
        // Subtle ambient occlusion near mountain cliff foot & gorge floor
        const ao = (q.dist < 16 && isWall && !q.frame.isBridge) ? 0.78 : (y < q.frame.pos.y - 25 ? 0.76 : 1.0);
        terrCol[vi * 3] = tmpC.r * ao;
        terrCol[vi * 3 + 1] = tmpC.g * ao;
        terrCol[vi * 3 + 2] = tmpC.b * (ao * 1.02);
        // Mark vertices inside the tunnel portal transition zone so heightfield never forms a rock wall across the mouth!
        if (q.dist < 9.2 && q.frame.tunnelBlend > 0.01 && q.frame.tunnelBlend < 0.96) {
          terrTunnelCut[vi] = 1;
        }
        vi++;
      }
    }

    const rowStride = nx + 1;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * rowStride + ix;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        if (terrTunnelCut[a] || terrTunnelCut[b] || terrTunnelCut[c] || terrTunnelCut[d]) continue;
        terrIdx.push(a, b, c, b, d, c);
      }
    }

    const terrGeo = new THREE.BufferGeometry();
    terrGeo.setAttribute('position', new THREE.BufferAttribute(terrPos, 3));
    terrGeo.setAttribute('uv', new THREE.BufferAttribute(terrUV, 2));
    terrGeo.setAttribute('color', new THREE.BufferAttribute(terrCol, 3));
    terrGeo.setIndex(terrIdx);
    terrGeo.computeVertexNormals();
    // Slope-Aware Alpine Snow & Granite Strata Pass (steep cliffs stay dark craggy granite, ledges & summits catch crisp snow!)
    {
      const nArr = terrGeo.attributes.normal.array;
      const pArr = terrGeo.attributes.position.array;
      const cArr = terrGeo.attributes.color.array;
      for (let i = 0; i < pArr.length; i += 3) {
        const px = pArr[i], py = pArr[i + 1], pz = pArr[i + 2];
        const ny = nArr[i + 1];
        const strata = Math.sin(py * 0.42 + NoiseKit.fbm2D(px * 0.03, pz * 0.03, 2, 0) * 3.5) * 0.07;
        // Steep vertical rock faces (< 0.62) shed snow and reveal stratified dark/warm alpine granite
        const slopeSnow = smoothstep(0.56, 0.84, ny);
        const altSnow = smoothstep(22.0, 92.0, py);
        const snowDeposit = slopeSnow * (0.28 + 0.72 * altSnow);
        if (ny < 0.68) {
          // Darken & stratify exposed granite walls for crisp craggy detail
          const rockMul = 0.72 + strata + (ny * 0.25);
          cArr[i]     = Math.max(0.18, Math.min(1.0, cArr[i]     * rockMul));
          cArr[i + 1] = Math.max(0.19, Math.min(1.0, cArr[i + 1] * rockMul));
          cArr[i + 2] = Math.max(0.21, Math.min(1.0, cArr[i + 2] * (rockMul * 1.04)));
        } else {
          // Deposit bright Alpine snow onto flatter ledges, ridges & shelves
          const sMix = Math.min(0.88, snowDeposit * 0.75);
          cArr[i]     = cArr[i]     + (0.95 - cArr[i])     * sMix;
          cArr[i + 1] = cArr[i + 1] + (0.97 - cArr[i + 1]) * sMix;
          cArr[i + 2] = cArr[i + 2] + (1.00 - cArr[i + 2]) * sMix;
        }
      }
      terrGeo.attributes.color.needsUpdate = true;
    }
    ensureUV2(terrGeo);

    window._alpinePhotoTargets = window._alpinePhotoTargets || {};
    window._alpinePhotoTargets.terrMat = terrMat;
    const terrMesh = new THREE.Mesh(terrGeo, terrMat);
    terrMesh.castShadow = true;
    terrMesh.receiveShadow = true;
    scene.add(terrMesh);

    // Add procedural domain-warped cloud sky dome
    createAlpineSkyDome();

    // 3. DISTANT ALPINE SNOW-CAPPED PEAKS (framed cleanly around perimeter)
    buildAlpinePeaks();

    // 4. STONE VIADUCT BRIDGE & ROCK TUNNEL
    buildBridgeAndTunnel();

    // 5. START & FINISH ARCHES + SAVOYARD CHALET VILLAGES (registered first so zero overlaps!)
    buildStartFinishStructures();

    // 6. COLLISION-FREE GROUNDED SPRUCE TREES, BOULDERS, GUARDRAILS & CHEVRON SIGNS
    buildSceneryProps();

    // 7. AAA SHADOW-AWARE IBL OCCLUSION ACROSS ALL WORLD MATERIALS (Chalets, Cliffs, Road, Trees, Arches)
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m.isMeshStandardMaterial) {
          if (!m._hasShadowIBL) attachShadowAwareIBL(m, 0.60, 0.44);
          if (!m._hasSpecAA) attachAAASpecularAA(m, 0.48, 0.22);
          if (!m._hasContactAO && !m.alphaTest) attachAAAGroundContactAO(m, 1.15, 0.44);
          if (!m._hasHeightFog) attachAAAHeightFog(m);
        }
      }
      if (obj.castShadow && !obj.receiveShadow && obj !== terrMesh) {
        obj.receiveShadow = true;
      }
    });
    if (window.AlpinePhotoPBR) {
      window.AlpinePhotoPBR.applyAll(renderer, state.settings.quality);
    }
  }

  function buildAlpinePeaks() {
    const peakGroup = new THREE.Group();

    // 4 Unique High-Resolution Sculpted Alpine Massif Archetypes (48x26 segments each!)
    // True glacial arêtes (sharp radial ridges), secondary sub-peaks, couloirs & slope-driven snow masks
    function buildMassifGeometry(seed, ridgeCount, subPeakCount, asymX, asymZ) {
      const geo = new THREE.ConeGeometry(1.0, 1.0, 48, 26, true);
      const pos = geo.attributes.position;
      const uvAttr = geo.attributes.uv;

      // Deterministic sub-peak directions & offsets so mountains look like jagged Alpine ranges, never smooth cones
      const subPeaks = [];
      for (let s = 0; s < subPeakCount; s++) {
        const ang = seed * 1.73 + s * (Math.PI * 2 / subPeakCount) + 0.4;
        subPeaks.push({
          cx: Math.cos(ang) * (0.36 + (s % 2) * 0.14),
          cz: Math.sin(ang) * (0.36 + (s % 2) * 0.14),
          h: 0.34 + ((s * 37 + seed * 13) % 10) * 0.025,
          rad: 0.34 + ((s * 19) % 10) * 0.015
        });
      }

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i); // -0.5 (base) .. +0.5 (summit)
        let z = pos.getZ(i);

        const hNorm = Math.max(0, Math.min(1, y + 0.5)); // 0 at base, 1 at tip
        const rad = Math.hypot(x, z);
        const ang = Math.atan2(z, x);

        // Sharp glacial arête ridges radiating from summit + carved couloir gullies between them
        const arete = Math.pow(Math.abs(Math.cos(ang * ridgeCount * 0.5 + seed + hNorm * 1.15)), 1.55);
        const ridgeN = NoiseKit.ridged2D(x * 3.8 + seed * 4.1, z * 3.8 + seed * 2.7, 4, 0);
        const cragN  = NoiseKit.ridged2D(x * 8.5 + seed * 7.3, z * 8.5 - seed * 3.9, 3, 0);
        const fbmN   = NoiseKit.warpedFbm2D(x * 3.2 + seed, y * 4.4 + z * 3.2, 3, 0);

        // Non-uniform mountain footprint + bold arête buttresses
        const radialMul = (0.76 + arete * 0.36 + ridgeN * 0.28 + cragN * 0.10) * (1.0 - hNorm * 0.10);
        x = x * radialMul * asymX;
        z = z * radialMul * asymZ;

        // Carve steep concave glacial faces + rocky stepped strata + jagged summit crest
        const concave = Math.pow(hNorm, 1.18);
        let newY = (concave - 0.5) + (ridgeN - 0.42) * 0.16 * (1.0 - hNorm * 0.4) + (cragN - 0.45) * 0.065;
        // Add craggy ridge spine along top so summit isn't a single needle point
        if (hNorm > 0.72) {
          const tipT = (hNorm - 0.72) / 0.28;
          x += Math.cos(seed * 2.3) * tipT * 0.08;
          z += Math.sin(seed * 2.3) * tipT * 0.08;
          newY += (ridgeN - 0.45) * 0.08 * tipT;
        }
        // Secondary sub-peaks / shoulders emerging from lower-mid flanks
        for (let s = 0; s < subPeaks.length; s++) {
          const sp = subPeaks[s];
          const dSp = Math.hypot(x - sp.cx, z - sp.cz);
          if (dSp < sp.rad) {
            const tSp = 1.0 - dSp / sp.rad;
            const smoothSp = tSp * tSp * (3.0 - 2.0 * tSp);
            const lift = smoothSp * sp.h * (1.0 - hNorm * 0.42);
            newY += lift * (0.78 + 0.30 * ridgeN);
          }
        }
        pos.setXYZ(i, x, newY, z);

        // High-density rock/snow UV tiling without pole pinching
        uvAttr.setXY(i, (x + z * 0.65) * 1.85, (newY * 2.4 + z * 0.55) * 1.65);
      }

      geo.computeVertexNormals();

      // True Slope-Based Alpine Snow & Granite Coloring (Mont Blanc / Matterhorn look!)
      const nrm = geo.attributes.normal;
      const colors = new Float32Array(pos.count * 3);
      const cGraniteDark = new THREE.Color(0x475366);
      const cGraniteMid  = new THREE.Color(0x707e92);
      const cSnowShadow  = new THREE.Color(0xc4d6ec);
      const cSnowBright  = new THREE.Color(0xf4f8ff);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const ny = nrm.getY(i);
        const hNorm = Math.max(0, Math.min(1, y + 0.5));
        const couloir = NoiseKit.ridged2D(x * 4.2 + seed * 3.1, z * 4.2 + y * 2.0, 3, 0);

        // Smooth glacial strata: steep dark Alpine arêtes grade organically into wind-packed snow shoulders (no patchy blobs!)
        const slopeSnow = smoothstep(0.30, 0.80, ny + (couloir - 0.48) * 0.22);
        const altSnow   = smoothstep(0.14, 0.76, hNorm + (couloir - 0.5) * 0.14);
        const snowMask  = Math.max(0, Math.min(1, slopeSnow * (0.42 + 0.72 * altSnow) + smoothstep(0.80, 0.97, hNorm) * 0.42));

        // Base granite varies with elevation & couloir crevices
        tmp.copy(cGraniteDark).lerp(cGraniteMid, Math.max(0, Math.min(1, couloir * 0.85 + hNorm * 0.25)));
        // Blend snow on top
        const snowTone = cSnowShadow.clone().lerp(cSnowBright, smoothstep(0.35, 0.88, hNorm));
        tmp.lerp(snowTone, snowMask);

        colors[i * 3]     = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geo;
    }

    const archetypes = [
      buildMassifGeometry(1.1, 4, 3, 1.22, 0.92), // Sharp Matterhorn-like spire with 3 shoulders
      buildMassifGeometry(2.7, 5, 4, 1.38, 0.85), // Broad Mont-Blanc multi-ridge massif
      buildMassifGeometry(4.3, 3, 3, 1.05, 1.28), // Jagged granite tooth with glacial couloirs
      buildMassifGeometry(6.1, 6, 4, 1.45, 0.90)  // Sweeping Alpine serrated range
    ];

    const peakMtnMaps = getAlpineMountainMaps();
    const peakMat = new THREE.MeshStandardMaterial({
      map: peakMtnMaps.map,
      vertexColors: true,
      normalMap: peakMtnMaps.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: peakMtnMaps.roughnessMap,
      roughness: 0.96,
      metalness: 0.03,
      envMapIntensity: 0.48,
      flatShading: false
    });
    attachAAATriplanarShader(peakMat, {
      scale: 0.0135,
      sharpness: 4.5,
      heightBias: 0.70,
      transition: 0.34,
      detailMap: getMicroDetailNormalMap(),
      detailRepeat: 6.0,
      detailStrength: 0.65,
      fadeStart: 25.0,
      fadeEnd: 540.0,
      macroStrata: 0.18,
      splatDepth: 0.18,
      splatSnowCap: 0.28,
      splatMossBoost: 0.0,
      splatRippleScale: 0.055,
      cacheTag: 'peak'
    });
    attachSnowSSSShader(peakMat, 0.0);
    window._alpinePhotoTargets = window._alpinePhotoTargets || {};
    window._alpinePhotoTargets.peakMat = peakMat;

    // Upgrade #3: Continuous 2-Tier 360° Sculpted Alpine Mountain Range Horizon (replaces 24 disconnected cones!)
    if (window.AlpineHorizon && typeof window.AlpineHorizon.buildHorizon === 'function') {
      window.AlpineHorizon.buildHorizon({ scene, NoiseKit, peakMat });
    } else {
    // 24 Layered Multi-Depth Alpine Massifs ringing the entire valley & distant horizon
    const peakData = [
      // Mid-ground dramatic valley flanks
      [-430,  -90, 290, 240, 0], [ 460, -140, 310, 260, 1],
      [-490, -480, 360, 315, 2], [ 495, -520, 355, 295, 3],
      [-460, -940, 410, 355, 1], [ 510, -980, 395, 340, 0],
      [-480,-1460, 440, 385, 3], [ 490,-1520, 430, 370, 2],
      [-430,-1960, 460, 395, 0], [ 450,-1990, 470, 405, 1],
      // Grand horizon skyline (Mont Blanc range backdrop!)
      [   0,-2480, 620, 490, 1], [-420,-2380, 540, 430, 3],
      [ 440,-2400, 550, 440, 2], [-860,-2120, 580, 460, 0],
      [ 880,-2160, 590, 470, 3],
      // Deep outer Alpine ranges (layered atmospheric depth!)
      [-860, -320, 520, 410, 3], [ 880, -380, 540, 425, 2],
      [-910,-1120, 580, 465, 1], [ 920,-1180, 570, 455, 0],
      [-850,-1720, 560, 440, 2], [ 870,-1760, 565, 450, 1],
      // Behind start village so rear-view & menu look complete
      [ 280,  360, 310, 240, 2], [-300,  340, 320, 250, 0],
      [   0,  520, 380, 295, 3]
    ];

    for (let i = 0; i < peakData.length; i++) {
      const [x, z, r, h, archIdx] = peakData[i];
      const m = new THREE.Mesh(archetypes[archIdx % archetypes.length], peakMat);
      m.position.set(x, h * 0.36 - 48, z);
      m.scale.set(r, h, r);
      m.rotation.y = (x * 0.007 + z * 0.011 + i * 0.9);
      peakGroup.add(m);
    }
    scene.add(peakGroup);
    }

    // Misty alpine valley floor far below
    const floorGeo = new THREE.PlaneGeometry(4400, 4400);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x7694b0 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -92, -950);
    scene.add(floor);
  }

  // Model #10 Sculpted Monumental Tunnel Portal Geometry (Piers + Closed Spandrels + 13 Voussoirs + Keystone + Cornice + Snow)
  function createTunnelPortalGeometry(rIn, rOut) {
    const pos = [], norm = [], uv = [], col = [], idx = [];
    function pushBox(cx, cy, cz, sx, sy, sz, rgb, uvS) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const faces = [
        [[ 1, 0, 0], [[hx,-hy, hz],[hx,-hy,-hz],[hx, hy,-hz],[hx, hy, hz]], sz, sy],
        [[-1, 0, 0], [[-hx,-hy,-hz],[-hx,-hy, hz],[-hx, hy, hz],[-hx, hy,-hz]], sz, sy],
        [[ 0, 1, 0], [[-hx, hy, hz],[ hx, hy, hz],[ hx, hy,-hz],[-hx, hy,-hz]], sx, sz],
        [[ 0,-1, 0], [[-hx,-hy,-hz],[ hx,-hy,-hz],[ hx,-hy, hz],[-hx,-hy, hz]], sx, sz],
        [[ 0, 0, 1], [[-hx,-hy, hz],[ hx,-hy, hz],[ hx, hy, hz],[-hx, hy, hz]], sx, sy],
        [[ 0, 0,-1], [[ hx,-hy,-hz],[-hx,-hy,-hz],[-hx, hy,-hz],[ hx, hy,-hz]], sx, sy]
      ];
      for (const [n, corners, uw, uh] of faces) {
        const b = pos.length / 3;
        for (let k = 0; k < 4; k++) {
          const c = corners[k];
          pos.push(cx + c[0], cy + c[1], cz + c[2]);
          norm.push(n[0], n[1], n[2]);
          uv.push((k === 0 || k === 3) ? 0 : uw * uvS, (k === 0 || k === 1) ? 0 : uh * uvS);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    const pierX = rIn + 1.15;
    const headerY = rOut + 0.55;
    // Heavy flanking portal piers + upper masonry header
    pushBox(-pierX, headerY * 0.5, 0.0, 2.35, headerY + 0.3, 1.55, [0.95, 0.93, 0.90], 0.28);
    pushBox( pierX, headerY * 0.5, 0.0, 2.35, headerY + 0.3, 1.55, [0.95, 0.93, 0.90], 0.28);
    pushBox(0, headerY + 0.65, 0.0, pierX * 2 + 2.45, 1.35, 1.55, [0.93, 0.91, 0.88], 0.28);
    // Overhanging beveled stone crown cornice + winter snow drift cap
    pushBox(0, headerY + 1.48, 0.14, pierX * 2 + 3.1, 0.38, 1.95, [1.02, 1.00, 0.97], 0.24);
    pushBox(0, headerY + 1.76, 0.12, pierX * 2 + 2.7, 0.24, 1.65, [1.55, 1.60, 1.68], 0.10);

    // Closed Spandrel Masonry filling left & right gaps above semicircular arch
    const segs = 20, yTop = headerY + 0.15, zF = 0.77, zB = -0.77;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI, a1 = ((s + 1) / segs) * Math.PI;
      const x0 = Math.cos(a0) * rIn, y0 = Math.sin(a0) * rIn;
      const x1 = Math.cos(a1) * rIn, y1 = Math.sin(a1) * rIn;
      // Front spandrel (+Z)
      let b = pos.length / 3;
      pos.push(x0, y0, zF, x0, yTop, zF, x1, yTop, zF, x1, y1, zF);
      norm.push(0,0,1, 0,0,1, 0,0,1, 0,0,1);
      uv.push(x0*0.28, y0*0.28, x0*0.28, yTop*0.28, x1*0.28, yTop*0.28, x1*0.28, y1*0.28);
      col.push(0.94,0.92,0.90, 0.94,0.92,0.90, 0.94,0.92,0.90, 0.94,0.92,0.90);
      idx.push(b, b+1, b+2, b, b+2, b+3);
      // Back spandrel (-Z)
      b = pos.length / 3;
      pos.push(x0, y0, zB, x0, yTop, zB, x1, yTop, zB, x1, y1, zB);
      norm.push(0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1);
      uv.push(x0*0.28, y0*0.28, x0*0.28, yTop*0.28, x1*0.28, yTop*0.28, x1*0.28, y1*0.28);
      col.push(0.84,0.83,0.82, 0.84,0.83,0.82, 0.84,0.83,0.82, 0.84,0.83,0.82);
      idx.push(b, b+2, b+1, b, b+3, b+2);
    }

    // 13 Protruding Sculpted Radiating Voussoir Arch Stones + Oversized Keystone
    const nVous = 13;
    for (let k = 0; k < nVous; k++) {
      const a0 = (k / nVous) * Math.PI, a1 = ((k + 1) / nVous) * Math.PI, am = (a0 + a1) * 0.5;
      const isKey = (k === 6);
      const r0 = rIn - 0.08, r1 = rOut + (isKey ? 0.52 : 0.18);
      const zP = isKey ? 1.12 : 0.96, z0 = 0.0;
      const tint = isKey ? [1.06, 1.03, 0.98] : (k % 2 === 0 ? [0.98, 0.96, 0.93] : [0.85, 0.84, 0.82]);
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const cm = Math.cos(am), sm = Math.sin(am);
      // Front face
      let b = pos.length / 3;
      pos.push(c0*r0, s0*r0, zP, c0*r1, s0*r1, zP, c1*r1, s1*r1, zP, c1*r0, s1*r0, zP);
      norm.push(0,0,1, 0,0,1, 0,0,1, 0,0,1);
      uv.push(0.05,0.05, 0.05,0.45, 0.45,0.45, 0.45,0.05);
      for (let t = 0; t < 4; t++) col.push(tint[0], tint[1], tint[2]);
      idx.push(b, b+1, b+2, b, b+2, b+3);
      // Outer radial face
      b = pos.length / 3;
      pos.push(c0*r1, s0*r1, zP, c0*r1, s0*r1, z0, c1*r1, s1*r1, z0, c1*r1, s1*r1, zP);
      norm.push(cm,sm,0, cm,sm,0, cm,sm,0, cm,sm,0);
      uv.push(0,0, 0.8,0, 0.8,0.4, 0,0.4);
      for (let t = 0; t < 4; t++) col.push(tint[0]*0.9, tint[1]*0.9, tint[2]*0.9);
      idx.push(b, b+1, b+2, b, b+2, b+3);
      // Inner intrados soffit face
      b = pos.length / 3;
      pos.push(c0*r0, s0*r0, z0, c0*r0, s0*r0, zP, c1*r0, s1*r0, zP, c1*r0, s1*r0, z0);
      norm.push(-cm,-sm,0, -cm,-sm,0, -cm,-sm,0, -cm,-sm,0);
      uv.push(0,0, 0.8,0, 0.8,0.4, 0,0.4);
      for (let t = 0; t < 4; t++) col.push(tint[0]*0.72, tint[1]*0.72, tint[2]*0.74);
      idx.push(b, b+1, b+2, b, b+2, b+3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return ensureUV2(geo);
  }

  // Model #10 Sculpted Viaduct Stone Parapet Geometry (Masonry Wall + Beveled Coping Cap + Pilaster + Drainage Scupper)
  function createViaductParapetGeometry(withPilaster) {
    const pos = [], norm = [], uv = [], col = [], idx = [];
    function pushBox(cx, cy, cz, sx, sy, sz, rgb, uvS) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const faces = [
        [[ 1, 0, 0], [[hx,-hy, hz],[hx,-hy,-hz],[hx, hy,-hz],[hx, hy, hz]], sz, sy],
        [[-1, 0, 0], [[-hx,-hy,-hz],[-hx,-hy, hz],[-hx, hy, hz],[-hx, hy,-hz]], sz, sy],
        [[ 0, 1, 0], [[-hx, hy, hz],[ hx, hy, hz],[ hx, hy,-hz],[-hx, hy,-hz]], sx, sz],
        [[ 0,-1, 0], [[-hx,-hy,-hz],[ hx,-hy,-hz],[ hx,-hy, hz],[-hx,-hy, hz]], sx, sz],
        [[ 0, 0, 1], [[-hx,-hy, hz],[ hx,-hy, hz],[ hx, hy, hz],[-hx, hy, hz]], sx, sy],
        [[ 0, 0,-1], [[ hx,-hy,-hz],[-hx,-hy,-hz],[-hx, hy,-hz],[ hx, hy,-hz]], sx, sy]
      ];
      for (const [n, corners, uw, uh] of faces) {
        const b = pos.length / 3;
        for (let k = 0; k < 4; k++) {
          const c = corners[k];
          pos.push(cx + c[0], cy + c[1], cz + c[2]);
          norm.push(n[0], n[1], n[2]);
          uv.push((k === 0 || k === 3) ? 0 : uw * uvS, (k === 0 || k === 1) ? 0 : uh * uvS);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    // Main masonry parapet wall + overhanging beveled coping stone
    pushBox(0, 0.54, 0, 0.64, 1.08, 4.65, [0.94, 0.92, 0.89], 0.42);
    pushBox(0, 1.15, 0, 0.80, 0.18, 4.72, [1.04, 1.02, 0.99], 0.34);
    // Dark recessed drainage scupper slot at road base
    pushBox(0, 0.10, 0, 0.70, 0.18, 0.55, [0.20, 0.21, 0.24], 0.20);
    if (withPilaster) {
      pushBox(0, 0.70, 2.25, 0.90, 1.40, 0.90, [0.97, 0.95, 0.92], 0.38);
      pushBox(0, 1.46, 2.25, 1.06, 0.16, 1.06, [1.06, 1.04, 1.00], 0.30);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return ensureUV2(geo);
  }

  function buildBridgeAndTunnel() {
    const masonryMaps = createStoneMasonryMaps();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: masonryMaps.map,
      normalMap: masonryMaps.normalMap,
      normalScale: new THREE.Vector2(2.1, 2.1),
      roughnessMap: masonryMaps.roughnessMap,
      aoMap: masonryMaps.aoMap,
      aoMapIntensity: 1.0,
      vertexColors: true,
      color: 0xffffff,
      roughness: 1.0
    });
    attachMultiBounceAO(stoneMat);
    const tunnelMat = new THREE.MeshStandardMaterial({
      map: masonryMaps.map,
      normalMap: masonryMaps.normalMap,
      normalScale: new THREE.Vector2(1.9, 1.9),
      roughnessMap: masonryMaps.roughnessMap,
      aoMap: masonryMaps.aoMap,
      aoMapIntensity: 1.0,
      color: 0x7c8088,
      roughness: 1.0,
      side: THREE.DoubleSide
    });
    attachMultiBounceAO(tunnelMat);
    const lampHousingMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.72, roughness: 0.42 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd068 });

    const wallGeoPlain = createViaductParapetGeometry(false);
    const wallGeoPilaster = createViaductParapetGeometry(true);
    const pierGeo = ensureUV2(new THREE.BoxGeometry(8.5, 44, 3.2));
    const archGeo = ensureUV2(new THREE.CylinderGeometry(6.35, 6.35, 5.4, 20, 1, true, 0, Math.PI));
    const curbGeo = ensureUV2(new THREE.BoxGeometry(0.45, 0.48, 5.4));
    const portalGeoArch = createTunnelPortalGeometry(6.15, 7.05);
    const lampHousingGeo = new THREE.BoxGeometry(1.05, 0.22, 0.56);
    const lampLensGeo = new THREE.BoxGeometry(0.86, 0.08, 0.40);

    const dummy = new THREE.Object3D();

    for (let i = 0; i <= TRACK_SAMPLES; i++) {
      const f = trackFrames[i];
      if (f.isBridge) {
        // Left & right sculpted stone viaduct parapets with coping caps, pilasters & scuppers
        const usePilaster = (i % 4 === 0);
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(usePilaster ? wallGeoPilaster : wallGeoPlain, stoneMat);
          wall.castShadow = true;
          wall.receiveShadow = true;
          wall.position.copy(f.pos).addScaledVector(f.right, side * (ROAD_HALF_WIDTH + 0.32));
          wall.position.y -= 0.04;
          wall.lookAt(wall.position.clone().add(f.tangent));
          scene.add(wall);
        }
        // Tall stone support piers every 7 frames
        if (i % 7 === 0) {
          const pier = new THREE.Mesh(pierGeo, tunnelMat);
          pier.position.copy(f.pos);
          pier.position.y -= 22.2;
          pier.lookAt(pier.position.clone().add(f.tangent));
          scene.add(pier);
        }
      }

      if (f.isTunnel) {
        // Arched 20-segment Alpine masonry tunnel barrel vault + interior granite safety curbs
        const arch = new THREE.Mesh(archGeo, tunnelMat);
        arch.position.copy(f.pos);
        arch.position.y += 0.15;
        dummy.position.copy(f.pos);
        dummy.lookAt(f.pos.clone().add(f.tangent));
        arch.quaternion.copy(dummy.quaternion);
        arch.rotateZ(Math.PI / 2);
        arch.rotateY(Math.PI / 2);
        scene.add(arch);

        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(curbGeo, tunnelMat);
          curb.position.copy(f.pos).addScaledVector(f.right, side * (ROAD_HALF_WIDTH + 0.18));
          curb.position.y += 0.22;
          curb.quaternion.copy(dummy.quaternion);
          scene.add(curb);
        }

        // Ribbed 1980s Sodium Tunnel Luminaires + Dual-Layer Volumetric Amber Light Cones + Halos
        if (i % 5 === 0) {
          const housing = new THREE.Mesh(lampHousingGeo, lampHousingMat);
          housing.position.copy(f.pos);
          housing.position.y += 6.18;
          housing.quaternion.copy(dummy.quaternion);
          scene.add(housing);

          const lamp = new THREE.Mesh(lampLensGeo, lampMat);
          lamp.position.copy(f.pos);
          lamp.position.y += 6.04;
          lamp.quaternion.copy(dummy.quaternion);
          scene.add(lamp);

          if (!buildBridgeAndTunnel._tunConeGeo) {
            buildBridgeAndTunnel._tunConeGeo = new THREE.ConeGeometry(4.6, 6.3, 18, 1, true);
            buildBridgeAndTunnel._tunConeMat = createVolumetricConeMaterial(0xffa938, 0.30, 1.85, 1.0, 0.0);
            buildBridgeAndTunnel._tunCoreGeo = new THREE.ConeGeometry(1.9, 5.4, 14, 1, true);
            buildBridgeAndTunnel._tunCoreMat = createVolumetricConeMaterial(0xffe09a, 0.24, 2.35, 1.0, 0.0);
            buildBridgeAndTunnel._tunHaloMat = new THREE.SpriteMaterial({
              map: getAnamorphicGlowTexture(),
              color: 0xffb84d,
              transparent: true,
              opacity: 0.72,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            });
            buildBridgeAndTunnel.lampPositions = [];
          }
          const lp = f.pos.clone();
          lp.y += 5.55;
          buildBridgeAndTunnel.lampPositions.push(lp);

          const halo = new THREE.Sprite(buildBridgeAndTunnel._tunHaloMat);
          halo.position.copy(f.pos);
          halo.position.y += 5.82;
          halo.scale.set(5.4, 2.2, 1);
          scene.add(halo);

          const cone = new THREE.Mesh(buildBridgeAndTunnel._tunConeGeo, buildBridgeAndTunnel._tunConeMat);
          cone.position.copy(f.pos);
          cone.position.y += 2.8;
          scene.add(cone);

          const coreCone = new THREE.Mesh(buildBridgeAndTunnel._tunCoreGeo, buildBridgeAndTunnel._tunCoreMat);
          coreCone.position.copy(f.pos);
          coreCone.position.y += 3.15;
          scene.add(coreCone);
        }

        // Monumental Sculpted Tunnel Entry & Exit Stone Portals + Volumetric Daylight Portal Shafts!
        const prevTun = i > 0 && trackFrames[i - 1].isTunnel;
        const nextTun = i < TRACK_SAMPLES - 1 && trackFrames[i + 1].isTunnel;
        if (!prevTun || !nextTun) {
          const portalSign = !prevTun ? 1 : -1;
          // Place sculpted stone portal facing outward toward approaching/exiting car
          const portalMesh = new THREE.Mesh(portalGeoArch, stoneMat);
          portalMesh.castShadow = true;
          portalMesh.receiveShadow = true;
          portalMesh.position.copy(f.pos).addScaledVector(f.tangent, -portalSign * 1.4);
          portalMesh.position.y -= 0.05;
          portalMesh.lookAt(portalMesh.position.clone().addScaledVector(f.tangent, -portalSign));
          scene.add(portalMesh);

          const portalGeo = new THREE.ConeGeometry(6.8, 18.0, 18, 1, true);
          portalGeo.translate(0, -9.0, 0);
          portalGeo.rotateX(Math.PI / 2);
          const portalMat = createVolumetricConeMaterial(0xfff1cf, 0.42, 1.7, 0.0, 1.0);
          const portalBeam = new THREE.Mesh(portalGeo, portalMat);
          portalBeam.position.copy(f.pos).addScaledVector(f.tangent, -portalSign * 2.2);
          portalBeam.position.y += 4.6;
          portalBeam.lookAt(f.pos.clone().addScaledVector(f.tangent, portalSign * 14.0).add(new THREE.Vector3(0, 0.3, 0)));
          scene.add(portalBeam);
        }
      }
    }
  }

  function buildSceneryProps() {
    const dummy = new THREE.Object3D();

    // Grounded, Zero-Overlap, Slope-Checked Alpine Spruces
    const treePositions = [];
    for (let i = 6; i < TRACK_SAMPLES - 6; i += 2) {
      const f = trackFrames[i];
      if (f.bridgeBlend > 0.1 || f.tunnelBlend > 0.1) continue;
      if (f.pos.y > 122) continue;

      for (const side of [-1, 1]) {
        const isCliffDrop = (side === f.cliffSide);
        const attempts = isCliffDrop ? 1 : 2;
        for (let a = 0; a < attempts; a++) {
          if (Math.random() > (isCliffDrop ? 0.45 : 0.65)) continue;
          const distOut = ROAD_HALF_WIDTH + 6.5 + Math.random() * 24.0;
          const px = f.pos.x + f.right.x * side * distOut + (Math.random() - 0.5) * 4.0;
          const pz = f.pos.z + f.right.z * side * distOut + (Math.random() - 0.5) * 4.0;
          const scale = 0.78 + Math.random() * 0.72;
          const treeRadius = 2.4 * scale;

          const q = canPlaceProp(px, pz, treeRadius, 2.8);
          if (!q) continue;
          const slope = getTerrainSlope(px, pz);
          if (slope > 0.92) continue; // Never grow trees on vertical rock cliffs!

          const groundY = sampleAlpineTerrainY(px, pz, q);
          registerProp(px, pz, treeRadius);
          // Embed trunk 0.55m cleanly into terrain so roots NEVER float on slopes
          treePositions.push({ p: new THREE.Vector3(px, groundY - 0.55, pz), scale, snow: f.snowFactor });
        }
      }
    }

    // Upgrade #2: Botanical Multi-Archetype 3D Alpine Spruce Forest (CC0 Poly Haven pine_bark PBR + 1K spruce bough PBR)
    if (window.AlpineTrees && typeof window.AlpineTrees.buildForest === 'function') {
      window.AlpineTrees.buildForest({
        scene,
        renderer,
        treePositions,
        attachAAATrunkWindShader,
        attachFoliageSSSShader,
        getContactAOTexture,
        fallbackBarkMaps: getSpruceBarkMaps(),
        fallbackBoughMaps: getSpruceBoughMaps(),
        potatoHalfInstanced,
        potatoHideMeshes
      });
    } else {
    // Approved AAA Multi-Whorl Alpine Spruce (Picea abies) — just 2 InstancedMesh draw calls!
    const barkMaps = getSpruceBarkMaps();
    const boughMaps = getSpruceBoughMaps();

    function makeSpruceTrunkGeo() {
      const pos = [], norm = [], uv = [], col = [], idx = [];
      const segsR = 9, segsH = 8, height = 7.6;
      for (let iy = 0; iy <= segsH; iy++) {
        const t = iy / segsH;
        const y = t * height;
        const flare = 1.0 + 0.58 * Math.pow(Math.max(0, 1.0 - t / 0.16), 2.0);
        const r = (0.28 * (1.0 - t * 0.88) + 0.025) * flare;
        const bx = Math.sin(t * Math.PI * 1.2) * 0.05;
        const bz = Math.cos(t * Math.PI * 0.9) * 0.04 - 0.04;
        for (let ix = 0; ix <= segsR; ix++) {
          const u = ix / segsR;
          const ang = u * Math.PI * 2.0;
          const flute = 1.0 + 0.16 * Math.sin(ang * 5.0) * Math.max(0, 1.0 - t / 0.22);
          pos.push(bx + Math.cos(ang) * r * flute, y, bz + Math.sin(ang) * r * flute);
          norm.push(Math.cos(ang), 0.12, Math.sin(ang));
          uv.push(u * 2.0, t * 4.0);
          const sh = 0.62 + 0.32 * Math.max(0, 1.0 - t * 0.9);
          col.push(sh, sh, sh);
        }
      }
      const stride = segsR + 1;
      for (let iy = 0; iy < segsH; iy++) {
        for (let ix = 0; ix < segsR; ix++) {
          const a = iy * stride + ix, b = a + 1, c = (iy + 1) * stride + ix, d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      const stubs = [[0.75, 0.4, 0.45, -0.18], [0.95, 2.2, 0.40, -0.20], [1.10, 4.1, 0.44, -0.15]];
      for (const [sy, sang, slen, sdrop] of stubs) {
        const baseI = pos.length / 3;
        const ca = Math.cos(sang), sa = Math.sin(sang);
        for (const [rt, rr] of [[0.0, 0.048], [1.0, 0.015]]) {
          const cx = ca * (0.18 + rt * slen), cy = sy + rt * sdrop, cz = sa * (0.18 + rt * slen);
          for (let k = 0; k < 5; k++) {
            const ka = (k / 5.0) * Math.PI * 2.0;
            const nx = -sa * Math.cos(ka), ny = Math.sin(ka), nz = ca * Math.cos(ka);
            pos.push(cx + nx * rr, cy + ny * rr, cz + nz * rr);
            norm.push(nx, ny, nz);
            uv.push(k / 5.0, rt);
            col.push(0.55, 0.50, 0.46);
          }
        }
        for (let k = 0; k < 5; k++) {
          const k2 = (k + 1) % 5;
          idx.push(baseI + k, baseI + k2, baseI + 5 + k2, baseI + k, baseI + 5 + k2, baseI + 5 + k);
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

    function makeSpruceFoliageGeo() {
      const pos = [], norm = [], uv = [], col = [], idx = [];
      let sSeed = 1986;
      function rnd() { sSeed = (sSeed * 1664525 + 1013904223) >>> 0; return sSeed / 4294967296; }

      function addBough(ox, oy, oz, yaw, length, width, downSlope, archDroop, tipCurl, tierT, roll) {
        const baseI = pos.length / 3;
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const crR = Math.cos(roll), srR = Math.sin(roll);
        const cols = [-1.0, 0.0, 1.0];
        const rows = [0.0, 0.36, 0.72, 1.0];
        for (let rI = 0; rI < 4; rI++) {
          const v = rows[rI];
          const dist = v * length;
          const yCurve = -v * downSlope - Math.sin(v * Math.PI * 0.85) * archDroop + Math.pow(v, 3.2) * tipCurl;
          const wEnv = width * (0.65 + 0.50 * Math.sin(v * Math.PI * 0.85 + 0.15));
          for (let cI = 0; cI < 3; cI++) {
            const sSide = cols[cI];
            const lyLocal = sSide === 0 ? 0 : -0.34 * width * (1.0 - 0.35 * v);
            const lzLocal = sSide * wEnv * 0.5;
            const ly = yCurve + lyLocal * crR - lzLocal * srR;
            const lz = lyLocal * srR + lzLocal * crR;
            pos.push(ox + cy * dist - sy * lz, oy + ly, oz + sy * dist + cy * lz);
            const nx = cy * (0.45 + 0.35 * v) - sy * sSide * 0.35;
            const ny = 0.68 - 0.16 * Math.abs(sSide) + 0.20 * tierT;
            const nz = sy * (0.45 + 0.35 * v) + cy * sSide * 0.35;
            const invN = 1.0 / (Math.hypot(nx, ny, nz) || 1);
            norm.push(nx * invN, ny * invN, nz * invN);
            uv.push(cI * 0.5, v);
            const ao = 0.36 + 0.64 * Math.pow(v, 0.65);
            const tAo = 0.72 + 0.30 * tierT;
            col.push(0.92 * ao * tAo, 1.0 * ao * tAo, 0.94 * ao * tAo);
          }
        }
        for (let rI = 0; rI < 3; rI++) {
          for (let cI = 0; cI < 2; cI++) {
            const a = baseI + rI * 3 + cI, b = a + 1, c = baseI + (rI + 1) * 3 + cI, d = c + 1;
            idx.push(a, b, d, a, d, c);
          }
        }
      }

      const whorls = [
        [1.90, 8, 2.55, 1.85, 0.92, 0.36, 0.30, 0.05],
        [2.45, 8, 2.40, 1.75, 0.88, 0.34, 0.28, 0.14],
        [3.05, 8, 2.22, 1.65, 0.84, 0.30, 0.26, 0.24],
        [3.65, 7, 2.02, 1.54, 0.78, 0.28, 0.24, 0.34],
        [4.25, 7, 1.80, 1.42, 0.72, 0.25, 0.22, 0.45],
        [4.85, 7, 1.58, 1.28, 0.65, 0.22, 0.20, 0.56],
        [5.45, 6, 1.35, 1.14, 0.56, 0.18, 0.16, 0.67],
        [6.00, 6, 1.12, 0.98, 0.46, 0.15, 0.14, 0.78],
        [6.55, 5, 0.88, 0.82, 0.36, 0.12, 0.11, 0.87],
        [6.98, 5, 0.68, 0.68, 0.22, 0.08, 0.08, 0.93],
        [7.38, 5, 0.48, 0.52, 0.14, 0.05, 0.06, 0.96],
        [7.72, 4, 0.30, 0.36, 0.06, 0.02, 0.08, 0.99]
      ];
      whorls.forEach(([wy, count, length, width, dSlope, aDroop, curl, tt], wIdx) => {
        const yawOff = wIdx * 0.54;
        for (let k = 0; k < count; k++) {
          const yaw = yawOff + (k / count) * Math.PI * 2.0 + (rnd() * 0.32 - 0.16);
          const lVar = length * (0.88 + rnd() * 0.24);
          const wVar = width * (0.92 + rnd() * 0.18);
          const yVar = wy + (rnd() * 0.24 - 0.12);
          const roll = rnd() * 0.44 - 0.22;
          const th = Math.min(1.0, yVar / 7.6);
          const ox = Math.sin(th * Math.PI * 1.2) * 0.05;
          const oz = Math.cos(th * Math.PI * 0.9) * 0.04 - 0.04;
          addBough(ox, yVar, oz, yaw, lVar, wVar, dSlope, aDroop, curl, tt, roll);
        }
      });
      for (let k = 0; k < 4; k++) {
        addBough(0.0, 7.62, -0.04, k * (Math.PI * 0.5) + 0.35, 0.20, 0.30, -0.68, 0.01, 0.04, 1.0, 0.0);
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    }

    const trunkGeo = makeSpruceTrunkGeo();
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkMaps.map,
      normalMap: barkMaps.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      vertexColors: true,
      roughness: 0.94
    });
    attachAAATrunkWindShader(trunkMat);

    const foliageGeo = makeSpruceFoliageGeo();
    // Bake natural Alpine spruce vertical self-shadowing AO (darker lower/inner boughs, crisp cool-green needles)
    {
      const fc = foliageGeo.attributes.color;
      const fp = foliageGeo.attributes.position;
      for (let i = 0; i < fc.count; i++) {
        const ly = fp.getY(i);
        const rad = Math.hypot(fp.getX(i), fp.getZ(i));
        const hAO = 0.56 + 0.44 * Math.max(0, Math.min(1, (ly - 0.8) / 6.8));
        const inAO = 0.72 + 0.28 * Math.max(0, Math.min(1, rad / 1.8));
        const ao = hAO * inAO;
        // Shift bright lime green toward realistic deep Alpine pine
        fc.setXYZ(i,
          fc.getX(i) * 0.72 * ao,
          fc.getY(i) * 0.84 * ao,
          fc.getZ(i) * 0.78 * ao
        );
      }
      fc.needsUpdate = true;
    }
    const leafMat = new THREE.MeshStandardMaterial({
      map: boughMaps.map,
      normalMap: boughMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      vertexColors: true,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.90,
      envMapIntensity: 0.38
    });
    attachFoliageSSSShader(leafMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const leaves = new THREE.InstancedMesh(foliageGeo, leafMat, treePositions.length);
    const treeAOGeo = new THREE.PlaneGeometry(5.4, 5.4);
    treeAOGeo.rotateX(-Math.PI / 2);
    const treeAOMat = new THREE.MeshBasicMaterial({ map: getContactAOTexture(), transparent: true, opacity: 0.62, depthWrite: false });
    const treeAOs = new THREE.InstancedMesh(treeAOGeo, treeAOMat, treePositions.length);
    const cTree = new THREE.Color();

    treePositions.forEach((t, idx) => {
      const s = t.scale;
      dummy.position.set(t.p.x, t.p.y - 0.15, t.p.z);
      dummy.rotation.set(0, idx * 1.7, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      leaves.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.p.x, t.p.y + 0.12, t.p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      treeAOs.setMatrixAt(idx, dummy.matrix);

      cTree.setHex(0xffffff).lerp(new THREE.Color(0xdcebfa), t.snow * 0.48);
      leaves.setColorAt(idx, cTree);
    });
    trunks.castShadow = true;
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    trunks.userData.fullCount = trunks.count;
    leaves.userData.fullCount = leaves.count;
    potatoHalfInstanced.push(trunks, leaves);
    potatoHideMeshes.push(treeAOs);
    scene.add(trunks, leaves, treeAOs);
    }

    // Approved AAA 3D Sculpted Armco W-Beam Guardrail (1024x512 PBR, I-beam posts, spacers, bolts & cat's-eyes = 1 draw call!)
    function makeArmcoWBeamGeo() {
      const pos = [], norm = [], uv = [], col = [], idx = [];
      function addBox(cx, cy, cz, sx, sy, sz, cr, cg, cb) {
        const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
        const faces = [
          [[ 1, 0, 0], [[hx,-hy, hz],[hx,-hy,-hz],[hx, hy,-hz],[hx, hy, hz]]],
          [[-1, 0, 0], [[-hx,-hy,-hz],[-hx,-hy, hz],[-hx, hy, hz],[-hx, hy,-hz]]],
          [[ 0, 1, 0], [[-hx, hy, hz],[ hx, hy, hz],[ hx, hy,-hz],[-hx, hy,-hz]]],
          [[ 0,-1, 0], [[-hx,-hy,-hz],[ hx,-hy,-hz],[ hx,-hy, hz],[-hx,-hy, hz]]],
          [[ 0, 0, 1], [[-hx,-hy, hz],[ hx,-hy, hz],[ hx, hy, hz],[-hx, hy, hz]]],
          [[ 0, 0,-1], [[ hx,-hy,-hz],[-hx,-hy,-hz],[-hx, hy,-hz],[ hx, hy,-hz]]]
        ];
        for (const [n, corners] of faces) {
          const base = pos.length / 3;
          corners.forEach(([x, y, z], ci) => {
            pos.push(cx + x, cy + y, cz + z);
            norm.push(n[0], n[1], n[2]);
            uv.push((ci === 0 || ci === 3) ? 0.15 : 0.42, (ci === 0 || ci === 1) ? 0.25 : 0.92);
            col.push(cr, cg, cb);
          });
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }

      const L = 4.45, hL = L * 0.5, y0 = 0.68, thick = 0.022;
      const pf = [[0.02,y0+0.18],[0.11,y0+0.14],[0.11,y0+0.06],[0.03,y0+0.02],[0.03,y0-0.02],[0.11,y0-0.06],[0.11,y0-0.14],[0.02,y0-0.18]];
      const pb = pf.map(([x, y]) => [x - thick, y]);
      const nPts = pf.length, zSegs = 4;

      for (let s = 0; s < nPts - 1; s++) {
        const p0 = pf[s], p1 = pf[s + 1];
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], inv = 1.0 / (Math.hypot(dx, dy) || 1);
        const nx = -dy * inv, ny = dx * inv;
        const sh = s === 3 ? 0.78 : 1.0;
        for (let iz = 0; iz < zSegs; iz++) {
          const za = -hL + (iz / zSegs) * L, zb = -hL + ((iz + 1) / zSegs) * L;
          const ua = iz / zSegs, ub = (iz + 1) / zSegs, va = s / (nPts - 1), vb = (s + 1) / (nPts - 1);
          const base = pos.length / 3;
          pos.push(p0[0],p0[1],zb, p1[0],p1[1],zb, p1[0],p1[1],za, p0[0],p0[1],za);
          for (let k = 0; k < 4; k++) { norm.push(nx, ny, 0); col.push(sh, sh, sh); }
          uv.push(ub, 1 - va, ub, 1 - vb, ua, 1 - vb, ua, 1 - va);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
      for (let s = 0; s < nPts - 1; s++) {
        const p0 = pb[s], p1 = pb[s + 1];
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], inv = 1.0 / (Math.hypot(dx, dy) || 1);
        const nx = dy * inv, ny = -dx * inv;
        for (let iz = 0; iz < zSegs; iz++) {
          const za = -hL + (iz / zSegs) * L, zb = -hL + ((iz + 1) / zSegs) * L;
          const ua = iz / zSegs, ub = (iz + 1) / zSegs, va = s / (nPts - 1), vb = (s + 1) / (nPts - 1);
          const base = pos.length / 3;
          pos.push(p0[0],p0[1],za, p1[0],p1[1],za, p1[0],p1[1],zb, p0[0],p0[1],zb);
          for (let k = 0; k < 4; k++) { norm.push(nx, ny, 0); col.push(0.76, 0.78, 0.80); }
          uv.push(ua, 1 - va, ua, 1 - vb, ub, 1 - vb, ub, 1 - va);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
      for (const pz of [-1.1, 1.1]) {
        addBox(-0.10, 0.44, pz, 0.025, 0.88, 0.14, 0.64, 0.67, 0.72);
        addBox(-0.22, 0.44, pz, 0.025, 0.88, 0.14, 0.64, 0.67, 0.72);
        addBox(-0.16, 0.44, pz, 0.11,  0.88, 0.032, 0.52, 0.55, 0.60);
        addBox(-0.16, 0.02, pz, 0.24,  0.04, 0.24, 0.44, 0.46, 0.50);
        addBox(-0.04, y0,   pz, 0.10,  0.28, 0.14, 0.76, 0.79, 0.84);
        addBox( 0.042, y0,  pz, 0.028, 0.042, 0.042, 0.38, 0.36, 0.34);
      }
      for (const by of [y0 + 0.10, y0 - 0.10]) {
        for (const bz of [-0.07, 0.07]) addBox(0.118, by, bz, 0.02, 0.036, 0.036, 0.42, 0.36, 0.32);
      }
      // Alpine retro-reflective cat's-eye marker post + center valley amber clip
      addBox(-0.14, 0.96, 1.1, 0.06, 0.18, 0.10, 0.14, 0.16, 0.19);
      addBox(-0.105, 0.97, 1.1, 0.018, 0.11, 0.075, 1.65, 0.16, 0.12);
      addBox(-0.175, 0.97, 1.1, 0.018, 0.11, 0.075, 1.60, 1.62, 1.68);
      addBox( 0.052, y0, -1.1, 0.032, 0.065, 0.09, 1.65, 0.72, 0.08);

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    }

    const railFrames = trackFrames.filter(f => f.hasGuardrail);
    const grPBR = getGuardrailPBRMaps();
    const railGeo = makeArmcoWBeamGeo();
    const railMat = new THREE.MeshStandardMaterial({
      map: grPBR.map,
      normalMap: grPBR.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: grPBR.roughnessMap,
      vertexColors: true,
      metalness: 0.78,
      roughness: 1.0,
      envMapIntensity: 1.05
    });

    const rails = new THREE.InstancedMesh(railGeo, railMat, railFrames.length);
    railFrames.forEach((f, idx) => {
      const p = f.pos.clone().addScaledVector(f.right, f.cliffSide * (ROAD_HALF_WIDTH + 0.55));
      dummy.position.set(p.x, p.y - 0.02, p.z);
      // Orient so +X W-beam road face always faces INWARD toward the road center!
      const lookSign = f.cliffSide > 0 ? -1 : 1;
      dummy.lookAt(p.x + f.tangent.x * lookSign, p.y - 0.02 + f.tangent.y * lookSign, p.z + f.tangent.z * lookSign);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(idx, dummy.matrix);
    });
    rails.castShadow = true;
    rails.receiveShadow = true;
    scene.add(rails);

    // Approved AAA 3D Alpine Hairpin Chevron Signs (1024x512 PBR front/back + folded rim + Unistrut + posts + footings)
    const chevPBR = getChevronSignPBR();
    const chevFrontMat = new THREE.MeshStandardMaterial({
      map: chevPBR.frontMap,
      roughnessMap: chevPBR.frontRough,
      normalMap: chevPBR.frontNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 1.0,
      metalness: 0.18
    });
    const chevBackMat = new THREE.MeshStandardMaterial({
      map: chevPBR.backMap,
      roughness: 0.56,
      metalness: 0.65
    });
    const chevMetalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.42, metalness: 0.74 });
    const chevDarkMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.65, metalness: 0.5 });
    const chevConcMat = new THREE.MeshStandardMaterial({ color: 0x7c8085, roughness: 0.94 });

    const chevFrontGeo = new THREE.PlaneGeometry(2.40, 0.86);
    const chevBackGeo = new THREE.PlaneGeometry(2.40, 0.86);
    const chevRimHGeo = new THREE.BoxGeometry(2.44, 0.032, 0.068);
    const chevRimVGeo = new THREE.BoxGeometry(0.032, 0.90, 0.068);
    const chevRailGeo = new THREE.BoxGeometry(2.12, 0.055, 0.046);
    const chevPostGeo = new THREE.CylinderGeometry(0.044, 0.044, 2.16, 10);
    const chevCapGeo = new THREE.CylinderGeometry(0.050, 0.050, 0.06, 10);
    const chevClampGeo = new THREE.BoxGeometry(0.12, 0.085, 0.11);
    const chevFootGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.22, 8);

    function createChevronSignGroup() {
      const sg = new THREE.Group();
      const cy = 1.62;
      const front = new THREE.Mesh(chevFrontGeo, chevFrontMat);
      front.position.set(0, cy, 0.032);
      const back = new THREE.Mesh(chevBackGeo, chevBackMat);
      back.position.set(0, cy, -0.022);
      back.rotation.y = Math.PI;
      sg.add(front, back);

      const rTop = new THREE.Mesh(chevRimHGeo, chevMetalMat); rTop.position.set(0, cy + 0.442, 0.005);
      const rBot = new THREE.Mesh(chevRimHGeo, chevMetalMat); rBot.position.set(0, cy - 0.442, 0.005);
      const rL = new THREE.Mesh(chevRimVGeo, chevMetalMat);   rL.position.set(-1.212, cy, 0.005);
      const rR = new THREE.Mesh(chevRimVGeo, chevMetalMat);   rR.position.set( 1.212, cy, 0.005);
      sg.add(rTop, rBot, rL, rR);

      for (const ry of [cy + 0.22, cy - 0.22]) {
        const rail = new THREE.Mesh(chevRailGeo, chevMetalMat);
        rail.position.set(0, ry, -0.048);
        sg.add(rail);
      }
      for (const px of [-0.66, 0.66]) {
        const post = new THREE.Mesh(chevPostGeo, chevMetalMat); post.position.set(px, 1.08, -0.105);
        const cap = new THREE.Mesh(chevCapGeo, chevDarkMat);    cap.position.set(px, 2.18, -0.105);
        const foot = new THREE.Mesh(chevFootGeo, chevConcMat);  foot.position.set(px, 0.10, -0.105);
        sg.add(post, cap, foot);
        for (const ry of [cy + 0.22, cy - 0.22]) {
          const clamp = new THREE.Mesh(chevClampGeo, chevDarkMat);
          clamp.position.set(px, ry, -0.095);
          sg.add(clamp);
        }
      }
      return sg;
    }

    for (let i = 10; i < TRACK_SAMPLES - 10; i += 4) {
      const f = trackFrames[i];
      if (f.isTunnel || f.isBridge || f.bridgeBlend > 0.15 || f.tunnelBlend > 0.15) continue;
      if (Math.abs(f.curvature) > 0.082) {
        const outside = f.curvature > 0 ? -1 : 1;
        const p = f.pos.clone().addScaledVector(f.right, outside * (ROAD_HALF_WIDTH + 1.25));
        const sign = createChevronSignGroup();
        sign.position.set(p.x, f.pos.y - 0.12, p.z);
        sign.lookAt(f.pos.clone().addScaledVector(f.tangent, -12).setY(f.pos.y - 0.12));
        scene.add(sign);
        registerProp(p.x, p.z, 1.8);
      }
    }
    // Upgrade #4: Roadside Alpine Rally Set Dressing (snowbanks, orange Alpine poles, hairpin rally tape/bales, village utility poles/wires, snow tire ruts)
    if (window.AlpineSetDressing && typeof window.AlpineSetDressing.buildSetDressing === 'function') {
      window.AlpineSetDressing.buildSetDressing({
        scene,
        trackFrames,
        TRACK_SAMPLES,
        ROAD_HALF_WIDTH,
        NoiseKit,
        attachSnowSSSShader,
        potatoHalfInstanced,
        potatoHideMeshes
      });
    }

    // Approved AAA Planar-Cleaved Alpine Granite Boulder Cluster (1 Hero Monolith + 3 Scree Rocks = 1 draw call!)
    function makeAlpineBoulderClusterGeo() {
      const allPos = [], allNorm = [], allUV = [], allCol = [], allIdx = [];
      let vOffset = 0;

      function addCleavedRock(seed, sx, sy, sz, ox, oy, oz, detail, numPlanes, snowAmt) {
        const g = new THREE.IcosahedronGeometry(1.0, detail);
        const pos = g.attributes.position;
        let s = seed >>> 0;
        function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }

        const planes = [];
        for (let k = 0; k < numPlanes; k++) {
          let nx = rnd() * 2 - 1, ny = rnd() * 2 - 1, nz = rnd() * 2 - 1;
          const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1);
          planes.push([nx * inv, ny * inv, nz * inv, 0.58 + rnd() * 0.30]);
        }

        let minY = 999, maxY = -999;
        for (let i = 0; i < pos.count; i++) {
          let qx = pos.getX(i), qy = pos.getY(i), qz = pos.getZ(i);
          for (const [pnx, pny, pnz, pd] of planes) {
            const over = qx * pnx + qy * pny + qz * pnz - pd;
            if (over > 0) {
              qx -= pnx * over * 0.86;
              qy -= pny * over * 0.86;
              qz -= pnz * over * 0.86;
            }
          }
          const n1 = Math.sin(qx * 5.2 + seed) * Math.cos(qy * 4.8 - seed * 0.5) * Math.sin(qz * 5.5);
          const n2 = Math.abs(Math.sin(qx * 11.4 - qz * 9.2 + seed * 1.3));
          const mul = 1.0 + n1 * 0.085 - n2 * 0.045;
          qx *= mul * sx;
          qy *= mul * sy;
          qz *= mul * sz;
          if (qy < -sy * 0.42) qy = -sy * 0.42 + (qy + sy * 0.42) * 0.22;
          qx += ox; qy += oy; qz += oz;
          pos.setXYZ(i, qx, qy, qz);
          if (qy < minY) minY = qy;
          if (qy > maxY) maxY = qy;
        }
        g.computeVertexNormals();
        const norm = g.attributes.normal;
        const hSpan = Math.max(0.2, maxY - minY);

        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
          allPos.push(vx, vy, vz);
          allNorm.push(nx, ny, nz);
          const angU = Math.atan2(vz - oz, vx - ox) / (Math.PI * 2.0) + 0.5;
          allUV.push(angU * 2.0, (vy - minY) * 0.65);

          const ht = (vy - minY) / hSpan;
          const baseAO = 0.56 + 0.44 * Math.min(1.0, ht * 2.4);
          const sNoise = Math.sin(vx * 3.7 + vz * 4.1) * 0.08;
          const snowF = Math.max(0, Math.min(0.92, ((ny + sNoise) - 0.62) * 5.2 * snowAmt * (0.35 + 0.65 * ht)));
          const cr = baseAO * (1.0 - snowF) + 1.52 * snowF;
          const cg = baseAO * (1.0 - snowF) + 1.56 * snowF;
          const cb = baseAO * 1.02 * (1.0 - snowF) + 1.62 * snowF;
          allCol.push(cr, cg, cb);
        }
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) allIdx.push(g.index.getX(i) + vOffset);
        } else {
          for (let i = 0; i < pos.count; i++) allIdx.push(vOffset + i);
        }
        vOffset += pos.count;
      }

      addCleavedRock(101, 1.55, 1.30, 1.28,  0.0,  0.55,  0.0,  2, 14, 0.72);
      addCleavedRock(205, 0.74, 0.52, 0.66,  1.12, 0.22,  0.48, 1, 11, 0.58);
      addCleavedRock(309, 0.60, 0.45, 0.54, -1.05, 0.18,  0.62, 1, 10, 0.52);
      addCleavedRock(417, 0.48, 0.34, 0.44,  0.32, 0.14, -0.98, 1, 10, 0.45);

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(allNorm, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(allUV, 2));
      merged.setAttribute('color', new THREE.Float32BufferAttribute(allCol, 3));
      merged.setIndex(allIdx);
      return merged;
    }

    const rockGeo = ensureUV2(makeAlpineBoulderClusterGeo());
    const boulderMaps = getAlpineRockMaps();
    const rockMat = new THREE.MeshStandardMaterial({
      map: boulderMaps.map,
      normalMap: boulderMaps.normalMap,
      normalScale: new THREE.Vector2(1.95, 1.95),
      roughnessMap: boulderMaps.roughnessMap,
      aoMap: boulderMaps.aoMap,
      aoMapIntensity: 0.98,
      vertexColors: true,
      color: 0x868c94,
      roughness: 1.0
    });
    attachAAATriplanarShader(rockMat, {
      scale: 0.24,
      sharpness: 5.0,
      heightBias: 0.75,
      transition: 0.30,
      detailMap: getMicroDetailNormalMap(),
      detailRepeat: 4.5,
      detailStrength: 0.75,
      fadeStart: 3.0,
      fadeEnd: 65.0,
      macroStrata: 0.10,
      splatDepth: 0.13,
      splatSnowCap: 0.62,
      splatMossBoost: 0.35,
      splatRippleScale: 0.65,
      cacheTag: 'boulder'
    });
    attachMultiBounceAO(rockMat);
    attachSnowSSSShader(rockMat, 0.65);
    // Grounded, Geologically-Embedded, Zero-Overlap Granite Boulder Clusters
    const rockList = [];
    for (let i = 8; i < TRACK_SAMPLES - 8; i += 3) {
      const f = trackFrames[i];
      if (f.bridgeBlend > 0.1 || f.tunnelBlend > 0.1 || f.villageFlat > 0.25) continue;
      const wallSide = -f.cliffSide;
      const s = 0.85 + Math.random() * 1.25;
      const bRad = 2.1 * s;
      const distOut = ROAD_HALF_WIDTH + 4.8 + Math.random() * 9.5;
      const px = f.pos.x + f.right.x * wallSide * distOut;
      const pz = f.pos.z + f.right.z * wallSide * distOut;

      const q = canPlaceProp(px, pz, bRad, 2.6);
      if (!q) continue;
      if (getTerrainSlope(px, pz) > 0.78) continue;

      // Sample 5 points around boulder footprint and bury solidly into the lowest corner -> ZERO floating rocks!
      const hc = sampleAlpineTerrainY(px, pz, q);
      const hn = sampleAlpineTerrainY(px, pz - bRad * 0.7);
      const hs = sampleAlpineTerrainY(px, pz + bRad * 0.7);
      const he = sampleAlpineTerrainY(px + bRad * 0.7, pz);
      const hw = sampleAlpineTerrainY(px - bRad * 0.7, pz);
      const minGround = Math.min(hc, hn, hs, he, hw);

      registerProp(px, pz, bRad);
      rockList.push({ p: new THREE.Vector3(px, minGround - 0.12 * s, pz), s });
    }
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockList.length);
    rockList.forEach((r, idx) => {
      dummy.position.copy(r.p);
      dummy.rotation.set((idx % 5) * 0.08 - 0.16, idx * 1.37, (idx % 3) * 0.08 - 0.08);
      dummy.scale.set(r.s * 1.3, r.s, r.s);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    potatoHideMeshes.push(rocks);
    scene.add(rocks);
    if (window.AlpineRealModels) {
      window.AlpineRealModels.applyAll({
        scene,
        trackFrames,
        TRACK_SAMPLES,
        ROAD_HALF_WIDTH,
        sampleAlpineTerrainY,
        getTerrainSlope,
        potatoHideMeshes,
        procRocksMesh: rocks,
        rockList,
        quality: state.settings.quality,
        attachWorldShaders: (m) => {
          if (!m || !m.isMeshStandardMaterial) return;
          if (!m._hasShadowIBL) attachShadowAwareIBL(m, 0.60, 0.44);
          if (!m._hasSpecAA) attachAAASpecularAA(m, 0.48, 0.22);
          if (!m._hasHeightFog) attachAAAHeightFog(m);
        }
      });
    }
  }

  // Model #11 AAA 1024x256 1986 Group B Tensioned PVC Vinyl Banner PBR Suite (Albedo + Normal + Roughness)
  function createRallyGantryBannerPBR(isFinish) {
    const w = 1024, h = 256;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');

    if (!isFinish) {
      ctx.fillStyle = '#0e1834';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#186cd0'; ctx.fillRect(0, 0, w, 24);
      ctx.fillStyle = '#eef0f4'; ctx.fillRect(0, 24, w, 10);
      ctx.fillStyle = '#eef0f4'; ctx.fillRect(0, h - 34, w, 10);
      ctx.fillStyle = '#d6262e'; ctx.fillRect(0, h - 24, w, 24);
      // Retro slanted speed-bars
      for (const ox of [36, 78]) {
        ctx.fillStyle = '#186cd0';
        ctx.beginPath(); ctx.moveTo(ox, 40); ctx.lineTo(ox + 26, 40); ctx.lineTo(ox - 6, h - 40); ctx.lineTo(ox - 32, h - 40); ctx.fill();
        ctx.fillStyle = '#d6262e';
        ctx.beginPath(); ctx.moveTo(w - ox - 26, 40); ctx.lineTo(w - ox, 40); ctx.lineTo(w - ox - 32, h - 40); ctx.lineTo(w - ox - 58, h - 40); ctx.fill();
      }
      ctx.fillStyle = '#f4ba24';
      ctx.beginPath(); ctx.moveTo(112, 40); ctx.lineTo(126, 40); ctx.lineTo(94, h - 40); ctx.lineTo(80, h - 40); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w - 126, 40); ctx.lineTo(w - 112, 40); ctx.lineTo(w - 144, h - 40); ctx.lineTo(w - 158, h - 40); ctx.fill();

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 68px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = '#050a16'; ctx.fillText("ALPINE RALLY '86", w * 0.5 + 4, 106);
      ctx.fillStyle = '#f4f6fa'; ctx.fillText("ALPINE RALLY '86", w * 0.5, 102);
      ctx.font = '700 23px "Arial", sans-serif';
      ctx.fillStyle = '#f8cc48'; ctx.fillText("FIA GROUP B  •  COL DU MONT-BLANC  •  ES 01 DÉPART", w * 0.5, 178);
    } else {
      ctx.fillStyle = '#16181e';
      ctx.fillRect(0, 0, w, h);
      const sq = 32;
      for (const sideX of [0, w - 160]) {
        for (let r = 0; r < h / sq; r++) {
          for (let col = 0; col < 5; col++) {
            ctx.fillStyle = ((r + col) % 2 === 0) ? '#f2f4f6' : '#14161a';
            ctx.fillRect(sideX + col * sq, r * sq, sq, sq);
          }
        }
      }
      ctx.fillStyle = '#dc2a2e';
      ctx.fillRect(160, 0, w - 320, 22);
      ctx.fillRect(160, h - 22, w - 320, 22);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 66px Impact, "Arial Black", sans-serif';
      ctx.fillStyle = '#040406'; ctx.fillText("ARRIVÉE • FINISH", w * 0.5 + 4, 106);
      ctx.fillStyle = '#f8f8fa'; ctx.fillText("ARRIVÉE • FINISH", w * 0.5, 102);
      ctx.font = '700 23px "Arial", sans-serif';
      ctx.fillStyle = '#f8cc48'; ctx.fillText("CHRONO STOP  •  ALT. 2140m  •  ALPINE '86", w * 0.5, 178);
    }

    // Brass grommets along top & bottom hems
    for (let gx = 28; gx < w - 16; gx += 64) {
      for (const gy of [12, h - 12]) {
        ctx.fillStyle = '#a89256'; ctx.beginPath(); ctx.arc(gx, gy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#181a1e'; ctx.beginPath(); ctx.arc(gx, gy, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Add woven PVC grain, rain drips & lower winter road-spray grime + generate Normal & Roughness maps
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const hBuf = new Float32Array(w * h);
    const rBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const hem = (y < 20 || y > h - 20) ? 0.14 : 0.0;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const weave = Math.sin(x * 1.45) * Math.sin(y * 1.45) * 0.5;
        const ripple = (Math.sin(nx * 24 + ny * 4.5) * 0.45 + Math.sin(nx * 46 - ny * 7.0) * 0.25) * (0.35 + 0.65 * Math.abs(ny - 0.5) * 2.0);
        const drip = Math.max(0, (NoiseKit.noise2D(nx * 48, ny * 3, 48) - 0.18) * 1.6) * (1.0 - ny * 0.4);
        const grime = Math.max(0, (ny - 0.68) / 0.32) * (0.45 + 0.55 * (NoiseKit.noise2D(nx * 28, ny * 14, 28) + 0.5));

        const pIdx = y * w + x;
        hBuf[pIdx] = 0.5 + ripple * 0.28 + weave * 0.04 + hem;
        rBuf[pIdx] = Math.max(0.30, Math.min(0.94, 0.56 + grime * 0.30 - drip * 0.16));

        const i = pIdx * 4;
        const dMul = 1.0 - drip * 0.22;
        const gMix = grime * 0.26;
        d[i]     = Math.max(0, Math.min(255, (d[i]     * dMul) * (1 - gMix) + 76 * gMix + weave * 5));
        d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] * dMul) * (1 - gMix) + 72 * gMix + weave * 5));
        d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] * dMul) * (1 - gMix) + 64 * gMix + weave * 5));
      }
    }
    ctx.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(c);
    map.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    // Non-square normal + roughness canvas generation
    const nc = document.createElement('canvas'); nc.width = w; nc.height = h;
    const nctx = nc.getContext('2d'); const nimg = nctx.createImageData(w, h); const nd = nimg.data;
    const rc = document.createElement('canvas'); rc.width = w; rc.height = h;
    const rctx = rc.getContext('2d'); const rimg = rctx.createImageData(w, h); const rd = rimg.data;
    for (let y = 0; y < h; y++) {
      const ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x++) {
        const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1);
        const gx = (hBuf[y * w + xp] - hBuf[y * w + xm]) * 5.2;
        const gy = (hBuf[yp * w + x] - hBuf[ym * w + x]) * 5.2;
        const len = Math.hypot(gx, gy, 1.0);
        const i = (y * w + x) * 4;
        nd[i] = ((-gx / len) * 0.5 + 0.5) * 255;
        nd[i + 1] = ((-gy / len) * 0.5 + 0.5) * 255;
        nd[i + 2] = ((1.0 / len) * 0.5 + 0.5) * 255;
        nd[i + 3] = 255;
        const rv = rBuf[y * w + x] * 255;
        rd[i] = rd[i + 1] = rd[i + 2] = rv; rd[i + 3] = 255;
      }
    }
    nctx.putImageData(nimg, 0, 0);
    rctx.putImageData(rimg, 0, 0);
    return { map, normalMap: new THREE.CanvasTexture(nc), roughnessMap: new THREE.CanvasTexture(rc) };
  }

  // Model #11 Sculpted 3D Galvanized Steel Lattice Truss Gantry + FIA 5-Light Tree + Chrono Clock + Floodlights + Flags
  function createRallyGantryTrussGeometry(spanHalfX, isFinish) {
    const pos = [], norm = [], uv = [], col = [], idx = [];
    const towerH = 6.35, bridgeBot = 4.95, tw = 0.62, hw = tw * 0.5;
    const steelC = [0.85, 0.87, 0.90], darkC = [0.19, 0.21, 0.25], hazC = [0.96, 0.76, 0.12], concC = [0.56, 0.56, 0.54];

    function pushBox(cx, cy, cz, sx, sy, sz, rgb) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const faces = [
        [[ 1, 0, 0], [[hx,-hy, hz],[hx,-hy,-hz],[hx, hy,-hz],[hx, hy, hz]]],
        [[-1, 0, 0], [[-hx,-hy,-hz],[-hx,-hy, hz],[-hx, hy, hz],[-hx, hy,-hz]]],
        [[ 0, 1, 0], [[-hx, hy, hz],[ hx, hy, hz],[ hx, hy,-hz],[-hx, hy,-hz]]],
        [[ 0,-1, 0], [[-hx,-hy,-hz],[ hx,-hy,-hz],[ hx,-hy, hz],[-hx,-hy, hz]]],
        [[ 0, 0, 1], [[-hx,-hy, hz],[ hx,-hy, hz],[ hx, hy, hz],[-hx, hy, hz]]],
        [[ 0, 0,-1], [[ hx,-hy,-hz],[-hx,-hy,-hz],[-hx, hy,-hz],[ hx, hy,-hz]]]
      ];
      for (const [n, cs] of faces) {
        const b = pos.length / 3;
        for (let k = 0; k < 4; k++) {
          pos.push(cx + cs[k][0], cy + cs[k][1], cz + cs[k][2]);
          norm.push(n[0], n[1], n[2]);
          uv.push((k === 0 || k === 3) ? 0 : 1, (k === 0 || k === 1) ? 0 : 1);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        idx.push(b, b+1, b+2, b, b+2, b+3);
      }
    }
    const _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _ax = new THREE.Vector3();
    const _xd = new THREE.Vector3(), _yd = new THREE.Vector3(), _up = new THREE.Vector3();
    function pushStrut(p0, p1, r, rgb) {
      _v0.set(p0[0], p0[1], p0[2]); _v1.set(p1[0], p1[1], p1[2]);
      _ax.subVectors(_v1, _v0);
      const len = _ax.length(); if (len < 1e-4) return;
      _ax.divideScalar(len);
      _up.set(Math.abs(_ax.y) < 0.9 ? 0 : 1, Math.abs(_ax.y) < 0.9 ? 1 : 0, 0);
      _xd.crossVectors(_up, _ax).normalize();
      _yd.crossVectors(_ax, _xd).normalize();
      const ring = [[-r,-r],[r,-r],[r,r],[-r,r]];
      const sn = [[0,-1],[1,0],[0,1],[-1,0]];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, o0 = ring[i], o1 = ring[j], s = sn[i];
        const nx = _xd.x * s[0] + _yd.x * s[1], ny = _xd.y * s[0] + _yd.y * s[1], nz = _xd.z * s[0] + _yd.z * s[1];
        const b = pos.length / 3;
        const pts = [
          [_v0.x + _xd.x*o0[0] + _yd.x*o0[1], _v0.y + _xd.y*o0[0] + _yd.y*o0[1], _v0.z + _xd.z*o0[0] + _yd.z*o0[1]],
          [_v0.x + _xd.x*o1[0] + _yd.x*o1[1], _v0.y + _xd.y*o1[0] + _yd.y*o1[1], _v0.z + _xd.z*o1[0] + _yd.z*o1[1]],
          [_v1.x + _xd.x*o1[0] + _yd.x*o1[1], _v1.y + _xd.y*o1[0] + _yd.y*o1[1], _v1.z + _xd.z*o1[0] + _yd.z*o1[1]],
          [_v1.x + _xd.x*o0[0] + _yd.x*o0[1], _v1.y + _xd.y*o0[0] + _yd.y*o0[1], _v1.z + _xd.z*o0[0] + _yd.z*o0[1]]
        ];
        for (let k = 0; k < 4; k++) {
          pos.push(pts[k][0], pts[k][1], pts[k][2]); norm.push(nx, ny, nz);
          uv.push((k === 0 || k === 3) ? 0 : 0.25, (k === 0 || k === 1) ? 0 : len * 0.5);
          col.push(rgb[0], rgb[1], rgb[2]);
        }
        idx.push(b, b+1, b+2, b, b+2, b+3);
      }
    }

    const corners = [[-hw,-hw],[hw,-hw],[hw,hw],[-hw,hw]];
    for (const side of [-1, 1]) {
      const cx = side * spanHalfX;
      pushBox(cx, 0.25, 0, 1.38, 0.50, 1.38, concC);
      pushBox(cx, 0.55, 0, 1.08, 0.10, 1.08, darkC);
      pushBox(cx - side * 0.70, 0.25, 0, 0.04, 0.24, 1.22, hazC);
      for (const [ox, oz] of corners) pushStrut([cx + ox, 0.58, oz], [cx + ox, towerH, oz], 0.044, steelC);
      const bays = 5;
      for (let b = 0; b < bays; b++) {
        const y0 = 0.58 + (b / bays) * (towerH - 0.58), y1 = 0.58 + ((b + 1) / bays) * (towerH - 0.58);
        for (let k = 0; k < 4; k++) {
          const c0 = corners[k], c1 = corners[(k + 1) % 4];
          pushStrut([cx + c0[0], y1, c0[1]], [cx + c1[0], y1, c1[1]], 0.028, steelC);
          if ((b + k) % 2 === 0) pushStrut([cx + c0[0], y0, c0[1]], [cx + c1[0], y1, c1[1]], 0.024, steelC);
          else pushStrut([cx + c1[0], y0, c1[1]], [cx + c0[0], y1, c0[1]], 0.024, steelC);
        }
      }
      // Flagpole + Alpine rally pennant
      pushStrut([cx, towerH, 0], [cx, towerH + 1.6, 0], 0.026, steelC);
      pushBox(cx + 0.44, towerH + 1.28, 0.04, 0.84, 0.42, 0.04, side === -1 ? [0.88, 0.16, 0.18] : [0.12, 0.44, 0.88]);
      pushBox(cx + 0.88, towerH + 1.25, 0.12, 0.34, 0.36, 0.04, [0.95, 0.96, 0.98]);
    }

    // Overhead horizontal steel lattice truss bridge
    const xL = -spanHalfX + hw, xR = spanHalfX - hw;
    for (const by of [bridgeBot, towerH]) {
      for (const bz of [-hw, hw]) pushStrut([xL, by, bz], [xR, by, bz], 0.046, steelC);
    }
    const hbays = 8;
    for (let b = 0; b < hbays; b++) {
      const xa = xL + (b / hbays) * (xR - xL), xb = xL + ((b + 1) / hbays) * (xR - xL);
      for (const bz of [-hw, hw]) {
        pushStrut([xa, bridgeBot, bz], [xa, towerH, bz], 0.026, steelC);
        if (b % 2 === 0) pushStrut([xa, bridgeBot, bz], [xb, towerH, bz], 0.024, steelC);
        else pushStrut([xa, towerH, bz], [xb, bridgeBot, bz], 0.024, steelC);
      }
      pushStrut([xa, towerH, -hw], [xa, towerH, hw], 0.024, steelC);
      pushStrut([xa, bridgeBot, -hw], [xa, bridgeBot, hw], 0.024, steelC);
    }

    // Chrono timing housing + twin halogen floodlights + FIA 5-light tree (on Start)
    pushBox(0, towerH + 0.38, 0.06, 2.6, 0.70, 0.36, darkC);
    for (const fx of [-3.3, 3.3]) {
      pushStrut([fx, towerH, 0.24], [fx, towerH + 0.34, 0.48], 0.03, darkC);
      pushBox(fx, towerH + 0.36, 0.56, 0.48, 0.30, 0.24, darkC);
    }
    if (!isFinish) {
      pushBox(0, bridgeBot - 0.28, -0.34, 2.45, 0.40, 0.28, darkC);
      for (let li = 0; li < 5; li++) {
        pushBox(-0.88 + li * 0.44, bridgeBot - 0.13, -0.54, 0.26, 0.04, 0.22, darkC);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return ensureUV2(geo);
  }

  function buildStartFinishStructures() {
    const trussSteelMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      metalness: 0.62,
      roughness: 0.42
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xffb830 });
    const floodLensMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });

    function makeArch(frameIdx, text, isFinish) {
      const f = trackFrames[frameIdx];
      const g = new THREE.Group();
      const spanHalfX = ROAD_HALF_WIDTH + 0.95;

      // 3D Steel Lattice Truss Gantry + Chrono Box + Floodlights + Pennants
      const trussMesh = new THREE.Mesh(createRallyGantryTrussGeometry(spanHalfX, isFinish), trussSteelMat);
      trussMesh.castShadow = true;
      trussMesh.receiveShadow = true;
      g.add(trussMesh);

      // Glowing 1986 Chrono LED digits + Floodlight lenses + FIA 5-lamp tree
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 0.06), ledMat);
      ledBar.position.set(0, 6.73, -0.14);
      g.add(ledBar);
      for (const fx of [-3.3, 3.3]) {
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.05), floodLensMat);
        fl.position.set(fx, 6.69, -0.68);
        g.add(fl);
      }
      if (!isFinish) {
        const lensColors = [0xff2a1a, 0xff2a1a, 0xff2a1a, 0xffaa18, 0x22c55e];
        for (let li = 0; li < 5; li++) {
          const lm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.05), new THREE.MeshBasicMaterial({ color: lensColors[li] }));
          lm.position.set(-0.88 + li * 0.44, 4.67, -0.49);
          g.add(lm);
        }
      }

      // Tensioned 1024x256 AAA PBR Vinyl Banner strapped to front & back of bridge truss
      const bPBR = createRallyGantryBannerPBR(isFinish);
      const bannerMat = new THREE.MeshStandardMaterial({
        map: bPBR.map,
        normalMap: bPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: bPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        side: THREE.DoubleSide
      });
      const bw = (spanHalfX - 0.38) * 2;
      const bGeo = new THREE.PlaneGeometry(bw, 1.36, 12, 1);
      const posAttr = bGeo.attributes.position;
      for (let vi = 0; vi < posAttr.count; vi++) {
        const u = (posAttr.getX(vi) / bw) + 0.5;
        posAttr.setZ(vi, Math.sin(u * Math.PI * 4.0) * 0.035);
      }
      bGeo.computeVertexNormals();
      const bFront = new THREE.Mesh(bGeo, bannerMat);
      bFront.position.set(0, 5.65, -0.38);
      bFront.rotation.y = Math.PI; // Faces approaching car (-Z in local lookAt frame)
      bFront.castShadow = true;
      const bBack = new THREE.Mesh(bGeo, bannerMat);
      bBack.position.set(0, 5.65, 0.38);
      bBack.castShadow = true;
      g.add(bFront, bBack);

      g.position.copy(f.pos);
      g.lookAt(f.pos.clone().add(f.tangent));
      scene.add(g);
    }

    makeArch(7, "ALPINE RALLY '86", false);
    makeArch(TRACK_SAMPLES - 6, "FINISH", true);

    // Model #12 Savoyard Alpine Chalets (Larch Timber + Slate Roof + Whitewashed Plinth + Balcony + Shutters + Snow)
    function createChaletLarchPBR() {
      const sz = 512, c = document.createElement('canvas'); c.width = sz; c.height = sz;
      const ctx = c.getContext('2d'), img = ctx.createImageData(sz, sz), d = img.data;
      for (let y = 0; y < sz; y++) {
        const ny = y / sz, gy = ny * 10, ri = Math.floor(gy), rf = gy - ri;
        const seam = Math.max(0, Math.min(1, (0.09 - Math.min(rf, 1 - rf)) / 0.09));
        const pH = ((ri * 73 + 19) % 100) / 100 - 0.5;
        for (let x = 0; x < sz; x++) {
          const nx = x / sz;
          const gr = NoiseKit.fbm2D(nx * 6 + pH * 4, ny * 60, 3, 6);
          const ao = 1.0 - seam * 0.65;
          const i = (y * sz + x) * 4;
          d[i]     = Math.max(20, Math.min(240, (132 + pH * 30 + gr * 24) * ao));
          d[i + 1] = Math.max(15, Math.min(220, (82  + pH * 20 + gr * 16) * ao));
          d[i + 2] = Math.max(10, Math.min(200, (46  + pH * 12 + gr * 10) * ao));
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    }
    // ============================================================
    // AAA SAVOYARD ALPINE CHALETS (PRE-BAKED PBR WEBP + BATCHED 3D)
    // ============================================================
    const CHALET_PBR_DATA = {"stone":{"albedo":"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","normal":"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","roughness":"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"},"larch":{"albedo":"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","normal":"UklGRv5mAABXRUJQVlA4IPJmAAAQ1AGdASoAAgACPlUkjkUjoiEVOzXAOAVEpiJfzUr/zCp/+6ZPwP/2/2P+/wrf+Hu5cT/7voL/6D9wPfmz/rtPKH/6+kj/vWg2hjiVztxehtvPvf7F+QN5j/W/+H01v8h+M3ij80/sX65/575AP53/T/9z/bvzA+tvMp/8vT/9Oe0Vf8H+Y/GP3l/UP/L/zHuM/YKullrTe6keR/rfOQ7Z+FZflP5/tkz/2d+L/j+p3zAPKX/2f3b/8nxO/oX/J/Mv4V/z7/X/uD/4vj6/zX7Ze9T/o9P96xnoAfuT62f/f/dj/sfN9/2v+v+2nxF/9bQ0PqPjU+m/4X7leQ/55+g/+/9r7+2Bv/nxA/8n+Hyq/ufzJvGLDvO/9s9OPMv/u6P9ar///aZ/If//2pv3/Bt9RoUUlReFbaS2mSNthHqNt0Q8iCbED2CdtOh49TGN2O1gc41RDWPf0wjT7Q+iAkXQAtrqv8OyDsqQ9Op7KNThY5Yuvr6XYDZlfaPoFTL2tZTnBW9R7vHYlZfv5bkRiEo3lkUMvfSrViaXFM/U77VcSLPo3NY/mNlub1dT7U0PLNvEhJHGWYiO/xyKMMeUFG18m/X7tHZS1pZWDYWvEjlQN6MRx1AN8xccZKhk3IUDeqwxeLj0MBtQFtgxnfAemNAYoh5MIxgowI/V/mq4XelSkf2kfBuTHPA9WOsjSWXkNVVE7AHu8TT8A/sfoMlJfyXYvr54Q4viHHZMN/X/v96E/6q9XnxcOtyUiHYWJDUJes6cjk/9ppir5Muw3o4Afkp3UqWCWGIt+dFtI8TqPPOUlg/9MiFamyNBe9k8aduRWmAkhsOxCqByBxqHbO2nQUogj/NU5B3iFZuheG30q/ddyPZLXKnBeeWP8khHKERH6xkbAUy3U8NZrQkKIaPL2zQdVQHAcgybwoQntjXj1SrQYWw1T7zQG7UQJjcZKFplQ2OeX8NlOw0kf6aM9yrGA8sqW+4pRLkL3XYBVqAYpR0t8mW0RFKEUd159s8wJTmEfQ5n0PZe+XDQn3cSl7yEYwwg/tUCST3e/kaSJ8oI79dkRRkBN5SqR3K6M4B/+tMp2oM6NAwwJ+fsZjtMDtnbNS9NWv8UwORlyCzfrJk80pPhzrLgSUfNC/8c+NvK0DuhyGCLYlWIRIV0IIMp5zb/cQ1LuBiYkNGih4Gk8EEFohokaV+9YFfM4PLEBvKZhARof4srI+Appe+Anhko1FO7SMYddBbmgXot8TPY0YRvbcKhpBafrQiLPoEMuayJsv5NdDt3jFGZQIzi9k91PFqd83M8owqBmkYp1Qs3b7GztH48PonpjZ11PyuZCsYTSYnOHmWk8VsAufCyXb6DMlEwz3PC/LN/8XUIGXufUmvU7D6cVDDNK3Laz/8/9ABcmO+OhfKwYcxegScuGlhplEvJuycHnrNfdBOARVCNbbHAMgz/2pwpGWO2ceGDwCst43bBL2DvgM5Kx9BNuW86nbH+CNzF4mIXXxyD08JGp7FXEuLV2Matre7lylvpHhUscnEHCAOwAEI2IJ8WB+AOCTIKEgJ1BQB3PW0Kfueoz3bdwCHizKV09z5BKbdt5hgzFutxIsZc0QzgDAXiu2hF3pFkqZuMaXB207UsHcwNCaOBXc51B30PcAnSJTwSs87+EgTBmQJJ0jMFWUdG7wbcvYeTvMdibat8dBQcyZQvOKEBI4chgj3Yvt0ZKLzG/IybcAti2I5X2lA2CfKCClhO/kcfWSWaDKg8hhxM/euifsiAaAn5P+Wy2APF8taj+hRD0rgOW0xNV+yBZ/PjgpWNzFscKUBHw6fYwc3Bm+WkKm+VMc4DI+5KDaGe/v1VOK4EoT0DWqjVOodCDmvz0FpoQckvTRMp4uET6DBNrYb+pkh+JMAgiX08MVuc1CknqrGrMSLLohUff1wrq4SUgt6HqxY5sB7dcdYoMcnx7GBKkJn9nxsdsgwo42wll2Ufx6+jr5OLR/PCzihdGjTye4one+sUnnpEusIjwRhH7Av5YzURVgEXafro7GF+TeUcBamUEZZmitzSffaTIQSOM1ao197JgUG85jmp2fsPL1RtbHGHSRs9e7i/i5uwsHSckNFQ13gs0wvayrGL+0gr+PVNfS6+1tbasK/3tPUEGrvqo6o7+9/+09xNeoDa5cis0ce8XP025WPbPnawIsDMc2rtRaAjIzLSpH0nprxqH8+nRabTMIVzWc2Mo9Rf2BNNuEDlT18OwocYHz7nx/azeQuAZQMS9PRSzwuGDfrTntc4IiH/0/QHEaJlgL8uyHd3ENygHhhG7l3iy1xlHdcK7a/jYScLv1ZeNSp61bRp4TDuvyhwze95qKjwXAGcSohbt/RAxBvPDXVKlsWGzxtrqn9IC464fODxyxQLZb637tq2jXQk7ZEScIA5eIpUZujSDKav/OwhnZBwKjxdsRWlxKeqEwomycfaKlJG4E1QjDxA/1Wt750av8glqEKOA3dDKwM8b1otFRqcdIRdFNw8Udez175TPlYJpkN6pDNCKpCxcZtIe8VSDh366akCI5++e2XqlXU/3lBQ8HyUFi9U3LX8DciacRh8Y3Uw+74x9d4MUfknayJ4ziY0vBP5wkhFw7qXVR8gL54NHQf5QJG5DPhAsrl7gJhql1z4qrhd/vYxBzwI8emNPjqIwIZGiXz1ESvEpte3ulTFA3PAMTkuPkZMpWHUCXqavPdKsQ9a/qV5plpLaZr4o9r0lG3pjXrbTfJKBm1f+Hh9Ib+Hr5vERXMjTZv0U3PkgoWph/qmEopsjQ8nkUAsv4S8OJg+8b+EeQhY2Z92za4j2Rh2N+budti8rRHvKCrYVqMc7ycoPg6kembYjfqlf2zIulyuz7wblNZmv4yd1ufP7kxLlqDPng0Wi0XUC0Rmz2xxEGtOYT6/BpNbrdRDqvAZrKQfmLNDn1iTyaqsrawNnEtA/w155HBY000vpVHg5COjVOCAVpJVj2xruNPa8C0SyhX7JNnTJ2y7hjwvVFRHANcSmLeUldwef9xUI86Ox9Ng6+8v1GLitq1edoYoAPLIzRamokILFD57W0inwOVcOU5PsvDPJypmpFu9h2n8HN70ggwAzhNXTxe/RcjecS/Awdwa21SZ1+OzH2Ht8edYkkDqlf5usgkRvz0GSepw6EC2h6bfC/O9auWsx8nPP6u0Swkk90R8Tr+O9Q80GbiwWb2ADATETV0dteuwf7Qmx3Bu9S4r4FNsKVMJZes0RkTINBKsvzm1ye37k4yfHnOoE9p9XP0r9iQ3NMIcuvBKP8mmYyX7oEviTDMR0lY2AWObtVShLsKTO/urDothCgkYwSwhIQ0O62UrbAXA3HgwTqVT0pMyA0CQa3YLovg76XyWZsouPDL8wPjM2aCGTQ2xalIQLaAsk8Ew8g0c8vC5ZozFax+X8Xn95nJYD+9yrA581VREIOMTkyKuzoO5q23gD8Uvld5AY/vIgNhEveDg6cZCTnu+A9djHhJ2/ztTJNwGrAFcYHEKpakZBgvkhH4bvjBC+3rcoVJ0YaLmpKSF77L1ALztz5VSykCRbLBlKYrOhHZM8Pjh1e+mix1aKsmNbSHx9fXYQQKXZeSQqSCkIrP8SOlCMeIfE1+KRgSeTTp++Nw9GrSyb/ypz07dcl93JRNJ84iO5VU42yEaJ6okrwu4nUmHTEcwRG8AkyTths3h1oGAADxusRd2kYK2UjRVIOvHvq2exzNv8vFBTWmgHFFk7PX0pe5XgvTOWLrIkj7WjalNjHJr6o1mlPx8YWwCzPueQQG6KNC70/NApopQobMfYu6llUhLKVlyaquLnDCy824E2fN7F16Q2Y9zZwxj9DEcChHn2zo5WevQrKf2oRD+UjufEgzwwchC/cHSapCSW91NpbwaVX5koNkAFijMU5NEwWy80XCBiG0+/LV3g3NZbvQuqjy9DZUvCvWWR4zqHmkwKRWr8KA/XFVdzG4cFqjsoe2PjL0jxpYFQrCSwEFDHqNF4hA4Gc0cJwnrIlwOK+nSqbqF7QFXPMMGTX4DQA93sVeS5BOP20BCBz7LQPexso9mvRFPBncSLXQAyM7W+/6IsK5034DkC4/gdi2miYdBEESTHPXPaK4+hZ6CfHtTuxzqmdP1geJiK8tVZqi0/r7Wt55wbj8vW9quJDw/e+HZ3dtcMyQb/y4LQJ3elw43mwaKO759w0wdWcejBeKlnls7mWRSJRUo7D3vz79GNp1s5de1VlBxb7+iGfnNBwW+MIZ71cFocBQ6kQKadskSK70s6Gu02LdwGyToa0RHg4OOUhD8tIBoKxIFwzPE6qxS12z/gyKW9S64cgDFuxnJiukb75MTA6P8INLiIEzTiBRpat/iwgZoE7SdJ0ALUE/eBX4gexI7tzEdfxRUAdZ+95r0OB2+txx0g0YKxzeVVgChUyffSODst5UNUfcJnIfVlVDsXK9lP26v4wRudVImtRAdEqmcIjK8EZVLfnAgGXripZADNGoTqH55A82x9RnRF64uJdqwyfu9Lf1idGbBPTJ264+xBJnBKw1yTp/xc/PLHY6etgKvEGzW7B3afB227isIB7jUawiMYNQi73Uj0HSAJ7pL0O5nt6SuZ2xjXilWQZhrs8VtTwufBT/ajF6zQLbrV8vhWttIkDoq+STB0rM6M8t8j1f8adSJkRs9HXoZmD+LohQ2TkL+H5sFCddtlk7qdWH/99EZvbPEHGxFG+EQAnda8X7nZvfFXYLURF1gXI4eb9gtRW4mKtFTQNvH+PEJDNMRMDXaPK/yuKKh9e/JxAIfvXWVGC4f8RnuoaTR1GrsmooW9JtNdKHoJtnRmxXurmZvZKNH7pAzSMdKwwScXX7a/Di9Ye8IFh/ROiOjxkm2Cl8IqZ8zkv4kKbXqn2x9VrzRJOq5ASuxjUHKdrU4DeTfZVWP/E/0re+xBVQVcKJP3yrNTyO2v89AUDwRy12b+7kYnwm3zVVthpsA8VvWmT9GufdZJf7YwQ1gl/dKTyr4A7gA/r+LZ4ktFl/wUpn7sO//5vjf1ZaD/5DVf1adBf7zi8/9w5YYK8oUAS5Bf1SbHBneeruHrp6/0Uomc3Fcz6LClYy9iSRgp343aVaS48vyBADmuFNx2ajhnCLFvFRS8UU3xEQkNvNxootKXopHv2WQWf2Vqvi2cSQSPBUwduVJU+HfE84Ub+MZwZmTKJlyRwYfCeXIhZ3QSxV85+mpO57bXC7U3JD00Kp4UuTDK3yY2Xv8wXnHRUsjFdbqN+meDCIhIBVtL5JRNKPhDj2CrXrN18NpP1GuJif85poUSH+ezY/59jM+4OysdV5lzhNs31VrBREOxOu8Jfvzmy0DKPH+x4ocPB6B0vTphNudusYaywDEVwwzrXhAcXDMPMu6d5lfje+EwYelrs1AE6SW5qO9VS1+Fy/z/Uk4lrN5kYQzAXoWszlq4C+G9u5dLDdXOFb/Kmz6GBIamqCBWvHcDgXi2xhpbZCDouZmsdW1dxLrcuPn++0quCNJ048YZ/yWGJ7d0VGyeBCLo6b8v4ej/U8KQIgEJYH0FIVDsAhKKaEJu5u9WrkbVDeVRKKoume89M1Z/QyK8GGRq2XA1oEmBxr7bFHLyun6XbStUZ3NpCgw/S416m85clZkeOAe5G+fvfpvc3QSgakr9rqm79N+fIeXGVcucIaS36VbJvHhzqSVfyBpDnhAe0BwMTxVN2Zw3oEu5BkH/I8GkueXf5zvcmDuc9UhkJL3GSzuD1vGFVqYy0n8CuW+jB7H4HBR/sOwqcByV+mkVZKMkqZNxegUqu/jNa8NOWgNC9zSFx9r2jP0X47GTFlBC5cryxmvRdcLYlyuR7t1YEXuXt9QK9JoK5+ca7xe7N+APP3EM0lq43t0oVtzZ9PQMG2U55sqZoHdughwwQiBaHtkuN2AYJa1rLcF7vsIu0hQC3AuYekK0NZYP9EBiT3HGHwWGMFevTvy63Dlno8v37sKKGTfzyiIEt2ItkMrPTsSTiTqbBWCyRoLfeDKLQ2ERzDAqM7rkkBR+TrNILrqSSOpHBcMRopC21pME5G14QDG4IXyFJXde+SjqYQBVrJbFIQWuifCCcJDvBa/G/yU3SPWsEHrmfbLSwMNQZ+gvoBbpqdsSZLVCDlIna8O131o5Vctdc9CGdAF7ucoLeZFGPYbtiY6sguDcSAxX5wFUW2c86vsoYvRA9Ab2WLDtLPht04M94f0v+OGMtot9+Qp8E/boA1ipJvFJyb+XqS4fNUrobn7zdMRggtibqj2Y1RuQuh8Rh6z5DUeN/uXYjpIEKcLRir1VQqEX08ajfzXS9LDPcpTWeHBhus9r8+hUzGIUbU8F7I8SM9tMppsJ2XHe8+mAwdeLjZqb+59DISvGU9smQryj6NVeTWEK7UqlVXE9Gx3wA+lRnQnwCubcyhVErrlZY0ntb9bJ7UAuFZZ+DlETLQ6gi66HmOpXLJ0blHuG8UzC4QzZmLd+dAAovBvxubLYY+vvoyuGrbCTnNivWSnEIP+I2/DfsRujAc8NeO0I4tfQ1Tdb5e6jJhF4DfxDSlMlpnhQ0PgqBJF9nXc7p7ph/nvsalFSvZEEfgMQmnnl5zwhLZaZStoOdFnfn8mjrkxOvsbp6Qhq72mL/TrXNuzbnA/DEIFe1bUpz+R6nT/vF/od3NspIltPiqo+w74TfbgkqpVLYXYdVAZo8rCETA9o2+UXOyeh1GEF+uTDTFt2xOKsegjsN3y5zuCAdE/uYWRYofV5uW+K3IaK3r+0+Yozxcy+gZScRrlSw8zKXSs0Uh8xxFPoPZlSJxysxo0UoDlj6NzTDUNb/wPGhLZ3lx645Q6bR2PuAgBJgzGVDFaigBVArEwUsX633BXOQnCBk4QsrgMFGm++YmBKW9YedH536/lnSZ8ztD0LHnDjZ83AJ82AI6oJxBQ24aAsao0rGeQ+Rqxj7UVN2vv8/t4YG++RPZ6kgdRE07O/ZiVJ01clr1UU4+wSTLmvdAuEzdHWrJTYQjbVoqQoP3A93QtnkvUjDDLJ7gyJN28e6hJfORtP6rYV8jWPzhmeeGR/W/11b4HfxdFByhVhSBqKxNHTz2V2huCiCnCrKbLpoI7cFrJgLTvCyqn9vpVFb2MbI66FmOS9G0yizF2ur0ApLKzcilQm806c28Ht8vf+W6l0XbelObSEEy5Km98dfSARwAee88/6lfAN38ycevLO0lCJXanddSoMahBtO9TFIayv5QRx3oVFVdvTIzQJ3klQokaQMWtDIEeeUUhOXxaObW8LUDwQK4J+YZycM4rilCQtcayv8+N4PCl/TEiPtbkokWRD2PNJZwsxsVtiVocVf/xDhz9Ba79DPLKe6zqqYlmNUUrxH2t3o6/6dgWx3Vrq6mbYegNdDNkINiCrNcC9or/4dKs2T14x+nen//ou/P3UtHMW+UcqzPGWDqXDry77nUucEYsL5KouxvcQyVYgjb19NbxyV39Z0K+ju6vQUGQQHJogwTx328B05V83Z4F9R3n171r73gOwe4wgpz5vbTg9bCGuFHmrbCgOov1XWCa6G+KA+/H3ozflabtXUuyI7NDsEm3GdkPJiUN5v3KLAX46AgpuS4ejRxY02oub5I0jnvlEM/iD+ef9gE2S8Iv6Th+YERd7LcJaW5VBUY+Eh9VGzExlTibIXCiO/FA5LElfcDfvTEVua4UHxSZ6hyMpjsoojiOYYJiT4lnN8ROF99BeVejF5X5n9dNwJ5+AoQYoA6+FHAE76tOtEcnJqBMfCnAFw4bigzsiepNEKfEf0qxCnaerjqzjqeFmnZTJfFN1Kj/9JnGv5SFYd8G4fmL3R77b2MGe+ayFbqSi/I7R2qG3HurPrNScK1FBW/Z5IoY55XNaNSMrTDqu7pKr1ZRVU91HS3Wf5RG0ixuqk+5erc7V21RZKTHEbg7MqWlI4ARUKB+xT7jTvMzq+et5dZ2pdsX28JA29B/413UitluyGsSbaSSXuMCDhCljSNbOtRNrgnjNrzz10yIRSaCLWwdr0WcFR/BMj+AA6t114eAeTd6MdppKlw3vWyY2heWnQnyMAvVUBn3SmLp9Qt1e4/di+prmygYeRXNak03k8/dBIVPdOAGYyskRBldXpZdUoCs4mL2uJuwnperPiHycih6MiAfMdKYwjfyjcfs6rnxzJGUaMTJdGpM0XOTZrQ15iC4mGMxG5eQRBoTYy+xza6Bz6ezh7zU+S8r1LiqSGe0i7aHL7PiLq4q3khyAUgvusqTMnqPoAPwkcPtl8kbh649BLfUHsnec0aZZHsxv/2kn6OZHyjl/RYNyTDpX21vNcIE5jY9ph89tiNKg/jueysTb1o4EFDqjQnxp/w2ychSmSymWqYB5py99NjqHFRmW93JzZB1EZCUwMeBT/ub2bBeRSz1b+HNqPrn4nONN52xBfi2vXrFxdtwcu3lonM+sx6PI/rm9qQmucOkH5CddXmfOAGynWNlfR+LAYUW4K2aefhEGnNGr2A+1MOCZdU6OWA9y3S6tJPwQ+pyo4zVho7SMqC8U5xYobstYPMXM1iCIlQ6VQKtKT/38OCySSPHI8rNJr/UO+/hcg2eklxFsNZMz3jjt070VJ4QNKJ5CIp/eCSnzs1P+Jiy+wD2wp0CmQyzQnIq2vjbDbKOoxlxWjvbfYTUwwh/GWp4iL7l4F6ObCYhjt8e9QhTCStLb86+eLC5FFNFeBO3zmHNYsZH8FUpim93c2VFI/b1xzeAmebtA7e9pQudD0KGBoG+wpbRq2n76TQG+U7tG1DAOLUsTqQkCf8kZSkalbP/w8a/o4wTJRk3tA2pJ1s/9McdyVv4sQdfOoS5xLtPDDQ0aHBcHz617Nxv4M1g5qctCNVwS2z61+bEafFvyuZph1/fr6+wiICe3XSqpuB17lsqDSy/uKdHO85AlJ7gKuQB+outmZsqkg8nobuv2ALfVZMWST8YHL+REommeL5ILn256L6fEpN+Vu4XrWQH7Xd96TDCHZyiZ7YzomjPpus5UP3NCHYNsuhcvp9wEVneN8Go7zPD2UxbBkplcsHUKXBb3VpnLAJ/u7fo/b8jVhavHfai1J9T87augiyxyrmykL/RKDBLLZbPWfQ/g9Hqxi6QYM6uFw87BiQwFp12PXFwldb4kbAVcdiGtbzYOBMeJTzNBiDnjKnJShkZ9xf7p22WQqOs7/IIzk3hvNH6/otFmlxj9RlCnK6b74MaOuovBccSk5/IKw9NUpll28Tad+aN+V/TPL44zGMbMBLDEqdgbdAIT5RdoazwqRnJhUYgoLudxgkMDrqNyjBX8XZMjPYDALTQtm7CDjzhhh83jioQWQLkOV38k8PXu8nTI5gN+UGt+D6UdfAY6VdyRCYiYN8aKP6KCJAieWUa8LXdWpUxWFd3hx41LV9VMt0WMrFtSNmGuKMoNMxQai5CClfMZgB6Jwmfxlqc1IX2u+Nw18CuCOj/UFNrhAo9/vkDZfSYH9SJDxTWMgz1BH6+CKdMajaUmSDveCYDZCRrz4C1ViXWyjwuifMgXDCaB8IiqTm7nWGXsm9iq0hIg7uLNrb4pAXbJWNtnaazdxVrlDyZNiTmnijeXOqUNq95zBNDGgxhBS+dghdUbnmp7e3sDiHQ4bhInNyOQfrcFm/821rfoAQgGmfz0+XmJ0QB6cwKqt8p2WrdgGwgWVrwdicXFApOKAaQwBPj7rj7LawxfwFEBH4ouRRghX+JbmbQcQyfEVsuker5XvpkLzUF9TI7kCmLM20tdkSegWqh0lKJwGdkChAIcG3LRHO706kxFzyddq7+TlExhgOskudivOuJ2zNIPZZI6fgkA23sQhhp9nLTdoiaWwhs8gApeL6H1sxez6Nijc2magZGKbYBEziAZqYsljj7dcIgs+y4LCPvnhN8v2RMAwyEW3SxDIzvixNKr8ohXJ1MbajhIf+Lb3nBQ77R6KlGTefNOl+Wvkx2lLPor8Lw/0dbt7S6uVcBbgay7AgxRlqLzUDB7X1IcY2CkBh60JY92nwKsgRY+4X8MnOcSSwUYujBImZEwynzi8IgGGQSVhpFuTZh5/O8YBT8xUNugerZ44y6Md+3GnbIqGVqHYJ/kj26KVdklM7gHGComZJPVaAYaXdYn+FGoGr0SlTpibMqtGaGEcsyzQUNuSkFossCf2xA3MWsYMKq5DLnNKdGKNxdKjukCxqoZUesl7hmo4pGSilHKCTONp1AJIFfbXnipygrCcnzR6BL+PxITkhkEpqxviBwWXQfnT5H7xi28Idm9riVQaC8w1i/5WQx53oB/tJJsc7ok/fdymStm67FoJWOCVuAO3m20afSM4rtfZr9+sy6BldWy5eEY/q9p3trpkcm8VIoJvfi37mL74pJvvtIBJK60+YkdDrjETCsJcvZcohG5YedZEgnrzhG0SGhWJlvZX6ORUmnf7j9K6s2FTweN26nViX1qnKVxkaiubLlBDSxGYtciYPxmOvxXlKznHpvkWIn5u5I1+uIKKkzFvXARxajpp05EyvaHUGH401BvT8n1jyesjO6xHVwGu0xe9owJ9N4fp6VG9DzltmnQptYGvHf4F9BjF9x74DAsLkGJLWFe4ZXSFka8/4gqOxixHEeJ117Td55sczMtDJ7RdP0vkestVF02ILAJX1Rm7+EQwgj+VPEIfVR+hX46X3mi3nkoCJT1IrMMznmNYfUXJHqQ0U1J5xRLSI7kNcRrmrA/tNV8idQ0VzqNfCrWyZEVrft4AlJH5D9CJKaoZnugMfPSe1J0RO/9RstYIfG5BJvYeoBcU8KXIlAHHg009perZj3EU4yjcKR4nJPvb9zmzuSmeVla7mUBS4EmjYBW1wbitKknDuTspj7d1TER5luDJYu+k3Diw9MTIqq4AROxAPpI6PTgecdjyH9GniOI/s1bOe73HwEe9aup90JiHp1kwwT0x/UIED6kNGA58+KTd/hfaMSyGHGrW/DrRLvOMVyjTiBLQCQKpQf9XfxC3d9jQJubAjWn9t90M/U8kg+EdZLntJ1Eh/E8QgGpW6Hx0iOBkYTdZqE2zDXP/IjU/XF4IWPfuPoUJI5VWZvT08DzLU2VtoBp7ND0ZgKkC2V2s/gT52jQNNnlLiEpXbgM6aAmbxssEUKxicFjCAy/V6JEF+7SKu5jkSQB2SUJnb45XJyfu36u6ykOiv6NCQNA/1tLU2dmtVKoSrNlj56vsAIrtbua8A+Mnu40RxDEZn0/a7TMLYEc2JKplZ4fw7s1qyslxZBMaTWJr/pXsbyP6W3oQxY1Z5l2HCD7f3f1jBukcmQgNtZN/GW9bwimAQeSXavr/Zva7BTE9GMX5h4bWEd+KwjfpGB/9L0DrMaifh/jfk60iuLIZ/Uulr3iu4vkpRy3/yrZloVo+A4asVB+jOlFoKPGewnoJz7f539QaWRg3PNN3kU6iUgugzRky6VckkkvGrp1XW2XYfSZcel/B7AtgqSmSxVVEKYuZF4mW9SvaziEJk2TVli+IjA4dJxT/8IvEOKqqkn1X3iSHKWGkpNoXOi0blkWpJEfcy/gATGdnvWGbqt+Gg5pFu7M2VFo7pRBvMJFcECzxmkcWEQmvynkUVUpeL++Vi5GyfaOQDeCSL/96wwJ0pWryi9iJx5jpEPDOG3C6UnDYtmtypS/hHTEN9xYB8voKv2sB+ulWln9w0NGJLt5UjPTNexCexPF9jhlvPN3P2Grg4wzOkNwnG0+l9LH8Vy4hwTVEVUw53jE25O3G9Vhp0Fy7+Km5qovCKFaHbuJL2oq3E0Ybd+N3JGtQDjWaDPwuLhO19d6+fK2AQo+62jHNAdanHOfQLCAHo9maDKwY4LwEk0pWsrlnaGqZBPiKqHMyZYSkz2oKBzaQqLN6gi/cyoo7zj9CwpEFHPkT7cUXn7Rw121cl/1cIgH7y0thk+SD8EBWhRnibp2b/TECkJdPdhicLnRs7H84UUlRVpS8PQUXCYekQXHQVAyiJqiBnbEoSGV+kVp/U82vyXuoL1Z55MR+KzRuwSQ8ja6kCl/0fiDQGBQ6Fcc19EZL2dreH7TSG3o6uRi+i9T//VV02jPzVJv9K+pWhAywi10b1uNFuAmFoZZITnIG8W/T35YiwNP8yvRR0AZUgp0SrbZlzPHzHwbwIAksa0uOAd/t1jHRjpxtJZu9D23E89y4vKNS2TqOiNHgga+JEce6HwaUAIj8v2tWhaSFlZ6ZTmiAWxmahWCGrFm0VhZQdMfQdX6+6wa4D6Unf/OGnYlAkKjKjlUKowAxm8UNR+bFM0XePEGSfNf5EQRo1uJ0e03hkLYpUxMtzET5y25rmPlBkX4MjB0zXcxUza8xSpuZ9X7uqnE+BP2nEgWqsRn/mHKop5s6sjTVDU7KQ41pdEhG7XUQdmGeDXEP/vCn5VPOnSNp6ryVmH/G3rm99dUvtlS07hrcWoSFr2eweqQHc/DOgKzTQWg87BLVakzCGGmnX4LNRtxCg2Y6BAaf++Jx3lweBD5PCUoJFJtSAGxKD8oe0wq6lspRUjYMFbPcrVjs7fIkq6wCzOOwDmcPFSpD5PNXIEusXCKlIdKM/KZYEdt5wzNnjkcgaLdfQ7HTGgAMqL42HM+Nnk2qgOlndf9FBWNzpb/vNiwbNwa49fmJ7pvEVYo+ko6j+sOtbl/YDIgPsN7CfwMRBNh8wFyqfyqu/sW5zIdUP5maiUdDxJzrY8kU6c4cKqtF2ckbjXNDJZKY1Vo80qIUISjt0IftpGCyZep0GW7e9QVyAj0+cyCelKlAgrRKzPz7CIyQ+YvjwUbFmvSwxRWk54BoPXS2HHqCuwCDjlTjGm4cWiuFq96SvCkaq9GKjKDzdrsu9HA4hoSaRPmBzj3NOejn35NLP+mcT3RpKZdF1wP3Nu8j1nwD89NFmoQXMNrw90Ypq0tmsjtXsUZjsiDvSPJFJ7kiR/RkEl/DNOy8MxCbvSubY+9OQ/SOyG4FhJAm8KlG7w2MSlVTqP27iRHGAKpX2gJpdOuBOB574XYDi+orRA2xShhli9mpH+btSis22Wp0FnvxyfNYHTySnWk2IqBXY/eqtms+Kawu/2O6NLYXUuzKdcQtFkMH/TpEiAVBPEQQLJMpN94y6dth7eQ6EadRFL9sKVNJoWMo9bI1YrB/kUuW8CgV3x+nGDf0wC6Ec9dUbIW43wbrHrbStEhoPga91Mvbe8wyrGbX2XDsCYUkd/iyLu43COciPC72x7GGZNrLDvzMAdEJ/Y1rl60SxNBI7ivzi5Nh8Fvl/QBar3wF6elgt0whD6v7MR5ggv1bYY1CmLCdEh9wXmVnviWwox+zldn6kMYKWSs0ukBCjphze+EBDAtkdi0EsIJ16mCLGUCDgBLnujATMxAK0tdwq9kPg2lanuPqL7dU50O9Vgu8LYzSeaK48v5PN/e+IrdBPizuXf8MPyWpQRj91gJSD3tOAIy8YorxDwW1onHZTkfzSSLNRarAntre/fBoGt5U48lpKgS6xvb0N9EaHGw90kRwysb7plO+r9l3mS1DaTqSvXzYH3TgYpDINuFlOLeCtqDJGwR9UBYPnTwU944M92tt9vlNkVvXI0KJKErNRHBB6YJlCy1Upjz/r0N18Em+YkooWcZVMLv3yuwAasbWoCI9O9JU6vFNME3cQR1e6MRImH4+nf62ASWRnJ1Tkmgxu64eRsC+PiXloioe99Z/rW2oKl4OJkLLEzV+GQfuFVP9SvL7etbG3Btw+t0M6kU7STNXpUHUCdKXShw1ndgveFO+a8psw+Nlp36UsrPP5ucrGr51w3iDvFCXn9MHMAoGEtAMGQMGtjChXsyIASMLbw5ftLw0BQBSTkHH6UrSp4qPpPl0d63rqhXx7Z3Sg/NfzEa+1i7W+qzcpa3YALLulks4vGDxkPTqlbTOUPe7hnc3YpiqAV9ertXt9zbiLMHswO4jzXesTkNFbi100H5OlzuX0pmnDRCUDEf7cAVIXsb7uonx2Bu7J3DuS7IcxV5XJLZI6n1tTFHQrjW5Iy37ZmXW8lmrx6TR9HGYxJ8jrqK2ssNHzUgHoMOPvm2o5Mwkj38XmvMfnJVUXS4BvImBWi/0/v03co4yTZM3rxls/X1aw/7sMeU8XeoYPKwS4vCDdx4Mttqb91MtBZOhxI4Jzdm3KGKas2QFuN8OZcDHzPiSUPtQHgOowxdG3OeI6wUix1ei2wlfEPrI9TC23JjRBPQ8DTs1PzVFn4JBkSKQ/ntax7fZsLGFT1XFMmYq/4tAxn2w/YfJg+xj1gPYdZmtjYyRXGOg5AaAu/ejPgyXhi6D3DmUX97TRLdlSeUg8fXwvrSOYpNPsKQKbSuo/23Ir44aZX5PrlAnIyv9yd8PrzPTSNFqE5f0TQZYGZWBujwalCV7ul+PoTy6vTyTJvZ/SrWFw+pyWq9FaE9fVrr1HFIns1eNctmm0Bb7Cf152X1TuoHy+vocD283ArXivo07PP4+VnnYydaT4jjDSVave8BYbCLnQb3334kRBOIXxH3FV6YJqegxOYRqYsW5FAQPqToNiRjgux3FtQJPI5D7WWbs87WDob2YW2+7/frlto25eh+gF4I9QTHyJbZf7QNU2uAGD64A+ufMo74PLkEvNtWlIRZ5KQPyqFqagWS3U8z9Kd8DC+1fDGjpnxmXngNtvKvJiklzrG3OnwS/twCR+eRogUHt2sKxybIGQ5ApcSVR/1Z5j4NKbpjy0EOtk7jn89Js+0bOWlfA/Uokp8X20CLDvagFTVpGo2DWHfYWLJlzVmRjVscNx3HtQcOrgdwfiASgyxAiIZmOXAcQ75Oevk2B+jENTQk6881ZNIGiQKXs6NmrDawhodOswRUIIataFV1zxS85zC7WqwH9C5dzJir8E6hBduTT9ms1/uUiIOYNQ6LLcYnbDT9zqQ7h+YJQajB5skPIgejlYTzzwTKg/Fv7+zSEH1KFL47l6wD0YP/F33NEaesYqoSj7Zc2q9GqjECdkhm0/bNOsbIrpwJmbdp0ZByPP+BQuiJPqubKgQwHhXkFwGoGTIzyhYao9eJMudWKsWpl6ZMwvzX7tWZCjZGjo0BMFKpgnCzOJqIUKUXHv6EBCbP1dGw7XdB3FFC3p6gYDa7HKh/RaXOdeuB+kDwZgUU2GOXEokKB5MDp50p0vAD09su+08BOnFH5AkFlVaT56+OKQ56NCvgPE1yTh4BPxKjrl7M/JTA8l3NDK0mg2YuMy+yoU8YVjQUh4ZPgVgcURuriVQuQJhF7oq64Cuc4CKSRxXbKHqEfuzNkzbUpl4iWbCy9zc/0rT0yQBVfpNvHOiwLh7w8pBQT0bUBPWYC8VTLRHrkPQOUBw8q7uBJGTqOm04vDXzFDum5WO21X9R+HcEJrQsNI5gV4ZAPdD9mxRxoKeY0p/g/+aiAtO2Cj604Jjqkm4R/T7SBQ8GxjMhXxk1hNQAjGK6fnkWdmK7626rqiiSXhZ7Wn3xqInD7OSceu90XCiHROz2j73/uhgTA13A7mtVcssu3/C6a7OTkYXn7D0NmSXZPAEASUuEi2RX+BUP4UdsLD6IDDugTzMYjVUQ6Ps3TAtt2YtpllqwESTP7la3zKby8+Sc92Q6Kefd7+v0NLSXCOkb65t5jQIXaQ3X7iilLeeeLNwFPclj+EoIS4fUw/Kh4OBf6Bh4dEJMhBoIieKvCvZzUAM6b7syiYN6UYcpPftUHtwQm5JtGRTTIzcjECpzlQ0QQvqiogRWBD0zge+WRPv/8Qj/6M4sXlih0hDu9w3sxdRa+0Xwbb5hwH/O0lFABN+UQDD2q9bBKFpky6b+OS1gBttQDfp6izh9VLbCF0EuFlnaLQjXPoNlMLZKgQQ3+VNjFcE04BHU/gc189bz/QmzlTJ/RpZdp5OuDgSF/gKb5xAQEZOcy/ZY7u+u7UCgMk4dM+Hw6k5otiTAyRPs9XJ6ydzaWsZgFNSFEp42Dh/h3+hHoGvCsfeA6tdmBaT8Grs21RztFFonzetJoOGdMnYJk9Wcx5OY4J5hg1eKnqVn7pcxksuZqmEzdzoScNYrw6F1R7Rl+yJzyNnmEkwFx3FLSHbzK+jDV0g8QTO5b2hVsPKVvxeUcPdyKYuSNKHEqoiGPRyiPHKRPAQICzkq6qDLHEFNec04zUq8Z5AgEcbXMBMHF10s1hKmjlMeFX6D4mGcWFd1N07Zo8rZYPZeWmDwmYIJOb3aHFurq8Jn+U4fHffvFW9gt8wbuHqOz8gE5tuBsKqbVIGYL4mW+ghLcvD5IuJ+lAxR2L0GqKq+rXbvdufJYcI4u5sFNk1KTXMb5aEvY9Jfca71ZRm1L92JDnIJ4Nletv4bxSXgC+/E4jrRRpBGW0NhGJXR0Lw1Rv6fV5CiXYj/8iLeo7wbXO5V95PLw1SY+Z+pJO7teZGKOlEWypWjlIJIOq4jfTgbRVVt7Du1Xpu2pIX/j58DOmvao6HXgI8q5TLUsHtkUOUEaNkcqm5NNg8DmwcoQFYmT+9obREu1ct0RnVPEsHWwyCB8CE73FaEwHDJxY3CqabHE4r6Sf3pcQPHsKZBbT40QVqTCJrkIXlP8sch+TmLGVpMf8qksJGUNNXfZcQAAUvvcuTwcnYTnSw7gxfLMGjpzTTKwiatf+kIlNt67lhgFPZvVk9hgMav+hrPIyAwmqMC9HcRDA3EF/KqUhM8jGBMUvt9JAwVbvaNsFJHK1+t1nTXq93ckmGrT0vPsYEAMtmjkoDLClcusiCALtDga5uQVGBdgcT+ibROUplOxC4BDoMR4no6udIbS8/Sf+Re6RNSmtPKGDGgc1AmBiiXFo5M7yNPzaGWzqMxM/qPSFOeMgU6keYTwRE9gmm0SuWE4M1eCy6zBY7OiAKJKhgh79AQ/kEK+d/QVf0X1PabjI3JLOnWnOD6RFz6f5ok5MLJhaVuPbXKa0FmNq8J5wHPSVCHaIvyesuc4KJ1RODn2fW6lFKMFFzYiNsRF4Sy0Rbkn0lSiKML0x0gMoTpMv2anql7Hmg3b4UNjaj6KpbSQUDxcst49YILqilxXRHdw4Pnk3gALcle0wh88EEjpsRlywJBzK6S60/Cklon1DBVJWZhs+TIlLzURoIRv1SHcQFdy1zABJktdvqcgww1ZY8/g/k7+9jcEkku9eWOv34PXq/Zm02WmNc56PtfXnlZ1WjPBaK0SpoAE1CrGVk5SR1OFOU7LSgEkfKF7dN7+SNMVgmsvgInQQZgrFPZ4hUM6U+aGk7TUoKQBJ0BtpG8BIsL/K16zMlla3Xf0O3GE7KcpetxQix2/m6Dpi/8uYbOKchNy7U5QIKjiKEf68F3Q7zys2jcXdAOJIjlElTX5iYelk+XQLP+Bm3PM4tpqSgeKCtg3DA4ha+yNe37KRFVE5nMN7JavDk+k67fBdChbME94t2lvxOFYVUmDCR5uXP1733cUvvLktxRvA3EdC84H1dYcWHhpp43Udy6s2N5OtY7pSbDmZpdit6t587+mAs/GO/fIdHO6ePhzDNkjPQlWujb3+QqUSNNsXqWX0oG6bWqLTDc06Ali0r1cJTGRC6X06Lly6Hk9AbPQ/zCJgDE219ijytS2g+Ov8XmHkdFgYVdFfNhS+6FRFDfU0ZjRy37iTZuAuivOMen+mdV42f5v3qKGITYxaMb/+cekyKrjiQHEq52qzvb07AH8Trh1sjdMDOt4geuvq0QNUsE9kuPzW3ZLFDPkeyjmBkY5J83etbqxSxGSXJ5yXPjcU2lMRJ/PkJnI8uP8qeNEciIrKRkHg4YinvC9K6+Oe6V6bDNtX1Dh9uQlXIM2JQpRxubj1jxLNC9fEsJD3Cj1yhNZ1W48r5n4f/Tw4PB+eUhqw+PwjnkD+ztHdLtdC98C/arK+MISuVp6sclJEKevTyIXBBVlzuB0G8gdU5zyT3EtNLNoSTBYAer1zpa5q+SedZt7svNyPv1Dr69gbfS8uE7Fo6H8lIsojUIQ2AF78ExDdqGn8PsDmwLVnzH5rFmQHtsc59CbUlLizGb0pdkb4CpBdtXqQ1pyp/ExG+YJYxLC2s9t0XbscaVfUuokm0MpwhaGMl2VwJuQVzQK84oWL3RJ5IBcc5E9lMJULFy3z2yOA8hOzPQPeK5F94bEB0zPa3MjB7vrDwQTngZTYQsrV7HKjcFJdch6qqvueYDJzg8tQ+dUFh9C9NxHtPj8XrIGKtCF4oVXVBZsIpdrthKMaZn7i5vZyBBUY342e/ZDQ2+oo2i0X4HsXZy8AyixkNMpSyimXHv3Jgurg/fkZWyVqD5EiJOHDnPKe/dZ3+Af9ZpvfJnFf++PiZKKZP7YleQDm6syakmzig1zGOBL9+iwSH+iWdjkleWq0nv+z4ya9YH23WQEuEg+ozPDzXjIP31hSe8I2YVrh/g5N5whsUocORL7/VPbjdZMdsR6s8yQBWvf4nUgsB43GWHU2Gr+uNBsAGrySLcmMfjewS4P5yG2u8wfNUdymgcNjl7L7UbZZpTBRSuH9344dbZ15vGI5ghqHZ3mIBBx4SHmOIeyEK4fCbyhkHPrdADYrHUpjAEUdMYzEK5TZfqXKC4bilSLjVtdFGAm19JIYaItZdB4vMAKbxkIRUt59Fr4paAT91jwmgxhjmztgVvMNNET8c3ZVG3fpuJBJvxsdV0N7BdYSYzv0z+rRQeGrjgiSCfKqLyY5n35JDKflTiI/r0gM76VdqaK68Zt0/snckS1ydAcqgX2m+OL4uNN19jX3I7rFl2AQTDmqanpL+MtIN2g+bBGXUeFXGKZGVJUTzA/thMcUbmCqUGRid88GjxdI/yG+jb9GHDOACz4CxjSvCWBjJ4hHduKq3DWBevHrwJsqVxUtuOficMJ/WOoFLbVzY+nHKi8v4HhPNYZcnObPbYi8Pj4FGDkZrTqk4bYCd/0RwZHocSlGMpJodMXqGxdeg058ICaA8iduqtwexiXlrckDeuW3FU04vRIvh8DhyaYPM2Au9H4CAKb9EHMof6lZi+6TRo85DuQpk8ZCLlHhzo/ko4iJvImxUViJIqj7lAipUb6f20Nx/p0D1AnfslmX90+75f4VPCbNCorPbU4P7wM1hoXhDqMfjBgT4xf45VeORQdyqorr4sggMKakyf8T33uXSi8vjv4ITiBsoLmk+NDRuTKo/kaqjBpFg2jt3iZ9EiS2ENTnVThksO6QvJGW51U6dbao/eIDJpYOAVqnh29a4eOk+nnWu7OeRlHiFnhyXr7NzJPcZAFSWi1G+IAY06uApfKGPmoZ8D6n8zUswjLdhWewZUStAuXyJlsG6dbb2MaSgLbBHCZ8gFUcYQYxwquo8Z59KgIxuqbJQPhYNkZdkXvCg0voWUtNSACwUOgQN/5QoIZVyWpAL4QyE8SDKnQSa1dHPuENzhtkp4+GtAJR5xtDnH+Em+DmfTpRyaXjyj3WT379PFN7PtFJdnzTqlR/zXNdR6g2k3v6OL7d7erDxeVwmlXMy/WcCaxKtdfquYaDULj2AajMoE19asQqieu5xRxKZVv8IbTlMELHkFLFbtWO8J0MH5yj9GtpJ4/erO1+azJpsgpH5Dvv6tFkGjl7DMaQ39/NbROa9lQU0M4mGpRZbf6W9/zI56IsH1lpdF2jR0CO2z+by42JAreELd7AeSpRzRNkKqrI++eU/F+ZnZXQ4xNSoDTe9CjdtnVvYUh3s9EqcTe3gcb8DKvUW3I39IIB5QcU+iueicJ6DQuDE+aaw/nRkyxcHxZkHq2maASCe5rZstgMBNLt0je0vXiC8NFVUiByN69kayT0dP5EFVAdDwQCx5rg2e0jVo/ufrsXnpb7Cu1CGQxm3ssSIJy5+H7qQnn/UL5fEYhuBBAsMj5s5RwIIwXF3ulsAwcvnEHJWABDOV80dq9hk4HbrvMav7oFdU+3pBc+XNTg8He1yvp44d0xlUHpSVEeQe+DYllNG585ifCe73q/8nfeNAimqQi8eHuXXO1UbQQcuyL+3q2b3L7TDAjJLrsQEuj/fQf647+9+9fiKfv3Y88zYpnMBDIxC2iKRyQgl7V7ved3dXRb8PItDbZI8pwC3yzqXI4GNmApugeZPz1Ei9QTjo5FdEaihCB25ZEglxP6GEF6gW3alELDqj5Nfg5Nbk9pdPsh7J7bo+uX7KdECgXE+AUc4C5FvZxxXLs9DaKdg7lyE5KpdI7fzewQ+ZqzizWvdY/gyRGkoT68Fzhs9WHl7lCEro4vasLMpIRQRECeaTfG6JQYVQGp7ZPmbgWZfgxazPn4goc6ri4RXlu0ycowxBekYAUkasQWocEwMyB+2PHNS2uzu4iIRLTyRq2mNOSxVFG6nT7759wVY3lAJeM6il1xu/Dx3I1WbEu2snuGMTdfjqbAy8NdvqBfmR5OYiPF+RCz/6YXpV3TLLZp2IfdfcCdlFIRyY0ZnVOhC22ANFfekdmNx1YBtvF8c6eZXOmvKPFOHTL2YHjLCy1Vt2241BrcuctgTA02p8Afz6Atu+mKRwGm4FCqiQx54O7wxrbxyxRCveKKNCQFGGlsNbKfkjYn2cJTl04w54PN9mF0JyB3axgXr1+XpbqIbHpBJniX+I1QgtHPSGxq7NK5mH+6IxNZ816oBtJnlxHah284xSnaDPQbi2P4lGzTHPKJyNkumazNx/YYmls9mSPIKtFfpVglRxtUeBatSxJYkkb3hAtLqniEt1K9MqOTPZI+Cb2bUI2AP/NwGT/+hhwjP/+r0jqQr0KH4iPFB/mQGQH1+e0IQb+aCFtG5k9tJKKIYdF2cs7caRUBf2iJRYyqr14GYtON8zXoZl3GH71RIB3F08EuC8iq2X7ArV9z82nrThE5Uv9MO2j7oPMIWt9WDhafzXQOTNmt55fmUdcz/dBp1CIu/Hle06h9LNRadY3A8pWtlZlWoDoghuG73vcuLibv2yJuA/sOw9VZNOQI655XcHWCaq85JccKBKi5iSnDe+4VvDQDp96CES/mZacaa+bWASJE86Vb8VzIim1kdFgkyUW9vBDBFYfVWuTMx9atA6cUrCCRjypVhvx2rINT6PVxsUmhM1w36dO/bpB5nENFluLwgmzdH19iRh5OYTFgwCPFVjOqgLm5dpQWWbXQjKK/7Hdg9OH8zy/NFitkOLbCeLMW5uRaCI6qxSAz1K8V9AB50qw/jkBlZd2HWvt72r1xG7wqmAcIIZ9MniSYhy96tUWLvDj2JIIzD3vAeLcnLrHoMbFbtom4oPRR5tJUfnXMidHIbNtp9Z7WXFF49rq9MmerMY1TfBJPN1FKHqSRGyGawkbwFINF6w3+Aam1mN/gIC5P0Duhj5vfsK0rD8vqdjUnEVLXE3wi/P+0lzqil/AQv+aNNkcT0npED+z2wy8bw61VOREXH401Lqgbf76V3HYhuIDHXEbJcMRx/l0wH3htxlAGKBcZGLyIWGKR4rEyuLWquyVKjc20dOGUtsPWF3LfpvR7JdMabqljpobpsaxsJLrSw81fVmI2lXugQ+LN5sRZies4aNdQx7T1j4MDCTlvSARo6/gRDcUEqixlzcgI7aImGM+gzOfoHIcWkEfhCzZ7/UopMyDgmn6PBcGWEkuKYzaAfhUOh23LAGCmrZbr3vxcUeIm/dlJaFtI1oBrpumUtBoUBdMmW/oC4tRS9CexgNa/YlaIwVTiok5oB9Khw+cfd2Jdia8qSNQP2hIkwWdYvLzAqh+FECN3L1mtpHlVqPFH37mLeJ0ZVMyh76zyllhu/bkDXio81wzVn4gycJGLvex/g2GCkIT2nuF2ExjVvReNz91DvVcFM4eD9zy1kkbyKcnlcbCDtjpEh8M2IT4uzYzq6kC3zaqyzSyH+Eb1zpnyIkZWXh7KrlvJCXYhszSK3JC4qe2qYb69aGYQiNpJselFtdyM+DIF8YLP8EYsgFZacOfgDd8qA6hW5M26hfTpAL/dMsHef2hVb9ldPJBU4M8Fuh4mAMHjvHW7cDE4tn0TOJtQRMi43qvKqM6pF7D2XhowgIXIm7sUVwMfmjkbvqVW7rwUetOhKaBynA+jj1tmKAJOye+mz3j5R9fXBhajBPT9M3MzDrnKggxCnRY0MPJ6c0Z5zH7gQ/PTZ3AQxk6wgcLyTGHJaxRqa1feK2E1C3a/1/QVZwrrN3sfqLUaQWr7YKH4CNNk5g9zvXLrMlaaBIK33kiYhvNZBY/COhgLQpEjP4MTdbHmWluIW4bB7CGD2zCDHPOANivzNVFm/sF/Rys0ICj/fwy1Dl2be9nd7F7zdjfHgvBSR3h8i1DD1GHUBCEc/GsYLFmpRchQH9I7dGvDA91KQyo7wY6cTgSTRq2+xtXH3cPnTSy3IwHFNDzYNbmNUHIsSDob3oz2Mzap0Pu66n14E563PRvkViseJjVE8pJRhUdJA6wymiR8xarz7pX1kVXPxdPbHq7XQZ14MZ6fqHNxkxwjLcszfbZCImuVkHS+a/OldSWixAuAxZBsSBWFetQxnBBkZI8kkd+weE1hCh/X/AHgKoTgyq36D3pZ/ARg5dCbw2TP7BfxytRsc7gDUq727L5FVHFQIWB7THdbGOv2RuwpsYQ/o72kpqfhb1YL2O9RpYnwjGZ2/rZ6ooc9pwFu6mx3L8F4x3ZPiDxIHcO6pZviDeFwL2HPeZajsnlkUO9+KZSJgN8kVdpWPjEivep2VUZHFAqwSlSfy6oKVihQYHKlNp5LKtzBs63RdGlHv4FFXmX2MAG+k8BiFkO0NBOogkiL9nx6ggOSu585vLlth3YYf3nerhjsz2PTJbLSP3eXo3Psgm5u7vNx1C81mK2i/CcUfM7qvMUh8S0YiVL8b+MdOI1boT3PJkeQD7bPBdMXtMEn5kx7TkdjjYY8G2MDIGNRYQQKHVl5ialIULHombGYgLQAAp3h5f3soqUWOWct+NzQsG6xLfMBNzNP9r4FrZprC/dXkM3lJ4JceqVeTtz9weIdiFzIgxjXEHjTgNeJAn+k327bssE712WA9B26MJ+EFn6jb1sI0gYnLxgA1QOHRk1Mz9aTEcE+H/FMG5RG5yEmHuc7YVo59wKyZ90b1u/Rh9WzP9aiJqJae/jmC/A2JM4NW28/5fEfPzIhXadGqxQqGCCvJYjmVm6HPlqFQGCLwNvtyAJdRPnqnFQMYKN77R6FZxMTdEOjlU3tH9WMDwnf+StTiU6wLBj0d/ZcN8zgtT9UuKTrJRFFS152x+1q2GXXZhqINMNNhIqr0AbMaeouYdp7R718jXpxJ9o26cpu0Lnv4qlafLu4rsBva8jkY1u4U6MubAmWIEvH0B0OcjfNbAyvjFWROm+fcA3MihwrK3ycvW05Q3zyqJFLdhpIYmvsL/L71bp4gAHNhF+3UYW9MNOOBxLD2lpaKKPEhbnmKHgbwQVzkc71rF4GI+2KkVjs0D8/ag5jS4FlTywUJbQagB7/xuog7Qoj324gt6MVSmAHDfsP5IGws3P+loUwShh2rKnbnP1G/7v/MPRt/eUxTjO7bQ8I0ARHTdNZcGp70PZawbfeFSTjlenJdBhxLjvE3NUgr5cjZY77zAESccWTAFRns3eNNaZmApwrC0geuGOk/oCex7//Ksvfv12z2W3DkSCL1v+QI2fxJjcFP5Wt9wZ6v+67mwxaGfeVu1PwUH/p3to/pdYJI/4aQQbZLD/ztPkI2M4zvt4kNSgR7JGvBoBLWQSE6l0dkrQvd7sAZa72peGbDgeK0DMLTbYpGGmTQlvLu3Q4t6bmrcE4++sq16ticGks+udJseDKMZ00+enPLv+9gEcrDESDRQKb6JmgQJ/NK/n6C1Cb57pplqdtdaD+MRaxLNMTS87g9uASRPS8zve6hYLXTsyODiwbCcD2gIdvbwfB+9Jw/2fr5rUdlT+NkFiBhgN+qIjxYEjzyZL69UcDaNxX97Yl/EsEW9ZCr9wHj5B54LIENltSKt2SiNaEZggaG3K8j/kV90ZOh0t16J6kxmJR61p6V1J5hQvYnR93MwB2Y4giss0OvK8EVo89TuOD7i8eoK4xfM961wHriP0ln4IRsp6yTTgetS6KHSx1yPClmXrjgiywb8OMaLIb0L11oaLFjZ6ZTNXhH6C90EWXsrvCx7rJMETaAhpqO9HN2QrtgzJhWXDrmpyOONyLNfR7lLQdxKMc4vSxIE3TTkHOl+SUCDWHcoR+C24srZ3v0VzvvGlccEpuKkQyMh9ORBToa9zfwnHUcTyhrCVgGJL+z/fD+IuCFVXc5ybDLpDJjmMtt/l/kn+V/lJ6jIR3Nvt/fLAdhaS1vgPxJnpVT++AJkQBAhGE4gKadwv0t969Cz+nmJPyxelT/DV2mmwjYqti4veTp7paa3L/F1ua72ZfHfIL9yNtt7tZ4ZLPQZ4cGu7qIhvrJ0eUehg1HiJA4o5b6qVtw0t3spVnhGEW5SDEGHx7OQvM8rieeYKqY7qKIyKALz+QNjzRy5Al4PLPFPQS4VioVwPTnwYSCUZooojwhfZH1UA+W+PNv/G+l4J7+b0lMSDOT5ehZuNmoQ0gTFaHfHtUKaova71HNCrVpCwCA3ddD4GftLLpDZUGXq6eSqJgB/AO0lG0Zr/5FXoDZbHezKjOwDnp6DavYIjEoBf7pyndOESIUx1W5V2fM+CdaBadaefRcVbFqLVOGl3PWDYW6WF+HRDqRnpmxvUlAwlDU7V5xJ0/PztAxrqINnVG+Hr/q152dLhddOH7U5L4RbIjw7cpwMNpvtHyzMRHm9dp2M3q0XLOokI3cDu0qGeiWzRy0Q+KY5KX4kKwm3EG0KaLZoezkvPUE4fCEa8O/pYH7rBc5mLllrAk9zHAtSeFtBLFWn357ObSlMGhGH/MKYIotHbSILoEjKUHKOgL+dS0iVV04Y4U05h/7fYKtbqeeFHjIm4KhKTSX/Fq9CvSMj4LicVv6kRV40gMEf6DBSGih4g/4n/p0MG5JjcZXwPc9FJQKK9Qf1AnC0CCtjmVloJprxK1HhcbRSh8rxvA+nsNcmFS524ATCYhu49oahpQ6TqmcPMkDK3KjHlXg/xy9KPTWLDHQdiSdvwasN4eFSN58HI87Nwtt6bYSeb8AIaSrOFOsP56zFGECt7+Uz6lG7LuUAuZGQq6SRgKVaYnlNb3wbJbRR20qKXNCz2eSgBiJaKerI7j4upbvsKeIHgiEWEY97AmvR3Tz7VluK6amFwAwPEOEa1ny0NT5m12cANl6KaWO16wyB8iY9D3Nv8KN3Wb5jTpvImZeASY19+T061t0CsEeKkVHDg8c1YUUIvTppzi1KYSNmpCADZ5EmBkpL+jDJVikOWja5CByH0MhTxYvtz4XGGJ5P/0VoHVacmfGjMMdamW+4+vkSf5aEYXfIl02fmSugjancIAe2agYYTXeePKhalK7hsENHVq4JenVdrrXmbri9eyRtP9qsAlkEm6lkerWLN/exfuapZ//wGGivi8K9vwT0IqAZqhlv7q4GZ9J7TJjUCXSN9tATVfAuNECE8pf+FlIbMjf2chZ8rZN6B8iK7Z36xzvp+protF4kbEl7e+Rgr/SqKoj7PZzd2vt5MAikGScydWdst3gcWcFiir24d41ONi7nsVOs9R5KTgviMSbCHp6kYwHLOj77FTxzxbwOo8CtHTst/feVyu4JT8B3IJW2dsi0cGvkRQlOF8F1m4wTXqMixxzrbVIdDvXozTGandw1Vw2muByz+LougxRslzTwy+eOReP+wQ6tsxeECayLbj9m0d16u4KU9ifTbRoejMd3KGVEBwaPv5giHnQzHKU4jtujxGKE5YUJeGb6xJo303hirkDZSNtKnk+eAuWazneCS4Vg5gYV6D611YdkIsezVaHYjH8S7id+oPGhfcxqG7WMR1T53IzFKIRyoyUBH7eKVWCTSMhqFjM5O6qbNLZab5je10qGK8J46yG9+Fwtdt1xHsorjjnEx6/UiutjlTj40Ld4DiKtpdJrMHe8mjc8XeALMd2c4gFxKqYMqMkuMuyXtq4lSLwFh9LpYzfa9tXVZkRcNbnQyNoWSfPzabWJHzO5VsB6GW/jF2kLOQKnqvm/btbKUwHI372F23zQPtAiSabiGtfj3vLCJEWouPLPgIVyb6YU4NaCzgz9dbQFoGlGbDRK8WBPfCBwK6v4VyF6TN2YBp8jkG7U4WR4KnzFNdK94ZfC7axckafbUk3DE5mwTIloHieizka9HD33NWCl7zRCG68vK2Zy2ELwSFL7KZBqiq5SBkxe4sXqG4DWcJ9NMANib8GXo1ns4V0wz0fK5CFOTl6G4TkFpuiQRXhdxqVchMyAyX4uwjXYZEXTicQWpGsGzp7i0eV7yU2byA59JPw+vB5iPrYqjlVOHFSWTvpnbS0MqiH1nXi/hZv+OT2WsCNnxRbkERnBTpa+Kc1oip3aMx7Cat3egR/T66Jxba0aboHkUZN8QO/baMc3IAnUk1xC1cALdg4cEReca0C979YACixJVp8d3XlXF2rwASGqH123FBk6rrePJTMc24qhQmeZYWY3lLnY1Ly1jyiKMA7p0N6XqZq7QZvMibIoXxKyvCNQSMz/qGmR+KMmQyCOgGidNIvEMapblKCxytJE5rK4BKEM6H9TfaomufilxsNHuAgQxULHGojTvV60YbLf6ogR6EgDZdHmXo+K+WXhmt8Qr25zpgJdjXykHVRil8vc5Qo1CqT/RFzQdYY/cGi2vYj6OKcdUuZnXTI2qHrcTCORDDsN5G7B93YKwQ3PwegGUUyALEde0rfv7hRqZw+UUCCjYkNOQi1A2iKoGC2kiLmfvDFEBEPoTlvpOAwz1+/Jcks2mFpqgh0iKUyvPXsOE7cyWC+niJyuCOirJblKlQBuPu7BMeX/ZOWaZoXQIR8cwh62pGLM1uidINeSnvrC1aC0FP+8ip1a7TW1ZyB0mrt68GDxQMtug0muNBfa1JiuJdTtDX0AbWcdm5kpXfcajO9z7wTKawG8YDEWybJI1Ifh2pUMszhMIT9re0MpRnt3y2E1TIKpbvu8FGo1xbAUZY1+AB/xSasOcrLmMTTRoxeBpkNdR7YsY+0bWAZHoyg2RAqwIvPZD3pjg1Eoyez2MdpZy2PFimsfE9PdgUAHxvbcFNSAs2vsodowZX53rS3XocN9oDStOldF3TbJ54PZm5KDQNdHnsaqyJ5C44BGiR3uveqHlRWbK55U40d0MkM1tuXfOdnl1Th7a3b/VnUmAWO8YKyvGMEqDOvNRUO1en1rnVaOMaRD+lWTHxm1HbQej8JxeS4Q4OAIiF5p//zyS/xxSPBLLA2OGoUCHv1I5G9/ACsykTRrgBhE/VyNkxS3EDoEJQYwm9PjglRLZl33AAyY5tk7emnJ3BzAAG82BBwKDjIOeL6MMaeTxqlB3AEcqknkDhtC8LCckVVb/hCOESqJn8jAhZihL6oHNr1WsF7C18bT8jrMcEMtUJDmQHmQS6EbQwCBYWKd4SNpgp/kNFfkUAY57iDlVtj1rhsf2Sml9igV9ICtTt5b4DE5EurAbwtDTLZWbv7JjvYwABkjtf/T7fTD27quJihF/LIVp4+FezQLoIgv3YuGVpZVj0qBVemtQ61bPXu+9K8U3Xd+QJGY8lefzw1RejqNryzJqc9DBdSautj1x3jwU5laq3S2OyF6/h8m15sBAk91EGgBWe1OYP2ou1o2xMlGsptQ1qeJvbK3jkj4b0gRjAfMm1+4tdaiTa1xED4DgliwpCbNiqOjcim2kVoY+FBZ/pOkmfXAg3qytNVp4Gdz/D4sbsyOEYAnjpI5hMhTKcP4W8XnuAy5dFLQEI3mqxZ3pJ/tpWxlBeM/zoPjnyW/yo7+XvHbIsSlUX8KCB+XccA0a8E1sP9wHGPIBWdZWV5c784DHZKt98XkX+3GawJcGZWW+fopN9ZZK7IsRB7bsXJoYSwCVU6KwrJnR0r90A2KNOekl/8twDjUw/EvCSFTp4rrSE4QwwzMTD/YVbC33FG8XsOaBIpJZk0U2e8nGfvehPa0DojRDUSaAyjnj27xuAhrONNxyDmgA/JyafvFdZ2lINJrK+mrpN0MREoczypkJShvAiTw9FbBzaY0k3D+CeLqCAqQuZA5V51dVrigIUDZ3if49i3UvCuXIGU3vbURO17c5gK41e9qVEFMbXhSDTESlFurD31g8ukYsv6Ep/0IoFwKuD/I/OEdkmKR5fqR9QqxO12HUXh9hqQF7uyH8AWmOWHPsqxsJd5Yc+YfFHLrCpW+u/EHzzhFQMOmMBdvUcnmQBE2MM5gQM/upBoAQy6rIAaq1hfSHk1JZ/buPXJsVgD7plxrZ62BkXIUp3Np18Q0zG7XISKIov4E2v4UOkjjJgvmi+1gSY6umTwV1DRqB2VGCLcYjnxHIAdl0V3yr1LjHiiHUtsN/jvdDP45uEgh8e5v/mJJnoJbi5SPhzDxS0r8o8ufv9oQZZ6ZPFAGw4halla3BJNC/IIWfJunQ6js8AhaDYUIJXzlYYbyeyZruALmy2FhAPzrr5Tq8TgJCJOAckuAgJyJWI9XqtctWfsGcGH7spAf+H1bDyMv4mpSPMUToTfAnFAgplKYWIhS1+OYZp92k82Ysl1k7ZltH7jufz8+rXz/2zHOSpJDwVjljy48dTYhBaXeJDZ2bfKec61SSWe/4cyTBaaJCFZZbFnCUpEOFDalWRJ8z3Y+Dr66q+C3LmD11Lb8DxX2oRoGO/UtuwL3KHaJvsf72Ixxy4/J9Vug2jdwYIDx07ldTe2ke5POh+13oEaw4/co900BwSmrnOqW67CnlkGdEP1lZrJcuqv3gp4rEaNudpTcqUiluXrW9c3EAe1mpoguwdESHAH+gjptc+ShaqqkfyLhMCh/mbQmvvy/wUKIKU2njnM9yloudRvKZmb5thHoittuH+W2pbDyijnhUBZh5UV48IrxnUBf6KFp3uPtnC4tEYPnrbCczRlohCL1AZDyx+GBmjU1OiJUrku4CjCFD3oqVQBmU8T/bL72ZImbW3MQfEQUz885lH0RQp/hZLLAUM7kgaULuf9O5bgh7YZuFQaeY6mD4BAUiPgWnwh/5LrML+st5Yxb6k8xCNFnWHxOD9f2w0F9jE5ccf+eXWwUGMDcnsWXvsO8z8mOV/tGuRDJw1x1T2RGr0MGovPYe11lWHu74O3UGwKMOegRpSbcuzRECqNxLgoj9bz1dqa9gWWT1suO2HcwuvUpwr9fTxK1Fkn9XIW2RagXnwiAOh2U58dH+CPjqx0nSCm/2TO9sTM8PdovITfGjOfc2AkfqgAIvkF8bWDpg9YBAe+mJvli8RgAlSOwxtsTXOzT1ljNIyTb11hPStiqaVD7j6By8ZEwKtWlaHWuj5zSthRz7icnh0I1UhkDRczxsANJ5roIurd8SBMQ6Si9Pc5Kysq0EhxahHICvRHSpvdYlyXiPCY9kYkE0LQT00pxsiHWL4ZtJavexu96JOVgpkmtkOjBowJmyStt+g/QBspktf2n+RHKubtPpdjVn+t+ci2DTyCbs5qVItq/0XupZ4SqSbmBW/OoyEfIHkhkMMotLmkmc4HLOy3BanF+Hgbv5gycUHHLpMRNSyXTffljyICab4hIjrLD0/UmErH/P+/2sh7veiFzUhQjPTtZToKmdYqr2fHe7T9nIbZtbq5ck7clmIavv1ZaLqnnCLSGPT0GnP7P1c52K0W9dNP1BOEQ/Ws07y0WWeK8g13LuY/fEDV8nB8eK+k+/8sfg3C60UcMwT2TzUnDX3tMIqVi1oYPryWPQ+cy3W+TCWWZl6CK3FVJP4VOCDRe/hCotSSNBo8h2vuXK0QM2NtePdK3PqbzAEijWtlxYrvwYZ32ndZD65JT9rcEFAX6cJU9/KQZNqdq5+lWV22wXG+uZV2SVYDzG4mrsLA+orNRIOK0B+vcNTuZ3a5xdOHrTtan2PYcOy1kuSyS9IHGavJsU1lhkjc5xRnm0phQwe5awLCDIOOxcyrm3V9FITMywagCF0LytXk5mFy8nSWjWaNtV6GIN0eh5fygC0uatEQz5DzSW946d8pPaAaf2l+p8+srlaK8WzSUgLTmYTKFAOlgdab1kRdtxBLPTGWsto0TL4LDq0FiDRhbuYcEsUl3OEElgR4VbnNHW6EGD7cb+SeHACz6WWa1y22UI2KtP2URrEOyvg/xXQl4m103JicnWP0ZrJNXWMwxmMNUzvuYIfbmA4GSiOvRT5WmszdZzS+itIjMLAVq1n7mL5jZ53f4hrACZYKtfhsCOgZqHpj5jJLOSF4ClLfP4+VJpbQv6+5uh2BhV4VYx7o++Aa87WWjPbqppO4oO2I2OWc5Frb1j97ankDeD3K7MMnfchuYPB2BwIFACwsCTsBztD8jt6omrtpt+LazR6BY5d1Vg1xjVwU280sI6vyfaM7RqIFmQPCP0MNHfhwfMeSxDtUxFU26V+lWwqLB4KvSqNWF/2mw6ZblxMFnRkAJd8SdcZ0vHHvz7XzyMsGdrLWE9xXW2E4q/DfxjI3kMCxnvVER7FTwin0eLYuCAlwcQXyOrfErL5MI8ywP0gI/cpl/4t/7orEg+aWGqt+jt47Tm8wimaqe+hjZ2+rclFqYCXc5r5o9UpW78c5EY7qPcKzsKnPda44NXhzXA8NrwZ5ZzB0V3enIBuG29Ue1KWHmblLZ0FxQaUwUwsbtPSpMauWgAt86iVbswLc9m1gbWIeM2F3cnwktooPJknTtJlZFaw0YVoWpaLPkTxb1MbSqF7T4iK7XflcTTvUNprBnyUbIPECRLpoiAk6qL+pV1x1f5dSmK9F+F0U7RqTgQL03jVrArK9XNYvdCdwalYJWbNbK2dFO8+61j/EWactsZUZryM6C20b9Vh/zEUdq5BNN4C65UBYfVAoHB6b9vjWPf5KtJwcUuxf65sRbsKs5GghGfEY5yoI3z29YEJyF8Z6gBRoUr+fQcxfMawUy4LcDulxL+cumbbhh6800U7WIzEtSC0dcVQAmPGGIW+B8ICEf2hhlQ+wcJYSxYGdZWIAc4LzVlgLy8GD5BCmE7eMOwgL9oJuIYIKrXcMHhxq0c4MUTHlOAtN2fgwUegoEsLYlUNxp0/VAlj8RPLa4ReknkXhJGXNlkkOAXIR7/EbzbaggtOEMhsmRO77QeGoeDW8jTIK/9YOMnybgUT0y6S669oeKKTeb29v6vrcWOu8DC1VzXzwuB1eSZEbAIWE8Tb5DXY/NPL0GUyzNz5sfZ72bQApps5K+sUUuAGDvv/d3OiGHu/Yvdy+n5qP4QEqRnoKCrCc7r/u4Li61rH9qEgoVAEvCHKg5DE2YSsP8O6rtmacl92YXXYsaoqpmlP2A2gZQUC8KaYCOQenvTcn4Qz7NVIA73BQrtFZcDdXonwUgj6e7qOTPenv40iJ2NUfKBQZDGnwSGrG7PUmIElWtYde1bdu4QntubjdDgLIqroMBNi+34y2xaNSvAtPsqYd80OIxjbx7zlxFrbKfrf6D/Fcny/zpeOILHfSB7NBjwhGHLlPb4+xQFe4QwZe9YaqDUqIpxYkrfhHQAshEAeIZYPjGoMHpgUzLf77EHVAEDSliMupJlDmmgSWgOd9KALnNpfs81x0pa84RxqDVYDGealxV89YdHGNiwtojTgZmlimFRE3rsgrs6jsoJSiVTe2nal0jkwXEsEwKKhQuyp5z/ZMUM8hm0PxV/vGUjkaQFEtAu/0J3+IUEMNj7vEHwh9YDEAoj/eTwN838USExBI33t8oORHcUw1Nv1X4vOtopOOS8IJp0zVRWJ7JCssL5ravZkJPEqlKuhJrKNwTt/9fCND/KDvKHDfvoZAkK9qTU8MZwveuMW309QedBFTw2i7SUUkc3lel0RPWyycYOCsHv4SukXMHwi4zSPiz6EFv4Tn2Hx+lCErTRnKJEYpNeCSpA1ZMqLnQvaMxVCJYDexAX1K1PDIa8tSbhzebZxVatyZzRKAPbbz7w6RjehbsmOWRdQv5KOvO0qmROQWkH68+DmjEIAxrMhfp6gKEFGqXjQ5D6mfsJGDEmtf5p3ZDrbhhseXPkpoSOZWdeg3SNz6YasFhsuLsolcYm18ld2NA+agogTKEUhZI8kymmnsIYh4B1D8W+g/PYIeMITi3cjU5G5/sv6ebyc0x5pzmVCOvTeNda13706YYg/16HHICNRz8IyJj7ltWYYYZMVTkbB2V8GJnpvshCWfyc6n4cR9vxO4LFXE3m1BaseJLDPt9otMtDwGa+MGdgZod9SsnkAUj0xCE3n+KUWEdajfGSajPfstSLoHalSopPshx5uTXqYsE7TWcX883OaVNhHnOM/BTzZz8HQispMoHdHtcRp35l0fKREHl5k5OnvseJ/DpUo+PscQyCgY07lE3MspLm5Ter9orydtI+9BVl8TeQGqobxJn9A8/qbwQSG9vregdQBGpCTDXUvnxVMsUbXHqnRHRlHzPIo1f3h9vnBxjJtbvgNWK25vAAb84iFZUIJJ33Wg1iYcGYoAzKm5876WcDSKF2zpW5SjB1SNboMNIE32+h53TiiHr751qd7hitipS2rcOt8aU/UXOMIMxg2xxpB5YAgte3CFbwICh9w/rE1G68dV9OXJNBVxjXb4aTSIKBKpSD68tlU1aLMAdwydW+zE/qAxOjPKMR6iavVxDa6J9xZ8GvcChcBdq3Wivrz00GjBt8Tp+V4o+Bk6ktrlXxJwr0ok3RqQ8m9DcIW02Ka7NAScXen7lSGmIETBBNFzKvPSZ+1sQi+AOHcfgeLTzDo1FcqMOupikclVYdNgzAEGYx87AcduM6W5DGAdHLjUeYnNLnVfRR3KmY+tnWmMdu1qhCchbzYaLEs3DdPeGaaH/8reCZ9WefoZIRLco2/HeOtoEHZpRyhBYRc3A7aIrmZZg50UmoZfS6upvy0wnG1Cb7xA7vMFQWgbJGAgzb2/Jr/6TdlfR+rl/UkG901D+kU5I8LWNVp0ezAYgSRVbZOfvoYbnfYl/XwuVLttZ1Ho37HhpEUS1IVDEFI6VGp27d8pF8GwCkJK/a4gOTJ5nVZEOw+WPx2VyHTYCuJ/E+erF+dPI00oeIyfF1Tgi5+E5USsBtt+verSKa0/VPNQ96IX3CazGjPo/JuQmx6fQHtlRdE/WY3HjaibIbnwWHq+pCPyZf7yawqc80oviQ89M41jDRPMDI+FNShA0GdNp+lHqNFayxFyMmzbC0Wj8o75sdsbHcauO61C65QFzM+xjjTg0tgJbCS/rkO1BL0Wu7x2sS/DozlnbYpk8EpXg9pPQWmbriy2mRa+YaMz68TH0oCO3v2FOmqq/06I562FNzt915dP+p9fNxf1ECJlboZyh6tEaCprnB+bvvdMsB3bBI0d3NKsELo+SDc6PAL0cTvD7wQnA7/97QwY3HHx7NIqgYnhPfNqgentOU3sbPUM1OIepp//E9aOavuf3qRS4sQVOEQu0s6mmDTfUtIh2Woems5auU2FgZU5U9jkhAbuWSsBgsWW0YFaBgt3WyGvPRfjqsiXTw+LusN5XobnGv+YUDjcX0Z99OhFzIlP6RQdde+O4ihZM+Bw0UfEn/rL6aptmoEtfqOEOexFtIJ8eCWJbjot09itRGFfIzofWngRsMUmGD7DuyrbXcvxQrHCH6K5az1wsgY0fKbcvD+JzY7TFVG6GLMXhCsYxopBevEmZxbCKjz9DfxgN9oCz/hfjzXya0LHZ/O4BWEdr3YL79ty2cKjd7nf4fpzIppNjX+/pXEZdhyHweROrH417eRGNu+GRLjnbbRdC195uJwJ3N3M6apY0LKp1kAPCVr5knrerGXDxAoqy3mPwPA7mZQ58BA65VyrmnIjQNeG6IKjPHQ3Grc/p5P4/PLZoFQ37IloB7vkpT4uZPp4XB/FjU1076GWm+J6p/K22NrrBtDmHsaQCO3G2oOlB2pNk8m0OVSRTTCLmWTMmrf+XefXmsAwUGfaYQf52d7Zz/GOMuzBhnx4Rtggr5+b/Ddeqv7sTGQ7HTDkq6bQeVyhqInLQYLRV7SejrD1STe7z9ZWx1lC6Zf3pXcMEiMsifu4KIs7rphRHjikJlr7w6HfBWz+JmQMzgLQjIxM0liSSXSN2RBZU0Vski6KWLpl14BJ6XKGhobWMsQgXBR78Zz6NvPrr56FvGk8aL9w04rGflM7I2tHQw2ehDKN8AdbCiJsKH2zm5+52VD9PhP7vDHyX+wGrvr4lJUdClWFwM0SfnWU2efoDnSKjuzJQ4r6yZCo2DxQ0kLdjTV1d+RHhyAUOJ85K9IqQoSRWZwnGV0hVB1kOpwjqWKM31l+qRIHneX3Wi6gKhbc+LUhPwWcK/TRWFM1g9QJv87FRyFVAZLt5qk9/gGXHawDG6rPuzmn8n6b9qXWoswd/Ysb12qY5KyMHMlmfnA8Wj1rNztau/3QyuSMJoIONqROL8zg6uugmqNO82rQvb6diBwttO76r0XOvGUWp0jim+FKrasi/kK2crEoZBk2zP+ZmjLu+wbMqHfBcY5sf9MKXI41GdiwdXQAkXvytStMq8yoiHfyN/b/bTrf7Pca+OMbuRpOcCHsTo9XBxMTXvr4jH6rdTIMXA3uckaKzVrQBDWqGvTHwTiBCuB1xDRsCetImVhCmfQMZbJCObe/bQs20t5t2L9W8ANQYb0EpzZfu7q4XBGKNfiQJnupVXhjHBNHXrN/9iA79t/gm20lMiMSYFw+nxV8uOf7JjkvvFjOX01Jq2YN0Km/T7+zV67lu2mixd467J+Y/PQyRGJmQDQx5uCTyj+yBfFd2yi/NdnYnkX5OLep/MGDDkhYvBg+/SfLNcf4YR8o2UEnMGEaJBPNaSAxbR85d9kgJuFqV9k6Syt2wDmJGpNkDDLmylpApzpxA2KErLYg6k6nNUfX9DImdWCJd3wex19V1NDSeYR3pVLZi9z+vkWgzfK5xwT9l3JkRpSY/LTgK8dRXewse3TAHdV4DGgIOk1Q46cq1i6ySyxxMaARQK+I/B43JiOJSJnh6k5DKQ08S3HmGbVf818i9sgxIiRRUCeqz5JZ4DZqC7wayjy6GPdajBhyNS8wzJcIL3sWQsYzU4ePPEtXuLwdF/x7y7GY+/LitsC5Q2eC4QVJkiGdzBGISmWvP44/S3zsR0TMuU8oAPUBjOZGSxVrygFa+FM0AFO8Y6ZhDwRrqwXrgFnQaCwK6Vy2Q+zwp0q5Vljtoj5Ti7ljqT1x2AAAAA==","roughness":"UklGRpwuAABXRUJQVlA4IJAuAABwsAGdASoAAgACPm0ukUYmJSGhLTUtcMANiWlnEf/Yb/zDC//6T/137PwRcQppw/hHp+g88otmNodOYIa44hHKu1n9S/8HiReR/3f/edEB3BHNP7z+sfwAfz7+n/8z2xsxT/w9O3NRfq709/UH/e9hmnm4N/RP/n5pfn/+z+7He7/kf///V9/yz2zKP+vZnmjv/3qTYd/+/Wv9RNOtX/WtvPh/shCKbdtC2vRQOAXzCJsyo771KFoU2pIdu5Gg6pm/vX3ZLp1/y5z7lK1zcbHg/u92x7b0dw1ZlO9KriMrjDu0MDTjT5PNlHA71cXq0Xgjf/h8/MW6kh7z66PHoh88BE6OjxtfjDlm5ZCm30cmPWG13WJbAy27VXwGLsWEvAur3f9wjRLKkCyP6oG7w2/9rbVhoCNpLR/3gAquWw+0eQH5pa7IO+d63K3hW1AIqNDHMzLLCHoXYrNpPlHVeObvERC7HVuB3c+cRGTmfQbrK/23NBcWibYxPpNGSDL5gTv1VDqTu2b6XEsCuz8AtL14ZmeZEIypW2RceGceLY+wccxu60zDuRlBT5bVudeMZme49sR7CpJKCPQHu2QyWktXBHdsQEb7BFogw3xT41o2ENG8Ow1sb9Im0APGkY6eMEi8mM/S7Pzls0GSYiVRsPsqVU8IJWL37DXP2GljnooKiOnpbGGaSTTmErtKBJ5dJVpwNg2XyMlBgLPBaazXYFU6S4Qic6bDPEZlYv/oFvDwH+x1rCr01R1ikmZ+euw8dpFvc165xzMWmC1vYEPfQ5+nvl0w4XIuOWdim75Fy99eGF1JxH7DY1t3ht7mXh5J6JHDQn74lEFSGYRZZ9PFOD3WhFgZTmfLbpggLdmXjlYWyGumqEKFwgtG+H4+55vLVXmSchRYWQ4Rl4dOg95fBklDw/Q7UJlQKdaU7sJu9+jJFeoHbkhHRHVgaIrJoZyIMnDFCMSrWyMYrkXmg5rY45lZabe/7KuRFDZT8qWCqhHcxv3n6DOBVY87dHNp9rc2uQIEfwrzO2HMAkNA3bradA1PJqqEmZV65opPGp8EYvHQaT2rB6agyZZ64L09J0OiHF47EDXTCXwznTxtJ9pLBKCzDidVUDveHShYT/Qt/+h2krH8qakPlSP0u1dGKRStJAvJoQ3qCAlSPevRTAwHrvFP3mU8L0/u3AWI5G6s+9KZzKo7CPkB38KXvxKo8ubYTg28Pr1VcaMoZ704SNLtcxE6K6MxRIDad+FNpGhZx8FTjbM2IQs2CtH8bwdCZRnp6LajaXmhLzOg+B5OMrZUAAFVfGL8+hTVBtbtmdIIgGcJh6DTZt7ko6JICcp3BdPE77VTeS+soxVblvvyD3ZyNRCUHDF3djvvEESPJ+FVzOskIYA4XgvoWy7a2O8Ur5CHDzVciVb8dwrAcXVP/8LfoNQbRf+onHQYhgTwwci0YMGk1Y97ODtlxFZLOaJzSvdeRX0poITIWq4WOnfbQ6ldBL5NcosC0kN9kY/fs3TMeQIUsd7KYZa+ZB481AQzvv9lfflpKxGTSnCRRiGxM4rT0N4e8oaVytwDPpVpukDNk/afCCF8S3mSwW1HEBaFgejUpD3sCaiSWA4p/yZsXkYZ9xWqj0gV9gN9AqCeWuOsF/gpm9jqeXgETltXKWKvv2lpF0X6Zu5Bp2xXqxKL6JviRFIdwLYlUhO0ciFDoAMBdkr2NHApxx4oxpzGVJYhZuMj8JyZq9GRV05kCO1r142vNEHXSZ/tfFerRdCVzlfydXveEEBj6mO8UrWVQHiVdpXFlhFgsN26XZalojF7mNxmPl3HhYCkVQHDKSvJT3qEV99/Qlwhox3L2URcJXlEtMk5iFkMQNSYsILBR/DV3HyJ5DBhpYDsFpYjRFf/P5cuJXjbd3hBnu2TmiIPBN69v5GmSDp6JGop5ZYhtw7befDtH5MwacRPLEJJTbwpduhh/uaOYmYHxJYeHqeigV0gvsBV3OhiDF+BBZcNBFPAOe89g96uKflUTi7TfS+QMTWYUkkAYlVN9B83CnIPpn1vq9quYM7o+W2CtJ9ZmrcKHrtThemDMt7Zuj3VqQmABba5fYtSXIToCab4+ex1mB9fh2dEwmAKl9J5puXH0dXSSQ/cvx8mltoJIsGM3tGwoNnl64KdixS+4+tWdOmA9RBkArQ6Kap7YNEVJTRq2Z2b1vmIgzDwCC3Rk3NxVVXFBhUMH2YnGRJxbcteehgtmKz0xiw+Iaj9krBZM7Lzyr+fQkgZVFFK6vmk3pgIm8DBh8sSNk3Kfoj8fiwj7vQq2DW9vq8rEWgoLhkTZLShbbnLFEavp/Ab7jRK0VMEvr+0GvH9FGmUylb4sIjPExyEQupI8hctUnsnG486zHpwQ/h1OGYMhTC2PKURKnLYcI7t1SyQyryDnbMd9fa0izT3aUc7NdNkWtwm4td4zsoQwYjfFG/auEf4HDd/fOPvRZtDw54tuG+TtfeXHqJBa1m9kQRBTiIPrWoxNtwHYjMzXLfTRq2cqpFmg3T6/bdd73M1uoPrkIrPvP4DqHO8KM2K3pgSYHza4XXqaur6XSlKEVu6+MeYtNMi2l7ugiarCr+SsaDs/mgMtJjsvMikYMUb4H3u3j+GkITFe94Gx8QB5v06e6p2poil09BdLKzR1sy+KvjmYB3PUyThJcA/rof2j3m+dDh6i2/8iftoZvre/iYe9pLErZEhI+d0fPtO+Yw+DCe6teb4o3d4+rsI9clzio11WJAQfhjwZcigIMX+oS//DcSu9mj3zacLxzeMo2MbTS+1dGaXzdWtlpQU7cIEdRSY4r5iKFkeGRoyI3uoSbqjlT/Mx0tUXjcID1t1JkrbD9fDYdReTIoC/nQKMyywiNcpNNlNmyX9P4xc9K9tOuH3CuUz/HXXZhOP5dLyZh33hUC7F+vAFFBalxmK/PFJjDvYW9idoA2i21UW/MYTJYwS9AF4r2JS2PprVPUfXU3q4tabx/9odIHOT9TzZ23XA0RMvcs32GuLatRWxzqoHXp6JQ0eWCZMXpWIo/Mb15zk3jnRMAX5GfgA789u7BIh5CL4CC4v4qr/4qpCVqqlaiJsdKPInhtCqiFsEqCx3JLpN/xhVXA1r0+U9X8ML+E34lfGvWTEu05X14/HeGzq6Bj9+olZnyaIxjNbm2DXNHbEaMbWNAAlJn9oKQgy26hdqWOlxuFIeVvVPH6grXbhv3UCyAb+EwBI/VqVDhCukEYj0uRUoM+/PbZkI924zZ10rToz/gUQ4tVGGpxMiHjs9+AzKHbbbsKd5Rf8IJ0EFAvAsX7wDOeURa2Dvhf37tALdvaA01rCr+bHz78RNqJw6WtBDxSMVxbt+iPQ78l7RLpgi2YvJfR32d4fQtoW7kFblXBlMp+J4HUUlMNqyyR5RLQPgng68sZ7pObSSwGNxD+V/f/v49XXtaIp3vImkFQbtddFHB7ivGJRTEkmxF6LR2cNs6qzNZBViSXGO0wVsr9zZFiTK5nBlY+1dXBS53PTidSVr+W0hP0dbB+y0l1A2tcj5TLR/sCh6hwork/LmoL4lwSGj/pXtdw7E56c/1n1D+iPjN2JZ8xXQfN9bWX+OFwmfFfOZcHqfpxDQ31V4XtsE711rRp3SRqREaTyuPPqH+PJW4u146ClEcGYsg0cEf4ZAJ/F4mIFNEF5mMPYFTYeXt95cqNhP1dw83vbXacovd1dZN+1UOL/oHJLlrICYut8RV2YcawULEKCZoucY+qKvJ+JBjyqBdSIALj+E+nfqXRy3YORkjrr9FUE/CPIJmqElPmZLFzXjuh75nG7QLYahDAJnvqd/jhbehZsZvz03h5cC7OaIefCMH8jSVNzR8PxOSJCLF2Xb7m/qPJcFVAWE7rN1b/83MAW+cy8ji3rlpgMRuB12ZqNtX93ZwoNlWJ1OLwQiHjyUYUIlS/fGTH9nhSVPWkL61QRphl7PF/upnKwKoQ6aonWPG1EhlaO7SGQG/6LrsBiJ8uLcGMtO4sFoPaESMUUCiv8eKnQ43yH2yW18qjx+WOsvjmMqQDW5uNaxDUhgkkb+s8bDjmobctQ80SA+XgeM1AyVw7ArlZgcZHz3U93LEXOM3ITQGkuJLxPjac0DMotWJUDzB15VeoidxzGX8L5s0DIyCXkZp3mMOcppfeRxxFFlL2QeycCEuriE/V8j+vQdY3BJkgAriLsEdG3ZhI2n7b4KW2R+TYkHQcJ4uEBUBuH4VObWx5qWVUpFyy+3IrK+KcYM1bKfoPT2x9J/j7TzVmL1ym4/OzxxemMfyps+zwAD6g85toVbyo66+AjTTBPbxGlUqyWXVC9r5MP0Now5uoOJF8GSeTs+T8dD+3EoyYqN1GHYT/8iAIRB4jMXr67IrCuxRjkcZ83znTxlR3G/8DLyvXdVciP5rp4TFrDQcHTgdcG5W9nOggnCmr2oozUfnFZBiJdcatN0WKXgJAtljtFaKOgtLX7lANn9FxAYzmR8NIXw0dg2zGZzRu+FAOh7qf4AwF7WM4Fd2oILPG9cE/FlMVdYKdwaKkLyMzxxL44UxlOth6Bw90b38k2gKglxRrJSwIiSGIAvuqHPIYLBx3XWApj6+efp/WODLNrJKe2JD51ns9Zi3APCQAA/soNMaPON9he/voDiksb0h2v9MaB5oLT2yQJdILT9rqodvRo3SqgnVhExIIIG6LVXKFpuTEirIJjJPpo2syvb5Qre30AxgNHxRFGFYD8MgAL58Pw04G7AMvVg1dSvjHL0NYxF5Zfwjz3Qy8nfd+erGRqbrjXqhDCfucwLV3/09uOi5IFPztUtB5sZCfK7Y4TDrkSEvFb3JiYONVBX1sifNTd25iEdZwDZlkugZkAid+XZyCJNHVDbZUE2h98OLpNJZmjtVdCBdJXCnsvMl7Pi0GafO8cW0boL1xregr4NLjMcD3Ksl3Ufcu3p6mLBlXDYU9N3ACpg9Geig5FCnq7TXZ1auxb9fNuWLi5ChPS6Zj48zmtLNaJ3/nGvsAXMxjQOqgOFazAnpowRn5XbEUqPOgYJ2bmoPAXNtn4WLtPuXMceXBedxXKDHBQXFSgfG+UTdrWja6gISOkDUXVD0rvyfZPaZR8RmFjOBAhzuKRZw7nnPcms9LVT6YU5f88v91Gd8Qpz2Wb9nKiQXwEqRoyXav1nzdIPU5RattaE9gLuNC1SeXXJOv2u3t8LUH6DjH+Q6ISwP05NHvfWP8PHXaXKgS9XKc9pldAbu2qrps6PBkT7DkY4S92PfNufZdlrfdv9KCvwcOS6fHLnD0naU8MQKXsTGcrm8aZOWKlRK3mbF9sbxd5yDsOFGKh0d40mUcCSnXQLUCP++NrLs1TKzLEeuyNU/95bBFKdaMMp+OVQbn2ZBQqRY2c6Tj2RTAsUwr7VAiOG92foBjn7yzgnESMfsOo9YOL9nm3qCibHlhzkTWq9R7S0AqF3sb8FF1N2uI5GPVvjbxxDcKsE8vGWyL0bxdBjktuAA9iCidAgtpjpOba9udTTFR0+fWYNphfxibrs1UQ+BZmKcHdFjNbwpmQ+qNrlPN1IuCDY/4JOF6LPNAg5YYJfv9qZTlgu9u/R+5ROxUFI7Dey3wrfHK3VVyG1rLV3apUw163hiU9XdSl8ZfFZSpSOh/AIjZVbRcyZu4TNpJOCQLjR0nNBskR55EXo+HOLUacR+YmHvT9PJ4DGKUI7R4P3HNKVwhGNuDuA1aZpheIjR479CGk3Uc5LiMMgPG/hiPU3hLRrY7YJwKPW60csFJ7mJkvqk70VHE8+luRHGl7YIyb/eAiWPp/956cpgqMI4ZCBpWm59QJNO1Bfkvj88nChnuhgjD4VXZHhyIR9ltggJt5V+dyZ71UeHv5b4b+sm2Ri+pF9d5VN9T9QXCv+YvItVCtFHwru1GbvbXSg2NSUcwwt5hm54HnvogxeNAlJtDcCFLOgGe38OWCWtL+UMpAXC+eG+eDt3C5YYS6w3rpLfGbL5aEd7X9aotM0Z4ELXIgPdvF0gaLGDPD5ot2kAbnoYf1Lvfp4AB/p5klzTNH5o4uRu9NSDQ/jcfWqSIsPp965X5cTGJ+5w2Kqm+p7YEfsOx9+D/ZJko4ATS37wahVSAPO6YAhd9ykqRB8QrCAsUGbW8gof2sA7LhgJMsoEogVRzxQl7b26U8UlMg8I0RHGEK4bDEOatP2Q0n5gvWOGQBpCFSgIyQ/AuK1MR7exeTfSkuhM8zVnKnz5FlwLshouRLldLx0xDf18MrhhrrLyiQkFWBErXlfH2bspyXxTi/FQU+5cLJ8XjrK4GWCx7XV4PmXkitII3ISYSaGX5mYJnLynPtL2Uoaj/lPJJ8bFgUQlSv3WxBrpINksLjHmEGF6GhGhKeRwRpIVLIq0jQg4CeMmodEyC3Wr8LZ95ytrN8Zrgl4URufMtsKAr0DSUS6wx4EI6yAGK5M++mQcJjR4ZMQFoUvYcvSMc16+jdfpL/q9+wiZzMKI/pyixnjJmY9GLWphGzCoZnXxkZOGmuJwus4O0Z53w9/gV8/h8dlAJPBmLY41tVpdnRZh8v1l2mtAtrDw0FDgDSo5cXCGaZMaXnuVLrMbdXzDlfieLClVAhimXbwJdmoAksXg15HbsKCKLsoQEsmkAEgiab+VijW06F6FdBPktZYiNwso1IxM1U7O+jYSuSNAZ51cqGzZLl4TSxqK6SgMFR6RNBmt/thnWIgD1jF+G0WOyOtXrwhCx/rhTKcnYkhx6GZeynmWb6iJ5vcFYMbid1Z4NpTWKKsp+hQN+XRGOKsd4CcwX3IWsiiaX4C2WTPlg6jeJAoIsT+TDQ+ECp2ZaeovMZGAwyoHf6lQB+aQR3tzixaX4rRNx6wq1D6YpWaX1w7Aij+rHrJ2Ex8WnqxLORkFssTMlJyf5qU7n6JT/CoaLKMQT8MxJx3Q/At/8zm6jxgPaON4OfPvuLOSyQYGlcEitUSl8yXiU/cGnIUdBJqq5pUbWrSN0lg1RYjSWYr0WWSkF9wnS0hpRIBW6QMa3dArbOjIJXayjJJtBXUdNHlg8lL1UwCNBL5e4ZF7sG0D214Ry4rz6Iiks+iyJvQUnOz3WL9xn5DhC7lWmhVfFU+5vTIYXwWzBEK94atgZck0ikV4z3zLRSgoH2ijMzesa8mZCGNgmmk0BDhw7goJJL6TVA1qJy8bSnSsp0bjRK6DdE7DAfd5pkpZnmW4StpnaWFqKar1yI33x/nJYqM4KpO/v3ZqbECqQF3/CHj3LhhB4JcXFL398m4Mi9ETb5jv9QKV1GD12Q0jVle3EyNPuWUvTISpjp3ILDt8v9WdS67EIYHJhBAnbc+6xQYoPeG5lRTNwpwv1C9UKw3ffkavonFaNXXprnA/nFmT1rUNL+CQXCCz/WuLXmB5qn4GZss/E8xEzho5DdT/kc1ELk+LEjeNHyr/gPCGG54l8z24nC2Nne8TEOu6Cow1mnnmvqlvtKutd03xlJ2P3a8jcX3c5+5LfF0euGxAH1nXUKbCpe0MaWpdRtnJJDWN0iU1zQ6+atkM3BcjR16PXd7vhC+jxsZjLyDcU1Nmsm+lNIiW/Aa++H8IDL4NZXy1K+m2tdzOatXGfpEfq5CPXne0Ea6typE/EjL7HxntXM+hQ4fUkRkU3m3JfXYNbMQgie4mK1FsJXPKqK7onTf+yZbl/Uw5iiHYW1REhKfdm/E7BB1HCpQkLehgVEBJxu3EkOOWwihgsHxAZSvfvqZO2kOuhwbNYh+XpwapD/VvG3dKVpFaNQdghz13jfjRvynTv0Is81gjJdHYLPe98V0jPjKW/irP+oCRZsw3bL+7vrng4U6wvhbZu143BtCi70MJsZdXDlMbBeO7mEQRs9weg/93OkKNo26uxD/2JEvfixvJQPEJMt7VBF+P09rrPUxqpVUDCFsBw7YBdCjbQKcETLU0rqPN8bwO4NOechRw/K8ax/F89/roFvvDi7od0UH9LMWQyq0D7OYGKDfndLoFv4nnsfjJtXXxEOXAmL54WcJzzo9JY9w9ZcSvSz8KiLvnIRsvfqVgd42vf1j6RLKN7/KgQwiHWHO6F5+oE+RN1hbTZcxa4IWBDx0jucoFI9g0pQ84hbqBeR9jMBLi5eq2BTeY8VMKt8eIgtZ8Ej/jCKlurAt8FRRrqlGnxasoxskNRGeNIEGGokxJMM7zthULVN05o626J5LyYKfEuNrTRBRC756vNwIn0XaSdrgcDq6v6hxEg2iia5q744NuuBdkJEStG57tY049XA+5v/H/+h9avFIIEcm95ukEqBSMq+CwpvFb58FsqwBXdedPYwsmxk76+u/oseWSBVl1HZ9KoyzJSfjeYs/XrT7qSFNJxSfWWF7qApCFkAZoYq6Olv1IXOyquodLuveQkyV1PKOTLuBSyEwXxAZDhX9PxVtPwLWCPEtGVFAcItcQ+NEHkg6XJEe/+TrY3KvPA99GfYLUWgY+ugNxyOa8F1ffAT450CDx9rw1j0qwK4Xhw3JoQ2hBcAw3rXGkWM3LG0k1r/w8ljfHjjeCsnxSiPtiOXUZ1TyYXIxZ3ENWnxPDNvCBNQaEcb9W13T2E9TanMU9iExxWfnLmJSoi8jaDDYXHrq/WDtpgh9Crh3Ky7gGZ/elqieHf9NOAIU8/81t0EN4H5bHgQIaSjE2by9mmSplRiAdAj9a8A1/1tSVdob+mYQIXE3INsf2EEFRqlHbkEJIlFozkCAOg+L1JjR95XGGu5l1iY+jZSWyckl3FTEHD1/wNzHQEimVUJQOQWlYRWPlQ0OlzIb1X+YYlFnbCraKvDGPrOiv+qHCxH8Zy167U3LrsuGlwu6XN2JOiptQGeCFHDxVz0B8ADIaIC4pBsPX6S3geGqG0kb8LeUZAAxHjmQ/kLkAByAE2+/u5HaKIBiYozN4Q/M5QYVNpGPYCdCa9sWQYyPf5G6fRjZLXvXfv8j0i0N5YYjlso8D10vNUzGF+7uPDYZKe0XM1ht7IYJAhOCIg4z4QLjL8ZHzkuyRAG1Gj/AXc9D+MkSzZMHIhVrEgqs+1GIee3BLRo6PDsoQmRjGuhPB53GdgcCj2o9KxsQ2xSrB45ow/2F3hQTt8EU2H6aiQKGOXRE06E9jHgRinD1WvFoz3erF5UibSMIp1HX9UkwPNiewB+CrNwxGqxnqsHuJFJGcK2VhB4idOkyM4EzVV9Yj7Le8BNLsP+zkXA0HEZ3705Bs+Pl1UJEib6V4ZrQQw6MR5JP6eclr/yhcfjldKv+9P9Ts4T5hEt83UhB8DQDqB70Uj9CRoDnIniS2rFnYw1OLzeF9jbsQ/t6R5+T6SABeQ31tSPZ4XyR2WmS6XHWBYBbFLtw6UeXfhY8PmLlL2jQe1PnoAYpETIltQHD2CaG/6u/L5ZVRMfKGw5g1oT0HPDnHyQR6F7TMhHSZPSXgErU4cb8CEJjfy9AWUmzz1htEBMnig6FKX4OEcYrdRDDMK6c3Y6PUlqBLZJ1rlOL/PGtIdXSz+7PSw10qIeAQ5KZqLhEm0kC14WToT+/tkvRZ7LNtynubXnvrQqF5530g2EO5bCzmjYbB2ORZ/zn26B4bSm/XuS6HYkpx+f0xWf4liNSfzBpuff5vtpO21XQqVA+62MHuzJBOG3Px1FubdN/tBa1a/0MInejiSY/9JEy/XisvfKFcwmr6XR1xzKOXasbkbrzC2yFfUMfnPNL7XFIEu8Vyz0zsxdobGbSDLjlTCDdWcNSU94KpkKI5Pp0EfMhFi8EJDCJQkyriIP4C78r4X9hoPWP+m3oy+s3Np5DT7YXm4oGPX0PEzLDFcRDEakiL21r4m0Zw2OhbWwvd3jbQH8Pr3qeYR1yDFTyqD3a7+MNPRbeKJIpvPxLnLWq2sQZchG43OZN9NUmko8FuWTbUWdsODJxdk6dzHWr/MxldxK3FJCf3qapHTkO3og6mMix0jcUPyGZ8RzqcS/IlQykRW7yZQpaKLoKvyROm6m9SNL55Fmn1FQ48wp/00IqpywihnhZfSGHxQSRmLSwmAPgGUXYTYeI/aMTIU2kBVEQMau3HNDaoYGXMFyUb5z+5uiUIRQ9OQaPRbQfAc91BD+GJbXGOjTioZ0FCXLAA6cK+daAaKJPXtHBz61lt700jWmNspqYznTlMXXqGQDGFG3ERMDYLseqRZwOA/JpRgADwGTb2htdUhsv1EmrkBIPShenLnxskbFUF0zYYEYAF9zEovtapDEjE+TTHoloHNLTCDL8OcMprVQpMWQb16dlHskL5HwZk1Rmk8fiWCsPb4l0zzB4SUSsUw1CHkwEU6Gq94jJcN5kt7RspAkav+oc3nFvmgBGRWFgLoiZGQ+ebWcCVJU5evE6e8s/Dskma6sAxFijpzt896reKSfk4AgjtXmm9en5TvS3RTT9ACejVJryP9qmNS5G3efSUEpJh2qg4xC9mWli+yDnyNc+bxPY05zTIthaDHQ0caFTLC4cGgveANe5XnzfXli6LFtQ9Thk/yiMLdU5UnSZGIMuSr2lp1jIpF3UVUO/a+j72XlZdmPygweTQRI36hDFWh2JpRTPFlELrvSALo/2Me4icBJEjBV/CuEN77BGa2hOmsZaywtEpjTU2GhBTP2V6MdGBG8xCX2cfooCpGP1dFvcJ76/XwrROEUtOJ2Xujpk1RfxuMVkcm98sT0+jy8HZV3wPbNmoT387gIKxsmnetRLC3nnSE8Tdpjdv91X3xpv6jhCPsWvYC06tpZQYq1r7hTydWVazltbAQWnq5VI1EgkannVxlsVSn4209IejkKaYLQL93l5CQU4uLyzOJz1MMXxxH072LepRSj6mjP7qI4N4A0n1W0ye14aaXtdWeLJRjxkEIrU3fSGeHHhMPUaprp/5y1CXwwHsNhbTs3AGD+vclRvz2z/ETwbVKSKsIvdJHN2zAnW3CoSStPRSD6xyol2Ky8MeByHJ2s6urq2IwJID42nseRSa6S8w++JJ63sGfM1iVWK4usj5kr1QC9XkDXe1is4vJ7inOPPV00gYn2bUxorVImRSE8JGF1lsJzmzZTaMg5IbU6DkaeuVLFs/kDEMsYH9TpPVkALd6C+QQyJo2DbGYpBguAP7TjT57H9sK5cSO0/ieMfLmCzIxv2Khg1dNo0t/vxsKGbFesL/uItWHvgPIdRJ5Yvma0ZRtK/iCpR5JlZN2BoMv/8nmz6AkavhO0WFtLbS/TZ8TE+yBw1Rk9+YwVy5lsyXdo3n81ZJ5ALBObuJx5AL1IomECpv2nLIof7pDHYXv5OZVjnqsiZVAtT2f50u0lxZNszqQLV4yZQTFDtssPCuKug10hDrtKqRbAPvsAvzkVk3xwtpHhXjvHpGf3AO6yxCp2dfJrnjbDCzdqv9sDS6UZNZJ0NuUdo+2XOOkmueSzkWKjzYq4RJxQNGHOl1lMD1cx8RBoP5JKEdjXXODKPujTNky0ee9HPF1aI95qMX7MtrW/Wg7ZJIgPk2qiqlAuNzPlbbVGJSNCHv03m/VGdsJuzvVSCtQ7GQcg2tTGa1SXIVNb3UuShlylAj1jql0dXlqRtjmh3L1YBebZ5dxe3927j6/CrsdMXuE/L8RmzSrMnav2k7lPC+5q2yIh8uIHPgPlFmGXj3Bx0tDf4czkqxZS5aUxDnLrFZu8GDxThWGtX6oFbnBgL76czdHvPaizG1c8eYd0OFw+Fw0zIqIayZX4hG7UWourFojcXgrFtxBu6seVr+uOXKTEDy2fOAw2/Rjgk+uQ4UHlvB41o/JAIUyhOBXxLax/9szsgFqFYuHC1K5L1wx997P9i0fuwQr2qNCK2S3b127Orv7DguwMmYRQ9rYqEGX3EyDD+UiSzNsUZn3UorkA4kPd4TfueVfyg6TjIyLpeDp8yFzIuZZ0FpMsyMhWqmcVqGUVB8ox+QbTDvJ31OJW2lzG1msmg5llS0z68FaZuBgzu3vjoNr2Gf6avKRWMiB1CZxPWsVUrTQef+5ZcJF9mKbPnQqTRbpcrBRnoR/fZPY4tudcQ+1gQ5QuFMpLa0QGC/nNHzMnJklOwj7gyv1c9XPGGRgKP8kuYzeOXId43V/8KzN7RQx42RQaOeMlPZIKCiXYWir/W4IS62J1cj2UOWm01fuqj+KoinjAsWCCxK0supUmjWpYnEjUnK+LstA8s2SmXzkEYiF70995B//rz90hYtFk4rIG73yBDbOA/cpLXgfEn80rsnS4YTVEjraTr9M69xLcyU9d3F8KM0UpFA5JPRbxJvazvJzvV78lWjNxIQEAvTwZXYz0CXT6KgdkGrkgUbvXjN9TDRIvvJGX/McrkZcx3affFWHfWv5Um2i+9fFbxADnFDbn0GpmkzGhOqrXkr3N8u7AnVYfXDwVehhtxoJHTK6euXigS1n6mIwv7bPt6pNcPtmTfwZ6HQrBjvtlLAU+3nd0oq3GqbBoKnJpKV3ex2MMoI25nr+ooxsx7YmdiSk+5dIYWYzYMflC3IqUNvnVGyPdtcXXX8X4Rm0dl6+/bQrQfDO5C4R28/Xw8ZPFZ/SPI3l6h4BTFUSxp4s1RKAyAjdKbGPWKn3evxAQrrZXUL9DoTYInzNtIjoYGkEpgqgLa8r/qoKRkCeSa9432CZ6qndR/4yxfc+pH1t0NtVrQLxo/yGqqMKC0qltQys9csYcNfD9kBfYNfUL4WqnAnrOy3hRehAlWgHGTw/PDGsIj7Ek0AH/PwninGbiW9VEB9a4i85A5tMTCunerWNfVLRitgqKd/tmwuTSf4R+/06RqBZcv6nIE5LzS40EgLVcP+AJD/vSsPNiuPTBQu5dmJxdnBaox6fgf5o7iyCZEURaqX8edo1nLvJS8s9YoY0aP2Yl4+Wj+212ndTlrGH5+AeV6Artp4FJheliSouuzNNbN9zxZH3KHUkUOnUYcSnVhZhD8mFVTDjETLjlTsAhRGQYimfSswLck/E4mQHaQcNGfELiNq4Mwvb11GmMSd63pYOcHQP6T9jW8J0MiiQzUtGlI/CokTbJti+sWkRStzCT3jNNinw1c8Pgrq4OcAlWzuKVCUywOveJ3JjKA02tvTsxy/ZPKyvJk3gwGpKuk1TNLqFJSxppZcsY+paXtmKT19ahFM+I5M884CSTQ/0CyIfieYZkYPkKuLwan+moL/rGo9VQC464FSm7hLMhCr6Muip6r0o3amz3Ozej2zJ8CKl4KPIpX3au4QblNsaIp0Lb6Dlv2nhiqFMhvCtBUDLeH3lPqDYsGjZnXDA0/YBdOLNQBzaErdX/GmGmEo9xSNg4VBIp+YjMM7kV8RaRtcJe/7fyAQWmO0J055Og6qb5D0pLWbFf/mZHjHx67l5KDa3cac+YRD1od9FqagLjan/GInpjWeTvq5+Ro8wbp0QVHhR08Qd+tzxZx+QVKXGcBKrmh/IaXi/KA8Y1Kf+3iw2ux6XzwSXru6R4S+4WW8AGaKbA+cAeCpzZkdi5fC0mR1yDFqFiYESYmAF7FvNOFcoM5iNAv7dpSox1pb5PUWNMJMvMrvnkjLClIB3xykSHxm5LKlgKdis205DIrI0ilf8FfUzZYDIJ1WoMuw/rIoWYMtUP/mZKQbw22jUmCIqHpOZ12eWVe30xAxy/PKIaRoT1f2H0zBInD5R88vwRmf73IkfnAiSgwPI0QyA3FUTos9aReCsWpneZ4OdwuHtz8qMdwoXV5BEq3duh1jEVbfAG6skXXMj4x08FeUkH0uZjcO4/qIfS7BIdi3tEXEytWkG1MaGafLI2+hpKIkIY3BqEAm4MoVI8+HIBVKy2txm3lQ0LXbGVuzNMEkwUKW/WvXAJbzkUYIYnhG12jLdHQ4rRjq+OXzcjI/ivW3riv257qYafIY+G1iURprMIQhH6OHnELy00JeF7fIgKIzd5QWCjNRx9/zxob3aLzvwQBIX2+9zpoT0BaABvCdWOVNE+o8csiWKV3U/r4pxWV6gKRuFYhfFOs0+RiiRipzrlPpaKGog9rPUV9BnwOClO9so6jgRmKI7t2i6twnAAPC1ign2wJL+X73IJl+ae15tVodAbJJ8Tz7JqZJADQ7rLHb6WEDupEBfeFGgDtOI/TlI7Xq26MszMKgyHLXmD+j6NVhgOrj5PIRtncTBdKDDvOgwq4NBexi/D5TxsjFaO1hg9MC1SD/oFXuq6a3Jum7dz24whJ9ZyY3LyG7UGizQMcJEH+O7g+QeJWnT3Lt6TEg44lPe4UnGlrr+AdTZpYrlRBFGTX6gkBx3S/sb9UfhEGEJz8eDmNR9dm7iHkQr7sKtbY9BygWiYFMot7BksbkMjXMtQFpSv0/1OpVjrV5A18oV0I5CLZhZ4o74Pn3CyjzKBGpZcLg5zFt56eYEKulQbwfJHrKaIdfCWKaXFIsIws8GtmB86SFTJAdla/VGngm4uHbuG3vgGFLElvYngis4fyXh37+0EligKC1rCHuF22La3ALwT1OPL9qqsG6gfMAkJGeixSNk/VogLDe+JKU3CrNnNwlko72IKi8xEKLfV9t5+PbciYiDbklJqBEZ6QTQfoOcdhlYXB1FKRh3QgZ6PEaphLjMny7PAaeCggmmJ4P6kx60RcRRC/+uW1nYnVYR3IndEtdZjX2H4r+qiv37DzBgRqUfWYtad/LC2PuHjv8KU+dE/HiaKLXZg439zs1sLBEKEWz2f8CUNx2U6dYPWCwpkDYbQ7oZKcQmnDGT2Cs+v+YpXwvQmg2xxhLIwDqCjUD8rl+U+0iBIJ7D9ttYu4KOsaIFkc5bkGO4s0LFMpCG+VthEyqOIMDhk2SWLgOb7ue5BTWt3blTNZeIcYw9TLQyKlb+6+7LZEVNMT+Ok0tYkxogkgHbo2UzL9nak+ZDip9xRyNiybPTyDZXBZvPuxsTijdgvaTl0wjlSXXwbvNkyTd2p2uFC+etvdxTpTXXj8qJPdASaV2bwGSTKdGh1oUxncOfiizNzTX1bX/F5YtiDynbe6G4e+QXTZ0kzOTxphjMMHoGoMaaXYjrssp9qsnuTvIPcqDxHLUq1SQgFj8cVPo+N8A0Il5n7S/xUDGnUX/o5m33DFkbckC8ef1kzyPXDmN+axnEkWpulBr/OWN9vryK302tSu5xdL9Ud73AjDwXePo0yshf4rh5D9BaJE611tF+/97lnnw20KxGXMFslOq1vlEiDRjfYF2DM26dEZF5e/qUfhDeFjCmxsgDoVkToNbT5QGpXsUaZPShmptvV5ze0Z/ZEK69bESuXnzv+xk9QKSIwG0h2vcI/lnXpzjy8ytpJX0CXuLByl/LfPhmUBUW5CXlUt1Cm8wWFSla+H1lpRMV2nXCgDxqwllIbtUV3ud04OsdwShTQ9heJH7CVyqrodSNNh/+MQBvmc3ISIOvERt2x/ULQEexB/DvHoCbVC+79RKkw5yYByfBQIkpLFX3N06WpOzeQEAhtUyEJhrnfBwmgUmixma0bfyFugoC/FGDzy26bvR/yUtGtI8K86hXYInRviuwruQukNNXQWPIoDLWvhTzD7lDOy5WtOxcDqhGUGkplXuKrt3A1tT0pQFlom6r9XknggmdA+u6aBQ0Hj34mHyDjMcIEsNeMPlYhz8V9a5/6+1lKHUFV8ch9TBQDM93Q26znYOsGAuBIRQtuA1kZZszh4hGneHm8tl6h8kbygD5BbO0FJTGFNCI1EWHqFeIUQ2SG6dMdmaxIrj9v9ptlroc/lzFXTmtGDBJNMpMdQD1Z7i6nDwPwHcqTm2hL8UfJCj3d4HyWUrFqUkdi/OwLiKXQuHOXhX+UHV64q89F2eVp77Y3jDVUHTYKbWmDDoIPTMFx1VwJ5p5Nqgfr4hlN4Oj3Y3FQuIh5k7pkam4JUUck8S+lgtCLVd3FQGePnZvjxlg0QAyD5YCD2gNTyEaiXXahOszPFWmEQCFyxCfJMUtRPj7f8dBrVOb8iAAA"},"slate":{"albedo":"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","normal":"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","roughness":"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"},"window":{"albedo":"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"}};

    function loadChaletPBRTex(b64, repX, repY) {
      const tex = new THREE.Texture();
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repX, repY);
      tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      const img = new Image();
      img.onload = function () { tex.image = img; tex.needsUpdate = true; };
      img.src = 'data:image/webp;base64,' + b64;
      return tex;
    }

    const chStoneAlb = loadChaletPBRTex(CHALET_PBR_DATA.stone.albedo, 2.5, 2.0);
    const chStoneNrm = loadChaletPBRTex(CHALET_PBR_DATA.stone.normal, 2.5, 2.0);
    const chStoneRgh = loadChaletPBRTex(CHALET_PBR_DATA.stone.roughness, 2.5, 2.0);
    const chLarchAlb = loadChaletPBRTex(CHALET_PBR_DATA.larch.albedo, 2.2, 1.3);
    const chLarchNrm = loadChaletPBRTex(CHALET_PBR_DATA.larch.normal, 2.2, 1.3);
    const chLarchRgh = loadChaletPBRTex(CHALET_PBR_DATA.larch.roughness, 2.2, 1.3);
    const chSlateAlb = loadChaletPBRTex(CHALET_PBR_DATA.slate.albedo, 2.4, 3.2);
    const chSlateNrm = loadChaletPBRTex(CHALET_PBR_DATA.slate.normal, 2.4, 3.2);
    const chSlateRgh = loadChaletPBRTex(CHALET_PBR_DATA.slate.roughness, 2.4, 3.2);
    const chWinTex   = loadChaletPBRTex(CHALET_PBR_DATA.window.albedo, 1, 1);
    chWinTex.wrapS = THREE.ClampToEdgeWrapping;
    chWinTex.wrapT = THREE.ClampToEdgeWrapping;

    const chaletStoneMat = new THREE.MeshStandardMaterial({
      map: chStoneAlb, normalMap: chStoneNrm, normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: chStoneRgh, roughness: 0.94, metalness: 0.04, envMapIntensity: 0.48
    });
    const chaletWallMat = new THREE.MeshStandardMaterial({
      map: chLarchAlb, normalMap: chLarchNrm, normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: chLarchRgh, roughness: 0.88, metalness: 0.03, envMapIntensity: 0.45
    });
    const chaletDarkOakMat = new THREE.MeshStandardMaterial({
      color: 0x5c3e28, map: chLarchAlb, normalMap: chLarchNrm, normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.86, metalness: 0.04, envMapIntensity: 0.42
    });
    const chaletRoofMat = new THREE.MeshStandardMaterial({
      map: chSlateAlb, normalMap: chSlateNrm, normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: chSlateRgh, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.55
    });
    const chaletSnowRoofMat = new THREE.MeshStandardMaterial({
      color: 0xf0f6fd,
      normalMap: chStoneNrm,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.68,
      metalness: 0.01,
      envMapIntensity: 0.52
    });
    attachSnowSSSShader(chaletSnowRoofMat, 0.55);
    window._alpinePhotoTargets = window._alpinePhotoTargets || {};
    window._alpinePhotoTargets.chaletSnowRoofMat = chaletSnowRoofMat;
    const chaletTrimMat = new THREE.MeshStandardMaterial({
      color: 0xefe9dc, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.42
    });
    const chaletMetalMat = new THREE.MeshStandardMaterial({
      color: 0x454e59, roughness: 0.42, metalness: 0.78, envMapIntensity: 0.85
    });
    const chaletIceMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff, roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.78, envMapIntensity: 1.1
    });
    const chaletWinMat = new THREE.MeshStandardMaterial({
      map: chWinTex, emissiveMap: chWinTex, emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.82, roughness: 0.18, metalness: 0.15, envMapIntensity: 0.95
    });
    const chaletLanternMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });

    const shutterPalette = [0xa82824, 0x22523a, 0x26466d, 0x9e3226, 0x275740];
    const shutterMats = shutterPalette.map((hex) => new THREE.MeshStandardMaterial({
      color: hex, normalMap: chLarchNrm, normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.74, metalness: 0.04, envMapIntensity: 0.45
    }));

    // Fast lightweight BufferGeometry merger for batched chalet draw calls (~10 draw calls per chalet!)
    function mergeBucketGeos(geos) {
      let totalVerts = 0, totalIdx = 0;
      for (let i = 0; i < geos.length; i++) {
        const g = geos[i];
        totalVerts += g.attributes.position.count;
        totalIdx += g.index ? g.index.count : g.attributes.position.count;
      }
      const pos = new Float32Array(totalVerts * 3);
      const nrm = new Float32Array(totalVerts * 3);
      const uv  = new Float32Array(totalVerts * 2);
      const idx = new Uint32Array(totalIdx);
      let vOff = 0, iOff = 0;
      for (let i = 0; i < geos.length; i++) {
        const g = geos[i];
        const p = g.attributes.position.array;
        const n = g.attributes.normal.array;
        const u = g.attributes.uv ? g.attributes.uv.array : null;
        const vc = g.attributes.position.count;
        pos.set(p, vOff * 3);
        nrm.set(n, vOff * 3);
        if (u) uv.set(u, vOff * 2);
        if (g.index) {
          const ia = g.index.array;
          for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
          iOff += ia.length;
        } else {
          for (let k = 0; k < vc; k++) idx[iOff + k] = vOff + k;
          iOff += vc;
        }
        vOff += vc;
        g.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.setIndex(new THREE.BufferAttribute(idx, 1));
      return out;
    }

    function createTriGableGeo(halfW, gableH, thickness) {
      const hw = halfW, h = gableH, hz = thickness * 0.5;
      // Front & back triangles + 2 sloped side strips
      const verts = new Float32Array([
        // Front (+Z)
        -hw, 0, hz,   hw, 0, hz,   0, h, hz,
        // Back (-Z)
         hw, 0, -hz, -hw, 0, -hz,  0, h, -hz,
      ]);
      const uvs = new Float32Array([
        0, 0,  2.2, 0,  1.1, 1.1,
        0, 0,  2.2, 0,  1.1, 1.1,
      ]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.computeVertexNormals();
      return g;
    }

    function buildDetailedSavoyardChalet(shutterMat) {
      const buckets = {
        stone: [], larch: [], oak: [], slate: [], snow: [],
        trim: [], metal: [], ice: [], win: [], shutter: [], lantern: []
      };
      const _m4 = new THREE.Matrix4();
      const _q = new THREE.Quaternion();
      const _e = new THREE.Euler();
      const _p = new THREE.Vector3();
      const _s = new THREE.Vector3(1, 1, 1);

      function addBox(bucket, w, h, d, x, y, z, rx, ry, rz) {
        const g = new THREE.BoxGeometry(w, h, d);
        _p.set(x, y, z);
        _e.set(rx || 0, ry || 0, rz || 0);
        _q.setFromEuler(_e);
        _m4.compose(_p, _q, _s);
        g.applyMatrix4(_m4);
        buckets[bucket].push(g);
      }
      function addCyl(bucket, rTop, rBot, h, segs, x, y, z, rx, ry, rz) {
        const g = new THREE.CylinderGeometry(rTop, rBot, h, segs);
        _p.set(x, y, z);
        _e.set(rx || 0, ry || 0, rz || 0);
        _q.setFromEuler(_e);
        _m4.compose(_p, _q, _s);
        g.applyMatrix4(_m4);
        buckets[bucket].push(g);
      }

      const W = 7.6, D = 8.4, h1 = 2.55, h2 = 5.25, gableH = 2.75;
      const halfW = W * 0.5, halfD = D * 0.5;

      // 1. DEEP STONE MASONRY PLINTH + CORNER QUOIN STONES + PORCH STEPS
      addBox('stone', W + 0.24, 6.4, D + 0.24, 0, h1 - 3.2, 0);
      // Stone water-table sill ledge separating plinth & timber story
      addBox('stone', W + 0.42, 0.16, D + 0.42, 0, h1 - 0.04, 0);
      // Alternating dressed corner quoins (rusticated alpine granite corners)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        for (let qi = 0; qi < 5; qi++) {
          const qy = 0.25 + qi * 0.48;
          const longX = (qi % 2 === 0);
          addBox('stone', longX ? 0.58 : 0.36, 0.36, longX ? 0.36 : 0.58,
            sx * (halfW + 0.04), qy, sz * (halfD + 0.04));
        }
      }
      // Stone entrance porch + 3 steps
      addBox('stone', 1.85, 0.38, 1.15, -1.45, 0.14, halfD + 0.62);
      addBox('stone', 1.75, 0.22, 0.55, -1.45, 0.02, halfD + 1.32);

      // 2. AGED ALPINE LARCH TIMBER UPPER STORY + TRUE TRIANGULAR GABLES
      addBox('larch', W, h2 - h1, D, 0, (h1 + h2) * 0.5, 0);
      const gableFront = createTriGableGeo(halfW, gableH, D);
      gableFront.translate(0, h2, 0);
      buckets.larch.push(gableFront);

      // Interlocking corner log ends (7 stacked cross-notched larch timber courses!)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        for (let ci = 0; ci < 7; ci++) {
          const cy = h1 + 0.24 + ci * 0.38;
          addBox('oak', 0.46, 0.24, 0.26, sx * (halfW + 0.14), cy, sz * (halfD - 0.06));
          addBox('oak', 0.26, 0.24, 0.46, sx * (halfW - 0.06), cy + 0.14, sz * (halfD + 0.14));
        }
      }

      // 3. RICH SAVOYARD CANTILEVERED BALCONY (Front + Wraparound detail)
      const balZ = halfD + 0.72;
      const balW = W + 0.65;
      addBox('oak', balW, 0.16, 1.48, 0, h1 + 0.04, balZ); // Deck floor
      // 6 projecting floor joists + angled knee braces supporting the balcony
      for (let bi = 0; bi < 6; bi++) {
        const bx = -halfW + 0.25 + (bi / 5) * (W - 0.5);
        addBox('oak', 0.18, 0.20, 1.65, bx, h1 - 0.12, balZ - 0.05);
        addBox('oak', 0.15, 0.95, 0.15, bx, h1 - 0.52, halfD + 0.42, 0.62, 0, 0);
      }
      // Balcony top handrail, bottom rail, corner posts & 18 sculpted balusters + snow cap
      addBox('oak', balW + 0.06, 0.12, 0.16, 0, h1 + 1.06, halfD + 1.38);
      addBox('oak', balW, 0.10, 0.10, 0, h1 + 0.24, halfD + 1.38);
      addBox('snow', balW - 0.08, 0.10, 0.20, 0, h1 + 1.16, halfD + 1.38);
      // Side returns of balcony railing
      for (const sx of [-1, 1]) {
        addBox('oak', 0.14, 0.12, 1.46, sx * (balW * 0.5 - 0.04), h1 + 1.06, balZ);
        addBox('snow', 0.18, 0.09, 1.40, sx * (balW * 0.5 - 0.04), h1 + 1.15, balZ);
        addBox('oak', 0.16, 1.08, 0.16, sx * (balW * 0.5 - 0.04), h1 + 0.58, halfD + 1.38);
        for (let sb = 0; sb < 4; sb++) {
          addBox('oak', 0.09, 0.78, 0.09, sx * (balW * 0.5 - 0.04), h1 + 0.64, halfD + 0.25 + sb * 0.30);
        }
      }
      // Front balusters (18 individual timber slats with carved gap rhythm)
      for (let k = 0; k < 18; k++) {
        const bx = -(balW * 0.5 - 0.26) + (k / 17) * (balW - 0.52);
        addBox('oak', 0.14, 0.78, 0.07, bx, h1 + 0.65, halfD + 1.38);
      }
      // 2 Alpine timber flower boxes mounted on balcony rail with snow mounds
      for (const fx of [-1.85, 1.85]) {
        addBox('oak', 1.25, 0.24, 0.26, fx, h1 + 0.94, halfD + 1.54);
        addBox('snow', 1.18, 0.14, 0.24, fx, h1 + 1.10, halfD + 1.54);
      }

      // 4. FIREWOOD LOG STACK UNDER BALCONY (14 stacked logs + shelter plank)
      const logX0 = 1.65, logZ = halfD + 0.44;
      for (let row = 0; row < 3; row++) {
        const count = 5 - (row % 2);
        for (let c = 0; c < count; c++) {
          const lx = logX0 - 0.65 + c * 0.30 + (row % 2) * 0.15;
          const ly = 0.15 + row * 0.23;
          addCyl('larch', 0.11, 0.12, 0.62, 6, lx, ly, logZ, Math.PI * 0.5, 0, 0);
        }
      }
      addBox('oak', 1.75, 0.08, 0.72, logX0, 0.88, logZ);

      // 5. HEAVY OAK ENTRANCE DOOR + FRAME + HARDWARE + WARM WALL LANTERN
      const doorX = -1.45;
      addBox('trim', 1.46, 2.22, 0.16, doorX, 1.22, halfD + 0.11);
      addBox('oak', 1.20, 2.06, 0.18, doorX, 1.18, halfD + 0.13);
      // Horizontal iron strap hinges + handle
      addBox('metal', 0.78, 0.06, 0.04, doorX - 0.18, 1.78, halfD + 0.23);
      addBox('metal', 0.78, 0.06, 0.04, doorX - 0.18, 0.68, halfD + 0.23);
      addBox('metal', 0.06, 0.18, 0.08, doorX + 0.44, 1.14, halfD + 0.25);
      // Warm wrought-iron wall lantern next to door
      addBox('metal', 0.10, 0.30, 0.22, doorX + 0.96, 1.98, halfD + 0.22);
      addBox('lantern', 0.16, 0.22, 0.16, doorX + 0.96, 1.86, halfD + 0.30);
      addBox('metal', 0.22, 0.08, 0.22, doorX + 0.96, 2.00, halfD + 0.30);

      // 6. DETAILED WINDOWS + SHUTTERS + SILLS + SNOW ON ALL 4 FACADES!
      function addDetailedWindow(wx, wy, wz, rotY, wW, wH, hasShutters) {
        const c = Math.cos(rotY), s = Math.sin(rotY);
        function tx(lx, ly, lz) {
          return [wx + lx * c + lz * s, wy + ly, wz - lx * s + lz * c];
        }
        // Outer trim frame
        let p = tx(0, 0, 0.04);
        addBox('trim', wW + 0.24, wH + 0.24, 0.12, p[0], p[1], p[2], 0, rotY, 0);
        // Glowing interior window pane
        p = tx(0, 0, 0.07);
        addBox('win', wW, wH, 0.10, p[0], p[1], p[2], 0, rotY, 0);
        // Carved window sill + top lintel + snow cap on sill
        p = tx(0, -wH * 0.5 - 0.10, 0.12);
        addBox('oak', wW + 0.42, 0.12, 0.24, p[0], p[1], p[2], 0, rotY, 0);
        p = tx(0, -wH * 0.5 - 0.01, 0.16);
        addBox('snow', wW + 0.34, 0.08, 0.18, p[0], p[1], p[2], 0, rotY, 0);
        p = tx(0, wH * 0.5 + 0.12, 0.10);
        addBox('oak', wW + 0.38, 0.13, 0.18, p[0], p[1], p[2], 0, rotY, 0);
        // Sculpted Savoyard louvered shutters (slightly angled open!)
        if (hasShutters) {
          const shW = wW * 0.46;
          for (const side of [-1, 1]) {
            p = tx(side * (wW * 0.5 + shW * 0.5 + 0.10), 0, 0.09);
            addBox('shutter', shW, wH + 0.04, 0.08, p[0], p[1], p[2], 0, rotY - side * 0.12, 0);
            // Iron shutter hinges
            p = tx(side * (wW * 0.5 + 0.12), wH * 0.30, 0.13);
            addBox('metal', 0.16, 0.04, 0.03, p[0], p[1], p[2], 0, rotY, 0);
            p = tx(side * (wW * 0.5 + 0.12), -wH * 0.30, 0.13);
            addBox('metal', 0.16, 0.04, 0.03, p[0], p[1], p[2], 0, rotY, 0);
          }
        }
      }
      // Front facade windows (2 upper + 1 attic gable + 1 ground floor)
      addDetailedWindow(-1.85, 3.85, halfD, 0, 1.15, 1.24, true);
      addDetailedWindow( 1.85, 3.85, halfD, 0, 1.15, 1.24, true);
      addDetailedWindow( 0.00, h2 + 1.15, halfD, 0, 0.96, 1.05, true);
      addDetailedWindow( 1.65, 1.48, halfD + 0.10, 0, 1.22, 1.12, true);
      // Left & Right side facade windows (visible as player drives past!)
      for (const side of [-1, 1]) {
        const ry = side * Math.PI * 0.5;
        addDetailedWindow(side * halfW, 3.85, -1.75, ry, 1.10, 1.18, true);
        addDetailedWindow(side * halfW, 3.85,  1.85, ry, 1.10, 1.18, true);
        addDetailedWindow(side * (halfW + 0.10), 1.48, 0.10, ry, 1.15, 1.08, false);
      }
      // Rear facade windows
      addDetailedWindow(-1.75, 3.85, -halfD, Math.PI, 1.10, 1.18, true);
      addDetailedWindow( 1.75, 3.85, -halfD, Math.PI, 1.10, 1.18, true);

      // 7. WIDE OVERHANGING ALPINE ROOF + EXPOSED RAFTERS + PURLINS + GUTTERS + ICICLES
      const tilt = Math.atan2(gableH, halfW); // exact gable match (~0.626 rad)
      const slopeLen = Math.hypot(halfW, gableH) + 1.38;
      const roofZLen = D + 2.75;
      const midDist = (slopeLen * 0.5) - 0.10;
      const ridgeY = h2 + gableH + 0.16;

      for (const side of [-1, 1]) {
        const rx = side * Math.cos(tilt) * (slopeLen * 0.5 - 0.18);
        const ry = ridgeY - Math.sin(tilt) * (slopeLen * 0.5 - 0.18);
        // Main slate roof deck
        addBox('slate', slopeLen, 0.22, roofZLen, rx, ry, 0, 0, 0, -side * tilt);
        // Sculpted layered snow blanket (slightly recessed from eaves + thick soft cap)
        addBox('snow', slopeLen - 0.28, 0.26, roofZLen - 0.24,
          rx + side * 0.08, ry + 0.22, 0, 0, 0, -side * tilt);
        // Front & back gable bargeboards (ornate fascia trim)
        for (const fz of [-1, 1]) {
          addBox('oak', slopeLen + 0.08, 0.30, 0.12, rx, ry - 0.06, fz * (roofZLen * 0.5 - 0.06), 0, 0, -side * tilt);
        }
        // 7 exposed timber rafters projecting under the eaves!
        for (let r = 0; r < 7; r++) {
          const rz = -(roofZLen * 0.5 - 0.45) + (r / 6) * (roofZLen - 0.90);
          addBox('oak', slopeLen + 0.12, 0.18, 0.16, rx, ry - 0.18, rz, 0, 0, -side * tilt);
        }
        // Metal rain gutter along eave + hanging icicles!
        const eaveX = side * Math.cos(tilt) * (slopeLen - 0.16);
        const eaveY = ridgeY - Math.sin(tilt) * (slopeLen - 0.16) - 0.14;
        addBox('metal', 0.14, 0.12, roofZLen, eaveX, eaveY, 0);
        for (let ic = 0; ic < 11; ic++) {
          const iz = -(roofZLen * 0.46) + (ic / 10) * (roofZLen * 0.92);
          const icH = 0.24 + ((ic * 37) % 10) * 0.032;
          addCyl('ice', 0.035, 0.004, icH, 5, eaveX + side * 0.04, eaveY - icH * 0.5 - 0.04, iz);
        }
      }
      // Heavy timber ridge beam + 2 mid-slope purlins projecting past front/back gables
      addBox('oak', 0.26, 0.30, roofZLen + 0.35, 0, ridgeY - 0.18, 0);
      addBox('metal', 0.30, 0.14, roofZLen + 0.04, 0, ridgeY + 0.16, 0);
      for (const side of [-1, 1]) {
        addBox('oak', 0.22, 0.24, roofZLen + 0.18, side * 2.15, h2 + 1.32, 0);
      }
      // Front gable king-post truss accent
      addBox('oak', 0.20, 1.05, 0.20, 0, h2 + gableH - 0.58, halfD + 0.72);
      addBox('oak', 2.40, 0.18, 0.18, 0, h2 + gableH - 1.08, halfD + 0.72);
      // Vertical zinc downspout pipe on front-right corner
      addCyl('metal', 0.055, 0.055, h2 + 0.2, 6, halfW + 0.26, (h2 + 0.2) * 0.5, halfD + 0.18);

      // 8. STONE CHIMNEY WITH CORBELLED CAP, METAL COWL & SNOW
      const chX = 2.15, chZ = -1.35;
      addBox('stone', 1.05, 2.85, 1.05, chX, h2 + 2.05, chZ);
      addBox('stone', 1.24, 0.22, 1.24, chX, h2 + 3.48, chZ);
      addBox('snow', 1.18, 0.14, 1.18, chX, h2 + 3.64, chZ);
      // Metal chimney cowl on 4 corner struts
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addBox('metal', 0.05, 0.38, 0.05, chX + sx * 0.38, h2 + 3.82, chZ + sz * 0.38);
      }
      addBox('metal', 1.02, 0.08, 1.02, chX, h2 + 4.02, chZ);

      // Assemble batched meshes (only ~10 draw calls total!)
      const cg = new THREE.Group();
      const matMap = {
        stone: chaletStoneMat,
        larch: chaletWallMat,
        oak: chaletDarkOakMat,
        slate: chaletRoofMat,
        snow: chaletSnowRoofMat,
        trim: chaletTrimMat,
        metal: chaletMetalMat,
        ice: chaletIceMat,
        win: chaletWinMat,
        shutter: shutterMat,
        lantern: chaletLanternMat
      };
      // Apply baked architectural Vertex AO (darker at ground contact, under balcony, & under deep eaves!)
      function applyChaletVertexAO(geo, key) {
        const p = geo.attributes.position;
        const cols = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          let ao = 1.0;
          if (key === 'stone') {
            // Ground contact darkening + shadow right under balcony overhang
            if (y < 0.75) ao *= 0.68 + 0.32 * Math.max(0, y / 0.75);
            if (z > 3.8 && y > 1.8 && y < 2.6) ao *= 0.72;
          } else if (key === 'larch' || key === 'oak' || key === 'trim') {
            // Deep Alpine roof eave shadow along top of walls + slight balcony shadow
            if (y > 4.65 && y < 5.35) ao *= 0.74;
            if (z > 3.9 && y > 2.2 && y < 2.8) ao *= 0.80;
          } else if (key === 'snow') {
            // Subtle cool shadow on lower roof eaves edge
            ao = 0.90 + 0.10 * Math.max(0, Math.min(1, (y - 5.2) / 2.8));
          }
          cols[i * 3] = ao;
          cols[i * 3 + 1] = ao;
          cols[i * 3 + 2] = Math.min(1.0, ao * 1.01);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      }
      for (const key in matMap) {
        if (key !== 'lantern' && key !== 'win' && key !== 'ice' && matMap[key].isMeshStandardMaterial) {
          matMap[key].vertexColors = true;
          matMap[key].needsUpdate = true;
        }
      }
      for (const key in buckets) {
        if (!buckets[key].length) continue;
        const merged = mergeBucketGeos(buckets[key]);
        if (key !== 'lantern' && key !== 'win' && key !== 'ice') {
          applyChaletVertexAO(merged, key);
        }
        const mesh = new THREE.Mesh(merged, matMap[key]);
        const isLight = (key === 'lantern' || key === 'ice');
        mesh.castShadow = !isLight;
        mesh.receiveShadow = (key !== 'lantern');
        cg.add(mesh);
      }
      return cg;
    }

    // Register Start & Finish arch tower footprints so zero trees/boulders clip into them
    for (const aIdx of [7, TRACK_SAMPLES - 6]) {
      const af = trackFrames[aIdx];
      for (const s of [-1, 1]) {
        const ax = af.pos.x + af.right.x * s * (ROAD_HALF_WIDTH + 1.0);
        const az = af.pos.z + af.right.z * s * (ROAD_HALF_WIDTH + 1.0);
        registerProp(ax, az, 4.2);
      }
    }

    // 5 Hyper-Detailed Savoyard Chalets on sculpted flat Start & Finish Alpine Village plateaus
    const chaletOffsets = [
      { idx: 4, side: -1, dist: 16.5, scale: 1.02 },
      { idx: 11, side: -1, dist: 18.0, scale: 0.96 },
      { idx: 7, side: 1, dist: 17.0, scale: 1.04 },
      { idx: TRACK_SAMPLES - 12, side: -1, dist: 17.5, scale: 1.00 },
      { idx: TRACK_SAMPLES - 8, side: 1, dist: 17.0, scale: 0.98 }
    ];

    for (let ci = 0; ci < chaletOffsets.length; ci++) {
      const ch = chaletOffsets[ci];
      const f = trackFrames[ch.idx];
      const cg = buildDetailedSavoyardChalet(shutterMats[ci % shutterMats.length]);
      cg.scale.setScalar(ch.scale);
      const cx = f.pos.x + f.right.x * ch.side * ch.dist;
      const cz = f.pos.z + f.right.z * ch.side * ch.dist;
      const chY = Math.min(
        sampleAlpineTerrainY(cx, cz),
        sampleAlpineTerrainY(cx + 3.5, cz),
        sampleAlpineTerrainY(cx - 3.5, cz),
        sampleAlpineTerrainY(cx, cz + 3.5),
        sampleAlpineTerrainY(cx, cz - 3.5)
      );
      cg.position.set(cx, chY + 0.05, cz);
      cg.lookAt(f.pos.x, chY + 0.05, f.pos.z);
      registerProp(cx, cz, 7.6);
      scene.add(cg);
    }
  }

  /* ============================================================
     7. VAZ-2108 RALLY #13 3D BUILDER (OPTIMIZED 24 DRAW CALLS + PBR WEBP)
  ============================================================ */
  const VAZ2108_MODEL_DATA = window.VAZ2108_MODEL_DATA;

  function decodeBase64ToBytes(b64) {
    const binStr = atob(b64);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
    return bytes;
  }

  function buildRallyCarMesh(spec) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);

    const D = VAZ2108_MODEL_DATA;
    const rawBytes = decodeBase64ToBytes(D.bin);
    const buf = rawBytes.buffer;
    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    // Load 31 WebP textures (glTF UV convention: flipY = false!)
    const texCache = D.images.map(uri => {
      const t = new THREE.Texture();
      t.flipY = false;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      const img = new Image();
      img.onload = function () {
        t.image = img;
        t.needsUpdate = true;
      };
      img.src = uri;
      return t;
    });

    // Dedicated brake light proxy material (syncCarVisuals updates brakeMat.color!)
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x8a1c1c });
    let rearLightsMatRef = null;

    // Build PBR materials for VAZ-2108
    const mats = D.materials.map(pm => {
      const isGlass = pm.alpha === 'BLEND' || pm.name.indexOf('glass') !== -1;
      const isFrontLight = pm.name === 'frontlights';
      const isRearLight = pm.name === 'rearlights';
      const isHeroPaint = pm.name === 'carcass_2108R' || pm.name === 'outer' || pm.name === 'stickers';

      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(pm.color[0], pm.color[1], pm.color[2]),
        metalness: isHeroPaint ? Math.min(0.45, pm.metal * 0.65) : Math.min(0.85, pm.metal),
        roughness: isHeroPaint ? Math.max(0.24, Math.min(0.55, pm.rough)) : Math.max(0.18, pm.rough),
        side: pm.double ? THREE.DoubleSide : THREE.FrontSide,
        envMapIntensity: isHeroPaint ? 1.02 : (isGlass ? 1.25 : 0.72)
      });
      if (pm.map >= 0) m.map = texCache[pm.map];
      if (pm.normalMap >= 0) {
        m.normalMap = texCache[pm.normalMap];
        m.normalScale = new THREE.Vector2(1.0, 1.0);
      }
      if (pm.mrMap >= 0) {
        m.roughnessMap = texCache[pm.mrMap];
        m.metalnessMap = texCache[pm.mrMap];
      }
      if (isGlass) {
        m.transparent = true;
        m.opacity = 0.44;
        m.depthWrite = false;
        m.roughness = 0.12;
        m.metalness = 0.25;
      }
      if (isFrontLight) {
        m.emissive = new THREE.Color(0xfff1c4);
        m.emissiveIntensity = 1.15;
      }
      if (isRearLight) {
        m.emissive = new THREE.Color(0xff1e24);
        m.emissiveIntensity = 0.55;
        rearLightsMatRef = m;
      }
      if (isHeroPaint) {
        const isVinyl = pm.name === 'stickers';
        attachAAACarPaintShader(m, {
          coatStrength: isVinyl ? 0.58 : 1.0,
          coatRoughness: isVinyl ? 0.16 : 0.075,
          orangePeel: isVinyl ? 0.004 : 0.0085,
          fresnelRim: isVinyl ? 0.48 : 0.78,
          sillGrime: 1.0,
          cacheTag: isVinyl ? 'vinyl' : 'paint'
        });
      } else if (isGlass) {
        attachAAACarPaintShader(m, {
          coatStrength: 1.0,
          coatRoughness: 0.045,
          orangePeel: 0.0,
          fresnelRim: 0.92,
          sillGrime: 0.0,
          cacheTag: 'glass'
        });
      }
      // Strong Shadow-Aware IBL on player car: bodywork & glass darken cleanly in mountain/arch/tree shadows!
      attachShadowAwareIBL(m, 0.54, 0.34);
      attachAAASpecularAA(m, isGlass ? 0.32 : 0.42, isGlass ? 0.14 : 0.20);
      attachAAACarContactAO(m);
      attachAAAHeightFog(m);
      return m;
    });

    // Mirror brakeMat.color changes onto the 3D rearlights material emissive intensity
    const origSetHex = brakeMat.color.setHex.bind(brakeMat.color);
    brakeMat.color.setHex = function (hex) {
      origSetHex(hex);
      if (rearLightsMatRef) {
        rearLightsMatRef.emissiveIntensity = (hex === 0xff2430) ? 2.1 : 0.45;
      }
      return this;
    };

    // Create 4 articulated wheel pivots (FL/FR steer + spin, RL/RR spin)
    const wheels = [];
    const frontPivots = [];
    const wheelGroups = {};
    const wheelOrder = ['FL', 'FR', 'RL', 'RR'];
    for (const wk of wheelOrder) {
      const piv = D.pivots[wk];
      const steerPivot = new THREE.Group();
      steerPivot.position.set(piv[0], piv[1], piv[2]);
      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);
      root.add(steerPivot);
      wheels.push(spinGroup);
      wheelGroups[wk] = spinGroup;
      if (wk === 'FL' || wk === 'FR') frontPivots.push(steerPivot);
    }

    // Assemble merged geometries (24 draw calls total!)
    for (const p of D.parts) {
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(buf, p.po, p.vc * 3);
      const nrmI8 = new Int8Array(buf, p.no, p.vc * 3);
      const nrmArr = new Float32Array(p.vc * 3);
      for (let i = 0; i < nrmI8.length; i++) nrmArr[i] = nrmI8[i] / 127.0;
      const uvArr = new Float32Array(buf, p.uo, p.vc * 2);
      const idxArr = p.u32 ? new Uint32Array(buf, p.io, p.ic) : new Uint16Array(buf, p.io, p.ic);

      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setIndex(new THREE.BufferAttribute(idxArr, 1));

      const mesh = new THREE.Mesh(geo, mats[p.m]);
      const isGlass = D.materials[p.m].alpha === 'BLEND' || D.materials[p.m].name.indexOf('glass') !== -1;
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = true;

      if (p.g === 'chassis') {
        chassis.add(mesh);
      } else if (wheelGroups[p.g]) {
        wheelGroups[p.g].add(mesh);
      }
    }

    // Volumetric Headlight Cones + Anamorphic Flares + Road Headlight Pool
    const bodyLen = 4.08;
    const beamOuterGeo = new THREE.ConeGeometry(2.55, 22.0, 18, 1, true);
    beamOuterGeo.translate(0, -11.0, 0);
    beamOuterGeo.rotateX(-Math.PI / 2);
    const beamCoreGeo = new THREE.ConeGeometry(1.15, 17.5, 16, 1, true);
    beamCoreGeo.translate(0, -8.75, 0);
    beamCoreGeo.rotateX(-Math.PI / 2);
    const beamOuterMat = createVolumetricConeMaterial(0xffe9b0, 0.22, 2.15, 1.0, 0.0);
    const beamCoreMat = createVolumetricConeMaterial(0xfff8dc, 0.30, 2.75, 1.0, 0.0);
    const lampFlareMat = new THREE.SpriteMaterial({
      map: getAnamorphicGlowTexture(),
      color: 0xfff3c8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (const lx of [-0.56, 0.56]) {
      const flare = new THREE.Sprite(lampFlareMat);
      flare.position.set(lx, 0.65, -1.96);
      flare.scale.set(1.25, 0.48, 1);
      chassis.add(flare);

      const outerBeam = new THREE.Mesh(beamOuterGeo, beamOuterMat);
      outerBeam.position.set(lx * 0.85, 0.65, -1.98);
      outerBeam.rotation.x = -0.05;
      outerBeam.rotation.y = lx < 0 ? 0.045 : -0.045;
      chassis.add(outerBeam);

      const coreBeam = new THREE.Mesh(beamCoreGeo, beamCoreMat);
      coreBeam.position.set(lx * 0.85, 0.65, -1.98);
      coreBeam.rotation.x = -0.045;
      coreBeam.rotation.y = lx < 0 ? 0.025 : -0.025;
      chassis.add(coreBeam);
    }

    const roadGlowMat = new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      color: 0xffefc2,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const headPool = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 16.0), roadGlowMat);
    headPool.rotation.x = -Math.PI / 2;
    headPool.position.set(0, 0.08, -bodyLen * 0.5 - 7.8);
    root.add(headPool);

    // Crimson Brake Light Halos + Wet Asphalt Brake Spill
    const brakeHaloMat = new THREE.SpriteMaterial({
      map: getAnamorphicGlowTexture(),
      color: 0xff2233,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (const rx of [-0.58, 0.58]) {
      const halo = new THREE.Sprite(brakeHaloMat);
      halo.position.set(rx, 0.68, 2.02);
      halo.scale.set(1.55, 0.62, 1);
      chassis.add(halo);
    }

    const brakePoolMat = new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      color: 0xff1e2d,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const brakePool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.2), brakePoolMat);
    brakePool.rotation.x = -Math.PI / 2;
    brakePool.position.set(0, 0.075, bodyLen * 0.5 + 2.1);
    root.add(brakePool);

    // Exhaust Anti-Lag Backfire Flame Cone
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 0.92 });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 8), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(-0.42, 0.28, 2.14);
    flame.visible = false;
    chassis.add(flame);

    // Grounded Vehicle Contact AO + 4 Tire Contact Pads
    const contactAOGroup = new THREE.Group();
    const aoMat = new THREE.MeshBasicMaterial({
      map: getContactAOTexture(),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const underShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.92, bodyLen + 1.25), aoMat);
    underShadow.rotation.x = -Math.PI / 2;
    underShadow.position.y = 0.03;
    contactAOGroup.add(underShadow);

    const tirePadGeo = new THREE.PlaneGeometry(0.68, 1.05);
    tirePadGeo.rotateX(-Math.PI / 2);
    for (const wk of wheelOrder) {
      const piv = D.pivots[wk];
      const pad = new THREE.Mesh(tirePadGeo, aoMat);
      pad.position.set(piv[0], 0.035, piv[2]);
      contactAOGroup.add(pad);
    }
    root.add(contactAOGroup);

    return { root, chassis, wheels, frontPivots, brakeMat, brakeHaloMat, brakePoolMat, roadGlowMat, flame, contactAOGroup };
  }

  /* ============================================================
     8. STAGE 9: AAA GPU PARTICLE SYSTEM (ZERO GC)
        - Soft radial volumetric billboards (drift smoke, wet spray, gravel, snow)
        - Hot glowing collision sparks & turbo exhaust embers with gravity/bounce
        - 100% GPU-animated wrapping Alpine snowfall / rain-sleet volume
  ============================================================ */
  const MAX_PARTICLES = 520;
  const pPosArr = new Float32Array(MAX_PARTICLES * 3);
  const pColArr = new Float32Array(MAX_PARTICLES * 3);
  const pSizeArr = new Float32Array(MAX_PARTICLES);
  const pAlphaArr = new Float32Array(MAX_PARTICLES);
  const pKindArr = new Float32Array(MAX_PARTICLES); // 0=smoke/spray, 1=spark/ember, 2=gravel/snow chunk
  const pRotArr = new Float32Array(MAX_PARTICLES);

  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute('position', new THREE.BufferAttribute(pPosArr, 3));
  partGeo.setAttribute('aColor', new THREE.BufferAttribute(pColArr, 3));
  partGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizeArr, 1));
  partGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlphaArr, 1));
  partGeo.setAttribute('aKind', new THREE.BufferAttribute(pKindArr, 1));
  partGeo.setAttribute('aRot', new THREE.BufferAttribute(pRotArr, 1));

  const partMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunColor: sharedSunColorUniform,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.6) }
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aKind;
      attribute float aRot;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vKind;
      varying float vRot;
      varying float vViewDist;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vKind = aKind;
        vRot = aRot;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDist = -mvPos.z;
        float ptSize = aSize * uPixelRatio * (310.0 / max(1.0, vViewDist));
        gl_PointSize = clamp(ptSize, 0.0, 165.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunColor;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vKind;
      varying float vRot;
      varying float vViewDist;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 p = gl_PointCoord - 0.5;
        float sr = sin(vRot), cr = cos(vRot);
        vec2 uv = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        float camFade = smoothstep(1.0, 3.8, vViewDist);

        if (vKind > 1.5) {
          // Hard-edged tumbling gravel pebble / snow clod chunk
          float jagged = 0.78 + 0.22 * sin(atan(uv.y, uv.x) * 5.0);
          if (d > jagged) discard;
          float shade = clamp(0.65 - p.y * 1.1, 0.35, 1.15);
          gl_FragColor = vec4(vColor * shade * mix(vec3(0.9), uSunColor, 0.3), vAlpha * camFade);
        } else if (vKind > 0.5) {
          // Intense glowing hot metallic spark / turbo exhaust ember
          float core = exp(-d * d * 5.2);
          float halo = exp(-d * d * 1.8) * 0.45;
          vec3 col = mix(vColor, vec3(1.0, 0.98, 0.88), core * 0.85);
          gl_FragColor = vec4(col * 1.65, clamp(core + halo, 0.0, 1.0) * vAlpha * camFade);
        } else {
          // Turbulent multi-lobe volumetric rally smoke / spray puff
          float ang = atan(uv.y, uv.x);
          float puff = 0.84 + 0.10 * sin(ang * 3.0 + vRot) + 0.06 * cos(ang * 5.0 - vRot * 2.0);
          float soft = pow(max(0.0, 1.0 - d / puff), 1.65);
          float topLit = clamp(0.72 - p.y * 1.1, 0.42, 1.2);
          vec3 col = vColor * mix(vec3(0.78, 0.84, 0.92), uSunColor * 1.12, topLit * 0.68);
          gl_FragColor = vec4(col, soft * vAlpha * camFade);
        }
      }
    `,
    transparent: true,
    depthWrite: false
  });

  // =========================================================================
  // PERSISTENT DUAL-WHEEL DRIFT SKIDMARKS (ZERO-GC RING BUFFER)
  // =========================================================================
  const MAX_SKIDS = 280;
  const skidPos = new Float32Array(MAX_SKIDS * 6 * 3);
  const skidGeo = new THREE.BufferGeometry();
  skidGeo.setAttribute('position', new THREE.BufferAttribute(skidPos, 3));
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x1c2028,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide
  });
  const skidMesh = new THREE.Mesh(skidGeo, skidMat);
  skidMesh.frustumCulled = false;
  scene.add(skidMesh);
  let skidCursor = 0;
  const prevSkidL = new THREE.Vector3();
  const prevSkidR = new THREE.Vector3();
  let skidActive = false;

  function addSkidQuad(pA, pB, rgtVec) {
    const hw = 0.16;
    const base = skidCursor * 18;
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
    const axL = pA.x - rgtVec.x * hw, ayL = pA.y, azL = pA.z - rgtVec.z * hw;
    const axR = pA.x + rgtVec.x * hw, ayR = pA.y, azR = pA.z + rgtVec.z * hw;
    const bxL = pB.x - rgtVec.x * hw, byL = pB.y, bzL = pB.z - rgtVec.z * hw;
    const bxR = pB.x + rgtVec.x * hw, byR = pB.y, bzR = pB.z + rgtVec.z * hw;
    skidPos[base] = axL; skidPos[base+1] = ayL; skidPos[base+2] = azL;
    skidPos[base+3] = axR; skidPos[base+4] = ayR; skidPos[base+5] = azR;
    skidPos[base+6] = bxL; skidPos[base+7] = byL; skidPos[base+8] = bzL;
    skidPos[base+9] = axR; skidPos[base+10] = ayR; skidPos[base+11] = azR;
    skidPos[base+12] = bxR; skidPos[base+13] = byR; skidPos[base+14] = bzR;
    skidPos[base+15] = bxL; skidPos[base+16] = byL; skidPos[base+17] = bzL;
    skidGeo.attributes.position.needsUpdate = true;
  }

  function clearSkidmarks() {
    skidPos.fill(0);
    skidGeo.attributes.position.needsUpdate = true;
    skidActive = false;
  }

  const partPoints = new THREE.Points(partGeo, partMat);
  partPoints.frustumCulled = false;
  scene.add(partPoints);

  const particles = [];
  let partCursor = 0;
  const _pColor = new THREE.Color();

  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      alive: false, life: 0, maxLife: 0.7,
      pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      size: 1.0, grow: 1.8, gravity: 0.8, drag: 1.4,
      baseAlpha: 0.6, kind: 0, groundY: -999, rot: 0, rotVel: 0
    });
    pAlphaArr[i] = 0;
  }

  function spawnParticle(pos, vel, colorHex, size, maxLife, opts) {
    if (state.settings.quality === 'potato') return;
    const idx = partCursor;
    partCursor = (partCursor + 1) % MAX_PARTICLES;
    const p = particles[idx];
    p.alive = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.size = size;
    p.grow = opts && opts.grow !== undefined ? opts.grow : 2.1;
    p.gravity = opts && opts.gravity !== undefined ? opts.gravity : 1.1;
    p.drag = opts && opts.drag !== undefined ? opts.drag : 1.8;
    p.baseAlpha = opts && opts.alpha !== undefined ? opts.alpha : 0.58;
    p.kind = opts && opts.kind !== undefined ? opts.kind : 0;
    p.groundY = opts && opts.groundY !== undefined ? opts.groundY : -999;

    _pColor.setHex(colorHex);
    const c3 = idx * 3;
    pColArr[c3] = _pColor.r;
    pColArr[c3 + 1] = _pColor.g;
    pColArr[c3 + 2] = _pColor.b;
    p.rot = Math.random() * 6.283;
    p.rotVel = (Math.random() - 0.5) * (p.kind === 2 ? 9.0 : 2.2);
    pKindArr[idx] = p.kind;
    pRotArr[idx] = p.rot;
  }

  function updateParticles(dt) {
    if (state.settings.quality === 'potato') return;
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.alive) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.alive = false;
        pAlphaArr[i] = 0;
        pSizeArr[i] = 0;
        continue;
      }

      // Drag + gravity + optional spark bounce off road surface
      const damp = Math.exp(-p.drag * dt);
      p.vel.x *= damp;
      p.vel.z *= damp;
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      if ((p.kind === 1 || p.kind === 2) && p.pos.y < p.groundY) {
        p.pos.y = p.groundY;
        p.vel.y = Math.abs(p.vel.y) * 0.42;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }

      const t = p.life / p.maxLife;
      const fadeIn = Math.min(1, t * 7.0);
      const fadeOut = Math.pow(1.0 - t, 1.45);

      const p3 = i * 3;
      pPosArr[p3] = p.pos.x;
      pPosArr[p3 + 1] = p.pos.y;
      pPosArr[p3 + 2] = p.pos.z;
      p.rot += p.rotVel * dt;
      pRotArr[i] = p.rot;
      pSizeArr[i] = Math.max(0.05, p.size * (0.7 + t * p.grow));
      pAlphaArr[i] = p.baseAlpha * fadeIn * fadeOut;
    }

    if (anyChanged) {
      partGeo.attributes.position.needsUpdate = true;
      partGeo.attributes.aColor.needsUpdate = true;
      partGeo.attributes.aSize.needsUpdate = true;
      partGeo.attributes.aAlpha.needsUpdate = true;
      partGeo.attributes.aKind.needsUpdate = true;
      partGeo.attributes.aRot.needsUpdate = true;
    }

    // Update GPU-driven atmospheric Alpine snowfall / sleet volume
    if (weatherUniforms) {
      weatherUniforms.uTime.value += dt;
      weatherUniforms.uCamPos.value.copy(camera.position);
      const isRain = state.settings.roadWetness === 'wet';
      const altSnow = Math.max(0.28, Math.min(1.0, (car.pos.y - 10) / 110));
      weatherUniforms.uIsRain.value = isRain ? 1.0 : 0.0;
      weatherUniforms.uIntensity.value = state.settings.quality === 'low' ? 0.35 : (isRain ? 0.85 : altSnow);
    }
  }

  // GPU-Animated Wrapping Alpine Snowfall / Sleet Weather Volume (zero per-frame CPU loop!)
  let weatherPoints = null;
  let weatherUniforms = null;
  function buildAlpineWeatherParticles() {
    const count = 340;
    const box = 48.0;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * box;
      pos[i * 3 + 1] = (Math.random() - 0.5) * (box * 0.65);
      pos[i * 3 + 2] = (Math.random() - 0.5) * box;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    weatherUniforms = {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uBoxSize: { value: box },
      uIsRain: { value: 0.0 },
      uIntensity: { value: 0.5 },
      uSunColor: sharedSunColorUniform,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.6) }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: weatherUniforms,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform vec3 uCamPos;
        uniform float uBoxSize;
        uniform float uIsRain;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vIsRain;
        void main() {
          vIsRain = uIsRain;
          float fallSpeed = mix(2.2 + aSeed * 1.8, 19.0 + aSeed * 6.0, uIsRain);
          float windX = mix(1.4 + sin(uTime * 0.7 + aSeed * 6.28) * 0.9, 3.2, uIsRain);
          vec3 p = position;
          p.y -= uTime * fallSpeed;
          p.x += uTime * windX;
          p.z += cos(uTime * 0.5 + aSeed * 12.0) * (1.0 - uIsRain) * 1.2;

          // Wrap seamlessly inside camera-centered 3D volume
          vec3 boxVec = vec3(uBoxSize, uBoxSize * 0.65, uBoxSize);
          vec3 rel = mod(p - uCamPos + boxVec * 0.5, boxVec) - boxVec * 0.5;
          vec3 worldP = uCamPos + rel;

          vec4 mvPos = modelViewMatrix * vec4(worldP, 1.0);
          float dist = -mvPos.z;
          vAlpha = smoothstep(2.0, 5.5, dist) * smoothstep(uBoxSize * 0.48, uBoxSize * 0.22, dist);
          float baseSz = mix(0.14 + aSeed * 0.14, 0.22, uIsRain);
          gl_PointSize = clamp(baseSz * uPixelRatio * (260.0 / max(1.0, dist)), 1.0, 16.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform vec3 uSunColor;
        varying float vAlpha;
        varying float vIsRain;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float a = 0.0;
          if (vIsRain > 0.5) {
            // Slanted rain / sleet streak
            float dx = abs(uv.x - uv.y * 0.22) * 7.5;
            float dy = abs(uv.y) * 2.0;
            a = max(0.0, 1.0 - dx) * max(0.0, 1.0 - dy) * 0.52;
          } else {
            // Soft crystalline alpine snowflake bokeh
            float d = length(uv) * 2.0;
            if (d > 1.0) discard;
            a = pow(1.0 - d, 1.8) * 0.78;
          }
          vec3 col = mix(vec3(0.92, 0.96, 1.0), uSunColor, 0.22);
          gl_FragColor = vec4(col, a * vAlpha * uIntensity);
        }
      `,
      transparent: true,
      depthWrite: false
    });

    weatherPoints = new THREE.Points(geo, mat);
    weatherPoints.frustumCulled = false;
    scene.add(weatherPoints);
  }

  // =========================================================================
  // STAGE 10 AAA v2: FULL-SPECTRUM VOLUMETRIC LIGHT ENGINE
  // 1. Global Volumetric Atmospheric Mie In-Scattering (Henyey-Greenstein in fog_fragment)
  // 2. Dual-Shell Volumetric Headlight & Sodium Tunnel Cones (3D swirling mist + soft ground clip)
  // 3. Dynamic PointLights (rally headlights, brake/anti-lag flash, traveling tunnel sodium)
  // 4. Sun-Synced 3D Volumetric Alpine Crepuscular Shafts (tapered Fresnel shafts aligned to Sun)
  // 5. Screen-Space Crepuscular God-Rays + Anamorphic Solar Glare + Lens Ghosts + Tunnel-Exit Burst
  // =========================================================================
  const volSharedUniforms = {
    uTime: sharedCloudTimeUniform,
    uHeadlightBoost: { value: 0.78 },
    uSunShaftOpacity: { value: 0.34 },
    uSunShaftColor: sharedSunColorUniform,
    uCarY: { value: 0.0 }
  };

  function createVolumetricConeMaterial(colorHex, baseOpacity, edgePower, useHeadBoost, useSunBoost) {
    const hWeight = useHeadBoost === undefined ? 1.0 : useHeadBoost;
    const sWeight = useSunBoost === undefined ? 0.0 : useSunBoost;
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: baseOpacity },
        uBoost: volSharedUniforms.uHeadlightBoost,
        uSunOpacity: volSharedUniforms.uSunShaftOpacity,
        uHeadWeight: { value: hWeight },
        uSunWeight: { value: sWeight },
        uEdgePow: { value: edgePower || 2.1 },
        uTime: sharedCloudTimeUniform,
        uCarY: volSharedUniforms.uCarY
      },
      vertexShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vAlong;
        varying vec3 vWorldP;
        void main() {
          vAlong = 1.0 - uv.y;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldP = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uBoost;
        uniform float uSunOpacity;
        uniform float uHeadWeight;
        uniform float uSunWeight;
        uniform float uEdgePow;
        uniform float uTime;
        uniform float uCarY;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vAlong;
        varying vec3 vWorldP;
        void main() {
          vec3 nV = normalize(vNormalV);
          vec3 vV = normalize(vViewDir);
          float ndv = abs(dot(nV, vV));
          float fresnel = pow(ndv, uEdgePow);
          float axial = smoothstep(0.0, 0.06, vAlong) * pow(max(0.0, 1.0 - vAlong), 1.95);
          float m1 = sin(vWorldP.x * 0.85 + uTime * 1.45) * cos(vWorldP.z * 0.85 - uTime * 1.15);
          float m2 = sin(vWorldP.y * 1.9 - vWorldP.z * 1.3 + uTime * 2.1);
          float mist = 0.74 + 0.16 * m1 + 0.10 * m2;
          float groundSoft = mix(1.0, smoothstep(-0.35, 0.25, vWorldP.y - uCarY), uHeadWeight);
          float boostMul = mix(1.0, uBoost, uHeadWeight) * mix(1.0, (0.55 + uSunOpacity * 1.8), uSunWeight);
          float alpha = fresnel * axial * mist * groundSoft * uOpacity * boostMul;
          vec3 col = uColor * (1.15 + (1.0 - vAlong) * 0.75);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  let _cachedGlowTex = null;
  function getSoftGlowTexture() {
    if (_cachedGlowTex) return _cachedGlowTex;
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.5);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.28, 'rgba(255, 245, 215, 0.65)');
    g.addColorStop(0.62, 'rgba(255, 230, 180, 0.18)');
    g.addColorStop(1.0, 'rgba(255, 220, 160, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    _cachedGlowTex = new THREE.CanvasTexture(c);
    return _cachedGlowTex;
  }

  let _cachedAnamorphicTex = null;
  function getAnamorphicGlowTexture() {
    if (_cachedAnamorphicTex) return _cachedAnamorphicTex;
    const w = 128, h = 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, h * 0.44);
    rg.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    rg.addColorStop(0.22, 'rgba(255,248,235,0.72)');
    rg.addColorStop(0.55, 'rgba(255,235,205,0.18)');
    rg.addColorStop(1.0, 'rgba(255,220,180,0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.0, 0.14);
    const sg = ctx.createRadialGradient(0, 0, 1, 0, 0, w * 0.5);
    sg.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    sg.addColorStop(0.35, 'rgba(255,245,220,0.45)');
    sg.addColorStop(0.75, 'rgba(255,230,190,0.10)');
    sg.addColorStop(1.0, 'rgba(255,220,170,0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    _cachedAnamorphicTex = new THREE.CanvasTexture(c);
    return _cachedAnamorphicTex;
  }

  let sunShaftsGroup = null;
  const sunShaftMeshes = [];
  const _shaftUp = new THREE.Vector3(0, 1, 0);
  const _shaftQuat = new THREE.Quaternion();
  const _shaftDir = new THREE.Vector3();

  function alignAlpineSunGodRays() {
    if (!sunShaftMeshes.length) return;
    _shaftDir.copy(activeSunDir).normalize();
    _shaftQuat.setFromUnitVectors(_shaftUp, _shaftDir);
    for (let i = 0; i < sunShaftMeshes.length; i++) {
      sunShaftMeshes[i].quaternion.copy(_shaftQuat);
    }
  }

  function buildAlpineSunGodRays() {
    sunShaftsGroup = new THREE.Group();
    const shaftGeo = new THREE.CylinderGeometry(7.5, 21.0, 165, 14, 1, true);
    const shaftMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: volSharedUniforms.uSunShaftColor,
        uOpacity: volSharedUniforms.uSunShaftOpacity,
        uTime: sharedCloudTimeUniform,
        uSunDir: sharedSunDirUniform
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vWorldP;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldP = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vWorldP;
        void main() {
          float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.25);
          float vert = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          float streaks = 0.62 + 0.38 * sin(vUv.x * 25.13 + uTime * 0.22) * cos(vUv.x * 12.56 - uTime * 0.16);
          float cloudGap = 0.68 + 0.32 * sin(vWorldP.x * 0.014 + vWorldP.z * 0.011 + uTime * 0.28);
          float alpha = fresnel * vert * streaks * cloudGap * uOpacity * 0.33;
          gl_FragColor = vec4(uColor * 1.08, clamp(alpha, 0.0, 0.36));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const shaftFrames = [18, 62, 118, 168, 222, 266, 338, 392, 448, 498, 535];
    for (let k = 0; k < shaftFrames.length; k++) {
      const f = trackFrames[Math.min(TRACK_SAMPLES - 1, shaftFrames[k])];
      if (f.isTunnel) continue;
      const m = new THREE.Mesh(shaftGeo, shaftMat);
      const lateralOff = (k % 2 === 0 ? 1 : -0.65) * f.cliffSide * 16;
      m.position.copy(f.pos).addScaledVector(f.right, lateralOff);
      m.position.y += 44;
      const sc = 0.78 + (k % 3) * 0.24;
      m.scale.set(sc, 1.0, sc);
      sunShaftsGroup.add(m);
      sunShaftMeshes.push(m);
    }
    alignAlpineSunGodRays();
    scene.add(sunShaftsGroup);
  }

  // Screen-Space Volumetric Crepuscular God-Rays + Anamorphic Solar Glare + Lens Ghosts
  const volOverlayScene = new THREE.Scene();
  const volOverlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const volOverlayUniforms = {
    uSunScreen: { value: new THREE.Vector2(0.7, 0.78) },
    uIntensity: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uTime: sharedCloudTimeUniform,
    uSunColor: sharedSunColorUniform,
    uTunnelFlash: { value: 0.0 }
  };
  const volOverlayMat = new THREE.ShaderMaterial({
    uniforms: volOverlayUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 uSunScreen;
      uniform float uIntensity;
      uniform float uAspect;
      uniform float uTime;
      uniform vec3 uSunColor;
      uniform float uTunnelFlash;
      varying vec2 vUv;

      void main() {
        if (uIntensity < 0.004 && uTunnelFlash < 0.004) discard;

        vec2 delta = vUv - uSunScreen;
        vec2 ad = vec2(delta.x * uAspect, delta.y);
        float dist = length(ad);
        float angle = atan(ad.y, ad.x);

        // 1. Crisp Crepuscular Volumetric God-Ray Shafts fanning out from Sun (calibrated to never wash out sky)
        float r1 = pow(0.5 + 0.5 * sin(angle * 11.0 + uTime * 0.14), 2.8);
        float r2 = pow(0.5 + 0.5 * sin(angle * 23.0 - uTime * 0.21 + 1.7), 3.6);
        float r3 = 0.52 + 0.48 * cos(angle * 6.0 + uTime * 0.08);
        float shafts = (r1 * 0.58 + r2 * 0.42) * r3;
        float shaftFalloff = exp(-dist * 2.25) * smoothstep(1.25, 0.03, dist);
        vec3 warmGold = mix(uSunColor, vec3(1.0, 0.80, 0.48), 0.35);
        vec3 godRays = warmGold * shafts * shaftFalloff * 0.30;

        // 2. Calibrated Mie Atmospheric Solar Aureole + Subtle Horizon Haze
        float aureole = exp(-dist * 3.8) * 0.17 + exp(-dist * 12.5) * 0.18;
        float horizonBand = exp(-abs(vUv.y - 0.55) * 5.0) * exp(-abs(delta.x) * 1.45) * 0.08;
        vec3 mieGlow = mix(warmGold, vec3(1.0, 0.94, 0.82), exp(-dist * 7.5)) * (aureole + horizonBand);

        // 3. Cinematic 1980s Anamorphic Horizontal Solar Streak
        float streakY = exp(-abs(delta.y) * 52.0);
        float streakX = exp(-abs(delta.x) * 2.4);
        vec3 anamorphic = mix(warmGold, vec3(0.78, 0.90, 1.0), 0.30) * streakY * streakX * 0.18;

        // 4. Subtle Optical Lens Flare Ghosts along opposite axis
        vec2 sunAxis = vec2(0.5) - uSunScreen;
        float g1 = exp(-length((vUv - (vec2(0.5) + sunAxis * 0.55)) * vec2(uAspect, 1.0)) * 11.5) * 0.085;
        float g2 = exp(-length((vUv - (vec2(0.5) + sunAxis * 1.15)) * vec2(uAspect, 1.0)) * 8.0) * 0.06;
        float g3 = exp(-length((vUv - (vec2(0.5) - sunAxis * 0.35)) * vec2(uAspect, 1.0)) * 16.5) * 0.075;
        vec3 ghosts = vec3(1.0, 0.72, 0.42) * g1 + vec3(0.45, 0.78, 1.0) * g2 + vec3(1.0, 0.88, 0.62) * g3;

        // Filmic soft-shoulder compression prevents pure-white blowout when staring directly into Sun
        vec3 rawTotal = (godRays + mieGlow + anamorphic + ghosts) * uIntensity;
        vec3 total = rawTotal / (1.0 + rawTotal * 1.25);

        // 5. Tunnel-Exit Eye Light-Adaptation Volumetric Burst
        if (uTunnelFlash > 0.004) {
          float centerGlow = exp(-length((vUv - vec2(0.5, 0.54)) * vec2(uAspect, 1.0)) * 1.45);
          total += mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.65) * (0.38 + 0.62 * centerGlow) * uTunnelFlash;
        }

        gl_FragColor = vec4(total, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false
  });
  const volOverlayQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), volOverlayMat);
  volOverlayScene.add(volOverlayQuad);

  const _sunWorldTmp = new THREE.Vector3();
  const _camFwdTmp = new THREE.Vector3();
  let wasInTunnel = false;
  let tunnelExitFlash = 0.0;

  function updateVolumetricSunOverlay(dt) {
    const f = trackFrames[car.trackIdx] || trackFrames[0];
    if (wasInTunnel && !f.isTunnel) {
      tunnelExitFlash = 0.82;
    }
    wasInTunnel = !!f.isTunnel;
    if (tunnelExitFlash > 0.001) {
      tunnelExitFlash = Math.max(0, tunnelExitFlash - dt * 1.45);
    }
    volOverlayUniforms.uTunnelFlash.value = tunnelExitFlash;
    volOverlayUniforms.uAspect.value = window.innerWidth / Math.max(1, window.innerHeight);

    _sunWorldTmp.copy(camera.position).addScaledVector(activeSunDir, 450);
    _sunWorldTmp.project(camera);
    camera.getWorldDirection(_camFwdTmp);
    const sunAlign = _camFwdTmp.dot(activeSunDir);

    let targetVis = THREE.MathUtils.smoothstep(sunAlign, 0.12, 0.88);
    const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.max(Math.abs(_sunWorldTmp.x), Math.abs(_sunWorldTmp.y)), 0.85, 1.75);
    targetVis *= edgeFade;
    if (f.isTunnel) targetVis *= 0.06;
    const presetScale = state.settings.skyPreset === 'sunset' ? 1.12 : (state.settings.skyPreset === 'golden' ? 0.94 : 0.68);
    targetVis *= presetScale;

    volOverlayUniforms.uSunScreen.value.set(_sunWorldTmp.x * 0.5 + 0.5, _sunWorldTmp.y * 0.5 + 0.5);
    volOverlayUniforms.uIntensity.value += (targetVis - volOverlayUniforms.uIntensity.value) * Math.min(1, dt * 7.5);
  }

  // =========================================================================
  // STAGE 11: AAA VELOCITY-BASED MOTION BLUR PIPELINE
  // - Offscreen HDR WebGLRenderTarget (HalfFloatType on WebGL2 + safe fallback)
  // - Dual-Component Velocity Field: Radial Speed Tunnel + Rotational Drift/Yaw Blur
  // - Car-Protected Chase-Cam Focal Zone (keeps player car razor-sharp!)
  // - 10-Tap Jimenez IGN-Jittered Bidirectional Gather (zero stepping/ghosting!)
  // - High-Speed Peripheral Chromatic Micro-Fringe + Impact Shock Streak
  // - Exact ACESFilmic Tone Mapping matched to stock Three.js r128 renderer
  // =========================================================================
  const motionBlurPost = (function createAAAMotionBlurPipeline() {
    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const drawSize = new THREE.Vector2();
    renderer.getDrawingBufferSize(drawSize);
    const rtW = Math.max(2, Math.floor(drawSize.x || window.innerWidth));
    const rtH = Math.max(2, Math.floor(drawSize.y || window.innerHeight));

    // Desktop WebGL2: 16-bit HalfFloat HDR + DepthTexture SSAO | Mobile/Mali-G57: RGBA8 UnsignedByteType
    const pcRTInfo = window.AlpinePCRender
      ? window.AlpinePCRender.createMainRenderTarget(renderer, rtW, rtH)
      : null;
    const rt = pcRTInfo ? pcRTInfo.rt : new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false
    });
    rt.texture.generateMipmaps = false;
    const ssaoPass = (pcRTInfo && pcRTInfo.hasDepthSSAO && window.AlpinePCRender)
      ? window.AlpinePCRender.createSSAOPass(rtW, rtH)
      : null;
    const _whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    _whiteTex.needsUpdate = true;

    // =========================================================================
    // TECHNOLOGY #7A: HALF-RES DUAL-KAWASE MULTI-MIP SOFT-KNEE BLOOM PYRAMID
    // - Marius Bjorge (ARM SIGGRAPH 2015) 5-tap Downsample + 8-tap Upsample
    // - Jorge Jimenez (SIGGRAPH 2014) Karis Luma Firefly Suppression + Quadratic Soft-Knee
    // - 100% UnsignedByteType RGBA8 targets (depthBuffer: false, Mali-G57 tile-bandwidth optimal)
    // =========================================================================
    function makeBloomRT(bw, bh) {
      const target = new THREE.WebGLRenderTarget(Math.max(2, bw), Math.max(2, bh), {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false
      });
      target.texture.generateMipmaps = false;
      return target;
    }
    const bloomRT1 = makeBloomRT(rtW >> 1, rtH >> 1); // Half-res prefilter
    const bloomRT2 = makeBloomRT(rtW >> 2, rtH >> 2); // Quarter-res downsample
    const bloomRT3 = makeBloomRT(rtW >> 3, rtH >> 3); // Eighth-res wide halo
    const bloomUp2 = makeBloomRT(rtW >> 2, rtH >> 2); // Quarter-res upsample+combine
    const bloomUp1 = makeBloomRT(rtW >> 1, rtH >> 1); // Half-res final multi-mip bloom

    const bloomVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // Pass 1: Dual-Kawase Prefilter + Karis Firefly Weighting + Quadratic Soft-Knee Threshold
    const bloomPrefilterMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: rt.texture },
        uHalfPixel: { value: new THREE.Vector2(0.5 / rtW, 0.5 / rtH) },
        uThreshold: { value: 0.80 },
        uKnee: { value: 0.24 }
      },
      vertexShader: bloomVert,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uHalfPixel;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;

        float bkLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

        vec3 bkSoftKnee(vec3 c) {
          float br = max(c.r, max(c.g, c.b));
          float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
          soft = (soft * soft) / max(4.0 * uKnee, 0.0001);
          float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
          return c * max(contrib, 0.0);
        }

        void main() {
          vec2 o = uHalfPixel * 1.15;
          vec3 c0 = bkSoftKnee(texture2D(tInput, vUv).rgb);
          vec3 c1 = bkSoftKnee(texture2D(tInput, clamp(vUv + vec2(-o.x, -o.y), vec2(0.001), vec2(0.999))).rgb);
          vec3 c2 = bkSoftKnee(texture2D(tInput, clamp(vUv + vec2( o.x, -o.y), vec2(0.001), vec2(0.999))).rgb);
          vec3 c3 = bkSoftKnee(texture2D(tInput, clamp(vUv + vec2(-o.x,  o.y), vec2(0.001), vec2(0.999))).rgb);
          vec3 c4 = bkSoftKnee(texture2D(tInput, clamp(vUv + vec2( o.x,  o.y), vec2(0.001), vec2(0.999))).rgb);

          // Karis luma weighting (Jorge Jimenez SIGGRAPH 2014) kills 1-px specular fireflies
          float w0 = 4.0 / (1.0 + bkLuma(c0));
          float w1 = 1.0 / (1.0 + bkLuma(c1));
          float w2 = 1.0 / (1.0 + bkLuma(c2));
          float w3 = 1.0 / (1.0 + bkLuma(c3));
          float w4 = 1.0 / (1.0 + bkLuma(c4));
          vec3 outCol = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3 + c4 * w4) / max(w0 + w1 + w2 + w3 + w4, 0.0001);
          gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    // Pass 2 & 3: Marius Bjorge (ARM SIGGRAPH 2015) 5-Tap Dual-Kawase Downsample
    const bloomDownMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uHalfPixel: { value: new THREE.Vector2(0.5 / Math.max(2, rtW >> 1), 0.5 / Math.max(2, rtH >> 1)) }
      },
      vertexShader: bloomVert,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uHalfPixel;
        varying vec2 vUv;
        void main() {
          vec2 o = uHalfPixel * 1.25;
          vec3 sum = texture2D(tInput, vUv).rgb * 4.0;
          sum += texture2D(tInput, clamp(vUv + vec2(-o.x, -o.y), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tInput, clamp(vUv + vec2( o.x, -o.y), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tInput, clamp(vUv + vec2(-o.x,  o.y), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tInput, clamp(vUv + vec2( o.x,  o.y), vec2(0.001), vec2(0.999))).rgb;
          gl_FragColor = vec4(sum * 0.125, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    // Pass 4 & 5: Marius Bjorge (ARM SIGGRAPH 2015) 8-Tap Dual-Kawase Upsample + Multi-Mip Combine
    const bloomUpMat = new THREE.ShaderMaterial({
      uniforms: {
        tLowRes: { value: null },
        tHighRes: { value: null },
        uHalfPixel: { value: new THREE.Vector2(0.5 / Math.max(2, rtW >> 2), 0.5 / Math.max(2, rtH >> 2)) },
        uUpWeight: { value: 0.62 }
      },
      vertexShader: bloomVert,
      fragmentShader: `
        uniform sampler2D tLowRes;
        uniform sampler2D tHighRes;
        uniform vec2 uHalfPixel;
        uniform float uUpWeight;
        varying vec2 vUv;
        void main() {
          vec2 o = uHalfPixel * 1.15;
          vec3 sum = texture2D(tLowRes, clamp(vUv + vec2(-2.0 * o.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tLowRes, clamp(vUv + vec2( 2.0 * o.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tLowRes, clamp(vUv + vec2(0.0, -2.0 * o.y), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tLowRes, clamp(vUv + vec2(0.0,  2.0 * o.y), vec2(0.001), vec2(0.999))).rgb;
          sum += texture2D(tLowRes, clamp(vUv + vec2(-o.x,  o.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
          sum += texture2D(tLowRes, clamp(vUv + vec2( o.x,  o.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
          sum += texture2D(tLowRes, clamp(vUv + vec2(-o.x, -o.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
          sum += texture2D(tLowRes, clamp(vUv + vec2( o.x, -o.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
          vec3 upCol = sum * (1.0 / 12.0);
          vec3 hiCol = texture2D(tHighRes, vUv).rgb;
          vec3 combined = clamp(upCol * uUpWeight + hiCol * (1.0 - uUpWeight * 0.45), 0.0, 1.0);
          gl_FragColor = vec4(combined, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    const bloomScene = new THREE.Scene();
    const bloomQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bloomPrefilterMat);
    bloomScene.add(bloomQuad);

    const uniforms = {
      tDiffuse: { value: rt.texture },
      tBloom: { value: bloomUp1.texture },
      uVanishUV: { value: new THREE.Vector2(0.5, 0.56) },
      uCarUV: { value: new THREE.Vector2(0.5, 0.34) },
      uRadialStrength: { value: 0.0 },
      uYawBlur: { value: 0.0 },
      uShockBlur: { value: 0.0 },
      uChroma: { value: 0.0 },
      uCarProtect: { value: 1.0 },
      uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
      uTexelSize: { value: new THREE.Vector2(1 / rtW, 1 / rtH) },
      uExposure: { value: 1.08 },
      uTime: sharedCloudTimeUniform,
      // Stage 12: AAA Cinematic Color Grade Uniforms (3-Way Split-Tone, S-Curve, Vibrance, Halation, Vignette, Grain)
      uShadowTint: { value: new THREE.Vector3(0.90, 0.98, 1.12) },
      uMidTint: { value: new THREE.Vector3(1.01, 1.00, 0.98) },
      uHighTint: { value: new THREE.Vector3(1.08, 1.02, 0.91) },
      uContrast: { value: 1.11 },
      uVibrance: { value: 0.24 },
      uLift: { value: -0.008 },
      uHalation: { value: 0.24 },
      uVignette: { value: 0.22 },
      uGrain: { value: 0.013 },
      tSSAO: { value: ssaoPass ? ssaoPass.blurRT.texture : _whiteTex },
      uSSAOEnable: { value: ssaoPass ? 1.0 : 0.0 }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tBloom;
        uniform vec2 uVanishUV;
        uniform vec2 uCarUV;
        uniform float uRadialStrength;
        uniform float uYawBlur;
        uniform float uShockBlur;
        uniform float uChroma;
        uniform float uCarProtect;
        uniform float uAspect;
        uniform vec2 uTexelSize;
        uniform float uExposure;
        uniform float uTime;
        uniform vec3 uShadowTint;
        uniform vec3 uMidTint;
        uniform vec3 uHighTint;
        uniform float uContrast;
        uniform float uVibrance;
        uniform float uLift;
        uniform float uHalation;
        uniform float uVignette;
        uniform float uGrain;
        uniform sampler2D tSSAO;
        uniform float uSSAOEnable;
        varying vec2 vUv;

        // Exact Three.js r128 ACESFilmicToneMapping for seamless parity
        vec3 mbFilmicFit(vec3 v) {
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return a / b;
        }
        vec3 mbApplyACES(vec3 col, float expVal) {
          col *= expVal / 0.6;
          mat3 mIn = mat3(
            0.59719, 0.07600, 0.02840,
            0.35458, 0.90834, 0.13383,
            0.04823, 0.01566, 0.83777
          );
          mat3 mOut = mat3(
            1.60475, -0.10208, -0.00327,
            -0.53108, 1.10813, -0.07276,
            -0.07367, -0.00605, 1.07602
          );
          col = mIn * col;
          col = mbFilmicFit(col);
          col = mOut * col;
          return clamp(col, 0.0, 1.0);
        }

        void main() {
          // Radial vector from dynamic horizon vanishing point
          vec2 toEdge = vUv - uVanishUV;
          vec2 aspectEdge = vec2(toEdge.x * uAspect, toEdge.y);
          float rDist = length(aspectEdge);

          // Non-linear peripheral ramp: keeps road ahead readable while streaking edges & guardrails!
          float edgeRamp = smoothstep(0.11, 0.82, rDist);
          vec2 radDir = rDist > 0.0001 ? (toEdge / max(0.22, rDist)) : vec2(0.0);

          // Combine forward radial speed blur + lateral drift/yaw smear + impact shock
          vec2 vel = radDir * (uRadialStrength * edgeRamp * rDist)
                   + vec2(uYawBlur * (0.35 + 0.65 * edgeRamp) + uShockBlur, 0.0);

          // Car-protected elliptical focal mask in Chase Cam (keeps VAZ-2108 #13 razor-sharp even on wall scrapes!)
          if (uCarProtect > 0.01) {
            vec2 dc = (vUv - uCarUV) * vec2(uAspect * 1.38, 2.20);
            float carMask = smoothstep(0.32, 0.68, length(dc));
            vel *= mix(1.0, carMask, uCarProtect);
          }

          // Clamp max blur vector for mobile readability
          float vLen = length(vel);
          if (vLen > 0.075) vel *= (0.075 / vLen);

          vec3 hdrCol;
          if (vLen < 0.0008 && uChroma < 0.0002) {
            // Fast 4-Tap Edge-Aware FXAA (eliminates aliasing on guardrails, pine trees & car spoiler!)
            vec3 rgbM  = texture2D(tDiffuse, vUv).rgb;
            vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uTexelSize).rgb;
            vec3 rgbNE = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * uTexelSize).rgb;
            vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * uTexelSize).rgb;
            vec3 rgbSE = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * uTexelSize).rgb;
            vec3 lumaW = vec3(0.299, 0.587, 0.114);
            float lumaM  = dot(rgbM,  lumaW);
            float lumaNW = dot(rgbNW, lumaW);
            float lumaNE = dot(rgbNE, lumaW);
            float lumaSW = dot(rgbSW, lumaW);
            float lumaSE = dot(rgbSE, lumaW);
            float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
            float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
            float lumaRange = lumaMax - lumaMin;
            // Edge-thresholded FXAA: only smooth true high-contrast aliasing edges, NEVER blur asphalt/car textures!
            if (lumaRange < max(0.045, lumaMax * 0.14)) {
              hdrCol = rgbM;
            } else {
              vec2 dir = vec2(-((lumaNW + lumaNE) - (lumaSW + lumaSE)), ((lumaNW + lumaSW) - (lumaNE + lumaSE)));
              float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
              float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
              dir = clamp(dir * rcpDirMin, vec2(-3.5), vec2(3.5)) * uTexelSize;
              vec3 rgbA = 0.5 * (
                texture2D(tDiffuse, clamp(vUv + dir * (1.0/3.0 - 0.5), vec2(0.001), vec2(0.999))).rgb +
                texture2D(tDiffuse, clamp(vUv + dir * (2.0/3.0 - 0.5), vec2(0.001), vec2(0.999))).rgb
              );
              vec3 rgbB = rgbA * 0.5 + 0.25 * (
                texture2D(tDiffuse, clamp(vUv + dir * -0.5, vec2(0.001), vec2(0.999))).rgb +
                texture2D(tDiffuse, clamp(vUv + dir *  0.5, vec2(0.001), vec2(0.999))).rgb
              );
              float lumaB = dot(rgbB, lumaW);
              hdrCol = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
            }
            // True AMD FidelityFX CAS (Timothy Lottes / Lou Kramer, AMD Dev Day 2019 & GPUOpen SDK 1.2)
            // Contrast-adaptive headroom attenuates sharpening on high-contrast cliff/snow edges -> zero ringing!
            vec3 minN = min(rgbM, min(min(rgbNW, rgbNE), min(rgbSW, rgbSE)));
            vec3 maxN = max(rgbM, max(max(rgbNW, rgbNE), max(rgbSW, rgbSE)));
            float minL = dot(minN, lumaW);
            float maxL = dot(maxN, lumaW);
            float casHeadroom = min(minL, max(1.0 - maxL, 0.0)) / max(maxL, 0.004);
            float casAmp = sqrt(clamp(casHeadroom, 0.0, 1.0));
            float casPeak = mix(-0.125, -0.185, 0.62); // Balanced natural sharpness without grit
            float casW = casAmp * casPeak;
            vec3 casSum = rgbNW + rgbNE + rgbSW + rgbSE;
            hdrCol = clamp((hdrCol + casSum * casW) / max(1.0 + 4.0 * casW, 0.2), minN * 0.96, maxN * 1.03);
          } else {
            // Jimenez Interleaved Gradient Noise per-pixel jitter -> smooth 10-tap cinema gather!
            float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime * 17.3) * 11.0, vec2(0.06711056, 0.00583715))));
            float jitter = (ign - 0.5) * 0.12;

            vec3 acc = vec3(0.0);
            float wSum = 0.0;
            for (int i = 0; i < 10; i++) {
              float t = ((float(i) + 0.5) / 10.0) - 0.5 + jitter;
              // Gaussian/tent center weight keeps fine details crisp while smearing highlights
              float w = 1.0 - abs(t) * 1.15;
              vec2 sUv = clamp(vUv + vel * t, vec2(0.001), vec2(0.999));
              acc += texture2D(tDiffuse, sUv).rgb * w;
              wSum += w;
            }
            hdrCol = acc / max(0.001, wSum);

            // Subtle peripheral chromatic micro-fringe at extreme Group-B speed (>115 km/h)
            if (uChroma > 0.0002) {
              vec2 cOff = radDir * (uChroma * edgeRamp * edgeRamp);
              float rCh = texture2D(tDiffuse, clamp(vUv + cOff, vec2(0.001), vec2(0.999))).r;
              float bCh = texture2D(tDiffuse, clamp(vUv - cOff, vec2(0.001), vec2(0.999))).b;
              hdrCol.r = mix(hdrCol.r, rCh, 0.52);
              hdrCol.b = mix(hdrCol.b, bCh, 0.52);
            }
          }

          // =================================================================
          // STAGE 12: AAA CINEMATIC COLOR GRADING & OPTICAL MASTERING PASS
          // 0. Desktop Real-Time Depth-Buffer SSAO (with cool/warm multi-bounce crevice protection)
          if (uSSAOEnable > 0.5) {
            float ssaoVal = texture2D(tSSAO, vUv).r;
            vec3 ssaoTint = mix(vec3(0.84, 0.90, 1.0), vec3(1.0), ssaoVal);
            hdrCol *= mix(vec3(1.0), ssaoTint * ssaoVal, 0.85);
          }

          // 1. Half-Res Dual-Kawase Multi-Mip Optical Bloom with perceptual highlight rolloff (GT7 SIGGRAPH 2025)
          if (uHalation > 0.01) {
            vec3 bloomCol = texture2D(tBloom, vUv).rgb;
            float baseLuma = dot(hdrCol, vec3(0.2126, 0.7152, 0.0722));
            // Prevent already bright sky/sun pixels from blowing out to flat whiteout while keeping brake/sun glow rich
            float rolloff = 1.0 / (1.0 + max(baseLuma - 0.72, 0.0) * 1.15);
            hdrCol += bloomCol * vec3(1.04, 0.97, 0.90) * (uHalation * 1.04 * rolloff);
          }

          // 2. ACES Filmic Tone Mapping
          vec3 col = mbApplyACES(hdrCol, uExposure);

          // 3. 3-Way DaVinci Split-Toning (Shadows / Midtones / Highlights)
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float shW = pow(clamp(1.0 - luma, 0.0, 1.0), 2.1);
          float hiW = pow(clamp(luma, 0.0, 1.0), 1.9);
          float mdW = clamp(1.0 - shW - hiW, 0.0, 1.0);
          vec3 gradeMul = uShadowTint * shW + uMidTint * mdW + uHighTint * hiW;
          col = clamp(col * gradeMul + vec3(uLift) * shW, 0.0, 1.0);

          // 4. Filmic S-Curve Contrast (preserves deep alpine blacks & crisp snow highlights)
          vec3 sCurve = col * col * (3.0 - 2.0 * col);
          col = mix(col, sCurve, clamp((uContrast - 1.0) * 1.65, 0.0, 0.55));
          col = clamp((col - 0.5) * (0.94 + uContrast * 0.06) + 0.5, 0.0, 1.0);

          // 5. Intelligent Vibrance (boosts muted pine/rock/sky tones without clipping red livery!)
          float cMax = max(col.r, max(col.g, col.b));
          float cMin = min(col.r, min(col.g, col.b));
          float sat = cMax - cMin;
          float vibAmt = uVibrance * (1.0 - sat * 0.78);
          float gLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = clamp(mix(vec3(gLuma), col, 1.0 + vibAmt), 0.0, 1.0);

          // 6. Cinematic 35mm Lens Vignette (deepens gently at high speed)
          vec2 vCentered = (vUv - 0.5) * vec2(1.12, 1.0);
          float vRad = dot(vCentered, vCentered);
          float vig = 1.0 - smoothstep(0.16, 0.92, vRad) * uVignette;
          col *= vig;

          // 7. Luma-Masked Organic 35mm Film Grain (stronger in shadows, clean in highlights)
          if (uGrain > 0.001) {
            float gNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(fract(uTime * 19.7) * 97.0, fract(uTime * 13.3) * 53.0), vec2(0.06711056, 0.00583715))));
            float gMask = (1.0 - gLuma * 0.65);
            col = clamp(col + (gNoise - 0.5) * uGrain * gMask, 0.0, 1.0);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    postScene.add(quad);

    const _carProj = new THREE.Vector3();
    let smoothRadial = 0;
    let smoothYaw = 0;
    let smoothVanishX = 0.5;

    function resize() {
      renderer.getDrawingBufferSize(drawSize);
      const w = Math.max(2, Math.floor(drawSize.x || window.innerWidth));
      const h = Math.max(2, Math.floor(drawSize.y || window.innerHeight));
      if (rt.width !== w || rt.height !== h) {
        rt.setSize(w, h);
        const w1 = Math.max(2, w >> 1), h1 = Math.max(2, h >> 1);
        const w2 = Math.max(2, w >> 2), h2 = Math.max(2, h >> 2);
        const w3 = Math.max(2, w >> 3), h3 = Math.max(2, h >> 3);
        bloomRT1.setSize(w1, h1);
        bloomRT2.setSize(w2, h2);
        bloomRT3.setSize(w3, h3);
        bloomUp2.setSize(w2, h2);
        bloomUp1.setSize(w1, h1);
        if (ssaoPass) ssaoPass.resize(w, h);
      }
      uniforms.uAspect.value = window.innerWidth / Math.max(1, window.innerHeight);
      uniforms.uTexelSize.value.set(1 / rt.width, 1 / rt.height);
    }

    function update(dt) {
      const modeSetting = state.settings.motionBlur;
      const mult = modeSetting === 'high' ? 1.45 : (modeSetting === 'med' ? 1.0 : 0.0);
      const isRacing = state.mode === 'racing';

      // Speed-driven radial tunnel blur (only activates above 78 km/h so slow/mid driving is razor-sharp)
      const kmh = isRacing ? Math.abs(car.speed) * 3.6 : 0;
      const spdNorm = THREE.MathUtils.clamp((kmh - 78) / 135, 0, 1.15);
      const targetRad = isRacing
        ? (Math.pow(spdNorm, 1.55) * 0.034 + car.turbo * spdNorm * 0.009) * mult
        : 0;

      // Rotational drift & switchback yaw smear (only at speed)
      const yawGate = THREE.MathUtils.clamp((kmh - 55) / 60, 0, 1);
      const targetYaw = isRacing
        ? THREE.MathUtils.clamp(-car.angularVel * 0.009 - car.steerInput * car.slip * 0.011, -0.024, 0.024) * mult * yawGate
        : 0;

      const lerpK = Math.min(1, dt * 11.0);
      smoothRadial += (targetRad - smoothRadial) * lerpK;
      smoothYaw += (targetYaw - smoothYaw) * lerpK;

      // Dynamic vanishing point shifts gently into turns
      const targetVX = 0.5 + (isRacing ? THREE.MathUtils.clamp(car.steerInput * 0.11 - car.angularVel * 0.04, -0.14, 0.14) : 0);
      smoothVanishX += (targetVX - smoothVanishX) * Math.min(1, dt * 6.5);

      uniforms.uVanishUV.value.set(smoothVanishX, state.camMode === 2 ? 0.50 : 0.57);
      uniforms.uRadialStrength.value = smoothRadial;
      uniforms.uYawBlur.value = smoothYaw;
      const shockSpeedScale = 0.22 + 0.78 * Math.min(1, kmh / 95);
      uniforms.uShockBlur.value = (isRacing && car.shakeTime > 0)
        ? THREE.MathUtils.clamp(Math.sin(sharedCloudTimeUniform.value * 85.0) * car.shakeAmt * 0.016 * mult * shockSpeedScale, -0.014, 0.014)
        : 0;
      uniforms.uChroma.value = isRacing
        ? Math.pow(THREE.MathUtils.clamp((kmh - 105) / 100, 0, 1.2), 1.6) * 0.0042 * mult
        : 0;

      // Project car center onto screen so Chase/Far-Chase keeps the car razor-sharp!
      if (isRacing && state.camMode !== 2) {
        _carProj.set(car.pos.x, car.pos.y + 0.72, car.pos.z).project(camera);
        uniforms.uCarUV.value.set(_carProj.x * 0.5 + 0.5, _carProj.y * 0.5 + 0.5);
        uniforms.uCarProtect.value = 1.0;
      } else {
        uniforms.uCarProtect.value = 0.0;
      }
      uniforms.uExposure.value = renderer.toneMappingExposure * 1.08;
      uniforms.uVignette.value = activeBaseVig + (isRacing ? Math.pow(spdNorm, 1.4) * 0.11 : 0.0);
    }

    const COLOR_GRADE_PRESETS = {
      kodak86: {
        sh: [0.95, 0.99, 1.06], md: [1.01, 1.00, 0.99], hi: [1.06, 1.02, 0.94],
        contrast: 1.05, vibrance: 0.20, lift: 0.010, halation: 0.20, vig: 0.15, grain: 0.010
      },
      alpine: {
        sh: [0.96, 1.00, 1.05], md: [1.00, 1.01, 1.02], hi: [1.02, 1.03, 1.04],
        contrast: 1.04, vibrance: 0.18, lift: 0.012, halation: 0.16, vig: 0.11, grain: 0.005
      },
      warm: {
        sh: [0.96, 0.96, 1.04], md: [1.03, 0.99, 0.95], hi: [1.10, 1.01, 0.88],
        contrast: 1.06, vibrance: 0.24, lift: 0.008, halation: 0.24, vig: 0.17, grain: 0.010
      },
      vhs86: {
        sh: [0.86, 1.02, 1.08], md: [1.05, 1.00, 0.92], hi: [1.09, 1.03, 0.89],
        contrast: 1.08, vibrance: 0.14, lift: 0.024, halation: 0.34, vig: 0.32, grain: 0.032
      }
    };

    let activeBaseVig = 0.22;
    function applyColorGrade(presetKey) {
      const g = COLOR_GRADE_PRESETS[presetKey] || COLOR_GRADE_PRESETS.kodak86;
      uniforms.uShadowTint.value.set(g.sh[0], g.sh[1], g.sh[2]);
      uniforms.uMidTint.value.set(g.md[0], g.md[1], g.md[2]);
      uniforms.uHighTint.value.set(g.hi[0], g.hi[1], g.hi[2]);
      uniforms.uContrast.value = g.contrast;
      uniforms.uVibrance.value = g.vibrance;
      uniforms.uLift.value = g.lift;
      uniforms.uHalation.value = g.halation;
      activeBaseVig = g.vig;
      uniforms.uVignette.value = g.vig;
      uniforms.uGrain.value = g.grain;
    }
    applyColorGrade(state.settings.colorGrade);

    function shouldUsePost() {
      return state.settings.quality !== 'potato'; // Bypass full FBO post-processing pass in Potato mode for max FPS
    }

    let postSafe = true;
    function renderMainScene() {
      if (postSafe && shouldUsePost()) {
        resize();
        renderer.setRenderTarget(rt);
        renderer.autoClear = true;
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
        const gl = renderer.getContext();
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          postSafe = false;
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
          return;
        }
        // Execute Half-Res Depth-Buffer SSAO + Bilateral Blur on Desktop PC (Medium/High)
        if (ssaoPass && rt.depthTexture && state.settings.quality !== 'low') {
          renderer.autoClear = false;
          ssaoPass.render(renderer, postCam, rt.depthTexture, camera);
          uniforms.uSSAOEnable.value = 1.0;
        } else {
          uniforms.uSSAOEnable.value = 0.0;
        }

        // Execute Half-Res Dual-Kawase Multi-Mip Bloom Pyramid (skipped cleanly if uHalation <= 0.01)
        if (uniforms.uHalation.value > 0.01) {
          renderer.autoClear = false;
          // Pass 1: Full -> Half Prefilter (Karis firefly weighting + soft-knee threshold)
          bloomPrefilterMat.uniforms.tInput.value = rt.texture;
          bloomPrefilterMat.uniforms.uHalfPixel.value.set(0.5 / rt.width, 0.5 / rt.height);
          bloomQuad.material = bloomPrefilterMat;
          renderer.setRenderTarget(bloomRT1);
          renderer.render(bloomScene, postCam);

          // Pass 2: Half -> Quarter Dual-Kawase Downsample
          bloomDownMat.uniforms.tInput.value = bloomRT1.texture;
          bloomDownMat.uniforms.uHalfPixel.value.set(0.5 / bloomRT1.width, 0.5 / bloomRT1.height);
          bloomQuad.material = bloomDownMat;
          renderer.setRenderTarget(bloomRT2);
          renderer.render(bloomScene, postCam);

          if (state.settings.quality === 'low') {
            // Fast 2-level pyramid on Low (Quarter -> Half upsample+combine)
            bloomUpMat.uniforms.tLowRes.value = bloomRT2.texture;
            bloomUpMat.uniforms.tHighRes.value = bloomRT1.texture;
            bloomUpMat.uniforms.uHalfPixel.value.set(0.5 / bloomRT2.width, 0.5 / bloomRT2.height);
            bloomUpMat.uniforms.uUpWeight.value = 0.58;
            bloomQuad.material = bloomUpMat;
            renderer.setRenderTarget(bloomUp1);
            renderer.render(bloomScene, postCam);
          } else {
            // Full 3-level AAA pyramid on Med/High (Quarter -> Eighth -> Quarter -> Half)
            bloomDownMat.uniforms.tInput.value = bloomRT2.texture;
            bloomDownMat.uniforms.uHalfPixel.value.set(0.5 / bloomRT2.width, 0.5 / bloomRT2.height);
            bloomQuad.material = bloomDownMat;
            renderer.setRenderTarget(bloomRT3);
            renderer.render(bloomScene, postCam);

            bloomUpMat.uniforms.tLowRes.value = bloomRT3.texture;
            bloomUpMat.uniforms.tHighRes.value = bloomRT2.texture;
            bloomUpMat.uniforms.uHalfPixel.value.set(0.5 / bloomRT3.width, 0.5 / bloomRT3.height);
            bloomUpMat.uniforms.uUpWeight.value = 0.64;
            bloomQuad.material = bloomUpMat;
            renderer.setRenderTarget(bloomUp2);
            renderer.render(bloomScene, postCam);

            bloomUpMat.uniforms.tLowRes.value = bloomUp2.texture;
            bloomUpMat.uniforms.tHighRes.value = bloomRT1.texture;
            bloomUpMat.uniforms.uHalfPixel.value.set(0.5 / bloomUp2.width, 0.5 / bloomUp2.height);
            bloomUpMat.uniforms.uUpWeight.value = 0.58;
            bloomQuad.material = bloomUpMat;
            renderer.setRenderTarget(bloomUp1);
            renderer.render(bloomScene, postCam);
          }
        }

        renderer.setRenderTarget(null);
        renderer.autoClear = true;
        renderer.render(postScene, postCam);
      } else {
        renderer.setRenderTarget(null);
        renderer.autoClear = true;
        renderer.render(scene, camera);
      }
    }

    return { resize, update, renderMainScene, applyColorGrade };
  })();

  /* ============================================================
     9. PLAYER CAR PHYSICS & RACE CONTROLLER
  ============================================================ */
  let activeCarObj = null;
  let currentCarSpec = CARS[0];

  const car = {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    heading: 0, // radians, 0 = -Z? Let's use standard forward = (sin(h), 0, cos(h))
    angularVel: 0,
    speed: 0,
    steerInput: 0,
    rpmNorm: 0.15,
    gear: 1,
    turbo: 0,
    slip: 0,
    trackIdx: 2,
    lateralOffset: 0,
    falling: false,
    fallTimer: 0,
    flameTimer: 0,
    shakeTime: 0,
    shakeAmt: 0,
    suspPitch: 0,
    suspRoll: 0,
    physLongG: 0,
    physLatG: 0,
    topSpeedKmh: 0,
    penaltiesSec: 0,
    sectorPassed: 0,
    raceTimeMs: 0,
    countdownTimer: 0,
    countdownStep: 0
  };

  const input = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    sliderSteer: 0 // -1..+1
  };

  function swapPlayerCar(index) {
    state.selectedCarIndex = index;
    currentCarSpec = CARS[index];
    if (activeCarObj) {
      scene.remove(activeCarObj.root);
    }
    activeCarObj = buildRallyCarMesh(currentCarSpec);
    scene.add(activeCarObj.root);
    placeCarAtFrame(3, true);
    updateMenuCarDisplay();
    writeSave();
  }

  function placeCarAtFrame(frameIdx, resetVelocity) {
    const f = trackFrames[Math.max(0, Math.min(TRACK_SAMPLES - 1, frameIdx))];
    car.trackIdx = f.idx;
    car.pos.copy(f.pos);
    car.pos.y += 0.08;
    car.heading = Math.atan2(f.tangent.x, f.tangent.z);
    car.lateralOffset = 0;
    car.falling = false;
    car.fallTimer = 0;
    if (resetVelocity) {
      car.vel.set(0, 0, 0);
      car.speed = 0;
      car.angularVel = 0;
      car.rpmNorm = 0.16;
      car.turbo = 0;
      car.slip = 0;
      car.suspPitch = 0;
      car.suspRoll = 0;
      car.physLongG = 0;
      car.physLatG = 0;
      if (typeof rallyPhys !== 'undefined' && rallyPhys.reset) rallyPhys.reset();
      if (typeof resetCameraRig === 'function') resetCameraRig();
    }
    syncCarVisuals(0.016, 0, 0);
  }

  // Scratch vectors (zero GC in loop)
  const _fwd = new THREE.Vector3();
  const _rgt = new THREE.Vector3();
  const _toCar = new THREE.Vector3();
  const _camTarget = new THREE.Vector3();
  const _camLook = new THREE.Vector3();
  const _pPos = new THREE.Vector3();
  const _pVel = new THREE.Vector3();

  function findNearestTrackFrame(pos, hintIdx) {
    let bestIdx = hintIdx;
    let bestDistSq = Infinity;
    const minI = Math.max(0, hintIdx - 18);
    const maxI = Math.min(TRACK_SAMPLES, hintIdx + 24);
    for (let i = minI; i <= maxI; i++) {
      const fp = trackFrames[i].pos;
      const dx = pos.x - fp.x;
      const dz = pos.z - fp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  let toastTimeout = null;
  function showToast(msg, bg) {
    const el = document.getElementById('toast-banner');
    el.textContent = msg;
    el.style.background = bg || 'rgba(230, 57, 70, 0.92)';
    el.style.opacity = '1';
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { el.style.opacity = '0'; }, 1800);
  }

  function resetCarOnTrack(withPenalty) {
    if (withPenalty) {
      car.penaltiesSec += 3.0;
      car.raceTimeMs += 3000;
      showToast('ВЫЛЕТ С ТРАССЫ! +3.0 СЕК', 'rgba(220, 38, 38, 0.94)');
    } else {
      showToast('ВОЗВРАТ НА ТРАССУ', 'rgba(56, 189, 248, 0.9)');
    }
    placeCarAtFrame(Math.max(3, car.trackIdx - 1), true);
  }

  // =========================================================================
  // 4-WHEEL 3D RALLY SIMCADE PHYSICS ENGINE (240 Hz Blueprint Implementation)
  // Full 4-wheel independent suspension + ARB + asymmetric dampers + bumpstops,
  // Pacejka B/C/E with rubber relaxation + Ackermann + friction ellipse + gravel dig,
  // 6-speed sequential + Turbo/ALS/Launch Control + 1.5-way LSD + Rally ABS/LFB,
  // Scandinavian Flick + Weight-Transfer Turn-In + Smart Counter-Steer & Spin Guard
  // =========================================================================
  const rallyPhys = (function createRallyPhysics240() {
    const SUBSTEP_MAX = 1 / 240;
    const GRAV = 9.81;

    // Group B 4WD Chassis Profile (VAZ-2108 Group B Rally #13)
    const ch = {
      mass: 1140.0,
      wheelBase: 2.46,
      cgFrontBias: 0.46,     // 54% Front / 46% Rear static weight
      halfTrackF: 0.78,
      halfTrackR: 0.78,
      hCg: 0.49,
      izFactor: 0.92,
      frontSplit: 0.40,      // 40/60 Group B 4WD split
      maxLockDeg: 36.0,
      wheelRadius: 0.315,
      wheelInertia: 1.15,
      redlineRpm: 7500.0,
      idleRpm: 1150.0,
      turboScale: 1.0,
      rPowerLock: 0.58,
      rCoastLock: 0.26,
      fPowerLock: 0.36,
      fCoastLock: 0.16,
      suspMul: 1.0,
      aeroScale: 1.0,
      gearRatios: [3.12, 2.15, 1.56, 1.22, 1.00, 0.84],
      finalDrive: 4.10
    };
    const b = ch.wheelBase * ch.cgFrontBias;
    const c = ch.wheelBase - b;
    const Iz = ch.izFactor * ch.mass * b * c;
    const Ix = ch.mass * 0.44;
    const Iy = ch.mass * 1.48 * Math.pow(ch.wheelBase / 2.46, 2);
    const weightShiftBase = c / ch.wheelBase; // 0.54 static front ratio
    const nomFz = (ch.mass * GRAV) * 0.25;

    // Suspension constants
    const restLen = 0.34;
    const maxTravel = 0.28;
    const eqComp = 0.135;

    // Surface profiles from Blueprint Section 6
    const SURFACES = {
      coastal: { muLat: 1.38, muLong: 1.30, B: 10.5, C: 1.50, E: 0.35, brakeBiasF: 0.66, gravelDig: 0.00, hydroplane: 0.00, springMul: 1.08, rollRes: 0.015 },
      alpine:  { muLat: 1.28, muLong: 1.22, B: 9.8,  C: 1.44, E: 0.25, brakeBiasF: 0.62, gravelDig: 0.22, hydroplane: 0.10, springMul: 1.00, rollRes: 0.018 },
      wet:     { muLat: 1.20, muLong: 1.14, B: 9.2,  C: 1.40, E: 0.20, brakeBiasF: 0.62, gravelDig: 0.25, hydroplane: 0.18, springMul: 0.98, rollRes: 0.020 },
      canyon:  { muLat: 1.18, muLong: 1.12, B: 8.2,  C: 1.24, E: -0.40, brakeBiasF: 0.62, gravelDig: 1.00, hydroplane: 0.00, springMul: 0.92, rollRes: 0.040 }
    };

    // Per-wheel persistent state (0=FL, 1=FR, 2=RL, 3=RR) — single unified `isFront` flag!
    const wheels = [
      { isFront: true,  signX: -1, comp: eqComp, compVel: 0, alphaLag: 0, omega: 0, fz: nomFz, kappa: 0, slipLat: 0 },
      { isFront: true,  signX:  1, comp: eqComp, compVel: 0, alphaLag: 0, omega: 0, fz: nomFz, kappa: 0, slipLat: 0 },
      { isFront: false, signX: -1, comp: eqComp, compVel: 0, alphaLag: 0, omega: 0, fz: nomFz, kappa: 0, slipLat: 0 },
      { isFront: false, signX:  1, comp: eqComp, compVel: 0, alphaLag: 0, omega: 0, fz: nomFz, kappa: 0, slipLat: 0 }
    ];
    const springForces = new Float64Array(4);
    const wheelTorques = new Float64Array(4);

    // Drivetrain, chassis & assist state
    const st = {
      gear: 1,          // 0 = R, 1..6 = forward
      rpm: ch.idleRpm,
      boost: 0.0,       // 0..1
      shiftCutTimer: 0.0,
      shiftCooldown: 0.0,
      revCutTimer: 0.0,
      alsPopQueue: 0,
      alsPopTimer: 0.0,
      prevThrottle: 0.0,
      centerDiffCoupling: 1.0,
      chassisPitch: 0.0,
      chassisPitchVel: 0.0,
      chassisRoll: 0.0,
      chassisRollVel: 0.0,
      aLongSmooth: 0.0,
      aLatSmooth: 0.0,
      frontFySmooth: 0.0,
      flickPreload: 0.0,
      flickTimer: 0.0,
      flickSign: 0,
      assistLevel: 0.85, // Mobile Simcade balance (0 = Pure Sim, 1 = Full Mobile Assist)
      lastDelta: 0.0,
      alsPoppedThisFrame: false
    };

    function pacejka(x, B, C, E) {
      const bx = B * x;
      return Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx))));
    }

    function engineNm(rpm) {
      // Punchy Group B 1.8T rally torque curve peaking ~340 Nm @ 5200 rpm
      const n = Math.max(0, Math.min(1, (rpm - 1100) / (ch.redlineRpm - 1100)));
      const base = 235 + 205 * Math.sin(Math.min(1, n * 1.18) * Math.PI * 0.78);
      const topTaper = n > 0.86 ? (1.0 - (n - 0.86) * 2.2) : 1.0;
      return Math.max(95, base * topTaper);
    }

    function reset() {
      st.gear = 1;
      st.rpm = ch.idleRpm;
      st.boost = 0.0;
      st.shiftCutTimer = 0.0;
      st.shiftCooldown = 0.0;
      st.revCutTimer = 0.0;
      st.alsPopQueue = 0;
      st.alsPopTimer = 0.0;
      st.prevThrottle = 0.0;
      st.centerDiffCoupling = 1.0;
      st.chassisPitch = 0.0;
      st.chassisPitchVel = 0.0;
      st.chassisRoll = 0.0;
      st.chassisRollVel = 0.0;
      st.aLongSmooth = 0.0;
      st.aLatSmooth = 0.0;
      st.frontFySmooth = 0.0;
      st.flickPreload = 0.0;
      st.flickTimer = 0.0;
      st.flickSign = 0;
      st.lastDelta = 0.0;
      st.alsPoppedThisFrame = false;
      for (let i = 0; i < 4; i++) {
        wheels[i].comp = eqComp;
        wheels[i].compVel = 0;
        wheels[i].alphaLag = 0;
        wheels[i].omega = 0;
        wheels[i].fz = nomFz;
        wheels[i].kappa = 0;
        wheels[i].slipLat = 0;
      }
    }

    // 1.5-way Mechanical LSD axle torque distributor
    function distributeAxleLSD(axleT, wL, wR, muLong, powerLock, coastLock, isDrive) {
      const capL = Math.max(40, wL.fz * muLong * ch.wheelRadius);
      const capR = Math.max(40, wR.fz * muLong * ch.wheelRadius);
      const lockRate = isDrive ? powerLock : coastLock;
      const absT = Math.abs(axleT);
      const signT = axleT >= 0 ? 1 : -1;
      const unloaded = Math.min(capL, capR);
      const loaded = Math.min(Math.max(capL, capR), unloaded + lockRate * Math.max(0, absT - 2 * unloaded));
      let tL, tR;
      if (absT <= 2 * unloaded) {
        tL = axleT * 0.5;
        tR = axleT * 0.5;
      } else if (capL <= capR) {
        tL = signT * unloaded;
        tR = signT * Math.min(loaded, absT - unloaded);
      } else {
        tR = signT * unloaded;
        tL = signT * Math.min(loaded, absT - unloaded);
      }
      // Viscous speed-difference lock
      const visc = (wR.omega - wL.omega) * (isDrive ? 14.0 : 7.0);
      return [tL + visc, tR - visc];
    }

    function step(dtIn, throttle, brake, hb, rawSteer, f, fNext, latOffset, isGravel, isSnow, wetMode, spec) {
      const dt = Math.min(0.05, Math.max(0.0005, dtIn));
      const substeps = Math.min(12, Math.max(4, Math.ceil(dt / SUBSTEP_MAX)));
      const subDt = dt / substeps;

      // Pick primary surface profile
      let surf = SURFACES.alpine;
      if (isGravel) surf = SURFACES.canyon;
      else if (wetMode === 'dry' && !isSnow) surf = SURFACES.coastal;
      else if (wetMode === 'wet') surf = SURFACES.wet;
      else if (isSnow) surf = SURFACES.alpine;

      // Smooth steering input (single linear layer — no double non-linearity!)
      const curSpd = Math.hypot(car.vel.x, car.vel.z);
      const spdNormSteer = Math.min(1, curSpd / 48.0);
      const steerRate = rawSteer !== 0 ? (9.8 - spdNormSteer * 3.0) : 14.0;
      car.steerInput += (rawSteer - car.steerInput) * Math.min(1, dt * steerRate);

      // ALS pop queue on sharp throttle lift above 3600 rpm
      st.alsPoppedThisFrame = false;
      if (st.prevThrottle > 0.55 && throttle < 0.15 && st.rpm > 3600 && st.boost > 0.25) {
        st.alsPopQueue = Math.min(4, st.alsPopQueue + 2 + Math.floor(Math.random() * 2));
        st.alsPopTimer = 0.02;
      }
      st.prevThrottle = throttle;
      if (st.alsPopQueue > 0) {
        st.alsPopTimer -= dt;
        if (st.alsPopTimer <= 0) {
          st.alsPopQueue--;
          st.alsPopTimer = 0.065 + Math.random() * 0.06;
          st.alsPoppedThisFrame = true;
        }
      }

      // Scandinavian Flick detector (Blueprint Sec 5.1)
      if (Math.abs(car.steerInput) > 0.45 && curSpd > 9.0) {
        const curSign = car.steerInput > 0 ? 1 : -1;
        if (st.flickSign !== 0 && curSign !== st.flickSign && st.flickTimer > 0) {
          st.flickPreload = Math.min(1.0, st.flickPreload + 0.85);
        } else if (st.flickSign === 0 || curSign === st.flickSign) {
          st.flickSign = curSign;
          st.flickTimer = 0.60;
        }
      }
      if (st.flickTimer > 0) {
        st.flickTimer -= dt;
        if (st.flickTimer <= 0) st.flickSign = 0;
      }

      const slopeSin = f.tangent.y;
      let vFwd = 0, vRight = 0;

      for (let s = 0; s < substeps; s++) {
        // Right-handed local basis matching alpine_rally_86:
        // fwd = (sin(h), 0, cos(h)), right = (-cos(h), 0, sin(h)), +angularVel = TURN LEFT
        const sinH = Math.sin(car.heading);
        const cosH = Math.cos(car.heading);
        const fwdX = sinH, fwdZ = cosH;
        const rgtX = -cosH, rgtZ = sinH;

        vFwd = car.vel.x * fwdX + car.vel.z * fwdZ;
        vRight = car.vel.x * rgtX + car.vel.z * rgtZ;
        const absVx = Math.abs(vFwd);

        // 1. Speed-sensitive lock + Smart Counter-Steer + Caster SAT (Blueprint Sec 5.3 & 8.2)
        const carSlipRad = absVx > 2.0 ? Math.atan2(vRight, absVx) : 0; // + = sliding right (nose left)
        const maxLockRad = (ch.maxLockDeg * Math.PI) / 180;
        // Steering opens full lock when counter-steering into a slide
        const isCounterSteer = (car.steerInput * carSlipRad) < -0.02;
        const speedLockScale = isCounterSteer
          ? 1.0 + (4.0 / ch.maxLockDeg)
          : Math.max(0.38, 1.0 - (absVx / (spec.maxSpeed || 56)) * 0.62);
        let baseDelta = car.steerInput * maxLockRad * speedLockScale;

        // Subtle Caster SAT from smoothed front lateral force + Counter-Steer Assist
        if (absVx > 3.5) {
          const assistGain = st.assistLevel * (hb ? 0.22 : (rawSteer === 0 ? 0.56 : 0.28));
          const counterAssistRad = Math.max(-0.28, Math.min(0.28, -carSlipRad * assistGain));
          const casterSatRad = Math.max(-0.07, Math.min(0.07, st.frontFySmooth * 0.000010));
          baseDelta += counterAssistRad + (rawSteer === 0 ? casterSatRad : casterSatRad * 0.35);
        }
        baseDelta = Math.max(-maxLockRad * 1.12, Math.min(maxLockRad * 1.12, baseDelta));
        st.lastDelta = baseDelta;

        // 2. 4-Wheel Independent Suspension + ARB + Aero Downforce (Blueprint Sec 2)
        const kSpring = (ch.mass * GRAV * 0.25 / eqComp) * surf.springMul * ch.suspMul;
        const cCrit = 2.0 * Math.sqrt(kSpring * ch.mass * 0.25);
        const cBump = 0.34 * cCrit;
        const cRebound = 0.68 * cCrit;
        const aeroDown = 0.58 * ch.aeroScale * vFwd * absVx;

        // Pitch/Roll geometric wheel compression from body inertia & road slope
        const compFilter = 1.0 - Math.exp(-subDt * 65.0);
        for (let i = 0; i < 4; i++) {
          const w = wheels[i];
          const lx = w.signX * (w.isFront ? ch.halfTrackF : ch.halfTrackR);
          const lz = w.isFront ? b : -c;
          // Target compression from static eq + chassis pitch/roll + subtle road micro-undulation
          const wx = car.pos.x + rgtX * lx + fwdX * lz;
          const wz = car.pos.z + rgtZ * lx + fwdZ * lz;
          const microBump = (Math.sin(wx * 0.45 + wz * 0.37) * 0.012 + Math.cos(wx * 0.88 - wz * 0.63) * 0.008) * (isGravel ? 2.4 : 1.0);
          const rawComp = eqComp - st.chassisPitch * lz - st.chassisRoll * lx + microBump;
          const clampedComp = Math.max(0.0, Math.min(maxTravel, rawComp));
          const prevComp = w.comp;
          w.comp += (clampedComp - w.comp) * compFilter;
          w.compVel = Math.max(-2.5, Math.min(2.5, (w.comp - prevComp) / subDt));

          let fSp = w.comp * kSpring;
          if (w.comp > 0.82 * maxTravel) {
            fSp += kSpring * 2.8 * (w.comp - 0.82 * maxTravel);
          }
          const dampC = w.compVel >= 0 ? cBump : cRebound;
          fSp += w.compVel * dampC;
          // Aero downforce: 21% per front wheel, 29% per rear wheel
          fSp += aeroDown * (w.isFront ? 0.21 : 0.29);
          springForces[i] = Math.max(220.0, fSp);
        }

        // Anti-Roll Bars (Blueprint Sec 2.3)
        const arbF = kSpring * 0.32 * (wheels[0].comp - wheels[1].comp);
        const arbR = kSpring * 0.24 * (wheels[2].comp - wheels[3].comp);
        wheels[0].fz = Math.max(200, springForces[0] + arbF);
        wheels[1].fz = Math.max(200, springForces[1] - arbF);
        wheels[2].fz = Math.max(200, springForces[2] + arbR);
        wheels[3].fz = Math.max(200, springForces[3] - arbR);

        // Dynamic load transfer from smoothed accelerations (ensures sharp trail-brake & lift-off response!)
        const dFzLong = (ch.mass * st.aLongSmooth * ch.hCg) / ch.wheelBase;
        const dFzLat = (ch.mass * st.aLatSmooth * ch.hCg) / (ch.halfTrackF * 2.0);
        wheels[0].fz = Math.max(220, wheels[0].fz - dFzLong * 0.5 - dFzLat * 0.48);
        wheels[1].fz = Math.max(220, wheels[1].fz - dFzLong * 0.5 + dFzLat * 0.48);
        wheels[2].fz = Math.max(220, wheels[2].fz + dFzLong * 0.5 - dFzLat * 0.52);
        wheels[3].fz = Math.max(220, wheels[3].fz + dFzLong * 0.5 + dFzLat * 0.52);

        // 3. Drivetrain, Sequential 6-Speed, Turbo/ALS & Launch Control (Blueprint Sec 4)
        if (st.shiftCutTimer > 0) st.shiftCutTimer = Math.max(0, st.shiftCutTimer - subDt);
        if (st.shiftCooldown > 0) st.shiftCooldown = Math.max(0, st.shiftCooldown - subDt);
        if (st.revCutTimer > 0) st.revCutTimer = Math.max(0, st.revCutTimer - subDt);

        const avgDrivenOmega = (wheels[0].omega + wheels[1].omega + wheels[2].omega + wheels[3].omega) * 0.25;
        const isReversing = (st.gear === 0);
        const curRatio = isReversing ? 3.25 : ch.gearRatios[Math.max(0, Math.min(5, st.gear - 1))];

        // Launch Control: handbrake/brake + full throttle at standstill (< 1.8 m/s)
        const isLaunch = (throttle > 0.7 && (hb > 0 || brake > 0) && absVx < 1.8 && !isReversing);
        if (isLaunch) {
          st.rpm += (5250 - st.rpm) * Math.min(1, subDt * 18);
          st.boost += (1.0 - st.boost) * Math.min(1, subDt * 10);
        } else {
          const wheelRpm = Math.abs(avgDrivenOmega) * curRatio * ch.finalDrive * (60 / (Math.PI * 2));
          const freeRpm = ch.idleRpm + throttle * 4200;
          const targetRpm = Math.max(ch.idleRpm, Math.max(wheelRpm, absVx < 2.0 ? freeRpm : wheelRpm));
          st.rpm += (Math.min(ch.redlineRpm + 250, targetRpm) - st.rpm) * Math.min(1, subDt * 22);

          // Asymmetric Turbo Spool + ALS Floor (3500+ rpm) + LFB spool
          const lfbActive = (throttle > 0.3 && brake > 0.2);
          const spoolTarget = throttle > 0.1
            ? (st.rpm > 4200 ? 1.0 : (st.rpm > 3400 ? (st.rpm - 3400) / 800 : 0.18))
            : (st.rpm > 3500 ? 0.38 : 0.0);
          const effectiveTarget = lfbActive ? Math.max(spoolTarget, 0.78) : spoolTarget;
          const spoolRate = effectiveTarget > st.boost ? (st.rpm > 4200 ? 7.5 : 3.2) : 2.8;
          st.boost += (effectiveTarget - st.boost) * Math.min(1, subDt * spoolRate);
        }

        // Sequential Auto-Shift with 55 ms torque cut & 0.28 s cooldown
        if (brake > 0 && throttle === 0 && vFwd < 0.5 && Math.hypot(vFwd, vRight) < 1.5) {
          st.gear = 0; // Reverse
        } else if (st.gear === 0 && throttle > 0) {
          st.gear = 1;
        } else if (st.gear >= 1 && st.shiftCooldown <= 0 && !isLaunch) {
          if (st.rpm > ch.redlineRpm * 0.94 && st.gear < 6 && throttle > 0.2) {
            st.gear++;
            st.shiftCutTimer = 0.055;
            st.shiftCooldown = 0.28;
          } else if (st.rpm < 3100 && st.gear > 1 && vFwd > 2.0) {
            st.gear--;
            st.shiftCooldown = 0.28;
          }
        }
        if (st.rpm >= ch.redlineRpm && st.revCutTimer <= 0) {
          st.revCutTimer = 0.035;
        }

        const cutMul = st.shiftCutTimer > 0 ? 0.08 : (st.revCutTimer > 0 ? 0.35 : 1.0);
        const turboMul = 1.0 + st.boost * 0.38 * ch.turboScale;
        const activeRatio = st.gear === 0 ? -3.1 : ch.gearRatios[Math.max(0, Math.min(5, st.gear - 1))];
        let totalDriveTorque = 0;
        if (st.gear === 0 && brake > 0 && throttle === 0) {
          totalDriveTorque = -engineNm(2600) * 2.6 * ch.finalDrive * 0.65;
        } else if (throttle > 0 && !isLaunch) {
          totalDriveTorque = engineNm(st.rpm) * turboMul * activeRatio * ch.finalDrive * 0.84 * throttle * cutMul;
        } else if (vFwd > 1.8 && throttle === 0 && brake === 0) {
          // Gear-scaled engine braking (triggers crisp Lift-Off weight transfer!)
          totalDriveTorque = -(36.0 + st.rpm * 0.012) * Math.abs(activeRatio) * ch.finalDrive * 0.32;
        }

        // Center diff decouples smoothly when handbrake is pulled!
        const targetCenter = hb ? 0.0 : 1.0;
        st.centerDiffCoupling += (targetCenter - st.centerDiffCoupling) * Math.min(1, subDt * 24.0);
        const frontTorque = totalDriveTorque * (hb ? 1.0 : ch.frontSplit);
        const rearTorque = totalDriveTorque * (1.0 - ch.frontSplit) * st.centerDiffCoupling;

        // 1.5-way Mechanical LSD per axle
        const isDrive = totalDriveTorque >= 0;
        const fSplit = distributeAxleLSD(frontTorque, wheels[0], wheels[1], surf.muLong, ch.fPowerLock, ch.fCoastLock, isDrive);
        const rSplit = distributeAxleLSD(rearTorque, wheels[2], wheels[3], surf.muLong, ch.rPowerLock, ch.rCoastLock, isDrive);
        wheelTorques[0] = fSplit[0];
        wheelTorques[1] = fSplit[1];
        wheelTorques[2] = rSplit[0];
        wheelTorques[3] = rSplit[1];

        // 4. Per-Wheel Pacejka B/C/E, Friction Ellipse, Rally ABS, LFB & Gravel Dig (Blueprint Sec 3)
        let sumFxBody = 0;
        let sumFyBody = 0;
        let tauYawTires = 0;
        let frontFySum = 0;
        const lfbBiasBonus = (throttle > 0.25 && brake > 0.25) ? 0.09 : 0.0;
        const effBrakeBiasF = Math.min(0.78, surf.brakeBiasF + lfbBiasBonus);
        const maxBrakeTot = 4600.0; // N*m total hydraulic braking capacity

        for (let i = 0; i < 4; i++) {
          const w = wheels[i];
          const lx = w.signX * (w.isFront ? ch.halfTrackF : ch.halfTrackR);
          const lz = w.isFront ? b : -c;

          // Ackermann geometry: inner front wheel turns 1.09x, outer 0.94x
          let deltaI = 0;
          if (w.isFront) {
            const isInner = (baseDelta > 0 && w.signX < 0) || (baseDelta < 0 && w.signX > 0);
            deltaI = baseDelta * (isInner ? 1.09 : 0.94);
          }

          // Contact patch velocity in car frame -> wheel frame
          const vWheelFwd = vFwd + car.angularVel * lx;
          const vWheelRight = vRight - car.angularVel * lz;
          const cd = Math.cos(deltaI);
          const sd = Math.sin(deltaI);
          const vWheelLong = vWheelFwd * cd - vWheelRight * sd;
          const vWheelLat  = vWheelFwd * sd + vWheelRight * cd;

          // Slip angle with tire relaxation length
          const alphaRaw = -Math.atan2(vWheelLat, Math.max(Math.abs(vWheelLong), 1.4));
          const relaxTau = Math.max(0.008, 0.34 / Math.max(absVx, 0.7));
          w.alphaLag += (alphaRaw - w.alphaLag) * Math.min(1, subDt / relaxTau);

          // Longitudinal slip ratio kappa
          const kappa = Math.max(-1.5, Math.min(1.5, (w.omega * ch.wheelRadius - vWheelLong) / Math.max(Math.abs(vWheelLong), 1.65)));
          w.kappa = kappa;
          w.slipLat = Math.abs(w.alphaLag);

          // Split-mu surface grip (road edge looseness + subtle hydroplaning on wet)
          const wheelLatAbs = Math.abs(latOffset + lx);
          const wheelOffRoad = wheelLatAbs > ROAD_HALF_WIDTH - 0.25;
          const edgeFactor = Math.max(0, Math.min(1, (wheelLatAbs - (ROAD_HALF_WIDTH - 1.2)) / 1.4));
          const hydroLoss = surf.hydroplane * Math.max(0, Math.min(1, (absVx - 6.0) / 20.0));
          const surfGrip = (wheelOffRoad ? 0.72 : (1.0 + 0.04 - edgeFactor * 0.14)) * (1.0 - hydroLoss);

          // Non-linear load sensitivity (Fz^0.88)
          const effectiveFz = nomFz * Math.pow(w.fz / nomFz, 0.88);
          const muLongI = surf.muLong * surfGrip;
          const muLatI = surf.muLat * surfGrip * (w.isFront ? 1.0 : (hb ? 1.0 : 1.04));

          // Pacejka Longitudinal force
          const fLongMax = effectiveFz * muLongI;
          const FxW = pacejka(kappa, 11.5, 1.55, 0.10) * fLongMax;

          // Friction ellipse + handbrake rear lateral cut
          const longUsage = Math.min(0.92, Math.abs(FxW) / Math.max(100, fLongMax));
          let latBudget = Math.sqrt(Math.max(0.24, 1.0 - 0.82 * longUsage * longUsage));
          if (!w.isFront && hb > 0) latBudget *= 0.24;

          // Pacejka Lateral force
          const bLat = w.isFront ? surf.B : surf.B * 0.94;
          const FyW = pacejka(w.alphaLag, bLat, surf.C, surf.E) * effectiveFz * muLatI * latBudget;

          // Rolling resistance + Gravel dig-in ("plough") when |alpha| > 10 deg
          const FrrW = -Math.sign(vWheelLong) * w.fz * surf.rollRes * Math.min(1, Math.abs(vWheelLong) / 1.2);
          let FdigLong = 0;
          let Fbuttress = 0;
          const absAlpha = Math.abs(w.alphaLag);
          if (surf.gravelDig > 0.01 && absAlpha > 0.175) {
            const digFactor = surf.gravelDig * Math.min(1.0, (absAlpha - 0.175) / 0.45);
            FdigLong = -Math.sign(vWheelLong) * effectiveFz * 0.16 * digFactor;
            if (w.isFront || !hb) {
              Fbuttress = Math.sign(w.alphaLag) * effectiveFz * 0.14 * digFactor;
            }
          }

          // Transform wheel forces back into car body frame (fwd, right)
          const FxTotal = FxW + FrrW + FdigLong;
          const FyTotal = FyW + Fbuttress;
          const FxBody = FxTotal * cd + FyTotal * sd;
          const FyBody = -FxTotal * sd + FyTotal * cd;

          sumFxBody += FxBody;
          sumFyBody += FyBody;
          tauYawTires += lx * FxBody - lz * FyBody;
          if (w.isFront) frontFySum += FyBody;

          // Wheel spin integration with Rally ABS (relieves brake torque up to -82% if kappa < -0.20)
          let brakeT = 0;
          if (brake > 0 && st.gear !== 0) {
            const axleShare = w.isFront ? (effBrakeBiasF * 0.5) : ((1.0 - effBrakeBiasF) * 0.5);
            const absMul = (kappa < -0.20 && absVx > 3.0) ? 0.18 : 1.0;
            brakeT = maxBrakeTot * axleShare * brake * absMul;
          }
          if (!w.isFront && hb > 0) {
            brakeT += 2600.0;
          }
          const omegaSign = w.omega !== 0 ? Math.sign(w.omega) : Math.sign(vWheelLong);
          const netWheelT = wheelTorques[i] - FxW * ch.wheelRadius - omegaSign * brakeT;
          w.omega += (netWheelT / ch.wheelInertia) * subDt;
          // Prevent brake from reversing wheel spin sign at standstill
          if ((brake > 0 || (!w.isFront && hb > 0)) && Math.abs(w.omega) < 1.8 && absVx < 1.2 && st.gear !== 0) {
            w.omega *= Math.exp(-25.0 * subDt);
          }
          w.omega = Math.max(-65, Math.min(220, w.omega));
        }

        // 5. Simcade Rally Layer: Scandinavian Flick, Weight-Transfer Turn-In & Spin Guard (Blueprint Sec 5)
        let extraYawTau = 0;

        // 5a. Weight-transfer front-end bite bonus (trail-braking & lift-off rotation)
        const frontFzSum = wheels[0].fz + wheels[1].fz;
        const totFzSum = frontFzSum + wheels[2].fz + wheels[3].fz;
        const frontWeightRatio = frontFzSum / Math.max(1000, totFzSum);
        if (frontWeightRatio > weightShiftBase + 0.01 && Math.abs(car.steerInput) > 0.1 && absVx > 6.0) {
          const wtGain = Math.min(0.14, frontWeightRatio - weightShiftBase);
          extraYawTau += car.steerInput * wtGain * 11500.0 * Math.min(1, absVx / 22.0);
        }

        // 5b. Scandinavian Flick impulse (fades cleanly by 34 deg slip)
        if (st.flickPreload > 0.01 && Math.abs(car.steerInput) > 0.25) {
          const slipFade = Math.max(0, 1.0 - Math.abs(carSlipRad) / 0.59);
          extraYawTau += Math.sign(car.steerInput) * st.flickPreload * 3800.0 * slipFade;
          st.flickPreload = Math.max(0, st.flickPreload - subDt * 2.8);
        }

        // 5c. Smart Spin Guard (only intervenes if slip exceeds 20 deg — or 34 deg with handbrake — AND spinning deeper)
        const spinThresh = hb ? 0.59 : 0.35;
        if (st.assistLevel > 0.01 && Math.abs(carSlipRad) > spinThresh && absVx > 5.0) {
          // carSlipRad > 0 means nose pointed left (sliding right); angularVel > 0 spins nose further left
          const spinningDeeper = (carSlipRad * car.angularVel) > 0;
          if (spinningDeeper) {
            const over = Math.abs(carSlipRad) - spinThresh;
            extraYawTau -= Math.sign(car.angularVel) * over * 9500.0 * st.assistLevel;
          }
        }

        // Aero drag & track slope gravity
        const aeroDrag = -0.42 * vFwd * absVx;
        const slopeForce = -ch.mass * GRAV * slopeSin * 0.60;
        const aLong = (sumFxBody + aeroDrag + slopeForce) / ch.mass;
        const aLat = sumFyBody / ch.mass;

        let yawAcc = (tauYawTires + extraYawTau) / Iz;
        const yawDamp = absVx < 3.0 ? 6.5 : (rawSteer === 0 && !hb ? 3.2 : 1.65);
        yawAcc -= car.angularVel * yawDamp;

        // Integrate velocities & yaw (centripetal coupling in local frame: +angularVel turns +fwd toward -right)
        vFwd   += (aLong - car.angularVel * vRight) * subDt;
        vRight += (aLat  + car.angularVel * vFwd) * subDt;
        car.angularVel += yawAcc * subDt;

        // Low-speed stability & standstill rest-clamp (Blueprint Sec 8.3)
        if (absVx < 2.4 && !hb) {
          vRight *= Math.exp(-6.5 * subDt);
        }
        if (absVx < 0.45 && throttle === 0 && (brake === 0 || st.gear !== 0)) {
          vFwd *= Math.exp(-10.0 * subDt);
          vRight *= Math.exp(-14.0 * subDt);
          car.angularVel *= Math.exp(-14.0 * subDt);
          for (let i = 0; i < 4; i++) wheels[i].omega *= Math.exp(-12.0 * subDt);
          if (Math.abs(vFwd) < 0.04) { vFwd = 0; vRight = 0; car.angularVel = 0; }
        }

        const maxSpd = spec.maxSpeed || 58.0;
        vFwd = Math.max(-15.0, Math.min(maxSpd, vFwd));
        car.angularVel = Math.max(-3.8, Math.min(3.8, car.angularVel));
        car.heading += car.angularVel * subDt;

        // Smooth accelerations & front lateral force
        const gLerp = Math.min(1, subDt * 12.0);
        st.aLongSmooth   += (Math.max(-20, Math.min(16, aLong)) - st.aLongSmooth) * gLerp;
        st.aLatSmooth    += (Math.max(-20, Math.min(20, aLat))  - st.aLatSmooth)  * gLerp;
        st.frontFySmooth += (frontFySum - st.frontFySmooth) * gLerp;

        // Chassis Pitch & Roll dynamics (Blueprint Sec 2.4)
        const fFront = springForces[0] + springForces[1];
        const fRear = springForces[2] + springForces[3];
        const fLeft = springForces[0] + springForces[2];
        const fRight = springForces[1] + springForces[3];
        const pitchTau = (fFront * b - fRear * c) * 0.16 + ch.mass * st.aLongSmooth * ch.hCg * 1.32 - st.chassisPitch * 18500 - st.chassisPitchVel * 4200;
        const rollTau  = (fRight - fLeft) * ch.halfTrackF * 0.16 + ch.mass * st.aLatSmooth * ch.hCg * 1.24 - st.chassisRoll * 16500 - st.chassisRollVel * 3200;
        st.chassisPitchVel += (pitchTau / Iy) * subDt;
        st.chassisPitch = Math.max(-0.34, Math.min(0.34, st.chassisPitch + st.chassisPitchVel * subDt));
        st.chassisRollVel  += (rollTau / Ix) * subDt;
        st.chassisRoll  = Math.max(-0.18, Math.min(0.18, st.chassisRoll + st.chassisRollVel * subDt));

        // Reconstruct world XZ velocity & advance position
        const nSinH = Math.sin(car.heading);
        const nCosH = Math.cos(car.heading);
        car.vel.x = nSinH * vFwd - nCosH * vRight;
        car.vel.z = nCosH * vFwd + nSinH * vRight;
        car.vel.y = 0;

        car.pos.x += car.vel.x * subDt;
        car.pos.z += car.vel.z * subDt;
      }

      // Sync public telemetry back to `car` for HUD, Camera, Audio, Particles & Visuals
      car.physLongG = st.aLongSmooth;
      car.physLatG = -st.aLatSmooth; // game visual roll convention
      car.suspPitch = Math.max(-0.085, Math.min(0.075, st.chassisPitch * 0.55));
      car.suspRoll = Math.max(-0.125, Math.min(0.125, -st.chassisRoll * 0.65));
      car.gear = st.gear;
      car.rpmNorm = Math.max(0.12, Math.min(1.0, (st.rpm - ch.idleRpm) / (ch.redlineRpm - ch.idleRpm)));
      car.turbo = Math.max(0, Math.min(1, st.boost));

      return { fwdSpeed: vFwd, latSpeed: -vRight, alsPop: st.alsPoppedThisFrame, avgOmega: (wheels[0].omega + wheels[1].omega + wheels[2].omega + wheels[3].omega) * 0.25 };
    }

    function syncWheelSpeeds(newSpeed) {
      const targetW = newSpeed / ch.wheelRadius;
      for (let i = 0; i < 4; i++) {
        wheels[i].omega = targetW;
        wheels[i].alphaLag *= 0.5;
      }
      st.aLatSmooth *= 0.4;
      st.aLongSmooth *= 0.4;
    }

    return { step, reset, syncWheelSpeeds, state: st, wheels };
  })();

  function updatePhysics(dt) {
    const spec = currentCarSpec.physics;

    if (car.falling) {
      car.fallTimer += dt;
      car.vel.y -= 24 * dt;
      car.pos.addScaledVector(car.vel, dt);
      activeCarObj.root.position.copy(car.pos);
      activeCarObj.root.rotation.x += 1.8 * dt;
      activeCarObj.root.rotation.z += 2.2 * dt;
      if (car.fallTimer > 1.05) {
        resetCarOnTrack(true);
      }
      return;
    }

    let rawSteer = 0;
    if (state.settings.steerMode === 'slider' && Math.abs(input.sliderSteer) > 0.04) {
      rawSteer = -input.sliderSteer;
    } else {
      if (input.left) rawSteer += 1;
      if (input.right) rawSteer -= 1;
    }

    const throttle = input.gas ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const hb = input.handbrake ? 1 : 0;

    // Track frame & surface lookup
    car.trackIdx = findNearestTrackFrame(car.pos, car.trackIdx);
    const f = trackFrames[car.trackIdx];
    const fNext = trackFrames[Math.min(TRACK_SAMPLES, car.trackIdx + 1)];

    _toCar.subVectors(car.pos, f.pos);
    const latOffset = _toCar.x * f.right.x + _toCar.z * f.right.z;
    car.lateralOffset = latOffset;

    const absLat = Math.abs(latOffset);
    const isGravel = absLat > ROAD_HALF_WIDTH - 0.35;
    const isSnow = f.snowFactor > 0.55;
    const wetMode = state.settings.roadWetness;

    // Run 240Hz 4-Wheel Rally Blueprint Physics Step
    const physOut = rallyPhys.step(dt, throttle, brake, hb, rawSteer, f, fNext, latOffset, isGravel, isSnow, wetMode, spec);
    if (!Number.isFinite(car.pos.x) || !Number.isFinite(car.pos.z) || !Number.isFinite(car.heading) || !Number.isFinite(car.vel.x) || !Number.isFinite(car.vel.z)) {
      rallyPhys.reset();
      resetCarOnTrack(false);
      return;
    }
    const fwdSpeed = physOut.fwdSpeed;
    const latSpeed = physOut.latSpeed;
    car.wheelAvgOmega = physOut.avgOmega;

    // Keep scratch basis synced for skidmarks & particles below (_rgt = Left vector in game convention)
    _fwd.set(Math.sin(car.heading), 0, Math.cos(car.heading));
    _rgt.set(Math.cos(car.heading), 0, -Math.sin(car.heading));

    // Project height smoothly onto track segment
    const segLen = f.pos.distanceTo(fNext.pos) || 1;
    const along = Math.max(0, Math.min(1, (_toCar.x * f.tangent.x + _toCar.z * f.tangent.z) / segLen));
    const groundY = f.pos.y + (fNext.pos.y - f.pos.y) * along;
    car.pos.y = groundY + 0.06;

    // Boundary Collisions (Rock Wall / Guardrail / Bridge Parapet / Dangerous Cliff Drop!)
    const wallSide = -f.cliffSide;
    const cliffSide = f.cliffSide;
    const maxWallLat = f.isTunnel ? ROAD_HALF_WIDTH - 0.7 : ROAD_HALF_WIDTH + 0.9;

    // 1. Inner Rock Wall or Tunnel Wall
    if (f.isBridge || f.isTunnel) {
      if (Math.abs(latOffset) > ROAD_HALF_WIDTH - 0.65) {
        const sign = Math.sign(latOffset);
        car.pos.addScaledVector(f.right, (sign * (ROAD_HALF_WIDTH - 0.65)) - latOffset);
        dampImpact(f.tangent, 0.78);
      }
    } else {
      // Inner mountain rock wall
      if (latOffset * wallSide > maxWallLat) {
        car.pos.addScaledVector(f.right, wallSide * (maxWallLat - latOffset * wallSide));
        dampImpact(f.tangent, 0.72);
      }

      // Outer cliff side
      if (latOffset * cliffSide > ROAD_HALF_WIDTH + 0.15) {
        if (f.hasGuardrail) {
          // Scrape guardrail with sparks!
          car.pos.addScaledVector(f.right, cliffSide * ((ROAD_HALF_WIDTH + 0.15) - latOffset * cliffSide));
          dampImpact(f.tangent, 0.82);
        } else if (latOffset * cliffSide > ROAD_HALF_WIDTH + 2.35) {
          // Plunged off the unguarded Alpine cliff!
          car.falling = true;
          car.fallTimer = 0;
          car.vel.y = -4;
          audio.playCrash(0.9);
          return;
        }
      }
    }

    // Telemetry
    car.speed = Math.hypot(car.vel.x, car.vel.z);
    const kmh = car.speed * 3.6;
    if (kmh > car.topSpeedKmh) car.topSpeedKmh = kmh;

    // Slip & particles
    car.slip = car.speed > 4 ? Math.min(1, Math.abs(latSpeed) / (car.speed * 0.55 + 2) + (hb ? 0.35 : 0)) : 0;

    const isWetStage = state.settings.roadWetness === 'wet';
    const isDampStage = state.settings.roadWetness === 'damp';
    const isHardSlide = (car.slip > 0.23 || hb || (brake > 0 && car.speed > 15)) && car.speed > 5.0;

    // 1. Persistent Twin Tire Skidmarks on Asphalt during Drift / Handbrake / Hard Braking
    if (isHardSlide && !isGravel) {
      const curL = _pPos.copy(car.pos).addScaledVector(_fwd, -1.35).addScaledVector(_rgt, -0.92);
      curL.y = car.pos.y + 0.05;
      const curR = _pVel.copy(car.pos).addScaledVector(_fwd, -1.35).addScaledVector(_rgt, 0.92);
      curR.y = car.pos.y + 0.05;
      if (skidActive && curL.distanceToSquared(prevSkidL) > 0.35 && curL.distanceToSquared(prevSkidL) < 25) {
        addSkidQuad(prevSkidL, curL, _rgt);
        addSkidQuad(prevSkidR, curR, _rgt);
        prevSkidL.copy(curL);
        prevSkidR.copy(curR);
      } else if (!skidActive) {
        prevSkidL.copy(curL);
        prevSkidR.copy(curR);
        skidActive = true;
      }
    } else {
      skidActive = false;
    }

    // 2. Thick Billowing Dual-Wheel Tire Smoke, Gravel Plumes & Flying Stones/Snow Chunks!
    if ((isHardSlide || isGravel) && car.speed > 5.0) {
      const rate = (car.slip > 0.36 || hb) ? 1.0 : 0.72;
      if (Math.random() < rate) {
        for (const side of [-0.92, 0.92]) {
          _pPos.copy(car.pos).addScaledVector(_fwd, -1.55).addScaledVector(_rgt, side);
          _pPos.y += 0.22;
          _pVel.copy(car.vel).multiplyScalar(0.24);
          _pVel.x += (Math.random() - 0.5) * 3.0;
          _pVel.y += 1.5 + Math.random() * 1.8;
          _pVel.z += (Math.random() - 0.5) * 3.0;
          const pCol = isSnow ? 0xf6faff : (isGravel ? 0xa39782 : 0xe8edf5);
          spawnParticle(_pPos, _pVel, pCol, isGravel ? 1.1 : 1.35, isGravel ? 0.85 : 1.25, {
            grow: 3.1, gravity: isGravel ? -1.4 : 1.2, drag: 1.7, alpha: isGravel ? 0.62 : 0.64, kind: 0
          });
          // Kick up actual tumbling gravel pebbles or snow clods!
          if ((isGravel || isSnow) && Math.random() < 0.7) {
            _pVel.copy(car.vel).multiplyScalar(0.18).addScaledVector(_fwd, -6.5 - Math.random() * 5.5);
            _pVel.x += (Math.random() - 0.5) * 4.5;
            _pVel.y += 3.2 + Math.random() * 3.6;
            _pVel.z += (Math.random() - 0.5) * 4.5;
            spawnParticle(_pPos, _pVel, isSnow ? 0xf8fbff : 0x5c574f, 0.24 + Math.random() * 0.14, 0.65 + Math.random() * 0.3, {
              grow: 0.0, gravity: -19.5, drag: 0.4, alpha: 0.95, kind: 2, groundY: car.pos.y + 0.06
            });
          }
        }
      }
    }

    // 3. Dramatic High-Speed Wet Road Rooster-Tail Spray Plumes behind Rear Tires
    if ((isWetStage || (isDampStage && car.speed > 20)) && car.speed > 11 && Math.random() < (isWetStage ? 0.95 : 0.55)) {
      for (const side of [-0.92, 0.92]) {
        if (!isWetStage && Math.random() > 0.5) continue;
        _pPos.copy(car.pos).addScaledVector(_fwd, -1.78).addScaledVector(_rgt, side);
        _pPos.y += 0.36;
        _pVel.copy(car.vel).multiplyScalar(0.32);
        _pVel.y += 2.6 + (car.speed / 28) * 2.2;
        _pVel.x += (Math.random() - 0.5) * 2.1;
        _pVel.z += (Math.random() - 0.5) * 2.1;
        spawnParticle(_pPos, _pVel, 0xdbe9f7, 1.2, 0.78, {
          grow: 2.8, gravity: -3.8, drag: 2.0, alpha: isWetStage ? 0.54 : 0.34, kind: 0
        });
      }
    }

    // 4. High-Altitude Alpine Wind Spindrift (Позёмка) sweeping low across snow switchbacks
    if (isSnow && Math.random() < 0.35) {
      _pPos.copy(car.pos).addScaledVector(_fwd, 12 + Math.random() * 18).addScaledVector(_rgt, -8 + Math.random() * 16);
      _pPos.y += 0.35;
      _pVel.set(7.5 + Math.random() * 3.5, 0.4, 2.5 + Math.random() * 2.0);
      spawnParticle(_pPos, _pVel, 0xf2f7ff, 1.9, 1.35, {
        grow: 2.2, gravity: -0.2, drag: 0.4, alpha: 0.28, kind: 0
      });
    }

    // Sequential 6-Speed, RPM & Turbo/ALS Pops driven directly by 240Hz Rally Blueprint Physics
    if (physOut.alsPop && car.flameTimer <= 0) {
      car.flameTimer = 0.15; // Exhaust backfire flame + glowing embers!
      for (let e = 0; e < 7; e++) {
        _pPos.copy(car.pos).addScaledVector(_fwd, -2.1).addScaledVector(_rgt, 0.45);
        _pPos.y += 0.34;
        _pVel.copy(car.vel).multiplyScalar(0.4).addScaledVector(_fwd, -6 - Math.random() * 6);
        _pVel.x += (Math.random() - 0.5) * 2.5;
        _pVel.y += 0.8 + Math.random() * 1.8;
        _pVel.z += (Math.random() - 0.5) * 2.5;
        spawnParticle(_pPos, _pVel, e % 2 === 0 ? 0xff7b00 : 0xffd166, 0.26, 0.32 + Math.random() * 0.18, {
          grow: -0.4, gravity: -9.5, drag: 1.2, alpha: 0.95, kind: 1, groundY: car.pos.y + 0.05
        });
      }
    }
    // car.turbo driven directly by rallyPhys 240Hz turbo/ALS simulation

    if (car.flameTimer > 0) car.flameTimer -= dt;
    if (car.shakeTime > 0) car.shakeTime -= dt;

    // Audio
    audio.updateEngine(car.rpmNorm, throttle, car.turbo, car.slip, isGravel, spec.engineBaseHz, true);

    // Visual chassis suspension & wheels
    syncCarVisuals(dt, throttle, brake);

    // Sector splits & Finish check
    const progress = car.trackIdx / (TRACK_SAMPLES - 6);
    if (progress >= 0.25 && car.sectorPassed < 1) {
      car.sectorPassed = 1;
      audio.playBeep(880, 0.12);
      showToast('СЕКТОР 1 • ' + formatTime(car.raceTimeMs), 'rgba(34, 197, 94, 0.9)');
    } else if (progress >= 0.50 && car.sectorPassed < 2) {
      car.sectorPassed = 2;
      audio.playBeep(880, 0.12);
      showToast('СЕКТОР 2 • ' + formatTime(car.raceTimeMs), 'rgba(34, 197, 94, 0.9)');
    } else if (progress >= 0.75 && car.sectorPassed < 3) {
      car.sectorPassed = 3;
      audio.playBeep(880, 0.12);
      showToast('СЕКТОР 3 • ' + formatTime(car.raceTimeMs), 'rgba(34, 197, 94, 0.9)');
    } else if (car.trackIdx >= TRACK_SAMPLES - 7) {
      finishRace();
    }
  }

  function dampImpact(tangent, keepFactor) {
    const prevSpd = Math.hypot(car.vel.x, car.vel.z);
    // Project velocity along road tangent so car never gets stuck
    const dot = car.vel.x * tangent.x + car.vel.z * tangent.z;
    car.vel.x = tangent.x * dot * keepFactor;
    car.vel.z = tangent.z * dot * keepFactor;
    car.angularVel *= 0.45;
    if (typeof rallyPhys !== 'undefined' && rallyPhys.syncWheelSpeeds) {
      rallyPhys.syncWheelSpeeds(Math.hypot(car.vel.x, car.vel.z));
    }
    if (prevSpd > 9) {
      car.shakeTime = 0.22;
      car.shakeAmt = Math.min(0.65, prevSpd / 45);
      audio.playCrash(prevSpd / 45);
      // Molten metallic collision sparks with gravity & asphalt bounce
      const sparkCount = Math.min(20, 8 + Math.floor(prevSpd * 0.3));
      for (let sp = 0; sp < sparkCount; sp++) {
        _pPos.copy(car.pos);
        _pPos.y += 0.55 + Math.random() * 0.3;
        _pVel.set(
          car.vel.x * 0.45 + (Math.random() - 0.5) * 11,
          2.2 + Math.random() * 5.2,
          car.vel.z * 0.45 + (Math.random() - 0.5) * 11
        );
        spawnParticle(_pPos, _pVel, sp % 3 === 0 ? 0xfff3b0 : 0xff9f1c, 0.24 + Math.random() * 0.14, 0.42 + Math.random() * 0.35, {
          grow: -0.35, gravity: -16.5, drag: 0.6, alpha: 1.0, kind: 1, groundY: car.pos.y + 0.06
        });
      }
    }
  }

  function syncCarVisuals(dt, throttle, brake) {
    if (!activeCarObj) return;
    const f = trackFrames[car.trackIdx];
    activeCarObj.root.position.copy(car.pos);
    // Feed live VAZ-2108 world position & horizontal basis into Road Analytical Contact AO shader
    sharedCarAOPosUniform.value.set(car.pos.x, car.pos.y, car.pos.z, car.falling ? 0.0 : 1.0);
    const _aoCosH = Math.cos(car.heading);
    const _aoSinH = Math.sin(car.heading);
    sharedCarAOBasisUniform.value.set(-_aoCosH, _aoSinH, -_aoSinH, -_aoCosH);

    // Physics-driven spring-damped body pitch (nose dive / squat) & roll (lateral weight transfer)
    const slopePitch = Math.asin(Math.max(-0.4, Math.min(0.4, f.tangent.y)));
    // Suspension pitch & roll come straight from the 240Hz 4-wheel strut + ARB model
    if (typeof rallyPhys === 'undefined') {
      const targetPitch = Math.max(-0.068, Math.min(0.055, (car.physLongG || 0) * 0.0046));
      const targetRoll  = Math.max(-0.115, Math.min(0.115, (car.physLatG  || 0) * 0.0078));
      const suspK = Math.min(1, dt * 9.5);
      car.suspPitch = (car.suspPitch || 0) + (targetPitch - (car.suspPitch || 0)) * suspK;
      car.suspRoll  = (car.suspRoll  || 0) + (targetRoll  - (car.suspRoll  || 0)) * suspK;
    }
    activeCarObj.root.rotation.set(0, car.heading + Math.PI, 0);
    const _sPitch = Number.isFinite(car.suspPitch) ? car.suspPitch : 0;
    const _sRoll = Number.isFinite(car.suspRoll) ? car.suspRoll : 0;
    activeCarObj.chassis.rotation.x = slopePitch + _sPitch;
    activeCarObj.chassis.rotation.z = -_sRoll;

    // Spin wheels & steer front wheels
    const wheelSpin = car.speed * dt * 2.8;
    for (let i = 0; i < activeCarObj.wheels.length; i++) {
      activeCarObj.wheels[i].rotation.x -= wheelSpin;
    }
    for (let i = 0; i < activeCarObj.frontPivots.length; i++) {
      activeCarObj.frontPivots[i].rotation.y = car.steerInput * 0.45;
    }

    // Brake lights, crimson road spill & exhaust backfire volumetric flash
    const isFlaming = car.flameTimer > 0;
    activeCarObj.brakeMat.color.setHex(brake ? 0xff2430 : 0x8a1c1c);
    if (activeCarObj.brakeHaloMat) {
      activeCarObj.brakeHaloMat.opacity = brake ? 0.94 : 0.26;
    }
    if (activeCarObj.brakePoolMat) {
      activeCarObj.brakePoolMat.opacity = brake ? (f.isTunnel ? 0.62 : 0.42) : (f.isTunnel ? 0.18 : 0.08);
    }
    // Dynamically intensify volumetric headlight cones + real PointLight in tunnel or sunset/sunrise
    const skyBoost = state.settings.skyPreset === 'sunset' ? 1.52 : (state.settings.skyPreset === 'golden' ? 1.05 : 0.52);
    const tunBoost = f.isTunnel ? 2.25 : 1.0;
    volSharedUniforms.uHeadlightBoost.value = skyBoost * tunBoost;
    volSharedUniforms.uCarY.value = car.pos.y;
    if (activeCarObj.roadGlowMat) {
      activeCarObj.roadGlowMat.opacity = Math.min(0.82, 0.26 * skyBoost * tunBoost);
    }

    // Drive real dynamic rally headlight PointLight ahead of bumper (lights up tunnel walls & rock cliffs!)
    _fwd.set(Math.sin(car.heading), 0, Math.cos(car.heading));
    carHeadlightLight.position.set(
      car.pos.x + _fwd.x * 7.8,
      car.pos.y + 1.55,
      car.pos.z + _fwd.z * 7.8
    );
    if (state.settings.quality === 'potato') {
      carHeadlightLight.intensity = f.isTunnel ? 1.8 : 0.0;
      carRearLight.intensity = 0.0;
      tunnelSodiumLight.intensity = 0.0;
    } else {
      carHeadlightLight.intensity = f.isTunnel ? 3.2 : (state.settings.skyPreset === 'sunset' ? 1.55 : (state.settings.skyPreset === 'golden' ? 0.95 : 0.35));

      // Drive rear volumetric PointLight (crimson brake bounce OR fiery orange turbo anti-lag flash!)
      carRearLight.position.set(
        car.pos.x - _fwd.x * 2.8,
        car.pos.y + 0.72,
        car.pos.z - _fwd.z * 2.8
      );
      if (isFlaming) {
        carRearLight.color.setHex(0xff7a1a);
        carRearLight.intensity = 2.6;
      } else if (brake) {
        carRearLight.color.setHex(0xff1e2d);
        carRearLight.intensity = f.isTunnel ? 2.1 : 1.15;
      } else {
        carRearLight.intensity = f.isTunnel ? 0.45 : 0.0;
      }

      // Drive traveling overhead Tunnel Sodium PointLight (casts moving amber highlights across car hood & roof!)
      if (f.isTunnel && buildBridgeAndTunnel.lampPositions && buildBridgeAndTunnel.lampPositions.length) {
        let bestLamp = null, bestD2 = 1e9;
        for (let li = 0; li < buildBridgeAndTunnel.lampPositions.length; li++) {
          const lp = buildBridgeAndTunnel.lampPositions[li];
          const d2 = lp.distanceToSquared(car.pos);
          if (d2 < bestD2) { bestD2 = d2; bestLamp = lp; }
        }
        if (bestLamp) {
          tunnelSodiumLight.position.copy(bestLamp);
          tunnelSodiumLight.intensity = 3.4;
        }
      } else {
        tunnelSodiumLight.intensity = 0.0;
      }
    }
    activeCarObj.flame.visible = car.flameTimer > 0;
    if (activeCarObj.contactAOGroup) activeCarObj.contactAOGroup.visible = !car.falling;

    // Forward-Biased Texel-Snapped Shadow Frustum (70% resolution ahead of car, zero shadow swimming!)
    const shadowRes = sunLight.shadow.mapSize.width || 1536;
    const texelWorld = (sBounds * 2) / shadowRes;
    const shBiasX = -Math.sin(car.heading) * 11.0;
    const shBiasZ = -Math.cos(car.heading) * 11.0;
    const snapX = Math.round((car.pos.x + shBiasX) / texelWorld) * texelWorld;
    const snapY = Math.round(car.pos.y / texelWorld) * texelWorld;
    const snapZ = Math.round((car.pos.z + shBiasZ) / texelWorld) * texelWorld;
    sunLight.target.position.set(snapX, snapY, snapZ);
    sunLight.position.set(
      snapX + activeSunDir.x * 155,
      snapY + Math.max(0.32, activeSunDir.y) * 155,
      snapZ + activeSunDir.z * 155
    );
    sunLight.target.updateMatrixWorld();
    if (csmRig) csmRig.update(car.pos, car.heading, activeSunDir);
  }

  /* ============================================================
     10. AAA DYNAMIC SPRING-ARM RALLY CAMERA RIG (CLOSE & SILKY SMOOTH)
         - Tight heroic close-chase framing (car stays large & grounded)
         - Critically-damped smooth G-force breathing (accel stretch / brake dive)
         - Silky smoothed look-at target + gentle drift swing & apex look-ahead
         - Subtle horizon roll, overdamped gear-shift impulse & smooth surface vibe
  ============================================================ */
  let showcaseAngle = 0.7;

  const camRig = {
    inited: false,
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    smoothHeadingX: 0,
    smoothHeadingZ: -1,
    prevSpeed: 0,
    prevGear: 1,
    prevFlame: false,
    longG: 0,
    shiftKick: 0,
    shiftKickVel: 0,
    latLag: 0,
    rollAngle: 0,
    lookAheadSide: 0,
    tunnelBlend: 0,
    fovKick: 0,
    rumblePhase: 0,
    shakePhase: 0
  };
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3(0, 1, 0);
  const _camForward = new THREE.Vector3();

  function resetCameraRig() {
    camRig.inited = false;
    camRig.longG = 0;
    camRig.shiftKick = 0;
    camRig.shiftKickVel = 0;
    camRig.latLag = 0;
    camRig.rollAngle = 0;
    camRig.lookAheadSide = 0;
    camRig.fovKick = 0;
    camRig.prevSpeed = 0;
    camRig.prevGear = 1;
    camRig.prevFlame = false;
  }

  function updateCamera(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (state.mode === 'menu' || state.mode === 'garage') {
      camRig.inited = false;
      camera.up.set(0, 1, 0);
      showcaseAngle += safeDt * 0.25;
      const dist = state.mode === 'garage' ? 5.2 : 6.4;
      const elev = state.mode === 'garage' ? 1.65 : 2.05;
      const offsetX = state.mode === 'menu' ? -1.15 : 0;
      camera.position.set(
        car.pos.x + Math.sin(showcaseAngle) * dist + offsetX,
        car.pos.y + elev,
        car.pos.z + Math.cos(showcaseAngle) * dist
      );
      camera.lookAt(car.pos.x, car.pos.y + 0.72, car.pos.z);
      camera.fov += (54 - camera.fov) * (1 - Math.exp(-safeDt * 4.5));
      camera.updateProjectionMatrix();
      return;
    }

    const f = trackFrames[car.trackIdx];
    const fAhead = trackFrames[Math.min(TRACK_SAMPLES, car.trackIdx + 12)];

    _fwd.set(Math.sin(car.heading), 0, Math.cos(car.heading));
    _camRight.set(_fwd.z, 0, -_fwd.x);

    // 1. Silky-smoothed longitudinal G-force (gentle breathing, zero spikes)
    const rawAccel = (car.speed - camRig.prevSpeed) / safeDt;
    camRig.prevSpeed = car.speed;
    const clampedG = Math.max(-18, Math.min(18, rawAccel));
    camRig.longG += (clampedG - camRig.longG) * (1 - Math.exp(-safeDt * 3.4));

    // 2. Subtle critically-overdamped gear-shift & anti-lag pulse
    if (car.gear > camRig.prevGear && car.speed > 10) {
      camRig.shiftKickVel += 0.85;
      camRig.fovKick = Math.min(1.6, camRig.fovKick + 0.9);
    }
    const isFlamingNow = car.flameTimer > 0;
    if (isFlamingNow && !camRig.prevFlame) {
      camRig.shiftKickVel += 0.45;
      camRig.fovKick = Math.min(1.6, camRig.fovKick + 0.5);
    }
    camRig.prevGear = car.gear;
    camRig.prevFlame = isFlamingNow;

    const kSpring = 32.0, kDamp = 11.8;
    camRig.shiftKickVel += (-kSpring * camRig.shiftKick - kDamp * camRig.shiftKickVel) * safeDt;
    camRig.shiftKick += camRig.shiftKickVel * safeDt;
    camRig.fovKick *= Math.exp(-safeDt * 4.8);

    // 3. Responsive AAA Rally Chase Heading (stays locked behind car through hairpins & drifts!)
    const speedNorm = Math.min(1, car.speed / 54);
    const vLen = Math.hypot(car.vel.x, car.vel.z);
    let targetDirX = _fwd.x;
    let targetDirZ = _fwd.z;
    let latVel = 0;
    if (vLen > 4.5) {
      const vx = car.vel.x / vLen;
      const vz = car.vel.z / vLen;
      latVel = car.vel.x * _camRight.x + car.vel.z * _camRight.z;
      // Only subtle 18% velocity blend so camera actively rotates WITH the car's nose into every drift!
      const driftBlend = Math.min(0.18, (0.06 + car.slip * 0.14) * Math.min(1, vLen / 18));
      targetDirX = _fwd.x * (1 - driftBlend) + vx * driftBlend;
      targetDirZ = _fwd.z * (1 - driftBlend) + vz * driftBlend;
      const tLen = Math.hypot(targetDirX, targetDirZ) || 1;
      targetDirX /= tLen;
      targetDirZ /= tLen;
    }

    if (!camRig.inited) {
      camRig.smoothHeadingX = _fwd.x;
      camRig.smoothHeadingZ = _fwd.z;
    } else {
      const followRate = 9.5 + speedNorm * 3.5 + Math.min(4.0, car.slip * 5.0);
      const alphaH = 1 - Math.exp(-safeDt * followRate);
      camRig.smoothHeadingX += (targetDirX - camRig.smoothHeadingX) * alphaH;
      camRig.smoothHeadingZ += (targetDirZ - camRig.smoothHeadingZ) * alphaH;
      const sLen = Math.hypot(camRig.smoothHeadingX, camRig.smoothHeadingZ) || 1;
      camRig.smoothHeadingX /= sLen;
      camRig.smoothHeadingZ /= sLen;
    }
    _camForward.set(camRig.smoothHeadingX, 0, camRig.smoothHeadingZ);

    // 4. Tight lateral framing + active apex look-ahead into turns & drifts
    const targetLatLag = car.steerInput * (0.16 + speedNorm * 0.20) + Math.max(-0.30, Math.min(0.30, latVel * 0.018));
    camRig.latLag += (targetLatLag - camRig.latLag) * (1 - Math.exp(-safeDt * 6.0));

    const curveLook = Math.max(-1, Math.min(1, (fAhead.curvature || 0) * 6.0));
    const targetLookSide = car.steerInput * (1.25 + speedNorm * 1.05) + curveLook * 1.45 * speedNorm;
    camRig.lookAheadSide += (targetLookSide - camRig.lookAheadSide) * (1 - Math.exp(-safeDt * 5.5));

    // 5. Tunnel smooth lowering (activates early on portal approach so camera stays cleanly inside tunnel bore!)
    const targetTunnel = (f.isTunnel || f.tunnelBlend > 0.12) ? 1.0 : 0.0;
    camRig.tunnelBlend += (targetTunnel - camRig.tunnelBlend) * (1 - Math.exp(-safeDt * 5.5));

    // 6. Refined micro-rumble (smooth sine waves, never harsh or jittery)
    camRig.rumblePhase += safeDt * (12 + car.speed * 0.55);
    const isOffRoad = Math.abs(car.lateralOffset) > ROAD_HALF_WIDTH - 0.65;
    const surfaceAmp = (speedNorm * speedNorm * 0.011) + (isOffRoad ? Math.min(0.036, speedNorm * 0.048) : 0) + (car.slip * 0.014);
    const rumbleX = Math.sin(camRig.rumblePhase * 1.5) * surfaceAmp;
    const rumbleY = (Math.sin(camRig.rumblePhase * 2.4) * 0.65 + Math.cos(camRig.rumblePhase * 4.1) * 0.35) * surfaceAmp;

    // 7. Gentle Horizon Dutch Roll (buttery ±2.4 deg max)
    const targetRoll = (car.steerInput * 0.026 * speedNorm) + Math.max(-0.032, Math.min(0.032, latVel * 0.0015));
    camRig.rollAngle += (targetRoll - camRig.rollAngle) * (1 - Math.exp(-safeDt * 3.8));

    // Smooth continuous-wave impact shake (zero random teleports!)
    camRig.shakePhase += safeDt * 34.0;
    let shakeX = 0, shakeY = 0, shakeRoll = 0;
    if (car.shakeTime > 0) {
      const s = car.shakeAmt * Math.min(1, car.shakeTime * 4.2) * 0.48;
      shakeX = Math.sin(camRig.shakePhase * 1.1) * s;
      shakeY = Math.cos(camRig.shakePhase * 1.55) * s * 0.8;
      shakeRoll = Math.sin(camRig.shakePhase * 0.85) * s * 0.09;
    }

    if (state.camMode === 2) {
      // Smooth Hood / Bonnet Cam
      const hoodBrakeDip = Math.max(-0.09, Math.min(0.07, camRig.longG * 0.0032));
      _camTarget.copy(car.pos)
        .addScaledVector(_fwd, 0.54 - camRig.shiftKick * 0.04)
        .addScaledVector(_camRight, -camRig.latLag * 0.08);
      _camTarget.y += 1.40 + hoodBrakeDip + rumbleY * 0.55 + shakeY * 0.28;
      _camTarget.x += rumbleX * 0.45 + shakeX * 0.28;

      camera.position.copy(_camTarget);
      _camLook.copy(car.pos)
        .addScaledVector(_fwd, 26)
        .addScaledVector(_camRight, camRig.lookAheadSide * 0.75);
      _camLook.y += 1.15 + f.tangent.y * 16 + hoodBrakeDip * 1.8;

      if (!camRig.inited) { camRig.look.copy(_camLook); camRig.inited = true; }
      else { camRig.look.lerp(_camLook, 1 - Math.exp(-safeDt * 12.0)); }

      const totalRoll = camRig.rollAngle * 0.75 + shakeRoll;
      _camUp.set(Math.sin(totalRoll), Math.cos(totalRoll), 0);
      camera.up.copy(_camUp);
      camera.lookAt(camRig.look);
    } else {
      // Close Heroic Chase (0) & Medium-Far Chase (1)
      const isClose = state.camMode === 0;
      const baseDist = isClose ? 4.85 : 6.65;
      const baseHeight = isClose ? 2.02 : 2.92;

      // Subtle, controlled G-force stretch/dive so car ALWAYS stays close & commanding
      const gStretch = Math.max(-0.26, Math.min(0.24, camRig.longG * 0.011 + car.turbo * 0.10));
      const dynDist = baseDist + gStretch + camRig.shiftKick * 0.16 - camRig.tunnelBlend * 0.42;
      const dynHeight = baseHeight
        - Math.max(0, gStretch * 0.12)
        + Math.min(0.16, Math.max(0, -camRig.longG * 0.008))
        - camRig.tunnelBlend * 0.30
        + Math.max(-0.32, Math.min(0.32, -f.tangent.y * 1.5));

      _camTarget.copy(car.pos)
        .addScaledVector(_camForward, -dynDist)
        .addScaledVector(_camRight, -camRig.latLag);
      _camTarget.y += dynHeight;

      const minSafeY = car.pos.y + 1.08;
      if (_camTarget.y < minSafeY) _camTarget.y = minSafeY;

      // Cliff/Terrain Anti-Clipping (strictly disabled near/inside tunnel so mountain roof NEVER pushes camera into ceiling!)
      const camQ = (typeof queryNearestTrack === 'function') ? queryNearestTrack(_camTarget.x, _camTarget.z) : null;
      const inTunnelZone = f.isTunnel || f.tunnelBlend > 0.05 || camRig.tunnelBlend > 0.05 || (camQ && (camQ.frame.isTunnel || camQ.frame.tunnelBlend > 0.05));
      if (inTunnelZone) {
        // Keep camera safely centered & below the 6.35m tunnel arch
        const maxTunY = car.pos.y + 2.35;
        if (_camTarget.y > maxTunY) _camTarget.y = maxTunY;
      } else if (typeof sampleAlpineTerrainY === 'function') {
        const terrAtCam = sampleAlpineTerrainY(_camTarget.x, _camTarget.z, camQ);
        if (terrAtCam + 1.15 > _camTarget.y) {
          const pull = Math.min(0.65, (terrAtCam + 1.15 - _camTarget.y) * 0.22);
          _camTarget.x += (f.pos.x - _camTarget.x) * pull;
          _camTarget.z += (f.pos.z - _camTarget.z) * pull;
          const terrAfter = sampleAlpineTerrainY(_camTarget.x, _camTarget.z);
          if (terrAfter + 1.10 > _camTarget.y) {
            _camTarget.y = Math.min(car.pos.y + 4.2, terrAfter + 1.10);
          }
        }
      }

      _camLook.copy(car.pos)
        .addScaledVector(_fwd, 9.5 + speedNorm * 3.5)
        .addScaledVector(_camRight, camRig.lookAheadSide);
      _camLook.y += 1.05 + f.tangent.y * 3.6;

      if (!camRig.inited) {
        camRig.pos.copy(_camTarget);
        camRig.look.copy(_camLook);
        camRig.inited = true;
      } else {
        const posStiff = 1 - Math.exp(-safeDt * 16.0);
        const yStiff = 1 - Math.exp(-safeDt * 10.5);
        const lookStiff = 1 - Math.exp(-safeDt * 15.0);
        camRig.pos.x += (_camTarget.x - camRig.pos.x) * posStiff;
        camRig.pos.z += (_camTarget.z - camRig.pos.z) * posStiff;
        camRig.pos.y += (_camTarget.y - camRig.pos.y) * yStiff;
        camRig.look.lerp(_camLook, lookStiff);
      }

      camera.position.set(
        camRig.pos.x + rumbleX + shakeX,
        camRig.pos.y + rumbleY + shakeY,
        camRig.pos.z
      );

      const totalRoll = camRig.rollAngle + shakeRoll;
      _camUp.set(Math.sin(totalRoll), Math.cos(totalRoll), 0);
      camera.up.copy(_camUp);
      camera.lookAt(camRig.look);
    }

    // Locked heroic cinema FOV (54..60 deg on close chase) -> car stays HUGE & planted even at 160+ km/h!
    const baseFov = state.camMode === 2 ? 60 : (state.camMode === 0 ? 54 : 57);
    const speedFov = Math.pow(speedNorm, 1.35) * 4.2;
    const boostFov = car.turbo * 1.1 + Math.max(-1.0, Math.min(1.0, camRig.longG * 0.04)) + camRig.fovKick * 0.45;
    const targetFov = Math.max(51, Math.min(62, baseFov + speedFov + boostFov));
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-safeDt * 3.8));
    camera.updateProjectionMatrix();
  }

  /* ============================================================
     11. CO-DRIVER PACE NOTES & 2D MINIMAP
  ============================================================ */
  const minimapCanvas = document.getElementById('minimap-canvas');
  const mmCtx = minimapCanvas.getContext('2d');
  let mmBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };

  function computeMinimapBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const f of trackFrames) {
      if (f.pos.x < minX) minX = f.pos.x;
      if (f.pos.x > maxX) maxX = f.pos.x;
      if (f.pos.z < minZ) minZ = f.pos.z;
      if (f.pos.z > maxZ) maxZ = f.pos.z;
    }
    mmBounds = { minX: minX - 40, maxX: maxX + 40, minZ: minZ - 40, maxZ: maxZ + 40 };
  }

  function drawMinimap() {
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    mmCtx.clearRect(0, 0, w, h);

    const spanX = mmBounds.maxX - mmBounds.minX;
    const spanZ = mmBounds.maxZ - mmBounds.minZ;
    const scale = Math.min((w - 20) / spanX, (h - 20) / spanZ);
    const offX = (w - spanX * scale) * 0.5;
    const offY = (h - spanZ * scale) * 0.5;

    // Dark outer casing for high contrast over snow & sky
    mmCtx.lineCap = 'round';
    mmCtx.lineJoin = 'round';
    mmCtx.strokeStyle = 'rgba(8, 12, 20, 0.72)';
    mmCtx.lineWidth = 6.5;
    mmCtx.beginPath();
    for (let i = 0; i <= TRACK_SAMPLES; i += 4) {
      const p = trackFrames[i].pos;
      const mx = offX + (p.x - mmBounds.minX) * scale;
      const my = offY + (p.z - mmBounds.minZ) * scale;
      if (i === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    }
    mmCtx.stroke();

    // Bright telemetry track spline
    mmCtx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    mmCtx.lineWidth = 2.6;
    mmCtx.stroke();

    // Completed portion highlighted in cyan-amber
    mmCtx.strokeStyle = '#38bdf8';
    mmCtx.lineWidth = 3.0;
    mmCtx.beginPath();
    for (let i = 0; i <= car.trackIdx; i += 4) {
      const p = trackFrames[i].pos;
      const mx = offX + (p.x - mmBounds.minX) * scale;
      const my = offY + (p.z - mmBounds.minZ) * scale;
      if (i === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    }
    mmCtx.stroke();

    // Finish flag dot
    const fp = trackFrames[TRACK_SAMPLES].pos;
    mmCtx.fillStyle = '#fbbf24';
    mmCtx.beginPath();
    mmCtx.arc(offX + (fp.x - mmBounds.minX) * scale, offY + (fp.z - mmBounds.minZ) * scale, 4, 0, Math.PI * 2);
    mmCtx.fill();

    // Live car marker
    const cx = offX + (car.pos.x - mmBounds.minX) * scale;
    const cy = offY + (car.pos.z - mmBounds.minZ) * scale;
    mmCtx.fillStyle = '#ef233c';
    mmCtx.beginPath();
    mmCtx.arc(cx, cy, 5.2, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.strokeStyle = '#ffffff';
    mmCtx.lineWidth = 2;
    mmCtx.stroke();
  }

  const PN_SVGS = {
    hairpinR: '<svg viewBox="0 0 24 24"><path d="M7 20V9a5 5 0 0 1 10 0v6"/><polyline points="13 11 17 15 21 11"/></svg>',
    hairpinL: '<svg viewBox="0 0 24 24"><path d="M17 20V9a5 5 0 0 0-10 0v6"/><polyline points="3 11 7 15 11 11"/></svg>',
    sharpR:   '<svg viewBox="0 0 24 24"><path d="M7 20v-7a4 4 0 0 1 4-4h7"/><polyline points="14 5 18 9 14 13"/></svg>',
    sharpL:   '<svg viewBox="0 0 24 24"><path d="M17 20v-7a4 4 0 0 0-4-4H6"/><polyline points="10 5 6 9 10 13"/></svg>',
    medR:     '<svg viewBox="0 0 24 24"><path d="M8 20c0-5 2-8 9-13"/><polyline points="12 6 17 7 16 12"/></svg>',
    medL:     '<svg viewBox="0 0 24 24"><path d="M16 20c0-5-2-8-9-13"/><polyline points="12 6 7 7 8 12"/></svg>',
    tunnel:   '<svg viewBox="0 0 24 24"><path d="M4 20V11a8 8 0 0 1 16 0v9"/><path d="M9 20v-6a3 3 0 0 1 6 0v6"/></svg>',
    bridge:   '<svg viewBox="0 0 24 24"><path d="M3 10h18M5 10v9M19 10v9M5 15a7 7 0 0 1 14 0"/></svg>',
    straight: '<svg viewBox="0 0 24 24"><path d="M12 20V4"/><polyline points="7 9 12 4 17 9"/></svg>'
  };
  let _lastPnKey = '';

  function updatePaceNotes() {
    let maxCurv = 0;
    let peakIdx = car.trackIdx + 18;
    let upcomingBridge = false;
    let upcomingTunnel = false;

    const endLook = Math.min(TRACK_SAMPLES - 1, car.trackIdx + 36);
    for (let i = car.trackIdx + 6; i <= endLook; i++) {
      const f = trackFrames[i];
      if (f.isBridge) upcomingBridge = true;
      if (f.isTunnel) upcomingTunnel = true;
      if (Math.abs(f.curvature) > Math.abs(maxCurv)) {
        maxCurv = f.curvature;
        peakIdx = i;
      }
    }

    const distM = Math.max(10, Math.round((trackFrames[peakIdx].dist - trackFrames[car.trackIdx].dist) / 10) * 10);
    const box = document.getElementById('pacenote-box');
    const arrowEl = document.getElementById('pacenote-arrow');
    const gradeEl = document.getElementById('pacenote-grade');
    const callEl = document.getElementById('pacenote-call');
    const distEl = document.getElementById('pacenote-dist');

    const absC = Math.abs(maxCurv);
    const isRight = maxCurv > 0;
    let pnKey, color, grade, callTxt, distTxt, urgent = false;

    if (absC > 0.14) {
      pnKey = isRight ? 'hairpinR' : 'hairpinL';
      color = '#ef233c';
      grade = '1';
      callTxt = isRight ? 'ШПИЛЬКА ПРАВО' : 'ШПИЛЬКА ЛЕВО';
      distTxt = distM + ' м • ОБРЫВ';
      urgent = true;
    } else if (absC > 0.085) {
      pnKey = isRight ? 'sharpR' : 'sharpL';
      color = '#f97316';
      grade = '2';
      callTxt = isRight ? 'ПРАВЫЙ 2' : 'ЛЕВЫЙ 2';
      distTxt = distM + ' м • ОПАСНО';
    } else if (absC > 0.042) {
      pnKey = isRight ? 'medR' : 'medL';
      color = '#f59e0b';
      grade = '4';
      callTxt = isRight ? 'ПРАВЫЙ 4' : 'ЛЕВЫЙ 4';
      distTxt = distM + ' м';
    } else if (upcomingTunnel) {
      pnKey = 'tunnel';
      color = '#38bdf8';
      grade = '';
      callTxt = 'ТУННЕЛЬ';
      distTxt = 'ВПЕРЕДИ';
    } else if (upcomingBridge) {
      pnKey = 'bridge';
      color = '#38bdf8';
      grade = '';
      callTxt = 'ВИАДУК • УЗКО';
      distTxt = 'ВПЕРЕДИ';
    } else {
      pnKey = 'straight';
      color = '#22c55e';
      grade = '6';
      callTxt = 'ПРЯМАЯ • ГАЗ';
      distTxt = Math.max(0, Math.round(totalTrackLength - trackFrames[car.trackIdx].dist)) + ' м до финиша';
    }

    box.style.setProperty('--pn-color', color);
    box.classList.toggle('pn-urgent', urgent);
    if (_lastPnKey !== pnKey) {
      arrowEl.innerHTML = PN_SVGS[pnKey];
      _lastPnKey = pnKey;
    }
    gradeEl.textContent = grade;
    callEl.textContent = callTxt;
    distEl.textContent = distTxt;
  }

  const SVG_MUTE_ON  = '<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
  const SVG_MUTE_OFF = '<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  function setHudMuteIcon(isOn) {
    const el = document.getElementById('btn-hud-mute');
    if (el) el.innerHTML = isOn ? SVG_MUTE_ON : SVG_MUTE_OFF;
  }

  function updateHUD() {
    document.getElementById('hud-time').textContent = formatTime(car.raceTimeMs);
    const prog = Math.min(100, Math.max(0, (car.trackIdx / (TRACK_SAMPLES - 7)) * 100));
    document.getElementById('hud-progress').style.width = prog.toFixed(1) + '%';
    const railFill = document.getElementById('hud-rail-fill');
    const railCar = document.getElementById('hud-rail-car');
    if (railFill) railFill.style.height = prog.toFixed(1) + '%';
    if (railCar) railCar.style.bottom = prog.toFixed(1) + '%';

    const remKm = Math.max(0, (totalTrackLength - trackFrames[car.trackIdx].dist) / 1000);
    document.getElementById('hud-dist').textContent = remKm.toFixed(2) + ' КМ';
    document.getElementById('hud-sector').textContent = 'СЕКТОР ' + Math.min(4, car.sectorPassed + 1) + '/4';

    document.getElementById('hud-speed').textContent = Math.round(car.speed * 3.6);
    document.getElementById('hud-gear').textContent = car.gear === 0 ? 'R' : String(car.gear);

    const rpmArc = document.getElementById('hud-rpm-arc');
    if (rpmArc) {
      const clampedRpm = Math.max(0.06, Math.min(1, car.rpmNorm));
      rpmArc.style.strokeDashoffset = (232.5 * (1 - clampedRpm)).toFixed(1);
    }
    const dashCluster = document.getElementById('dash-cluster');
    if (dashCluster) {
      dashCluster.classList.toggle('redline-flash', car.rpmNorm > 0.86);
    }
    document.getElementById('hud-turbo').style.width = Math.round(car.turbo * 100) + '%';

    updatePaceNotes();
    drawMinimap();
  }

  /* ============================================================
     12. GAME FLOW (MENU / GARAGE / COUNTDOWN / RACE / FINISH)
  ============================================================ */
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach(el => el.classList.remove('active'));
  }

  function updateMenuCarDisplay() {
    const c = currentCarSpec;
    document.getElementById('menu-car-name').textContent = c.name;
    document.getElementById('menu-car-meta').textContent = c.specs;
    document.getElementById('menu-best-time').textContent = formatTime(state.bestTimeMs);
  }

  function renderGarageUI() {
    const c = currentCarSpec;
    document.getElementById('garage-car-name').textContent = c.name;
    document.getElementById('garage-car-specs').textContent = c.specs;
    document.getElementById('garage-car-desc').textContent = c.desc;

    document.getElementById('stat-speed').style.width = c.stats.speed + '%';
    document.getElementById('val-speed').textContent = c.stats.speed;
    document.getElementById('stat-accel').style.width = c.stats.accel + '%';
    document.getElementById('val-accel').textContent = c.stats.accel;
    document.getElementById('stat-grip').style.width = c.stats.grip + '%';
    document.getElementById('val-grip').textContent = c.stats.grip;
    document.getElementById('stat-drift').style.width = c.stats.drift + '%';
    document.getElementById('val-drift').textContent = c.stats.drift;

    const wrap = document.getElementById('car-cards-container');
    wrap.innerHTML = '';
    CARS.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.className = 'car-card' + (idx === state.selectedCarIndex ? ' selected' : '');
      btn.innerHTML = `
        <div class="card-top">
          <div class="swatch" style="background:${item.swatch}"></div>
          <span class="drive-tag">${item.drive}</span>
        </div>
        <div class="card-name font-racing">${item.shortName}</div>
        <div class="card-year">${item.year}</div>
      `;
      btn.addEventListener('click', () => {
        audio.init();
        audio.playBeep(520, 0.06);
        swapPlayerCar(idx);
        renderGarageUI();
      });
      wrap.appendChild(btn);
    });
  }

  function startRace() {
    audio.init();
    closeAllModals();
    showScreen('screen-race');
    clearSkidmarks();
    placeCarAtFrame(3, true);
    car.raceTimeMs = 0;
    car.topSpeedKmh = 0;
    car.penaltiesSec = 0;
    car.sectorPassed = 0;
    car.countdownTimer = 3.2;
    car.countdownStep = 4;
    state.mode = 'countdown';

    // Reset touch input flags
    input.gas = input.brake = input.left = input.right = input.handbrake = false;
    input.sliderSteer = 0;
    updateSteeringUIMode();
    updateHUD();
  }

  function finishRace() {
    state.mode = 'finished';
    audio.updateEngine(0, 0, 0, 0, false, 70, false);
    audio.playBeep(1046, 0.25);

    let isNewRecord = false;
    if (state.bestTimeMs === null || car.raceTimeMs < state.bestTimeMs) {
      state.bestTimeMs = car.raceTimeMs;
      isNewRecord = true;
      writeSave();
    }

    document.getElementById('fin-time').textContent = formatTime(car.raceTimeMs);
    document.getElementById('fin-best').textContent = formatTime(state.bestTimeMs) + (isNewRecord ? ' ★' : '');
    document.getElementById('fin-topspeed').textContent = Math.round(car.topSpeedKmh) + ' км/ч';
    document.getElementById('fin-penalties').textContent = car.penaltiesSec.toFixed(1) + ' с';

    const medalEl = document.getElementById('finish-medal');
    const sec = car.raceTimeMs / 1000;
    if (sec < 68) {
      medalEl.textContent = '🏆 ЗОЛОТО • ЛЕГЕНДА ГРУППЫ B';
      medalEl.style.background = 'rgba(255, 183, 3, 0.22)';
      medalEl.style.color = '#ffb703';
    } else if (sec < 84) {
      medalEl.textContent = '🥈 СЕРЕБРО • БЫСТРЫЙ ПИЛОТ';
      medalEl.style.background = 'rgba(203, 213, 225, 0.2)';
      medalEl.style.color = '#e2e8f0';
    } else {
      medalEl.textContent = '🥉 БРОНЗА • ФИНИШ В ГОРАХ';
      medalEl.style.background = 'rgba(217, 119, 6, 0.22)';
      medalEl.style.color = '#f59e0b';
    }

    updateMenuCarDisplay();
    document.getElementById('modal-finish').classList.add('active');
  }

  function updateSteeringUIMode() {
    const isSlider = state.settings.steerMode === 'slider';
    document.getElementById('steer-buttons-wrap').style.display = isSlider ? 'none' : 'flex';
    document.getElementById('steer-slider-wrap').style.display = isSlider ? 'flex' : 'none';
  }

  /* ============================================================
     13. MULTI-TOUCH & KEYBOARD INPUT BINDINGS
  ============================================================ */
  function bindHoldButton(elId, propName) {
    const el = document.getElementById(elId);
    const activeTouches = new Set();

    function setPressed(val) {
      input[propName] = val;
      el.classList.toggle('pressed', val);
    }

    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      audio.init();
      for (const t of e.changedTouches) activeTouches.add(t.identifier);
      setPressed(true);
    }, { passive: false });

    const onTouchEnd = (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) activeTouches.delete(t.identifier);
      if (activeTouches.size === 0) setPressed(false);
    };
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onTouchEnd, { passive: false });

    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      audio.init();
      setPressed(true);
    });
    window.addEventListener('mouseup', () => {
      if (activeTouches.size === 0) setPressed(false);
    });
  }

  function bindSteerSlider() {
    const wrap = document.getElementById('steer-slider-wrap');
    const knob = document.getElementById('steer-knob');
    let touchId = null;
    let mouseDown = false;

    function updateFromClientX(clientX) {
      const rect = wrap.getBoundingClientRect();
      const norm = ((clientX - rect.left) / rect.width) * 2 - 1; // -1..+1
      const clamped = Math.max(-1, Math.min(1, norm));
      input.sliderSteer = Math.abs(clamped) < 0.08 ? 0 : clamped;
      knob.style.transform = `translateX(${clamped * 50}px)`;
    }

    function resetSlider() {
      input.sliderSteer = 0;
      knob.style.transform = 'translateX(0px)';
    }

    wrap.addEventListener('touchstart', (e) => {
      e.preventDefault();
      audio.init();
      const t = e.changedTouches[0];
      touchId = t.identifier;
      updateFromClientX(t.clientX);
    }, { passive: false });

    wrap.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === touchId) updateFromClientX(t.clientX);
      }
    }, { passive: false });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === touchId) {
          touchId = null;
          resetSlider();
        }
      }
    };
    wrap.addEventListener('touchend', endTouch, { passive: false });
    wrap.addEventListener('touchcancel', endTouch, { passive: false });

    wrap.addEventListener('mousedown', (e) => {
      mouseDown = true;
      updateFromClientX(e.clientX);
    });
    window.addEventListener('mousemove', (e) => {
      if (mouseDown) updateFromClientX(e.clientX);
    });
    window.addEventListener('mouseup', () => {
      if (mouseDown) {
        mouseDown = false;
        resetSlider();
      }
    });
  }

  function bindUIEvents() {
    bindHoldButton('touch-left', 'left');
    bindHoldButton('touch-right', 'right');
    bindHoldButton('touch-gas', 'gas');
    bindHoldButton('touch-brake', 'brake');
    bindHoldButton('touch-handbrake', 'handbrake');
    bindSteerSlider();

    // Main Menu
    document.getElementById('btn-start-race').addEventListener('click', startRace);
    document.getElementById('btn-open-garage').addEventListener('click', () => {
      audio.init();
      state.mode = 'garage';
      showScreen('screen-garage');
      renderGarageUI();
    });
    document.getElementById('menu-car-pill').addEventListener('click', () => {
      audio.init();
      state.mode = 'garage';
      showScreen('screen-garage');
      renderGarageUI();
    });
    document.getElementById('btn-open-settings').addEventListener('click', () => {
      audio.init();
      syncSettingsModal();
      document.getElementById('modal-settings').classList.add('active');
    });

    // Garage
    document.getElementById('btn-garage-back').addEventListener('click', () => {
      state.mode = 'menu';
      showScreen('screen-menu');
    });
    document.getElementById('btn-garage-confirm').addEventListener('click', () => {
      state.mode = 'menu';
      showScreen('screen-menu');
    });
    document.getElementById('btn-garage-race').addEventListener('click', startRace);

    // HUD buttons
    document.getElementById('btn-hud-reset').addEventListener('click', () => {
      if (state.mode === 'racing') resetCarOnTrack(false);
    });
    document.getElementById('btn-hud-cam').addEventListener('click', () => {
      state.camMode = (state.camMode + 1) % 3;
      const names = ['КАМЕРА: ПОГОНЯ', 'КАМЕРА: ДАЛЬНЯЯ', 'КАМЕРА: КАПОТ'];
      showToast(names[state.camMode], 'rgba(30, 41, 59, 0.92)');
    });
    document.getElementById('btn-hud-mute').addEventListener('click', () => {
      audio.init();
      state.settings.audio = state.settings.audio === 'on' ? 'off' : 'on';
      audio.setMuted(state.settings.audio === 'off');
      setHudMuteIcon(state.settings.audio === 'on');
      writeSave();
    });
    document.getElementById('btn-hud-pause').addEventListener('click', () => {
      if (state.mode === 'racing' || state.mode === 'countdown') {
        state.mode = 'paused';
        audio.updateEngine(0, 0, 0, 0, false, 70, false);
        document.getElementById('modal-pause').classList.add('active');
      }
    });

    // Pause Modal
    document.getElementById('btn-resume').addEventListener('click', () => {
      closeAllModals();
      state.mode = car.countdownTimer > 0 ? 'countdown' : 'racing';
    });
    document.getElementById('btn-restart-pause').addEventListener('click', startRace);
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      document.getElementById('modal-pause').classList.remove('active');
      syncSettingsModal();
      document.getElementById('modal-settings').classList.add('active');
    });
    document.getElementById('btn-quit-menu').addEventListener('click', () => {
      closeAllModals();
      audio.updateEngine(0, 0, 0, 0, false, 70, false);
      state.mode = 'menu';
      placeCarAtFrame(3, true);
      showScreen('screen-menu');
    });

    // Finish Modal
    document.getElementById('btn-finish-retry').addEventListener('click', startRace);
    document.getElementById('btn-finish-garage').addEventListener('click', () => {
      closeAllModals();
      state.mode = 'garage';
      placeCarAtFrame(3, true);
      showScreen('screen-garage');
      renderGarageUI();
    });
    document.getElementById('btn-finish-menu').addEventListener('click', () => {
      closeAllModals();
      state.mode = 'menu';
      placeCarAtFrame(3, true);
      showScreen('screen-menu');
    });

    // Settings Modal
    function bindSeg(containerId, key, onChange) {
      const cont = document.getElementById(containerId);
      cont.querySelectorAll('.seg-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.settings[key] = btn.dataset.val;
          cont.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b === btn));
          onChange(btn.dataset.val);
          writeSave();
        });
      });
    }
    bindSeg('seg-quality', 'quality', () => applyQualitySetting());
    bindSeg('seg-steer', 'steerMode', () => updateSteeringUIMode());
    bindSeg('seg-sky', 'skyPreset', (v) => applySkyPreset(v));
    bindSeg('seg-wet', 'roadWetness', (v) => planarRefl.applyWetness(v));
    bindSeg('seg-blur', 'motionBlur', () => {});
    bindSeg('seg-grade', 'colorGrade', (v) => motionBlurPost.applyColorGrade(v));
    bindSeg('seg-audio', 'audio', (v) => {
      audio.setMuted(v === 'off');
      setHudMuteIcon(v === 'on');
    });

    document.getElementById('btn-close-settings').addEventListener('click', () => {
      document.getElementById('modal-settings').classList.remove('active');
      if (state.mode === 'paused') {
        document.getElementById('modal-pause').classList.add('active');
      }
    });

    // Portrait hint
    let portraitDismissed = false;
    function checkOrientationHint() {
      const hint = document.getElementById('portrait-hint');
      hint.style.display = (!portraitDismissed && window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 540) ? 'flex' : 'none';
    }
    document.getElementById('btn-dismiss-portrait').addEventListener('click', () => {
      portraitDismissed = true;
      document.getElementById('portrait-hint').style.display = 'none';
    });
    window.addEventListener('resize', () => {
      resizeRenderer();
      checkOrientationHint();
    });
    checkOrientationHint();

    // Desktop keyboard support
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { audio.init(); input.gas = true; }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') input.brake = true;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
      if (e.code === 'Space') { e.preventDefault(); input.handbrake = true; }
      if (e.code === 'KeyR' && state.mode === 'racing') resetCarOnTrack(false);
      if (e.code === 'KeyC' && (state.mode === 'racing' || state.mode === 'countdown')) {
        state.camMode = (state.camMode + 1) % 3;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && (state.mode === 'racing' || state.mode === 'paused')) {
        if (state.mode === 'racing') {
          state.mode = 'paused';
          audio.updateEngine(0, 0, 0, 0, false, 70, false);
          document.getElementById('modal-pause').classList.add('active');
        } else {
          closeAllModals();
          state.mode = 'racing';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') input.gas = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') input.brake = false;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
      if (e.code === 'Space') input.handbrake = false;
    });
  }

  function syncSettingsModal() {
    ['quality', 'steer', 'sky', 'wet', 'blur', 'grade', 'audio'].forEach((k) => {
      const prop = k === 'steer' ? 'steerMode' : (k === 'sky' ? 'skyPreset' : (k === 'wet' ? 'roadWetness' : (k === 'blur' ? 'motionBlur' : (k === 'grade' ? 'colorGrade' : k))));
      const val = state.settings[prop];
      document.querySelectorAll(`#seg-${k} .seg-btn`).forEach(b => {
        b.classList.toggle('active', b.dataset.val === val);
      });
    });
  }

  /* ============================================================
     14. MAIN ANIMATION LOOP + ADAPTIVE MOBILE FPS
  ============================================================ */
  let lastTime = 0;
  let hudAccum = 0;
  let lowFpsAccum = 0;
  let rafId = null;

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (!lastTime) lastTime = now;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Gentle stepped DPR adaptive scaling (keeps image crisp >= 1.35, ignores loading spikes)
    if (rawDt > 0.085 && rawDt < 0.4 && renderer.getPixelRatio() > 1.35) {
      lowFpsAccum += rawDt;
      if (lowFpsAccum > 6.0) {
        renderer.setPixelRatio(Math.max(1.35, renderer.getPixelRatio() - 0.25));
        motionBlurPost.resize();
        lowFpsAccum = 0;
      }
    } else {
      lowFpsAccum = Math.max(0, lowFpsAccum - rawDt * 1.5);
    }

    if (state.mode === 'countdown') {
      car.countdownTimer -= dt;
      const cdEl = document.getElementById('countdown-text');
      const step = Math.ceil(car.countdownTimer);
      if (step !== car.countdownStep && step >= 1 && step <= 3) {
        car.countdownStep = step;
        cdEl.textContent = String(step);
        cdEl.style.color = '#ffb703';
        cdEl.style.opacity = '1';
        audio.playBeep(440, 0.14);
      }
      if (car.countdownTimer <= 0) {
        state.mode = 'racing';
        cdEl.textContent = 'GO!';
        cdEl.style.color = '#22c55e';
        cdEl.style.opacity = '1';
        audio.playBeep(880, 0.28);
        setTimeout(() => { cdEl.style.opacity = '0'; }, 650);
      }
      // Idle rev sound while waiting for green
      audio.updateEngine(0.2 + (input.gas ? 0.45 : 0), input.gas ? 0.5 : 0, 0, 0, false, currentCarSpec.physics.engineBaseHz, true);
    } else if (state.mode === 'racing') {
      car.raceTimeMs += dt * 1000;
      updatePhysics(dt);
      hudAccum += dt;
      if (hudAccum >= 0.05) {
        hudAccum = 0;
        updateHUD();
      }
    }

    sharedCloudTimeUniform.value += dt;
    const _isPotato = (state.settings.quality === 'potato');
    if (!_isPotato) {
      if (skyDomeMesh) {
        skyDomeMesh.position.copy(camera.position);
        skyUniforms.uTime.value += dt;
      }
      // Cold Alpine morning exhaust vapor curling from tailpipe while idling or revving
      if (activeCarObj && !car.falling && Math.random() < (state.mode === 'racing' ? 0.16 : 0.32)) {
        _fwd.set(Math.sin(car.heading), 0, Math.cos(car.heading));
        _rgt.set(Math.cos(car.heading), 0, -Math.sin(car.heading));
        _pPos.copy(car.pos).addScaledVector(_fwd, -2.08).addScaledVector(_rgt, 0.45);
        _pPos.y += 0.34;
        _pVel.copy(car.vel).multiplyScalar(0.35).addScaledVector(_fwd, -2.8 - car.rpmNorm * 3.5);
        _pVel.x += (Math.random() - 0.5) * 0.6;
        _pVel.y += 0.85 + Math.random() * 0.5;
        _pVel.z += (Math.random() - 0.5) * 0.6;
        spawnParticle(_pPos, _pVel, 0xe8eff8, 0.42, 0.85, {
          grow: 2.4, gravity: 0.9, drag: 2.0, alpha: 0.34, kind: 0
        });
      }
      updateParticles(dt);
    }
    updateCamera(dt);
    if (!_isPotato) {
      updateVolumetricSunOverlay(dt);
      motionBlurPost.update(dt);
      planarRefl.render();
    }
    motionBlurPost.renderMainScene();
    if (!_isPotato && (volOverlayUniforms.uIntensity.value > 0.004 || volOverlayUniforms.uTunnelFlash.value > 0.004)) {
      renderer.autoClear = false;
      renderer.render(volOverlayScene, volOverlayCam);
      renderer.autoClear = true;
    }
  }

  /* ============================================================
     15. BOOTSTRAP
  ============================================================ */
  window.onload = function () {
    loadSave();
    motionBlurPost.applyColorGrade(state.settings.colorGrade);
    audio.setMuted(state.settings.audio === 'off');
    setHudMuteIcon(state.settings.audio === 'on');

    buildTrackData();
    buildTrackGeometry();
    buildAlpineWeatherParticles();
    buildAlpineSunGodRays();
    computeMinimapBounds();
    swapPlayerCar(state.selectedCarIndex);
    applyQualitySetting();
    updateSteeringUIMode();
    bindUIEvents();

    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(animate);
  };
})();
