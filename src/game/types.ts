import type { Quaternion, Vector3 } from "three";

export type MatchMode = "1v1" | "2v2" | "3v3" | "local2p" | "freeplay";
export type Difficulty = "rookie" | "pro" | "allstar";
export type Team = "blue" | "orange";
export type GamePhase = "menu" | "countdown" | "playing" | "goal" | "overtime" | "postmatch";

export interface MatchConfig {
  mode: MatchMode;
  difficulty: Difficulty;
  matchLengthSec: number;
}

export interface CarInput {
  throttle: number;
  steer: number;
  pitch: number;
  roll: number;
  jump: boolean;
  boost: boolean;
  drift: boolean;
  ballCamToggle: boolean;
}

export interface CarState {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  playerIndex: number;
  spawnIndex: number;
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  boost: number;
  grounded: boolean;
  supersonic: boolean;
  prevJumpInput: boolean;
  canDoubleJump: boolean;
  hasFlipped: boolean;
  airTimeSinceJump: number;
  dodgeTimer: number;
  dodgeDirection: Vector3;
  steerAngle: number;
  wheelSpin: number;
  demolished: boolean;
  respawnTimer: number;
  goals: number;
  demos: number;
  aiDodgeCooldown: number;
  aiBoostPause: number;
}

export interface BallState {
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  lastTouchTeam: Team | null;
  lastTouchCarId: string | null;
  hitFlash: number;
}

export interface BoostPad {
  id: number;
  x: number;
  z: number;
  big: boolean;
  active: boolean;
  respawnTimer: number;
}

export type GameEvent =
  | { type: "ball_hit"; intensity: number; pos: Vector3 }
  | { type: "post_hit"; intensity: number; pos: Vector3 }
  | { type: "jump"; pos: Vector3 }
  | { type: "dodge"; pos: Vector3 }
  | { type: "supersonic"; pos: Vector3 }
  | { type: "boost_pickup"; big: boolean; pos: Vector3 }
  | { type: "countdown_tick"; count: number }
  | { type: "kickoff_go" }
  | { type: "goal"; team: Team; scorerName: string; pos: Vector3 }
  | { type: "demo"; team: Team; pos: Vector3 }
  | { type: "match_end" };

export interface SimulationState {
  phase: GamePhase;
  config: MatchConfig;
  timeRemaining: number;
  overtime: boolean;
  countdownTimer: number;
  goalBannerTimer: number;
  lastScorerTeam: Team | null;
  lastScorerName: string;
  lastGoalSpeedKph: number;
  score: Record<Team, number>;
  cars: CarState[];
  ball: BallState;
  boostPads: BoostPad[];
  events: GameEvent[];
}
