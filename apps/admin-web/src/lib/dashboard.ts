// Shared types + formatting for the Super Admin dashboard.

export interface RevenueBreakdown {
  op: number;
  pharmacy: number;
  lab: number;
  procedure: number;
  discharge: number;
  total: number;
}

export interface DashboardSummary {
  overview: {
    totalPatients: number;
    totalDoctors: number;
    totalMedicines: number;
  };
  revenue: {
    today: RevenueBreakdown;
    yesterday: RevenueBreakdown;
    month: RevenueBreakdown;
    year: RevenueBreakdown;
  };
  patients: {
    today: number;
    newOp: number;
    followUp: number;
  };
  pharmacyRevenueToday: number;
  labRevenueToday: number;
  pending: {
    bills: number;
    reports: number;
  };
  alerts: {
    lowStockCount: number;
    expiredCount: number;
    lowStock: Array<{ id: string; name: string; stockQuantity: number; reorderLevel: number }>;
    expired: Array<{
      id: string;
      name: string;
      batchNumber: string;
      expiryDate: string;
      stockQuantity: number;
    }>;
  };
  doctorPerformance: Array<{ doctorId: string; name: string; consultations: number }>;
  departmentPerformance: Array<{ name: string; value: number }>;
  recentActivity: Array<{
    id: string;
    action: string;
    module: string;
    actor: string;
    role: string | null;
    timestamp: string;
  }>;
  generatedAt: string;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const formatINR = (value: number) => inr.format(value ?? 0);

export const formatNumber = (value: number) =>
  new Intl.NumberFormat('en-IN').format(value ?? 0);

/** Percentage change of `current` vs `previous`, guarding divide-by-zero. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return current ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = Math.floor((Date.now() - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
