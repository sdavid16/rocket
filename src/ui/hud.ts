import type { MatchConfig, SimulationState } from "../game/types";

export interface HUDCallbacks {
  onStartMatch: (config: MatchConfig) => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleMute: () => boolean;
  onToggleCam: () => void;
}

const ARC_LENGTH = 2 * Math.PI * 56;

function escapeHTML(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] ?? character);
}

export class GameHUD {
  private readonly elements = new Map<string, HTMLElement>();
  private selectedMode: MatchConfig["mode"] = "2v2";
  private selectedDifficulty: MatchConfig["difficulty"] = "pro";
  private selectedDuration = 300;
  private goBannerTimer = 0;
  private lastCountdown = -1;

  constructor(private readonly root: HTMLElement, private readonly callbacks: HUDCallbacks) {
    this.buildDOM();
    this.refreshMenuOptions();
  }

  private buildDOM(): void {
    const markup = [
      '<div class="hud-layer hidden" id="hud-layer">',
      '<div class="split-divider hidden" id="split-divider"></div>',
      '<div class="scorebug"><div class="score-team blue"><span class="team-label">AZUL</span><span class="team-points" id="score-blue">0</span></div>',
      '<div class="clock-box"><span class="clock-time" id="clock-time">05:00</span><span class="clock-sub hidden" id="clock-sub"></span></div>',
      '<div class="score-team orange"><span class="team-points" id="score-orange">0</span><span class="team-label">NARANJA</span></div></div>',
      '<div class="top-actions interactive"><button class="icon-btn" id="btn-cam" title="Cambiar cámara">📷 Cámara</button><button class="icon-btn" id="btn-mute" title="Silenciar o activar audio">🔊 Audio</button><button class="icon-btn" id="btn-pause" title="Pausa (Esc)">⏸ Pausa</button></div>',
      '<div class="cam-pill" id="cam-pill"><span class="cam-dot" id="cam-dot"></span><span id="cam-text">CÁMARA BALÓN [C]</span></div>',
      '<div class="supersonic-badge hidden" id="supersonic-badge">⚡ SUPERSÓNICO</div>',
      this.createBoostGauge(1),
      this.createBoostGauge(2),
      '<div class="center-banner" id="center-banner"></div><div class="toast-container" id="toast-container"></div></div>',
      '<div class="overlay-backdrop" id="menu-overlay"><div class="menu-layout"><div class="panel">',
      '<div class="brand-eyebrow">Estadio DFH · Física 3D Arcade</div><h1 class="brand-title">ROCKET LEAGUE</h1>',
      '<p class="brand-sub">Conduce por la arena, domina el balón, alcanza velocidad supersónica y anota golazos explosivos.</p>',
      '<div class="section-label">Modo de juego</div><div class="pill-grid" id="mode-pills">',
      '<button class="pill-btn" data-mode="1v1">1v1<span class="pill-sub">Duelo</span></button>',
      '<button class="pill-btn active" data-mode="2v2">2v2<span class="pill-sub">Clásico</span></button>',
      '<button class="pill-btn" data-mode="3v3">3v3<span class="pill-sub">Caos total</span></button>',
      '<button class="pill-btn" data-mode="local2p">2P local<span class="pill-sub">Pantalla dividida</span></button>',
      '<button class="pill-btn" data-mode="freeplay">Libre<span class="pill-sub">Práctica</span></button></div>',
      '<div id="diff-section"><div class="section-label">Nivel de bots IA</div><div class="pill-grid" id="diff-pills">',
      '<button class="pill-btn" data-diff="rookie">Novato<span class="pill-sub">Relajado</span></button>',
      '<button class="pill-btn active" data-diff="pro">Pro<span class="pill-sub">Equilibrado</span></button>',
      '<button class="pill-btn" data-diff="allstar">All-Star<span class="pill-sub">Intenso</span></button></div></div>',
      '<div id="dur-section"><div class="section-label">Duración del partido</div><div class="pill-grid" id="dur-pills">',
      '<button class="pill-btn" data-dur="180">3:00<span class="pill-sub">Rápido</span></button>',
      '<button class="pill-btn active" data-dur="300">5:00<span class="pill-sub">Oficial</span></button></div></div>',
      '<button class="play-btn" id="btn-play">¡JUGAR AHORA!</button></div>',
      '<div class="panel"><div class="controls-title">🎮 CONTROLES</div><div class="controls-list" id="controls-list"></div>',
      '<div class="tip-box">💡 <strong>Truco Pro:</strong> salta y vuelve a pulsar en el aire con una dirección para ejecutar un <strong>Dodge Flip</strong>. También puedes utilizar un mando.</div></div></div></div>',
      '<div class="overlay-backdrop hidden" id="pause-overlay"><div class="panel modal-card"><div class="brand-eyebrow">Partido en pausa</div>',
      '<h2 class="brand-title" style="font-size:36px;margin-bottom:10px">PAUSA</h2><p class="brand-sub">Presiona Esc para volver al campo.</p>',
      '<div class="btn-row" style="flex-direction:column"><button class="play-btn" id="btn-resume">CONTINUAR PARTIDO</button>',
      '<button class="secondary-btn" id="btn-pause-restart">REINICIAR PARTIDO</button><button class="secondary-btn" id="btn-pause-menu">SALIR AL MENÚ</button></div></div></div>',
      '<div class="overlay-backdrop hidden" id="postmatch-overlay"><div class="panel modal-card" id="postmatch-body"></div></div>',
    ].join("");
    this.root.insertAdjacentHTML("beforeend", markup);

    const ids = [
      "hud-layer", "split-divider", "score-blue", "score-orange", "clock-time", "clock-sub",
      "boost-gauge-1", "boost-gauge-2", "boost-num-1", "boost-num-2", "boost-arc-1", "boost-arc-2",
      "cam-pill", "cam-dot", "cam-text", "supersonic-badge", "center-banner", "toast-container",
      "menu-overlay", "pause-overlay", "postmatch-overlay", "postmatch-body", "diff-section",
      "dur-section", "controls-list",
    ];
    for (const id of ids) {
      const element = this.root.querySelector<HTMLElement>("#" + id);
      if (element) this.elements.set(id, element);
    }

    this.root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        this.selectedMode = button.dataset.mode as MatchConfig["mode"];
        this.refreshMenuOptions();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-diff]").forEach((button) => {
      button.addEventListener("click", () => {
        this.selectedDifficulty = button.dataset.diff as MatchConfig["difficulty"];
        this.refreshMenuOptions();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-dur]").forEach((button) => {
      button.addEventListener("click", () => {
        this.selectedDuration = Number(button.dataset.dur);
        this.refreshMenuOptions();
      });
    });

    this.button("btn-play").addEventListener("click", () => {
      this.callbacks.onStartMatch({
        mode: this.selectedMode,
        difficulty: this.selectedDifficulty,
        matchLengthSec: this.selectedDuration,
      });
    });
    this.button("btn-pause").addEventListener("click", this.callbacks.onResume);
    this.button("btn-resume").addEventListener("click", this.callbacks.onResume);
    this.button("btn-pause-restart").addEventListener("click", this.callbacks.onRestart);
    this.button("btn-pause-menu").addEventListener("click", this.callbacks.onMainMenu);
    this.button("btn-cam").addEventListener("click", this.callbacks.onToggleCam);
    this.button("btn-mute").addEventListener("click", () => {
      const muted = this.callbacks.onToggleMute();
      this.button("btn-mute").textContent = muted ? "🔇 Silencio" : "🔊 Audio";
    });
  }

  private createBoostGauge(player: number): string {
    const splitClass = player === 2 ? " p2-split hidden" : "";
    return '<div class="boost-gauge' + splitClass + '" id="boost-gauge-' + player + '">' +
      '<svg class="boost-svg" viewBox="0 0 140 140">' +
      '<circle cx="70" cy="70" r="56" fill="rgba(7,12,24,.72)" stroke="rgba(255,255,255,.12)" stroke-width="11" stroke-dasharray="' + ARC_LENGTH + ' ' + ARC_LENGTH + '"></circle>' +
      '<circle id="boost-arc-' + player + '" cx="70" cy="70" r="56" fill="none" stroke="#ff8a00" stroke-width="11" stroke-dasharray="' + ARC_LENGTH + ' ' + ARC_LENGTH + '" stroke-dashoffset="0" stroke-linecap="round"></circle>' +
      '</svg><div class="boost-center"><span class="boost-num" id="boost-num-' + player + '">33</span><span class="boost-label">' + (player === 1 ? "TURBO" : "J2 TURBO") + '</span></div></div>';
  }

  private button(id: string): HTMLButtonElement {
    const element = this.root.querySelector<HTMLButtonElement>("#" + id);
    if (!element) throw new Error("No se encontró el botón #" + id);
    return element;
  }

  private el(id: string): HTMLElement | undefined {
    return this.elements.get(id);
  }

  private refreshMenuOptions(): void {
    this.root.querySelectorAll<HTMLElement>("[data-mode]").forEach((button) => {
      button.classList.toggle("active", button.dataset.mode === this.selectedMode);
    });
    this.root.querySelectorAll<HTMLElement>("[data-diff]").forEach((button) => {
      button.classList.toggle("active", button.dataset.diff === this.selectedDifficulty);
    });
    this.root.querySelectorAll<HTMLElement>("[data-dur]").forEach((button) => {
      button.classList.toggle("active", Number(button.dataset.dur) === this.selectedDuration);
    });
    const showBots = this.selectedMode !== "freeplay" && this.selectedMode !== "local2p";
    this.el("diff-section")?.classList.toggle("hidden", !showBots);
    this.el("dur-section")?.classList.toggle("hidden", this.selectedMode === "freeplay");
    const controls = this.el("controls-list");
    if (controls) {
      controls.innerHTML = this.selectedMode === "local2p"
        ? '<div class="control-row"><span>J1 Conducir / aire</span><span class="keycap">W A S D</span></div>' +
          '<div class="control-row"><span>J1 Turbo / saltar / derrape</span><span class="keycap">Shift · Espacio · Ctrl</span></div>' +
          '<div class="control-row"><span>J2 Conducir / aire</span><span class="keycap">↑ ↓ ← →</span></div>' +
          '<div class="control-row"><span>J2 Turbo / saltar / derrape</span><span class="keycap">Shift Der · Enter · Ctrl Der</span></div>' +
          '<div class="control-row"><span>Cámaras</span><span class="keycap">C / F · N / /</span></div>'
        : '<div class="control-row"><span>Acelerar / frenar / girar</span><span class="keycap">W A S D</span></div>' +
          '<div class="control-row"><span>Turbo</span><span class="keycap">Shift Izq. o clic izq.</span></div>' +
          '<div class="control-row"><span>Saltar / doble salto / dodge</span><span class="keycap">Espacio o clic der.</span></div>' +
          '<div class="control-row"><span>Derrape / powerslide</span><span class="keycap">Ctrl Izq. o V</span></div>' +
          '<div class="control-row"><span>Giro aéreo</span><span class="keycap">Q / E</span></div>' +
          '<div class="control-row"><span>Cámara / pausa / reinicio libre</span><span class="keycap">C · Esc · R</span></div>';
    }
  }

  showMenu(): void {
    this.el("menu-overlay")?.classList.remove("hidden");
    this.el("hud-layer")?.classList.add("hidden");
    this.el("pause-overlay")?.classList.add("hidden");
    this.el("postmatch-overlay")?.classList.add("hidden");
  }

  showGame(mode: MatchConfig["mode"]): void {
    this.el("menu-overlay")?.classList.add("hidden");
    this.el("pause-overlay")?.classList.add("hidden");
    this.el("postmatch-overlay")?.classList.add("hidden");
    this.el("hud-layer")?.classList.remove("hidden");
    const split = mode === "local2p";
    this.el("split-divider")?.classList.toggle("hidden", !split);
    this.el("boost-gauge-2")?.classList.toggle("hidden", !split);
    this.el("boost-gauge-1")?.classList.toggle("p1-split", split);
    this.el("cam-pill")?.classList.toggle("hidden", split);
    this.lastCountdown = -1;
    this.el("center-banner")!.innerHTML = "";
  }

  setPaused(paused: boolean): void {
    this.el("pause-overlay")?.classList.toggle("hidden", !paused);
  }

  triggerGoBanner(): void {
    this.goBannerTimer = 0.85;
    const banner = this.el("center-banner");
    if (banner) banner.innerHTML = '<div class="countdown-num" style="color:#5ee2ff">¡YA!</div>';
  }

  showDemoToast(message: string): void {
    const container = this.el("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    container.appendChild(toast);
    window.setTimeout(() => toast.remove(), 2600);
  }

  showPostMatch(state: SimulationState): void {
    const blueWon = state.score.blue > state.score.orange;
    const heading = blueWon ? "¡VICTORIA DEL EQUIPO AZUL!" : "¡VICTORIA DEL EQUIPO NARANJA!";
    const color = blueWon ? "#43caff" : "#ff9436";
    const rows = [...state.cars]
      .sort((a, b) => b.goals - a.goals || b.demos - a.demos)
      .map((car) => '<tr><td style="text-align:left;font-weight:700">' + escapeHTML(car.name) + '</td>' +
        '<td style="color:' + (car.team === "blue" ? "#43caff" : "#ff9436") + ';font-weight:700">' +
        (car.team === "blue" ? "AZUL" : "NARANJA") + '</td><td>' + car.goals + '</td><td>' + car.demos + '</td></tr>')
      .join("");
    const body = this.el("postmatch-body");
    if (!body) return;
    body.innerHTML = '<div class="brand-eyebrow">Final del partido</div>' +
      '<h2 class="brand-title" style="font-size:32px;background:none;color:' + color + '">' + heading + '</h2>' +
      '<div style="font-family:Orbitron,sans-serif;font-size:46px;font-weight:900;margin:10px 0">' +
      '<span style="color:#43caff">' + state.score.blue + '</span><span style="opacity:.45;margin:0 14px">-</span>' +
      '<span style="color:#ff9436">' + state.score.orange + '</span></div>' +
      '<table class="scoreboard-table"><thead><tr><th style="text-align:left">Jugador</th><th>Equipo</th><th>Goles</th><th>Demos</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table><div class="btn-row">' +
      '<button class="play-btn" id="btn-rematch" style="margin-top:0">REVANCHA</button>' +
      '<button class="secondary-btn" id="btn-post-menu">MENÚ</button></div>';
    this.el("postmatch-overlay")?.classList.remove("hidden");
    this.button("btn-rematch").addEventListener("click", this.callbacks.onRestart);
    this.button("btn-post-menu").addEventListener("click", this.callbacks.onMainMenu);
  }

  update(state: SimulationState, dt: number, p1BallCam: boolean, _p2BallCam: boolean): void {
    if (state.phase === "menu") return;
    if (this.el("score-blue")) this.el("score-blue")!.textContent = String(state.score.blue);
    if (this.el("score-orange")) this.el("score-orange")!.textContent = String(state.score.orange);

    if (state.config.mode === "freeplay") {
      this.el("clock-time")!.textContent = "LIBRE";
      this.el("clock-sub")!.classList.remove("hidden");
      this.el("clock-sub")!.textContent = "BOOST ∞ · [R] REINICIAR";
    } else if (state.overtime) {
      this.el("clock-time")!.textContent = "+" + this.formatClock(Math.floor(Math.abs(state.timeRemaining)));
      this.el("clock-sub")!.classList.remove("hidden");
      this.el("clock-sub")!.textContent = "TIEMPO EXTRA";
    } else {
      this.el("clock-time")!.textContent = this.formatClock(Math.ceil(state.timeRemaining));
      this.el("clock-sub")!.classList.add("hidden");
    }

    const players = state.cars.filter((car) => car.playerIndex >= 0);
    for (const player of players) {
      const slot = player.playerIndex + 1;
      const amount = Math.round(player.boost);
      const number = this.el("boost-num-" + slot);
      const arc = this.el("boost-arc-" + slot) as SVGCircleElement | undefined;
      if (number) number.textContent = String(amount);
      arc?.setAttribute("stroke-dashoffset", String(ARC_LENGTH * (1 - amount / 100)));
    }
    const first = players.find((car) => car.playerIndex === 0);
    this.el("supersonic-badge")?.classList.toggle("hidden", !first?.supersonic || state.config.mode === "local2p");
    this.el("cam-dot")?.classList.toggle("off", !p1BallCam);
    if (this.el("cam-text")) this.el("cam-text")!.textContent = p1BallCam ? "CÁMARA BALÓN [C]" : "CÁMARA COCHE [C]";

    const banner = this.el("center-banner");
    if (!banner) return;
    if (state.phase === "countdown") {
      const count = Math.max(1, Math.ceil(state.countdownTimer));
      if (count !== this.lastCountdown) {
        this.lastCountdown = count;
        banner.innerHTML = '<div class="countdown-num">' + count + '</div>';
      }
    } else if (state.phase === "goal") {
      const teamClass = state.lastScorerTeam === "blue" ? "blue" : "orange";
      const teamName = state.lastScorerTeam === "blue" ? "AZUL" : "NARANJA";
      banner.innerHTML = '<div class="goal-banner ' + teamClass + '"><div class="goal-title">¡GOOOOL!</div>' +
        '<div class="goal-meta">Anotó <strong>' + escapeHTML(state.lastScorerName) + '</strong> (' +
        teamName + ') · ' + state.lastGoalSpeedKph + ' km/h</div></div>';
      this.lastCountdown = -1;
    } else {
      this.lastCountdown = -1;
      if (this.goBannerTimer > 0) {
        this.goBannerTimer -= dt;
        if (this.goBannerTimer <= 0) banner.innerHTML = "";
      } else {
        banner.innerHTML = "";
      }
    }
  }

  private formatClock(seconds: number): string {
    const safe = Math.max(0, seconds);
    return Math.floor(safe / 60) + ":" + String(safe % 60).padStart(2, "0");
  }
}
