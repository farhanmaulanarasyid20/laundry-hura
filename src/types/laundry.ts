export type UserRole = 'pembeli' | 'supplier' | 'admin' | 'owner';

export type OrderStatus =
  | 'Diterima'
  | 'Dicuci'
  | 'Dikeringkan'
  | 'Disetrika'
  | 'Siap Diambil'
  | 'Selesai';

export type PaymentMethod = 'Transfer Bank' | 'E-Wallet' | 'QRIS' | 'Bayar di Tempat';
export type PaymentStatus = 'Belum Bayar' | 'Lunas';

export interface User {
  id: string;
  uid?: string;
  name: string;
  username: string;
  password?: string;
  role: UserRole;
  phone: string;
  email: string;
  address?: string;
  companyName?: string;
  active: boolean;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  unit: 'kg' | 'pcs' | 'pasang' | 'm²';
  price: number;
  variableCostPerUnit: number;
  estimatedHours: number;
  processingHoursPerUnit: number;
  description: string;
  category: 'Kiloan' | 'Satuan' | 'Khusus';
  popular?: boolean;
}

export interface Order {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  pickupDelivery: boolean;
  deliveryFee: number;
  totalPrice: number;
  notes: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt?: string;
  createdAt: string;
  estimatedDoneAt: string;
  completedAt?: string;
  isRework?: boolean;
  hasComplaint?: boolean;
}

export interface MaterialItem {
  id: string;
  name: string;
  unit: string;
  stock: number;
  unitPrice: number;
  dailyUsageAvg: number;
  dailyUsageStd: number;
  leadTimeDays: number;
  orderingCost: number;
  holdingCostPerYear: number;
  supplierId: string;
  supplierName: string;
  lastUpdated: string;
}

export type ShipmentStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface SupplierShipment {
  id: string;
  batchNumber: string;
  supplierId: string;
  supplierName: string;
  materialId?: string;
  materialName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalValue: number;
  deliveryDate: string;
  status: ShipmentStatus;
  notes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface OperationalCostConfig {
  fixedRentPerMonth: number;
  fixedSalariesPerMonth: number;
  fixedMarketingAdminPerMonth: number;
  hppMaterialSharePct: number;
  hppDirectLaborPerOrder: number;
  hppElectricityPerOrder: number;
  hppWaterPerOrder: number;
  hppGasPerOrder: number;
  actualMonthlyMaterialCost: number;
  actualMonthlyLaborCost: number;
  actualMonthlyUtilityCost: number;
  standardMonthlyMaterialCost: number;
  standardMonthlyLaborCost: number;
  standardMonthlyUtilityCost: number;
}

export interface CapacityConfig {
  washerCount: number;
  washerCapacityKgPerDay: number;
  dryerCount: number;
  dryerCapacityKgPerDay: number;
  ironStationCount: number;
  ironCapacityKgPerDay: number;
  dailyWashDemandKg: number;
  dailyDryDemandKg: number;
  dailyIronDemandKg: number;
  arrivalRatePerHour: number;
  serviceRatePerMachinePerHour: number;
  operatingHoursPerDay: number;
  machineAvailabilityPct: number;
  machinePerformancePct: number;
  totalLaborHoursPerWeek: number;
}

export interface WeeklyDemandPoint {
  weekLabel: string;
  ordersCount: number;
  revenue: number;
  defectCount: number;
  sampleSize: number;
}

export interface Employee {
  id: string;
  name: string;
  position: string;
  shift: 'Pagi (07:00 - 15:00)' | 'Siang (13:00 - 21:00)' | 'Full Shift (08:00 - 17:00)';
  workDays: string;
  phone: string;
  monthlySalary: number;
  status: 'Aktif' | 'Cuti';
}

export interface SystemSettings {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;
  deliveryFee: number;
  operatingHours: string;
  taxRatePct: number;
  serviceLevelZ: number;
}

export interface AppState {
  users: User[];
  services: ServiceItem[];
  orders: Order[];
  materials: MaterialItem[];
  shipments: SupplierShipment[];
  costs: OperationalCostConfig;
  capacity: CapacityConfig;
  weeklyHistory: WeeklyDemandPoint[];
  employees: Employee[];
  settings: SystemSettings;
}
