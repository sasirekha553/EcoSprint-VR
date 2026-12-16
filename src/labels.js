import * as THREE from 'three';

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * High-DPI 3D Billboard Sprite used inside WebXR VR headsets.
 * raycast is disabled so it never blocks pointer hits or controller lasers.
 */
export function createNameLabel({
  title,
  subtitle = '',
  accentColor = '#38bdf8',
  scale = 1.0,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = subtitle ? 280 : 180;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const pad = 16;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  ctx.fillStyle = 'rgba(7, 13, 25, 0.92)';
  drawRoundedRect(ctx, pad, pad, w, h, 44);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = accentColor;
  drawRoundedRect(ctx, pad, pad, w, h, 44);
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(pad + 60, canvas.height / 2 - (subtitle ? 20 : 0), 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const titleY = subtitle ? canvas.height / 2 - 32 : canvas.height / 2;
  ctx.fillText(title, pad + 110, titleY, w - 140);

  if (subtitle) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, pad + 110, canvas.height / 2 + 50, w - 140);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });

  const sprite = new THREE.Sprite(material);
  const aspect = canvas.width / canvas.height;
  const baseHeight = (subtitle ? 0.68 : 0.45) * scale;
  sprite.scale.set(baseHeight * aspect, baseHeight, 1);
  sprite.renderOrder = 10;
  sprite.visible = false; // Shown in WebXR VR mode; desktop uses razor-sharp DOM labels

  sprite.raycast = () => {};
  sprite.userData.isNonBlockingLabel = true;
  sprite.userData.baseScale = sprite.scale.clone();

  return sprite;
}

/**
 * Creates a razor-sharp non-blocking HTML floating label for Desktop VR mode.
 */
export function createDOMLabel({ title, subtitle = '', accentColor = '#facc15', kind = 'waste' }) {
  const el = document.createElement('div');
  el.className = `world-label ${kind}-label`;
  el.style.borderColor = accentColor;

  if (kind === 'bin') {
    const main = document.createElement('div');
    main.className = 'wl-main';
    const dot = document.createElement('span');
    dot.className = 'wl-dot';
    dot.style.background = accentColor;
    const text = document.createElement('span');
    text.textContent = title;
    main.append(dot, text);

    const sub = document.createElement('div');
    sub.className = 'wl-sub';
    sub.textContent = subtitle;
    el.append(main, sub);
  } else {
    const dot = document.createElement('span');
    dot.className = 'wl-dot';
    dot.style.background = accentColor;
    const text = document.createElement('span');
    text.textContent = title;
    el.append(dot, text);
  }

  return el;
}

/**
 * In-world 3D VR Scoreboard shown when inside a WebXR VR headset.
 */
export function createVRScoreboard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;

  const geo = new THREE.PlaneGeometry(7.2, 2.25);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 5.2, -11.4);
  mesh.visible = false; // Shown in WebXR VR mode
  mesh.raycast = () => {};

  function update({ score, timeStr, mistakes, maxMistakes, sorted, total, message, isDanger }) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(8, 15, 30, 0.92)';
    drawRoundedRect(ctx, 10, 10, canvas.width - 20, canvas.height - 20, 32);
    ctx.fill();

    ctx.lineWidth = 6;
    ctx.strokeStyle = isDanger ? '#ef4444' : '#38bdf8';
    drawRoundedRect(ctx, 10, 10, canvas.width - 20, canvas.height - 20, 32);
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ECO RUNNER VR  •  SORT THE WASTES', canvas.width / 2, 54);

    const cols = [
      { label: 'SCORE', value: String(score), color: '#f8fafc' },
      { label: 'TIME', value: timeStr, color: isDanger ? '#f87171' : '#38bdf8' },
      { label: 'WRONG (MAX 2)', value: `${mistakes} / ${maxMistakes}`, color: mistakes > 0 ? '#f87171' : '#4ade80' },
      { label: 'SORTED', value: `${sorted} / ${total}`, color: '#fde047' },
    ];

    cols.forEach((c, idx) => {
      const cx = 140 + idx * 248;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 22px "Segoe UI", sans-serif';
      ctx.fillText(c.label, cx, 114);

      ctx.fillStyle = c.color;
      ctx.font = '900 54px "Segoe UI", sans-serif';
      ctx.fillText(c.value, cx, 174);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundedRect(ctx, 44, 218, canvas.width - 88, 66, 18);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Segoe UI", sans-serif';
    ctx.fillText(message, canvas.width / 2, 260, canvas.width - 120);

    texture.needsUpdate = true;
  }

  return { mesh, update };
}
