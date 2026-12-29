/* ============================================================================
 * ALPINE '86 — REAL CC0 PHOTOGRAMMETRY 3D MODELS LOADER (POLY HAVEN glTF)
 * - Replaces procedural sphere-boulders with real 3D photogrammetry rocks
 *   (rock_07 & rock_09) using GPU InstancedMesh
 * - Adds real 3D sculpted cliff outcrops (rock_face_01) along mountain walls
 * - Adds real 3D weathered Alpine tree stumps (tree_stump_01) along clearings
 * - Adds subtle procedural Alpine snow-cap dusting on upward-facing normals
 *   so real photogrammetry rocks integrate seamlessly into the winter pass
 * - 100% Potato preset bypass
 * ============================================================================ */
(function (global) {
  'use strict';

  let loaded = false;

  /**
   * Extracts the primary mesh from a loaded glTF scene and normalizes its geometry
   * so X/Z are centered at 0, bottom Y = 0, and max extent = 1.0 unit.
   */
  function extractNormalizedMesh(gltf) {
    let found = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((obj) => {
      if (!found && obj.isMesh && obj.geometry) {
        found = obj;
      }
    });
    if (!found) return null;

    const geo = found.geometry.clone();
    geo.applyMatrix4(found.matrixWorld);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bb.getSize(size);
    bb.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const inv = 1.0 / maxDim;
    // Center X/Z, sit bottom cleanly at Y = 0, normalize max dimension to 1.0
    geo.translate(-center.x, -bb.min.y, -center.z);
    geo.scale(inv, inv, inv);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const mat = found.material.clone();
    // Ensure crisp Alpine snow-dusting on upward-facing ledges of real photogrammetry models
    attachAlpineSnowDust(mat);
    return { geo, mat };
  }

  function attachAlpineSnowDust(mat) {
    if (!mat || !mat.isMeshStandardMaterial) return;
    mat.envMapIntensity = 0.65;
    const prevCompile = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () {
      const base = prevKey ? prevKey.call(this) : '';
      return (base ? base + '_' : '') + 'real_model_snow_dust';
    };
    mat.onBeforeCompile = function (shader, rendererRef) {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRealWorldNormal;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 _rwN = objectNormal;
        #ifdef USE_INSTANCING
          _rwN = mat3( instanceMatrix ) * _rwN;
        #endif
        vRealWorldNormal = normalize( mat3( modelMatrix ) * _rwN );`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRealWorldNormal;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float _rockLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
        float _snowCapMask = smoothstep( 0.62, 0.90, vRealWorldNormal.y ) * smoothstep( 0.08, 0.42, _rockLuma );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.93, 0.98 ), _snowCapMask * 0.48 );`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float _snowCapR = smoothstep( 0.56, 0.86, vRealWorldNormal.y );
        roughnessFactor = mix( roughnessFactor, 0.76, _snowCapR * 0.65 );`
      );
    };
    mat.needsUpdate = true;
  }

  function loadGLTF(loader, url) {
    return new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
  }

  const AlpineRealModels = {
    async applyAll(ctx) {
      if (loaded || !ctx || ctx.quality === 'potato') return;
      if (typeof THREE.GLTFLoader !== 'function') {
        console.warn('[AlpineRealModels] THREE.GLTFLoader unavailable');
        return;
      }
      loaded = true;

      const loader = new THREE.GLTFLoader();
      const dummy = new THREE.Object3D();
      const {
        scene,
        trackFrames,
        TRACK_SAMPLES,
        ROAD_HALF_WIDTH,
        sampleAlpineTerrainY,
        getTerrainSlope,
        potatoHideMeshes,
        procRocksMesh,
        rockList,
        attachWorldShaders
      } = ctx;

      // 1. Replace procedural sphere-boulders with real photogrammetry rock_07 + rock_09
      if (rockList && rockList.length > 0) {
        Promise.all([
          loadGLTF(loader, 'assets/models/rock_07/rock_07_1k.gltf'),
          loadGLTF(loader, 'assets/models/rock_09/rock_09_1k.gltf')
        ]).then(([g07, g09]) => {
          const m07 = extractNormalizedMesh(g07);
          const m09 = extractNormalizedMesh(g09);
          if (!m07 || !m09) return;
          if (attachWorldShaders) {
            attachWorldShaders(m07.mat);
            attachWorldShaders(m09.mat);
          }

          const listA = [];
          const listB = [];
          rockList.forEach((r, idx) => {
            if (idx % 2 === 0) listA.push({ r, idx });
            else listB.push({ r, idx });
          });

          const buildBatch = (meshData, items) => {
            if (!items.length) return null;
            const inst = new THREE.InstancedMesh(meshData.geo, meshData.mat, items.length);
            items.forEach((item, k) => {
              const { r, idx } = item;
              const scale = r.s * 3.6;
              dummy.position.set(r.p.x, r.p.y - 0.18 * r.s, r.p.z);
              dummy.rotation.set((idx % 5) * 0.05 - 0.10, idx * 1.618, (idx % 3) * 0.05 - 0.05);
              dummy.scale.set(scale * 1.15, scale * 0.92, scale);
              dummy.updateMatrix();
              inst.setMatrixAt(k, dummy.matrix);
            });
            inst.castShadow = true;
            inst.receiveShadow = true;
            if (potatoHideMeshes) potatoHideMeshes.push(inst);
            scene.add(inst);
            return inst;
          };

          buildBatch(m07, listA);
          buildBatch(m09, listB);

          // Hide old procedural sphere-boulder mesh seamlessly
          if (procRocksMesh) procRocksMesh.visible = false;
          console.info(`[AlpineRealModels] Replaced ${rockList.length} procedural boulders with real Poly Haven rock_07 + rock_09`);
        }).catch((e) => console.warn('[AlpineRealModels] Boulders load skipped:', e));
      }

      // 2. Add real 3D photogrammetry cliff outcrops (rock_face_01) embedded along mountain walls
      loadGLTF(loader, 'assets/models/rock_face_01/rock_face_01_1k.gltf')
        .then((gCliff) => {
          const mCliff = extractNormalizedMesh(gCliff);
          if (!mCliff) return;
          if (attachWorldShaders) attachWorldShaders(mCliff.mat);

          const cliffPlacements = [];
          for (let i = 14; i < TRACK_SAMPLES - 14; i += 6) {
            const f = trackFrames[i];
            if (!f || f.bridgeBlend > 0.08 || f.tunnelBlend > 0.08 || f.villageFlat > 0.2) continue;
            // Place strictly on the mountain-wall side well clear of road asphalt
            const wallSide = -f.cliffSide; // -cliffSide is the solid mountain wall (cliffSide is the open abyss!)
            const distOut = ROAD_HALF_WIDTH + 9.2 + ((i * 19) % 7) * 1.3;
            const px = f.pos.x + f.right.x * wallSide * distOut;
            const pz = f.pos.z + f.right.z * wallSide * distOut;
            const py = sampleAlpineTerrainY(px, pz);
            if (py < f.pos.y + 2.5) continue; // Hard guard: only embed cliffs into rising mountain walls!
            const yaw = Math.atan2(-f.right.x * wallSide, -f.right.z * wallSide) + (((i * 7) % 5) - 2) * 0.14;
            const s = 9.5 + ((i * 13) % 5) * 1.8;
            cliffPlacements.push({ x: px, y: py - 2.8, z: pz, yaw, s });
          }

          if (cliffPlacements.length) {
            const inst = new THREE.InstancedMesh(mCliff.geo, mCliff.mat, cliffPlacements.length);
            cliffPlacements.forEach((c, idx) => {
              dummy.position.set(c.x, c.y, c.z);
              dummy.rotation.set(0, c.yaw, 0);
              dummy.scale.set(c.s * 1.25, c.s * 0.95, c.s * 0.85);
              dummy.updateMatrix();
              inst.setMatrixAt(idx, dummy.matrix);
            });
            inst.castShadow = true;
            inst.receiveShadow = true;
            if (potatoHideMeshes) potatoHideMeshes.push(inst);
            scene.add(inst);
            console.info(`[AlpineRealModels] Placed ${cliffPlacements.length} real 3D rock_face_01 cliff outcrops`);
          }
        })
        .catch((e) => console.warn('[AlpineRealModels] rock_face_01 skipped:', e));

      // 3. Add real 3D photogrammetry tree stumps (tree_stump_01) for roadside set dressing
      loadGLTF(loader, 'assets/models/tree_stump_01/tree_stump_01_1k.gltf')
        .then((gStump) => {
          const mStump = extractNormalizedMesh(gStump);
          if (!mStump) return;
          if (attachWorldShaders) attachWorldShaders(mStump.mat);

          const stumpPlacements = [];
          for (let i = 10; i < TRACK_SAMPLES - 10; i += 7) {
            const f = trackFrames[i];
            if (!f || f.bridgeBlend > 0.1 || f.tunnelBlend > 0.1) continue;
            const side = (i % 2 === 0) ? -1 : 1;
            const distOut = ROAD_HALF_WIDTH + 3.4 + ((i * 11) % 5) * 0.95;
            const px = f.pos.x + f.right.x * side * distOut;
            const pz = f.pos.z + f.right.z * side * distOut;
            if (getTerrainSlope(px, pz) > 0.62) continue;
            const py = sampleAlpineTerrainY(px, pz);
            const s = 1.15 + ((i * 17) % 5) * 0.16;
            stumpPlacements.push({ x: px, y: py - 0.12, z: pz, yaw: i * 2.17, s });
          }

          if (stumpPlacements.length) {
            const inst = new THREE.InstancedMesh(mStump.geo, mStump.mat, stumpPlacements.length);
            stumpPlacements.forEach((st, idx) => {
              dummy.position.set(st.x, st.y, st.z);
              dummy.rotation.set(0, st.yaw, 0);
              dummy.scale.set(st.s, st.s, st.s);
              dummy.updateMatrix();
              inst.setMatrixAt(idx, dummy.matrix);
            });
            inst.castShadow = true;
            inst.receiveShadow = true;
            if (potatoHideMeshes) potatoHideMeshes.push(inst);
            scene.add(inst);
            console.info(`[AlpineRealModels] Placed ${stumpPlacements.length} real 3D tree_stump_01 roadside props`);
          }
        })
        .catch((e) => console.warn('[AlpineRealModels] tree_stump_01 skipped:', e));
    }
  };

  global.AlpineRealModels = AlpineRealModels;
})(typeof window !== 'undefined' ? window : globalThis);
