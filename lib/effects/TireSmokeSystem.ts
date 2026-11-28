// Formula Racing 3D — 4-Wheel Procedural GPU Tire Smoke & Lockup Particle System
import {
  GPUParticleSystem,
  ParticleSystem,
  DynamicTexture,
  Vector3,
  Color4,
  Scene,
  AbstractMesh
} from "@babylonjs/core";

export class TireSmokeSystem {
  private systems: (GPUParticleSystem | ParticleSystem)[] = [];
  private smokeTex: DynamicTexture;
  private readonly density: number;

  // Expected wheel order: [FL, FR, RL, RR] (or [RL, RR] legacy)
  constructor(scene: Scene, wheelMeshes: AbstractMesh[], density = 1.0) {
    this.density = Math.max(0.3, Math.min(1.5, density));

    this.smokeTex = new DynamicTexture("smokeTex", { width: 128, height: 128 }, scene, false);
    this.smokeTex.hasAlpha = true;
    const ctx = this.smokeTex.getContext() as CanvasRenderingContext2D;
    if (ctx) {
      ctx.clearRect(0, 0, 128, 128);
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0.0, "rgba(255, 255, 255, 0.42)");
      grad.addColorStop(0.30, "rgba(245, 248, 252, 0.24)");
      grad.addColorStop(0.62, "rgba(230, 234, 240, 0.08)");
      grad.addColorStop(0.85, "rgba(215, 220, 226, 0.015)");
      grad.addColorStop(1.0, "rgba(200, 205, 212, 0.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      this.smokeTex.update();
    }

    for (const wheel of wheelMeshes) {
      const ps = GPUParticleSystem.IsSupported
        ? new GPUParticleSystem(`smoke_${wheel.name}`, { capacity: Math.round(600 * this.density) }, scene)
        : new ParticleSystem(`smoke_${wheel.name}`, Math.round(200 * this.density), scene);

      ps.particleTexture = this.smokeTex;
      ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      ps.emitter = wheel;
      ps.minLifeTime = 0.28;
      ps.maxLifeTime = 0.58;
      ps.minSize = 0.18;
      ps.maxSize = 0.48;
      ps.emitRate = 0;
      ps.gravity = new Vector3(0, 0.35, 0);
      ps.color1 = new Color4(0.86, 0.87, 0.89, 0.26);
      ps.color2 = new Color4(0.76, 0.78, 0.82, 0.12);
      ps.colorDead = new Color4(0.65, 0.67, 0.70, 0.0);
      ps.minEmitPower = 0.25;
      ps.maxEmitPower = 0.75;

      ps.start();
      this.systems.push(ps);
    }
  }

  public update(
    tireSlip: number,
    isBraking: boolean,
    speedMs: number,
    isLockup = false,
    steerAngle = 0
  ): void {
    const safeSlip = Number.isFinite(tireSlip) ? tireSlip : 0;
    const safeSpeed = Number.isFinite(speedMs) ? speedMs : 0;

    if (this.systems.length === 4) {
      // Front wheels: smoke on genuine braking lockup (inside wheel smokes most)
      let flRate = 0;
      let frRate = 0;
      if (isLockup && safeSpeed > 10) {
        const lockRate = Math.round(42 * this.density);
        flRate = steerAngle <= 0.08 ? lockRate : Math.round(lockRate * 0.25);
        frRate = steerAngle >= -0.08 ? lockRate : Math.round(lockRate * 0.25);
      }

      // Rear wheels: smoke only on strong lateral slip / drift or lockup
      let rearRate = 0;
      if (safeSlip > 0.28 && safeSpeed > 10) {
        rearRate = Math.min(55, Math.floor((safeSlip - 0.16) * 130 * this.density));
      } else if (isLockup && safeSpeed > 14) {
        rearRate = Math.round(16 * this.density);
      }

      this.systems[0].emitRate = flRate;
      this.systems[1].emitRate = frRate;
      this.systems[2].emitRate = rearRate;
      this.systems[3].emitRate = rearRate;
      return;
    }

    let targetRate = 0;
    if (isBraking && safeSpeed > 10) {
      targetRate = Math.round(45 * this.density);
    } else if (safeSlip > 0.18 && safeSpeed > 5) {
      targetRate = Math.min(120, Math.floor(safeSlip * 200 * this.density));
    }

    for (let i = 0; i < this.systems.length; i++) {
      this.systems[i].emitRate = targetRate;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.systems.length; i++) {
      this.systems[i].dispose();
    }
    this.systems = [];
    this.smokeTex.dispose();
  }
}
