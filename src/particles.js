import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.geo = new THREE.SphereGeometry(0.06, 8, 8);
  }

  emitBurst(origin, colorHex, count = 26) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.copy(origin);
      mesh.raycast = () => {};

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 3.4;
      const vy = 2.4 + Math.random() * 3.8;

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, vy, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        gravity: 9.5,
        scaleRate: 1.0,
      });
    }
  }

  emitDust(origin) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.45,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.22,
      0.06,
      origin.z + (Math.random() - 0.5) * 0.22
    );
    mesh.scale.setScalar(1.1);
    mesh.raycast = () => {};
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4),
      life: 0,
      maxLife: 0.35 + Math.random() * 0.15,
      gravity: 0.3,
      scaleRate: 2.2,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) p.mesh.position.y = 0.03;
      p.mesh.material.opacity = 1 - t;
      if (p.scaleRate > 1) {
        p.mesh.scale.setScalar(1 + t * p.scaleRate);
      } else {
        p.mesh.scale.setScalar(1 - t * 0.6);
      }
    }
  }
}
