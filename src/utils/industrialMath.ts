import type {
  AppState,
  CapacityConfig,
  MaterialItem,
  OperationalCostConfig,
  Order,
  ServiceItem,
  WeeklyDemandPoint,
} from '../types/laundry';

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function calculateOrderTotal(
  unitPrice: number,
  quantity: number,
  pickupDelivery: boolean,
  deliveryFee: number
): number {
  const safeQty = Math.max(0, Number.isFinite(quantity) ? quantity : 0);
  const safePrice = Math.max(0, Number.isFinite(unitPrice) ? unitPrice : 0);
  const fee = pickupDelivery ? Math.max(0, deliveryFee) : 0;
  return Math.round(safePrice * safeQty + fee);
}

export function isOrderOverdue(order: Order, referenceTimeMs: number = Date.now()): boolean {
  if (order.status === 'Selesai') {
    if (!order.completedAt) return false;
    return new Date(order.completedAt).getTime() > new Date(order.estimatedDoneAt).getTime();
  }
  return referenceTimeMs > new Date(order.estimatedDoneAt).getTime();
}

export interface ProfitSummary {
  revenue: number;
  hppBahan: number;
  hppTenagaKerja: number;
  hppListrik: number;
  hppAir: number;
  hppGas: number;
  totalHpp: number;
  grossProfit: number;
  fixedOperationalCost: number;
  netProfit: number;
  grossMarginPct: number;
  netMarginPct: number;
  avgPricePerOrder: number;
  avgVariableCostPerOrder: number;
  bepUnits: number;
  bepRupiah: number;
}

export function calculateProfitAndBep(
  orders: Order[],
  services: ServiceItem[],
  costs: OperationalCostConfig
): ProfitSummary {
  const revenue = orders.reduce((sum, o) => sum + o.totalPrice, 0);
  const orderCount = Math.max(1, orders.length);

  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const hppBahan = orders.reduce((sum, o) => {
    const svc = serviceMap.get(o.serviceId);
    if (svc) {
      return sum + svc.variableCostPerUnit * o.quantity;
    }
    return sum + o.totalPrice * (costs.hppMaterialSharePct / 100);
  }, 0);

  const hppTenagaKerja = orders.length * costs.hppDirectLaborPerOrder;
  const hppListrik = orders.length * costs.hppElectricityPerOrder;
  const hppAir = orders.length * costs.hppWaterPerOrder;
  const hppGas = orders.length * costs.hppGasPerOrder;

  const totalHpp = hppBahan + hppTenagaKerja + hppListrik + hppAir + hppGas;
  const grossProfit = revenue - totalHpp;
  const fixedOperationalCost =
    costs.fixedRentPerMonth + costs.fixedSalariesPerMonth + costs.fixedMarketingAdminPerMonth;
  const netProfit = grossProfit - fixedOperationalCost;

  const grossMarginPct = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const netMarginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;

  const avgPricePerOrder = revenue / orderCount;
  const avgVariableCostPerOrder = totalHpp / orderCount;
  const contributionMargin = avgPricePerOrder - avgVariableCostPerOrder;

  const bepUnits = contributionMargin > 0 ? Math.ceil(fixedOperationalCost / contributionMargin) : 0;
  const contributionRatio = revenue > 0 ? (revenue - totalHpp) / revenue : 0;
  const bepRupiah = contributionRatio > 0 ? Math.round(fixedOperationalCost / contributionRatio) : 0;

  return {
    revenue,
    hppBahan,
    hppTenagaKerja,
    hppListrik,
    hppAir,
    hppGas,
    totalHpp,
    grossProfit,
    fixedOperationalCost,
    netProfit,
    grossMarginPct,
    netMarginPct,
    avgPricePerOrder,
    avgVariableCostPerOrder,
    bepUnits,
    bepRupiah,
  };
}

export interface InventoryAnalysisRow {
  materialId: string;
  name: string;
  unit: string;
  stock: number;
  annualDemand: number;
  eoq: number;
  safetyStock: number;
  reorderPoint: number;
  daysUntilStockout: number;
  needsReorder: boolean;
}

export function calculateInventoryMetrics(
  materials: MaterialItem[],
  serviceLevelZ: number = 1.65
): InventoryAnalysisRow[] {
  return materials.map((m) => {
    const annualDemand = m.dailyUsageAvg * 365;
    const holding = Math.max(1, m.holdingCostPerYear);
    const eoq = Math.round(Math.sqrt((2 * annualDemand * m.orderingCost) / holding));
    const safetyStock = Math.ceil(serviceLevelZ * m.dailyUsageStd * Math.sqrt(m.leadTimeDays));
    const reorderPoint = Math.ceil(m.dailyUsageAvg * m.leadTimeDays + safetyStock);
    const daysUntilStockout =
      m.dailyUsageAvg > 0 ? Number((m.stock / m.dailyUsageAvg).toFixed(1)) : 999;

    return {
      materialId: m.id,
      name: m.name,
      unit: m.unit,
      stock: m.stock,
      annualDemand: Math.round(annualDemand),
      eoq,
      safetyStock,
      reorderPoint,
      daysUntilStockout,
      needsReorder: m.stock <= reorderPoint,
    };
  });
}

export interface StationCapacityResult {
  station: string;
  machines: number;
  capacityKgPerDay: number;
  demandKgPerDay: number;
  utilizationPct: number;
  status: 'Optimal' | 'Waspada' | 'Overload';
}

export function calculateCapacityPlanning(cap: CapacityConfig): StationCapacityResult[] {
  const stations = [
    {
      station: 'Mesin Cuci',
      machines: cap.washerCount,
      capacityKgPerDay: cap.washerCount * cap.washerCapacityKgPerDay,
      demandKgPerDay: cap.dailyWashDemandKg,
    },
    {
      station: 'Mesin Pengering',
      machines: cap.dryerCount,
      capacityKgPerDay: cap.dryerCount * cap.dryerCapacityKgPerDay,
      demandKgPerDay: cap.dailyDryDemandKg,
    },
    {
      station: 'Stasiun Setrika',
      machines: cap.ironStationCount,
      capacityKgPerDay: cap.ironStationCount * cap.ironCapacityKgPerDay,
      demandKgPerDay: cap.dailyIronDemandKg,
    },
  ];

  return stations.map((s) => {
    const util = s.capacityKgPerDay > 0 ? (s.demandKgPerDay / s.capacityKgPerDay) * 100 : 0;
    const status: StationCapacityResult['status'] =
      util > 90 ? 'Overload' : util >= 75 ? 'Waspada' : 'Optimal';
    return {
      ...s,
      utilizationPct: Number(util.toFixed(1)),
      status,
    };
  });
}

function factorial(n: number): number {
  let result = 1;
  for (let i = 2; i <= n; i += 1) {
    result *= i;
  }
  return result;
}

export interface QueueingMMCResult {
  lambda: number;
  mu: number;
  c: number;
  rho: number;
  stable: boolean;
  p0: number;
  lq: number;
  wqMinutes: number;
  ls: number;
  wsMinutes: number;
  recommendedServers: number;
}

export function calculateMMCQueue(
  lambda: number,
  mu: number,
  servers: number
): QueueingMMCResult {
  const c = Math.max(1, Math.floor(servers));
  const safeLambda = Math.max(0.01, lambda);
  const safeMu = Math.max(0.01, mu);
  const a = safeLambda / safeMu;
  const rho = a / c;

  if (rho >= 1) {
    let rec = c + 1;
    while (rec < 25 && a / rec >= 0.8) {
      rec += 1;
    }
    return {
      lambda: safeLambda,
      mu: safeMu,
      c,
      rho: Number(rho.toFixed(3)),
      stable: false,
      p0: 0,
      lq: Infinity,
      wqMinutes: Infinity,
      ls: Infinity,
      wsMinutes: Infinity,
      recommendedServers: rec,
    };
  }

  let sumTerms = 0;
  for (let n = 0; n < c; n += 1) {
    sumTerms += Math.pow(a, n) / factorial(n);
  }
  const tailTerm = (Math.pow(a, c) / factorial(c)) * (1 / (1 - rho));
  const p0 = 1 / (sumTerms + tailTerm);
  const lq = (p0 * Math.pow(a, c) * rho) / (factorial(c) * Math.pow(1 - rho, 2));
  const wqHours = lq / safeLambda;
  const wsHours = wqHours + 1 / safeMu;
  const ls = lq + a;

  let recommendedServers = c;
  if (rho > 0.85 || wqHours * 60 > 30) {
    let candidate = c + 1;
    while (candidate < 25) {
      const candRho = a / candidate;
      if (candRho < 0.8) {
        recommendedServers = candidate;
        break;
      }
      candidate += 1;
    }
  } else if (c > 1 && a / (c - 1) < 0.72) {
    recommendedServers = c - 1;
  }

  return {
    lambda: safeLambda,
    mu: safeMu,
    c,
    rho: Number(rho.toFixed(3)),
    stable: true,
    p0: Number(p0.toFixed(4)),
    lq: Number(lq.toFixed(2)),
    wqMinutes: Number((wqHours * 60).toFixed(1)),
    ls: Number(ls.toFixed(2)),
    wsMinutes: Number((wsHours * 60).toFixed(1)),
    recommendedServers,
  };
}

export interface ForecastResult {
  labels: string[];
  actual: number[];
  movingAverage: (number | null)[];
  exponentialSmoothing: number[];
  nextWeekMA: number;
  nextWeekES: number;
  madES: number;
}

export function calculateDemandForecast(
  history: WeeklyDemandPoint[],
  maWindow: number = 3,
  alpha: number = 0.35
): ForecastResult {
  const actual = history.map((h) => h.ordersCount);
  const labels = history.map((h) => h.weekLabel);

  const movingAverage: (number | null)[] = actual.map((_, idx) => {
    if (idx < maWindow) return null;
    const slice = actual.slice(idx - maWindow, idx);
    const avg = slice.reduce((a, b) => a + b, 0) / maWindow;
    return Number(avg.toFixed(1));
  });

  const exponentialSmoothing: number[] = [];
  if (actual.length > 0) {
    exponentialSmoothing.push(actual[0]);
    for (let i = 1; i < actual.length; i += 1) {
      const prevForecast = exponentialSmoothing[i - 1];
      const forecast = alpha * actual[i - 1] + (1 - alpha) * prevForecast;
      exponentialSmoothing.push(Number(forecast.toFixed(1)));
    }
  }

  const lastWindow = actual.slice(-maWindow);
  const nextWeekMA =
    lastWindow.length > 0
      ? Number((lastWindow.reduce((a, b) => a + b, 0) / lastWindow.length).toFixed(1))
      : 0;

  const nextWeekES =
    actual.length > 0
      ? Number(
          (
            alpha * actual[actual.length - 1] +
            (1 - alpha) * exponentialSmoothing[exponentialSmoothing.length - 1]
          ).toFixed(1)
        )
      : 0;

  const absErrors = actual.map((val, i) => Math.abs(val - (exponentialSmoothing[i] ?? val)));
  const madES =
    absErrors.length > 1
      ? Number((absErrors.slice(1).reduce((a, b) => a + b, 0) / (absErrors.length - 1)).toFixed(2))
      : 0;

  return {
    labels,
    actual,
    movingAverage,
    exponentialSmoothing,
    nextWeekMA,
    nextWeekES,
    madES,
  };
}

export interface ParetoRow {
  serviceId: string;
  serviceName: string;
  revenue: number;
  profit: number;
  sharePct: number;
  cumulativePct: number;
  classification: 'A' | 'B' | 'C';
}

export function calculateParetoServices(
  orders: Order[],
  services: ServiceItem[]
): ParetoRow[] {
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const totals = new Map<string, { name: string; revenue: number; profit: number }>();

  for (const s of services) {
    totals.set(s.id, { name: s.name, revenue: 0, profit: 0 });
  }

  for (const o of orders) {
    const svc = serviceMap.get(o.serviceId);
    const entry = totals.get(o.serviceId) ?? {
      name: o.serviceName,
      revenue: 0,
      profit: 0,
    };
    const varCost = svc ? svc.variableCostPerUnit * o.quantity : o.totalPrice * 0.4;
    entry.revenue += o.totalPrice;
    entry.profit += o.totalPrice - varCost;
    totals.set(o.serviceId, entry);
  }

  const sorted = Array.from(totals.entries())
    .map(([serviceId, val]) => ({ serviceId, ...val }))
    .sort((a, b) => b.revenue - a.revenue);

  const grandTotal = sorted.reduce((s, x) => s + x.revenue, 0);
  let cumulative = 0;

  return sorted.map((item) => {
    const sharePct = grandTotal > 0 ? (item.revenue / grandTotal) * 100 : 0;
    cumulative += sharePct;
    const classification: 'A' | 'B' | 'C' =
      cumulative <= 80 ? 'A' : cumulative <= 95 ? 'B' : 'C';

    return {
      serviceId: item.serviceId,
      serviceName: item.name,
      revenue: item.revenue,
      profit: Math.round(item.profit),
      sharePct: Number(sharePct.toFixed(1)),
      cumulativePct: Number(Math.min(100, cumulative).toFixed(1)),
      classification,
    };
  });
}

export interface PerformanceMetrics {
  avgLeadTimeHours: number;
  oeePct: number;
  availabilityPct: number;
  performancePct: number;
  qualityPct: number;
  laborProductivityKgPerHour: number;
  lateOrderRatePct: number;
  complaintRatePct: number;
  reworkRatePct: number;
}

export function calculatePerformanceMetrics(
  orders: Order[],
  capacity: CapacityConfig
): PerformanceMetrics {
  const completed = orders.filter((o) => o.status === 'Selesai' && o.completedAt);
  const avgLeadTimeHours =
    completed.length > 0
      ? Number(
          (
            completed.reduce((sum, o) => {
              const diffMs =
                new Date(o.completedAt!).getTime() - new Date(o.createdAt).getTime();
              return sum + Math.max(1, diffMs / (1000 * 60 * 60));
            }, 0) / completed.length
          ).toFixed(1)
        )
      : 24;

  const totalOrders = Math.max(1, orders.length);
  const lateCount = orders.filter((o) => isOrderOverdue(o)).length;
  const complaintCount = orders.filter((o) => o.hasComplaint).length;
  const reworkCount = orders.filter((o) => o.isRework).length;

  const lateOrderRatePct = Number(((lateCount / totalOrders) * 100).toFixed(1));
  const complaintRatePct = Number(((complaintCount / totalOrders) * 100).toFixed(1));
  const reworkRatePct = Number(((reworkCount / totalOrders) * 100).toFixed(1));

  const availabilityPct = capacity.machineAvailabilityPct;
  const performancePct = capacity.machinePerformancePct;
  const qualityPct = Number((100 - reworkRatePct).toFixed(1));

  const oeePct = Number(
    ((availabilityPct / 100) * (performancePct / 100) * (qualityPct / 100) * 100).toFixed(1)
  );

  const totalUnitsProcessed = orders.reduce((s, o) => s + o.quantity, 0);
  const laborProductivityKgPerHour =
    capacity.totalLaborHoursPerWeek > 0
      ? Number((totalUnitsProcessed / capacity.totalLaborHoursPerWeek).toFixed(2))
      : 0;

  return {
    avgLeadTimeHours,
    oeePct,
    availabilityPct,
    performancePct,
    qualityPct,
    laborProductivityKgPerHour,
    lateOrderRatePct,
    complaintRatePct,
    reworkRatePct,
  };
}

export interface QualityControlResult {
  pBar: number;
  ucl: number;
  lcl: number;
  points: { label: string; defectRate: number; outOfControl: boolean }[];
}

export function calculateQualityControlChart(
  history: WeeklyDemandPoint[]
): QualityControlResult {
  const totalDefects = history.reduce((s, h) => s + h.defectCount, 0);
  const totalSamples = Math.max(1, history.reduce((s, h) => s + h.sampleSize, 0));
  const pBar = totalDefects / totalSamples;
  const avgN = totalSamples / Math.max(1, history.length);
  const sigma = Math.sqrt((pBar * (1 - pBar)) / Math.max(1, avgN));
  const ucl = Math.min(1, pBar + 3 * sigma);
  const lcl = Math.max(0, pBar - 3 * sigma);

  const points = history.map((h) => {
    const rate = h.sampleSize > 0 ? h.defectCount / h.sampleSize : 0;
    return {
      label: h.weekLabel,
      defectRate: Number((rate * 100).toFixed(2)),
      outOfControl: rate > ucl || rate < lcl,
    };
  });

  return {
    pBar: Number((pBar * 100).toFixed(2)),
    ucl: Number((ucl * 100).toFixed(2)),
    lcl: Number((lcl * 100).toFixed(2)),
    points,
  };
}

export interface CostVarianceRow {
  category: string;
  standardCost: number;
  actualCost: number;
  variance: number;
  variancePct: number;
  favorable: boolean;
}

export function calculateCostVariances(costs: OperationalCostConfig): CostVarianceRow[] {
  const rows = [
    {
      category: 'Bahan Baku (Deterjen & Pewangi)',
      standardCost: costs.standardMonthlyMaterialCost,
      actualCost: costs.actualMonthlyMaterialCost,
    },
    {
      category: 'Tenaga Kerja Langsung',
      standardCost: costs.standardMonthlyLaborCost,
      actualCost: costs.actualMonthlyLaborCost,
    },
    {
      category: 'Utilitas (Listrik, Air & Gas)',
      standardCost: costs.standardMonthlyUtilityCost,
      actualCost: costs.actualMonthlyUtilityCost,
    },
  ];

  return rows.map((r) => {
    const variance = r.actualCost - r.standardCost;
    const variancePct =
      r.standardCost > 0 ? Number(((variance / r.standardCost) * 100).toFixed(1)) : 0;
    return {
      ...r,
      variance,
      variancePct,
      favorable: variance <= 0,
    };
  });
}

export type SchedulingRule = 'FCFS' | 'SPT' | 'EDD';

export interface ScheduledJob {
  orderId: string;
  invoiceNumber: string;
  customerName: string;
  serviceName: string;
  processingHours: number;
  dueInHours: number;
  completionHour: number;
  tardinessHours: number;
}

export interface ScheduleSummary {
  rule: SchedulingRule;
  jobs: ScheduledJob[];
  avgFlowTimeHours: number;
  avgTardinessHours: number;
}

export function scheduleProduction(
  orders: Order[],
  services: ServiceItem[],
  rule: SchedulingRule,
  referenceTimeMs: number = Date.now()
): ScheduleSummary {
  const activeOrders = orders.filter((o) => o.status !== 'Selesai');
  const svcMap = new Map(services.map((s) => [s.id, s]));

  const baseJobs = activeOrders.map((o) => {
    const svc = svcMap.get(o.serviceId);
    const procHours = Number(
      Math.max(0.5, (svc?.processingHoursPerUnit ?? 0.6) * o.quantity).toFixed(1)
    );
    const dueInHours = Number(
      ((new Date(o.estimatedDoneAt).getTime() - referenceTimeMs) / (1000 * 60 * 60)).toFixed(1)
    );
    return {
      order: o,
      processingHours: procHours,
      dueInHours,
    };
  });

  if (rule === 'FCFS') {
    baseJobs.sort(
      (a, b) =>
        new Date(a.order.createdAt).getTime() - new Date(b.order.createdAt).getTime()
    );
  } else if (rule === 'SPT') {
    baseJobs.sort((a, b) => a.processingHours - b.processingHours);
  } else {
    baseJobs.sort((a, b) => a.dueInHours - b.dueInHours);
  }

  let clock = 0;
  let totalFlow = 0;
  let totalTardiness = 0;

  const jobs: ScheduledJob[] = baseJobs.map((item) => {
    clock += item.processingHours;
    const completionHour = Number(clock.toFixed(1));
    const tardinessHours = Number(Math.max(0, completionHour - item.dueInHours).toFixed(1));
    totalFlow += completionHour;
    totalTardiness += tardinessHours;

    return {
      orderId: item.order.id,
      invoiceNumber: item.order.invoiceNumber,
      customerName: item.order.customerName,
      serviceName: item.order.serviceName,
      processingHours: item.processingHours,
      dueInHours: item.dueInHours,
      completionHour,
      tardinessHours,
    };
  });

  const count = Math.max(1, jobs.length);
  return {
    rule,
    jobs,
    avgFlowTimeHours: Number((totalFlow / count).toFixed(1)),
    avgTardinessHours: Number((totalTardiness / count).toFixed(1)),
  };
}

export interface AutoRecommendation {
  id: string;
  severity: 'kritis' | 'perhatian' | 'optimal';
  area: string;
  title: string;
  detail: string;
  action: string;
}

export function generateRecommendations(state: AppState): AutoRecommendation[] {
  const recs: AutoRecommendation[] = [];
  const inventory = calculateInventoryMetrics(state.materials, state.settings.serviceLevelZ);
  const capacities = calculateCapacityPlanning(state.capacity);
  const queue = calculateMMCQueue(
    state.capacity.arrivalRatePerHour,
    state.capacity.serviceRatePerMachinePerHour,
    state.capacity.washerCount
  );
  const perf = calculatePerformanceMetrics(state.orders, state.capacity);
  const pareto = calculateParetoServices(state.orders, state.services);
  const variances = calculateCostVariances(state.costs);

  for (const inv of inventory) {
    if (inv.needsReorder) {
      recs.push({
        id: `inv-${inv.materialId}`,
        severity: inv.daysUntilStockout <= 4 ? 'kritis' : 'perhatian',
        area: 'Persediaan',
        title: `Stok ${inv.name} tersisa ${inv.daysUntilStockout} hari (${inv.stock} ${inv.unit})`,
        detail: `Sudah melewati titik pemesanan ulang (ROP = ${inv.reorderPoint} ${inv.unit}).`,
        action: `Segera pesan ${inv.eoq} ${inv.unit} (sesuai EOQ optimal) ke supplier terkait.`,
      });
    }
  }

  for (const cap of capacities) {
    if (cap.utilizationPct > 90) {
      recs.push({
        id: `cap-${cap.station}`,
        severity: 'kritis',
        area: 'Kapasitas',
        title: `Utilisasi ${cap.station} mencapai ${cap.utilizationPct}% (> 90%)`,
        detail: `Beban harian ${cap.demandKgPerDay} kg mendekati atau melampaui kapasitas ${cap.capacityKgPerDay} kg/hari.`,
        action: `Pertimbangkan menambah 1 unit ${cap.station.toLowerCase()} atau menambah jam lembur shift.`,
      });
    } else if (cap.utilizationPct >= 75) {
      recs.push({
        id: `cap-${cap.station}`,
        severity: 'perhatian',
        area: 'Kapasitas',
        title: `Utilisasi ${cap.station} di zona waspada (${cap.utilizationPct}%)`,
        detail: `Masih aman namun ruang cadangan tinggal ${(100 - cap.utilizationPct).toFixed(1)}%.`,
        action: 'Terapkan penjadwalan SPT/EDD pada jam puncak agar tidak terjadi bottleneck.',
      });
    }
  }

  if (!queue.stable || queue.wqMinutes > 35) {
    recs.push({
      id: 'queue-mmc',
      severity: 'kritis',
      area: 'Antrian M/M/c',
      title: `Waktu tunggu antrian tinggi (${queue.stable ? `${queue.wqMinutes} menit` : 'Tidak Stabil'})`,
      detail: `Tingkat kesibukan sistem rho = ${(queue.rho * 100).toFixed(0)}% dengan ${queue.c} mesin aktif.`,
      action: `Rekomendasi jumlah mesin/server optimal: ${queue.recommendedServers} unit.`,
    });
  }

  if (perf.lateOrderRatePct > 15) {
    recs.push({
      id: 'perf-late',
      severity: 'perhatian',
      area: 'Ketepatan Waktu',
      title: `Tingkat keterlambatan pesanan ${perf.lateOrderRatePct}%`,
      detail: 'Melebihi target operasional maksimal 15%.',
      action: 'Aktifkan aturan prioritas EDD (Earliest Due Date) di stasiun setrika dan packing.',
    });
  }

  const unfavorable = variances.find((v) => !v.favorable && v.variancePct > 8);
  if (unfavorable) {
    recs.push({
      id: `cost-${unfavorable.category}`,
      severity: 'perhatian',
      area: 'Varians Biaya',
      title: `Pembengkakan biaya ${unfavorable.category} (+${unfavorable.variancePct}%)`,
      detail: `Biaya aktual ${formatRupiah(unfavorable.actualCost)} melebihi standar ${formatRupiah(unfavorable.standardCost)}.`,
      action: 'Audit takaran pemakaian harian dan kalibrasi mesin untuk menekan pemborosan.',
    });
  }

  const topPareto = pareto[0];
  if (topPareto) {
    recs.push({
      id: 'pareto-top',
      severity: 'optimal',
      area: 'Strategi Layanan (Pareto)',
      title: `Layanan "${topPareto.serviceName}" penyumbang omzet tertinggi (${topPareto.sharePct}%)`,
      detail: `Masuk Kategori A dengan kontribusi laba kotor ${formatRupiah(topPareto.profit)}.`,
      action: 'Pertahankan SLA kualitas layanan Kategori A dan buat paket bundling berlangganan.',
    });
  }

  return recs;
}
