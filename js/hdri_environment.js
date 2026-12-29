/* ============================================================================
 * ALPINE '86 — REAL 360° CC0 RADIANCE HDRI ENVIRONMENT & PMREM IBL MODULE
 * - Zero-dependency Radiance .hdr (32-bit RLE RGBE) binary decoder
 * - Automatic solar azimuth detection & 1:1 horizontal alignment with sunLight
 * - Desktop WebGL2 true FloatType HDR PMREM + Mobile Mali-G57 safe sRGB path
 * - Seamless 360° photographic Alpine sky dome + real-time IBL reflection map
 * ============================================================================ */
(function (global) {
  'use strict';

  const HDRI_MAP = {
    golden: {
      local: 'assets/hdri/kloppenheim_02_puresky_1k.hdr',
      cdn:   'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_02_puresky_1k.hdr',
      exposure: 1.05,
      skyGain: 0.96,
      envGain: 1.12
    },
    noon: {
      local: 'assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
      cdn:   'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
      exposure: 0.92,
      skyGain: 0.92,
      envGain: 1.05
    },
    sunset: {
      local: 'assets/hdri/kloppenheim_02_puresky_1k.hdr',
      cdn:   'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_02_puresky_1k.hdr',
      exposure: 1.15,
      skyGain: 1.02,
      envGain: 1.15
    }
  };

  /**
   * Decodes a standard Radiance .hdr (32-bit_rle_rgbe) ArrayBuffer into linear RGB Float32Array.
   * Rows are returned top-to-bottom (y = 0 is zenith).
   */
  function parseRadianceHDR(buffer) {
    const bytes = new Uint8Array(buffer);
    let pos = 0;
    const len = bytes.length;

    function readLine() {
      let line = '';
      while (pos < len) {
        const ch = bytes[pos++];
        if (ch === 10) break; // '\n'
        if (ch !== 13) line += String.fromCharCode(ch);
      }
      return line;
    }

    const magic = readLine();
    if (!magic.startsWith('#?')) {
      throw new Error('Invalid Radiance HDR header: ' + magic);
    }

    // Read header until blank line
    while (pos < len) {
      const line = readLine();
      if (line.trim() === '') break;
    }

    // Resolution line: e.g. "-Y 1024 +X 2048"
    const resLine = readLine().trim();
    const m = resLine.match(/-Y\s+(\d+)\s+\+X\s+(\d+)/);
    if (!m) {
      throw new Error('Unsupported HDR resolution string: ' + resLine);
    }
    const height = parseInt(m[1], 10);
    const width = parseInt(m[2], 10);
    const rgb = new Float32Array(width * height * 3);
    const scanline = new Uint8Array(width * 4);

    for (let y = 0; y < height; y++) {
      if (pos + 4 > len) break;
      const b0 = bytes[pos];
      const b1 = bytes[pos + 1];
      const b2 = bytes[pos + 2];
      const b3 = bytes[pos + 3];

      const isNewRLE = (b0 === 2 && b1 === 2 && ((b2 << 8) | b3) === width && width >= 8 && width <= 0x7fff);
      if (isNewRLE) {
        pos += 4;
        for (let ch = 0; ch < 4; ch++) {
          let x = 0;
          const chOff = ch * width;
          while (x < width && pos < len) {
            const count = bytes[pos++];
            if (count > 128) {
              const runLen = count - 128;
              const val = bytes[pos++];
              for (let k = 0; k < runLen && x < width; k++) {
                scanline[chOff + x++] = val;
              }
            } else {
              for (let k = 0; k < count && x < width; k++) {
                scanline[chOff + x++] = bytes[pos++];
              }
            }
          }
        }
        const rowOff = y * width * 3;
        for (let x = 0; x < width; x++) {
          const e = scanline[3 * width + x];
          if (e > 0) {
            const s = Math.pow(2.0, e - 136);
            rgb[rowOff + x * 3]     = scanline[x] * s;
            rgb[rowOff + x * 3 + 1] = scanline[width + x] * s;
            rgb[rowOff + x * 3 + 2] = scanline[2 * width + x] * s;
          }
        }
      } else {
        // Uncompressed RGBE fallback
        const rowOff = y * width * 3;
        for (let x = 0; x < width; x++) {
          const r = bytes[pos++], g = bytes[pos++], b = bytes[pos++], e = bytes[pos++];
          if (e > 0) {
            const s = Math.pow(2.0, e - 136);
            rgb[rowOff + x * 3]     = r * s;
            rgb[rowOff + x * 3 + 1] = g * s;
            rgb[rowOff + x * 3 + 2] = b * s;
          }
        }
      }
    }

    return { width, height, rgb };
  }

  /**
   * Finds the brightest solar peak in the upper sky hemisphere and computes
   * the horizontal pixel shift needed to align the photographed sun 1:1 with targetSunDir.
   */
  function computeSunShiftCols(hdr, targetSunDir) {
    const { width, height, rgb } = hdr;
    const skyRows = Math.floor(height * 0.48);
    let maxLum = -1;
    let peakX = 0;

    // Coarse-to-fine scan for solar disc peak
    for (let y = 2; y < skyRows; y += 2) {
      const rowOff = y * width * 3;
      for (let x = 0; x < width; x += 2) {
        const i = rowOff + x * 3;
        const lum = rgb[i] * 0.2126 + rgb[i + 1] * 0.7152 + rgb[i + 2] * 0.0722;
        if (lum > maxLum) {
          maxLum = lum;
          peakX = x;
        }
      }
    }

    // Three.js equirectUv: u = atan2(dir.z, dir.x) / (2 * PI) + 0.5
    let targetU = Math.atan2(targetSunDir.z, targetSunDir.x) / (Math.PI * 2) + 0.5;
    targetU = ((targetU % 1.0) + 1.0) % 1.0;
    const srcU = peakX / width;
    return Math.round((targetU - srcU) * width);
  }

  /**
   * Builds aligned Three.js DataTexture(s) from decoded Radiance HDR.
   * Uses true FloatType linear HDR on Desktop WebGL2 when supported, and
   * soft-compressed sRGB UnsignedByteType on mobile GPUs (Mali-G57 safe!).
   */
  function buildAlignedHDRITextures(hdr, targetSunDir, opts, renderer) {
    const { width, height, rgb } = hdr;
    const shiftCols = computeSunShiftCols(hdr, targetSunDir);
    const expScale = opts.exposure || 1.0;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const gl = renderer && renderer.getContext ? renderer.getContext() : null;
    const canFloatLinear = !!(
      !isMobile && gl &&
      (renderer.capabilities && renderer.capabilities.isWebGL2
        ? gl.getExtension('OES_texture_float_linear')
        : (gl.getExtension('OES_texture_float') && gl.getExtension('OES_texture_float_linear')))
    );

    // 1. Sky Dome Display Texture (crisp sRGB photographic tone-calibrated for smooth blending)
    const skyData = new Uint8Array(width * height * 4);
    // 2. IBL PMREM Source Texture (true FloatType HDR on Desktop, calibrated sRGB on Mobile)
    const envFloat = canFloatLinear ? new Float32Array(width * height * 4) : null;

    for (let y = 0; y < height; y++) {
      // Flip vertically so row 0 in WebGL texture is nadir (v=0) and row height-1 is zenith (v=1)
      const dstY = height - 1 - y;
      const srcRowOff = y * width * 3;
      const dstRowOff = dstY * width * 4;

      for (let x = 0; x < width; x++) {
        const dstX = ((x + shiftCols) % width + width) % width;
        const si = srcRowOff + x * 3;
        const di = dstRowOff + dstX * 4;

        const rLin = Math.max(0, rgb[si]     * expScale);
        const gLin = Math.max(0, rgb[si + 1] * expScale);
        const bLin = Math.max(0, rgb[si + 2] * expScale);

        if (envFloat) {
          // Soft-cap extreme solar radiance (>14.0) so PMREM stays crisp with zero specular fireflies
          envFloat[di]     = Math.min(rLin * (opts.envGain || 1.0), 14.0);
          envFloat[di + 1] = Math.min(gLin * (opts.envGain || 1.0), 14.0);
          envFloat[di + 2] = Math.min(bLin * (opts.envGain || 1.0), 14.0);
          envFloat[di + 3] = 1.0;
        }

        // Photographic soft-knee compression -> sRGB byte for sky dome & mobile IBL
        const sg = opts.skyGain || 1.0;
        const rs = (rLin * sg) / (1.0 + rLin * sg * 0.32);
        const gs = (gLin * sg) / (1.0 + gLin * sg * 0.32);
        const bs = (bLin * sg) / (1.0 + bLin * sg * 0.32);

        skyData[di]     = Math.min(255, Math.round(Math.pow(Math.min(1.0, rs), 1.0 / 2.2) * 255));
        skyData[di + 1] = Math.min(255, Math.round(Math.pow(Math.min(1.0, gs), 1.0 / 2.2) * 255));
        skyData[di + 2] = Math.min(255, Math.round(Math.pow(Math.min(1.0, bs), 1.0 / 2.2) * 255));
        skyData[di + 3] = 255;
      }
    }

    const skyTex = new THREE.DataTexture(skyData, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    skyTex.encoding = THREE.sRGBEncoding;
    skyTex.minFilter = THREE.LinearFilter;
    skyTex.magFilter = THREE.LinearFilter;
    skyTex.wrapS = THREE.RepeatWrapping;
    skyTex.wrapT = THREE.ClampToEdgeWrapping;
    skyTex.flipY = false;
    skyTex.needsUpdate = true;

    let envSrcTex = skyTex;
    if (envFloat) {
      envSrcTex = new THREE.DataTexture(envFloat, width, height, THREE.RGBAFormat, THREE.FloatType);
      envSrcTex.mapping = THREE.EquirectangularReflectionMapping;
      envSrcTex.encoding = THREE.LinearEncoding;
      envSrcTex.minFilter = THREE.LinearFilter;
      envSrcTex.magFilter = THREE.LinearFilter;
      envSrcTex.wrapS = THREE.RepeatWrapping;
      envSrcTex.wrapT = THREE.ClampToEdgeWrapping;
      envSrcTex.flipY = false;
      envSrcTex.needsUpdate = true;
    }

    return { skyTex, envSrcTex, isFloatHDR: !!envFloat, width, height, shiftCols };
  }

  const cache = new Map();
  let activeRequestId = 0;

  async function fetchHDRBuffer(spec) {
    // 1. Prefer self-hosted local GitHub Pages asset (zero CORS, instant CDN)
    try {
      const r1 = await fetch(spec.local);
      if (r1.ok) return await r1.arrayBuffer();
    } catch (_) {}
    // 2. Fallback to official Poly Haven CC0 CDN
    const r2 = await fetch(spec.cdn);
    if (!r2.ok) throw new Error('HDRI fetch failed: ' + r2.status);
    return await r2.arrayBuffer();
  }

  const AlpineHDRI = {
    parseRadianceHDR,
    computeSunShiftCols,

    /**
     * Asynchronously loads the real CC0 Alpine HDRI for presetKey, bakes PMREM IBL
     * into scene.environment, and binds the 360° photographic sky texture to skyUniforms.
     */
    async applyPreset(presetKey, targetSunDir, renderer, pmremGen, scene, skyUniforms, quality) {
      if (quality === 'potato' || !pmremGen || !scene) {
        if (skyUniforms && skyUniforms.uHdriMix) skyUniforms.uHdriMix.value = 0.0;
        return;
      }

      const key = HDRI_MAP[presetKey] ? presetKey : 'golden';
      const reqId = ++activeRequestId;

      if (cache.has(key)) {
        const entry = cache.get(key);
        scene.environment = entry.envRT.texture;
        if (skyUniforms && skyUniforms.uHdriTex) {
          skyUniforms.uHdriTex.value = entry.skyTex;
          skyUniforms.uHdriMix.value = 1.0;
        }
        return entry;
      }

      try {
        const spec = HDRI_MAP[key];
        const buf = await fetchHDRBuffer(spec);
        if (reqId !== activeRequestId) return null;

        const hdr = parseRadianceHDR(buf);
        const built = buildAlignedHDRITextures(hdr, targetSunDir, spec, renderer);
        const envRT = pmremGen.fromEquirectangular(built.envSrcTex);
        if (built.envSrcTex !== built.skyTex) built.envSrcTex.dispose();

        const entry = {
          envRT,
          skyTex: built.skyTex,
          isFloatHDR: built.isFloatHDR,
          width: built.width,
          height: built.height
        };
        cache.set(key, entry);

        if (reqId === activeRequestId) {
          scene.environment = envRT.texture;
          if (skyUniforms && skyUniforms.uHdriTex) {
            skyUniforms.uHdriTex.value = built.skyTex;
            skyUniforms.uHdriMix.value = 1.0;
          }
          console.info(
            `[AlpineHDRI] Loaded ${key} (${built.width}x${built.height}, ` +
            `${built.isFloatHDR ? 'True Float32 HDR' : 'Mobile-Safe sRGB'}, sunShift=${built.shiftCols}px)`
          );
        }
        return entry;
      } catch (err) {
        console.warn('[AlpineHDRI] Falling back to procedural IBL:', err);
        if (skyUniforms && skyUniforms.uHdriMix) skyUniforms.uHdriMix.value = 0.0;
        return null;
      }
    }
  };

  global.AlpineHDRI = AlpineHDRI;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AlpineHDRI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
