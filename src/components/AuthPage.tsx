import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  UserCheck,
  Truck,
  Shield,
  TrendingUp,
  LogIn,
  UserPlus,
  Sun,
  Moon,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import type { User, UserRole } from '../types/laundry';
import { FloatingBubblesLayer, SmilingLaundryMascot } from './MascotBubble';
import { TiltCard } from './TiltCard';

const ROLE_OPTIONS: {
  role: UserRole;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    role: 'pembeli',
    label: 'Pembeli',
    icon: <UserCheck className="h-5 w-5" />,
  },
  {
    role: 'supplier',
    label: 'Supplier',
    icon: <Truck className="h-5 w-5" />,
  },
  {
    role: 'admin',
    label: 'Admin',
    icon: <Shield className="h-5 w-5" />,
  },
  {
    role: 'owner',
    label: 'Owner',
    icon: <TrendingUp className="h-5 w-5" />,
  },
];

const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AuthPage({
  users,
  darkMode,
  googleLoading,
  pendingGoogleEmail,
  onToggleDarkMode,
  onBackToLanding,
  onGoogleLogin,
  onCompleteGoogleSignup,
  onCancelGoogleSignup,
  onLogin,
  onPasswordLogin,
  onRegister,
  onNotify,
  onMusicSlotRef,
}: {
  users: User[];
  darkMode: boolean;
  googleLoading: boolean;
  pendingGoogleEmail: string | null;
  onToggleDarkMode: () => void;
  onBackToLanding: () => void;
  onGoogleLogin: () => Promise<void>;
  onCompleteGoogleSignup: (
    role: 'pembeli' | 'supplier',
    extra: { phone: string; address?: string; companyName?: string }
  ) => Promise<void>;
  onCancelGoogleSignup: () => Promise<void>;
  onLogin: (user: User) => void;
  onPasswordLogin: (payload: {
    role: UserRole;
    identifier: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRegister: (
    newUser: Omit<User, 'id' | 'active' | 'createdAt'>
  ) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onMusicSlotRef?: (el: HTMLDivElement | null) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [selectedRole, setSelectedRole] = useState<UserRole>('pembeli');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-time Google onboarding fields (Pembeli or Supplier)
  const [googleRole, setGoogleRole] = useState<'pembeli' | 'supplier'>('pembeli');
  const [googlePhone, setGooglePhone] = useState('085710006762');
  const [googleExtra, setGoogleExtra] = useState('');

  // Registration fields (strictly Pembeli or Supplier)
  const [regRole, setRegRole] = useState<'pembeli' | 'supplier'>('pembeli');
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regExtra, setRegExtra] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setErrorMsg('Username/Email dan password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onPasswordLogin({
        role: selectedRole,
        identifier: trimmedUser,
        password,
      });
      if (!result.ok) {
        const msg =
          result.error ||
          `Akun tidak ditemukan atau password salah untuk peran ${selectedRole.toUpperCase()}.`;
        setErrorMsg(msg);
        onNotify('error', msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!regName.trim() || !regUsername.trim() || !regEmail.trim() || !regPassword || !regPhone.trim()) {
      setErrorMsg('Nama lengkap, username, email aktif, password, dan nomor HP wajib diisi.');
      return;
    }
    if (!regEmail.includes('@') || !regEmail.includes('.')) {
      setErrorMsg('Masukkan format email aktif yang valid (contoh: nama@gmail.com).');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Password minimal 6 karakter agar dapat tersimpan di Firebase Cloud.');
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === regUsername.trim().toLowerCase())) {
      setErrorMsg('Username sudah digunakan, silakan pilih username lain.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onRegister({
        name: regName.trim(),
        username: regUsername.trim(),
        password: regPassword,
        role: regRole,
        phone: regPhone.trim(),
        email: regEmail.trim().toLowerCase(),
        address: regRole === 'pembeli' ? regExtra.trim() : undefined,
        companyName: regRole === 'supplier' ? regExtra.trim() || regName.trim() : undefined,
      });
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
        onNotify('error', res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!googlePhone.trim() || googlePhone.trim().length < 4) {
      setErrorMsg('Nomor HP / WhatsApp minimal 4 karakter.');
      return;
    }
    await onCompleteGoogleSignup(googleRole, {
      phone: googlePhone.trim(),
      address: googleRole === 'pembeli' ? googleExtra.trim() : undefined,
      companyName: googleRole === 'supplier' ? googleExtra.trim() : undefined,
    });
  };

  return (
    <div className="bg-grade-hero relative min-h-screen overflow-hidden px-4 py-8 sm:px-6 lg:px-8">
      <FloatingBubblesLayer />

      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-sky-300/25 blur-3xl dark:bg-sky-700/20"
        animate={{ scale: [1, 1.07, 1], opacity: [0.45, 0.7, 0.45] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: EASE_SMOOTH }}
        className="relative z-10 mx-auto max-w-5xl"
      >
        <div className="mb-6 flex items-center justify-between gap-2">
          <motion.button
            type="button"
            onClick={onBackToLanding}
            whileHover={{ x: -2 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/85 px-3.5 py-2 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white sm:px-4 sm:text-sm dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Kembali ke Beranda</span>
            <span className="sm:hidden">Kembali</span>
          </motion.button>

          <div className="flex items-center gap-2">
            <div ref={onMusicSlotRef} className="relative flex items-center shrink-0" />

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Ubah tema warna"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/85 px-3 py-2 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white sm:px-3.5 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {darkMode ? 'Mode Terang' : 'Mode Gelap'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Left Interactive 3D Showcase Brand Card (Desktop) */}
          <div className="hidden lg:col-span-5 lg:flex">
            <TiltCard
              initialAnimate
              maxTilt={5.5}
              glowColor="rgba(56, 189, 248, 0.22)"
              className="flex w-full flex-col justify-between overflow-hidden rounded-3xl border border-sky-200/60 bg-gradient-to-br from-sky-600 via-sky-700 to-indigo-800 p-8 text-white shadow-xl shadow-sky-900/20 dark:border-sky-800/60 dark:from-sky-900 dark:via-slate-900 dark:to-indigo-950"
            >
              <div>
                <div className="flex items-center gap-4">
                  <SmilingLaundryMascot className="animate-gentle-bob h-16 w-16 shrink-0" />
                  <div>
                    <p className="font-display text-2xl font-bold tracking-tight">
                      Hura Hura Laundry
                    </p>
                    <p className="text-xs font-medium text-sky-100/90">
                      Cucian Bersih, Hati Hura Hura!
                    </p>
                  </div>
                </div>

                <h2 className="font-heading mt-8 text-2xl font-bold leading-snug text-white">
                  Satu Portal untuk Pelanggan, Supplier, Admin &amp; Owner
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-sky-100/85">
                  Pantau progres cucian real-time, kelola pasokan bahan baku, hingga analisis titik
                  impas dan utilitas mesin secara otomatis.
                </p>

                <ul className="mt-7 space-y-3.5 text-sm text-sky-50">
                  {[
                    'Pelacakan 6 tahap cucian & invoice digital otomatis',
                    'Pendaftaran Pembeli & Supplier langsung tersimpan di Cloud',
                    'Kontrol stok bahan EOQ & jadwal karyawan terintegrasi',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 border-t border-white/15 pt-5 text-xs text-sky-100/80">
                Sleman, Yogyakarta · Buka Setiap Hari 07:00 – 21:00
              </div>
            </TiltCard>
          </div>

          {/* Right Auth Form Card */}
          <div className="surface-card rounded-3xl border border-slate-200/85 p-6 backdrop-blur-xl sm:p-8 lg:col-span-7 dark:border-slate-800/85">
            <div className="mb-6 flex items-center gap-3.5 border-b border-slate-200/80 pb-5 lg:hidden dark:border-slate-800">
              <SmilingLaundryMascot className="h-14 w-14 shrink-0" />
              <div>
                <h1 className="font-display text-2xl font-bold text-sky-600 dark:text-sky-400">
                  Hura Hura Laundry
                </h1>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Cucian Bersih, Hati Hura Hura!
                </p>
              </div>
            </div>

            {pendingGoogleEmail ? (
              <motion.form
                key="google-onboarding"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                onSubmit={handleGoogleOnboardingSubmit}
                className="space-y-4"
              >
                <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-900 dark:bg-sky-950/40">
                  <p className="text-sm font-bold text-sky-900 dark:text-sky-200">
                    Lengkapi Profil Cloud ({pendingGoogleEmail})
                  </p>
                  <p className="mt-1 text-xs text-sky-700 dark:text-sky-300">
                    Pilih peran Anda untuk menyimpan data secara real-time di Firebase Firestore.
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setGoogleRole('pembeli')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                      googleRole === 'pembeli'
                        ? 'border-sky-600 bg-gradient-to-r from-sky-600 to-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" />
                    Pembeli
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoogleRole('supplier')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                      googleRole === 'supplier'
                        ? 'border-pink-600 bg-gradient-to-r from-pink-600 to-rose-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                    Supplier
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="google-phone"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    id="google-phone"
                    type="tel"
                    value={googlePhone}
                    onChange={(e) => setGooglePhone(e.target.value)}
                    placeholder="0857xxxxxxxx"
                    className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="google-extra"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {googleRole === 'pembeli' ? 'Alamat Antar-Jemput' : 'Nama Perusahaan Supplier'}
                  </label>
                  <input
                    id="google-extra"
                    type="text"
                    value={googleExtra}
                    onChange={(e) => setGoogleExtra(e.target.value)}
                    placeholder={
                      googleRole === 'pembeli' ? 'Jl. Nologaten, Sleman' : 'CV Wangi Sentosa'
                    }
                    className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => void onCancelGoogleSignup()}
                    className="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={googleLoading}
                    className="flex-1 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:from-sky-500 hover:to-indigo-500 disabled:opacity-60"
                  >
                    {googleLoading ? 'Menyimpan...' : 'Simpan & Masuk'}
                  </button>
                </div>
              </motion.form>
            ) : (
              <>
                <motion.button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void onGoogleLogin()}
                  whileHover={{ y: -1, scale: 1.005 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                  className="mb-5 flex w-full items-center justify-center gap-2.5 rounded-2xl border border-sky-300/60 bg-gradient-to-r from-sky-600 via-sky-600 to-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-sky-600/20 transition-all hover:from-sky-500 hover:to-indigo-500 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  {googleLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google (Firebase Cloud)'}
                </motion.button>

                <div className="relative mb-5 flex items-center justify-center">
                  <div className="h-px w-full bg-slate-200 dark:bg-slate-800" />
                  <span className="bg-transparent px-3 text-xs font-medium text-slate-500 whitespace-nowrap dark:text-slate-400">
                    atau masuk / daftar dengan Email &amp; Password
                  </span>
                  <div className="h-px w-full bg-slate-200 dark:bg-slate-800" />
                </div>

                <div className="relative flex items-center gap-1.5 rounded-2xl bg-slate-100/90 p-1.5 sm:gap-2 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                    }}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-1 sm:gap-2 sm:px-4 sm:text-sm ${
                      mode === 'login'
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {mode === 'login' && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-xl bg-white shadow-sm dark:bg-slate-900"
                      />
                    )}
                    <LogIn className="h-4 w-4 shrink-0" />
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                    }}
                    className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:gap-2 sm:px-4 sm:text-sm ${
                      mode === 'register'
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {mode === 'register' && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-xl bg-white shadow-sm dark:bg-slate-900"
                      />
                    )}
                    <UserPlus className="h-4 w-4 shrink-0" />
                    Daftar Pembeli / Supplier
                  </button>
                </div>

                {errorMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {errorMsg}
                  </motion.div>
                )}

                <AnimatePresence mode="wait" initial={false}>
                  {mode === 'login' ? (
                    <motion.form
                      key="login-form"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                      onSubmit={handleLoginSubmit}
                      className="mt-6 space-y-5"
                    >
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Pilih Peran Pengguna
                        </label>
                        <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          {ROLE_OPTIONS.map((opt) => (
                            <button
                              key={opt.role}
                              type="button"
                              onClick={() => setSelectedRole(opt.role)}
                              className={`relative z-10 flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 px-3 py-3 text-xs font-semibold transition-colors dark:border-slate-700 ${
                                selectedRole === opt.role
                                  ? 'text-white'
                                  : 'bg-white/90 text-slate-700 hover:border-sky-400 dark:bg-slate-800/80 dark:text-slate-200'
                              }`}
                            >
                              {selectedRole === opt.role && (
                                <motion.span
                                  layoutId="auth-role-pill"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  className="absolute -inset-px -z-10 rounded-2xl border border-sky-500 bg-gradient-to-br from-sky-600 to-indigo-600 shadow-sm"
                                />
                              )}
                              {opt.icon}
                              <span>{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="login-username"
                          className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Username atau Email
                        </label>
                        <input
                          id="login-username"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Masukkan username atau email Anda"
                          className="mt-1.5 w-full rounded-2xl border border-slate-300/90 bg-white px-4 py-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950/90 dark:text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="login-password"
                          className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Password
                        </label>
                        <input
                          id="login-password"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan password Anda"
                          className="mt-1.5 w-full rounded-2xl border border-slate-300/90 bg-white px-4 py-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950/90 dark:text-white"
                        />
                      </div>

                      <motion.button
                        type="submit"
                        disabled={submitting}
                        whileHover={{ y: -1, scale: 1.005 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                        className="w-full rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:from-sky-500 hover:to-indigo-500 disabled:opacity-60"
                      >
                        {submitting
                          ? 'Memproses...'
                          : `Masuk sebagai ${ROLE_OPTIONS.find((r) => r.role === selectedRole)?.label}`}
                      </motion.button>
                    </motion.form>
                  ) : (
                    <motion.form
                      key="register-form"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                      onSubmit={handleRegisterSubmit}
                      className="mt-6 space-y-4"
                    >
                      <div>
                        <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Daftar Sebagai
                        </span>
                        <div className="mt-2 grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setRegRole('pembeli')}
                            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                              regRole === 'pembeli'
                                ? 'border-sky-600 bg-gradient-to-r from-sky-600 to-indigo-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <UserCheck className="h-4 w-4" />
                            Pembeli Baru
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegRole('supplier')}
                            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                              regRole === 'supplier'
                                ? 'border-pink-600 bg-gradient-to-r from-pink-600 to-rose-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <Truck className="h-4 w-4" />
                            Supplier Bahan
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="reg-name"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            Nama Lengkap
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            placeholder="Contoh: Dina Mariana"
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-phone"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            Nomor HP / WhatsApp
                          </label>
                          <input
                            id="reg-phone"
                            type="tel"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="0857xxxxxxxx"
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="reg-username"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            Username
                          </label>
                          <input
                            id="reg-username"
                            type="text"
                            value={regUsername}
                            onChange={(e) => setRegUsername(e.target.value)}
                            placeholder="Username unik"
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-password"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            Password
                          </label>
                          <input
                            id="reg-password"
                            type="password"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Minimal 6 karakter"
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="reg-email"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            Email Aktif (untuk Login)
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="nama@gmail.com"
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-extra"
                            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            {regRole === 'pembeli' ? 'Alamat Antar-Jemput' : 'Nama Perusahaan Supplier'}
                          </label>
                          <input
                            id="reg-extra"
                            type="text"
                            value={regExtra}
                            onChange={(e) => setRegExtra(e.target.value)}
                            placeholder={
                              regRole === 'pembeli' ? 'Jl. Nologaten, Sleman' : 'CV Maju Bersih'
                            }
                            className="mt-1.5 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                      </div>

                      <motion.button
                        type="submit"
                        disabled={submitting}
                        whileHover={{ y: -1, scale: 1.005 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                        className="w-full rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:from-sky-500 hover:to-indigo-500 disabled:opacity-60"
                      >
                        {submitting ? 'Menyimpan ke Database...' : 'Daftar & Masuk Otomatis'}
                      </motion.button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
