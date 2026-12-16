export const ARENA = {
  halfWidth: 64,
  halfLength: 82,
  height: 34,
  goalHalfWidth: 15.5,
  goalHeight: 11.5,
  goalDepth: 14,
  wallThickness: 2.2,
} as const;

export const PHYSICS = {
  gravity: 29.5,
  ballRadius: 1.85,
  ballDrag: 0.03,
  ballBounce: 0.64,
  ballMaxSpeed: 88,
  carMaxSpeed: 29.5,
  carBoostMaxSpeed: 46,
  carSupersonicSpeed: 41.5,
  throttleAcceleration: 34,
  reverseAcceleration: 24,
  boostAcceleration: 32,
  airBoostAcceleration: 27,
  coastDeceleration: 11,
  brakeDeceleration: 58,
  jumpImpulse: 14.2,
  doubleJumpImpulse: 13.5,
  dodgeImpulse: 20.5,
  respawnTime: 3,
} as const;

export const BOOST_PAD_LAYOUT = [
  [-50, -64, true], [50, -64, true], [-50, 64, true], [50, 64, true],
  [-56, 0, true], [56, 0, true],
  [0, -18, false], [0, 18, false], [-24, 0, false], [24, 0, false],
  [-26, -30, false], [26, -30, false], [-26, 30, false], [26, 30, false],
  [0, -56, false], [0, 56, false], [-22, -62, false], [22, -62, false],
  [-22, 62, false], [22, 62, false], [-42, -38, false], [42, -38, false],
  [-42, 38, false], [42, 38, false],
] as const;

export const BLUE_SPAWNS = [
  { x: -26, z: -38, yaw: Math.atan2(26, 38) },
  { x: 26, z: -38, yaw: Math.atan2(-26, 38) },
  { x: -7, z: -56, yaw: Math.atan2(7, 56) },
  { x: 7, z: -56, yaw: Math.atan2(-7, 56) },
  { x: 0, z: -68, yaw: 0 },
] as const;

export const ORANGE_SPAWNS = [
  { x: 26, z: 38, yaw: Math.atan2(-26, -38) },
  { x: -26, z: 38, yaw: Math.atan2(26, -38) },
  { x: 7, z: 56, yaw: Math.atan2(-7, -56) },
  { x: -7, z: 56, yaw: Math.atan2(7, -56) },
  { x: 0, z: 68, yaw: Math.PI },
] as const;

export const DEFAULT_INPUT: Readonly<{
  throttle: number; steer: number; pitch: number; roll: number;
  jump: boolean; boost: boolean; drift: boolean; ballCamToggle: boolean;
}> = {
  throttle: 0, steer: 0, pitch: 0, roll: 0,
  jump: false, boost: false, drift: false, ballCamToggle: false,
};
