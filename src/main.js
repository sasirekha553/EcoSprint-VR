import * as THREE from 'three';
import {
  WASTE_DEFS,
  loadAllModels,
  loadSceneryModels,
  normalizeModel,
} from './assets.js';
import { createNameLabel, createDOMLabel, createVRScoreboard } from './labels.js';
import { ParticleSystem } from './particles.js';
import { HumanRunner, RUNNER_STATES } from './runner.js';
import { buildEnvironment, placeSceneryItem, HOME_POSITION } from './environment.js';
import { soundFX } from './audio.js';

// DOM refs
const canvas = document.getElementById('game-canvas');
const labelsLayer = document.getElementById('labels-layer');
const hudEl = document.getElementById('hud');
const statusBarEl = document.getElementById('status-bar');
const scoreEl = document.getElementById('hud-score');
const sortedEl = document.getElementById('hud-sorted');
const streakEl = document.getElementById('hud-streak');
const timerPanelEl = document.getElementById('timer-panel');
const timerEl = document.getElementById('hud-timer');
const timerFillEl = document.getElementById('timer-bar-fill');
const pip1El = document.getElementById('pip-1');
const pip2El = document.getElementById('pip-2');
const mistakesTextEl = document.getElementById('hud-mistakes-text');
const carryingBadgeEl = document.getElementById('carrying-badge');
const carryingTextEl = document.getElementById('carrying-text');
const statusMsgEl = document.getElementById('status-message');
const feedbackToastEl = document.getElementById('feedback-toast');
const reticleEl = document.getElementById('reticle');

const loadingPill = document.getElementById('loading-pill');
const loadingBar = document.getElementById('loading-bar');
const loadingText = document.getElementById('loading-text');
const timerOptionBtns = document.querySelectorAll('#timer-options .mini-opt');

const endOverlay = document.getElementById('end-overlay');
const endBadge = document.getElementById('end-badge');
const endTitle = document.getElementById('end-title');
const endReason = document.getElementById('end-reason');
const endScore = document.getElementById('end-score');
const endSorted = document.getElementById('end-sorted');
const endMistakes = document.getElementById('end-mistakes');
const endTime = document.getElementById('end-time');
const btnRestart = document.getElementById('btn-restart');
const btnRestartHud = document.getElementById('btn-restart-hud');

const btnCamera = document.getElementById('btn-camera');
const btnSound = document.getElementById('btn-sound');
const btnVR = document.getElementById('btn-vr');

// Three.js core
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.xr.enabled = true;

const scene = new THREE.Scene();

// Camera & VR Rig
const cameraRig = new THREE.Group();
cameraRig.position.set(0, 0, 10.2);
scene.add(cameraRig);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 160);
camera.position.set(0, 4.15, 0);
cameraRig.add(camera);

function isPortraitScreen() {
  return window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
}

function applyCameraProjection() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.aspect = aspect;
  camera.fov = aspect < 0.85 ? 72 : 56;
  camera.updateProjectionMatrix();
}
applyCameraProjection();

// Desktop look angles
let desktopYaw = 0;
let desktopPitch = -0.31;
const CAMERA_MODES = ['vr-eye', 'overview', 'follow'];
let cameraModeIdx = 0;

// Game State
const MAX_MISTAKES = 2;
let matchDuration = 150;
let timeLeft = 150;
let lastWholeSec = 150;
let score = 0;
let streak = 0;
let mistakes = 0;
let sortedCount = 0;
let gamePhase = 'loading'; // 'loading' | 'playing' | 'ended'
let statusMessage = 'Click any scattered waste to pick it up!';
let toastTimeout = null;

// World Objects
let loadedModels = new Map();
let bins = [];
let wastes = [];
let interactables = [];
let runner = null;
let particles = null;
let vrScoreboard = null;
let homeLabel3D = null;
let homeDomLabel = null;
let hoveredItem = null;

// Raycasting & Projection
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2(0, 0);
const tempMatrix = new THREE.Matrix4();
const projVec = new THREE.Vector3();

// WebXR Controllers
const vrControllers = [];
let activeXRSession = null;

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function showToast(text, kind) {
  feedbackToastEl.textContent = text;
  feedbackToastEl.className = `feedback-toast ${kind}`;
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    feedbackToastEl.classList.add('hidden');
  }, 2200);
}

function updateHUD() {
  const total = wastes.length || WASTE_DEFS.length;
  scoreEl.textContent = String(score);
  sortedEl.textContent = `${sortedCount} / ${total}`;
  streakEl.textContent = `x${streak}`;

  const timeStr = formatTime(timeLeft);
  timerEl.textContent = timeStr;
  const pct = Math.max(0, Math.min(100, (timeLeft / matchDuration) * 100));
  timerFillEl.style.width = `${pct}%`;

  const isDanger = timeLeft <= 15;
  const isWarn = timeLeft <= 35 && !isDanger;
  timerPanelEl.classList.toggle('danger', isDanger);
  timerPanelEl.classList.toggle('warning', isWarn);

  pip1El.classList.toggle('used', mistakes >= 1);
  pip2El.classList.toggle('used', mistakes >= 2);
  mistakesTextEl.textContent = `${mistakes} / ${MAX_MISTAKES}`;

  statusMsgEl.textContent = statusMessage;

  if (runner?.carriedWaste) {
    carryingBadgeEl.classList.remove('hidden');
    carryingTextEl.textContent = `Carrying: ${runner.carriedWaste.name}`;
  } else {
    carryingBadgeEl.classList.add('hidden');
  }

  vrScoreboard?.update({
    score,
    timeStr,
    mistakes,
    maxMistakes: MAX_MISTAKES,
    sorted: sortedCount,
    total,
    message: statusMessage,
    isDanger,
  });
}

function generateScatterPositions(count) {
  const cols = [-4.4, -2.2, 0, 2.2, 4.4];
  const rows = [-5.8, -2.8, 0.2, 3.0];
  const slots = [];
  for (const z of rows) {
    for (const x of cols) {
      slots.push(
        new THREE.Vector3(
          x + (Math.random() - 0.5) * 0.65,
          0,
          z + (Math.random() - 0.5) * 0.65
        )
      );
    }
  }
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots.slice(0, count);
}

function spawnWastes() {
  for (const w of wastes) {
    scene.remove(w.group);
    if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
    w.domLabel?.remove();
  }
  wastes = [];

  const positions = generateScatterPositions(WASTE_DEFS.length);

  WASTE_DEFS.forEach((def, idx) => {
    const group = new THREE.Group();
    const pos = positions[idx];
    group.position.copy(pos);

    const raw = loadedModels.get(`waste:${def.id}`);
    let model;
    if (raw) {
      model = normalizeModel(raw.clone(), def.targetSize, true);
    } else {
      model = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.5, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xfacc15 })
      );
      model.position.y = 0.25;
      model.userData.height = 0.5;
    }
    model.rotation.y = Math.random() * Math.PI * 2;
    group.add(model);

    const h = model.userData.height || def.targetSize;

    // Ground selection ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.58, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);

    // Invisible padded hitbox for effortless clicking
    const hitHeight = Math.max(1.05, h + 0.35);
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, hitHeight, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = hitHeight / 2;
    group.add(hitMesh);

    // 3D Sprite Label (for VR headset mode)
    const label = createNameLabel({
      title: def.name,
      accentColor: '#facc15',
      scale: 1.0,
    });
    label.position.set(0, h + 0.45, 0);
    group.add(label);

    // Crisp Desktop DOM Label (non-blocking)
    const domLabel = createDOMLabel({
      title: def.name,
      accentColor: '#facc15',
      kind: 'waste',
    });
    labelsLayer.appendChild(domLabel);

    const wasteData = {
      type: 'waste',
      id: def.id,
      name: def.name,
      category: def.category,
      homePos: pos.clone(),
      labelHeight: h + 0.32,
      group,
      mesh: model,
      ring,
      label,
      domLabel,
      state: 'ground',
    };

    group.traverse((child) => {
      if (child.isMesh && !child.userData.isNonBlockingLabel) {
        child.userData.interactable = wasteData;
      }
    });

    scene.add(group);
    wastes.push(wasteData);
  });

  refreshInteractables();
}

function refreshInteractables() {
  interactables = [];
  for (const w of wastes) {
    if (w.state === 'ground') {
      interactables.push(w.group);
    }
  }
  for (const b of bins) {
    interactables.push(b.group);
  }
}

function handleInteraction(target) {
  if (gamePhase !== 'playing' || !target || !runner) return;
  soundFX.ensureCtx();

  if (target.type === 'waste') {
    if (target.state !== 'ground') return;

    if (
      runner.state === RUNNER_STATES.HOLDING_WASTE ||
      runner.state === RUNNER_STATES.RUNNING_TO_BIN ||
      runner.state === RUNNER_STATES.DROPPING_IN_BIN
    ) {
      statusMessage = `Carrying ${runner.carriedWaste?.name || 'waste'}! Click GREEN, RED, or BLUE dustbin!`;
      soundFX.playClick();
      updateHUD();
      return;
    }

    if (runner.state === RUNNER_STATES.RUNNING_TO_WASTE || runner.state === RUNNER_STATES.PICKING_UP) {
      statusMessage = `Runner is grabbing ${runner.targetWaste?.name || 'waste'}...`;
      updateHUD();
      return;
    }

    if (runner.selectWaste(target)) {
      soundFX.playClick();
      if (runner.state === RUNNER_STATES.RETURNING_HOME) {
        statusMessage = `Returning to Home Base, then picking up ${target.name}!`;
      } else {
        statusMessage = `Runner sprinting to pick up ${target.name}!`;
      }
      updateHUD();
    }
  } else if (target.type === 'bin') {
    if (runner.selectBin(target)) {
      soundFX.playClick();
      if (runner.state === RUNNER_STATES.RUNNING_TO_BIN) {
        statusMessage = `Running to ${target.name} dustbin...`;
      } else {
        statusMessage = `Grabbing waste & heading to ${target.name} dustbin!`;
      }
      updateHUD();
      return;
    }

    statusMessage = 'First click a scattered waste so the runner picks it up!';
    soundFX.playClick();
    updateHUD();
  }
}

function onRunnerPickedUp(waste) {
  statusMessage = `Picked up ${waste.name}! Click GREEN, RED, or BLUE dustbin!`;
  refreshInteractables();
  updateHUD();
}

function onRunnerDropComplete(waste, bin) {
  if (!waste || !bin || gamePhase !== 'playing') return;

  const isCorrect = waste.category === bin.category;

  if (isCorrect) {
    streak += 1;
    const pts = 100 + Math.max(0, streak - 1) * 25;
    score += pts;
    sortedCount += 1;
    waste.state = 'sorted';
    waste.domLabel?.classList.add('hidden');

    soundFX.playCorrect();
    particles.emitBurst(new THREE.Vector3(bin.position.x, 1.7, bin.position.z), bin.color, 34);
    showToast(`✓ +${pts} pts! (${waste.name} → ${bin.name})`, 'success');

    if (sortedCount >= wastes.length) {
      const timeBonus = Math.round(timeLeft) * 5;
      score += timeBonus;
      endGame(true, `All ${wastes.length} wastes sorted! (+${timeBonus} time bonus)`);
      return;
    }

    statusMessage = `Great! +${pts} pts. Returning to Home Base...`;
  } else {
    mistakes += 1;
    streak = 0;

    waste.state = 'ground';
    waste.group.add(waste.mesh);
    waste.domLabel?.classList.remove('hidden');
    waste.ring.visible = true;
    scene.add(waste.group);

    const correctBin = bins.find((b) => b.category === waste.category);
    soundFX.playWrong();
    particles.emitBurst(new THREE.Vector3(bin.position.x, 1.7, bin.position.z), 0xef4444, 24);
    showToast(
      `✗ Wrong! ${waste.name} goes in ${correctBin?.name || waste.category.toUpperCase()} (${mistakes}/${MAX_MISTAKES})`,
      'error'
    );

    if (mistakes >= MAX_MISTAKES) {
      endGame(false, `You dropped ${MAX_MISTAKES} wastes in the wrong dustbin!`);
      return;
    }

    statusMessage = `Wrong bin! (${mistakes}/${MAX_MISTAKES} mistakes). Returning to Home Base...`;
  }

  refreshInteractables();
  updateHUD();
}

function onRunnerReachedHome() {
  if (gamePhase !== 'playing') return;
  if (!runner.queuedWaste) {
    statusMessage = 'At Home Base! Click any waste to pick up.';
    updateHUD();
  }
}

function startGame() {
  score = 0;
  streak = 0;
  mistakes = 0;
  sortedCount = 0;
  timeLeft = matchDuration;
  lastWholeSec = matchDuration;
  statusMessage = 'Click any scattered waste to pick it up!';

  spawnWastes();
  runner.resetToHome();
  gamePhase = 'playing';

  loadingPill.classList.add('hidden');
  endOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');
  statusBarEl.classList.remove('hidden');

  updateHUD();
}

function endGame(won, reasonText) {
  gamePhase = 'ended';
  runner.queuedWaste = null;
  runner.queuedBin = null;

  if (won) {
    soundFX.playWin();
    endBadge.textContent = 'MISSION COMPLETE';
    endBadge.style.color = '#4ade80';
    endTitle.textContent = 'YOU WIN!';
    endTitle.style.color = '#4ade80';
  } else {
    soundFX.playGameOver();
    endBadge.textContent = 'GAME OVER';
    endBadge.style.color = '#f87171';
    endTitle.textContent = 'OUT!';
    endTitle.style.color = '#f87171';
  }

  endReason.textContent = reasonText;
  endScore.textContent = String(score);
  endSorted.textContent = `${sortedCount} / ${wastes.length}`;
  endMistakes.textContent = `${mistakes} / ${MAX_MISTAKES}`;
  endTime.textContent = formatTime(timeLeft);

  updateHUD();
  endOverlay.classList.remove('hidden');
}

function setupVRControllers() {
  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);

    const beamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -25),
    ]);
    const beamMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
    });
    const beam = new THREE.Line(beamGeo, beamMat);
    beam.raycast = () => {};
    controller.add(beam);

    const tipDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    tipDot.visible = false;
    tipDot.raycast = () => {};
    controller.add(tipDot);

    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
    );
    grip.rotation.x = Math.PI / 3;
    grip.raycast = () => {};
    controller.add(grip);

    controller.userData.beam = beam;
    controller.userData.tipDot = tipDot;
    controller.userData.hovered = null;

    controller.addEventListener('selectstart', () => {
      if (controller.userData.hovered) {
        handleInteraction(controller.userData.hovered);
      }
    });

    cameraRig.add(controller);
    vrControllers.push(controller);
  }
}

function getInteractableHit(ray) {
  const hits = ray.intersectObjects(interactables, true);
  for (const h of hits) {
    if (h.object.userData?.interactable) {
      return { target: h.object.userData.interactable, distance: h.distance };
    }
  }
  return null;
}

function setPointerFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

// Desktop Mouse / Touch Look + Reliable Click
let isDragging = false;
let dragMoved = 0;
let lastMouseX = 0;
let lastMouseY = 0;

canvas.addEventListener('pointerdown', (e) => {
  isDragging = true;
  dragMoved = 0;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  setPointerFromEvent(e);
});

window.addEventListener('pointermove', (e) => {
  setPointerFromEvent(e);

  if (isDragging && !renderer.xr.isPresenting) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    dragMoved += Math.hypot(dx, dy);
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    if (dragMoved > 14) {
      desktopYaw = THREE.MathUtils.clamp(desktopYaw - dx * 0.0032, -0.95, 0.95);
      desktopPitch = THREE.MathUtils.clamp(desktopPitch - dy * 0.0026, -0.7, 0.25);
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;

  if (dragMoved <= 18 && !renderer.xr.isPresenting && gamePhase === 'playing') {
    setPointerFromEvent(e);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNDC, camera);
    const hit = getInteractableHit(raycaster);
    if (hit) {
      handleInteraction(hit.target);
    }
  }
});

// UI Controls
timerOptionBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    timerOptionBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    matchDuration = Number(btn.dataset.seconds) || 150;
    if (gamePhase === 'playing' || gamePhase === 'ended') {
      soundFX.playClick();
      startGame();
    }
  });
});

btnRestart.addEventListener('click', () => {
  soundFX.playClick();
  startGame();
});

btnRestartHud.addEventListener('click', () => {
  soundFX.playClick();
  startGame();
});

btnSound.addEventListener('click', () => {
  soundFX.setMuted(!soundFX.muted);
  btnSound.textContent = soundFX.muted ? '🔇' : '🔊';
});

btnCamera.addEventListener('click', () => {
  cameraModeIdx = (cameraModeIdx + 1) % CAMERA_MODES.length;
  const mode = CAMERA_MODES[cameraModeIdx];
  const labels = {
    'vr-eye': 'VR View',
    overview: 'Top View',
    follow: 'Follow',
  };
  btnCamera.textContent = labels[mode];
  soundFX.playClick();
});

async function setupVRButton() {
  if (!('xr' in navigator)) {
    btnVR.textContent = 'Desktop VR';
    btnVR.classList.add('disabled');
    return;
  }

  const supported = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!supported) {
    btnVR.textContent = 'Desktop VR';
    btnVR.classList.add('disabled');
    return;
  }

  btnVR.addEventListener('click', async () => {
    if (activeXRSession) {
      await activeXRSession.end();
      return;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      activeXRSession = session;
      btnVR.textContent = 'Exit VR';
      session.addEventListener('end', () => {
        activeXRSession = null;
        btnVR.textContent = 'Enter VR';
      });
      await renderer.xr.setSession(session);
    } catch (err) {
      console.warn('Could not enter VR:', err);
    }
  });
}

window.addEventListener('resize', () => {
  applyCameraProjection();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function projectToScreen(worldPos, el, isHovered = false) {
  if (!el) return;
  projVec.copy(worldPos).project(camera);
  if (projVec.z > 1 || projVec.z < -1) {
    el.style.display = 'none';
    return;
  }
  el.style.display = '';
  const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  el.style.left = `${x.toFixed(1)}px`;
  el.style.top = `${y.toFixed(1)}px`;
  el.classList.toggle('hovered', isHovered);
}

function updateLabelsVisibilityAndProjection() {
  const isVR = renderer.xr.isPresenting;
  labelsLayer.classList.toggle('hidden', isVR);
  if (vrScoreboard) vrScoreboard.mesh.visible = isVR;
  if (homeLabel3D) homeLabel3D.visible = isVR;

  for (const b of bins) {
    b.label.visible = isVR;
    if (!isVR) {
      projectToScreen(
        new THREE.Vector3(b.position.x, b.labelHeight + 0.25, b.position.z),
        b.domLabel,
        hoveredItem === b
      );
    }
  }

  for (const w of wastes) {
    const show = w.state === 'ground';
    w.label.visible = isVR && show;
    if (!isVR) {
      w.domLabel.classList.toggle('hidden', !show);
      if (show) {
        projectToScreen(
          new THREE.Vector3(w.homePos.x, w.labelHeight, w.homePos.z),
          w.domLabel,
          hoveredItem === w
        );
      }
    }
  }

  if (!isVR && homeDomLabel) {
    projectToScreen(
      new THREE.Vector3(HOME_POSITION.x, 1.95, HOME_POSITION.z),
      homeDomLabel,
      false
    );
  }
}

function updateHoverVisuals(elapsed) {
  const carrying = runner?.state === RUNNER_STATES.HOLDING_WASTE || Boolean(runner?.queuedBin);

  for (const w of wastes) {
    if (w.state !== 'ground') continue;
    const isHov = hoveredItem === w;
    w.ring.material.opacity = isHov ? 0.98 : 0.45;
    w.ring.material.color.setHex(isHov ? 0x38bdf8 : 0xfacc15);
    const s = isHov ? 1.2 + Math.sin(elapsed * 8) * 0.06 : 1.0;
    w.ring.scale.setScalar(s);
    const baseScale = w.label.userData.baseScale;
    w.label.scale.copy(baseScale).multiplyScalar(isHov ? 1.16 : 1.0);
  }

  for (const b of bins) {
    const isHov = hoveredItem === b;
    const pulse = carrying ? 0.7 + Math.sin(elapsed * 6) * 0.25 : 0.4;
    b.pulseRing.material.opacity = isHov ? 1.0 : pulse;
    const s = isHov ? 1.15 : carrying ? 1.0 + Math.sin(elapsed * 6) * 0.05 : 1.0;
    b.pulseRing.scale.setScalar(s);
    const baseScale = b.label.userData.baseScale;
    b.label.scale.copy(baseScale).multiplyScalar(isHov ? 1.12 : 1.0);
  }
}

function updateDesktopCamera(dt) {
  if (renderer.xr.isPresenting) return;
  const mode = CAMERA_MODES[cameraModeIdx];
  const portrait = isPortraitScreen();

  if (mode === 'vr-eye') {
    const rigZ = portrait ? 11.8 : 10.2;
    const camY = portrait ? 5.6 : 4.15;
    cameraRig.position.lerp(new THREE.Vector3(0, 0, rigZ), Math.min(1, dt * 6));
    camera.position.lerp(new THREE.Vector3(0, camY, 0), Math.min(1, dt * 6));
    camera.rotation.order = 'YXZ';
    camera.rotation.y = desktopYaw;
    camera.rotation.x = portrait && desktopPitch === -0.31 ? -0.36 : desktopPitch;
    camera.rotation.z = 0;
  } else if (mode === 'overview') {
    cameraRig.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 5));
    camera.position.lerp(new THREE.Vector3(0, portrait ? 15.5 : 12.2, portrait ? 13.5 : 11.2), Math.min(1, dt * 5));
    camera.lookAt(0, 0.4, -2.5);
  } else if (mode === 'follow' && runner) {
    const rp = runner.group.position;
    cameraRig.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 5));
    camera.position.lerp(new THREE.Vector3(rp.x * 0.55, 4.0, rp.z + 5.8), Math.min(1, dt * 5));
    camera.lookAt(rp.x * 0.6, 1.1, rp.z - 4.0);
  }
}

function updateVRControllerRays() {
  let vrHitItem = null;
  for (const controller of vrControllers) {
    tempMatrix.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);

    const hit = getInteractableHit(raycaster);
    const beam = controller.userData.beam;
    const tipDot = controller.userData.tipDot;

    if (hit) {
      controller.userData.hovered = hit.target;
      vrHitItem = hit.target;
      beam.material.color.setHex(0xfde047);
      tipDot.visible = true;
      tipDot.position.set(0, 0, -hit.distance);
    } else {
      controller.userData.hovered = null;
      beam.material.color.setHex(0x38bdf8);
      tipDot.visible = false;
    }
  }
  return vrHitItem;
}

function animate() {
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  if (gamePhase === 'playing') {
    timeLeft = Math.max(0, timeLeft - dt);
    const whole = Math.ceil(timeLeft);
    if (whole !== lastWholeSec) {
      lastWholeSec = whole;
      if (whole > 0 && whole <= 15) {
        soundFX.playTick();
      }
      updateHUD();
    }

    if (timeLeft <= 0) {
      endGame(false, 'Time ran out before all wastes were sorted!');
    }
  }

  runner?.update(dt);
  particles?.update(dt);
  updateDesktopCamera(dt);

  if (renderer.xr.isPresenting) {
    hoveredItem = updateVRControllerRays();
  } else if (gamePhase === 'playing') {
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNDC, camera);
    const hit = getInteractableHit(raycaster);
    hoveredItem = hit ? hit.target : null;
    reticleEl.classList.toggle('hovering', Boolean(hoveredItem));
    canvas.style.cursor = hoveredItem ? 'pointer' : 'crosshair';
  } else {
    hoveredItem = null;
  }

  updateHoverVisuals(elapsed);
  updateLabelsVisibilityAndProjection();
  renderer.render(scene, camera);
}

async function init() {
  particles = new ParticleSystem(scene);
  vrScoreboard = createVRScoreboard();
  scene.add(vrScoreboard.mesh);
  setupVRControllers();
  setupVRButton();

  renderer.setAnimationLoop(animate);

  loadedModels = await loadAllModels((done, total) => {
    const pct = Math.round((done / total) * 100);
    loadingBar.style.width = `${pct}%`;
    loadingText.textContent = `Loading 3D VR Arena (${done}/${total})... ${pct}%`;
  });

  const env = buildEnvironment(scene, loadedModels, labelsLayer);
  bins = env.bins;
  homeLabel3D = env.homeLabel;
  homeDomLabel = env.homeDomLabel;

  runner = new HumanRunner(scene, particles, HOME_POSITION);
  runner.onPickedUp = onRunnerPickedUp;
  runner.onDropComplete = onRunnerDropComplete;
  runner.onReachedHome = onRunnerReachedHome;

  // Go straight into the game with no start text box!
  startGame();

  // Stream background park scenery (trees, benches, buildings) without delaying start
  loadSceneryModels((key, raw) => {
    placeSceneryItem(scene, key, raw);
  });
}

init();
