import { Quaternion, Vector3 } from "three";
import { ARENA, BLUE_SPAWNS, BOOST_PAD_LAYOUT, PHYSICS, ORANGE_SPAWNS } from "./constants";
import type {
  BallState, CarInput, CarState, MatchConfig, SimulationState, Team,
} from "./types";
import { stepBall, stepCar } from "./physics";

const BOT_BLUE = ["TURBO-BOT", "AERO-99", "VOLT-X"];
const BOT_ORANGE = ["IGNIS-7", "NITRO-BOT", "APEX-PRO"];

function createCar(
  id: string, name: string, team: Team, isPlayer: boolean,
  playerIndex: number, spawnIndex: number,
): CarState {
  return {
    id, name, team, isPlayer, playerIndex, spawnIndex,
    pos: new Vector3(), vel: new Vector3(), quat: new Quaternion(),
    boost: 33, grounded: true, supersonic: false, prevJumpInput: false,
    canDoubleJump: false, hasFlipped: false, airTimeSinceJump: 0,
    dodgeTimer: 0, dodgeDirection: new Vector3(), steerAngle: 0,
    wheelSpin: 0, demolished: false, respawnTimer: 0,
    goals: 0, demos: 0, aiDodgeCooldown: 0, aiBoostPause: 0,
  };
}

export function resetKickoff(state: SimulationState, resetBoost = true): void {
  state.ball.pos.set(0, PHYSICS.ballRadius + 0.05, 0);
  state.ball.vel.set(0, 0, 0);
  state.ball.quat.identity();
  state.ball.hitFlash = 0;
  for (const car of state.cars) {
    const spawns = car.team === "blue" ? BLUE_SPAWNS : ORANGE_SPAWNS;
    const spawn = spawns[car.spawnIndex % spawns.length];
    car.pos.set(spawn.x, 0.85, spawn.z);
    car.vel.set(0, 0, 0);
    car.quat.setFromAxisAngle(new Vector3(0, 1, 0), spawn.yaw);
    car.boost = resetBoost ? (state.config.mode === "freeplay" ? 100 : 33) : car.boost;
    car.grounded = true;
    car.supersonic = false;
    car.demolished = false;
    car.respawnTimer = 0;
    car.canDoubleJump = false;
    car.hasFlipped = false;
    car.prevJumpInput = false;
    car.airTimeSinceJump = 0;
    car.dodgeTimer = 0;
  }
}

export function createInitialSimulation(config: MatchConfig): SimulationState {
  const cars: CarState[] = [];
  if (config.mode === "freeplay") {
    cars.push(createCar("p1", "TÚ", "blue", true, 0, 4));
  } else if (config.mode === "local2p") {
    cars.push(createCar("p1", "JUGADOR 1", "blue", true, 0, 2));
    cars.push(createCar("p2", "JUGADOR 2", "orange", true, 1, 2));
  } else {
    const count = config.mode === "1v1" ? 1 : config.mode === "2v2" ? 2 : 3;
    const spawnIndices = count === 1 ? [2] : count === 2 ? [0, 3] : [0, 1, 4];
    cars.push(createCar("p1", "TÚ", "blue", true, 0, spawnIndices[0]));
    for (let index = 1; index < count; index++) {
      cars.push(createCar("b" + index, BOT_BLUE[(index - 1) % BOT_BLUE.length], "blue", false, -1, spawnIndices[index]));
    }
    for (let index = 0; index < count; index++) {
      cars.push(createCar("o" + index, BOT_ORANGE[index % BOT_ORANGE.length], "orange", false, -1, spawnIndices[index]));
    }
  }

  const ball: BallState = {
    pos: new Vector3(0, PHYSICS.ballRadius + 0.05, 0),
    vel: new Vector3(), quat: new Quaternion(),
    lastTouchTeam: null, lastTouchCarId: null, hitFlash: 0,
  };
  const state: SimulationState = {
    phase: config.mode === "freeplay" ? "playing" : "countdown",
    config, timeRemaining: config.matchLengthSec, overtime: false,
    countdownTimer: config.mode === "freeplay" ? 0 : 3.2,
    goalBannerTimer: 0, lastScorerTeam: null, lastScorerName: "",
    lastGoalSpeedKph: 0, score: { blue: 0, orange: 0 },
    cars, ball,
    boostPads: BOOST_PAD_LAYOUT.map(([x, z, big], id) => ({
      id, x, z, big, active: true, respawnTimer: 0,
    })),
    events: [],
  };
  resetKickoff(state, true);
  return state;
}

export function stepSimulation(
  state: SimulationState,
  dt: number,
  inputs: Map<string, CarInput>,
): void {
  state.events.length = 0;
  const delta = Math.min(dt, 0.05);
  if (state.phase === "menu" || state.phase === "postmatch") return;

  if (state.phase === "countdown") {
    const before = Math.ceil(state.countdownTimer);
    state.countdownTimer -= delta;
    const after = Math.ceil(state.countdownTimer);
    if (after !== before && after >= 1 && after <= 3) {
      state.events.push({ type: "countdown_tick", count: after });
    }
    if (state.countdownTimer <= 0) {
      state.phase = state.overtime ? "overtime" : "playing";
      state.countdownTimer = 0;
      state.events.push({ type: "kickoff_go" });
    }
    return;
  }

  if (state.phase === "goal") {
    state.goalBannerTimer -= delta;
    if (state.goalBannerTimer <= 0) {
      if (state.overtime) {
        state.phase = "postmatch";
        state.events.push({ type: "match_end" });
        return;
      }
      if (state.timeRemaining <= 0 && state.config.mode !== "freeplay") {
        state.phase = "postmatch";
        state.events.push({ type: "match_end" });
        return;
      }
      resetKickoff(state, true);
      state.phase = state.config.mode === "freeplay" ? "playing" : "countdown";
      state.countdownTimer = state.config.mode === "freeplay" ? 0 : 3.2;
    }
    return;
  }

  for (const pad of state.boostPads) {
    if (!pad.active) {
      pad.respawnTimer -= delta;
      if (pad.respawnTimer <= 0) {
        pad.active = true;
        pad.respawnTimer = 0;
      }
    }
  }

  if (state.phase === "playing" && state.config.mode !== "freeplay") {
    state.timeRemaining = Math.max(0, state.timeRemaining - delta);
  }

  for (const car of state.cars) {
    if (car.demolished) {
      car.respawnTimer -= delta;
      if (car.respawnTimer <= 0) respawnCar(car);
      continue;
    }
    const input = inputs.get(car.id) ?? {
      throttle: 0, steer: 0, pitch: 0, roll: 0,
      jump: false, boost: false, drift: false, ballCamToggle: false,
    };
    stepCar(state, car, input, delta);
  }

  handleCarCollisions(state);
  for (const car of state.cars) {
    if (car.demolished || car.boost >= 99.5) continue;
    if (state.config.mode === "freeplay") car.boost = Math.min(100, car.boost + delta * 35);
    for (const pad of state.boostPads) {
      if (!pad.active) continue;
      const distance = Math.hypot(car.pos.x - pad.x, car.pos.z - pad.z);
      const radius = pad.big ? 2.6 : 1.95;
      if (car.pos.y < 3 && distance < radius) {
        pad.active = false;
        pad.respawnTimer = pad.big ? 10 : 4;
        car.boost = Math.min(100, car.boost + (pad.big ? 100 : 12));
        state.events.push({ type: "boost_pickup", big: pad.big, pos: new Vector3(pad.x, 1, pad.z) });
        break;
      }
    }
  }

  stepBall(state, delta);

  if (state.phase === "playing" && state.config.mode !== "freeplay" &&
      state.timeRemaining <= 0 && state.ball.pos.y <= PHYSICS.ballRadius + 0.12) {
    if (state.score.blue === state.score.orange) {
      state.overtime = true;
      resetKickoff(state, true);
      state.phase = "countdown";
      state.countdownTimer = 3.2;
    } else {
      state.phase = "postmatch";
      state.events.push({ type: "match_end" });
    }
  }

  state.ball.hitFlash = Math.max(0, state.ball.hitFlash - delta * 4.5);
}

function respawnCar(car: CarState): void {
  car.demolished = false;
  car.respawnTimer = 0;
  const x = Math.random() > 0.5 ? 24 : -24;
  const z = car.team === "blue" ? -68 : 68;
  car.pos.set(x, 0.95, z);
  car.vel.set(0, 0, 0);
  car.quat.setFromAxisAngle(new Vector3(0, 1, 0), car.team === "blue" ? 0 : Math.PI);
  car.boost = 33;
  car.grounded = true;
  car.supersonic = false;
  car.canDoubleJump = false;
  car.hasFlipped = false;
  car.dodgeTimer = 0;
  car.prevJumpInput = false;
}

function handleCarCollisions(state: SimulationState): void {
  for (let left = 0; left < state.cars.length; left++) {
    const a = state.cars[left];
    if (a.demolished) continue;
    for (let right = left + 1; right < state.cars.length; right++) {
      const b = state.cars[right];
      if (b.demolished) continue;
      const delta = b.pos.clone().sub(a.pos);
      const distance = delta.length();
      const minDistance = 2.05;
      if (distance >= minDistance || distance < 0.0001) continue;
      const normal = delta.multiplyScalar(1 / distance);
      const overlap = minDistance - distance;
      if (a.team !== b.team) {
        const forwardA = new Vector3(0, 0, 1).applyQuaternion(a.quat);
        const forwardB = new Vector3(0, 0, 1).applyQuaternion(b.quat);
        const demoA = a.supersonic && forwardA.dot(normal) > 0.55 && a.vel.dot(normal) > 26;
        const demoB = b.supersonic && forwardB.dot(normal) < -0.55 && b.vel.dot(normal) < -26;
        if (demoA !== demoB) {
          const attacker = demoA ? a : b;
          const victim = demoA ? b : a;
          victim.demolished = true;
          victim.respawnTimer = PHYSICS.respawnTime;
          attacker.demos++;
          state.events.push({ type: "demo", team: attacker.team, pos: victim.pos.clone() });
          continue;
        }
      }
      a.pos.addScaledVector(normal, -overlap * 0.5);
      b.pos.addScaledVector(normal, overlap * 0.5);
      const relativeSpeed = b.vel.clone().sub(a.vel).dot(normal);
      if (relativeSpeed < 0) {
        const impulse = -relativeSpeed * 0.72;
        a.vel.addScaledVector(normal, -impulse);
        b.vel.addScaledVector(normal, impulse);
      }
    }
  }
}
