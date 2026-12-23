/* The simulation is independent of the DOM so its rules can be tested in Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GoldEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const WORLD = Object.freeze({ width: 512, height: 288, originX: 256, originY: 135, minLength: 21, maxAngle: 1.25 });
  const LEVELS = Object.freeze([
    Object.freeze({ goal: 600, seconds: 60 }),
    Object.freeze({ goal: 850, seconds: 55 }),
    Object.freeze({ goal: 1100, seconds: 50 })
  ]);

  // Positions are the centers of the objects, in canvas pixels.
  const MINE_LAYOUT = [
    [73, 197, "gold", 13, 100], [161, 171, "gem", 10, 180],
    [209, 154, "rock", 10, 20], [303, 162, "gold", 13, 105],
    [373, 180, "gold", 16, 155], [450, 203, "gold", 17, 175],
    [28, 240, "rock", 12, 18], [90, 259, "gold", 16, 160],
    [160, 230, "bag", 11, 140], [222, 260, "gold", 21, 250],
    [276, 203, "rock", 10, 16], [326, 250, "gold", 17, 180],
    [382, 217, "gem", 11, 190], [433, 269, "rock", 13, 25],
    [485, 251, "gold", 10, 70], [116, 207, "rock", 11, 20]
  ];

  function seededRandom(seed) {
    let value = seed >>> 0;
    return function () {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function makeItems(level) {
    const random = seededRandom(7281 + level * 977);
    return MINE_LAYOUT.map(function (entry, index) {
      const [x, y, type, radius, value] = entry;
      // Later mines shift the deposits slightly and change the buried bags' contents.
      const jitterX = level === 0 ? 0 : Math.round((random() - 0.5) * 6);
      const jitterY = level === 0 ? 0 : Math.round((random() - 0.5) * 4);
      return {
        id: index, x: x + jitterX, y: y + jitterY, type, radius,
        value: type === "bag" ? [140, 110, 170][level] : value,
        taken: false,
        reelSpeed: type === "rock" ? 35 : type === "gem" ? 86 : type === "bag" ? 62 : Math.max(40, 88 - radius * 2.3)
      };
    });
  }

  function hookPoint(angle, length) {
    return { x: WORLD.originX + Math.sin(angle) * length, y: WORLD.originY + Math.cos(angle) * length };
  }

  function maxHookLength(angle) {
    const dx = Math.sin(angle);
    const dy = Math.cos(angle);
    const toBottom = (WORLD.height - 5 - WORLD.originY) / Math.max(dy, 0.001);
    const toSide = dx > 0.0001 ? (WORLD.width - 8 - WORLD.originX) / dx : dx < -0.0001 ? (8 - WORLD.originX) / dx : Infinity;
    return Math.min(toBottom, toSide);
  }

  function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  class Game {
    constructor() { this.reset(); }

    reset() {
      this.mode = "ready";
      this.level = 0;
      this.total = 0;
      this.phase = 0.65;
      this.events = [];
      this.loadLevel(0);
    }

    loadLevel(level) {
      this.level = level;
      this.earned = 0;
      this.remaining = LEVELS[level].seconds;
      this.items = makeItems(level);
      this.hook = { angle: Math.sin(this.phase) * WORLD.maxAngle, length: WORLD.minLength, motion: "swing", cargo: null, limit: 0 };
    }

    start() {
      if (this.mode !== "ready") return false;
      this.mode = "playing";
      this.events.push({ type: "start" });
      return true;
    }

    fire() {
      if (this.mode !== "playing" || this.hook.motion !== "swing") return false;
      this.hook.motion = "out";
      this.hook.limit = maxHookLength(this.hook.angle);
      this.events.push({ type: "fire" });
      return true;
    }

    pause() {
      if (this.mode !== "playing") return false;
      this.mode = "paused";
      this.events.push({ type: "pause" });
      return true;
    }

    resume() {
      if (this.mode !== "paused") return false;
      this.mode = "playing";
      this.events.push({ type: "resume" });
      return true;
    }

    nextLevel() {
      if (this.mode !== "levelClear" || this.level >= LEVELS.length - 1) return false;
      this.loadLevel(this.level + 1);
      this.mode = "playing";
      this.events.push({ type: "start" });
      return true;
    }

    drainEvents() {
      const events = this.events;
      this.events = [];
      return events;
    }

    update(seconds) {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      // Small steps keep collision order and timing consistent on slow frames.
      let left = Math.min(seconds, 1);
      while (left > 0.000001) {
        const dt = Math.min(left, 1 / 120);
        this.step(dt);
        left -= dt;
      }
    }

    step(dt) {
      if (this.mode === "ready" || this.mode === "playing") {
        if (this.hook.motion === "swing") {
          this.phase += dt * (1.45 + this.level * 0.12);
          this.hook.angle = Math.sin(this.phase) * WORLD.maxAngle;
        }
      }
      if (this.mode !== "playing") return;

      this.remaining = Math.max(0, this.remaining - dt);
      if (this.remaining <= 0) {
        this.mode = "lost";
        this.events.push({ type: "lost" });
        return;
      }

      const hook = this.hook;
      if (hook.motion === "out") {
        const oldPoint = hookPoint(hook.angle, hook.length);
        hook.length = Math.min(hook.limit, hook.length + 155 * dt);
        const point = hookPoint(hook.angle, hook.length);
        // A short swept segment prevents a fast hook from skipping a small item.
        const hit = this.items.filter(function (item) {
          return !item.taken && distanceToSegment(item.x, item.y, oldPoint.x, oldPoint.y, point.x, point.y) <= item.radius * 0.78 + 3;
        }).sort(function (a, b) {
          return Math.hypot(a.x - oldPoint.x, a.y - oldPoint.y) - Math.hypot(b.x - oldPoint.x, b.y - oldPoint.y);
        })[0];
        if (hit) {
          hit.taken = true;
          hook.cargo = hit;
          hook.motion = "back";
          this.events.push({ type: "catch", itemType: hit.type, x: hit.x, y: hit.y });
        } else if (hook.length >= hook.limit) {
          hook.motion = "back";
        }
      } else if (hook.motion === "back") {
        hook.length = Math.max(WORLD.minLength, hook.length - (hook.cargo ? hook.cargo.reelSpeed : 235) * dt);
        if (hook.length <= WORLD.minLength) {
          const cargo = hook.cargo;
          hook.cargo = null;
          hook.motion = "swing";
          if (cargo) {
            this.earned += cargo.value;
            this.total += cargo.value;
            this.events.push({ type: "collect", value: cargo.value, itemType: cargo.type });
            if (this.earned >= LEVELS[this.level].goal) {
              this.mode = this.level === LEVELS.length - 1 ? "won" : "levelClear";
              this.events.push({ type: this.mode });
            }
          } else {
            this.events.push({ type: "miss" });
          }
        }
      }
    }
  }

  return { WORLD, LEVELS, Game, makeItems, hookPoint, maxHookLength, distanceToSegment, seededRandom };
});
