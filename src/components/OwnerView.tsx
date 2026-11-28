import React, { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import {
  Sparkles,
  Users,
  Settings,
  Plus,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
} from 'lucide-react';
import type { AppState, Employee } from '../types/laundry';
import {
  calculateProfitAndBep,
  formatRupiah,
  generateRecommendations,
} from '../utils/industrialMath';
import { ChartCanvas } from './ChartCanvas';
import { OwnerIETab } from './OwnerIETab';

export type OwnerTab =
  | 'eksekutif'
  | 'keuntungan'
  | 'operasional'
  | 'rekomendasi'
  | 'karyawan'
  | 'pengaturan';

export function OwnerView({
  state,
  darkMode,
  activeTab,
  onUpdateCosts,
  onUpdateCapacity,
  onAddEmployee,
  onToggleEmployeeStatus,
  onChangeEmployeeShift,
  onUpdateSettings,
  onResetDemoData,
  isCloudSession,
  onSyncLocalToCloud,
  onNotify,
}: {
  state: AppState;
  darkMode: boolean;
  activeTab: OwnerTab;
  onUpdateCosts: (patch: Partial<AppState['costs']>) => void;
  onUpdateCapacity: (patch: Partial<AppState['capacity']>) => void;
  onAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  onToggleEmployeeStatus: (id: string) => void;
  onChangeEmployeeShift: (id: string, shift: Employee['shift']) => void;
  onUpdateSettings: (patch: Partial<AppState['settings']>) => void;
  onResetDemoData: () => void;
  isCloudSession: boolean;
  onSyncLocalToCloud: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const profit = useMemo(
    () => calculateProfitAndBep(state.orders, state.services, state.costs),
    [state.orders, state.services, state.costs]
  );

  const recommendations = useMemo(() => generateRecommendations(state), [state]);

  const customerCount = useMemo(
    () => state.users.filter((u) => u.role === 'pembeli').length,
    [state.users]
  );

  // Employee form state
  const [empName, setEmpName] = useState('');
  const [empPos, setEmpPos] = useState('Operator Cuci & Setrika');
  const [empShift, setEmpShift] = useState<Employee['shift']>('Pagi (07:00 - 15:00)');
  const [empDays, setEmpDays] = useState('Senin - Sabtu');
  const [empPhone, setEmpPhone] = useState('');
  const [empSalary, setEmpSalary] = useState('2700000');

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState(state.settings);
  useEffect(() => {
    setSettingsDraft(state.settings);
  }, [state.settings]);

  const trendChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'line',
      data: {
        labels: state.weeklyHistory.map((w) => w.weekLabel),
        datasets: [
          {
            label: 'Omzet Mingguan (Rp)',
            data: state.weeklyHistory.map((w) => w.revenue),
            borderColor: '#0284C7',
            backgroundColor: 'rgba(14, 165, 233, 0.14)',
            fill: true,
            tension: 0.35,
            yAxisID: 'y',
          },
          {
            label: 'Jumlah Pesanan',
            data: state.weeklyHistory.map((w) => w.ordersCount),
            borderColor: '#EC4899',
            backgroundColor: '#EC4899',
            tension: 0.35,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        plugins: { legend: { position: 'bottom' } },
        scales: {
          y: { position: 'left' },
          y1: { position: 'right', grid: { drawOnChartArea: false } },
        },
      },
    }),
    [state.weeklyHistory]
  );

  const handleEmployeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empPhone.trim()) {
      onNotify('error', 'Nama karyawan dan nomor telepon wajib diisi.');
      return;
    }
    const sal = Number(empSalary);
    if (!Number.isFinite(sal) || sal <= 0) {
      onNotify('error', 'Gaji bulanan harus berupa angka positif.');
      return;
    }
    onAddEmployee({
      name: empName.trim(),
      position: empPos.trim() || 'Operator Laundry',
      shift: empShift,
      workDays: empDays.trim() || 'Senin - Sabtu',
      phone: empPhone.trim(),
      monthlySalary: sal,
      status: 'Aktif',
    });
    setEmpName('');
    setEmpPhone('');
    onNotify('success', `Karyawan "${empName.trim()}" ditambahkan ke jadwal shift.`);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft.storeName.trim() || !settingsDraft.tagline.trim()) {
      onNotify('error', 'Nama toko dan tagline tidak boleh kosong.');
      return;
    }
    onUpdateSettings(settingsDraft);
    onNotify('success', 'Pengaturan sistem berhasil disimpan.');
  };

  return (
    <div className="space-y-6">
      {/* 1. Ringkasan Eksekutif */}
      {activeTab === 'eksekutif' && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Ringkasan Eksekutif Owner
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Gambaran menyeluruh kinerja finansial, volume pesanan, dan tren pertumbuhan mingguan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Omzet Pesanan
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-sky-600 dark:text-sky-400">
                {formatRupiah(profit.revenue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Rata-rata {formatRupiah(profit.avgPricePerOrder)}/order
              </p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Laba Bersih</p>
              <p
                className={`font-mono-num mt-2 text-2xl font-bold ${
                  profit.netProfit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatRupiah(profit.netProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Margin bersih {profit.netMarginPct.toFixed(1)}%
              </p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Jumlah Pesanan
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {state.orders.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {state.orders.filter((o) => o.status === 'Selesai').length} selesai ·{' '}
                {state.orders.filter((o) => o.status !== 'Selesai').length} aktif
              </p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pelanggan Terdaftar
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-pink-600 dark:text-pink-400">
                {customerCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {state.users.filter((u) => u.role === 'supplier').length} supplier aktif
              </p>
            </div>
          </div>

          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Grafik Tren Omzet & Volume Pesanan (8 Minggu Terakhir)
            </h3>
            <div className="mt-4">
              <ChartCanvas
                config={trendChartConfig}
                heightClass="h-72"
                darkMode={darkMode}
                testId="chart-executive-trend"
              />
            </div>
          </div>
        </section>
      )}

      {/* 2. Perhitungan Keuntungan & BEP */}
      {activeTab === 'keuntungan' && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Perhitungan Keuntungan & Break Even Point (BEP)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Ubah komponen biaya tetap dan biaya variabel untuk melihat simulasi laba & titik impas
              secara langsung.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Laporan Laba Rugi */}
            <div className="space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Struktur Laba Rugi & Titik Impas
              </h3>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between font-semibold">
                  <span>Pendapatan Kotor (Omzet {state.orders.length} pesanan)</span>
                  <span className="font-mono-num text-sky-600 dark:text-sky-400">
                    {formatRupiah(profit.revenue)}
                  </span>
                </div>

                <div className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Harga Pokok Penjualan (HPP / Biaya Variabel):
                </div>
                <div className="flex justify-between pl-3 text-slate-600 dark:text-slate-300">
                  <span>· Bahan Baku (Deterjen, Pewangi, Kemasan)</span>
                  <span className="font-mono-num">-{formatRupiah(profit.hppBahan)}</span>
                </div>
                <div className="flex justify-between pl-3 text-slate-600 dark:text-slate-300">
                  <span>· Tenaga Kerja Langsung</span>
                  <span className="font-mono-num">-{formatRupiah(profit.hppTenagaKerja)}</span>
                </div>
                <div className="flex justify-between pl-3 text-slate-600 dark:text-slate-300">
                  <span>· Listrik</span>
                  <span className="font-mono-num">-{formatRupiah(profit.hppListrik)}</span>
                </div>
                <div className="flex justify-between pl-3 text-slate-600 dark:text-slate-300">
                  <span>· Air</span>
                  <span className="font-mono-num">-{formatRupiah(profit.hppAir)}</span>
                </div>
                <div className="flex justify-between pl-3 text-slate-600 dark:text-slate-300">
                  <span>· Gas Pengering & Setrika Uap</span>
                  <span className="font-mono-num">-{formatRupiah(profit.hppGas)}</span>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-2.5 font-bold dark:border-slate-800">
                  <span>Laba Kotor (Pendapatan − HPP)</span>
                  <span className="font-mono-num">
                    {formatRupiah(profit.grossProfit)} ({profit.grossMarginPct.toFixed(1)}%)
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Biaya Operasional Tetap (Sewa, Gaji Tetap, Admin)</span>
                  <span className="font-mono-num">-{formatRupiah(profit.fixedOperationalCost)}</span>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold dark:border-slate-800">
                  <span>Laba Bersih</span>
                  <span
                    className={`font-mono-num ${
                      profit.netProfit >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatRupiah(profit.netProfit)} ({profit.netMarginPct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/50">
                  <p className="text-xs font-semibold text-sky-900 dark:text-sky-300">
                    BEP (Unit Pesanan)
                  </p>
                  <p className="font-mono-num mt-1 text-2xl font-bold text-sky-700 dark:text-sky-300">
                    {profit.bepUnits} pesanan
                  </p>
                  <p className="font-mono-num mt-1 text-[11px] text-sky-800/80 dark:text-sky-300/80">
                    Rumus: Biaya Tetap / (Harga Rata² − Var Rata²)
                  </p>
                </div>

                <div className="rounded-2xl border border-pink-200 bg-pink-50 p-4 dark:border-pink-900 dark:bg-pink-950/50">
                  <p className="text-xs font-semibold text-pink-900 dark:text-pink-300">
                    BEP (Rupiah)
                  </p>
                  <p className="font-mono-num mt-1 text-2xl font-bold text-pink-700 dark:text-pink-300">
                    {formatRupiah(profit.bepRupiah)}
                  </p>
                  <p className="font-mono-num mt-1 text-[11px] text-pink-800/80 dark:text-pink-300/80">
                    Rumus: Biaya Tetap / Rasio Margin Kontribusi
                  </p>
                </div>
              </div>
            </div>

            {/* Input Biaya Tetap & Variabel */}
            <div className="space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Input Biaya Tetap & Variabel
              </h3>

              <div className="space-y-3 text-sm">
                <p className="text-xs font-bold text-slate-500">BIAYA TETAP OPERASIONAL (Rp)</p>
                <div>
                  <label htmlFor="cost-rent" className="block text-xs font-semibold">
                    Sewa Tempat
                  </label>
                  <input
                    id="cost-rent"
                    type="number"
                    step="10000"
                    value={state.costs.fixedRentPerMonth}
                    onChange={(e) =>
                      onUpdateCosts({ fixedRentPerMonth: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cost-sal" className="block text-xs font-semibold">
                    Gaji Tetap & Pengawas
                  </label>
                  <input
                    id="cost-sal"
                    type="number"
                    step="10000"
                    value={state.costs.fixedSalariesPerMonth}
                    onChange={(e) =>
                      onUpdateCosts({
                        fixedSalariesPerMonth: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cost-adm" className="block text-xs font-semibold">
                    Admin & Promosi
                  </label>
                  <input
                    id="cost-adm"
                    type="number"
                    step="10000"
                    value={state.costs.fixedMarketingAdminPerMonth}
                    onChange={(e) =>
                      onUpdateCosts({
                        fixedMarketingAdminPerMonth: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <p className="pt-2 text-xs font-bold text-slate-500">
                  BIAYA VARIABEL PER PESANAN (Rp)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="var-labor" className="block text-xs font-semibold">
                      Tenaga Kerja
                    </label>
                    <input
                      id="var-labor"
                      type="number"
                      step="500"
                      value={state.costs.hppDirectLaborPerOrder}
                      onChange={(e) =>
                        onUpdateCosts({
                          hppDirectLaborPerOrder: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="var-elec" className="block text-xs font-semibold">
                      Listrik
                    </label>
                    <input
                      id="var-elec"
                      type="number"
                      step="500"
                      value={state.costs.hppElectricityPerOrder}
                      onChange={(e) =>
                        onUpdateCosts({
                          hppElectricityPerOrder: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="var-water" className="block text-xs font-semibold">
                      Air
                    </label>
                    <input
                      id="var-water"
                      type="number"
                      step="500"
                      value={state.costs.hppWaterPerOrder}
                      onChange={(e) =>
                        onUpdateCosts({
                          hppWaterPerOrder: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="var-gas" className="block text-xs font-semibold">
                      Gas
                    </label>
                    <input
                      id="var-gas"
                      type="number"
                      step="500"
                      value={state.costs.hppGasPerOrder}
                      onChange={(e) =>
                        onUpdateCosts({
                          hppGasPerOrder: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Margin Keuntungan per Layanan */}
          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Margin Keuntungan per Layanan
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Layanan</th>
                    <th className="py-3 text-right font-semibold">Harga Jual</th>
                    <th className="py-3 text-right font-semibold">Biaya Bahan/Unit</th>
                    <th className="py-3 text-right font-semibold">Margin Kontribusi</th>
                    <th className="py-3 text-right font-semibold">Margin (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.services.map((svc) => {
                    const contrib = svc.price - svc.variableCostPerUnit;
                    const pct = svc.price > 0 ? (contrib / svc.price) * 100 : 0;
                    return (
                      <tr key={svc.id}>
                        <td className="py-3 font-semibold">{svc.name}</td>
                        <td className="font-mono-num py-3 text-right">
                          {formatRupiah(svc.price)} / {svc.unit}
                        </td>
                        <td className="font-mono-num py-3 text-right">
                          {formatRupiah(svc.variableCostPerUnit)}
                        </td>
                        <td className="font-mono-num py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(contrib)}
                        </td>
                        <td className="font-mono-num py-3 text-right font-bold">
                          {pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* 3. Manajemen Operasional (Teknik Industri) */}
      {activeTab === 'operasional' && (
        <OwnerIETab
          state={state}
          darkMode={darkMode}
          onUpdateCapacity={onUpdateCapacity}
        />
      )}

      {/* 4. Rekomendasi Otomatis Berbasis Data */}
      {activeTab === 'rekomendasi' && (
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <Sparkles className="h-6 w-6 text-amber-500" />
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Rekomendasi Otomatis Berbasis Data
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Dihasilkan secara real-time dari analisis stok bahan, kapasitas mesin, antrian M/M/c,
                varians biaya, dan Pareto layanan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {recommendations.map((rec) => {
              const cardStyle =
                rec.severity === 'kritis'
                  ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30'
                  : rec.severity === 'perhatian'
                    ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
                    : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30';

              return (
                <div key={rec.id} className={`rounded-3xl border p-5 ${cardStyle}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      {rec.area}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold capitalize">
                      {rec.severity === 'optimal' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <AlertTriangle
                          className={`h-4 w-4 ${
                            rec.severity === 'kritis'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        />
                      )}
                      {rec.severity}
                    </span>
                  </div>
                  <h3 className="font-display mt-2 text-lg font-bold text-slate-900 dark:text-white">
                    {rec.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{rec.detail}</p>
                  <p className="mt-3 border-t border-slate-200/70 pt-2.5 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
                    Saran Tindakan: {rec.action}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Manajemen Karyawan & Jadwal Shift */}
      {activeTab === 'karyawan' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5">
              <Users className="h-6 w-6 text-sky-600 dark:text-sky-400" />
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Manajemen Karyawan & Jadwal Shift
              </h2>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Nama</th>
                    <th className="py-3 font-semibold">Posisi</th>
                    <th className="py-3 font-semibold">Jadwal Shift</th>
                    <th className="py-3 text-right font-semibold">Gaji/Bln</th>
                    <th className="py-3 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="py-3 font-semibold">
                        {emp.name}
                        <p className="font-mono-num text-xs font-normal text-slate-500">
                          {emp.phone}
                        </p>
                      </td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">
                        {emp.position}
                        <p className="text-xs text-slate-400">{emp.workDays}</p>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Shift ${emp.name}`}
                          value={emp.shift}
                          onChange={(e) =>
                            onChangeEmployeeShift(emp.id, e.target.value as Employee['shift'])
                          }
                          className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="Pagi (07:00 - 15:00)">Pagi (07:00 - 15:00)</option>
                          <option value="Siang (13:00 - 21:00)">Siang (13:00 - 21:00)</option>
                          <option value="Full Shift (08:00 - 17:00)">Full Shift (08:00 - 17:00)</option>
                        </select>
                      </td>
                      <td className="font-mono-num py-3 text-right font-medium">
                        {formatRupiah(emp.monthlySalary)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onToggleEmployeeStatus(emp.id)}
                          className={`rounded-xl px-3 py-1 text-xs font-semibold ${
                            emp.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {emp.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={handleEmployeeSubmit}
            className="h-fit space-y-3.5 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display flex items-center gap-2 text-lg font-bold">
              <Plus className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Tambah Karyawan
            </h3>
            <div>
              <label htmlFor="emp-name" className="block text-xs font-semibold">
                Nama Karyawan
              </label>
              <input
                id="emp-name"
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="emp-pos" className="block text-xs font-semibold">
                Posisi / Tugas
              </label>
              <input
                id="emp-pos"
                type="text"
                value={empPos}
                onChange={(e) => setEmpPos(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="emp-shift" className="block text-xs font-semibold">
                Shift Kerja
              </label>
              <select
                id="emp-shift"
                value={empShift}
                onChange={(e) => setEmpShift(e.target.value as Employee['shift'])}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Pagi (07:00 - 15:00)">Pagi (07:00 - 15:00)</option>
                <option value="Siang (13:00 - 21:00)">Siang (13:00 - 21:00)</option>
                <option value="Full Shift (08:00 - 17:00)">Full Shift (08:00 - 17:00)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="emp-days" className="block text-xs font-semibold">
                  Hari Kerja
                </label>
                <input
                  id="emp-days"
                  type="text"
                  value={empDays}
                  onChange={(e) => setEmpDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="emp-sal" className="block text-xs font-semibold">
                  Gaji (Rp)
                </label>
                <input
                  id="emp-sal"
                  type="number"
                  value={empSalary}
                  onChange={(e) => setEmpSalary(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label htmlFor="emp-phone" className="block text-xs font-semibold">
                No. HP
              </label>
              <input
                id="emp-phone"
                type="text"
                value={empPhone}
                onChange={(e) => setEmpPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-700"
            >
              Simpan Karyawan
            </button>
          </form>
        </section>
      )}

      {/* 6. Pengaturan Sistem */}
      {activeTab === 'pengaturan' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2.5">
              <Settings className="h-6 w-6 text-sky-600 dark:text-sky-400" />
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Pengaturan Sistem & Toko
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold">
                  Nama Usaha
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={settingsDraft.storeName}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, storeName: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="set-tag" className="block text-xs font-semibold">
                  Tagline
                </label>
                <input
                  id="set-tag"
                  type="text"
                  value={settingsDraft.tagline}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, tagline: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-addr" className="block text-xs font-semibold">
                Alamat Toko
              </label>
              <input
                id="set-addr"
                type="text"
                value={settingsDraft.address}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, address: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="set-phone" className="block text-xs font-semibold">
                  Telepon
                </label>
                <input
                  id="set-phone"
                  type="text"
                  value={settingsDraft.phone}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, phone: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="set-deliv" className="block text-xs font-semibold">
                  Ongkos Antar-Jemput (Rp)
                </label>
                <input
                  id="set-deliv"
                  type="number"
                  value={settingsDraft.deliveryFee}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      deliveryFee: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="set-z" className="block text-xs font-semibold">
                  Service Level Z (Safety Stock)
                </label>
                <select
                  id="set-z"
                  value={settingsDraft.serviceLevelZ}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      serviceLevelZ: Number(e.target.value),
                    })
                  }
                  className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value={1.28}>90% (Z = 1.28)</option>
                  <option value={1.65}>95% (Z = 1.65)</option>
                  <option value={2.33}>99% (Z = 2.33)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="rounded-2xl bg-sky-600 px-6 py-3 text-sm font-bold text-white hover:bg-sky-700"
            >
              Simpan Pengaturan
            </button>
          </form>

          <div className="space-y-4 lg:col-span-4">
            <div className="space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Sinkronisasi Firebase Cloud
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isCloudSession
                  ? 'Sesi terhubung ke Firebase Cloud. Unggah seluruh data lokal (pengguna, pesanan, stok, karyawan) yang belum ada di database.'
                  : 'Saat ini memakai mode lokal. Masuk lewat Google (Firebase Cloud) agar semua perubahan tersimpan otomatis ke database.'}
              </p>
              <button
                type="button"
                disabled={!isCloudSession}
                onClick={() => void onSyncLocalToCloud()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-sm font-bold text-sky-700 transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300"
              >
                <CloudUpload className="h-4 w-4" />
                Sinkronkan Data Lokal ke Cloud
              </button>
            </div>

            <div className="h-fit space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Reset Data Simulasi
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Kembalikan seluruh pesanan, stok bahan, dan biaya operasional ke data contoh awal.
              </p>
              <button
                type="button"
                onClick={onResetDemoData}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <RotateCcw className="h-4 w-4" />
                Reset Data Demo
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
