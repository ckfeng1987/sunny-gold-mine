const test = require("node:test");
const assert = require("node:assert/strict");
const { Game, WORLD, LEVELS, makeItems, hookPoint, maxHookLength, distanceToSegment } = require("../engine.js");

const step = 1 / 120;

function aimAndRetrieve(game, item) {
  game.hook.angle = Math.atan2(item.x - WORLD.originX, item.y - WORLD.originY);
  assert.equal(game.fire(), true);
  for (let i = 0; i < 1600 && game.mode === "playing" && game.hook.motion !== "swing"; i++) game.update(step);
}

test("hook geometry stays inside the mine", function () {
  for (let i = 0; i <= 100; i++) {
    const angle = -WORLD.maxAngle + 2 * WORLD.maxAngle * i / 100;
    const p = hookPoint(angle, maxHookLength(angle));
    assert.ok(p.x >= 7.99 && p.x <= WORLD.width - 7.99);
    assert.ok(p.y <= WORLD.height - 4.99);
  }
  assert.equal(distanceToSegment(5, 3, 0, 0, 10, 0), 3);
  assert.equal(distanceToSegment(3, 4, 0, 0, 0, 0), 5);
});

test("each mine is deterministic and its deposits can be reached", function () {
  for (let level = 0; level < LEVELS.length; level++) {
    const items = makeItems(level);
    assert.deepEqual(items, makeItems(level));
    assert.ok(items.reduce((sum, item) => sum + item.value, 0) >= LEVELS[level].goal);
    for (const item of items) {
      const angle = Math.atan2(item.x - WORLD.originX, item.y - WORLD.originY);
      const reachableAngle = Math.max(-WORLD.maxAngle, Math.min(WORLD.maxAngle, angle));
      const closest = hookPoint(reachableAngle, Math.min(Math.hypot(item.x - WORLD.originX, item.y - WORLD.originY), maxHookLength(reachableAngle)));
      assert.ok(Math.hypot(item.x - closest.x, item.y - closest.y) <= item.radius * .78 + 3, "unreachable item " + item.id);
    }
  }
});

test("score is awarded on return, and pause freezes the simulation", function () {
  const game = new Game();
  game.items = [{ id: 0, x: 256, y: 180, type: "gold", radius: 10, value: 70, reelSpeed: 60, taken: false }];
  game.start();
  game.hook.angle = 0;
  game.fire();
  for (let i = 0; i < 100 && !game.hook.cargo; i++) game.update(step);
  assert.equal(game.hook.cargo.value, 70);
  assert.equal(game.earned, 0);
  game.pause();
  const before = [game.remaining, game.hook.length];
  game.update(1);
  assert.deepEqual([game.remaining, game.hook.length], before);
  assert.equal(game.fire(), false);
  game.resume();
  for (let i = 0; i < 200 && game.hook.motion !== "swing"; i++) game.update(step);
  assert.equal(game.earned, 70);
  assert.equal(game.total, 70);
});

test("time expires and a reset restores the first mine", function () {
  const game = new Game();
  game.start();
  game.remaining = .01;
  game.update(.1);
  assert.equal(game.mode, "lost");
  assert.equal(game.remaining, 0);
  game.reset();
  assert.equal(game.mode, "ready");
  assert.equal(game.remaining, 60);
  assert.equal(game.total, 0);
});

test("all three mines can be completed and carry the total forward", function () {
  const game = new Game();
  game.start();
  for (let level = 0; level < LEVELS.length; level++) {
    const candidates = game.items.slice().sort((a, b) => b.value - a.value);
    for (const item of candidates) {
      if (game.mode !== "playing") break;
      if (!item.taken) aimAndRetrieve(game, item);
    }
    assert.equal(game.mode, level === LEVELS.length - 1 ? "won" : "levelClear");
    assert.ok(game.total >= LEVELS.slice(0, level + 1).reduce((sum, item) => sum + item.goal, 0));
    if (level < LEVELS.length - 1) {
      const total = game.total;
      assert.equal(game.nextLevel(), true);
      assert.equal(game.earned, 0);
      assert.equal(game.total, total);
    }
  }
  assert.equal(game.nextLevel(), false);
});
