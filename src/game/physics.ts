import { Quaternion, Vector3 } from "three";
import { ARENA, PHYSICS } from "./constants";
import type { CarInput, CarState, SimulationState, Team } from "./types";

const UP = new Vector3(0, 1, 0);
const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function stepCar(
  state: SimulationState,
  car: CarState,
  input: CarInput,
  dt: number,
): void {
  const forward = new Vector3(0, 0, 1).applyQuaternion(car.quat).normalize();
  const speed = car.vel.length();
  const boosting = input.boost && car.boost > 0.1;

  if (input.jump && !car.prevJumpInput) {
    if (car.grounded) {
      car.vel.y = Math.max(car.vel.y, 0) + PHYSICS.jumpImpulse;
      car.grounded = false;
      car.canDoubleJump = true;
      car.hasFlipped = false;
      car.airTimeSinceJump = 0;
      state.events.push({ type: "jump", pos: car.pos.clone() });
    } else if (car.canDoubleJump && !car.hasFlipped && car.airTimeSinceJump < 1.35) {
      car.canDoubleJump = false;
      car.hasFlipped = true;
      const direction = new Vector3(input.steer, 0, input.pitch);
      if (direction.lengthSq() < 0.06) {
        car.vel.y += PHYSICS.doubleJumpImpulse;
      } else {
        direction.normalize();
        const localRight = new Vector3(1, 0, 0).applyQuaternion(car.quat);
        const localForward = new Vector3(0, 0, 1).applyQuaternion(car.quat);
        car.vel.addScaledVector(localForward, direction.z * PHYSICS.dodgeImpulse);
        car.vel.addScaledVector(localRight, direction.x * 18);
        car.vel.y = Math.max(car.vel.y, 1.5);
        car.dodgeTimer = 0.62;
        car.dodgeDirection.copy(direction);
        state.events.push({ type: "dodge", pos: car.pos.clone() });
      }
    }
  }
  car.prevJumpInput = input.jump;

  if (boosting) {
    car.boost = Math.max(0, car.boost - 33.3 * dt);
    car.vel.addScaledVector(forward, (car.grounded ? PHYSICS.boostAcceleration : PHYSICS.airBoostAcceleration) * dt);
  }

  if (car.grounded) {
    const forwardSpeed = car.vel.dot(forward);
    const lateral = car.vel.clone().addScaledVector(forward, -forwardSpeed);
    let nextForwardSpeed = forwardSpeed;

    if (input.throttle > 0.05) {
      if (nextForwardSpeed < -0.5) {
        nextForwardSpeed += PHYSICS.brakeDeceleration * dt;
      } else {
        const traction = 1 - 0.35 * Math.min(1, Math.abs(nextForwardSpeed) / PHYSICS.carMaxSpeed);
        nextForwardSpeed = Math.min(
          PHYSICS.carMaxSpeed,
          nextForwardSpeed + input.throttle * PHYSICS.throttleAcceleration * traction * dt,
        );
      }
    } else if (input.throttle < -0.05) {
      if (nextForwardSpeed > 0.5) {
        nextForwardSpeed = Math.max(0, nextForwardSpeed - PHYSICS.brakeDeceleration * dt);
      } else {
        nextForwardSpeed = Math.max(-PHYSICS.carMaxSpeed * 0.72,
          nextForwardSpeed + input.throttle * PHYSICS.reverseAcceleration * dt);
      }
    } else {
      nextForwardSpeed -= Math.sign(nextForwardSpeed) *
        Math.min(Math.abs(nextForwardSpeed), PHYSICS.coastDeceleration * dt);
    }

    const lateralDamping = Math.exp(-(input.drift ? 2.6 : 14) * dt);
    lateral.multiplyScalar(lateralDamping);
    const turnRate = speed < 0.5 ? 0 : 2.85 - 1.15 * Math.min(1, speed / PHYSICS.carBoostMaxSpeed);
    const directionSign = nextForwardSpeed >= -0.2 ? 1 : -1;
    const turn = input.steer * directionSign * turnRate * (input.drift ? 1.48 : 1) * dt;
    if (Math.abs(turn) > 0.00001) {
      car.quat.premultiply(new Quaternion().setFromAxisAngle(UP, turn)).normalize();
    }
    const updatedForward = new Vector3(0, 0, 1).applyQuaternion(car.quat).normalize();
    car.vel.copy(updatedForward.multiplyScalar(nextForwardSpeed)).add(lateral);
    car.wheelSpin += nextForwardSpeed * dt * 2.2;
    car.steerAngle += (input.steer * 0.42 - car.steerAngle) * Math.min(1, 16 * dt);
  } else {
    car.airTimeSinceJump += dt;
    const yaw = input.steer * 2.4 * dt;
    const pitch = input.pitch * 2.5 * dt;
    const roll = input.roll * 3.1 * dt;
    if (Math.abs(yaw) + Math.abs(pitch) + Math.abs(roll) > 0.00001) {
      const q = new Quaternion()
        .setFromAxisAngle(UP, yaw)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
      car.quat.multiply(q).normalize();
    }
    car.vel.y -= PHYSICS.gravity * dt;
    car.steerAngle += (0 - car.steerAngle) * Math.min(1, 8 * dt);
  }

  const maxSpeed = boosting ? PHYSICS.carBoostMaxSpeed : PHYSICS.carMaxSpeed;
  if (car.vel.length() > maxSpeed) car.vel.setLength(maxSpeed);
  const wasSupersonic = car.supersonic;
  car.supersonic = car.vel.length() >= PHYSICS.carSupersonicSpeed;
  if (car.supersonic && !wasSupersonic) {
    state.events.push({ type: "supersonic", pos: car.pos.clone() });
  }

  car.pos.addScaledVector(car.vel, dt);
  resolveCarArenaCollision(car);

  if (car.pos.y <= 0.85) {
    car.pos.y = 0.85;
    if (car.vel.y < 0) car.vel.y = 0;
    car.grounded = true;
    car.airTimeSinceJump = 0;
    car.canDoubleJump = false;
    car.hasFlipped = false;
  } else {
    car.grounded = false;
  }
}

function resolveCarArenaCollision(car: CarState): void {
  const maxX = ARENA.halfWidth - 1.1;
  if (car.pos.x < -maxX) {
    car.pos.x = -maxX;
    car.vel.x = Math.max(0, car.vel.x * -0.25);
  } else if (car.pos.x > maxX) {
    car.pos.x = maxX;
    car.vel.x = Math.min(0, car.vel.x * -0.25);
  }

  const inGoalLane = Math.abs(car.pos.x) < ARENA.goalHalfWidth - 1;
  if (!inGoalLane && Math.abs(car.pos.z) > ARENA.halfLength - 1.2) {
    const sign = Math.sign(car.pos.z);
    car.pos.z = sign * (ARENA.halfLength - 1.2);
    car.vel.z *= -0.25;
  } else if (inGoalLane && Math.abs(car.pos.z) > ARENA.halfLength + ARENA.goalDepth - 2) {
    car.pos.z = Math.sign(car.pos.z) * (ARENA.halfLength + ARENA.goalDepth - 2);
    car.vel.z *= -0.25;
  }
  if (car.pos.y > ARENA.height - 1) {
    car.pos.y = ARENA.height - 1;
    car.vel.y = Math.min(0, car.vel.y);
  }
}

export function stepBall(state: SimulationState, dt: number): void {
  const ball = state.ball;
  ball.vel.y -= PHYSICS.gravity * dt;
  ball.vel.multiplyScalar(Math.exp(-PHYSICS.ballDrag * dt));
  if (ball.vel.length() > PHYSICS.ballMaxSpeed) ball.vel.setLength(PHYSICS.ballMaxSpeed);
  ball.pos.addScaledVector(ball.vel, dt);

  for (const car of state.cars) {
    if (car.demolished) continue;
    const closest = new Vector3(
      clamp(ball.pos.x, car.pos.x - 0.95, car.pos.x + 0.95),
      clamp(ball.pos.y, car.pos.y - 0.48, car.pos.y + 0.72),
      clamp(ball.pos.z, car.pos.z - 1.3, car.pos.z + 1.3),
    );
    const difference = ball.pos.clone().sub(closest);
    const distance = difference.length();
    if (distance >= PHYSICS.ballRadius || distance < 0.0001) continue;

    const normal = difference.normalize();
    const overlap = PHYSICS.ballRadius - distance;
    ball.pos.addScaledVector(normal, overlap * 0.96);
    const relative = ball.vel.clone().sub(car.vel);
    const closingSpeed = relative.dot(normal);
    if (closingSpeed < 0) {
      ball.vel.addScaledVector(normal, -1.56 * closingSpeed);
      const carSpeed = car.vel.length();
      const impulse = Math.min(28, carSpeed * 0.55 + (car.supersonic ? 5 : 0));
      if (impulse > 2.5) {
        ball.vel.addScaledVector(car.vel.clone().normalize(), impulse * 0.34);
      }
      if (car.grounded && ball.pos.y < 3) ball.vel.y += Math.min(6.5, carSpeed * 0.16);
      car.vel.addScaledVector(normal, closingSpeed * 0.12);
      ball.lastTouchTeam = car.team;
      ball.lastTouchCarId = car.id;
      const intensity = clamp((-closingSpeed + carSpeed * 0.3) / 42, 0, 1);
      ball.hitFlash = Math.max(ball.hitFlash, intensity);
      if (intensity > 0.15) {
        state.events.push({ type: "ball_hit", pos: ball.pos.clone(), intensity });
      }
    }
  }

  resolveBallWalls(state);
  ball.hitFlash = Math.max(0, ball.hitFlash - dt * 4.5);
}

function resolveBallWalls(state: SimulationState): void {
  const ball = state.ball;
  const radius = PHYSICS.ballRadius;
  if (ball.pos.y < radius) {
    ball.pos.y = radius;
    if (ball.vel.y < 0) ball.vel.y *= -0.62;
    ball.vel.x *= 0.985;
    ball.vel.z *= 0.985;
  }
  if (ball.pos.y > ARENA.height - radius) {
    ball.pos.y = ARENA.height - radius;
    if (ball.vel.y > 0) ball.vel.y *= -0.5;
  }
  if (Math.abs(ball.pos.x) > ARENA.halfWidth - radius) {
    ball.pos.x = Math.sign(ball.pos.x) * (ARENA.halfWidth - radius);
    ball.vel.x *= -PHYSICS.ballBounce;
  }

  const crossedGoalLine = Math.abs(ball.pos.z) > ARENA.halfLength + radius * 0.35;
  const insideGoalMouth =
    Math.abs(ball.pos.x) < ARENA.goalHalfWidth - radius * 0.35 &&
    ball.pos.y < ARENA.goalHeight - radius * 0.25;

  if (crossedGoalLine && insideGoalMouth && state.phase !== "goal") {
    const team: Team = ball.pos.z > 0 ? "blue" : "orange";
    registerGoal(state, team);
    return;
  }

  if (crossedGoalLine) {
    const inGoalTunnel = Math.abs(ball.pos.x) < ARENA.goalHalfWidth && ball.pos.y < ARENA.goalHeight;
    if (inGoalTunnel) {
      const back = ARENA.halfLength + ARENA.goalDepth - radius;
      if (Math.abs(ball.pos.z) > back) {
        ball.pos.z = Math.sign(ball.pos.z) * back;
        ball.vel.z *= -0.45;
      }
      if (ball.pos.y > ARENA.goalHeight - radius) {
        ball.pos.y = ARENA.goalHeight - radius;
        ball.vel.y *= -0.4;
      }
    } else {
      ball.pos.z = Math.sign(ball.pos.z) * (ARENA.halfLength - radius);
      ball.vel.z *= -PHYSICS.ballBounce;
    }
  }
}

function registerGoal(state: SimulationState, team: Team): void {
  const ball = state.ball;
  state.score[team] += 1;
  state.phase = "goal";
  state.goalBannerTimer = 3.6;
  state.lastScorerTeam = team;
  state.lastGoalSpeedKph = Math.round(ball.vel.length() * 2.45);

  let scorerName = team === "blue" ? "EQUIPO AZUL" : "EQUIPO NARANJA";
  if (ball.lastTouchCarId) {
    const scorer = state.cars.find((car) => car.id === ball.lastTouchCarId);
    if (scorer) {
      if (scorer.team === team) {
        scorer.goals += 1;
        scorerName = scorer.name;
      } else {
        scorerName = scorer.name + " (P.P.)";
      }
    }
  }
  state.lastScorerName = scorerName;

  for (const car of state.cars) {
    if (car.demolished) continue;
    const distance = car.pos.distanceTo(ball.pos);
    if (distance < 55) {
      const away = car.pos.clone().sub(ball.pos).normalize();
      const power = (1 - distance / 55) * 44;
      car.vel.addScaledVector(away, power);
      car.vel.y += power * 0.55;
      car.grounded = false;
    }
  }
  state.events.push({ type: "goal", team, scorerName, pos: ball.pos.clone() });
}
