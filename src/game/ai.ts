import { Vector3 } from "three";
import { ARENA, PHYSICS } from "./constants";
import type { CarInput, CarState, Difficulty, SimulationState } from "./types";

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function computeBotInput(
  state: SimulationState,
  car: CarState,
  dt: number,
): CarInput {
  const input: CarInput = {
    throttle: 0, steer: 0, pitch: 0, roll: 0,
    jump: false, boost: false, drift: false, ballCamToggle: false,
  };
  if (car.demolished || state.phase === "countdown" || state.phase === "goal") return input;

  car.aiDodgeCooldown = Math.max(0, car.aiDodgeCooldown - dt);
  car.aiBoostPause = Math.max(0, car.aiBoostPause - dt);

  const skill: Record<Difficulty, number> = { rookie: 0.55, pro: 0.82, allstar: 1 };
  const scale = skill[state.config.difficulty];
  const attackDirection = car.team === "blue" ? 1 : -1;
  const opponentsGoalZ = attackDirection * ARENA.halfLength;
  const ballDistance = car.pos.distanceTo(state.ball.pos);
  const predicted = state.ball.pos.clone().addScaledVector(state.ball.vel, clamp(ballDistance / 42, 0.08, 0.65) * scale);
  predicted.y = Math.max(PHYSICS.ballRadius, predicted.y - 0.5 * PHYSICS.gravity * Math.min(0.7, ballDistance / 42) ** 2);
  predicted.x = clamp(predicted.x, -ARENA.halfWidth + 4, ARENA.halfWidth - 4);
  predicted.z = clamp(predicted.z, -ARENA.halfLength + 2, ARENA.halfLength - 2);

  const teammates = state.cars.filter((other) =>
    other.team === car.team && !other.demolished && other.id !== car.id,
  );
  const isClosest = teammates.every((mate) =>
    car.pos.distanceTo(state.ball.pos) <= mate.pos.distanceTo(state.ball.pos) + 1,
  );
  const target = new Vector3(predicted.x, 0, predicted.z - attackDirection * 7);
  if (!isClosest) {
    target.z = clamp(predicted.z - attackDirection * 33, -ARENA.halfLength + 10, ARENA.halfLength - 10);
    target.x = clamp(predicted.x * 0.42, -24, 24);
  }

  const forward = new Vector3(0, 0, 1).applyQuaternion(car.quat);
  forward.y = 0;
  forward.normalize();
  const desired = target.clone().sub(car.pos);
  desired.y = 0;
  if (desired.lengthSq() < 0.01) desired.copy(forward);
  desired.normalize();

  const cross = forward.x * desired.z - forward.z * desired.x;
  const dot = clamp(forward.dot(desired), -1, 1);
  const angle = Math.atan2(cross, dot);
  input.steer = clamp(-angle * 1.55, -1, 1);
  input.throttle = Math.abs(angle) > 2.1 ? -0.25 : 1;
  input.drift = Math.abs(angle) > 1.05 && car.vel.length() > 12;
  input.boost =
    isClosest && Math.abs(angle) < 0.35 && ballDistance > 15 &&
    car.boost > 18 && car.aiBoostPause <= 0;

  const ballAbove = state.ball.pos.y > 4.5;
  const approaching = ballDistance < (state.config.difficulty === "rookie" ? 9 : 14);
  input.jump = approaching && ballAbove && car.grounded && car.aiDodgeCooldown <= 0;

  if (ballDistance < 5 && isClosest && car.boost < 25) input.boost = false;
  if (car.pos.z * attackDirection > opponentsGoalZ * attackDirection + 30) {
    input.throttle = -0.2;
  }
  return input;
}
