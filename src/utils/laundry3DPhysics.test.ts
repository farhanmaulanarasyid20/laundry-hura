import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  CYCLE_PROFILES,
  computeDrumFloatKinematics,
  computeGarmentOrbit,
  computeStageFloatOffset,
  getNextCycleMode,
  getNextServiceStage,
  stepAngularSpeed,
  stepBubbleParticle,
  stepDampedCoord,
  stepTurntableAngle,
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

test('getNextServiceStage cycles through all 4 service 3D stages', () => {
  assert.equal(getNextServiceStage('kiloan'), 'dryclean');
  assert.equal(getNextServiceStage('dryclean'), 'bedcover');
  assert.equal(getNextServiceStage('bedcover'), 'sneaker');
  assert.equal(getNextServiceStage('sneaker'), 'kiloan');
});

test('stepDampedCoord smoothly converges camera coordinates to target preset', () => {
  let pos: [number, number, number] = [...CAMERA_PRESETS.studio.position];
  const target = CAMERA_PRESETS.drum.position;
  let settled = false;
  for (let i = 0; i < 60; i++) {
    const res = stepDampedCoord(pos, target, 0.05, 6);
    pos = res.coords;
    settled = res.settled;
  }
  assert.equal(settled, true);
  assert.deepEqual(pos, [...target]);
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

test('stepTurntableAngle wraps modulo 2*PI and computeStageFloatOffset stays bounded', () => {
  const angle = stepTurntableAngle(Math.PI * 1.9, 1.5, 0.5);
  assert.ok(angle >= 0 && angle < Math.PI * 2);

  for (let t = 0; t < 10; t += 0.3) {
    const offset = computeStageFloatOffset(t, 0.045, 1.6);
    assert.ok(Math.abs(offset) <= 0.045 + 1e-9);
  }
});

test('computeDrumFloatKinematics bounds altitude and scales shadow inversely with height', () => {
  const low = computeDrumFloatKinematics((3 * Math.PI) / (2 * 1.45), 0.86, 0.068);
  const high = computeDrumFloatKinematics(Math.PI / (2 * 1.45), 0.86, 0.068);
  assert.ok(high.y > low.y);
  assert.ok(Math.abs(high.y - 0.928) < 1e-4);
  assert.ok(Math.abs(low.y - 0.792) < 1e-4);
  assert.ok(high.shadowScale < low.shadowScale);
  assert.ok(high.shadowOpacity < low.shadowOpacity);
});
