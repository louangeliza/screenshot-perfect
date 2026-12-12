import { PaymentMethod, Prisma } from "@prisma/client";
import { Router } from "express";
import { requireAuth, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requireStore);

const saleInclude = {
  cashier: { select: { id: true, name: true, email: true } },
  items: { include: { product: { select: { id: true, sku: true, unit: true } } } },
} satisfies Prisma.SaleInclude;

function kigaliToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kigali",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function parseDate(value: string, endOfDay = false) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+02:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function summarizeSales(sales: Array<{
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  total: Prisma.Decimal;
  refunded: Prisma.Decimal;
  items: Array<{ quantity: number; cost: Prisma.Decimal }>;
}>) {
  const completed = sales.filter((sale) => sale.refunded.equals(0));
  return {
    revenue: completed.reduce((sum, sale) => sum + sale.total.minus(sale.refunded).toNumber(), 0),
    transactions: completed.length,
    units: completed.reduce((sum, sale) => sum + sale.items.reduce((itemSum, item) => itemSum + item.quantity, 0), 0),
    profit: completed.reduce((sum, sale) => {
      const cost = sale.items.reduce((itemSum, item) => itemSum + item.cost.mul(item.quantity).toNumber(), 0);
      return sum + sale.subtotal.minus(sale.discount).toNumber() - cost;
    }, 0),
    refunds: sales.reduce((sum, sale) => sum + sale.refunded.toNumber(), 0),
  };
}

dashboardRouter.get("/overview", async (req, res, next) => {
  try {
    const today = kigaliToday();
    const fromValue = req.query.from ? String(req.query.from) : today;
    const toValue = req.query.to ? String(req.query.to) : fromValue;
    const from = parseDate(fromValue);
    const to = parseDate(toValue, /^\d{4}-\d{2}-\d{2}$/.test(toValue));

    if (!from || !to || from > to) {
      res.status(400).json({ success: false, message: "Provide valid from and to dates; from must not be after to" });
      return;
    }
    const rangeMs = to.getTime() - from.getTime() + 1;
    if (rangeMs > 366 * 24 * 60 * 60 * 1000) {
      res.status(400).json({ success: false, message: "Dashboard date range cannot exceed 366 days" });
      return;
    }

    const previousTo = new Date(from.getTime() - 1);
    const previousFrom = new Date(previousTo.getTime() - rangeMs + 1);
    const currentWhere: Prisma.SaleWhereInput = { storeId: req.storeId!, date: { gte: from, lte: to } };
    const previousWhere: Prisma.SaleWhereInput = { storeId: req.storeId!, date: { gte: previousFrom, lte: previousTo } };

    const [currentSales, previousSales, products, recentSales, settings] = await Promise.all([
      prisma.sale.findMany({ where: currentWhere, include: { items: true }, orderBy: { date: "asc" } }),
      prisma.sale.findMany({ where: previousWhere, include: { items: true } }),
      prisma.product.findMany({
        where: { storeId: req.storeId!, archived: false },
        select: { id: true, name: true, sku: true, stock: true, minimum: true, cost: true, price: true, expiry: true, unit: true },
      }),
      prisma.sale.findMany({ where: currentWhere, include: saleInclude, orderBy: { date: "desc" }, take: 5 }),
      prisma.storeSettings.findUnique({ where: { storeId: req.storeId! }, select: { currency: true, expiryDays: true } }),
    ]);

    const metrics = summarizeSales(currentSales);
    const previousMetrics = summarizeSales(previousSales);
    const change = (current: number, previous: number) => previous === 0 ? null : Number(((current - previous) / previous * 100).toFixed(1));

    const topMap = new Map<string, { productId: string; name: string; sku: string; unitsSold: number; revenue: number }>();
    const paymentMap = new Map<PaymentMethod, { payment: PaymentMethod; transactions: number; revenue: number }>();
    const trendMap = new Map<string, { date: string; revenue: number; transactions: number }>();

    for (const sale of currentSales) {
      if (!sale.refunded.equals(0)) continue;
      const revenue = sale.total.minus(sale.refunded).toNumber();
      const payment = paymentMap.get(sale.payment) ?? { payment: sale.payment, transactions: 0, revenue: 0 };
      payment.transactions += 1;
      payment.revenue += revenue;
      paymentMap.set(sale.payment, payment);

      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).format(sale.date);
      const trend = trendMap.get(day) ?? { date: day, revenue: 0, transactions: 0 };
      trend.revenue += revenue;
      trend.transactions += 1;
      trendMap.set(day, trend);

      for (const item of sale.items) {
        const existing = topMap.get(item.productId) ?? {
          productId: item.productId,
          name: item.name,
          sku: "",
          unitsSold: 0,
          revenue: 0,
        };
        existing.unitsSold += item.quantity;
        existing.revenue += item.price.mul(item.quantity).toNumber();
        topMap.set(item.productId, existing);
      }
    }

    const productIds = [...topMap.keys()];
    if (productIds.length) {
      const skuRows = await prisma.product.findMany({ where: { id: { in: productIds }, storeId: req.storeId! }, select: { id: true, sku: true } });
      for (const row of skuRows) {
        const top = topMap.get(row.id);
        if (top) top.sku = row.sku;
      }
    }

    const now = new Date();
    const expiryLimit = new Date(now.getTime() + (settings?.expiryDays ?? 30) * 24 * 60 * 60 * 1000);
    const activeProducts = products;
    const lowStock = activeProducts.filter((product) => product.stock <= product.minimum);
    const outOfStock = activeProducts.filter((product) => product.stock === 0);
    const nearingExpiry = activeProducts.filter((product) =>
      product.stock > 0 && product.expiry && product.expiry >= now && product.expiry <= expiryLimit
    );
    const expired = activeProducts.filter((product) =>
      product.stock > 0 && product.expiry && product.expiry < now
    );
    const inventory = {
      activeProducts: activeProducts.length,
      stockUnits: activeProducts.reduce((sum, product) => sum + product.stock, 0),
      inventoryValueAtCost: activeProducts.reduce((sum, product) => sum + product.cost.mul(product.stock).toNumber(), 0),
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      nearingExpiryCount: nearingExpiry.length,
      expiredCount: expired.length,
      lowStockProducts: lowStock.slice(0, 10),
      nearingExpiryProducts: nearingExpiry.slice(0, 10),
    };

    res.json({
      success: true,
      data: {
        period: { from: from.toISOString(), to: to.toISOString(), previousFrom: previousFrom.toISOString(), previousTo: previousTo.toISOString() },
        currency: settings?.currency ?? "RWF",
        metrics: {
          ...metrics,
          changes: {
            revenue: change(metrics.revenue, previousMetrics.revenue),
            transactions: change(metrics.transactions, previousMetrics.transactions),
            units: change(metrics.units, previousMetrics.units),
            profit: change(metrics.profit, previousMetrics.profit),
          },
        },
        salesTrend: [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
        paymentBreakdown: [...paymentMap.values()],
        topProducts: [...topMap.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 5),
        inventory,
        recentSales,
      },
    });
  } catch (error) {
    next(error);
  }
});
