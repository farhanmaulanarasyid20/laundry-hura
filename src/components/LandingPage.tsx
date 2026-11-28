import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Sparkles,
  Truck,
  ShieldCheck,
  Sun,
  Moon,
  ArrowRight,
  Shirt,
  Footprints,
  Layers,
  Wind,
  Zap,
  Check,
  MapPin,
  Phone,
} from 'lucide-react';
import type { ServiceItem, SystemSettings } from '../types/laundry';
import { formatRupiah } from '../utils/industrialMath';
import { FloatingBubblesLayer, SmilingLaundryMascot, WashingMachineIcon } from './MascotBubble';
import { Laundry3DShowcase } from './Laundry3DShowcase';

const HERO_IMG = '/src/assets/images/hero_laundry_studio_1795844124005.jpg';
const LINEN_IMG = '/src/assets/images/service_fresh_linens_1795844123497.jpg';
const SNEAKER_IMG = '/src/assets/images/service_sneaker_care_1795844123993.jpg';

const SERVICE_ICONS: Record<string, React.ReactNode> = {
  'svc-kiloan-reg': <WashingMachineIcon className="h-7 w-7" />,
  'svc-kiloan-exp': <Zap className="h-6 w-6 text-amber-500" />,
  'svc-cuci-setrika': <Shirt className="h-6 w-6 text-sky-600 dark:text-sky-400" />,
  'svc-setrika-saja': <Wind className="h-6 w-6 text-pink-500" />,
  'svc-dry-clean': <ShieldCheck className="h-6 w-6 text-sky-600 dark:text-sky-400" />,
  'svc-bedcover': <Layers className="h-6 w-6 text-sky-600 dark:text-sky-400" />,
  'svc-sepatu': <Footprints className="h-6 w-6 text-pink-500" />,
  'svc-karpet': <Sparkles className="h-6 w-6 text-amber-500" />,
};

const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LandingPage({
  services,
  settings,
  darkMode,
  onToggleDarkMode,
  onGoToLogin,
}: {
  services: ServiceItem[];
  settings: SystemSettings;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onGoToLogin: () => void;
}) {
  const [linenImgFailed, setLinenImgFailed] = useState(false);
  const [sneakerImgFailed, setSneakerImgFailed] = useState(false);

  const testimonials = [
    {
      name: 'Ibu Ratna Kusumaningsih',
      role: 'Ibu Rumah Tangga · Nologaten, Sleman',
      quote:
        'Dulu sering pusing cucian menumpuk saat musim hujan. Sejak langganan Cuci Setrika di Hura Hura, pakaian selalu wangi tepat 36 jam dan bisa pantau progres dari HP.',
    },
    {
      name: 'Dimas Prakoso',
      role: 'Konsultan IT · Depok, Yogyakarta',
      quote:
        'Layanan Kiloan Express 6 jam benar-benar menyelamatkan jadwal dinas mendadak. Kemeja kerja rapi bebas kusut, dan invoice QRIS-nya rapi untuk klaim kantor.',
    },
    {
      name: 'Melisa Tanuwijaya',
      role: 'Pemilik Studio Pilates · Caturtunggal',
      quote:
        'Handuk studio dan karpet kami dicuci rutin setiap minggu tanpa telat. Wanginya segar alami dan tidak membuat kulit sensitif.',
    },
  ];

  const advantages = [
    {
      num: '01.',
      title: '1 Mesin untuk 1 Pelanggan',
      desc: 'Pakaian tidak pernah dicampur dengan milik pelanggan lain sehingga jauh lebih higienis dan bebas tertukar.',
    },
    {
      num: '02.',
      title: 'Pelacakan Progres Real-Time',
      desc: 'Pantau 6 tahapan pencucian mulai dari Diterima, Dicuci, Dikeringkan, Disetrika, hingga Siap Diambil.',
    },
    {
      num: '03.',
      title: 'Antar-Jemput Tepat Waktu',
      desc: 'Kurir khusus siap menjemput dan mengantar cucian ke rumah atau kantor Anda sesuai jadwal.',
    },
    {
      num: '04.',
      title: 'Deterjen Ramah Serat & Kulit',
      desc: 'Formula konsentrat lembut menjaga warna pakaian tetap cerah dan aman untuk pakaian bayi.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar Contract: Zone 1 Wordmark — Zone 2 4 nav links — Zone 3 1 primary action */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#beranda"
            className="font-display text-xl font-bold tracking-tight text-sky-600 whitespace-nowrap shrink-0 dark:text-sky-400"
          >
            {settings.storeName}
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            {[
              { href: '#layanan', label: 'Layanan' },
              { href: '#keunggulan', label: 'Keunggulan' },
              { href: '#harga', label: 'Harga' },
              { href: '#testimoni', label: 'Testimoni' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="group relative py-1 whitespace-nowrap shrink-0 transition-colors hover:text-sky-600 dark:hover:text-sky-400"
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 rounded-full bg-sky-500 transition-transform duration-200 group-hover:scale-x-100"
                />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <motion.button
              type="button"
              onClick={onGoToLogin}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0"
            >
              Masuk
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="beranda"
        className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-sky-50/90 via-white to-pink-50/40 py-14 sm:py-20 dark:border-slate-800 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950"
      >
        <FloatingBubblesLayer />

        {/* Subtle ambient mesh highlights */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-96 w-96 rounded-full bg-sky-200/35 blur-3xl dark:bg-sky-900/20"
          animate={{ scale: [1, 1.08, 1], opacity: [0.5, 0.75, 0.5] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-pink-200/30 blur-3xl dark:bg-pink-900/15"
          animate={{ scale: [1.05, 0.96, 1.05], opacity: [0.4, 0.65, 0.4] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        />

        <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <motion.div
            className="flex flex-col justify-center lg:col-span-6"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_SMOOTH }}
          >
            <div className="mb-5 flex items-center gap-4">
              <SmilingLaundryMascot className="animate-gentle-bob h-16 w-16 shrink-0" />
              <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                <span>Sleman, Yogyakarta</span>
                <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
                <span>Buka Setiap Hari {settings.operatingHours.split('(')[0].trim()}</span>
              </div>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 [text-wrap:balance] sm:text-5xl lg:text-[3.5rem] dark:text-white">
              Cucian Bersih,{' '}
              <span className="bg-gradient-to-r from-sky-600 via-sky-500 to-blue-600 bg-clip-text text-transparent dark:from-sky-400 dark:to-cyan-300">
                Hati Hura Hura!
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Layanan laundry modern yang ceria, higienis, dan serba terukur. Pesan antar-jemput,
              pantau status pencucian secara langsung, hingga kelola pasokan dan performa bisnis
              dalam satu sistem terpadu.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <motion.button
                type="button"
                onClick={onGoToLogin}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-sky-600 px-7 py-3.5 text-base font-semibold text-white shadow-md shadow-sky-600/20 transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap"
              >
                Masuk & Mulai Pesan
                <ArrowRight className="h-5 w-5" />
              </motion.button>
              <motion.a
                href="#harga"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white/90 px-6 py-3.5 text-base font-semibold text-slate-700 backdrop-blur-sm transition-colors hover:border-sky-400 hover:text-sky-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
              >
                Lihat Daftar Harga
              </motion.a>
            </div>

            <div className="mt-9 grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <div>
                <span className="font-mono-num block text-lg font-bold text-slate-900 dark:text-white">
                  6 Jam
                </span>
                <span className="text-xs sm:text-sm">Layanan Express</span>
              </div>
              <div className="border-x border-slate-200/80 px-3 dark:border-slate-800">
                <span className="font-mono-num block text-lg font-bold text-slate-900 dark:text-white">
                  8 Jenis
                </span>
                <span className="text-xs sm:text-sm">Perawatan Lengkap</span>
              </div>
              <div className="pl-1">
                <span className="font-mono-num block text-lg font-bold text-slate-900 dark:text-white">
                  4 Peran
                </span>
                <span className="text-xs sm:text-sm">Sistem Terpadu</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="lg:col-span-6"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_SMOOTH }}
          >
            <Laundry3DShowcase darkMode={darkMode} fallbackImageUrl={HERO_IMG} />
          </motion.div>
        </div>
      </section>

      {/* Services Summary */}
      <section id="layanan" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_SMOOTH }}
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">
              8 Layanan Profesional
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-slate-900 [text-wrap:balance] sm:text-4xl dark:text-white">
              Semua Kebutuhan Cucian dalam Satu Atap
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Dari pakaian harian hingga sepatu dan karpet tebal, ditangani dengan takaran bahan baku
            terstandar.
          </p>
        </motion.div>

        {/* Highlight Visual Pair */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.42, ease: EASE_SMOOTH }}
            whileHover={{ y: -3 }}
            className="group grid grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white transition-shadow hover:shadow-md sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="overflow-hidden sm:col-span-2">
              {!linenImgFailed ? (
                <img
                  src={LINEN_IMG}
                  alt="Bedcover dan handuk katun terlipat rapi"
                  referrerPolicy="no-referrer"
                  onError={() => setLinenImgFailed(true)}
                  className="h-48 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 sm:h-full"
                />
              ) : (
                <div className="flex h-full min-h-40 items-center justify-center bg-sky-50 dark:bg-slate-800">
                  <Layers className="h-10 w-10 text-sky-500" />
                </div>
              )}
            </div>
            <div className="flex flex-col justify-between p-6 sm:col-span-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Perawatan Rumah Tangga · 48 Jam
                </p>
                <h3 className="font-display mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                  Selimut, Bedcover & Linen
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Pencucian ekstra bilas bebas tungau dengan pengering suhu terkontrol agar serat
                  tetap empuk.
                </p>
              </div>
              <p className="font-mono-num mt-4 text-lg font-bold text-sky-600 dark:text-sky-400">
                Mulai Rp 32.000 / pcs
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.42, delay: 0.08, ease: EASE_SMOOTH }}
            whileHover={{ y: -3 }}
            className="group grid grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white transition-shadow hover:shadow-md sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="overflow-hidden sm:col-span-2">
              {!sneakerImgFailed ? (
                <img
                  src={SNEAKER_IMG}
                  alt="Sepatu kanvas putih bersih setelah perawatan"
                  referrerPolicy="no-referrer"
                  onError={() => setSneakerImgFailed(true)}
                  className="h-48 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 sm:h-full"
                />
              ) : (
                <div className="flex h-full min-h-40 items-center justify-center bg-pink-50 dark:bg-slate-800">
                  <Footprints className="h-10 w-10 text-pink-500" />
                </div>
              )}
            </div>
            <div className="flex flex-col justify-between p-6 sm:col-span-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Perawatan Khusus · 48 Jam
                </p>
                <h3 className="font-display mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                  Deep Clean Sepatu & Karpet
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Sikat lembut khusus material kanvas, suede, hingga karpet bulu tebal dengan
                  pengeringan anti-jamur.
                </p>
              </div>
              <p className="font-mono-num mt-4 text-lg font-bold text-pink-600 dark:text-pink-400">
                Sepatu Rp 42.000 / pasang
              </p>
            </div>
          </motion.div>
        </div>

        {/* All 8 Services Grid */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((svc, idx) => (
            <motion.div
              key={svc.id}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.08 }}
              transition={{ duration: 0.36, delay: Math.min(idx * 0.045, 0.3), ease: EASE_SMOOTH }}
              whileHover={{ y: -4 }}
              className="group flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 transition-colors hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 transition-transform duration-200 group-hover:scale-105 dark:bg-slate-800">
                    {SERVICE_ICONS[svc.id] ?? <Shirt className="h-6 w-6 text-sky-600" />}
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {svc.category} · {svc.estimatedHours} jam
                  </span>
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  {svc.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {svc.description}
                </p>
              </div>
              <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="font-mono-num text-lg font-bold text-sky-600 dark:text-sky-400">
                  {formatRupiah(svc.price)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">per {svc.unit}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Advantages Section */}
      <section
        id="keunggulan"
        className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.4, ease: EASE_SMOOTH }}
            className="max-w-2xl"
          >
            <p className="text-sm font-semibold text-pink-600 dark:text-pink-400">
              Mengapa Hura Hura Laundry
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-slate-900 [text-wrap:balance] sm:text-4xl dark:text-white">
              Dirancang Ceria untuk Pelanggan, Presisi untuk Operasional
            </h2>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            {advantages.map((adv, idx) => (
              <motion.div
                key={adv.num}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.36, delay: idx * 0.06, ease: EASE_SMOOTH }}
                className="group border-t border-slate-200 pt-5 transition-colors hover:border-sky-500 dark:border-slate-800 dark:hover:border-sky-400"
              >
                <span className="font-mono-num text-sm font-bold text-amber-500">{adv.num}</span>
                <h3 className="font-display mt-2 text-xl font-bold text-slate-900 transition-colors group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
                  {adv.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {adv.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Highlights */}
      <section id="harga" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_SMOOTH }}
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">
              Transparansi Tarif
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
              Ringkasan Harga Singkat
            </h2>
          </div>
          <motion.button
            type="button"
            onClick={onGoToLogin}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.16, ease: EASE_SMOOTH }}
            className="inline-flex items-center gap-2 self-start rounded-2xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-amber-300 whitespace-nowrap"
          >
            Pesan Sekarang
            <ArrowRight className="h-4 w-4" />
          </motion.button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.42, ease: EASE_SMOOTH }}
          className="mt-8 overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-6 py-4 font-semibold">Layanan</th>
                <th className="px-6 py-4 font-semibold">Kategori</th>
                <th className="px-6 py-4 font-semibold">Estimasi Selesai</th>
                <th className="px-6 py-4 text-right font-semibold">Tarif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {services.map((svc) => (
                <tr
                  key={svc.id}
                  className="transition-colors hover:bg-sky-50/60 dark:hover:bg-slate-800/60"
                >
                  <td className="px-6 py-3.5 font-semibold text-slate-900 dark:text-white">
                    {svc.name}
                  </td>
                  <td className="px-6 py-3.5 text-slate-600 dark:text-slate-300">{svc.category}</td>
                  <td className="px-6 py-3.5 text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-sky-500" />
                      {svc.estimatedHours} jam
                    </span>
                  </td>
                  <td className="font-mono-num px-6 py-3.5 text-right font-bold text-sky-600 dark:text-sky-400">
                    {formatRupiah(svc.price)} / {svc.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </section>

      {/* Testimonials */}
      <section
        id="testimoni"
        className="border-t border-slate-200 bg-gradient-to-b from-sky-50/70 to-slate-50 py-16 dark:border-slate-800 dark:from-slate-900/60 dark:to-slate-950"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.4, ease: EASE_SMOOTH }}
            className="max-w-2xl"
          >
            <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">
              Cerita Pelanggan Kami
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
              Dipercaya Keluarga & Profesional di Yogyakarta
            </h2>
          </motion.div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {testimonials.map((t, idx) => (
              <motion.figure
                key={t.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.38, delay: idx * 0.07, ease: EASE_SMOOTH }}
                whileHover={{ y: -3 }}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 transition-colors hover:border-sky-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800"
              >
                <blockquote className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  "{t.quote}"
                </blockquote>
                <figcaption className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {t.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.role}</p>
                </figcaption>
              </motion.figure>
            ))}
          </div>

          {/* Final Conversion Strip */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.42, ease: EASE_SMOOTH }}
            className="mt-12 flex flex-col items-start justify-between gap-6 rounded-3xl border border-sky-200 bg-white p-8 shadow-sm sm:flex-row sm:items-center dark:border-sky-900 dark:bg-slate-900"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
                <Truck className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Siap Titip Cucian Hari Ini?
                </h3>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                  Masuk sebagai Pembeli, Supplier, Admin, atau Owner dalam satu sistem terpadu.
                </p>
              </div>
            </div>
            <motion.button
              type="button"
              onClick={onGoToLogin}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              Masuk ke Aplikasi
              <Check className="h-4 w-4" />
            </motion.button>
          </motion.div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8 dark:text-slate-400">
          <div>
            <p className="font-display font-bold text-slate-900 dark:text-white">
              {settings.storeName} — {settings.tagline} by Team 4
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {settings.address}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {settings.phone}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            {darkMode ? 'Mode Terang' : 'Mode Gelap'}
          </button>
        </div>
      </footer>
    </div>
  );
}
