import { createSeedState } from '../data/seedData';
import type { AppState, Order, User } from '../types/laundry';

export const STORAGE_KEY = 'hura_hura_laundry_state_v2';
export const THEME_KEY = 'hura_hura_laundry_theme_v1';
export const SESSION_KEY = 'hura_hura_laundry_session_v2';

export function mergeUsersPreservingLocalPasswords(
  incomingUsers: User[],
  existingUsers: User[] = []
): User[] {
  const seedUsers = createSeedState().users;
  const passwordByKey = new Map<string, string>();
  for (const u of [...seedUsers, ...existingUsers]) {
    if (u.password) {
      passwordByKey.set(u.id, u.password);
      passwordByKey.set(u.username.toLowerCase(), u.password);
    }
  }
  return incomingUsers.map((u) => {
    if (u.password) return u;
    const preserved = passwordByKey.get(u.id) ?? passwordByKey.get(u.username.toLowerCase());
    return preserved ? { ...u, password: preserved } : u;
  });
}

export function loadAppState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const seed = createSeedState();
    return {
      users:
        parsed.users && parsed.users.length > 0
          ? mergeUsersPreservingLocalPasswords(parsed.users, seed.users)
          : seed.users,
      services: parsed.services && parsed.services.length > 0 ? parsed.services : seed.services,
      orders: parsed.orders && parsed.orders.length > 0 ? parsed.orders : seed.orders,
      materials: parsed.materials && parsed.materials.length > 0 ? parsed.materials : seed.materials,
      shipments: parsed.shipments && parsed.shipments.length > 0 ? parsed.shipments : seed.shipments,
      costs: parsed.costs ? { ...seed.costs, ...parsed.costs } : seed.costs,
      capacity: parsed.capacity ? { ...seed.capacity, ...parsed.capacity } : seed.capacity,
      weeklyHistory:
        parsed.weeklyHistory && parsed.weeklyHistory.length > 0
          ? parsed.weeklyHistory
          : seed.weeklyHistory,
      employees: parsed.employees && parsed.employees.length > 0 ? parsed.employees : seed.employees,
      settings: parsed.settings ? { ...seed.settings, ...parsed.settings } : seed.settings,
    };
  } catch {
    return createSeedState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetAppState(): AppState {
  const seed = createSeedState();
  saveAppState(seed);
  return seed;
}

export function loadSessionUser(users: User[]): User | null {
  try {
    const userId = window.localStorage.getItem(SESSION_KEY);
    if (!userId) return null;
    return users.find((u) => u.id === userId && u.active) ?? null;
  } catch {
    return null;
  }
}

export function saveSessionUser(userId: string | null): void {
  try {
    if (userId) {
      window.localStorage.setItem(SESSION_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function exportOrdersToCsv(orders: Order[]): string {
  const header = [
    'No Invoice',
    'Tanggal Masuk',
    'Pelanggan',
    'Layanan',
    'Jumlah',
    'Satuan',
    'Antar Jemput',
    'Total (Rp)',
    'Status Pesanan',
    'Metode Bayar',
    'Status Bayar',
    'Estimasi Selesai',
  ];

  const escapeCsv = (val: string | number | boolean): string => {
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = orders.map((o) =>
    [
      o.invoiceNumber,
      new Date(o.createdAt).toLocaleString('id-ID'),
      o.customerName,
      o.serviceName,
      o.quantity,
      o.unit,
      o.pickupDelivery ? 'Ya' : 'Tidak',
      o.totalPrice,
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      new Date(o.estimatedDoneAt).toLocaleString('id-ID'),
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [header.map(escapeCsv).join(','), ...rows].join('\n');
}
