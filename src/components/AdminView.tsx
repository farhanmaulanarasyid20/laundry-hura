import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Download,
  Printer,
  Check,
  X,
  Eye,
  Plus,
  AlertCircle,
  PackageCheck,
} from 'lucide-react';
import type {
  AppState,
  Order,
  OrderStatus,
  ServiceItem,
  UserRole,
} from '../types/laundry';
import { formatRupiah, isOrderOverdue } from '../utils/industrialMath';
import { exportOrdersToCsv } from '../utils/laundryStore';

export type AdminTab =
  | 'ringkasan'
  | 'pesanan'
  | 'harga'
  | 'bahan'
  | 'pengguna'
  | 'laporan';

const ALL_STATUSES: OrderStatus[] = [
  'Diterima',
  'Dicuci',
  'Dikeringkan',
  'Disetrika',
  'Siap Diambil',
  'Selesai',
];

export function AdminView({
  state,
  activeTab,
  onUpdateOrderStatus,
  onToggleOrderPayment,
  onUpdateService,
  onReviewShipment,
  onToggleUserActive,
  onAddUser,
  onNotify,
}: {
  state: AppState;
  activeTab: AdminTab;
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus) => void;
  onToggleOrderPayment: (orderId: string) => void;
  onUpdateService: (serviceId: string, price: number, estimatedHours: number) => void;
  onReviewShipment: (shipmentId: string, decision: 'Disetujui' | 'Ditolak') => void;
  onToggleUserActive: (userId: string) => void;
  onAddUser: (payload: {
    name: string;
    username: string;
    password: string;
    role: UserRole;
    phone: string;
    email: string;
  }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  // Orders search/filter
  const [orderQuery, setOrderQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'Semua' | 'Aktif' | 'Terlambat' | OrderStatus>('Semua');
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // Price editing state
  const [editingPrices, setEditingPrices] = useState<Record<string, { price: string; hours: string }>>(() =>
    Object.fromEntries(
      state.services.map((s) => [s.id, { price: String(s.price), hours: String(s.estimatedHours) }])
    )
  );
  useEffect(() => {
    setEditingPrices(
      Object.fromEntries(
        state.services.map((s) => [s.id, { price: String(s.price), hours: String(s.estimatedHours) }])
      )
    );
  }, [state.services]);

  // Users management state
  const [userRoleFilter, setUserRoleFilter] = useState<'semua' | UserRole>('semua');
  const [newUserName, setNewUserName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('123');
  const [newUserRole, setNewUserRole] = useState<UserRole>('pembeli');
  const [newUserPhone, setNewUserPhone] = useState('');

  // Report date filter
  const [reportScope, setReportScope] = useState<'hari_ini' | 'minggu_ini' | 'semua'>('semua');

  const nowMs = Date.now();
  const oneDayMs = 24 * 3600 * 1000;

  const dailyOrders = state.orders.filter(
    (o) => nowMs - new Date(o.createdAt).getTime() <= oneDayMs
  );
  const weeklyOrders = state.orders.filter(
    (o) => nowMs - new Date(o.createdAt).getTime() <= 7 * oneDayMs
  );
  const monthlyOrders = state.orders.filter(
    (o) => nowMs - new Date(o.createdAt).getTime() <= 30 * oneDayMs
  );
  const activeOrders = state.orders.filter((o) => o.status !== 'Selesai');
  const overdueOrders = state.orders.filter((o) => o.status !== 'Selesai' && isOrderOverdue(o));
  const pendingShipments = state.shipments.filter((s) => s.status === 'Menunggu');

  const filteredOrders = useMemo(() => {
    return state.orders
      .filter((o) => {
        if (orderStatusFilter === 'Aktif' && o.status === 'Selesai') return false;
        if (orderStatusFilter === 'Terlambat' && !(o.status !== 'Selesai' && isOrderOverdue(o))) {
          return false;
        }
        if (
          orderStatusFilter !== 'Semua' &&
          orderStatusFilter !== 'Aktif' &&
          orderStatusFilter !== 'Terlambat' &&
          o.status !== orderStatusFilter
        ) {
          return false;
        }
        const q = orderQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          o.invoiceNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.serviceName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.orders, orderQuery, orderStatusFilter]);

  const reportOrders = useMemo(() => {
    if (reportScope === 'hari_ini') return dailyOrders;
    if (reportScope === 'minggu_ini') return weeklyOrders;
    return state.orders;
  }, [reportScope, dailyOrders, weeklyOrders, state.orders]);

  const handleSaveServicePrice = (svc: ServiceItem) => {
    const draft = editingPrices[svc.id];
    const p = Number(draft?.price);
    const h = Number(draft?.hours);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(h) || h <= 0) {
      onNotify('error', 'Harga dan estimasi waktu harus berupa angka positif.');
      return;
    }
    onUpdateService(svc.id, p, h);
    onNotify('success', `Tarif & estimasi "${svc.name}" diperbarui.`);
  };

  const handleDownloadCsv = () => {
    const csv = exportOrdersToCsv(reportOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-hura-hura-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('success', 'Laporan CSV berhasil diunduh.');
  };

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUsername.trim() || !newUserPass || !newUserPhone.trim()) {
      onNotify('error', 'Lengkapi nama, username, password, dan nomor HP.');
      return;
    }
    if (
      state.users.some((u) => u.username.toLowerCase() === newUsername.trim().toLowerCase())
    ) {
      onNotify('error', 'Username sudah terdaftar.');
      return;
    }
    onAddUser({
      name: newUserName.trim(),
      username: newUsername.trim(),
      password: newUserPass,
      role: newUserRole,
      phone: newUserPhone.trim(),
      email: newUserEmail.trim() || `${newUsername.trim()}@hurahura.id`,
    });
    setNewUserName('');
    setNewUsername('');
    setNewUserEmail('');
    setNewUserPhone('');
    onNotify('success', `Pengguna baru "${newUserName.trim()}" ditambahkan.`);
  };

  return (
    <div className="space-y-6">
      {/* Tab: Ringkasan */}
      {activeTab === 'ringkasan' && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Dashboard Operasional Admin
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Ringkasan laundry masuk, antrean aktif, pesanan terlambat, dan kiriman supplier.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Masuk Harian / Mingguan / Bulanan
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {dailyOrders.length} / {weeklyOrders.length} / {monthlyOrders.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pesanan tercatat</p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pesanan Aktif Diproses
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-sky-600 dark:text-sky-400">
                {activeOrders.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sedang dikerjakan</p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pesanan Terlambat
              </p>
              <p
                className={`font-mono-num mt-2 text-2xl font-bold ${
                  overdueOrders.length > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {overdueOrders.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Melewati target selesai
              </p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Supplier Bahan Masuk
              </p>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {state.shipments.length}
              </p>
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                {pendingShipments.length} menunggu verifikasi
              </p>
            </div>

            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Omzet Pesanan
              </p>
              <p className="font-mono-num mt-2 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatRupiah(state.orders.reduce((s, o) => s + o.totalPrice, 0))}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Dari {state.orders.length} transaksi
              </p>
            </div>
          </div>

          {/* Active & Late Orders Timestamp Table */}
          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Waktu Masuk & Target Selesai Pesanan Aktif
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Invoice</th>
                    <th className="py-3 font-semibold">Pelanggan</th>
                    <th className="py-3 font-semibold">Layanan</th>
                    <th className="py-3 font-semibold">Waktu Masuk</th>
                    <th className="py-3 font-semibold">Target Selesai</th>
                    <th className="py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeOrders.map((o) => {
                    const late = isOrderOverdue(o);
                    return (
                      <tr key={o.id}>
                        <td className="font-mono-num py-3 font-semibold">{o.invoiceNumber}</td>
                        <td className="py-3">{o.customerName}</td>
                        <td className="py-3">
                          {o.serviceName} ({o.quantity} {o.unit})
                        </td>
                        <td className="font-mono-num py-3 text-xs text-slate-600 dark:text-slate-300">
                          {new Date(o.createdAt).toLocaleString('id-ID', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td
                          className={`font-mono-num py-3 text-xs font-semibold ${
                            late
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {new Date(o.estimatedDoneAt).toLocaleString('id-ID', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}{' '}
                          {late ? '(Terlambat)' : ''}
                        </td>
                        <td className="py-3 font-medium">{o.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Tab: Kelola Pesanan */}
      {activeTab === 'pesanan' && (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Kelola Pesanan Laundry
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ubah status proses secara langsung dan pantau detail pesanan pelanggan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="Cari invoice atau pelanggan..."
                  className="rounded-2xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <select
                aria-label="Filter status pesanan"
                value={orderStatusFilter}
                onChange={(e) =>
                  setOrderStatusFilter(e.target.value as typeof orderStatusFilter)
                }
                className="rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="Semua">Semua Pesanan</option>
                <option value="Aktif">Pesanan Aktif</option>
                <option value="Terlambat">Pesanan Terlambat</option>
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 font-semibold">Invoice</th>
                  <th className="py-3 font-semibold">Pelanggan</th>
                  <th className="py-3 font-semibold">Layanan</th>
                  <th className="py-3 text-right font-semibold">Total</th>
                  <th className="py-3 font-semibold">Pembayaran</th>
                  <th className="py-3 font-semibold">Ubah Status</th>
                  <th className="py-3 text-right font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredOrders.map((o) => {
                  const late = o.status !== 'Selesai' && isOrderOverdue(o);
                  return (
                    <tr key={o.id}>
                      <td className="font-mono-num py-3.5 font-semibold">
                        {o.invoiceNumber}
                        {late && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                            <AlertCircle className="h-3.5 w-3.5" />
                            Telat
                          </span>
                        )}
                      </td>
                      <td className="py-3.5">{o.customerName}</td>
                      <td className="py-3.5">
                        {o.serviceName} ({o.quantity} {o.unit})
                      </td>
                      <td className="font-mono-num py-3.5 text-right font-bold">
                        {formatRupiah(o.totalPrice)}
                      </td>
                      <td className="py-3.5">
                        <button
                          type="button"
                          onClick={() => onToggleOrderPayment(o.id)}
                          className={`rounded-xl px-2.5 py-1 text-xs font-semibold ${
                            o.paymentStatus === 'Lunas'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {o.paymentStatus}
                        </button>
                      </td>
                      <td className="py-3.5">
                        <select
                          aria-label={`Ubah status ${o.invoiceNumber}`}
                          value={o.status}
                          onChange={(e) =>
                            onUpdateOrderStatus(o.id, e.target.value as OrderStatus)
                          }
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailOrder(o)}
                          aria-label={`Lihat detail ${o.invoiceNumber}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab: Kelola Harga */}
      {activeTab === 'harga' && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Kelola Harga & Estimasi Pengerjaan
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Perubahan langsung berlaku untuk pesanan baru dan tampilan katalog Pembeli.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.services.map((svc) => {
              const draft = editingPrices[svc.id] ?? {
                price: String(svc.price),
                hours: String(svc.estimatedHours),
              };
              return (
                <div
                  key={svc.id}
                  className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {svc.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {svc.category} · Satuan {svc.unit}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`price-${svc.id}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Harga (Rp / {svc.unit})
                      </label>
                      <input
                        id={`price-${svc.id}`}
                        type="number"
                        min="1000"
                        step="500"
                        value={draft.price}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({
                            ...prev,
                            [svc.id]: { ...draft, price: e.target.value },
                          }))
                        }
                        className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`hours-${svc.id}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Estimasi (Jam)
                      </label>
                      <input
                        id={`hours-${svc.id}`}
                        type="number"
                        min="1"
                        value={draft.hours}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({
                            ...prev,
                            [svc.id]: { ...draft, hours: e.target.value },
                          }))
                        }
                        className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveServicePrice(svc)}
                    className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700"
                  >
                    Simpan Perubahan {svc.name}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab: Kelola Bahan Masuk & Stok */}
      {activeTab === 'bahan' && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Kelola Bahan Masuk dari Supplier & Stok
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Menyetujui kiriman supplier akan menambah stok bahan gudang secara otomatis.
            </p>
          </div>

          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Antrean Verifikasi Pengiriman Bahan
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Batch</th>
                    <th className="py-3 font-semibold">Supplier</th>
                    <th className="py-3 font-semibold">Bahan</th>
                    <th className="py-3 text-right font-semibold">Jumlah</th>
                    <th className="py-3 text-right font-semibold">Nilai</th>
                    <th className="py-3 font-semibold">Status</th>
                    <th className="py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.shipments.map((shp) => (
                    <tr key={shp.id}>
                      <td className="font-mono-num py-3 font-semibold">{shp.batchNumber}</td>
                      <td className="py-3">{shp.supplierName}</td>
                      <td className="py-3">{shp.materialName}</td>
                      <td className="font-mono-num py-3 text-right">
                        {shp.quantity} {shp.unit}
                      </td>
                      <td className="font-mono-num py-3 text-right">
                        {formatRupiah(shp.totalValue)}
                      </td>
                      <td className="py-3">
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
                      <td className="py-3 text-right">
                        {shp.status === 'Menunggu' ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => onReviewShipment(shp.id, 'Disetujui')}
                              aria-label={`Setujui ${shp.batchNumber}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => onReviewShipment(shp.id, 'Ditolak')}
                              aria-label={`Tolak ${shp.batchNumber}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                            >
                              <X className="h-3.5 w-3.5" />
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Selesai ditinjau</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <PackageCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Stok Bahan Baku Saat Ini
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Nama Bahan</th>
                    <th className="py-3 font-semibold">Supplier Utama</th>
                    <th className="py-3 text-right font-semibold">Stok Tersedia</th>
                    <th className="py-3 text-right font-semibold">Pemakaian/Hari</th>
                    <th className="py-3 text-right font-semibold">Harga Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.materials.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 font-semibold">{m.name}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{m.supplierName}</td>
                      <td className="font-mono-num py-3 text-right font-bold text-sky-600 dark:text-sky-400">
                        {m.stock} {m.unit}
                      </td>
                      <td className="font-mono-num py-3 text-right">
                        {m.dailyUsageAvg} {m.unit}
                      </td>
                      <td className="font-mono-num py-3 text-right">
                        {formatRupiah(m.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Tab: Kelola Pengguna */}
      {activeTab === 'pengguna' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Daftar Pengguna Sistem
              </h2>
              <select
                aria-label="Filter peran pengguna"
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as typeof userRoleFilter)}
                className="rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="semua">Semua Peran</option>
                <option value="pembeli">Pembeli</option>
                <option value="supplier">Supplier</option>
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
              </select>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Nama</th>
                    <th className="py-3 font-semibold">Username</th>
                    <th className="py-3 font-semibold">Peran</th>
                    <th className="py-3 font-semibold">Kontak</th>
                    <th className="py-3 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {state.users
                    .filter((u) => userRoleFilter === 'semua' || u.role === userRoleFilter)
                    .map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 font-semibold">{u.name}</td>
                        <td className="font-mono-num py-3 text-xs">
                          <div>{u.username}</div>
                          <div className="text-[11px] text-slate-400">{u.email}</div>
                        </td>
                        <td className="py-3 capitalize">{u.role}</td>
                        <td className="font-mono-num py-3 text-xs text-slate-600 dark:text-slate-300">
                          {u.phone}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onToggleUserActive(u.id)}
                            className={`rounded-xl px-3 py-1 text-xs font-semibold ${
                              u.active
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {u.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={handleAddUserSubmit}
            className="h-fit space-y-4 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-display flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Plus className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Tambah Pengguna
            </h3>
            <div>
              <label htmlFor="nu-name" className="block text-xs font-semibold">
                Nama Lengkap
              </label>
              <input
                id="nu-name"
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="nu-user" className="block text-xs font-semibold">
                Username
              </label>
              <input
                id="nu-user"
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="nu-pass" className="block text-xs font-semibold">
                  Password
                </label>
                <input
                  id="nu-pass"
                  type="text"
                  value={newUserPass}
                  onChange={(e) => setNewUserPass(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="nu-role" className="block text-xs font-semibold">
                  Peran
                </label>
                <select
                  id="nu-role"
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="pembeli">Pembeli</option>
                  <option value="supplier">Supplier</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="nu-email" className="block text-xs font-semibold">
                Email (Opsional)
              </label>
              <input
                id="nu-email"
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="nama@gmail.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="nu-phone" className="block text-xs font-semibold">
                No. HP
              </label>
              <input
                id="nu-phone"
                type="text"
                value={newUserPhone}
                onChange={(e) => setNewUserPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-2xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-700"
            >
              Simpan Pengguna
            </button>
          </form>
        </section>
      )}

      {/* Tab: Laporan Harian (Ekspor CSV / Cetak) */}
      {activeTab === 'laporan' && (
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Laporan Harian & Ekspor Data
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ekspor rekapitulasi pesanan ke format CSV atau cetak langsung.
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Rentang waktu laporan"
                value={reportScope}
                onChange={(e) => setReportScope(e.target.value as typeof reportScope)}
                className="rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="hari_ini">Hari Ini (24 Jam)</option>
                <option value="minggu_ini">Minggu Ini (7 Hari)</option>
                <option value="semua">Semua Transaksi</option>
              </select>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                <Download className="h-4 w-4" />
                Ekspor CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-4 w-4" />
                Cetak Laporan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Jumlah Pesanan</p>
              <p className="font-mono-num mt-1 text-2xl font-bold">{reportOrders.length}</p>
            </div>
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Pendapatan</p>
              <p className="font-mono-num mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400">
                {formatRupiah(reportOrders.reduce((s, o) => s + o.totalPrice, 0))}
              </p>
            </div>
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Sudah Lunas</p>
              <p className="font-mono-num mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {reportOrders.filter((o) => o.paymentStatus === 'Lunas').length} pesanan
              </p>
            </div>
          </div>

          <div className="overflow-x-auto surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 font-semibold">Invoice</th>
                  <th className="py-3 font-semibold">Masuk</th>
                  <th className="py-3 font-semibold">Pelanggan</th>
                  <th className="py-3 font-semibold">Layanan</th>
                  <th className="py-3 font-semibold">Status</th>
                  <th className="py-3 text-right font-semibold">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono-num py-3 font-semibold">{o.invoiceNumber}</td>
                    <td className="font-mono-num py-3 text-xs">
                      {new Date(o.createdAt).toLocaleDateString('id-ID')}
                    </td>
                    <td className="py-3">{o.customerName}</td>
                    <td className="py-3">
                      {o.serviceName} ({o.quantity} {o.unit})
                    </td>
                    <td className="py-3">
                      {o.status} · {o.paymentStatus}
                    </td>
                    <td className="font-mono-num py-3 text-right font-bold">
                      {formatRupiah(o.totalPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detail Order Modal */}
      {detailOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detail Pesanan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md surface-card rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">
                Detail {detailOrder.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                aria-label="Tutup detail pesanan"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm">
              <p>
                <span className="text-slate-500">Pelanggan:</span>{' '}
                <strong>{detailOrder.customerName}</strong> ({detailOrder.customerPhone})
              </p>
              <p>
                <span className="text-slate-500">Layanan:</span>{' '}
                <strong>
                  {detailOrder.serviceName} ({detailOrder.quantity} {detailOrder.unit})
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Antar-Jemput:</span>{' '}
                {detailOrder.pickupDelivery ? 'Ya' : 'Ambil Sendiri'}
              </p>
              <p>
                <span className="text-slate-500">Catatan:</span>{' '}
                {detailOrder.notes || 'Tidak ada'}
              </p>
              <p>
                <span className="text-slate-500">Total:</span>{' '}
                <strong className="font-mono-num text-sky-600 dark:text-sky-400">
                  {formatRupiah(detailOrder.totalPrice)}
                </strong>{' '}
                ({detailOrder.paymentMethod} · {detailOrder.paymentStatus})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDetailOrder(null)}
              className="mt-6 w-full rounded-2xl bg-sky-600 py-2.5 text-sm font-bold text-white hover:bg-sky-700"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
