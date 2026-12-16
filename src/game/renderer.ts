import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  GridHelper,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { ARENA, BOOST_PAD_LAYOUT, PHYSICS } from "./constants";
import type { CarInput, CarState, SimulationState } from "./types";

interface CarVisual {
  root: Group;
  wheels: Mesh[];
  boostLeft: Mesh;
  boostRight: Mesh;
}

export class GameRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly cameras: PerspectiveCamera[] = [];
  private readonly targets = [new Vector3(), new Vector3()];
  private readonly carVisuals = new Map<string, CarVisual>();
  private readonly ball: Mesh;
  private readonly boostVisuals: Array<{ group: Group; core: Mesh; activeMaterial: MeshStandardMaterial }> = [];
  private readonly clockStart = performance.now();

  constructor(private readonly root: HTMLElement) {
    this.scene.background = new Color("#070d1a");
    this.scene.fog = new FogExp2("#070d1a", 0.0026);

    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = 2;
    this.renderer.outputColorSpace = "srgb";
    this.renderer.domElement.id = "rocket-canvas";
    this.renderer.domElement.setAttribute("aria-label", "Arena 3D de Rocket");
    this.root.prepend(this.renderer.domElement);

    for (let index = 0; index < 2; index++) {
      const camera = new PerspectiveCamera(65, 1, 0.1, 500);
      camera.position.set(0, 14, -18);
      this.cameras.push(camera);
    }

    this.buildLights();
    this.buildArena();
    this.ball = new Mesh(
      new SphereGeometry(PHYSICS.ballRadius, 32, 24),
      new MeshStandardMaterial({
        color: "#eaf3ff",
        metalness: 0.5,
        roughness: 0.28,
        emissive: "#193c55",
        emissiveIntensity: 0.25,
      }),
    );
    this.ball.castShadow = true;
    this.scene.add(this.ball);
    this.buildBoostPads();
    this.resize(window.innerWidth, window.innerHeight);
  }

  private buildLights(): void {
    this.scene.add(new AmbientLight("#aec7e8", 1.15));
    const key = new DirectionalLight("#ffffff", 2.4);
    key.position.set(-28, 58, -36);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -100;
    key.shadow.camera.right = 100;
    key.shadow.camera.top = 120;
    key.shadow.camera.bottom = -120;
    this.scene.add(key);

    const fill = new DirectionalLight("#4c9cff", 1.2);
    fill.position.set(38, 28, 46);
    this.scene.add(fill);
  }

  private addLine(points: Vector3[], color: string, opacity = 1): void {
    const geometry = new BufferGeometry().setFromPoints(points);
    const material = new LineBasicMaterial({ color, transparent: opacity < 1, opacity });
    this.scene.add(new Line(geometry, material));
  }

  private buildArena(): void {
    const floor = new Mesh(
      new PlaneGeometry(ARENA.halfWidth * 2, ARENA.halfLength * 2),
      new MeshStandardMaterial({ color: "#101e33", roughness: 0.82, metalness: 0.12 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new GridHelper(ARENA.halfLength * 2, 40, "#25415e", "#172d47");
    grid.position.y = 0.025;
    (grid.material as LineBasicMaterial).transparent = true;
    (grid.material as LineBasicMaterial).opacity = 0.24;
    this.scene.add(grid);

    const lineBlue = "#168bc9";
    const lineOrange = "#ca6b27";
    this.addLine([
      new Vector3(-ARENA.halfWidth, 0.08, -ARENA.halfLength),
      new Vector3(ARENA.halfWidth, 0.08, -ARENA.halfLength),
      new Vector3(ARENA.halfWidth, 0.08, ARENA.halfLength),
      new Vector3(-ARENA.halfWidth, 0.08, ARENA.halfLength),
      new Vector3(-ARENA.halfWidth, 0.08, -ARENA.halfLength),
    ], "#46708e", 0.9);
    this.addLine([
      new Vector3(-ARENA.halfWidth, 0.09, 0),
      new Vector3(ARENA.halfWidth, 0.09, 0),
    ], "#85a5c2", 0.7);

    const centreCircle = new CircleGeometry(12, 64);
    const circlePoints: Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const angle = (i / 64) * Math.PI * 2;
      circlePoints.push(new Vector3(Math.cos(angle) * 12, 0.1, Math.sin(angle) * 12));
    }
    this.addLine(circlePoints, "#85a5c2", 0.65);
    this.scene.remove(new Mesh(centreCircle));

    for (const [z, color] of [[-ARENA.halfLength + 11, lineBlue], [ARENA.halfLength - 11, lineOrange]] as const) {
      const area = [
        new Vector3(-ARENA.goalHalfWidth - 10, 0.1, z),
        new Vector3(ARENA.goalHalfWidth + 10, 0.1, z),
      ];
      this.addLine(area, color, 0.8);
    }

    const wallMat = new MeshStandardMaterial({
      color: "#172b43", metalness: 0.62, roughness: 0.34,
      emissive: "#071728", emissiveIntensity: 0.7,
    });
    const railBlue = new MeshStandardMaterial({
      color: lineBlue, emissive: lineBlue, emissiveIntensity: 1.1,
      metalness: 0.5, roughness: 0.3,
    });
    const railOrange = new MeshStandardMaterial({
      color: lineOrange, emissive: lineOrange, emissiveIntensity: 1.1,
      metalness: 0.5, roughness: 0.3,
    });
    for (const side of [-1, 1]) {
      const wall = new Mesh(
        new BoxGeometry(ARENA.wallThickness, 6, ARENA.halfLength * 2),
        wallMat,
      );
      wall.position.set(side * ARENA.halfWidth, 2.8, 0);
      wall.receiveShadow = true;
      this.scene.add(wall);
      const rail = new Mesh(new BoxGeometry(0.28, 0.25, ARENA.halfLength * 2), side < 0 ? railBlue : railOrange);
      rail.position.set(side * (ARENA.halfWidth - 0.8), 5.9, 0);
      this.scene.add(rail);
    }

    this.buildGoal(-1, railBlue);
    this.buildGoal(1, railOrange);
    const ceiling = new Mesh(
      new BoxGeometry(ARENA.halfWidth * 2, 0.45, ARENA.halfLength * 2),
      new MeshStandardMaterial({ color: "#0c1525", transparent: true, opacity: 0.035, side: 2 }),
    );
    ceiling.position.y = ARENA.height;
    this.scene.add(ceiling);

    for (let side = -1; side <= 1; side += 2) {
      const accent = new Mesh(
        new BoxGeometry(ARENA.halfWidth * 2, 0.18, 0.35),
        side < 0 ? railBlue : railOrange,
      );
      accent.position.set(0, 0.16, side * (ARENA.halfLength - 0.35));
      this.scene.add(accent);
    }
  }

  private buildGoal(end: -1 | 1, material: MeshStandardMaterial): void {
    const z = end * ARENA.halfLength;
    const depthCentre = end * (ARENA.halfLength + ARENA.goalDepth * 0.5);
    const postGeometry = new CylinderGeometry(0.55, 0.55, ARENA.goalHeight, 16);
    for (const x of [-ARENA.goalHalfWidth, ARENA.goalHalfWidth]) {
      const post = new Mesh(postGeometry, material);
      post.position.set(x, ARENA.goalHeight / 2, z);
      post.castShadow = true;
      this.scene.add(post);
    }
    const crossbar = new Mesh(
      new CylinderGeometry(0.55, 0.55, ARENA.goalHalfWidth * 2, 16),
      material,
    );
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, ARENA.goalHeight, z);
    this.scene.add(crossbar);

    const netMaterial = new MeshStandardMaterial({
      color: end < 0 ? "#1678ad" : "#ba5a1b",
      emissive: end < 0 ? "#005a8c" : "#7d3509",
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.17,
      wireframe: true,
    });
    const back = new Mesh(
      new BoxGeometry(ARENA.goalHalfWidth * 2, ARENA.goalHeight, 0.15),
      netMaterial,
    );
    back.position.set(0, ARENA.goalHeight / 2, end * (ARENA.halfLength + ARENA.goalDepth));
    this.scene.add(back);
    const top = new Mesh(
      new BoxGeometry(ARENA.goalHalfWidth * 2, 0.12, ARENA.goalDepth),
      netMaterial,
    );
    top.position.set(0, ARENA.goalHeight, depthCentre);
    this.scene.add(top);
  }

  private buildBoostPads(): void {
    for (const [x, z, big] of BOOST_PAD_LAYOUT) {
      const group = new Group();
      group.position.set(x, 0.1, z);
      const ringMaterial = new MeshStandardMaterial({
        color: big ? "#ffb22c" : "#e8a23c",
        emissive: "#ff8c00",
        emissiveIntensity: big ? 1.5 : 0.6,
        metalness: 0.45,
        roughness: 0.28,
      });
      const ring = new Mesh(new CylinderGeometry(big ? 1.15 : 0.65, big ? 1.15 : 0.65, 0.2, 24), ringMaterial);
      group.add(ring);
      const core = new Mesh(
        new CylinderGeometry(big ? 0.65 : 0.32, big ? 0.65 : 0.32, big ? 1.7 : 0.8, 16),
        new MeshStandardMaterial({
          color: "#ffd65e", emissive: "#ff8c00",
          emissiveIntensity: big ? 1.8 : 0.8,
          transparent: true, opacity: 0.88,
        }),
      );
      core.position.y = big ? 1 : 0.52;
      group.add(core);
      this.scene.add(group);
      this.boostVisuals.push({ group, core, activeMaterial: ringMaterial });
    }
  }

  private createCarVisual(car: CarState): CarVisual {
    const root = new Group();
    const blue = car.team === "blue";
    const primary = blue ? "#087ed4" : "#ec650b";
    const accent = blue ? "#50e6ff" : "#ffd05a";
    const bodyMat = new MeshStandardMaterial({ color: primary, metalness: 0.68, roughness: 0.23 });
    const darkMat = new MeshStandardMaterial({ color: "#111c2b", metalness: 0.72, roughness: 0.35 });
    const accentMat = new MeshStandardMaterial({ color: accent, metalness: 0.5, roughness: 0.25, emissive: accent, emissiveIntensity: 0.55 });

    const chassis = new Mesh(new BoxGeometry(1.85, 0.55, 2.8), bodyMat);
    chassis.position.y = 0.38;
    chassis.castShadow = true;
    root.add(chassis);

    const cabin = new Mesh(new BoxGeometry(1.35, 0.48, 1.45), darkMat);
    cabin.position.set(0, 0.82, -0.12);
    cabin.castShadow = true;
    root.add(cabin);

    const bonnet = new Mesh(new BoxGeometry(1.56, 0.22, 0.72), bodyMat);
    bonnet.position.set(0, 0.61, 0.92);
    root.add(bonnet);

    const spoiler = new Mesh(new BoxGeometry(1.5, 0.1, 0.32), accentMat);
    spoiler.position.set(0, 0.82, -1.25);
    root.add(spoiler);

    const wheels: Mesh[] = [];
    for (const x of [-0.98, 0.98]) {
      for (const z of [-0.92, 0.92]) {
        const wheel = new Mesh(
          new CylinderGeometry(0.37, 0.37, 0.3, 18),
          darkMat,
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.25, z);
        wheel.castShadow = true;
        root.add(wheel);
        wheels.push(wheel);
      }
    }

    const glowMat = new MeshStandardMaterial({
      color: accent, emissive: accent, emissiveIntensity: 2,
      transparent: true, opacity: 0.92,
    });
    const boostLeft = new Mesh(new CylinderGeometry(0.12, 0.3, 0.7, 10), glowMat);
    const boostRight = boostLeft.clone();
    boostLeft.rotation.x = Math.PI / 2;
    boostRight.rotation.x = Math.PI / 2;
    boostLeft.position.set(-0.38, 0.3, -1.65);
    boostRight.position.set(0.38, 0.3, -1.65);
    boostLeft.visible = false;
    boostRight.visible = false;
    root.add(boostLeft, boostRight);

    this.scene.add(root);
    return { root, wheels, boostLeft, boostRight };
  }

  render(
    state: SimulationState,
    dt: number,
    p1BallCam: boolean,
    p2BallCam: boolean,
    inputs: ReadonlyMap<string, CarInput>,
  ): void {
    const activeIds = new Set(state.cars.map((car) => car.id));
    for (const [id, visual] of this.carVisuals) {
      if (!activeIds.has(id)) {
        this.scene.remove(visual.root);
        this.carVisuals.delete(id);
      }
    }

    for (const car of state.cars) {
      let visual = this.carVisuals.get(car.id);
      if (!visual) {
        visual = this.createCarVisual(car);
        this.carVisuals.set(car.id, visual);
      }
      visual.root.visible = !car.demolished;
      if (car.demolished) continue;
      visual.root.position.copy(car.pos);
      visual.root.quaternion.copy(car.quat);
      for (const wheel of visual.wheels) wheel.rotation.x = car.wheelSpin;
      const boosting = Boolean(inputs.get(car.id)?.boost && car.boost > 0.1);
      visual.boostLeft.visible = boosting;
      visual.boostRight.visible = boosting;
      const scale = 0.75 + Math.random() * 0.45;
      visual.boostLeft.scale.y = scale;
      visual.boostRight.scale.y = scale;
    }

    this.ball.position.copy(state.ball.pos);
    this.ball.quaternion.copy(state.ball.quat);
    const elapsed = (performance.now() - this.clockStart) * 0.001;
    this.boostVisuals.forEach((pad, index) => {
      const model = state.boostPads[index];
      if (!model) return;
      pad.group.visible = model.active;
      pad.core.rotation.y = elapsed * (model.big ? 1.4 : 2.1);
      pad.core.position.y = (model.big ? 1 : 0.52) + Math.sin(elapsed * 2 + index) * 0.08;
    });

    const width = this.renderer.domElement.clientWidth;
    const height = this.renderer.domElement.clientHeight;
    const local = state.config.mode === "local2p";

    if (local) {
      const p1 = state.cars.find((car) => car.playerIndex === 0);
      const p2 = state.cars.find((car) => car.playerIndex === 1);
      const leftWidth = Math.floor(width / 2);
      this.renderer.setScissorTest(true);
      this.updateCamera(this.cameras[0], this.targets[0], p1, state, p1BallCam, dt);
      this.cameras[0].aspect = leftWidth / Math.max(1, height);
      this.cameras[0].updateProjectionMatrix();
      this.renderer.setViewport(0, 0, leftWidth, height);
      this.renderer.setScissor(0, 0, leftWidth, height);
      this.renderer.render(this.scene, this.cameras[0]);

      const rightWidth = width - leftWidth;
      this.updateCamera(this.cameras[1], this.targets[1], p2, state, p2BallCam, dt);
      this.cameras[1].aspect = rightWidth / Math.max(1, height);
      this.cameras[1].updateProjectionMatrix();
      this.renderer.setViewport(leftWidth, 0, rightWidth, height);
      this.renderer.setScissor(leftWidth, 0, rightWidth, height);
      this.renderer.render(this.scene, this.cameras[1]);
      this.renderer.setScissorTest(false);
    } else {
      const player = state.cars.find((car) => car.playerIndex === 0) ?? state.cars[0];
      this.updateCamera(this.cameras[0], this.targets[0], player, state, p1BallCam, dt);
      this.cameras[0].aspect = width / Math.max(1, height);
      this.cameras[0].updateProjectionMatrix();
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.render(this.scene, this.cameras[0]);
    }
  }

  private updateCamera(
    camera: PerspectiveCamera,
    target: Vector3,
    car: CarState | undefined,
    state: SimulationState,
    ballCam: boolean,
    dt: number,
  ): void {
    if (!car) {
      const time = (performance.now() - this.clockStart) * 0.00015;
      camera.position.set(Math.cos(time) * 105, 64, Math.sin(time) * 125);
      camera.lookAt(0, 3, 0);
      return;
    }
    const forward = new Vector3(0, 0, 1).applyQuaternion(car.quat);
    forward.y = 0;
    if (forward.lengthSq() < 0.01) forward.set(0, 0, 1);
    forward.normalize();
    const desiredPosition = car.pos.clone().addScaledVector(forward, -11);
    desiredPosition.y += 4.8;
    if (ballCam) {
      const toBall = state.ball.pos.clone().sub(car.pos);
      toBall.y = 0;
      if (toBall.lengthSq() > 0.1) {
        toBall.normalize();
        desiredPosition.copy(car.pos).addScaledVector(toBall, -10);
        desiredPosition.y += 4.2;
        target.copy(state.ball.pos).lerp(car.pos, 0.2);
      }
    } else {
      target.copy(car.pos).addScaledVector(forward, 7);
      target.y += 1.4;
    }
    camera.position.lerp(desiredPosition, 1 - Math.exp(-7 * dt));
    camera.lookAt(target);
    camera.fov = 68 + Math.min(1, car.vel.length() / PHYSICS.carBoostMaxSpeed) * 13;
    camera.updateProjectionMatrix();
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    for (const camera of this.cameras) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.renderer.dispose();
    this.root.removeChild(this.renderer.domElement);
  }
}
