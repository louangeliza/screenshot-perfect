import { apiRequest } from "./api-client";

export interface ReportsOverview {
  period: { from: string; to: string };
  currency: string;
  sales: {
    revenue: number;
    transactions: number;
    units: number;
    costOfGoods: number;
    grossProfit: number;
    grossMargin: number;
    refunds: number;
    trend: Array<{ date: string; revenue: number; transactions: number }>;
  };
  productPerformance: Array<{
    productId: string; name: string; units: number; revenue: number; cost: number; profit: number;
  }>;
  inventory: {
    products: Array<{
      id: string; name: string; sku: string; category: string; stock: number; minimum: number;
      unit: string; cost: number; value: number; expiry: string | null;
      status: "LOW_STOCK" | "EXPIRED" | "NEARING_EXPIRY" | "OK";
    }>;
    totalProducts: number; totalUnits: number; totalValueAtCost: number;
    lowStockCount: number; expiredCount: number; nearingExpiryCount: number;
  };
  purchases: {
    orders: number; orderedValue: number; receivedValue: number; pendingValue: number;
    unitsOrdered: number; unitsReceived: number;
    suppliers: Array<{ supplierId: string; supplier: string; orders: number; orderedValue: number }>;
  };
}

export function getReportsOverview(from: string, to: string) {
  const query = new URLSearchParams({ from, to });
  return apiRequest<ReportsOverview>(`/reports/overview?${query.toString()}`);
}
