import React, { useMemo, useState } from 'react';
import {
  Clock,
  CreditCard,
  Printer,
  CheckCircle2,
  Truck,
  Sparkles,
  QrCode,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  Order,
  OrderStatus,
  PaymentMethod,
  ServiceItem,
  SystemSettings,
  User,
} from '../types/laundry';
import { calculateOrderTotal, formatRupiah } from '../utils/industrialMath';

export type PembeliTab = 'layanan' | 'pesan' | 'lacak' | 'pembayaran' | 'riwayat';

const ORDER_STEPS: OrderStatus[] = [
  'Diterima',
  'Dicuci',
  'Dikeringkan',
  'Disetrika',
  'Siap Diambil',
  'Selesai',
];

const PAYMENT_METHODS: { method: PaymentMethod; desc: string }[] = [
  { method: 'QRIS', desc: 'Scan QR cepat mendukung semua aplikasi bank & e-wallet' },
  { method: 'Transfer Bank', desc: 'Virtual Account BCA / Mandiri / BRI otomatis' },
  { method: 'E-Wallet', desc: 'GoPay, OVO, DANA, atau ShopeePay' },
  { method: 'Bayar di Tempat', desc: 'Bayar tunai atau QR kurir saat pengantaran/ambil' },
];

export function PembeliView({
  currentUser,
  services,
  orders,
  settings,
  activeTab,
  onChangeTab,
  onCreateOrder,
  onPayOrder,
  onNotify,
}: {
  currentUser: User;
  services: ServiceItem[];
  orders: Order[];
  settings: SystemSettings;
  activeTab: PembeliTab;
  onChangeTab: (tab: PembeliTab) => void;
  onCreateOrder: (payload: {
    serviceId: string;
    quantity: number;
    pickupDelivery: boolean;
    notes: string;
    paymentMethod: PaymentMethod;
  }) => Order;
  onPayOrder: (orderId: string, method: PaymentMethod) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const myOrders = useMemo(() => {
    if (currentUser.role === 'pembeli') {
      return orders
        .filter((o) => o.customerId === currentUser.id || (currentUser.uid && o.customerId === currentUser.uid))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return [...orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [orders, currentUser]);

  // Create order form state
  const [selectedServiceId, setSelectedServiceId] = useState(services[0]?.id ?? '');
  const [quantity, setQuantity] = useState<string>('4');
  const [pickupDelivery, setPickupDelivery] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');

  // Search & modals
  const [historySearch, setHistorySearch] = useState('');
  const [payModalOrder, setPayModalOrder] = useState<Order | null>(null);
  const [selectedPayMethod, setSelectedPayMethod] = useState<PaymentMethod>('QRIS');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const selectedService =
    services.find((s) => s.id === selectedServiceId) ?? services[0];

  const numericQty = Number(quantity);
  const estimatedTotal = selectedService
    ? calculateOrderTotal(
        selectedService.price,
        Number.isFinite(numericQty) ? numericQty : 0,
        pickupDelivery,
        settings.deliveryFee
      )
    : 0;

  const handleChooseService = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    onChangeTab('pesan');
  };

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) {
      onNotify('error', 'Silakan pilih layanan terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      onNotify('error', 'Berat atau jumlah cucian harus lebih dari 0.');
      return;
    }

    const created = onCreateOrder({
      serviceId: selectedService.id,
      quantity: numericQty,
      pickupDelivery,
      notes: notes.trim(),
      paymentMethod,
    });

    setNotes('');
    setQuantity('3');
    onNotify(
      'success',
      `Pesanan ${created.invoiceNumber} berhasil dibuat! Estimasi selesai ${selectedService.estimatedHours} jam.`
    );
    onChangeTab('lacak');
  };

  const activeOrders = myOrders.filter((o) => o.status !== 'Selesai');
  const unpaidOrders = myOrders.filter((o) => o.paymentStatus === 'Belum Bayar');

  const filteredHistory = myOrders.filter((o) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.invoiceNumber.toLowerCase().includes(q) ||
      o.serviceName.toLowerCase().includes(q) ||
      o.status.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Tab: Pilih Layanan */}
      {activeTab === 'layanan' && (
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Pilih Layanan Laundry
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Tarif transparan dengan estimasi waktu pengerjaan pasti.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeTab('pesan')}
              className="inline-flex items-center gap-2 self-start rounded-2xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4" />
              Buat Pesanan Baru
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="flex flex-col justify-between surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {svc.category} · Estimasi {svc.estimatedHours} jam
                  </p>
                  <h3 className="font-display mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                    {svc.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {svc.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono-num text-lg font-bold text-sky-600 dark:text-sky-400">
                      {formatRupiah(svc.price)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      / {svc.unit}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleChooseService(svc.id)}
                    className="mt-3 w-full rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-600 hover:text-white dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-600 dark:hover:text-white"
                  >
                    Pilih {svc.name}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab: Buat Pesanan */}
      {activeTab === 'pesan' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleOrderSubmit}
            className="space-y-5 surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Buat Pesanan Laundry
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Total harga dan estimasi waktu selesai dihitung secara otomatis.
              </p>
            </div>

            <div>
              <label
                htmlFor="order-service"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Jenis Layanan
              </label>
              <select
                id="order-service"
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} — {formatRupiah(svc.price)}/{svc.unit} ({svc.estimatedHours} jam)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="order-qty"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Berat / Jumlah ({selectedService?.unit ?? 'kg'})
                </label>
                <input
                  id="order-qty"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="font-mono-num mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="order-pay-method"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Metode Pembayaran
                </label>
                <select
                  id="order-pay-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.method} value={pm.method}>
                      {pm.method}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Truck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                  <div>
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                      Layanan Antar-Jemput Kurir
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Tambahan biaya flat {formatRupiah(settings.deliveryFee)}
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={pickupDelivery}
                  onChange={(e) => setPickupDelivery(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>
            </div>

            <div>
              <label
                htmlFor="order-notes"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Catatan Khusus (Opsional)
              </label>
              <textarea
                id="order-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Pisahkan baju putih, pilih pewangi sakura, atau jemput pukul 10:00"
                className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-sky-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-sky-700"
            >
              Konfirmasi & Kirim Pesanan
            </button>
          </form>

          {/* Order Summary Card */}
          <div className="h-fit surface-card rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Ringkasan Biaya & Estimasi
            </h3>
            {selectedService && (
              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Layanan</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {selectedService.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Tarif Satuan</span>
                  <span className="font-mono-num font-medium">
                    {formatRupiah(selectedService.price)} / {selectedService.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Jumlah</span>
                  <span className="font-mono-num font-medium">
                    {Number.isFinite(numericQty) && numericQty > 0 ? numericQty : 0}{' '}
                    {selectedService.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Biaya Antar-Jemput</span>
                  <span className="font-mono-num font-medium">
                    {pickupDelivery ? formatRupiah(settings.deliveryFee) : 'Rp 0 (Ambil Sendiri)'}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">Total Bayar</span>
                    <span className="font-mono-num text-2xl font-bold text-sky-600 dark:text-sky-400">
                      {formatRupiah(estimatedTotal)}
                    </span>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl bg-sky-50 p-4 text-xs leading-relaxed text-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Clock className="h-4 w-4" />
                    Estimasi Selesai: {selectedService.estimatedHours} jam dari penerimaan
                  </p>
                  <p className="mt-1">
                    Perkiraan siap:{' '}
                    {new Date(
                      Date.now() + selectedService.estimatedHours * 3600 * 1000
                    ).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tab: Waktu Tunggu & Progress Tracker */}
      {activeTab === 'lacak' && (
        <section className="space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Waktu Tunggu & Pelacakan Cucian
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Pantau setiap tahapan proses pencucian dari diterima hingga siap diambil.
            </p>
          </div>

          {activeOrders.length === 0 ? (
            <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <Sparkles className="mx-auto h-10 w-10 text-sky-500" />
              <p className="font-display mt-3 text-lg font-bold text-slate-900 dark:text-white">
                Tidak Ada Pesanan Aktif
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Semua cucian Anda sudah selesai. Buat pesanan baru kapan saja!
              </p>
              <button
                type="button"
                onClick={() => onChangeTab('pesan')}
                className="mt-4 rounded-2xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
              >
                Buat Pesanan
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {activeOrders.map((order) => {
                const currentStepIndex = ORDER_STEPS.indexOf(order.status);
                const msLeft = new Date(order.estimatedDoneAt).getTime() - Date.now();
                const hoursLeft = Math.ceil(msLeft / (1000 * 60 * 60));

                return (
                  <div
                    key={order.id}
                    className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num">{order.invoiceNumber}</span>
                          <span className="mx-2">·</span>
                          <span>
                            {order.serviceName} ({order.quantity} {order.unit})
                          </span>
                          <span className="mx-2">·</span>
                          <span>{order.paymentStatus}</span>
                        </p>
                        <h3 className="font-display mt-1 text-lg font-bold text-slate-900 dark:text-white">
                          Status Saat Ini: {order.status}
                        </h3>
                      </div>

                      <div className="text-left sm:text-right">
                        <p
                          className={`font-mono-num text-sm font-bold ${
                            hoursLeft < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          {hoursLeft < 0
                            ? `Terlambat ${Math.abs(hoursLeft)} jam`
                            : `Estimasi ${hoursLeft} jam lagi`}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Target:{' '}
                          {new Date(order.estimatedDoneAt).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                    </div>

                    {/* 6-step Progress Tracker */}
                    <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                      {ORDER_STEPS.map((step, idx) => {
                        const completed = idx <= currentStepIndex;
                        const isCurrent = idx === currentStepIndex;
                        return (
                          <div
                            key={step}
                            className={`rounded-2xl border p-3 text-center transition-colors ${
                              isCurrent
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : completed
                                  ? 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                                  : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-500'
                            }`}
                          >
                            <div className="font-mono-num text-xs font-bold">0{idx + 1}</div>
                            <div className="mt-1 text-xs font-semibold">{step}</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <span>Catatan: {order.notes || 'Tidak ada catatan khusus'}</span>
                      <div className="flex items-center gap-2">
                        {order.paymentStatus === 'Belum Bayar' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPayMethod(order.paymentMethod);
                              setPayModalOrder(order);
                            }}
                            className="rounded-xl bg-amber-400 px-3.5 py-1.5 font-bold text-slate-950 hover:bg-amber-300"
                          >
                            Bayar Sekarang
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Invoice
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab: Pembayaran & Invoice */}
      {activeTab === 'pembayaran' && (
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Pembayaran & Invoice
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Pilih metode Transfer Bank, E-Wallet, QRIS, atau Bayar di Tempat, lalu cetak invoice.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PAYMENT_METHODS.map((pm) => (
              <div
                key={pm.method}
                className="surface-card rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <CreditCard className="h-6 w-6 text-sky-600 dark:text-sky-400" />
                <h3 className="font-display mt-3 text-base font-bold text-slate-900 dark:text-white">
                  {pm.method}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {pm.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Tagihan Belum Dibayar ({unpaidOrders.length})
            </h3>
            {unpaidOrders.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                Semua pesanan Anda sudah berstatus Lunas.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {unpaidOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                        {o.invoiceNumber} — {o.serviceName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {o.quantity} {o.unit} · Metode dipilih: {o.paymentMethod}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-base font-bold text-sky-600 dark:text-sky-400">
                        {formatRupiah(o.totalPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPayMethod(o.paymentMethod);
                          setPayModalOrder(o);
                        }}
                        className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
                      >
                        Bayar Tagihan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Semua Invoice Pesanan
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 font-semibold">Invoice</th>
                    <th className="py-3 font-semibold">Layanan</th>
                    <th className="py-3 font-semibold">Metode</th>
                    <th className="py-3 font-semibold">Status Bayar</th>
                    <th className="py-3 text-right font-semibold">Total</th>
                    <th className="py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="font-mono-num py-3 font-semibold">{o.invoiceNumber}</td>
                      <td className="py-3">
                        {o.serviceName} ({o.quantity} {o.unit})
                      </td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{o.paymentMethod}</td>
                      <td className="py-3">
                        <span
                          className={`font-semibold ${
                            o.paymentStatus === 'Lunas'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {o.paymentStatus}
                        </span>
                      </td>
                      <td className="font-mono-num py-3 text-right font-bold">
                        {formatRupiah(o.totalPrice)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(o)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Cetak
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Tab: Riwayat Pesanan */}
      {activeTab === 'riwayat' && (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Riwayat Pesanan
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Total {myOrders.length} transaksi tercatat atas nama {currentUser.name}.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Cari invoice, layanan, status..."
                className="w-full rounded-2xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto surface-card rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 font-semibold">Invoice</th>
                  <th className="py-3 font-semibold">Tanggal Masuk</th>
                  <th className="py-3 font-semibold">Layanan</th>
                  <th className="py-3 font-semibold">Status</th>
                  <th className="py-3 font-semibold">Pembayaran</th>
                  <th className="py-3 text-right font-semibold">Total</th>
                  <th className="py-3 text-right font-semibold">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono-num py-3.5 font-semibold">{o.invoiceNumber}</td>
                    <td className="py-3.5 text-slate-600 dark:text-slate-300">
                      {new Date(o.createdAt).toLocaleDateString('id-ID', {
                        dateStyle: 'medium',
                      })}
                    </td>
                    <td className="py-3.5">
                      {o.serviceName} ({o.quantity} {o.unit})
                    </td>
                    <td className="py-3.5 font-medium">{o.status}</td>
                    <td className="py-3.5">
                      {o.paymentMethod} ·{' '}
                      <span
                        className={
                          o.paymentStatus === 'Lunas'
                            ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                            : 'font-semibold text-amber-600 dark:text-amber-400'
                        }
                      >
                        {o.paymentStatus}
                      </span>
                    </td>
                    <td className="font-mono-num py-3.5 text-right font-bold">
                      {formatRupiah(o.totalPrice)}
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(o)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Lihat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Payment Simulation Modal */}
      {payModalOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Simulasi Pembayaran"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md surface-card rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Pembayaran {payModalOrder.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPayModalOrder(null)}
                aria-label="Tutup modal pembayaran"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Total tagihan:{' '}
              <span className="font-mono-num font-bold text-sky-600 dark:text-sky-400">
                {formatRupiah(payModalOrder.totalPrice)}
              </span>
            </p>

            <div className="mt-4">
              <label
                htmlFor="modal-pay-method"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Pilih Metode Pembayaran
              </label>
              <select
                id="modal-pay-method"
                value={selectedPayMethod}
                onChange={(e) => setSelectedPayMethod(e.target.value as PaymentMethod)}
                className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.method} value={pm.method}>
                    {pm.method}
                  </option>
                ))}
              </select>
            </div>

            {selectedPayMethod === 'QRIS' && (
              <div className="mt-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <QrCode className="h-28 w-28 text-slate-900 dark:text-white" />
                <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  QRIS Simulasi · Hura Hura Laundry Official
                </p>
              </div>
            )}

            {selectedPayMethod === 'Transfer Bank' && (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Virtual Account BCA:
                </p>
                <p className="font-mono-num mt-1 text-base font-bold text-sky-600 dark:text-sky-400">
                  8801 0857 1000 6762
                </p>
              </div>
            )}

            {selectedPayMethod === 'E-Wallet' && (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Nomor GoPay / OVO / DANA:
                </p>
                <p className="font-mono-num mt-1 text-base font-bold text-pink-600 dark:text-pink-400">
                  085710006762 (a.n. Hura Hura Laundry)
                </p>
              </div>
            )}

            <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              Setelah transfer / scan QRIS atau bayar ke kurir, kirim metode pembayaran ini. Status berubah menjadi{' '}
              <strong>Lunas</strong> setelah diverifikasi Admin/Kasir.
            </p>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setPayModalOrder(null)}
                className="flex-1 rounded-2xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onPayOrder(payModalOrder.id, selectedPayMethod);
                  setPayModalOrder(null);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Kirim Konfirmasi Bayar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invoice Pesanan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg surface-card rounded-3xl border border-slate-200/80 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-2xl font-bold text-sky-600 dark:text-sky-400">
                  {settings.storeName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{settings.tagline}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {settings.address} · {settings.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                aria-label="Tutup invoice"
                className="no-print rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Nomor Invoice</p>
                <p className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {invoiceOrder.invoiceNumber}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Pelanggan</p>
                <p className="font-bold text-slate-900 dark:text-white">
                  {invoiceOrder.customerName}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Tanggal Masuk</p>
                <p className="font-medium">
                  {new Date(invoiceOrder.createdAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Status Pembayaran</p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  {invoiceOrder.paymentStatus} ({invoiceOrder.paymentMethod})
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <div className="flex justify-between">
                <span>
                  {invoiceOrder.serviceName} ({invoiceOrder.quantity} {invoiceOrder.unit} ×{' '}
                  {formatRupiah(invoiceOrder.unitPrice)})
                </span>
                <span className="font-mono-num font-semibold">
                  {formatRupiah(invoiceOrder.unitPrice * invoiceOrder.quantity)}
                </span>
              </div>
              <div className="mt-2 flex justify-between text-slate-600 dark:text-slate-400">
                <span>Biaya Antar-Jemput</span>
                <span className="font-mono-num">{formatRupiah(invoiceOrder.deliveryFee)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base font-bold dark:border-slate-800">
                <span>Total</span>
                <span className="font-mono-num text-sky-600 dark:text-sky-400">
                  {formatRupiah(invoiceOrder.totalPrice)}
                </span>
              </div>
            </div>

            <div className="no-print mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-5 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                <Printer className="h-4 w-4" />
                Cetak Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
