/* ============================================================================
 * ALPINE '86 — REAL 2K CC0 PHOTO-PBR TEXTURE LOADER (POLY HAVEN)
 * - Replaces procedural noise maps on Road, Cliffs, Peaks & Snow Roofs with
 *   real 2048x2048 photographic PBR textures (Albedo, OpenGL Normal, Roughness, AO)
 * - Composites realistic weathered rally lane markings directly over the 2K
 *   photographed asphalt_02 albedo so gravel & cracks show through the paint
 * - 100% Potato preset bypass (keeps instant lightweight maps on Potato)
 * ============================================================================ */
(function (global) {
  'use strict';

  const TEX_BASE = 'assets/textures/';
  let loaded = false;

  function loadTex(loader, filename, isColor, maxAniso, repeatX, repeatY) {
    return new Promise((resolve, reject) => {
      loader.load(
        TEX_BASE + filename,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          if (repeatX || repeatY) tex.repeat.set(repeatX || 1, repeatY || 1);
          tex.anisotropy = maxAniso;
          tex.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject
      );
    });
  }

  /**
   * Composites weathered European Alpine rally road markings (white edge lines +
   * yellow dashed centerline) onto a 2048x2048 canvas over the real photo asphalt.
   */
  function buildPaintedPhotoAsphalt(diffTex, maxAniso) {
    const img = diffTex.image;
    const w = 2048, h = 2048;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    // 1. Draw real 2K photographed asphalt (slightly darkened to wet-ready alpine bitumen tone)
    ctx.drawImage(img, 0, 0, w, h);
    ctx.fillStyle = 'rgba(18, 22, 28, 0.24)';
    ctx.fillRect(0, 0, w, h);

    // 2. Crisp weathered white outer shoulder lines (left & right curbs)
    const drawWeatheredStripe = (xCenter, widthPx, yStart, yLen, color) => {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = color;
      ctx.fillRect(xCenter - widthPx * 0.5, yStart, widthPx, yLen);
      // Let real asphalt grain & dark aggregate poke through the painted stripe
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.42;
      ctx.drawImage(img, xCenter - widthPx * 0.5, yStart, widthPx, yLen, xCenter - widthPx * 0.5, yStart, widthPx, yLen);
      ctx.restore();
    };

    const edgeW = Math.round(w * 0.024);
    drawWeatheredStripe(Math.round(w * 0.048), edgeW, 0, h, 'rgba(232, 238, 244, 0.88)');
    drawWeatheredStripe(Math.round(w * 0.952), edgeW, 0, h, 'rgba(232, 238, 244, 0.88)');

    // 3. Weathered yellow dashed centerline (2 dashes per 12m UV repeat)
    const centerW = Math.round(w * 0.022);
    const dashLen = Math.round(h * 0.30);
    const gapLen  = Math.round(h * 0.20);
    for (let y = Math.round(h * 0.06); y < h; y += dashLen + gapLen) {
      drawWeatheredStripe(Math.round(w * 0.5), centerW, y, Math.min(dashLen, h - y), 'rgba(238, 188, 48, 0.90)');
    }

    const paintedTex = new THREE.CanvasTexture(c);
    paintedTex.wrapS = THREE.RepeatWrapping;
    paintedTex.wrapT = THREE.RepeatWrapping;
    paintedTex.anisotropy = maxAniso;
    paintedTex.encoding = THREE.sRGBEncoding;
    paintedTex.needsUpdate = true;
    return paintedTex;
  }

  const AlpinePhotoPBR = {
    async applyAll(renderer, quality) {
      if (loaded || quality === 'potato') return;
      const targets = global._alpinePhotoTargets;
      if (!targets) return;
      loaded = true;

      const maxAniso = renderer && renderer.capabilities
        ? Math.min(16, renderer.capabilities.getMaxAnisotropy())
        : 8;
      const loader = new THREE.TextureLoader();

      // 1. Road Asphalt (asphalt_02 2K CC0)
      if (targets.roadMat) {
        Promise.all([
          loadTex(loader, 'asphalt_02_diff_2k.webp', true, maxAniso, 1, 1),
          loadTex(loader, 'asphalt_02_nor_gl_2k.webp', false, maxAniso, 1, 1),
          loadTex(loader, 'asphalt_02_rough_2k.webp', false, maxAniso, 1, 1),
          loadTex(loader, 'asphalt_02_ao_2k.webp', false, maxAniso, 1, 1)
        ]).then(([diff, nor, rough, ao]) => {
          const paintedMap = buildPaintedPhotoAsphalt(diff, maxAniso);
          diff.dispose();
          const m = targets.roadMat;
          m.map = paintedMap;
          m.normalMap = nor;
          m.normalScale.set(1.32, 1.32);
          m.roughnessMap = rough;
          m.aoMap = ao;
          m.aoMapIntensity = 0.92;
          m.needsUpdate = true;
          console.info('[AlpinePhotoPBR] Applied 2K Poly Haven asphalt_02 to roadMat');
        }).catch((e) => console.warn('[AlpinePhotoPBR] asphalt_02 skipped:', e));
      }

      // 2. Alpine Cliff & Valley Terrain (aerial_rocks_02 2K CC0)
      if (targets.terrMat) {
        Promise.all([
          loadTex(loader, 'aerial_rocks_02_diff_2k.webp', true, maxAniso, 1, 1),
          loadTex(loader, 'aerial_rocks_02_nor_gl_2k.webp', false, maxAniso, 1, 1),
          loadTex(loader, 'aerial_rocks_02_rough_2k.webp', false, maxAniso, 1, 1)
        ]).then(([diff, nor, rough]) => {
          const m = targets.terrMat;
          m.map = diff;
          m.normalMap = nor;
          m.normalScale.set(1.65, 1.65);
          m.roughnessMap = rough;
          m.needsUpdate = true;
          console.info('[AlpinePhotoPBR] Applied 2K Poly Haven aerial_rocks_02 to terrMat');
        }).catch((e) => console.warn('[AlpinePhotoPBR] aerial_rocks_02 skipped:', e));
      }

      // 3. Distant Alpine Peaks (rock_face_03 2K CC0)
      if (targets.peakMat) {
        Promise.all([
          loadTex(loader, 'rock_face_03_diff_2k.webp', true, maxAniso, 1, 1),
          loadTex(loader, 'rock_face_03_nor_gl_2k.webp', false, maxAniso, 1, 1),
          loadTex(loader, 'rock_face_03_rough_2k.webp', false, maxAniso, 1, 1)
        ]).then(([diff, nor, rough]) => {
          const m = targets.peakMat;
          m.map = diff;
          m.normalMap = nor;
          m.normalScale.set(1.42, 1.42);
          m.roughnessMap = rough;
          m.needsUpdate = true;
          console.info('[AlpinePhotoPBR] Applied 2K Poly Haven rock_face_03 to peakMat');
        }).catch((e) => console.warn('[AlpinePhotoPBR] rock_face_03 skipped:', e));
      }

      // 4. Savoyard Chalet Snow Roofs (snow_02 2K CC0)
      if (targets.chaletSnowRoofMat) {
        Promise.all([
          loadTex(loader, 'snow_02_diff_2k.webp', true, maxAniso, 2, 2),
          loadTex(loader, 'snow_02_nor_gl_2k.webp', false, maxAniso, 2, 2),
          loadTex(loader, 'snow_02_rough_2k.webp', false, maxAniso, 2, 2)
        ]).then(([diff, nor, rough]) => {
          const m = targets.chaletSnowRoofMat;
          m.map = diff;
          m.normalMap = nor;
          m.normalScale.set(0.72, 0.72);
          m.roughnessMap = rough;
          m.roughness = 0.88;
          m.needsUpdate = true;
          console.info('[AlpinePhotoPBR] Applied 2K Poly Haven snow_02 to chaletSnowRoofMat');
        }).catch((e) => console.warn('[AlpinePhotoPBR] snow_02 skipped:', e));
      }
    }
  };

  global.AlpinePhotoPBR = AlpinePhotoPBR;
})(typeof window !== 'undefined' ? window : globalThis);
