import './style.css';
import { computeBotInput } from './game/ai';
import { PHYSICS } from './game/constants';
import { InputManager } from './game/input';
import { GameRenderer } from './game/renderer';
import {
  createInitialSimulation,
  resetKickoff,
  stepSimulation,
} from './game/simulation';
import { SoundEngine } from './game/sound';
import { CarInput, MatchConfig, SimulationState } from './game/types';
import { GameHUD } from './ui/hud';

const appEl = document.getElementById('app')!;

const renderer = new GameRenderer(appEl);
const inputManager = new InputManager();
const sound = new SoundEngine();

let currentConfig: MatchConfig = {
  mode: '2v2',
  difficulty: 'pro',
  matchLengthSec: 300,
};

let simState: SimulationState = createInitialSimulation(currentConfig);
simState.phase = 'menu';

let paused = false;
let postMatchShown = false;

const hud = new GameHUD(appEl, {
  onStartMatch: (config) => {
    sound.init();
    currentConfig = config;
    startMatch(config);
  },
  onResume: () => {
    if (simState.phase === 'menu' || simState.phase === 'postmatch') return;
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
    overtimeTick = 0;
    simState = createInitialSimulation(currentConfig);
    simState.phase = 'menu';
    sound.updateContinuous(0, false, false);
    hud.showMenu();
  },
  onToggleMute: () => {
    sound.init();
    sound.setMuted(!sound.muted);
    return sound.muted;
  },
  onToggleCam: () => {
    inputManager.p1BallCam = !inputManager.p1BallCam;
  },
});

function startMatch(config: MatchConfig): void {
  paused = false;
  postMatchShown = false;
  overtimeTick = 0;
  simState = createInitialSimulation(config);
  hud.showGame(config.mode);
}

inputManager.onResetBall = () => {
  if (simState.phase === 'playing' && simState.config.mode === 'freeplay') {
    resetKickoff(simState, false);
  }
};

inputManager.onPauseToggle = () => {
  if (simState.phase === 'menu' || simState.phase === 'postmatch') return;
  paused = !paused;
  hud.setPaused(paused);
  if (paused) sound.updateContinuous(0, false, false);
};

window.addEventListener('resize', () => {
  renderer.resize(window.innerWidth, window.innerHeight);
});

// Track overtime elapsed clock cleanly
let overtimeTick = 0;

let lastTime = performance.now();
const frameInputs = new Map<string, CarInput>();

function animate(now: number): void {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  frameInputs.clear();

  if (!paused && simState.phase !== 'menu' && simState.phase !== 'postmatch') {
    const isLocal2P = simState.config.mode === 'local2p';

    for (const car of simState.cars) {
      if (car.isPlayer) {
        frameInputs.set(car.id, inputManager.getPlayerInput(car.playerIndex, isLocal2P));
      } else {
        frameInputs.set(car.id, computeBotInput(simState, car, dt));
      }
    }

    if (simState.phase === 'overtime') {
      overtimeTick += dt;
      simState.timeRemaining = -overtimeTick;
    } else if (simState.phase === 'playing' && !simState.overtime) {
      overtimeTick = 0;
    }

    stepSimulation(simState, dt, frameInputs);

    // Process simulation events for Audio & UI feedback
    for (const ev of simState.events) {
      switch (ev.type) {
        case 'ball_hit':
          sound.playBallHit(ev.intensity ?? 0.5);
          break;
        case 'post_hit':
          sound.playPostHit();
          break;
        case 'jump':
          sound.playJump(false);
          break;
        case 'dodge':
          sound.playJump(true);
          break;
        case 'supersonic':
          sound.playSupersonic();
          break;
        case 'boost_pickup':
          sound.playBoostPickup(Boolean(ev.big));
          break;
        case 'countdown_tick':
          sound.playCountdown(false);
          break;
        case 'kickoff_go':
          sound.playCountdown(true);
          hud.triggerGoBanner();
          break;
        case 'goal':
          sound.playGoalExplosion();
          break;
        case 'demo':
          sound.playDemo();
          hud.showDemoToast('💥 ¡DEMOLICIÓN!');
          break;
        case 'match_end':
          if (!postMatchShown) {
            postMatchShown = true;
            hud.showPostMatch(simState);
          }
          break;
      }
    }

    // Update continuous engine & boost sound for P1
    const p1 = simState.cars.find((c) => c.playerIndex === 0);
    if (p1 && !p1.demolished && (simState.phase === 'playing' || simState.phase === 'overtime')) {
      const p1Input = frameInputs.get(p1.id);
      const speedNorm = Math.min(1, p1.vel.length() / PHYSICS.CAR_BOOST_MAX_SPEED);
      const boosting = Boolean(p1Input?.boost && p1.boost > 0.1);
      sound.updateContinuous(speedNorm, boosting, true);
    } else {
      sound.updateContinuous(0, false, false);
    }
  } else {
    sound.updateContinuous(0, false, false);
  }

  hud.update(simState, dt, inputManager.p1BallCam);
  renderer.render(
    simState,
    dt,
    inputManager.p1BallCam,
    inputManager.p2BallCam,
    frameInputs
  );
}

requestAnimationFrame(animate);
