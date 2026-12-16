import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const LFS_FILES = new Set([
  '3D/paper_tissue_box.glb',
  '3D/electronic .glb',
  '3D/15th_-_fall__banana_peel.glb',
  '3D/realistic_grass.glb',
  '3D/free_sowjet_lamp__ussr_electronics.glb',
  '3D/tomato.glb',
  '3D/bench_model_free.glb',
  '3D/classic_park_bench_low_poly.glb',
  '3D/european_building_facades.glb',
  '3D/green bin.glb',
  '3D/nokia_3310_retro_electronics_challenge.glb',
  '3D/palm_trees.glb',
  '3D/realistic_tree.glb',
  '3D/blue bin.glb',
  '3D/paper_ball_free.glb',
]);

export function resolveModelUrl(relPath) {
  const clean = relPath.replace(/^\.\//, '').replace(/^\//, '');
  const isGithubPages =
    typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

  if (isGithubPages && LFS_FILES.has(clean)) {
    return encodeURI(`https://media.githubusercontent.com/media/sasirekha553/EcoSprint-VR/main/${clean}`);
  }
  return encodeURI(`./${clean}`);
}

export const BIN_DEFS = [
  {
    id: 'organic',
    category: 'organic',
    name: 'ORGANIC',
    subtitle: 'Green • Food & Bio',
    color: 0x22c55e,
    cssColor: '#22c55e',
    file: './3D/green bin.glb',
    position: new THREE.Vector3(-3.8, 0, -9.6),
    targetSize: 1.75,
  },
  {
    id: 'inorganic',
    category: 'inorganic',
    name: 'INORGANIC',
    subtitle: 'Red • Plastic, Metal & Paper',
    color: 0xef4444,
    cssColor: '#ef4444',
    file: './3D/red bin.glb',
    position: new THREE.Vector3(0, 0, -9.6),
    targetSize: 1.75,
  },
  {
    id: 'ewaste',
    category: 'ewaste',
    name: 'E-WASTE',
    subtitle: 'Blue • Electronics & Batteries',
    color: 0x3b82f6,
    cssColor: '#3b82f6',
    file: './3D/blue bin.glb',
    position: new THREE.Vector3(3.8, 0, -9.6),
    targetSize: 1.75,
  },
];

export const WASTE_DEFS = [
  // Organic (Green)
  {
    id: 'banana_peel',
    name: 'Banana Peel',
    category: 'organic',
    file: './3D/15th_-_fall__banana_peel.glb',
    targetSize: 0.85,
  },
  {
    id: 'orange_peel',
    name: 'Orange Peel',
    category: 'organic',
    file: './3D/half_peeled_orange.glb',
    targetSize: 0.68,
  },
  {
    id: 'tomato',
    name: 'Rotten Tomato',
    category: 'organic',
    file: './3D/tomato.glb',
    targetSize: 0.64,
  },

  // Inorganic (Red)
  {
    id: 'water_bottle',
    name: 'Plastic Bottle',
    category: 'inorganic',
    file: './3D/plastic_water_bottle.glb',
    targetSize: 0.84,
  },
  {
    id: 'cola_can',
    name: 'Cola Can',
    category: 'inorganic',
    file: './3D/simple_cola_can.glb',
    targetSize: 0.68,
  },
  {
    id: 'coffee_cup',
    name: 'Coffee Cup',
    category: 'inorganic',
    file: './3D/paper_coffee_cup.glb',
    targetSize: 0.7,
  },
  {
    id: 'crumpled_paper',
    name: 'Crumpled Paper',
    category: 'inorganic',
    file: './3D/crumpled_paper.glb',
    targetSize: 0.72,
  },
  {
    id: 'tissue_box',
    name: 'Tissue Box',
    category: 'inorganic',
    file: './3D/paper_tissue_box.glb',
    targetSize: 0.8,
  },

  // E-Waste (Blue)
  {
    id: 'aa_battery',
    name: 'AA Battery',
    category: 'ewaste',
    file: './3D/aa_battery.glb',
    targetSize: 0.68,
  },
  {
    id: 'battery_pack',
    name: 'Battery Cell',
    category: 'ewaste',
    file: './3D/battery.glb',
    targetSize: 0.7,
  },
  {
    id: 'earphones',
    name: 'Earphones',
    category: 'ewaste',
    file: './3D/earphone_-_3d_model.glb',
    targetSize: 0.78,
  },
  {
    id: 'audio_amp',
    name: 'Mini Amplifier',
    category: 'ewaste',
    file: './3D/electronic .glb',
    targetSize: 0.85,
  },
  {
    id: 'retro_lamp',
    name: 'Electric Lamp',
    category: 'ewaste',
    file: './3D/free_sowjet_lamp__ussr_electronics.glb',
    targetSize: 0.9,
  },
  {
    id: 'nokia_phone',
    name: 'Nokia 3310',
    category: 'ewaste',
    file: './3D/nokia_3310_retro_electronics_challenge.glb',
    targetSize: 0.78,
  },
];

export const SCENERY_DEFS = {
  buildings: './3D/european_building_facades.glb',
  grass: './3D/realistic_grass.glb',
  tree: './3D/realistic_tree.glb',
  palm: './3D/palm_trees.glb',
  benchModern: './3D/bench_model_free.glb',
  benchClassic: './3D/classic_park_bench_low_poly.glb',
};

/**
 * Compatibility plugin for GLB models using KHR_materials_pbrSpecularGlossiness.
 */
class KHRPbrSpecularGlossinessPlugin {
  constructor(parser) {
    this.parser = parser;
    this.name = 'KHR_materials_pbrSpecularGlossiness';
  }

  getMaterialType(materialIndex) {
    const matDef = this.parser.json.materials?.[materialIndex];
    if (matDef?.extensions?.[this.name]) {
      return THREE.MeshStandardMaterial;
    }
    return null;
  }

  extendMaterialParams(materialIndex, materialParams) {
    const matDef = this.parser.json.materials?.[materialIndex];
    const ext = matDef?.extensions?.[this.name];
    if (!ext) return Promise.resolve();

    const pending = [];
    if (Array.isArray(ext.diffuseFactor)) {
      materialParams.color = new THREE.Color().fromArray(ext.diffuseFactor);
      if (ext.diffuseFactor.length > 3 && ext.diffuseFactor[3] < 1) {
        materialParams.opacity = ext.diffuseFactor[3];
        materialParams.transparent = true;
      }
    } else {
      materialParams.color = new THREE.Color(0xffffff);
    }

    const glossiness = ext.glossinessFactor !== undefined ? ext.glossinessFactor : 0.6;
    materialParams.roughness = THREE.MathUtils.clamp(1.0 - glossiness, 0.15, 0.95);
    materialParams.metalness = 0.08;

    if (ext.diffuseTexture) {
      pending.push(
        this.parser.assignTexture(materialParams, 'map', ext.diffuseTexture, THREE.SRGBColorSpace)
      );
    }

    return Promise.all(pending);
  }
}

export function createGLTFLoader() {
  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');
  loader.register((parser) => new KHRPbrSpecularGlossinessPlugin(parser));
  return loader;
}

export function normalizeModel(object, targetSize, alignBottom = true) {
  const wrapper = new THREE.Group();
  wrapper.add(object);

  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
  const scale = targetSize / maxDim;
  object.scale.multiplyScalar(scale);

  object.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(object);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  object.position.x -= scaledCenter.x;
  object.position.z -= scaledCenter.z;
  if (alignBottom) {
    object.position.y -= scaledBox.min.y;
  } else {
    object.position.y -= scaledCenter.y;
  }

  wrapper.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  wrapper.userData.height = scaledSize.y;
  wrapper.userData.bounds = scaledSize;
  return wrapper;
}

function loadEntry(loader, entry, timeoutMs = 45000) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        console.warn('Timed out loading model:', entry.url);
        resolve(null);
      }
    }, timeoutMs);

    loader.load(
      resolveModelUrl(entry.url),
      (gltf) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(gltf.scene);
        }
      },
      undefined,
      (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          console.warn('Failed to load model:', entry.url, err);
          resolve(null);
        }
      }
    );
  });
}

export async function loadAllModels(onProgress) {
  const loader = createGLTFLoader();
  const entries = [
    ...BIN_DEFS.map((b) => ({ key: `bin:${b.id}`, url: b.file })),
    ...WASTE_DEFS.map((w) => ({ key: `waste:${w.id}`, url: w.file })),
  ];

  const loaded = new Map();
  let completed = 0;

  const BATCH_SIZE = 4;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    await Promise.all(
      entries.slice(i, i + BATCH_SIZE).map(async (entry) => {
        const scene = await loadEntry(loader, entry);
        if (scene) loaded.set(entry.key, scene);
        completed += 1;
        onProgress?.(completed, entries.length, entry.url);
      })
    );
  }

  return loaded;
}

export async function loadSceneryModels(onLoadedOne) {
  const loader = createGLTFLoader();
  const entries = Object.entries(SCENERY_DEFS).map(([k, url]) => ({
    key: k,
    url,
  }));

  for (const entry of entries) {
    const scene = await loadEntry(loader, entry, 35000);
    if (scene) {
      onLoadedOne?.(entry.key, scene);
    }
  }
}
