import * as THREE from 'three';
import { BIN_DEFS, normalizeModel } from './assets.js';
import { createNameLabel, createDOMLabel } from './labels.js';

export const HOME_POSITION = new THREE.Vector3(0, 0, 6.2);

export function buildEnvironment(scene, loadedModels, labelsLayer) {
  // Lighting
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, 1.85);
  sun.position.set(14, 24, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.5);
  fillLight.position.set(-12, 10, -10);
  scene.add(fillLight);

  // Sky & Fog
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.FogExp2(0xbae6fd, 0.011);

  // Outer Park Grass Ground
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a38,
    roughness: 0.95,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  ground.raycast = () => {};
  scene.add(ground);

  // Central VR Eco-Park Walkway (clear playable zone: x in [-6.4, 6.4], z in [-14, 10])
  const plazaGeo = new THREE.BoxGeometry(13.2, 0.04, 24.5);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
  });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, -0.02, -1.8);
  plaza.receiveShadow = true;
  plaza.raycast = () => {};
  scene.add(plaza);

  // Subtle glowing lane border strips
  const borderMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
  });
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 24.5), borderMat);
    strip.position.set(side * 6.55, 0.015, -1.8);
    strip.raycast = () => {};
    scene.add(strip);
  }

  // Home Base Pad (Initial Position)
  const homeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.08, 40),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  homeRing.rotation.x = -Math.PI / 2;
  homeRing.position.set(HOME_POSITION.x, 0.018, HOME_POSITION.z);
  homeRing.raycast = () => {};
  scene.add(homeRing);

  const homeDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.84, 36),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.2,
    })
  );
  homeDisc.rotation.x = -Math.PI / 2;
  homeDisc.position.set(HOME_POSITION.x, 0.014, HOME_POSITION.z);
  homeDisc.raycast = () => {};
  scene.add(homeDisc);

  const homeLabel = createNameLabel({
    title: 'HOME BASE',
    accentColor: '#38bdf8',
    scale: 1.0,
  });
  homeLabel.position.set(HOME_POSITION.x, 2.25, HOME_POSITION.z);
  scene.add(homeLabel);

  const homeDomLabel = createDOMLabel({
    title: 'HOME BASE',
    accentColor: '#38bdf8',
    kind: 'home',
  });
  labelsLayer?.appendChild(homeDomLabel);

  // Place Downloaded Scenery OUTSIDE the playable arena
  placeScenery(scene, loadedModels);

  // Build 3 Interactive Dustbins at the far end
  const bins = [];
  for (const def of BIN_DEFS) {
    const binGroup = new THREE.Group();
    binGroup.position.copy(def.position);

    const raw = loadedModels.get(`bin:${def.id}`);
    let binHeight = def.targetSize;
    if (raw) {
      const model = normalizeModel(raw.clone(), def.targetSize, true);
      binHeight = model.userData.height || def.targetSize;
      binGroup.add(model);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.48, 1.3, 20),
        new THREE.MeshStandardMaterial({ color: def.color })
      );
      fallback.position.y = 0.65;
      binGroup.add(fallback);
    }

    // Color-coded glowing base pedestal & target ring
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.08, 32),
      new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.4,
        roughness: 0.4,
      })
    );
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    binGroup.add(pad);

    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.28, 1.5, 36),
      new THREE.MeshBasicMaterial({
        color: def.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
      })
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.025;
    binGroup.add(pulseRing);

    // Invisible generous collider cylinder so clicking/touching the bin is effortless
    const hitGeo = new THREE.CylinderGeometry(1.42, 1.42, binHeight + 0.8, 16);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = (binHeight + 0.8) / 2;
    binGroup.add(hitMesh);

    // Non-blocking floating Name Label cleanly above bin
    const label = createNameLabel({
      title: def.name,
      subtitle: def.subtitle,
      accentColor: def.cssColor,
      scale: 1.5,
    });
    label.position.set(0, binHeight + 0.72, 0);
    binGroup.add(label);

    const domLabel = createDOMLabel({
      title: def.name,
      subtitle: def.subtitle,
      accentColor: def.cssColor,
      kind: 'bin',
    });
    labelsLayer?.appendChild(domLabel);

    const binData = {
      type: 'bin',
      id: def.id,
      name: def.name,
      category: def.category,
      color: def.color,
      cssColor: def.cssColor,
      position: def.position.clone(),
      labelHeight: binHeight + 0.45,
      group: binGroup,
      pulseRing,
      label,
      domLabel,
    };

    binGroup.traverse((child) => {
      if (child.isMesh && !child.userData.isNonBlockingLabel) {
        child.userData.interactable = binData;
      }
    });

    scene.add(binGroup);
    bins.push(binData);
  }

  return { bins, homeRing, homeLabel, homeDomLabel };
}

function placeScenery(scene, loadedModels) {
  const addStatic = (key, targetSize, pos, rotY = 0) => {
    const raw = loadedModels.get(`scenery:${key}`);
    if (!raw) return;
    const m = normalizeModel(raw.clone(), targetSize, true);
    m.position.copy(pos);
    m.rotation.y = rotY;
    m.traverse((c) => {
      c.raycast = () => {};
    });
    scene.add(m);
  };

  // European building facades framing the back & far sides
  addStatic('buildings', 18, new THREE.Vector3(-12, 0, -24), 0.12);
  addStatic('buildings', 18, new THREE.Vector3(12, 0, -24), -0.12);

  // Park Benches along outer walkway borders
  addStatic('benchModern', 2.6, new THREE.Vector3(-8.2, 0, 1.5), Math.PI / 2);
  addStatic('benchClassic', 2.5, new THREE.Vector3(8.2, 0, 1.5), -Math.PI / 2);
  addStatic('benchClassic', 2.5, new THREE.Vector3(-8.2, 0, -5.5), Math.PI / 2);
  addStatic('benchModern', 2.6, new THREE.Vector3(8.2, 0, -5.5), -Math.PI / 2);

  // Trees & Palms framing the green verges
  const treeSpots = [
    [-10.2, -11.5], [10.2, -11.5],
    [-10.8, -2.0], [10.8, -2.0],
    [-10.5, 6.2], [10.5, 6.2],
  ];
  treeSpots.forEach(([x, z], idx) => {
    const key = idx % 2 === 0 ? 'tree' : 'palm';
    addStatic(key, key === 'palm' ? 7.2 : 6.4, new THREE.Vector3(x, 0, z), idx * 1.1);
  });

  // Grass patches along outer edges
  const grassSpots = [
    [-8.8, -9], [8.8, -9], [-8.8, 4.2], [8.8, 4.2], [-9.2, -14.5], [9.2, -14.5],
  ];
  grassSpots.forEach(([x, z], idx) => {
    addStatic('grass', 3.4, new THREE.Vector3(x, 0, z), idx * 0.8);
  });
}
