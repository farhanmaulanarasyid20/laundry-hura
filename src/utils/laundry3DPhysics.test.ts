import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CYCLE_PROFILES,
  computeGarmentOrbit,
  getNextCycleMode,
  stepAngularSpeed,
  stepBubbleParticle,
} from './laundry3DPhysics';

test('stepAngularSpeed smoothly approaches target velocity and settles cleanly', () => {
  let omega = 0;
  for (let i = 0; i < 60; i++) {
    omega = stepAngularSpeed(omega, CYCLE_PROFILES.express.targetAngularSpeed, 0.05);
  }
  assert.ok(Math.abs(omega - CYCLE_PROFILES.express.targetAngularSpeed) < 0.05);

  const settled = stepAngularSpeed(2.599, 2.6, 0.05);
  assert.equal(settled, 2.6);
});

test('getNextCycleMode cycles through all 4 washer modes in order', () => {
  assert.equal(getNextCycleMode('normal'), 'express');
  assert.equal(getNextCycleMode('express'), 'spin');
  assert.equal(getNextCycleMode('spin'), 'pause');
  assert.equal(getNextCycleMode('pause'), 'normal');
});

test('computeGarmentOrbit keeps garments safely bounded inside inner drum volume', () => {
  for (let i = 0; i < 5; i++) {
    const pos = computeGarmentOrbit(1.2, i, 5, 0.2, 3.5);
    const radialDist = Math.hypot(pos.x, pos.y);
    assert.ok(radialDist < 0.42, `Expected radial distance < 0.42, got ${radialDist}`);
    assert.ok(Math.abs(pos.z) < 0.35, `Expected z inside drum depth, got ${pos.z}`);
  }
});

test('stepBubbleParticle advances upward and wraps seamlessly when reaching top bound', () => {
  const mid = stepBubbleParticle(0.5, 0.5, 0.1, 0, 2);
  assert.equal(mid.wrapped, false);
  assert.ok(Math.abs(mid.y - 0.55) < 1e-6);

  const wrapped = stepBubbleParticle(1.98, 1.0, 0.05, 0, 2);
  assert.equal(wrapped.wrapped, true);
  assert.ok(wrapped.y >= 0 && wrapped.y < 0.1);
});
