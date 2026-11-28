import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User as FirebaseAuthUser } from 'firebase/auth';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { createSeedState } from '../data/seedData';
import type {
  AppState,
  CapacityConfig,
  Employee,
  MaterialItem,
  OperationalCostConfig,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ServiceItem,
  SupplierShipment,
  SystemSettings,
  User,
  UserRole,
  WeeklyDemandPoint,
} from '../types/laundry';
import { clampString, getBlueprintMaxLength, sanitizeId } from './blueprintLimits';

function normalizeTimestampToIso(value: unknown, fallbackIso: string): string {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallbackIso;
}

function toFirestoreUserPayload(user: User, isAdminCreation = false) {
  const uid = sanitizeId(user.uid || user.id, 'UserProfile', 'uid');
  const payload: Record<string, unknown> = {
    uid,
    name: clampString(user.name, getBlueprintMaxLength('UserProfile', 'name', 100), 'Pengguna').padEnd(2, ' '),
    username: clampString(user.username, getBlueprintMaxLength('UserProfile', 'username', 64), 'user').padEnd(2, ' '),
    role: isAdminCreation ? user.role : user.role === 'supplier' ? 'supplier' : 'pembeli',
    phone: clampString(user.phone, getBlueprintMaxLength('UserProfile', 'phone', 32), '085700000000').padEnd(4, '0'),
    email: clampString(user.email, getBlueprintMaxLength('UserProfile', 'email', 150), `${uid}@hurahura.id`),
    active: Boolean(user.active),
    createdAt: clampString(user.createdAt, getBlueprintMaxLength('UserProfile', 'createdAt', 64), new Date().toISOString()),
    updatedAt: serverTimestamp(),
  };
  if (user.address && user.address.trim()) {
    payload.address = clampString(user.address, getBlueprintMaxLength('UserProfile', 'address', 250));
  }
  if (user.companyName && user.companyName.trim()) {
    payload.companyName = clampString(user.companyName, getBlueprintMaxLength('UserProfile', 'companyName', 120));
  }
  return payload;
}

function toFirestoreServicePayload(service: ServiceItem) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(service.id, 'ServiceItem', 'id'),
    name: clampString(service.name, getBlueprintMaxLength('ServiceItem', 'name', 80), 'Layanan'),
    unit: service.unit,
    price: Math.max(0, Number(service.price) || 0),
    variableCostPerUnit: Math.max(0, Number(service.variableCostPerUnit) || 0),
    estimatedHours: Math.max(1, Number(service.estimatedHours) || 24),
    processingHoursPerUnit: Math.max(0.1, Number(service.processingHoursPerUnit) || 0.5),
    description: clampString(service.description, getBlueprintMaxLength('ServiceItem', 'description', 300)),
    category: service.category,
    updatedAt: serverTimestamp(),
  };
  if (typeof service.popular === 'boolean') {
    payload.popular = service.popular;
  }
  return payload;
}

function toFirestoreOrderPayload(order: Order) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(order.id, 'Order', 'id'),
    invoiceNumber: clampString(order.invoiceNumber, getBlueprintMaxLength('Order', 'invoiceNumber', 40), 'INV-HH').padEnd(3, '0'),
    customerId: sanitizeId(order.customerId, 'Order', 'customerId'),
    customerName: clampString(order.customerName, getBlueprintMaxLength('Order', 'customerName', 100), 'Pelanggan').padEnd(2, ' '),
    customerPhone: clampString(order.customerPhone, getBlueprintMaxLength('Order', 'customerPhone', 32), '-'),
    serviceId: sanitizeId(order.serviceId, 'Order', 'serviceId'),
    serviceName: clampString(order.serviceName, getBlueprintMaxLength('Order', 'serviceName', 80), 'Layanan').padEnd(2, ' '),
    unit: clampString(order.unit, getBlueprintMaxLength('Order', 'unit', 20), 'kg'),
    quantity: Math.max(1, Number(order.quantity) || 1),
    unitPrice: Math.max(0, Number(order.unitPrice) || 0),
    pickupDelivery: Boolean(order.pickupDelivery),
    deliveryFee: Math.max(0, Number(order.deliveryFee) || 0),
    totalPrice: Math.max(0, Number(order.totalPrice) || 0),
    notes: clampString(order.notes, getBlueprintMaxLength('Order', 'notes', 300)),
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: clampString(order.createdAt, getBlueprintMaxLength('Order', 'createdAt', 64), new Date().toISOString()),
    estimatedDoneAt: clampString(order.estimatedDoneAt, getBlueprintMaxLength('Order', 'estimatedDoneAt', 64), new Date().toISOString()),
    updatedAt: serverTimestamp(),
  };
  if (order.paidAt) payload.paidAt = clampString(order.paidAt, 64);
  if (order.completedAt) payload.completedAt = clampString(order.completedAt, 64);
  if (typeof order.isRework === 'boolean') payload.isRework = order.isRework;
  if (typeof order.hasComplaint === 'boolean') payload.hasComplaint = order.hasComplaint;
  return payload;
}

function toFirestoreMaterialPayload(mat: MaterialItem) {
  return {
    id: sanitizeId(mat.id, 'MaterialItem', 'id'),
    name: clampString(mat.name, getBlueprintMaxLength('MaterialItem', 'name', 100), 'Bahan'),
    unit: clampString(mat.unit, getBlueprintMaxLength('MaterialItem', 'unit', 24), 'liter'),
    stock: Math.max(0, Number(mat.stock) || 0),
    unitPrice: Math.max(0, Number(mat.unitPrice) || 0),
    dailyUsageAvg: Math.max(0, Number(mat.dailyUsageAvg) || 0),
    dailyUsageStd: Math.max(0, Number(mat.dailyUsageStd) || 0),
    leadTimeDays: Math.max(0, Number(mat.leadTimeDays) || 1),
    orderingCost: Math.max(0, Number(mat.orderingCost) || 0),
    holdingCostPerYear: Math.max(0, Number(mat.holdingCostPerYear) || 0),
    supplierId: sanitizeId(mat.supplierId, 'MaterialItem', 'supplierId'),
    supplierName: clampString(mat.supplierName, getBlueprintMaxLength('MaterialItem', 'supplierName', 120), 'Supplier'),
    lastUpdated: clampString(mat.lastUpdated, 64, new Date().toISOString()),
    updatedAt: serverTimestamp(),
  };
}

function toFirestoreShipmentPayload(shp: SupplierShipment) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(shp.id, 'SupplierShipment', 'id'),
    batchNumber: clampString(shp.batchNumber, getBlueprintMaxLength('SupplierShipment', 'batchNumber', 60), 'BATCH').padEnd(2, '0'),
    supplierId: sanitizeId(shp.supplierId, 'SupplierShipment', 'supplierId'),
    supplierName: clampString(shp.supplierName, getBlueprintMaxLength('SupplierShipment', 'supplierName', 120), 'Supplier').padEnd(2, ' '),
    materialName: clampString(shp.materialName, getBlueprintMaxLength('SupplierShipment', 'materialName', 100), 'Bahan').padEnd(2, ' '),
    quantity: Math.max(1, Number(shp.quantity) || 1),
    unit: clampString(shp.unit, getBlueprintMaxLength('SupplierShipment', 'unit', 24), 'liter'),
    unitPrice: Math.max(0, Number(shp.unitPrice) || 0),
    totalValue: Math.max(0, Number(shp.totalValue) || 0),
    deliveryDate: clampString(shp.deliveryDate, getBlueprintMaxLength('SupplierShipment', 'deliveryDate', 32), new Date().toISOString().slice(0, 10)),
    status: shp.status,
    updatedAt: serverTimestamp(),
  };
  if (shp.materialId) payload.materialId = clampString(shp.materialId, 128);
  if (shp.notes !== undefined) payload.notes = clampString(shp.notes, getBlueprintMaxLength('SupplierShipment', 'notes', 300));
  if (shp.reviewedBy) payload.reviewedBy = clampString(shp.reviewedBy, 100);
  if (shp.reviewedAt) payload.reviewedAt = clampString(shp.reviewedAt, 64);
  return payload;
}

function toFirestoreEmployeePayload(emp: Employee) {
  return {
    id: sanitizeId(emp.id, 'Employee', 'id'),
    name: clampString(emp.name, getBlueprintMaxLength('Employee', 'name', 100), 'Karyawan').padEnd(2, ' '),
    position: clampString(emp.position, getBlueprintMaxLength('Employee', 'position', 100), 'Operator').padEnd(2, ' '),
    shift: emp.shift,
    workDays: clampString(emp.workDays, getBlueprintMaxLength('Employee', 'workDays', 60), 'Senin - Sabtu'),
    phone: clampString(emp.phone, getBlueprintMaxLength('Employee', 'phone', 32), '-'),
    monthlySalary: Math.max(0, Number(emp.monthlySalary) || 0),
    status: emp.status,
    updatedAt: serverTimestamp(),
  };
}

function toFirestoreSettingsPayload(settings: SystemSettings) {
  return {
    storeName: clampString(settings.storeName, getBlueprintMaxLength('PublicSettings', 'storeName', 80), 'Hura Hura Laundry'),
    tagline: clampString(settings.tagline, getBlueprintMaxLength('PublicSettings', 'tagline', 120), 'Cucian Bersih, Hati Hura Hura!'),
    address: clampString(settings.address, getBlueprintMaxLength('PublicSettings', 'address', 250)),
    phone: clampString(settings.phone, getBlueprintMaxLength('PublicSettings', 'phone', 32), '085710006762'),
    deliveryFee: Math.max(0, Number(settings.deliveryFee) || 0),
    operatingHours: clampString(settings.operatingHours, getBlueprintMaxLength('PublicSettings', 'operatingHours', 80)),
    taxRatePct: Math.max(0, Number(settings.taxRatePct) || 0),
    serviceLevelZ: Math.max(0, Number(settings.serviceLevelZ) || 1.65),
    updatedAt: serverTimestamp(),
  };
}

const inFlightProfileResolves = new Map<string, Promise<{ user: User | null; needsRoleSelection: boolean }>>();
let inFlightSeedPromise: Promise<boolean> | null = null;

export async function resolveOrCreateGoogleProfile(
  fbUser: FirebaseAuthUser,
  chosenRole?: 'pembeli' | 'supplier',
  extra?: { phone?: string; address?: string; companyName?: string }
): Promise<{ user: User | null; needsRoleSelection: boolean }> {
  if (!chosenRole && !extra) {
    const existing = inFlightProfileResolves.get(fbUser.uid);
    if (existing) return existing;
    const promise = resolveOrCreateGoogleProfileInternal(fbUser).finally(() => {
      inFlightProfileResolves.delete(fbUser.uid);
    });
    inFlightProfileResolves.set(fbUser.uid, promise);
    return promise;
  }
  return resolveOrCreateGoogleProfileInternal(fbUser, chosenRole, extra);
}

async function resolveOrCreateGoogleProfileInternal(
  fbUser: FirebaseAuthUser,
  chosenRole?: 'pembeli' | 'supplier',
  extra?: { phone?: string; address?: string; companyName?: string }
): Promise<{ user: User | null; needsRoleSelection: boolean }> {
  const userDocPath = `users/${fbUser.uid}`;
  const isBootstrappedOwner =
    Boolean(fbUser.emailVerified) &&
    fbUser.email?.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase();

  let snap;
  try {
    snap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  if (snap.exists()) {
    const raw = snap.data() as Record<string, unknown>;
    const resolvedRole: UserRole = isBootstrappedOwner
      ? 'owner'
      : ((raw.role as UserRole) || 'pembeli');

    if (isBootstrappedOwner) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        if (!adminSnap.exists()) {
          await setDoc(doc(db, 'admins', fbUser.uid), {
            uid: fbUser.uid,
            role: 'owner',
            email: fbUser.email || BOOTSTRAPPED_OWNER_EMAIL,
            name: clampString(String(raw.name || fbUser.displayName || 'Farhan Maulana'), 100),
            grantedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `admins/${fbUser.uid}`);
      }
    }

    const user: User = {
      id: fbUser.uid,
      uid: fbUser.uid,
      name: String(raw.name || fbUser.displayName || 'Pengguna'),
      username: String(raw.username || fbUser.email?.split('@')[0] || 'user'),
      role: resolvedRole,
      phone: String(raw.phone || '085710006762'),
      email: String(raw.email || fbUser.email || ''),
      address: raw.address ? String(raw.address) : undefined,
      companyName: raw.companyName ? String(raw.companyName) : undefined,
      active: raw.active !== false,
      createdAt: normalizeTimestampToIso(raw.createdAt, new Date().toISOString()),
    };
    return { user, needsRoleSelection: false };
  }

  if (!isBootstrappedOwner && !chosenRole) {
    return { user: null, needsRoleSelection: true };
  }

  const finalRole: UserRole = isBootstrappedOwner ? 'owner' : (chosenRole ?? 'pembeli');
  const displayName = clampString(
    fbUser.displayName || (isBootstrappedOwner ? 'Farhan Maulana' : 'Pengguna Google'),
    100,
    'Pengguna'
  );
  const usernameBase = (fbUser.email?.split('@')[0] || `user-${fbUser.uid.slice(0, 6)}`)
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 48);

  const newUser: User = {
    id: fbUser.uid,
    uid: fbUser.uid,
    name: displayName,
    username: usernameBase.length >= 2 ? usernameBase : `usr_${fbUser.uid.slice(0, 6)}`,
    role: finalRole,
    phone: clampString(extra?.phone || '085710006762', 32, '085710006762'),
    email: fbUser.email || `${fbUser.uid}@hurahura.id`,
    address: finalRole === 'pembeli' ? extra?.address?.trim() || 'Sleman, Yogyakarta' : undefined,
    companyName:
      finalRole === 'supplier' ? extra?.companyName?.trim() || `${displayName} Supply` : undefined,
    active: true,
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'users', fbUser.uid), toFirestoreUserPayload(newUser, isBootstrappedOwner));
    if (isBootstrappedOwner) {
      await setDoc(doc(db, 'admins', fbUser.uid), {
        uid: fbUser.uid,
        role: 'owner',
        email: newUser.email,
        name: newUser.name,
        grantedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userDocPath);
  }

  return { user: newUser, needsRoleSelection: false };
}

export async function seedFirestoreIfEmpty(currentUser: User): Promise<boolean> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'owner') return false;
  if (inFlightSeedPromise) return inFlightSeedPromise;

  inFlightSeedPromise = (async () => {
    let existingServices: Set<string> = new Set();
    let existingUsers: Set<string> = new Set();
    let existingMaterials: Set<string> = new Set();
    let existingShipments: Set<string> = new Set();
    let existingEmployees: Set<string> = new Set();
    let existingWeekly: Set<string> = new Set();
    let existingOrders: Set<string> = new Set();
    let hasStoreSettings = false;
    let hasCostsConfig = false;
    let hasCapacityConfig = false;

    try {
      const [
        servicesSnap,
        usersSnap,
        materialsSnap,
        shipmentsSnap,
        employeesSnap,
        weeklySnap,
        ordersSnap,
        settingsSnap,
        costsSnap,
        capacitySnap,
      ] = await Promise.all([
        getDocs(collection(db, 'services')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'materials')),
        getDocs(collection(db, 'shipments')),
        getDocs(collection(db, 'employees')),
        getDocs(collection(db, 'weeklyHistory')),
        getDocs(collection(db, 'orders')),
        getDoc(doc(db, 'publicSettings', 'store')),
        getDoc(doc(db, 'configs', 'costs')),
        getDoc(doc(db, 'configs', 'capacity')),
      ]);

      existingServices = new Set(servicesSnap.docs.map((d) => d.id));
      existingUsers = new Set(usersSnap.docs.map((d) => d.id));
      existingMaterials = new Set(materialsSnap.docs.map((d) => d.id));
      existingShipments = new Set(shipmentsSnap.docs.map((d) => d.id));
      existingEmployees = new Set(employeesSnap.docs.map((d) => d.id));
      existingWeekly = new Set(weeklySnap.docs.map((d) => d.id));
      existingOrders = new Set(ordersSnap.docs.map((d) => d.id));
      hasStoreSettings = settingsSnap.exists();
      hasCostsConfig = costsSnap.exists();
      hasCapacityConfig = capacitySnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'seed-check');
    }

    const seed = createSeedState();
    const missingServices = seed.services.filter((s) => !existingServices.has(s.id));
    const missingUsers = seed.users.filter((u) => !existingUsers.has(u.id));
    const missingMaterials = seed.materials.filter((m) => !existingMaterials.has(m.id));
    const missingShipments = seed.shipments.filter((sh) => !existingShipments.has(sh.id));
    const missingEmployees = seed.employees.filter((e) => !existingEmployees.has(e.id));
    const missingWeeks = seed.weeklyHistory
      .map((wk, index) => ({ id: `week-${index + 1}`, wk }))
      .filter(({ id }) => !existingWeekly.has(id));
    const missingOrders = seed.orders.filter((o) => !existingOrders.has(o.id));

    const hasBaseWrites =
      missingServices.length > 0 ||
      missingUsers.length > 0 ||
      missingMaterials.length > 0 ||
      missingShipments.length > 0 ||
      missingEmployees.length > 0 ||
      missingWeeks.length > 0 ||
      !hasStoreSettings ||
      !hasCostsConfig ||
      !hasCapacityConfig;

    if (!hasBaseWrites && missingOrders.length === 0) {
      return false;
    }

    if (hasBaseWrites) {
      const baseBatch = writeBatch(db);
      missingServices.forEach((svc) => {
        baseBatch.set(doc(db, 'services', svc.id), toFirestoreServicePayload(svc));
      });
      missingUsers.forEach((usr) => {
        baseBatch.set(doc(db, 'users', usr.id), toFirestoreUserPayload(usr, true));
      });
      if (!hasStoreSettings) {
        baseBatch.set(doc(db, 'publicSettings', 'store'), toFirestoreSettingsPayload(seed.settings));
      }
      missingMaterials.forEach((mat) => {
        baseBatch.set(doc(db, 'materials', mat.id), toFirestoreMaterialPayload(mat));
      });
      missingShipments.forEach((shp) => {
        baseBatch.set(doc(db, 'shipments', shp.id), toFirestoreShipmentPayload(shp));
      });
      missingEmployees.forEach((emp) => {
        baseBatch.set(doc(db, 'employees', emp.id), toFirestoreEmployeePayload(emp));
      });
      missingWeeks.forEach(({ id, wk }) => {
        baseBatch.set(doc(db, 'weeklyHistory', id), {
          id,
          weekLabel: clampString(wk.weekLabel, 40),
          ordersCount: wk.ordersCount,
          revenue: wk.revenue,
          defectCount: wk.defectCount,
          sampleSize: wk.sampleSize,
          updatedAt: serverTimestamp(),
        });
      });
      if (!hasCostsConfig) {
        baseBatch.set(doc(db, 'configs', 'costs'), {
          kind: 'costs',
          payload: seed.costs,
          updatedAt: serverTimestamp(),
        });
      }
      if (!hasCapacityConfig) {
        baseBatch.set(doc(db, 'configs', 'capacity'), {
          kind: 'capacity',
          payload: seed.capacity,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await baseBatch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'batch-seed-base');
      }
    }

    if (missingOrders.length > 0) {
      const ordersBatch = writeBatch(db);
      missingOrders.forEach((ord) => {
        ordersBatch.set(doc(db, 'orders', ord.id), toFirestoreOrderPayload(ord));
      });
      try {
        await ordersBatch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'batch-seed-orders');
      }
    }

    return true;
  })().finally(() => {
    inFlightSeedPromise = null;
  });

  return inFlightSeedPromise;
}

export function subscribePublicCatalog(
  onServices: (services: ServiceItem[]) => void,
  onSettings: (settings: SystemSettings) => void
): Unsubscribe {
  const unsubServices = onSnapshot(
    collection(db, 'services'),
    (snap) => {
      if (!snap.empty) {
        const items = snap.docs.map((d) => d.data() as ServiceItem);
        onServices(items);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'services');
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'publicSettings', 'store'),
    (snap) => {
      if (snap.exists()) {
        onSettings(snap.data() as SystemSettings);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'publicSettings/store');
    }
  );

  return () => {
    unsubServices();
    unsubSettings();
  };
}

export function subscribeAuthenticatedWorkspace(
  user: User,
  handlers: {
    onOrders: (orders: Order[]) => void;
    onMaterials: (materials: MaterialItem[]) => void;
    onShipments: (shipments: SupplierShipment[]) => void;
    onUsers: (users: User[]) => void;
    onEmployees: (employees: Employee[]) => void;
    onWeeklyHistory: (weeklyHistory: WeeklyDemandPoint[]) => void;
    onCosts: (costs: OperationalCostConfig) => void;
    onCapacity: (capacity: CapacityConfig) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const uid = user.uid || user.id;

  if (user.role === 'admin' || user.role === 'owner') {
    unsubs.push(
      onSnapshot(
        collection(db, 'orders'),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as Order)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          handlers.onOrders(rows);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'materials'),
        (snap) => handlers.onMaterials(snap.docs.map((d) => d.data() as MaterialItem)),
        (error) => handleFirestoreError(error, OperationType.LIST, 'materials')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'shipments'),
        (snap) => handlers.onShipments(snap.docs.map((d) => d.data() as SupplierShipment)),
        (error) => handleFirestoreError(error, OperationType.LIST, 'shipments')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          const users = snap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              uid: String(raw.uid || d.id),
              name: String(raw.name || ''),
              username: String(raw.username || ''),
              role: (raw.role as UserRole) || 'pembeli',
              phone: String(raw.phone || ''),
              email: String(raw.email || ''),
              address: raw.address ? String(raw.address) : undefined,
              companyName: raw.companyName ? String(raw.companyName) : undefined,
              active: raw.active !== false,
              createdAt: normalizeTimestampToIso(raw.createdAt, new Date().toISOString()),
            } satisfies User;
          });
          handlers.onUsers(users);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'users')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'employees'),
        (snap) => handlers.onEmployees(snap.docs.map((d) => d.data() as Employee)),
        (error) => handleFirestoreError(error, OperationType.LIST, 'employees')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'weeklyHistory'),
        (snap) => {
          const sorted = snap.docs
            .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
            .map((d) => d.data() as WeeklyDemandPoint);
          if (sorted.length > 0) handlers.onWeeklyHistory(sorted);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'weeklyHistory')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'configs', 'costs'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { payload?: OperationalCostConfig };
            if (data.payload) handlers.onCosts(data.payload);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, 'configs/costs')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'configs', 'capacity'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { payload?: CapacityConfig };
            if (data.payload) handlers.onCapacity(data.payload);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, 'configs/capacity')
      )
    );
  } else if (user.role === 'pembeli') {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), where('customerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as Order)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          handlers.onOrders(rows);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
      )
    );
  } else if (user.role === 'supplier') {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'shipments'), where('supplierId', '==', uid)),
        (snap) => handlers.onShipments(snap.docs.map((d) => d.data() as SupplierShipment)),
        (error) => handleFirestoreError(error, OperationType.LIST, 'shipments')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'materials'), where('supplierId', '==', uid)),
        (snap) => handlers.onMaterials(snap.docs.map((d) => d.data() as MaterialItem)),
        (error) => handleFirestoreError(error, OperationType.LIST, 'materials')
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function createOrderInFirestore(order: Order): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await setDoc(doc(db, 'orders', order.id), toFirestoreOrderPayload(order));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerPaymentMethodInFirestore(
  orderId: string,
  method: PaymentMethod
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentMethod: method,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      completedAt: status === 'Selesai' ? new Date().toISOString() : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleOrderPaymentInFirestore(
  orderId: string,
  nextStatus: PaymentStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: nextStatus,
      paidAt: nextStatus === 'Lunas' ? new Date().toISOString() : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateServiceInFirestore(service: ServiceItem): Promise<void> {
  const path = `services/${service.id}`;
  try {
    await setDoc(doc(db, 'services', service.id), toFirestoreServicePayload(service), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createShipmentInFirestore(shipment: SupplierShipment): Promise<void> {
  const path = `shipments/${shipment.id}`;
  try {
    await setDoc(doc(db, 'shipments', shipment.id), toFirestoreShipmentPayload(shipment));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewShipmentInFirestore(
  shipmentId: string,
  decision: 'Disetujui' | 'Ditolak',
  reviewedBy: string,
  updatedOrNewMaterial?: MaterialItem
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'shipments', shipmentId), {
    status: decision,
    reviewedBy: clampString(reviewedBy, 100, 'Admin'),
    reviewedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
  if (decision === 'Disetujui' && updatedOrNewMaterial) {
    batch.set(
      doc(db, 'materials', updatedOrNewMaterial.id),
      toFirestoreMaterialPayload(updatedOrNewMaterial)
    );
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shipments/${shipmentId}`);
  }
}

export async function toggleUserActiveInFirestore(userId: string, active: boolean): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createUserByAdminInFirestore(
  user: User,
  grantAdminRecord = false
): Promise<void> {
  const path = `users/${user.id}`;
  try {
    await setDoc(doc(db, 'users', user.id), toFirestoreUserPayload(user, true));
    if (grantAdminRecord && (user.role === 'admin' || user.role === 'owner')) {
      const uid = sanitizeId(user.uid || user.id, 'AdminRoleRecord', 'uid');
      await setDoc(doc(db, 'admins', uid), {
        uid,
        role: user.role,
        email: clampString(user.email, 150, `${uid}@hurahura.id`),
        name: clampString(user.name, 100, 'Admin').padEnd(2, ' '),
        grantedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConfigInFirestore(
  kind: 'costs' | 'capacity',
  payload: OperationalCostConfig | CapacityConfig
): Promise<void> {
  const path = `configs/${kind}`;
  try {
    await setDoc(doc(db, 'configs', kind), {
      kind,
      payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePublicSettingsInFirestore(settings: SystemSettings): Promise<void> {
  const path = 'publicSettings/store';
  try {
    await setDoc(doc(db, 'publicSettings', 'store'), toFirestoreSettingsPayload(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveEmployeeInFirestore(emp: Employee): Promise<void> {
  const path = `employees/${emp.id}`;
  try {
    await setDoc(doc(db, 'employees', emp.id), toFirestoreEmployeePayload(emp));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetFirestoreToSeed(): Promise<void> {
  const seed = createSeedState();
  const baseBatch = writeBatch(db);
  seed.services.forEach((svc) => baseBatch.set(doc(db, 'services', svc.id), toFirestoreServicePayload(svc)));
  seed.users.forEach((usr) => baseBatch.set(doc(db, 'users', usr.id), toFirestoreUserPayload(usr, true)));
  baseBatch.set(doc(db, 'publicSettings', 'store'), toFirestoreSettingsPayload(seed.settings));
  seed.materials.forEach((mat) => baseBatch.set(doc(db, 'materials', mat.id), toFirestoreMaterialPayload(mat)));
  seed.shipments.forEach((shp) => baseBatch.set(doc(db, 'shipments', shp.id), toFirestoreShipmentPayload(shp)));
  seed.employees.forEach((emp) => baseBatch.set(doc(db, 'employees', emp.id), toFirestoreEmployeePayload(emp)));
  seed.weeklyHistory.forEach((wk, index) => {
    const id = `week-${index + 1}`;
    baseBatch.set(doc(db, 'weeklyHistory', id), {
      id,
      weekLabel: clampString(wk.weekLabel, 40),
      ordersCount: wk.ordersCount,
      revenue: wk.revenue,
      defectCount: wk.defectCount,
      sampleSize: wk.sampleSize,
      updatedAt: serverTimestamp(),
    });
  });
  baseBatch.set(doc(db, 'configs', 'costs'), {
    kind: 'costs',
    payload: seed.costs,
    updatedAt: serverTimestamp(),
  });
  baseBatch.set(doc(db, 'configs', 'capacity'), {
    kind: 'capacity',
    payload: seed.capacity,
    updatedAt: serverTimestamp(),
  });

  try {
    await baseBatch.commit();
    const ordersBatch = writeBatch(db);
    seed.orders.forEach((ord) => ordersBatch.set(doc(db, 'orders', ord.id), toFirestoreOrderPayload(ord)));
    await ordersBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-reset');
  }
}

export async function createCloudPasswordUserProfile(
  fbUser: FirebaseAuthUser,
  payload: Omit<User, 'id' | 'active' | 'createdAt'>
): Promise<User> {
  const newUser: User = {
    id: fbUser.uid,
    uid: fbUser.uid,
    name: clampString(payload.name, getBlueprintMaxLength('UserProfile', 'name', 100), 'Pengguna'),
    username: clampString(payload.username, getBlueprintMaxLength('UserProfile', 'username', 64), 'user'),
    role: payload.role === 'supplier' ? 'supplier' : 'pembeli',
    phone: clampString(payload.phone, getBlueprintMaxLength('UserProfile', 'phone', 32), '085700000000'),
    email: fbUser.email || payload.email,
    address: payload.role === 'pembeli' ? payload.address?.trim() || 'Sleman, Yogyakarta' : undefined,
    companyName:
      payload.role === 'supplier' ? payload.companyName?.trim() || `${payload.name} Supply` : undefined,
    active: true,
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'users', fbUser.uid), toFirestoreUserPayload(newUser, false));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
  }
  return newUser;
}

export async function syncLocalRecordsToFirestore(
  currentUser: User,
  localState: AppState
): Promise<{ syncedCount: number }> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'owner') {
    return { syncedCount: 0 };
  }

  let existingUsers: Set<string>;
  let existingServices: Set<string>;
  let existingOrders: Set<string>;
  let existingMaterials: Set<string>;
  let existingShipments: Set<string>;
  let existingEmployees: Set<string>;
  let existingWeekly: Set<string>;
  let hasStoreSettings = false;
  let hasCostsConfig = false;
  let hasCapacityConfig = false;

  try {
    const [
      uSnap,
      sSnap,
      oSnap,
      mSnap,
      shSnap,
      eSnap,
      wSnap,
      settingsSnap,
      costsSnap,
      capacitySnap,
    ] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'services')),
      getDocs(collection(db, 'orders')),
      getDocs(collection(db, 'materials')),
      getDocs(collection(db, 'shipments')),
      getDocs(collection(db, 'employees')),
      getDocs(collection(db, 'weeklyHistory')),
      getDoc(doc(db, 'publicSettings', 'store')),
      getDoc(doc(db, 'configs', 'costs')),
      getDoc(doc(db, 'configs', 'capacity')),
    ]);
    existingUsers = new Set(uSnap.docs.map((d) => d.id));
    existingServices = new Set(sSnap.docs.map((d) => d.id));
    existingOrders = new Set(oSnap.docs.map((d) => d.id));
    existingMaterials = new Set(mSnap.docs.map((d) => d.id));
    existingShipments = new Set(shSnap.docs.map((d) => d.id));
    existingEmployees = new Set(eSnap.docs.map((d) => d.id));
    existingWeekly = new Set(wSnap.docs.map((d) => d.id));
    hasStoreSettings = settingsSnap.exists();
    hasCostsConfig = costsSnap.exists();
    hasCapacityConfig = capacitySnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sync-local-check');
  }

  const missingServices = localState.services.filter((s) => !existingServices.has(s.id));
  const missingUsers = localState.users.filter((u) => !existingUsers.has(u.uid || u.id));
  const missingMaterials = localState.materials.filter((m) => !existingMaterials.has(m.id));
  const missingShipments = localState.shipments.filter((sh) => !existingShipments.has(sh.id));
  const missingEmployees = localState.employees.filter((e) => !existingEmployees.has(e.id));
  const missingWeeks = localState.weeklyHistory
    .map((wk, index) => ({ id: `week-${index + 1}`, wk }))
    .filter(({ id }) => !existingWeekly.has(id));

  const validServiceIds = new Set([
    ...existingServices,
    ...missingServices.map((s) => s.id),
  ]);
  const missingOrders = localState.orders.filter(
    (o) => !existingOrders.has(o.id) && validServiceIds.has(o.serviceId)
  );

  let syncedCount = 0;

  if (
    missingServices.length > 0 ||
    missingUsers.length > 0 ||
    missingMaterials.length > 0 ||
    missingShipments.length > 0 ||
    missingEmployees.length > 0 ||
    missingWeeks.length > 0 ||
    !hasStoreSettings ||
    !hasCostsConfig ||
    !hasCapacityConfig
  ) {
    const baseBatch = writeBatch(db);
    missingServices.forEach((svc) => {
      baseBatch.set(doc(db, 'services', svc.id), toFirestoreServicePayload(svc));
      syncedCount += 1;
    });
    missingUsers.forEach((usr) => {
      const targetId = sanitizeId(usr.uid || usr.id, 'UserProfile', 'uid');
      baseBatch.set(doc(db, 'users', targetId), toFirestoreUserPayload(usr, true));
      syncedCount += 1;
    });
    missingMaterials.forEach((mat) => {
      baseBatch.set(doc(db, 'materials', mat.id), toFirestoreMaterialPayload(mat));
      syncedCount += 1;
    });
    missingShipments.forEach((shp) => {
      baseBatch.set(doc(db, 'shipments', shp.id), toFirestoreShipmentPayload(shp));
      syncedCount += 1;
    });
    missingEmployees.forEach((emp) => {
      baseBatch.set(doc(db, 'employees', emp.id), toFirestoreEmployeePayload(emp));
      syncedCount += 1;
    });
    missingWeeks.forEach(({ id, wk }) => {
      baseBatch.set(doc(db, 'weeklyHistory', id), {
        id,
        weekLabel: clampString(wk.weekLabel, 40),
        ordersCount: wk.ordersCount,
        revenue: wk.revenue,
        defectCount: wk.defectCount,
        sampleSize: wk.sampleSize,
        updatedAt: serverTimestamp(),
      });
      syncedCount += 1;
    });
    if (!hasStoreSettings) {
      baseBatch.set(doc(db, 'publicSettings', 'store'), toFirestoreSettingsPayload(localState.settings));
      syncedCount += 1;
    }
    if (!hasCostsConfig) {
      baseBatch.set(doc(db, 'configs', 'costs'), {
        kind: 'costs',
        payload: localState.costs,
        updatedAt: serverTimestamp(),
      });
      syncedCount += 1;
    }
    if (!hasCapacityConfig) {
      baseBatch.set(doc(db, 'configs', 'capacity'), {
        kind: 'capacity',
        payload: localState.capacity,
        updatedAt: serverTimestamp(),
      });
      syncedCount += 1;
    }

    try {
      await baseBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-sync-local-base');
    }
  }

  if (missingOrders.length > 0) {
    const ordersBatch = writeBatch(db);
    missingOrders.forEach((ord) => {
      ordersBatch.set(doc(db, 'orders', ord.id), toFirestoreOrderPayload(ord));
      syncedCount += 1;
    });
    try {
      await ordersBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-sync-local-orders');
    }
  }

  return { syncedCount };
}
