import RAPIER from "@dimforge/rapier3d-compat";
import { stepSeconds } from "./science";

const ready = RAPIER.init();

export async function makeFall(height: number, floor: boolean) {
  if (!Number.isFinite(height) || height < 0.5 || height > 50) throw new RangeError("ارتفاع باید بین نیم و ۵۰ متر باشد.");
  await ready;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = stepSeconds;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, height, 0).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.ball(0.1), body);
  if (floor) world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0));
  return {
    step() {
      world.step();
      return body.translation().y;
    },
    close() { world.free(); }
  };
}
