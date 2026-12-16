import "../style.css";
import { computeBotInput } from "./game/ai";
import { PHYSICS } from "./game/constants";
import { InputManager } from "./game/input";
import { GameRenderer } from "./game/renderer";
import { createInitialSimulation, resetKickoff, stepSimulation } from "./game/simulation";
import { SoundEngine } from "./game/sound";
import type { CarInput, MatchConfig, SimulationState } from "./game/types";
import { GameHUD } from "./ui/hud";

const app = document.getElementById("app");
if (!app) throw new Error("No se encontró el contenedor #app.");

const renderer = new GameRenderer(app);
const input = new InputManager();
const sound = new SoundEngine();

let currentConfig: MatchConfig = {
  mode: "2v2",
  difficulty: "pro",
  matchLengthSec: 300,
};
let simulation: SimulationState = createInitialSimulation(currentConfig);
simulation.phase = "menu";
let paused = false;
let postMatchShown = false;
let overtimeClock = 0;

const hud = new GameHUD(app, {
  onStartMatch: (config) => {
    sound.init();
    currentConfig = config;
    startMatch(config);
  },
  onResume: () => {
    if (simulation.phase === "menu" || simulation.phase === "postmatch") return;
    paused = !paused;
    hud.setPaused(paused);
    if (paused) sound.updateContinuous(0, false, false);
  },
  onRestart: () => {
    sound.init();
    startMatch(currentConfig);
  },
  onMainMenu: () => {
    paused = false;
    postMatchShown = false;
    overtimeClock = 0;
    simulation = createInitialSimulation(currentConfig);
    simulation.phase = "menu";
    sound.updateContinuous(0, false, false);
    hud.showMenu();
  },
  onToggleMute: () => {
    sound.init();
    sound.setMuted(!sound.isMuted);
    return sound.isMuted;
  },
  onToggleCam: () => {
    input.p1BallCam = !input.p1BallCam;
  },
});

function startMatch(config: MatchConfig): void {
  paused = false;
  postMatchShown = false;
  overtimeClock = 0;
  simulation = createInitialSimulation(config);
  hud.showGame(config.mode);
}

input.onResetBall = () => {
  if (simulation.phase === "playing" && simulation.config.mode === "freeplay") {
    resetKickoff(simulation, false);
  }
};

input.onPauseToggle = () => {
  if (simulation.phase === "menu" || simulation.phase === "postmatch") return;
  paused = !paused;
  hud.setPaused(paused);
  if (paused) sound.updateContinuous(0, false, false);
};

window.addEventListener("resize", () => {
  renderer.resize(window.innerWidth, window.innerHeight);
});

let lastTime = performance.now();
const frameInputs = new Map<string, CarInput>();

function handleSimulationEvents(state: SimulationState): void {
  for (const event of state.events) {
    switch (event.type) {
      case "ball_hit":
        sound.playBallHit(event.intensity);
        break;
      case "post_hit":
        sound.playPostHit();
        break;
      case "jump":
        sound.playJump(false);
        break;
      case "dodge":
        sound.playJump(true);
        break;
      case "supersonic":
        sound.playSupersonic();
        break;
      case "boost_pickup":
        sound.playBoostPickup(event.big);
        break;
      case "countdown_tick":
        sound.playCountdown(false);
        break;
      case "kickoff_go":
        sound.playCountdown(true);
        hud.triggerGoBanner();
        break;
      case "goal":
        sound.playGoalExplosion();
        break;
      case "demo":
        sound.playDemo();
        hud.showDemoToast("💥 ¡DEMOLICIÓN!");
        break;
      case "match_end":
        if (!postMatchShown) {
          postMatchShown = true;
          hud.showPostMatch(state);
        }
        break;
    }
  }
}

function animate(now: number): void {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  frameInputs.clear();

  if (!paused && simulation.phase !== "menu" && simulation.phase !== "postmatch") {
    const localTwoPlayer = simulation.config.mode === "local2p";
    for (const car of simulation.cars) {
      if (car.isPlayer) {
        frameInputs.set(car.id, input.getPlayerInput(car.playerIndex, localTwoPlayer));
      } else {
        frameInputs.set(car.id, computeBotInput(simulation, car, dt));
      }
    }

    if (simulation.phase === "overtime") {
      overtimeClock += dt;
      simulation.timeRemaining = -overtimeClock;
    } else if (simulation.phase === "playing" && !simulation.overtime) {
      overtimeClock = 0;
    }

    stepSimulation(simulation, dt, frameInputs);
    handleSimulationEvents(simulation);

    const playerOne = simulation.cars.find((car) => car.playerIndex === 0);
    if (
      playerOne &&
      !playerOne.demolished &&
      (simulation.phase === "playing" || simulation.phase === "overtime")
    ) {
      const playerInput = frameInputs.get(playerOne.id);
      const speed = Math.min(1, playerOne.vel.length() / PHYSICS.carBoostMaxSpeed);
      const boosting = Boolean(playerInput?.boost && playerOne.boost > 0.1);
      sound.updateContinuous(speed, boosting, true);
    } else {
      sound.updateContinuous(0, false, false);
    }
  } else {
    sound.updateContinuous(0, false, false);
  }

  hud.update(simulation, dt, input.p1BallCam, input.p2BallCam);
  renderer.render(simulation, dt, input.p1BallCam, input.p2BallCam, frameInputs);
}

hud.showMenu();
requestAnimationFrame(animate);
