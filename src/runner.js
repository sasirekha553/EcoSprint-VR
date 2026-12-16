import * as THREE from 'three';
import { soundFX } from './audio.js';

export const RUNNER_STATES = {
  IDLE_AT_HOME: 'IDLE_AT_HOME',
  RUNNING_TO_WASTE: 'RUNNING_TO_WASTE',
  PICKING_UP: 'PICKING_UP',
  HOLDING_WASTE: 'HOLDING_WASTE',
  RUNNING_TO_BIN: 'RUNNING_TO_BIN',
  DROPPING_IN_BIN: 'DROPPING_IN_BIN',
  RETURNING_HOME: 'RETURNING_HOME',
};

export class HumanRunner {
  constructor(scene, particles, homePosition) {
    this.scene = scene;
    this.particles = particles;
    this.homePosition = homePosition.clone();

    this.state = RUNNER_STATES.IDLE_AT_HOME;
    this.speed = 7.6; // brisk, snappy VR run speed (m/s)
    this.runCycle = 0;
    this.idleCycle = 0;
    this.stepSoundTimer = 0;
    this.dustTimer = 0;
    this.actionTimer = 0;

    this.targetWaste = null;
    this.targetBin = null;
    this.queuedWaste = null;
    this.queuedBin = null;
    this.carriedWaste = null;

    this.onPickedUp = null;
    this.onDropComplete = null;
    this.onReachedHome = null;

    this.group = new THREE.Group();
    this.group.position.copy(this.homePosition);
    this.group.rotation.y = Math.PI; // face -Z toward wastes and bins

    this.buildCharacter();
    this.scene.add(this.group);
  }

  buildCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4, emissive: 0x064e3b, emissiveIntensity: 0.25 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });

    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), jacketMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Eco chest stripe & backpack
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.1, 0.27), trimMat);
    stripe.position.y = 1.12;
    this.bodyPivot.add(stripe);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.14), trimMat);
    backpack.position.set(0, 1.08, -0.18);
    backpack.castShadow = true;
    this.bodyPivot.add(backpack);

    // Head + Cap + Visor
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.46, 0);
    this.bodyPivot.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 16), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // VR / Sport Visor Glasses (faces +Z in local space, rotated by parent group)
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.1), darkMat);
    visor.position.set(0, 0.03, 0.14);
    this.headGroup.add(visor);

    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      capMat
    );
    capDome.position.y = 0.03;
    this.headGroup.add(capDome);

    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.16), capMat);
    capBrim.position.set(0, 0.08, 0.16);
    this.headGroup.add(capBrim);

    // Arms (Pivots at shoulders)
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.31, 1.28, 0);
    this.bodyPivot.add(this.leftArmPivot);

    const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 10), jacketMat);
    lUpper.position.y = -0.2;
    lUpper.castShadow = true;
    this.leftArmPivot.add(lUpper);

    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
    lHand.position.y = -0.43;
    this.leftArmPivot.add(lHand);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.31, 1.28, 0);
    this.bodyPivot.add(this.rightArmPivot);

    const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 10), jacketMat);
    rUpper.position.y = -0.2;
    rUpper.castShadow = true;
    this.rightArmPivot.add(rUpper);

    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
    rHand.position.y = -0.43;
    this.rightArmPivot.add(rHand);

    // Carry anchor in front of chest/hands
    this.carryAnchor = new THREE.Group();
    this.carryAnchor.position.set(0, 1.18, 0.44);
    this.bodyPivot.add(this.carryAnchor);

    // Legs (Pivots at hips)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(-0.13, 0.74, 0);
    this.bodyPivot.add(this.leftLegPivot);

    const lLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 6, 10), pantsMat);
    lLeg.position.y = -0.3;
    lLeg.castShadow = true;
    this.leftLegPivot.add(lLeg);

    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat);
    lShoe.position.set(0, -0.66, 0.04);
    lShoe.castShadow = true;
    this.leftLegPivot.add(lShoe);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.13, 0.74, 0);
    this.bodyPivot.add(this.rightLegPivot);

    const rLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 6, 10), pantsMat);
    rLeg.position.y = -0.3;
    rLeg.castShadow = true;
    this.rightLegPivot.add(rLeg);

    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat);
    rShoe.position.set(0, -0.66, 0.04);
    rShoe.castShadow = true;
    this.rightLegPivot.add(rShoe);

    // Prevent raycasting the runner himself from blocking waste/bin clicks
    this.group.traverse((obj) => {
      obj.raycast = () => {};
    });
  }

  resetToHome() {
    if (this.carriedWaste) {
      this.carryAnchor.remove(this.carriedWaste.mesh);
      this.carriedWaste = null;
    }
    this.targetWaste = null;
    this.targetBin = null;
    this.queuedWaste = null;
    this.queuedBin = null;
    this.state = RUNNER_STATES.IDLE_AT_HOME;
    this.group.position.copy(this.homePosition);
    this.group.rotation.y = Math.PI;
    this.resetLimbs();
  }

  resetLimbs() {
    this.bodyPivot.position.y = 0;
    this.bodyPivot.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0);
    this.rightArmPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
  }

  selectWaste(waste) {
    if (this.state === RUNNER_STATES.IDLE_AT_HOME) {
      this.targetWaste = waste;
      this.queuedWaste = null;
      this.queuedBin = null;
      this.state = RUNNER_STATES.RUNNING_TO_WASTE;
      return true;
    }
    if (this.state === RUNNER_STATES.RETURNING_HOME) {
      // Queue next waste so runner finishes returning to Initial Position first!
      this.queuedWaste = waste;
      this.queuedBin = null;
      return true;
    }
    return false;
  }

  selectBin(bin) {
    if (this.state === RUNNER_STATES.HOLDING_WASTE && this.carriedWaste) {
      this.targetBin = bin;
      this.queuedBin = null;
      this.state = RUNNER_STATES.RUNNING_TO_BIN;
      return true;
    }
    if (this.state === RUNNER_STATES.RUNNING_TO_WASTE || this.state === RUNNER_STATES.PICKING_UP) {
      // Allow clicking bin early while runner is on the way to grab the waste!
      this.queuedBin = bin;
      return true;
    }
    return false;
  }

  facePoint(targetPos, dt) {
    const dx = targetPos.x - this.group.position.x;
    const dz = targetPos.z - this.group.position.z;
    if (dx * dx + dz * dz < 0.0001) return;
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, dt * 14);
  }

  moveToward(targetPos, stopDist, dt) {
    const pos = this.group.position;
    const dx = targetPos.x - pos.x;
    const dz = targetPos.z - pos.z;
    const dist = Math.hypot(dx, dz);
    this.facePoint(targetPos, dt);

    if (dist <= stopDist + 0.02) {
      return true;
    }

    const step = Math.min(this.speed * dt, Math.max(0, dist - stopDist));
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    this.animateRun(dt, Boolean(this.carriedWaste));
    return false;
  }

  animateRun(dt, isHolding) {
    this.runCycle += dt * 14;
    const swing = Math.sin(this.runCycle) * 0.9;
    this.leftLegPivot.rotation.x = swing;
    this.rightLegPivot.rotation.x = -swing;

    if (isHolding) {
      // Hold arms forward while carrying waste
      this.leftArmPivot.rotation.x = -1.15 + Math.sin(this.runCycle) * 0.1;
      this.rightArmPivot.rotation.x = -1.15 - Math.sin(this.runCycle) * 0.1;
      this.leftArmPivot.rotation.z = -0.15;
      this.rightArmPivot.rotation.z = 0.15;
    } else {
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.leftArmPivot.rotation.z = 0;
      this.rightArmPivot.rotation.z = 0;
    }

    this.bodyPivot.position.y = Math.abs(Math.sin(this.runCycle)) * 0.09;
    this.bodyPivot.rotation.x = 0.14;

    this.stepSoundTimer -= dt;
    if (this.stepSoundTimer <= 0) {
      soundFX.playFootstep();
      this.stepSoundTimer = 0.22;
    }

    this.dustTimer -= dt;
    if (this.dustTimer <= 0) {
      this.particles.emitDust(this.group.position);
      this.dustTimer = 0.11;
    }
  }

  animateIdle(dt) {
    this.idleCycle += dt * 2.4;
    this.bodyPivot.position.y = Math.sin(this.idleCycle) * 0.025;
    this.bodyPivot.rotation.x = 0;
    this.leftLegPivot.rotation.x *= 0.85;
    this.rightLegPivot.rotation.x *= 0.85;
    this.headGroup.rotation.y = Math.sin(this.idleCycle * 0.5) * 0.12;

    if (this.carriedWaste) {
      this.leftArmPivot.rotation.x = -1.2;
      this.rightArmPivot.rotation.x = -1.2;
      this.leftArmPivot.rotation.z = -0.16;
      this.rightArmPivot.rotation.z = 0.16;
    } else {
      this.leftArmPivot.rotation.x *= 0.85;
      this.rightArmPivot.rotation.x *= 0.85;
      this.leftArmPivot.rotation.z = 0.06;
      this.rightArmPivot.rotation.z = -0.06;
    }
  }

  update(dt) {
    switch (this.state) {
      case RUNNER_STATES.IDLE_AT_HOME: {
        // Face bins (-Z)
        let diff = Math.PI - this.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1, dt * 10);
        this.animateIdle(dt);
        break;
      }

      case RUNNER_STATES.RUNNING_TO_WASTE: {
        if (!this.targetWaste) {
          this.state = RUNNER_STATES.RETURNING_HOME;
          break;
        }
        const arrived = this.moveToward(this.targetWaste.homePos, 0.55, dt);
        if (arrived) {
          this.state = RUNNER_STATES.PICKING_UP;
          this.actionTimer = 0.24;
        }
        break;
      }

      case RUNNER_STATES.PICKING_UP: {
        this.actionTimer -= dt;
        const t = 1 - Math.max(0, this.actionTimer) / 0.24;
        this.bodyPivot.rotation.x = Math.sin(t * Math.PI) * 0.45;
        this.leftArmPivot.rotation.x = -t * 1.25;
        this.rightArmPivot.rotation.x = -t * 1.25;

        if (this.actionTimer <= 0) {
          const waste = this.targetWaste;
          this.targetWaste = null;
          this.carriedWaste = waste;
          if (waste) {
            waste.state = 'carried';
            waste.label.visible = false;
            if (waste.domLabel) waste.domLabel.classList.add('hidden');
            waste.ring.visible = false;
            this.scene.remove(waste.group);
            waste.mesh.position.set(0, -0.12, 0);
            this.carryAnchor.add(waste.mesh);
            soundFX.playPickup();
            this.onPickedUp?.(waste);
          }
          if (this.queuedBin) {
            this.targetBin = this.queuedBin;
            this.queuedBin = null;
            this.state = RUNNER_STATES.RUNNING_TO_BIN;
          } else {
            this.state = RUNNER_STATES.HOLDING_WASTE;
          }
        }
        break;
      }

      case RUNNER_STATES.HOLDING_WASTE: {
        // Turn gently toward bins (-Z)
        let diff = Math.PI - this.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1, dt * 8);
        this.animateIdle(dt);
        break;
      }

      case RUNNER_STATES.RUNNING_TO_BIN: {
        if (!this.targetBin) {
          this.state = RUNNER_STATES.HOLDING_WASTE;
          break;
        }
        const stopPoint = new THREE.Vector3(
          this.targetBin.position.x,
          0,
          this.targetBin.position.z + 1.15
        );
        const arrived = this.moveToward(stopPoint, 0.15, dt);
        if (arrived) {
          this.facePoint(this.targetBin.position, 1);
          this.state = RUNNER_STATES.DROPPING_IN_BIN;
          this.actionTimer = 0.3;
        }
        break;
      }

      case RUNNER_STATES.DROPPING_IN_BIN: {
        this.actionTimer -= dt;
        const t = 1 - Math.max(0, this.actionTimer) / 0.3;
        this.leftArmPivot.rotation.x = -1.2 - Math.sin(t * Math.PI) * 0.7;
        this.rightArmPivot.rotation.x = -1.2 - Math.sin(t * Math.PI) * 0.7;
        if (this.carriedWaste) {
          this.carriedWaste.mesh.position.y = -0.12 + Math.sin(t * Math.PI) * 0.5;
          this.carriedWaste.mesh.position.z = t * 0.45;
        }

        if (this.actionTimer <= 0) {
          const waste = this.carriedWaste;
          const bin = this.targetBin;
          this.carriedWaste = null;
          this.targetBin = null;

          if (waste) {
            this.carryAnchor.remove(waste.mesh);
            waste.mesh.position.set(0, 0, 0);
          }

          this.state = RUNNER_STATES.RETURNING_HOME;
          this.onDropComplete?.(waste, bin);
        }
        break;
      }

      case RUNNER_STATES.RETURNING_HOME: {
        const arrived = this.moveToward(this.homePosition, 0.12, dt);
        if (arrived) {
          this.group.position.copy(this.homePosition);
          this.resetLimbs();
          this.state = RUNNER_STATES.IDLE_AT_HOME;
          this.onReachedHome?.();

          if (this.queuedWaste && this.queuedWaste.state === 'ground') {
            const next = this.queuedWaste;
            this.queuedWaste = null;
            this.selectWaste(next);
          } else {
            this.queuedWaste = null;
          }
        }
        break;
      }
    }
  }
}
