import React, { useMemo, useState } from 'react';
import { PackagePlus, ClipboardList } from 'lucide-react';
import type { MaterialItem, ShipmentStatus, SupplierShipment, User } from '../types/laundry';
import { formatRupiah } from '../utils/industrialMath';

export type SupplierTab = 'input' | 'riwayat';

const MATERIAL_PRESETS = [
  'Deterjen Cair Konsentrat',
  'Pelembut Pakaian Floral',
  'Pewangi Laundry Sakura',
  'Pemutih Oksigen Aman',
  'Plastik Packing HD',
  'Hanger Anti Karat',
  'Penghilang Noda Enzim',
];

const UNITS = ['liter', 'kg', 'roll', 'lusin', 'pcs', 'jerigen'];

export function SupplierView({
  currentUser,
  materials,
  shipments,
  activeTab,
  onChangeTab,
  onSubmitShipment,
  onNotify,
}: {
  currentUser: User;
  materials: MaterialItem[];
  shipments: SupplierShipment[];
  activeTab: SupplierTab;
  onChangeTab: (tab: SupplierTab) => void;
  onSubmitShipment: (payload: {
    materialName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    deliveryDate: string;
    batchNumber: string;
    notes: string;
  }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [materialName, setMaterialName] = useState(materials[0]?.name ?? MATERIAL_PRESETS[0]);
  const [customName, setCustomName] = useState('');
  const [quantity, setQuantity] = useState('25');
  const [unit, setUnit] = useState('liter');
  const [unitPrice, setUnitPrice] = useState('28000');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [batchNumber, setBatchNumber] = useState(
    `HH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`
  );
  const [notes, setNotes] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ShipmentStatus>('Semua');

  const myShipments = useMemo(() => {
    const base =
      currentUser.role === 'supplier'
        ? shipments.filter((s) => s.supplierId === currentUser.id || (currentUser.uid && s.supplierId === currentUser.uid))
        : shipments;
    return base
      .filter((s) => statusFilter === 'Semua' || s.status === statusFilter)
      .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate));
  }, [shipments, currentUser, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = materialName === '__custom__' ? customName.trim() : materialName;
    const qtyNum = Number(quantity);
    const priceNum = Number(unitPrice);

    if (!resolvedName) {
      onNotify('error', 'Nama bahan laundry wajib diisi.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      onNotify('error', 'Jumlah pengiriman harus lebih dari 0.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      onNotify('error', 'Harga per satuan harus lebih dari Rp 0.');
      return;
    }
    if (!batchNumber.trim() || !deliveryDate) {
      onNotify('error', 'Tanggal pengiriman dan nomor batch wajib diisi.');
      return;
    }

    onSubmitShipment({
      materialName: resolvedName,
      quantity: qtyNum,
      unit,
      unitPrice: priceNum,
      deliveryDate,
      batchNumber: batchNumber.trim(),
      notes: notes.trim(),
    });

    setBatchNumber(`HH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`);
    setNotes('');
    onNotify('success', `Pengiriman bahan "${resolvedName}" dikirim ke Admin untuk verifikasi.`);
    onChangeTab('riwayat');
  };

  return (
    <div className="space-y-6">
      {activeTab === 'input' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
                <PackagePlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Input Pengiriman Bahan Laundry
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Supplier: {currentUser.companyName || currentUser.name}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sup-material"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Nama Bahan
                </label>
                <select
                  id="sup-material"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {Array.from(
                    new Set([...materials.map((m) => m.name), ...MATERIAL_PRESETS])
                  ).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  <option value="__custom__">+ Bahan Lainnya (Ketik Manual)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="sup-batch"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Nomor Batch
                </label>
                <input
                  id="sup-batch"
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="font-mono-num mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            {materialName === '__custom__' && (
              <div>
                <label
                  htmlFor="sup-custom-name"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Nama Bahan Kustom
                </label>
                <input
                  id="sup-custom-name"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Contoh: Parfum Laundry Ocean Fresh"
                  className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="sup-qty"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Jumlah
                </label>
                <input
                  id="sup-qty"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="font-mono-num mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="sup-unit"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Satuan
                </label>
                <select
                  id="sup-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sup-price"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Harga / Satuan (Rp)
                </label>
                <input
                  id="sup-price"
                  type="number"
                  min="500"
                  step="500"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="font-mono-num mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sup-date"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Tanggal Pengiriman
              </label>
              <input
                id="sup-date"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="font-mono-num mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="sup-notes"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Catatan Pengiriman (Opsional)
              </label>
              <textarea
                id="sup-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Kemasan jerigen segel baru, tanggal kadaluarsa 2028"
                className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-sky-600 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-sky-700"
            >
              Kirim Data Bahan ke Admin
            </button>
          </form>

          <div className="h-fit surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Ringkasan Nilai Pengiriman
            </h3>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Bahan</span>
                <span className="font-semibold">
                  {materialName === '__custom__' ? customName || '-' : materialName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Volume</span>
                <span className="font-mono-num">
                  {quantity || 0} {unit}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                <span className="font-semibold">Total Nilai Tagihan</span>
                <span className="font-mono-num text-xl font-bold text-sky-600 dark:text-sky-400">
                  {formatRupiah((Number(quantity) || 0) * (Number(unitPrice) || 0))}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'riwayat' && (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <ClipboardList className="h-6 w-6 text-sky-600 dark:text-sky-400" />
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Riwayat Pengiriman Bahan
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Menampilkan status verifikasi Admin (Menunggu, Disetujui, Ditolak).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['Semua', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 font-semibold">Batch</th>
                  <th className="py-3 font-semibold">Tanggal</th>
                  <th className="py-3 font-semibold">Bahan Laundry</th>
                  <th className="py-3 text-right font-semibold">Jumlah</th>
                  <th className="py-3 text-right font-semibold">Total Nilai</th>
                  <th className="py-3 font-semibold">Status Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {myShipments.map((shp) => (
                  <tr key={shp.id}>
                    <td className="font-mono-num py-3.5 font-semibold">{shp.batchNumber}</td>
                    <td className="font-mono-num py-3.5 text-slate-600 dark:text-slate-300">
                      {shp.deliveryDate}
                    </td>
                    <td className="py-3.5 font-medium">{shp.materialName}</td>
                    <td className="font-mono-num py-3.5 text-right">
                      {shp.quantity} {shp.unit}
                    </td>
                    <td className="font-mono-num py-3.5 text-right font-semibold">
                      {formatRupiah(shp.totalValue)}
                    </td>
                    <td className="py-3.5">
                      <span
                        className={`font-semibold ${
                          shp.status === 'Disetujui'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : shp.status === 'Ditolak'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {shp.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {myShipments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada riwayat pengiriman untuk filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
