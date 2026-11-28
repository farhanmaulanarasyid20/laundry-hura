import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCapacityPlanning,
  calculateCostVariances,
  calculateDemandForecast,
  calculateInventoryMetrics,
  calculateMMCQueue,
  calculateOrderTotal,
  calculateParetoServices,
  calculateProfitAndBep,
  scheduleProduction,
} from './industrialMath';
import { createSeedState } from '../data/seedData';

test('calculateOrderTotal computes base price plus optional delivery fee', () => {
  assert.equal(calculateOrderTotal(8000, 5, false, 10000), 40000);
  assert.equal(calculateOrderTotal(8000, 5, true, 10000), 50000);
  assert.equal(calculateOrderTotal(8000, -2, true, 10000), 10000);
});

test('calculateProfitAndBep derives gross profit, net profit, and positive BEP', () => {
  const seed = createSeedState();
  const summary = calculateProfitAndBep(seed.orders, seed.services, seed.costs);
  assert.ok(summary.revenue > 0);
  assert.equal(Math.round(summary.grossProfit), Math.round(summary.revenue - summary.totalHpp));
  assert.equal(
    Math.round(summary.netProfit),
    Math.round(summary.grossProfit - summary.fixedOperationalCost)
  );
  assert.ok(summary.bepUnits > 0);
  assert.ok(summary.bepRupiah > 0);
});

test('calculateInventoryMetrics computes EOQ, Safety Stock, and ROP accurately', () => {
  const seed = createSeedState();
  const rows = calculateInventoryMetrics(seed.materials, 1.65);
  assert.ok(rows.length >= 5);
  for (const row of rows) {
    assert.ok(row.eoq > 0);
    assert.ok(row.reorderPoint >= row.safetyStock);
  }
  const lowStockRow = rows.find((r) => r.needsReorder);
  assert.ok(lowStockRow, 'At least one seeded material should trigger low-stock alert');
});

test('calculateCapacityPlanning flags dryer overload when utilization > 90%', () => {
  const seed = createSeedState();
  const caps = calculateCapacityPlanning(seed.capacity);
  const dryer = caps.find((c) => c.station === 'Mesin Pengering');
  assert.ok(dryer);
  assert.ok(dryer.utilizationPct > 90);
  assert.equal(dryer.status, 'Overload');
});

test('calculateMMCQueue produces stable wait times when lambda < c * mu', () => {
  const stable = calculateMMCQueue(3, 1.5, 4);
  assert.equal(stable.stable, true);
  assert.ok(stable.rho < 1);
  assert.ok(stable.wqMinutes >= 0);

  const unstable = calculateMMCQueue(8, 1.5, 2);
  assert.equal(unstable.stable, false);
  assert.ok(unstable.recommendedServers > 2);
});

test('calculateDemandForecast computes MA and Exponential Smoothing forecasts', () => {
  const seed = createSeedState();
  const forecast = calculateDemandForecast(seed.weeklyHistory, 3, 0.35);
  assert.equal(forecast.actual.length, seed.weeklyHistory.length);
  assert.equal(forecast.movingAverage[0], null);
  assert.ok(forecast.nextWeekMA > 0);
  assert.ok(forecast.nextWeekES > 0);
});

test('calculateParetoServices sorts revenue descending and classifies A/B/C', () => {
  const seed = createSeedState();
  const pareto = calculateParetoServices(seed.orders, seed.services);
  assert.equal(pareto.length, seed.services.length);
  assert.ok(pareto[0].revenue >= pareto[1].revenue);
  assert.equal(pareto[0].classification, 'A');
});

test('scheduleProduction orders jobs properly under SPT and EDD', () => {
  const seed = createSeedState();
  const spt = scheduleProduction(seed.orders, seed.services, 'SPT');
  for (let i = 1; i < spt.jobs.length; i += 1) {
    assert.ok(spt.jobs[i].processingHours >= spt.jobs[i - 1].processingHours);
  }
  const edd = scheduleProduction(seed.orders, seed.services, 'EDD');
  for (let i = 1; i < edd.jobs.length; i += 1) {
    assert.ok(edd.jobs[i].dueInHours >= edd.jobs[i - 1].dueInHours);
  }
});

test('calculateCostVariances computes favorable and unfavorable flags', () => {
  const seed = createSeedState();
  const variances = calculateCostVariances(seed.costs);
  assert.equal(variances.length, 3);
  const utility = variances.find((v) => v.category.includes('Utilitas'));
  assert.ok(utility);
  assert.equal(utility.favorable, false);
});
