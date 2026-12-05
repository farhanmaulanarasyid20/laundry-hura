import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { LogOut, Moon, Sun, Menu, X } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseAuthUser,
} from 'firebase/auth';
import type {
  AppState,
  Employee,
  MaterialItem,
  Order,
  OrderStatus,
  PaymentMethod,
  User,
  UserRole,
} from './types/laundry';
import {
  loadAppState,
  loadSessionUser,
  mergeUsersPreservingLocalPasswords,
  resetAppState,
  saveAppState,
  saveSessionUser,
  THEME_KEY,
} from './utils/laundryStore';
import { BOOTSTRAPPED_OWNER_EMAIL, auth, googleProvider } from './firebase';
import { calculateOrderTotal } from './utils/industrialMath';
import {
  createCloudPasswordUserProfile,
  createOrderInFirestore,
  createShipmentInFirestore,
  createUserByAdminInFirestore,
  updateCustomerPaymentMethodInFirestore,
  resetFirestoreToSeed,
  resolveOrCreateGoogleProfile,
  reviewShipmentInFirestore,
  saveEmployeeInFirestore,
  seedFirestoreIfEmpty,
  subscribeAuthenticatedWorkspace,
  subscribePublicCatalog,
  syncLocalRecordsToFirestore,
  toggleOrderPaymentInFirestore,
  toggleUserActiveInFirestore,
  updateConfigInFirestore,
  updateOrderStatusInFirestore,
  updatePublicSettingsInFirestore,
  updateServiceInFirestore,
} from './utils/firestoreSync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPage';
import { PembeliView, type PembeliTab } from './components/PembeliView';
import { SupplierView, type SupplierTab } from './components/SupplierView';
import { AdminView, type AdminTab } from './components/AdminView';
import { OwnerView, type OwnerTab } from './components/OwnerView';
import { ToastContainer, type ToastMessage } from './components/ToastContainer';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';

type Screen = 'landing' | 'auth' | 'dashboard';
type OwnerWorkspaceMode = 'owner' | 'admin' | 'pembeli' | 'supplier';

const ROLE_LABELS: Record<UserRole, string> = {
  pembeli: 'Pembeli',
  supplier: 'Supplier',
  admin: 'Admin',
  owner: 'Owner',
};

function AppContent() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const initial = loadAppState();
    return loadSessionUser(initial.users);
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<FirebaseAuthUser | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [screen, setScreen] = useState<Screen>(() => {
    const params = new URLSearchParams(window.location.search);
    if (loadSessionUser(loadAppState().users)) return 'dashboard';
    if (params.get('autostart') === '1') return 'auth';
    return 'landing';
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [musicSlotEl, setMusicSlotEl] = useState<HTMLDivElement | null>(null);

  // Per-role navigation tabs
  const [pembeliTab, setPembeliTab] = useState<PembeliTab>('layanan');
  const [supplierTab, setSupplierTab] = useState<SupplierTab>('input');
  const [adminTab, setAdminTab] = useState<AdminTab>('ringkasan');
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('eksekutif');
  const [ownerScope, setOwnerScope] = useState<OwnerWorkspaceMode>('owner');

  const stateRef = useRef(state);
  const suppressAuthObserverRef = useRef(false);
  const syncedUidRef = useRef<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const isCloudSession = Boolean(
    authReady && firebaseUser && currentUser && currentUser.uid === firebaseUser.uid
  );

  const notify = (type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  useEffect(() => {
    stateRef.current = state;
    saveAppState(state);
  }, [state]);

  // Public catalog subscription (non-PII services & store info)
  useEffect(() => {
    const unsub = subscribePublicCatalog(
      (services) => {
        setState((prev) => ({ ...prev, services }));
      },
      (settings) => {
        setState((prev) => ({ ...prev, settings }));
      }
    );
    return () => unsub();
  }, []);

  const prepareCloudAdminSession = async (user: User) => {
    if (user.role !== 'owner' && user.role !== 'admin') return;
    await seedFirestoreIfEmpty(user);
    if (syncedUidRef.current !== (user.uid || user.id)) {
      syncedUidRef.current = user.uid || user.id;
      const syncRes = await syncLocalRecordsToFirestore(user, stateRef.current);
      if (syncRes.syncedCount > 0) {
        notify('info', `${syncRes.syncedCount} data lokal ikut tersimpan ke Firebase Cloud.`);
      }
    }
  };

  // Track Firebase Auth readiness & resolve profile
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        syncedUidRef.current = null;
        setPendingGoogleUser(null);
        return;
      }

      if (suppressAuthObserverRef.current) {
        return;
      }

      try {
        const res = await resolveOrCreateGoogleProfile(fbUser);
        if (res.needsRoleSelection) {
          setPendingGoogleUser(fbUser);
          setScreen('auth');
          return;
        }
        if (res.user) {
          if (!res.user.active) {
            notify('error', 'Akun ini sedang dinonaktifkan oleh Admin.');
            await signOut(auth);
            return;
          }
          await prepareCloudAdminSession(res.user);
          setPendingGoogleUser(null);
          setCurrentUser(res.user);
          saveSessionUser(res.user.id);
          setOwnerScope('owner');
          setScreen('dashboard');
        }
      } catch (error) {
        setFatalError(error instanceof Error ? error : new Error(String(error)));
      }
    });

    return () => unsub();
  }, []);

  // Attach role-scoped Firestore real-time listeners ONLY when authenticated with Firebase
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser || currentUser.uid !== firebaseUser.uid) {
      return;
    }

    const unsub = subscribeAuthenticatedWorkspace(currentUser, {
      onOrders: (orders) => setState((prev) => ({ ...prev, orders })),
      onMaterials: (materials) => setState((prev) => ({ ...prev, materials })),
      onShipments: (shipments) => setState((prev) => ({ ...prev, shipments })),
      onUsers: (users) =>
        setState((prev) => ({
          ...prev,
          users: mergeUsersPreservingLocalPasswords(users, prev.users),
        })),
      onEmployees: (employees) => setState((prev) => ({ ...prev, employees })),
      onWeeklyHistory: (weeklyHistory) => setState((prev) => ({ ...prev, weeklyHistory })),
      onCosts: (costs) => setState((prev) => ({ ...prev, costs })),
      onCapacity: (capacity) => setState((prev) => ({ ...prev, capacity })),
    });

    return () => unsub();
  }, [authReady, firebaseUser, currentUser]);

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await resolveOrCreateGoogleProfile(cred.user);
      if (res.needsRoleSelection) {
        setPendingGoogleUser(cred.user);
        notify('info', 'Pilih peran Pembeli atau Supplier untuk menyelesaikan pendaftaran.');
      } else if (res.user) {
        await prepareCloudAdminSession(res.user);
        setCurrentUser(res.user);
        saveSessionUser(res.user.id);
        setOwnerScope('owner');
        setScreen('dashboard');
        notify('success', `Selamat datang, ${res.user.name} (${ROLE_LABELS[res.user.role]})!`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal masuk dengan Google.';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        // User closed popup manually
      } else if (msg.includes('popup-blocked')) {
        notify('error', 'Popup login Google diblokir browser. Izinkan popup lalu coba lagi.');
      } else if (msg.includes('unauthorized-domain')) {
        notify('error', 'Domain ini belum diizinkan di Firebase Auth Authorized Domains.');
      } else if (msg.includes('operationType')) {
        setFatalError(error instanceof Error ? error : new Error(msg));
      } else {
        notify('error', 'Login Google gagal. Pastikan popup diizinkan lalu coba lagi.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCompleteGoogleSignup = async (
    role: 'pembeli' | 'supplier',
    extra: { phone: string; address?: string; companyName?: string }
  ) => {
    if (!pendingGoogleUser) return;
    setGoogleLoading(true);
    try {
      const res = await resolveOrCreateGoogleProfile(pendingGoogleUser, role, extra);
      if (res.user) {
        setPendingGoogleUser(null);
        setCurrentUser(res.user);
        saveSessionUser(res.user.id);
        setScreen('dashboard');
        notify('success', `Akun Cloud ${ROLE_LABELS[res.user.role]} berhasil dibuat!`);
      }
    } catch (error) {
      setFatalError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCancelGoogleSignup = async () => {
    setPendingGoogleUser(null);
    await signOut(auth);
  };

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    saveSessionUser(user.id);
    setOwnerScope('owner');
    setScreen('dashboard');
    setMobileMenuOpen(false);
    notify('success', `Selamat datang, ${user.name} (${ROLE_LABELS[user.role]})!`);
  };

  const handlePasswordLogin = async ({
    role,
    identifier,
    password,
  }: {
    role: UserRole;
    identifier: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = identifier.trim();
    const matchedLocal = stateRef.current.users.find(
      (u) =>
        (u.username.toLowerCase() === trimmed.toLowerCase() ||
          u.email.toLowerCase() === trimmed.toLowerCase()) &&
        u.role === role
    );
    const emailCandidate = trimmed.includes('@')
      ? trimmed
      : matchedLocal?.email || `${trimmed}@hurahura.id`;

    if (password.length >= 6) {
      suppressAuthObserverRef.current = true;
      try {
        const cred = await signInWithEmailAndPassword(auth, emailCandidate, password);
        const res = await resolveOrCreateGoogleProfile(cred.user);
        if (res.user) {
          if (!res.user.active) {
            await signOut(auth);
            return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin.' };
          }
          await prepareCloudAdminSession(res.user);
          setPendingGoogleUser(null);
          handleLogin(res.user);
          return { ok: true };
        }
      } catch {
        // Fall through to local demo accounts if Firebase Auth user doesn't exist or provider is off
      } finally {
        suppressAuthObserverRef.current = false;
      }
    }

    if (trimmed.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()) {
      return {
        ok: false,
        error: `Akun Owner (${BOOTSTRAPPED_OWNER_EMAIL}) masuk lewat tombol biru "Masuk dengan Google (Firebase Cloud)" di atas.`,
      };
    }

    const hydratedUsers = mergeUsersPreservingLocalPasswords(stateRef.current.users);
    const foundLocal = hydratedUsers.find(
      (u) =>
        (u.username.toLowerCase() === trimmed.toLowerCase() ||
          u.email.toLowerCase() === trimmed.toLowerCase()) &&
        u.password === password &&
        u.role === role
    );

    if (!foundLocal) {
      const matchedOtherRole = hydratedUsers.find(
        (u) =>
          (u.username.toLowerCase() === trimmed.toLowerCase() ||
            u.email.toLowerCase() === trimmed.toLowerCase()) &&
          u.password === password
      );
      if (matchedOtherRole) {
        return {
          ok: false,
          error: `Akun "${trimmed}" terdaftar sebagai peran ${matchedOtherRole.role.toUpperCase()}. Klik kotak peran ${matchedOtherRole.role.toUpperCase()} di atas lalu tekan Masuk.`,
        };
      }
      return {
        ok: false,
        error: `Akun tidak ditemukan atau password salah untuk peran ${role.toUpperCase()}.`,
      };
    }
    if (!foundLocal.active) {
      return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin.' };
    }

    handleLogin(foundLocal);
    return { ok: true };
  };

  const handleLogout = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    syncedUidRef.current = null;
    setPendingGoogleUser(null);
    setCurrentUser(null);
    saveSessionUser(null);
    setScreen('auth');
    setMobileMenuOpen(false);
    notify('info', 'Anda telah keluar dari sistem.');
  };

  const handleAdminCreateUser = (payload: Omit<User, 'id' | 'active' | 'createdAt'>): User => {
    const newUser: User = {
      ...payload,
      id: `usr-${Date.now()}`,
      active: true,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
    }));
    if (isCloudSession) {
      void createUserByAdminInFirestore(newUser, currentUser?.role === 'owner').catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    return newUser;
  };

  const handleSelfRegister = async (
    payload: Omit<User, 'id' | 'active' | 'createdAt'>
  ): Promise<{ ok: boolean; error?: string }> => {
    const rawPassword = payload.password ?? '';
    if (rawPassword.length < 6) {
      return { ok: false, error: 'Password minimal 6 karakter.' };
    }
    suppressAuthObserverRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, payload.email, rawPassword);
      await updateProfile(cred.user, { displayName: payload.name });
      const cloudUser = await createCloudPasswordUserProfile(cred.user, payload);
      setState((prev) => ({
        ...prev,
        users: [...prev.users, cloudUser],
      }));
      setFirebaseUser(cred.user);
      setAuthReady(true);
      handleLogin(cloudUser);
      notify('success', `Akun ${ROLE_LABELS[cloudUser.role]} berhasil disimpan ke Firebase Cloud!`);
      return { ok: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('email-already-in-use')) {
        return {
          ok: false,
          error: 'Email ini sudah terdaftar di Firebase. Silakan masuk lewat tab Masuk.',
        };
      }
      if (msg.includes('invalid-email')) {
        return { ok: false, error: 'Format email tidak valid. Gunakan email aktif seperti nama@gmail.com.' };
      }
      if (msg.includes('weak-password')) {
        return { ok: false, error: 'Password minimal 6 karakter.' };
      }
      if (msg.includes('operation-not-allowed')) {
        const localUser = handleAdminCreateUser(payload);
        handleLogin(localUser);
        notify(
          'info',
          'Akun dibuat di browser (aktifkan Email/Password di Firebase Console agar tersimpan langsung saat daftar, atau sinkronkan lewat Owner).'
        );
        return { ok: true };
      }
      return { ok: false, error: 'Gagal mendaftarkan akun ke Firebase. Silakan coba lagi.' };
    } finally {
      suppressAuthObserverRef.current = false;
    }
  };

  // Pembeli actions
  const handleCreateOrder = (payload: {
    serviceId: string;
    quantity: number;
    pickupDelivery: boolean;
    notes: string;
    paymentMethod: PaymentMethod;
  }): Order => {
    const svc = state.services.find((s) => s.id === payload.serviceId) ?? state.services[0];
    const deliveryFee = payload.pickupDelivery ? state.settings.deliveryFee : 0;
    const totalPrice = calculateOrderTotal(
      svc.price,
      payload.quantity,
      payload.pickupDelivery,
      state.settings.deliveryFee
    );
    const now = Date.now();
    const estDone = new Date(now + svc.estimatedHours * 3600 * 1000).toISOString();
    const invoiceNum = `INV-HH-${String(202620 + state.orders.length)}`;

    const newOrder: Order = {
      id: `ord-${now}`,
      invoiceNumber: invoiceNum,
      customerId: currentUser?.uid || currentUser?.id || 'usr-pembeli-1',
      customerName: currentUser?.name ?? 'Pelanggan',
      customerPhone: currentUser?.phone ?? '-',
      serviceId: svc.id,
      serviceName: svc.name,
      unit: svc.unit,
      quantity: payload.quantity,
      unitPrice: svc.price,
      pickupDelivery: payload.pickupDelivery,
      deliveryFee,
      totalPrice,
      notes: payload.notes,
      status: 'Diterima',
      paymentMethod: payload.paymentMethod,
      paymentStatus: 'Belum Bayar',
      createdAt: new Date(now).toISOString(),
      estimatedDoneAt: estDone,
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
    }));
    if (isCloudSession) {
      void createOrderInFirestore(newOrder).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    return newOrder;
  };

  const handlePayOrder = (orderId: string, method: PaymentMethod) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentMethod: method,
            }
          : o
      ),
    }));
    if (isCloudSession) {
      void updateCustomerPaymentMethodInFirestore(orderId, method).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify(
      'info',
      `Metode pembayaran ${method} tersimpan. Status akan menjadi Lunas setelah diverifikasi Admin.`
    );
  };

  // Supplier actions
  const handleSubmitShipment = (payload: {
    materialName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    deliveryDate: string;
    batchNumber: string;
    notes: string;
  }) => {
    const matchedMat = state.materials.find(
      (m) => m.name.toLowerCase() === payload.materialName.toLowerCase()
    );
    const newShipment = {
      id: `shp-${Date.now()}`,
      batchNumber: payload.batchNumber,
      supplierId: currentUser?.uid || currentUser?.id || 'usr-supplier-1',
      supplierName: currentUser?.companyName || currentUser?.name || 'Supplier',
      materialId: matchedMat?.id,
      materialName: payload.materialName,
      quantity: payload.quantity,
      unit: payload.unit,
      unitPrice: payload.unitPrice,
      totalValue: Math.round(payload.quantity * payload.unitPrice),
      deliveryDate: payload.deliveryDate,
      status: 'Menunggu' as const,
      notes: payload.notes,
    };

    setState((prev) => ({
      ...prev,
      shipments: [newShipment, ...prev.shipments],
    }));
    if (isCloudSession) {
      void createShipmentInFirestore(newShipment).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  // Admin actions
  const handleUpdateOrderStatus = (orderId: string, newStatus: OrderStatus) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: newStatus,
              completedAt: newStatus === 'Selesai' ? new Date().toISOString() : undefined,
            }
          : o
      ),
    }));
    if (isCloudSession) {
      void updateOrderStatusInFirestore(orderId, newStatus).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('success', `Status pesanan diperbarui ke "${newStatus}".`);
  };

  const handleToggleOrderPayment = (orderId: string) => {
    const target = state.orders.find((o) => o.id === orderId);
    const nextStatus = target?.paymentStatus === 'Lunas' ? 'Belum Bayar' : 'Lunas';
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentStatus: nextStatus,
              paidAt: nextStatus === 'Lunas' ? new Date().toISOString() : undefined,
            }
          : o
      ),
    }));
    if (isCloudSession) {
      void toggleOrderPaymentInFirestore(orderId, nextStatus).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('info', 'Status pembayaran pesanan diperbarui.');
  };

  const handleUpdateService = (serviceId: string, price: number, estimatedHours: number) => {
    let updatedService = state.services.find((s) => s.id === serviceId);
    if (updatedService) {
      updatedService = { ...updatedService, price, estimatedHours };
    }
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === serviceId ? { ...s, price, estimatedHours } : s
      ),
    }));
    if (isCloudSession && updatedService) {
      void updateServiceInFirestore(updatedService).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const handleReviewShipment = (shipmentId: string, decision: 'Disetujui' | 'Ditolak') => {
    const target = state.shipments.find((s) => s.id === shipmentId);
    if (!target || target.status !== 'Menunggu') return;

    let cloudMaterialToWrite: MaterialItem | undefined;
    if (decision === 'Disetujui') {
      const existingMat = state.materials.find(
        (m) =>
          m.id === target.materialId ||
          m.name.toLowerCase() === target.materialName.toLowerCase()
      );
      if (existingMat) {
        cloudMaterialToWrite = {
          ...existingMat,
          stock: existingMat.stock + target.quantity,
          unitPrice: target.unitPrice,
          lastUpdated: new Date().toISOString(),
        };
      } else {
        cloudMaterialToWrite = {
          id: `mat-${Date.now()}`,
          name: target.materialName,
          unit: target.unit,
          stock: target.quantity,
          unitPrice: target.unitPrice,
          dailyUsageAvg: 2,
          dailyUsageStd: 0.5,
          leadTimeDays: 3,
          orderingCost: 35000,
          holdingCostPerYear: 4000,
          supplierId: target.supplierId,
          supplierName: target.supplierName,
          lastUpdated: new Date().toISOString(),
        };
      }
    }

    setState((prev) => {
      const updatedShipments = prev.shipments.map((s) =>
        s.id === shipmentId
          ? {
              ...s,
              status: decision,
              reviewedBy: currentUser?.name ?? 'Admin',
              reviewedAt: new Date().toISOString(),
            }
          : s
      );

      let updatedMaterials = prev.materials;
      if (decision === 'Disetujui' && cloudMaterialToWrite) {
        const matIndex = prev.materials.findIndex((m) => m.id === cloudMaterialToWrite!.id);
        if (matIndex >= 0) {
          updatedMaterials = prev.materials.map((m, idx) =>
            idx === matIndex ? cloudMaterialToWrite! : m
          );
        } else {
          updatedMaterials = [...prev.materials, cloudMaterialToWrite];
        }
      }

      return {
        ...prev,
        shipments: updatedShipments,
        materials: updatedMaterials,
      };
    });

    if (isCloudSession) {
      void reviewShipmentInFirestore(
        shipmentId,
        decision,
        currentUser?.name ?? 'Admin',
        cloudMaterialToWrite
      ).catch((err) => setFatalError(err instanceof Error ? err : new Error(String(err))));
    }

    notify(
      decision === 'Disetujui' ? 'success' : 'info',
      decision === 'Disetujui'
        ? `Batch ${target.batchNumber} disetujui & stok bertambah +${target.quantity} ${target.unit}.`
        : `Batch ${target.batchNumber} ditolak.`
    );
  };

  const handleToggleUserActive = (userId: string) => {
    if (userId === currentUser?.id) {
      notify('error', 'Anda tidak dapat menonaktifkan akun yang sedang digunakan.');
      return;
    }
    const target = state.users.find((u) => u.id === userId);
    const nextActive = target ? !target.active : true;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, active: nextActive } : u)),
    }));
    if (isCloudSession) {
      void toggleUserActiveInFirestore(userId, nextActive).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('info', 'Status aktif pengguna diperbarui.');
  };

  const handleAddUser = (payload: {
    name: string;
    username: string;
    password: string;
    role: UserRole;
    phone: string;
    email: string;
  }) => {
    handleAdminCreateUser(payload);
  };

  // Owner actions
  const handleUpdateCosts = (patch: Partial<AppState['costs']>) => {
    const nextCosts = { ...stateRef.current.costs, ...patch };
    stateRef.current = { ...stateRef.current, costs: nextCosts };
    setState((prev) => ({ ...prev, costs: { ...prev.costs, ...patch } }));
    if (isCloudSession) {
      void updateConfigInFirestore('costs', nextCosts).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const handleUpdateCapacity = (patch: Partial<AppState['capacity']>) => {
    const nextCapacity = { ...stateRef.current.capacity, ...patch };
    stateRef.current = { ...stateRef.current, capacity: nextCapacity };
    setState((prev) => ({ ...prev, capacity: { ...prev.capacity, ...patch } }));
    if (isCloudSession) {
      void updateConfigInFirestore('capacity', nextCapacity).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const handleAddEmployee = (emp: Omit<Employee, 'id'>) => {
    const created: Employee = { ...emp, id: `emp-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, created],
    }));
    if (isCloudSession) {
      void saveEmployeeInFirestore(created).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const handleToggleEmployeeStatus = (id: string) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;
    const updated: Employee = {
      ...target,
      status: target.status === 'Aktif' ? 'Cuti' : 'Aktif',
    };
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === id ? updated : e)),
    }));
    if (isCloudSession) {
      void saveEmployeeInFirestore(updated).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('info', 'Status karyawan diperbarui.');
  };

  const handleChangeEmployeeShift = (id: string, shift: Employee['shift']) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;
    const updated: Employee = { ...target, shift };
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === id ? updated : e)),
    }));
    if (isCloudSession) {
      void saveEmployeeInFirestore(updated).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('success', 'Jadwal shift karyawan diperbarui.');
  };

  const handleUpdateSettings = (patch: Partial<AppState['settings']>) => {
    const nextSettings = { ...stateRef.current.settings, ...patch };
    stateRef.current = { ...stateRef.current, settings: nextSettings };
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    if (isCloudSession) {
      void updatePublicSettingsInFirestore(nextSettings).catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const handleResetDemoData = () => {
    const fresh = resetAppState();
    setState(fresh);
    if (isCloudSession && currentUser?.role === 'owner') {
      void resetFirestoreToSeed().catch((err) =>
        setFatalError(err instanceof Error ? err : new Error(String(err)))
      );
    }
    notify('success', 'Data demo dikembalikan ke kondisi awal.');
  };

  const handleSyncLocalToCloud = async () => {
    if (!isCloudSession || !currentUser) {
      notify('error', 'Masuk dengan Google (Firebase Cloud) terlebih dahulu untuk sinkronisasi.');
      return;
    }
    try {
      const res = await syncLocalRecordsToFirestore(currentUser, stateRef.current);
      if (res.syncedCount > 0) {
        notify('success', `${res.syncedCount} data lokal berhasil diunggah ke Firebase Cloud.`);
      } else {
        notify('info', 'Seluruh data lokal sudah tersinkron di Firebase Cloud.');
      }
    } catch (error) {
      setFatalError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  // Compute role-specific navbar items
  const activeRole: UserRole = currentUser?.role ?? 'pembeli';
  const effectiveMode: OwnerWorkspaceMode = activeRole === 'owner' ? ownerScope : activeRole;

  const navItems: { id: string; label: string; active: boolean; onClick: () => void }[] = (() => {
    if (effectiveMode === 'pembeli') {
      return [
        { id: 'layanan', label: 'Layanan', active: pembeliTab === 'layanan', onClick: () => setPembeliTab('layanan') },
        { id: 'pesan', label: 'Buat Pesanan', active: pembeliTab === 'pesan', onClick: () => setPembeliTab('pesan') },
        { id: 'lacak', label: 'Waktu Tunggu', active: pembeliTab === 'lacak', onClick: () => setPembeliTab('lacak') },
        { id: 'pembayaran', label: 'Pembayaran', active: pembeliTab === 'pembayaran', onClick: () => setPembeliTab('pembayaran') },
        { id: 'riwayat', label: 'Riwayat', active: pembeliTab === 'riwayat', onClick: () => setPembeliTab('riwayat') },
      ];
    }
    if (effectiveMode === 'supplier') {
      return [
        { id: 'input', label: 'Input Bahan', active: supplierTab === 'input', onClick: () => setSupplierTab('input') },
        { id: 'riwayat', label: 'Riwayat Pengiriman', active: supplierTab === 'riwayat', onClick: () => setSupplierTab('riwayat') },
      ];
    }
    if (effectiveMode === 'admin') {
      return [
        { id: 'ringkasan', label: 'Ringkasan', active: adminTab === 'ringkasan', onClick: () => setAdminTab('ringkasan') },
        { id: 'pesanan', label: 'Pesanan', active: adminTab === 'pesanan', onClick: () => setAdminTab('pesanan') },
        { id: 'harga', label: 'Harga', active: adminTab === 'harga', onClick: () => setAdminTab('harga') },
        { id: 'bahan', label: 'Bahan & Stok', active: adminTab === 'bahan', onClick: () => setAdminTab('bahan') },
        { id: 'pengguna', label: 'Pengguna', active: adminTab === 'pengguna', onClick: () => setAdminTab('pengguna') },
        { id: 'laporan', label: 'Laporan', active: adminTab === 'laporan', onClick: () => setAdminTab('laporan') },
      ];
    }
    return [
      { id: 'eksekutif', label: 'Eksekutif', active: ownerTab === 'eksekutif', onClick: () => setOwnerTab('eksekutif') },
      { id: 'keuntungan', label: 'Keuntungan & BEP', active: ownerTab === 'keuntungan', onClick: () => setOwnerTab('keuntungan') },
      { id: 'operasional', label: 'Teknik Industri', active: ownerTab === 'operasional', onClick: () => setOwnerTab('operasional') },
      { id: 'rekomendasi', label: 'Rekomendasi', active: ownerTab === 'rekomendasi', onClick: () => setOwnerTab('rekomendasi') },
      { id: 'karyawan', label: 'Karyawan', active: ownerTab === 'karyawan', onClick: () => setOwnerTab('karyawan') },
      { id: 'pengaturan', label: 'Pengaturan', active: ownerTab === 'pengaturan', onClick: () => setOwnerTab('pengaturan') },
    ];
  })();

  const activeTabKey =
    effectiveMode === 'pembeli'
      ? `pembeli-${pembeliTab}`
      : effectiveMode === 'supplier'
        ? `supplier-${supplierTab}`
        : effectiveMode === 'admin'
          ? `admin-${adminTab}`
          : `owner-${ownerTab}`;

  return (
    <>
      {screen === 'landing' && (
        <motion.div
          key="screen-landing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          <LandingPage
            services={state.services}
            settings={state.settings}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onGoToLogin={() => setScreen('auth')}
            onMusicSlotRef={setMusicSlotEl}
          />
        </motion.div>
      )}

      {screen === 'auth' && (
        <motion.div
          key="screen-auth"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          <AuthPage
            users={state.users}
            darkMode={darkMode}
            googleLoading={googleLoading}
            pendingGoogleEmail={pendingGoogleUser?.email ?? null}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onBackToLanding={() => setScreen('landing')}
            onGoogleLogin={handleGoogleLogin}
            onCompleteGoogleSignup={handleCompleteGoogleSignup}
            onCancelGoogleSignup={handleCancelGoogleSignup}
            onLogin={handleLogin}
            onPasswordLogin={handlePasswordLogin}
            onRegister={handleSelfRegister}
            onNotify={notify}
            onMusicSlotRef={setMusicSlotEl}
          />
        </motion.div>
      )}

      {screen === 'dashboard' && currentUser && (
        <motion.div
          key="screen-dashboard"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="bg-grade-app min-h-screen text-slate-900 dark:text-slate-100"
        >
            {/* Role-Adaptive Top Navbar */}
            <header className="no-print sticky top-0 z-40 border-b border-slate-200/75 bg-white/85 backdrop-blur-xl dark:border-slate-800/75 dark:bg-[#070d1b]/85">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
                <div className="flex items-center gap-4">
                  <span className="font-display bg-gradient-to-r from-sky-600 to-indigo-600 bg-clip-text text-lg font-bold text-transparent whitespace-nowrap shrink-0 dark:from-sky-400 dark:to-cyan-300">
                    {state.settings.storeName}
                  </span>

                  <nav aria-label="Menu peran" className="hidden items-center gap-1 lg:flex">
                    {navItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className={`relative z-10 rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          item.active
                            ? 'font-semibold text-sky-700 dark:text-sky-300'
                            : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                        }`}
                      >
                        {item.active && (
                          <motion.span
                            layoutId="nav-active-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-sky-50 to-indigo-50 ring-1 ring-sky-200/60 dark:from-sky-950/80 dark:to-indigo-950/70 dark:ring-sky-800/60"
                          />
                        )}
                        {item.label}
                      </button>
                    ))}
                  </nav>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
                  <div className="hidden text-right sm:block">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {currentUser.name}
                    </p>
                    <p className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                      Peran: {ROLE_LABELS[currentUser.role]}
                    </p>
                  </div>

                  <div ref={setMusicSlotEl} className="relative flex items-center shrink-0" />

                  <button
                    type="button"
                    onClick={() => setDarkMode((d) => !d)}
                    aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                    className="rounded-xl border border-slate-200/90 bg-white/90 p-2 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {darkMode ? (
                      <Sun className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Moon className="h-4 w-4" />
                    )}
                  </button>

                  <motion.button
                    type="button"
                    onClick={() => void handleLogout()}
                    whileTap={{ scale: 0.97 }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((o) => !o)}
                    aria-label="Buka menu navigasi"
                    className="rounded-xl border border-slate-200 p-2 lg:hidden dark:border-slate-800"
                  >
                    {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {mobileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="border-t border-slate-200 bg-white/95 px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
                  >
                    <p className="mb-2 text-xs text-slate-500">
                      {currentUser.name} · {ROLE_LABELS[currentUser.role]}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {navItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            item.onClick();
                            setMobileMenuOpen(false);
                          }}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                            item.active
                              ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </header>

            <main className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6 lg:px-8">
              {currentUser.role === 'owner' && (
                <div className="no-print surface-card mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 px-4 py-2.5 dark:border-slate-800/80">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Akses Penuh Owner — Pilih Area Menu:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'owner', label: 'Analisis Owner' },
                        { id: 'admin', label: 'Menu Admin' },
                        { id: 'pembeli', label: 'Menu Pembeli' },
                        { id: 'supplier', label: 'Menu Supplier' },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setOwnerScope(mode.id)}
                        className={`relative z-10 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          ownerScope === mode.id
                            ? 'text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {ownerScope === mode.id && (
                          <motion.span
                            layoutId="owner-scope-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 shadow-sm"
                          />
                        )}
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTabKey}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  {effectiveMode === 'pembeli' && (
                    <PembeliView
                      currentUser={currentUser}
                      services={state.services}
                      orders={state.orders}
                      settings={state.settings}
                      activeTab={pembeliTab}
                      onChangeTab={setPembeliTab}
                      onCreateOrder={handleCreateOrder}
                      onPayOrder={handlePayOrder}
                      onNotify={notify}
                    />
                  )}

                  {effectiveMode === 'supplier' && (
                    <SupplierView
                      currentUser={currentUser}
                      materials={state.materials}
                      shipments={state.shipments}
                      activeTab={supplierTab}
                      onChangeTab={setSupplierTab}
                      onSubmitShipment={handleSubmitShipment}
                      onNotify={notify}
                    />
                  )}

                  {effectiveMode === 'admin' &&
                    (currentUser.role === 'admin' || currentUser.role === 'owner') && (
                      <AdminView
                        state={state}
                        activeTab={adminTab}
                        onUpdateOrderStatus={handleUpdateOrderStatus}
                        onToggleOrderPayment={handleToggleOrderPayment}
                        onUpdateService={handleUpdateService}
                        onReviewShipment={handleReviewShipment}
                        onToggleUserActive={handleToggleUserActive}
                        onAddUser={handleAddUser}
                        onNotify={notify}
                      />
                    )}

                  {effectiveMode === 'owner' && currentUser.role === 'owner' && (
                    <OwnerView
                      state={state}
                      darkMode={darkMode}
                      activeTab={ownerTab}
                      onUpdateCosts={handleUpdateCosts}
                      onUpdateCapacity={handleUpdateCapacity}
                      onAddEmployee={handleAddEmployee}
                      onToggleEmployeeStatus={handleToggleEmployeeStatus}
                      onChangeEmployeeShift={handleChangeEmployeeShift}
                      onUpdateSettings={handleUpdateSettings}
                      onResetDemoData={handleResetDemoData}
                      isCloudSession={isCloudSession}
                      onSyncLocalToCloud={handleSyncLocalToCloud}
                      onNotify={notify}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </motion.div>
        )}

      <BackgroundMusicPlayer
        portalTarget={musicSlotEl}
        inlineShowTitle={screen === 'landing'}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </MotionConfig>
  );
}
