import React, { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import type { AppState } from '../types/laundry';
import {
  calculateCapacityPlanning,
  calculateCostVariances,
  calculateDemandForecast,
  calculateInventoryMetrics,
  calculateMMCQueue,
  calculateParetoServices,
  calculatePerformanceMetrics,
  calculateQualityControlChart,
  formatRupiah,
  scheduleProduction,
  type SchedulingRule,
} from '../utils/industrialMath';
import { ChartCanvas } from './ChartCanvas';

type IESection =
  | 'semua'
  | 'persediaan'
  | 'kapasitas'
  | 'antrian'
  | 'peramalan'
  | 'pareto'
  | 'kinerja'
  | 'kualitas'
  | 'biaya'
  | 'penjadwalan'
  | 'kpi';

export function OwnerIETab({
  state,
  darkMode,
  onUpdateCapacity,
}: {
  state: AppState;
  darkMode: boolean;
  onUpdateCapacity: (patch: Partial<AppState['capacity']>) => void;
}) {
  const [ieFilter, setIeFilter] = useState<IESection>('semua');
  const [maWindow, setMaWindow] = useState(3);
  const [alpha, setAlpha] = useState(0.35);
  const [schedulingRule, setSchedulingRule] = useState<SchedulingRule>('EDD');

  const inventory = useMemo(
    () => calculateInventoryMetrics(state.materials, state.settings.serviceLevelZ),
    [state.materials, state.settings.serviceLevelZ]
  );
  const capacities = useMemo(() => calculateCapacityPlanning(state.capacity), [state.capacity]);
  const queue = useMemo(
    () =>
      calculateMMCQueue(
        state.capacity.arrivalRatePerHour,
        state.capacity.serviceRatePerMachinePerHour,
        state.capacity.washerCount
      ),
    [state.capacity]
  );
  const forecast = useMemo(
    () => calculateDemandForecast(state.weeklyHistory, maWindow, alpha),
    [state.weeklyHistory, maWindow, alpha]
  );
  const pareto = useMemo(
    () => calculateParetoServices(state.orders, state.services),
    [state.orders, state.services]
  );
  const performance = useMemo(
    () => calculatePerformanceMetrics(state.orders, state.capacity),
    [state.orders, state.capacity]
  );
  const qcChart = useMemo(
    () => calculateQualityControlChart(state.weeklyHistory),
    [state.weeklyHistory]
  );
  const costVariances = useMemo(() => calculateCostVariances(state.costs), [state.costs]);
  const schedule = useMemo(
    () => scheduleProduction(state.orders, state.services, schedulingRule),
    [state.orders, state.services, schedulingRule]
  );

  // Chart configs
  const capacityChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: capacities.map((c) => c.station),
        datasets: [
          {
            label: 'Kapasitas (kg/hari)',
            data: capacities.map((c) => c.capacityKgPerDay),
            backgroundColor: 'rgba(14, 165, 233, 0.25)',
            borderColor: '#0284C7',
            borderWidth: 2,
            borderRadius: 8,
          },
          {
            label: 'Permintaan Aktual (kg/hari)',
            data: capacities.map((c) => c.demandKgPerDay),
            backgroundColor: capacities.map((c) =>
              c.utilizationPct > 90
                ? '#EC4899'
                : c.utilizationPct >= 75
                  ? '#F59E0B'
                  : '#0EA5E9'
            ),
            borderRadius: 8,
          },
        ],
      },
      options: { plugins: { legend: { position: 'bottom' } } },
    }),
    [capacities]
  );

  const forecastChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'line',
      data: {
        labels: [...forecast.labels, 'Prediksi +1'],
        datasets: [
          {
            label: 'Permintaan Aktual (Pesanan)',
            data: [...forecast.actual, null],
            borderColor: '#0284C7',
            backgroundColor: '#0284C7',
            tension: 0.3,
          },
          {
            label: `Moving Average (MA-${maWindow})`,
            data: [...forecast.movingAverage, forecast.nextWeekMA],
            borderColor: '#F59E0B',
            borderDash: [5, 5],
            tension: 0.3,
          },
          {
            label: `Exponential Smoothing (α=${alpha})`,
            data: [...forecast.exponentialSmoothing, forecast.nextWeekES],
            borderColor: '#EC4899',
            tension: 0.3,
          },
        ],
      },
      options: { plugins: { legend: { position: 'bottom' } } },
    }),
    [forecast, maWindow, alpha]
  );

  const paretoChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: pareto.map((p) => p.serviceName),
        datasets: [
          {
            label: 'Omzet (Rp)',
            data: pareto.map((p) => p.revenue),
            backgroundColor: pareto.map((p) =>
              p.classification === 'A'
                ? '#0EA5E9'
                : p.classification === 'B'
                  ? '#FACC15'
                  : '#94A3B8'
            ),
            borderRadius: 8,
            yAxisID: 'y',
          },
          {
            type: 'line',
            label: 'Kumulatif (%)',
            data: pareto.map((p) => p.cumulativePct),
            borderColor: '#EC4899',
            backgroundColor: '#EC4899',
            yAxisID: 'y1',
            tension: 0.25,
          } as never,
        ],
      },
      options: {
        plugins: { legend: { position: 'bottom' } },
        scales: {
          y: { position: 'left' },
          y1: { position: 'right', min: 0, max: 105, grid: { drawOnChartArea: false } },
        },
      },
    }),
    [pareto]
  );

  const qcChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'line',
      data: {
        labels: qcChart.points.map((p) => p.label),
        datasets: [
          {
            label: 'Tingkat Cacat / Rework (%)',
            data: qcChart.points.map((p) => p.defectRate),
            borderColor: '#0284C7',
            backgroundColor: '#0284C7',
            tension: 0.2,
          },
          {
            label: `CL (${qcChart.pBar}%)`,
            data: qcChart.points.map(() => qcChart.pBar),
            borderColor: '#10B981',
            borderDash: [4, 4],
            pointRadius: 0,
          },
          {
            label: `UCL (${qcChart.ucl}%)`,
            data: qcChart.points.map(() => qcChart.ucl),
            borderColor: '#E11D48',
            borderDash: [6, 4],
            pointRadius: 0,
          },
        ],
      },
      options: { plugins: { legend: { position: 'bottom' } } },
    }),
    [qcChart]
  );

  const show = (sec: IESection) => ieFilter === 'semua' || ieFilter === sec;

  const kpiRows = [
    {
      name: 'OEE Mesin Keseluruhan',
      value: `${performance.oeePct}%`,
      target: '>= 80%',
      tone: performance.oeePct >= 80 ? 'Hijau' : performance.oeePct >= 70 ? 'Kuning' : 'Merah',
    },
    {
      name: 'Tingkat Keterlambatan',
      value: `${performance.lateOrderRatePct}%`,
      target: '<= 10%',
      tone:
        performance.lateOrderRatePct <= 10
          ? 'Hijau'
          : performance.lateOrderRatePct <= 20
            ? 'Kuning'
            : 'Merah',
    },
    {
      name: 'Utilisasi Mesin Pengering',
      value: `${capacities[1]?.utilizationPct ?? 0}%`,
      target: '65% - 85%',
      tone:
        (capacities[1]?.utilizationPct ?? 0) <= 85
          ? 'Hijau'
          : (capacities[1]?.utilizationPct ?? 0) <= 90
            ? 'Kuning'
            : 'Merah',
    },
    {
      name: 'Tingkat Komplain Pelanggan',
      value: `${performance.complaintRatePct}%`,
      target: '<= 3%',
      tone:
        performance.complaintRatePct <= 3
          ? 'Hijau'
          : performance.complaintRatePct <= 7
            ? 'Kuning'
            : 'Merah',
    },
    {
      name: 'Stok Aman di Atas ROP',
      value: `${inventory.filter((i) => !i.needsReorder).length}/${inventory.length} bahan`,
      target: '100% aman',
      tone:
        inventory.every((i) => !i.needsReorder)
          ? 'Hijau'
          : inventory.filter((i) => i.needsReorder).length <= 2
            ? 'Kuning'
            : 'Merah',
    },
  ];

  const sectionTabs: { id: IESection; label: string }[] = [
    { id: 'semua', label: 'Semua 10 Modul' },
    { id: 'kpi', label: 'KPI' },
    { id: 'persediaan', label: 'EOQ & ROP' },
    { id: 'kapasitas', label: 'Kapasitas' },
    { id: 'antrian', label: 'Antrian M/M/c' },
    { id: 'peramalan', label: 'Peramalan' },
    { id: 'pareto', label: 'Pareto 80/20' },
    { id: 'kinerja', label: 'OEE & Lead Time' },
    { id: 'kualitas', label: 'Kontrol Kualitas' },
    { id: 'biaya', label: 'Varians Biaya' },
    { id: 'penjadwalan', label: 'Penjadwalan' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Manajemen Operasional — Penerapan Teknik Industri
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Seluruh model dilengkapi rumus matematis eksplisit dan hasil perhitungan langsung dari
            data operasional.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
        {sectionTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setIeFilter(tab.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              ieFilter === tab.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 10. KPI Dashboard Hijau/Kuning/Merah */}
      {show('kpi') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            KPI Operasional (Indikator Hijau / Kuning / Merah)
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {kpiRows.map((k) => {
              const badgeStyle =
                k.tone === 'Hijau'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : k.tone === 'Kuning'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300';
              return (
                <div key={k.name} className={`rounded-2xl border p-4 ${badgeStyle}`}>
                  <p className="text-xs font-semibold">{k.name}</p>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold">{k.value}</p>
                  <p className="mt-1 text-xs">
                    Target: {k.target} · Status: <strong>{k.tone}</strong>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 1. Manajemen Persediaan (EOQ, Safety Stock, ROP) */}
      {show('persediaan') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                01. Manajemen Persediaan (EOQ, Safety Stock & Reorder Point)
              </h3>
              <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
                Rumus: EOQ = √((2 × D × S) / H) · SS = Z × σd × √LT (Z = {state.settings.serviceLevelZ}) · ROP = (d̄ × LT) + SS
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-3 font-semibold">Bahan Baku</th>
                  <th className="px-3 py-3 text-right font-semibold">Stok</th>
                  <th className="px-3 py-3 text-right font-semibold">Kebutuhan/Thn (D)</th>
                  <th className="px-3 py-3 text-right font-semibold">EOQ Optimal</th>
                  <th className="px-3 py-3 text-right font-semibold">Safety Stock</th>
                  <th className="px-3 py-3 text-right font-semibold">ROP</th>
                  <th className="px-3 py-3 text-right font-semibold">Estimasi Habis</th>
                  <th className="py-3 pl-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inventory.map((row) => (
                  <tr key={row.materialId}>
                    <td className="py-3 pr-3 font-semibold">{row.name}</td>
                    <td className="font-mono-num px-3 py-3 text-right">
                      {row.stock} {row.unit}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right">{row.annualDemand}</td>
                    <td className="font-mono-num px-3 py-3 text-right font-bold text-sky-600 dark:text-sky-400">
                      {row.eoq} {row.unit}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right">{row.safetyStock}</td>
                    <td className="font-mono-num px-3 py-3 text-right">{row.reorderPoint}</td>
                    <td className="font-mono-num px-3 py-3 text-right">{row.daysUntilStockout} hari</td>
                    <td className="py-3 pl-4">
                      <span
                        className={`font-semibold ${
                          row.needsReorder
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {row.needsReorder ? 'Pesan Ulang (Menipis)' : 'Aman'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Perencanaan Kapasitas */}
      {show('kapasitas') && (
        <div className="grid grid-cols-1 gap-6 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4 lg:col-span-6">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                02. Perencanaan Kapasitas & Utilisasi Mesin
              </h3>
              <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
                Rumus: Utilisasi (%) = (Permintaan Harian / (Jumlah Mesin × Kapasitas per Mesin)) × 100
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div>
                <label htmlFor="cap-washer" className="block font-semibold">
                  Jml Mesin Cuci
                </label>
                <input
                  id="cap-washer"
                  type="number"
                  min="1"
                  value={state.capacity.washerCount}
                  onChange={(e) =>
                    onUpdateCapacity({ washerCount: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="cap-dryer" className="block font-semibold">
                  Jml Pengering
                </label>
                <input
                  id="cap-dryer"
                  type="number"
                  min="1"
                  value={state.capacity.dryerCount}
                  onChange={(e) =>
                    onUpdateCapacity({ dryerCount: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="cap-iron" className="block font-semibold">
                  Stasiun Setrika
                </label>
                <input
                  id="cap-iron"
                  type="number"
                  min="1"
                  value={state.capacity.ironStationCount}
                  onChange={(e) =>
                    onUpdateCapacity({
                      ironStationCount: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {capacities.map((c) => (
                <div
                  key={c.station}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">{c.station}</p>
                    <p className="font-mono-num text-xs text-slate-500">
                      {c.demandKgPerDay} kg / {c.capacityKgPerDay} kg kapasitas ({c.machines} unit)
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono-num text-base font-bold">{c.utilizationPct}%</span>
                    <p
                      className={`text-xs font-semibold ${
                        c.status === 'Overload'
                          ? 'text-rose-600 dark:text-rose-400'
                          : c.status === 'Waspada'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {c.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <ChartCanvas
              config={capacityChartConfig}
              heightClass="h-72"
              darkMode={darkMode}
              testId="chart-capacity"
            />
          </div>
        </div>
      )}

      {/* 3. Analisis Antrian (Model M/M/c) */}
      {show('antrian') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            03. Analisis Antrian Model M/M/c (Multi-Server Laundry)
          </h3>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rumus: ρ = λ / (c × μ) · Lq = [P₀(λ/μ)ᶜρ] / [c!(1 - ρ)²] · Wq = Lq / λ · Ws = Wq + 1/μ
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mmc-lambda" className="block text-xs font-semibold">
                Laju Kedatangan λ (pesanan/jam)
              </label>
              <input
                id="mmc-lambda"
                type="number"
                step="0.1"
                min="0.2"
                value={state.capacity.arrivalRatePerHour}
                onChange={(e) =>
                  onUpdateCapacity({
                    arrivalRatePerHour: Math.max(0.2, Number(e.target.value) || 0.2),
                  })
                }
                className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="mmc-mu" className="block text-xs font-semibold">
                Laju Layanan μ (pesanan/jam/mesin)
              </label>
              <input
                id="mmc-mu"
                type="number"
                step="0.05"
                min="0.2"
                value={state.capacity.serviceRatePerMachinePerHour}
                onChange={(e) =>
                  onUpdateCapacity({
                    serviceRatePerMachinePerHour: Math.max(0.2, Number(e.target.value) || 0.2),
                  })
                }
                className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="mmc-c" className="block text-xs font-semibold">
                Jumlah Mesin Aktif (c)
              </label>
              <input
                id="mmc-c"
                type="number"
                min="1"
                value={state.capacity.washerCount}
                onChange={(e) =>
                  onUpdateCapacity({ washerCount: Math.max(1, Number(e.target.value) || 1) })
                }
                className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs text-slate-500">Utilisasi (ρ)</p>
              <p className="font-mono-num mt-1 text-xl font-bold">
                {(queue.rho * 100).toFixed(1)}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs text-slate-500">Panjang Antrian (Lq)</p>
              <p className="font-mono-num mt-1 text-xl font-bold">
                {queue.stable ? `${queue.lq} order` : 'Tak Terhingga'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs text-slate-500">Waktu Tunggu (Wq)</p>
              <p className="font-mono-num mt-1 text-xl font-bold text-sky-600 dark:text-sky-400">
                {queue.stable ? `${queue.wqMinutes} mnt` : 'Overload'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="text-xs text-slate-500">Total di Sistem (Ws)</p>
              <p className="font-mono-num mt-1 text-xl font-bold">
                {queue.stable ? `${queue.wsMinutes} mnt` : 'Overload'}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5 dark:border-sky-900 dark:bg-sky-950/50">
              <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                Server Optimal (c*)
              </p>
              <p className="font-mono-num mt-1 text-xl font-bold text-sky-700 dark:text-sky-300">
                {queue.recommendedServers} unit
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4. Peramalan Permintaan */}
      {show('peramalan') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                04. Peramalan Permintaan (Moving Average & Exponential Smoothing)
              </h3>
              <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
                Rumus: MA(k) = Σ Aₜ₋ᵢ / k · ES: Fₜ = α·Aₜ₋₁ + (1 - α)·Fₜ₋₁ (MAD = {forecast.madES})
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-semibold">
                Window MA:
                <select
                  value={maWindow}
                  onChange={(e) => setMaWindow(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value={2}>2 Minggu</option>
                  <option value={3}>3 Minggu</option>
                  <option value={4}>4 Minggu</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 font-semibold">
                Alpha (α):
                <select
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value={0.2}>0.20</option>
                  <option value={0.35}>0.35</option>
                  <option value={0.5}>0.50</option>
                  <option value={0.7}>0.70</option>
                </select>
              </label>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <span className="text-slate-500">Prediksi Minggu Depan (MA-{maWindow}):</span>
              <strong className="font-mono-num ml-2 text-lg text-amber-600 dark:text-amber-400">
                {forecast.nextWeekMA} pesanan
              </strong>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <span className="text-slate-500">Prediksi Minggu Depan (ES α={alpha}):</span>
              <strong className="font-mono-num ml-2 text-lg text-pink-600 dark:text-pink-400">
                {forecast.nextWeekES} pesanan
              </strong>
            </div>
          </div>

          <div className="mt-5">
            <ChartCanvas
              config={forecastChartConfig}
              heightClass="h-64"
              darkMode={darkMode}
              testId="chart-forecast"
            />
          </div>
        </div>
      )}

      {/* 5. Analisis Pareto (Aturan 80/20) */}
      {show('pareto') && (
        <div className="grid grid-cols-1 gap-6 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          <div className="lg:col-span-7">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              05. Analisis Pareto Layanan Paling Menguntungkan (80/20)
            </h3>
            <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
              Rumus: % Kumulatif = Σ(Omzet Layananᵢ / Total Omzet) × 100 · Kelas A (≤80%), B (80-95%), C (&gt;95%)
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">Layanan</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Omzet</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Porsi</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Kumulatif</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pareto.map((p) => (
                    <tr key={p.serviceId}>
                      <td className="py-2.5 pr-3 font-medium">{p.serviceName}</td>
                      <td className="font-mono-num px-3 py-2.5 text-right">{formatRupiah(p.revenue)}</td>
                      <td className="font-mono-num px-3 py-2.5 text-right">{p.sharePct}%</td>
                      <td className="font-mono-num px-3 py-2.5 text-right">{p.cumulativePct}%</td>
                      <td className="py-2.5 pl-3 text-right font-bold">{p.classification}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5">
            <ChartCanvas
              config={paretoChartConfig}
              heightClass="h-72"
              darkMode={darkMode}
              testId="chart-pareto"
            />
          </div>
        </div>
      )}

      {/* 6. Pengukuran Kinerja (OEE, Lead Time, Produktivitas, Keterlambatan) */}
      {show('kinerja') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            06. Pengukuran Kinerja Operasional (OEE & Produktivitas)
          </h3>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rumus: OEE = Availability ({performance.availabilityPct}%) × Performance ({performance.performancePct}%) × Quality ({performance.qualityPct}%) = {performance.oeePct}%
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs text-slate-500">Lead Time Rata-rata</p>
              <p className="font-mono-num mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400">
                {performance.avgLeadTimeHours} jam
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs text-slate-500">OEE Mesin</p>
              <p className="font-mono-num mt-1 text-2xl font-bold">{performance.oeePct}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs text-slate-500">Produktivitas Tenaga Kerja</p>
              <p className="font-mono-num mt-1 text-2xl font-bold">
                {performance.laborProductivityKgPerHour} unit/jam
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs text-slate-500">Tingkat Keterlambatan</p>
              <p className="font-mono-num mt-1 text-2xl font-bold text-rose-600 dark:text-rose-400">
                {performance.lateOrderRatePct}%
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 7. Pengendalian Kualitas (p-Control Chart) */}
      {show('kualitas') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            07. Pengendalian Kualitas (Komplain, Rework & p-Control Chart)
          </h3>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rumus: CL = p̄ ({qcChart.pBar}%) · UCL = p̄ + 3√(p̄(1-p̄)/n) = {qcChart.ucl}% · LCL = {qcChart.lcl}%
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              Persentase Komplain:{' '}
              <strong className="font-mono-num text-base">{performance.complaintRatePct}%</strong>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              Persentase Cuci Ulang (Rework):{' '}
              <strong className="font-mono-num text-base">{performance.reworkRatePct}%</strong>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              Titik Di Luar Batas Kendali:{' '}
              <strong className="font-mono-num text-base text-emerald-600 dark:text-emerald-400">
                {qcChart.points.filter((p) => p.outOfControl).length} minggu
              </strong>
            </div>
          </div>
          <div className="mt-5">
            <ChartCanvas
              config={qcChartConfig}
              heightClass="h-64"
              darkMode={darkMode}
              testId="chart-qc"
            />
          </div>
        </div>
      )}

      {/* 8. Analisis Biaya Aktual vs Standar */}
      {show('biaya') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            08. Analisis Biaya (Biaya Aktual vs Standar & Varians)
          </h3>
          <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rumus: Varians Biaya = Biaya Aktual − Biaya Standar (Negatif = Hemat/Favorable, Positif = Boros/Unfavorable)
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-3 font-semibold">Komponen Biaya</th>
                  <th className="px-3 py-3 text-right font-semibold">Biaya Standar</th>
                  <th className="px-3 py-3 text-right font-semibold">Biaya Aktual</th>
                  <th className="px-3 py-3 text-right font-semibold">Varians</th>
                  <th className="py-3 pl-4 font-semibold">Evaluasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {costVariances.map((v) => (
                  <tr key={v.category}>
                    <td className="py-3 pr-3 font-semibold">{v.category}</td>
                    <td className="font-mono-num px-3 py-3 text-right">
                      {formatRupiah(v.standardCost)}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right">
                      {formatRupiah(v.actualCost)}
                    </td>
                    <td
                      className={`font-mono-num px-3 py-3 text-right font-bold ${
                        v.favorable
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {v.variance > 0 ? '+' : ''}
                      {formatRupiah(v.variance)} ({v.variancePct > 0 ? '+' : ''}
                      {v.variancePct}%)
                    </td>
                    <td className="py-3 pl-4 font-medium">
                      {v.favorable ? 'Hemat (Favorable)' : 'Melebihi Standar (Unfavorable)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 9. Penjadwalan Produksi (FCFS / SPT / EDD) */}
      {show('penjadwalan') && (
        <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                09. Penjadwalan Produksi Pesanan Aktif (FCFS / SPT / EDD)
              </h3>
              <p className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
                Rata-rata Flow Time: {schedule.avgFlowTimeHours} jam · Rata-rata Tardiness:{' '}
                {schedule.avgTardinessHours} jam
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['FCFS', 'SPT', 'EDD'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSchedulingRule(r)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    schedulingRule === r
                      ? 'bg-white text-sky-700 shadow-sm dark:bg-slate-900 dark:text-sky-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-3 font-semibold">Urutan</th>
                  <th className="px-3 py-3 font-semibold">Invoice</th>
                  <th className="px-3 py-3 font-semibold">Pelanggan & Layanan</th>
                  <th className="px-3 py-3 text-right font-semibold">Waktu Proses</th>
                  <th className="px-3 py-3 text-right font-semibold">Selesai Kumulatif</th>
                  <th className="py-3 pl-3 text-right font-semibold">Keterlambatan (Tardiness)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {schedule.jobs.map((job, idx) => (
                  <tr key={job.orderId}>
                    <td className="font-mono-num py-3 pr-3 font-bold text-sky-600 dark:text-sky-400">
                      #{idx + 1}
                    </td>
                    <td className="font-mono-num px-3 py-3 font-semibold">{job.invoiceNumber}</td>
                    <td className="px-3 py-3">
                      {job.customerName} · {job.serviceName}
                    </td>
                    <td className="font-mono-num px-3 py-3 text-right">{job.processingHours} jam</td>
                    <td className="font-mono-num px-3 py-3 text-right">{job.completionHour} jam</td>
                    <td
                      className={`font-mono-num py-3 pl-3 text-right font-semibold ${
                        job.tardinessHours > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {job.tardinessHours} jam
                    </td>
                  </tr>
                ))}
                {schedule.jobs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Tidak ada pesanan aktif dalam antrean produksi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
