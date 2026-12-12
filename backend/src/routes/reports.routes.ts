import { Router } from "express";
import { requireAuth, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireStore);

function parseDate(value: string, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+02:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function kigaliToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

reportsRouter.get("/overview", async (req, res, next) => {
  try {
    const toValue = req.query.to ? String(req.query.to) : kigaliToday();
    const fromValue = req.query.from ? String(req.query.from) : toValue;
    const from = parseDate(fromValue);
    const to = parseDate(toValue, true);

    if (!from || !to || from > to) {
      res.status(400).json({ success: false, message: "Provide valid from and to dates; from must not be after to" });
      return;
    }
    if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
      res.status(400).json({ success: false, message: "Report date range cannot exceed 366 days" });
      return;
    }

    const [sales, purchases, products, settings] = await Promise.all([
      prisma.sale.findMany({
        where: { storeId: req.storeId!, date: { gte: from, lte: to } },
        include: { items: true },
        orderBy: { date: "asc" },
      }),
      prisma.purchase.findMany({
        where: { storeId: req.storeId!, createdAt: { gte: from, lte: to }, status: { not: "CANCELLED" } },
        include: {
          supplier: { select: { id: true, name: true } },
          items: { select: { quantity: true, receivedQty: true, unitCost: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.product.findMany({
        where: { storeId: req.storeId!, archived: false },
        include: { category: { select: { name: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.storeSettings.findUnique({ where: { storeId: req.storeId! }, select: { currency: true, expiryDays: true } }),
    ]);

    const completedSales = sales.filter((sale) => sale.refunded.equals(0));
    const refunds = sales.reduce((sum, sale) => sum + sale.refunded.toNumber(), 0);
    const netSales = completedSales.reduce((sum, sale) => sum + sale.subtotal.minus(sale.discount).toNumber(), 0);
    const costOfGoods = completedSales.reduce((sum, sale) =>
      sum + sale.items.reduce((itemSum, item) => itemSum + item.cost.mul(item.quantity).toNumber(), 0), 0);
    const grossProfit = netSales - costOfGoods;
    const unitsSold = completedSales.reduce((sum, sale) =>
      sum + sale.items.reduce((itemSum, item) => itemSum + item.quantity, 0), 0);

    const trendMap = new Map<string, { date: string; revenue: number; transactions: number }>();
    const performanceMap = new Map<string, {
      productId: string; name: string; units: number; revenue: number; cost: number; profit: number;
    }>();
    for (const sale of completedSales) {
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(sale.date);
      const trend = trendMap.get(day) ?? { date: day, revenue: 0, transactions: 0 };
      trend.revenue += sale.subtotal.minus(sale.discount).toNumber();
      trend.transactions += 1;
      trendMap.set(day, trend);

      const subtotal = sale.subtotal.toNumber();
      const netFactor = subtotal > 0 ? sale.subtotal.minus(sale.discount).toNumber() / subtotal : 1;
      for (const item of sale.items) {
        const row = performanceMap.get(item.productId) ?? {
          productId: item.productId, name: item.name, units: 0, revenue: 0, cost: 0, profit: 0,
        };
        const itemRevenue = item.price.mul(item.quantity).toNumber() * netFactor;
        const itemCost = item.cost.mul(item.quantity).toNumber();
        row.units += item.quantity;
        row.revenue += itemRevenue;
        row.cost += itemCost;
        row.profit += itemRevenue - itemCost;
        performanceMap.set(item.productId, row);
      }
    }

    const productPerformance = [...performanceMap.values()].sort((a, b) => b.revenue - a.revenue);
    const now = new Date();
    const expiryLimit = new Date(now.getTime() + (settings?.expiryDays ?? 30) * 24 * 60 * 60 * 1000);
    const inventoryRows = products.map((product) => {
      const expiryDate = product.expiry;
      const status = product.stock > 0 && expiryDate && expiryDate < now
        ? "EXPIRED"
        : product.stock > 0 && expiryDate && expiryDate <= expiryLimit
          ? "NEARING_EXPIRY"
          : product.stock <= product.minimum
            ? "LOW_STOCK"
            : "OK";
      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category?.name ?? "Uncategorized",
        stock: product.stock,
        minimum: product.minimum,
        unit: product.unit,
        cost: product.cost.toNumber(),
        value: product.cost.mul(product.stock).toNumber(),
        expiry: expiryDate ? expiryDate.toISOString().slice(0, 10) : null,
        status,
      };
    });

    const purchaseValue = purchases.reduce((sum, purchase) => sum + purchase.total.toNumber(), 0);
    const receivedValue = purchases.reduce((sum, purchase) =>
      sum + purchase.items.reduce((itemSum, item) => itemSum + item.unitCost.mul(item.receivedQty).toNumber(), 0), 0);
    const purchaseUnits = purchases.reduce((sum, purchase) =>
      sum + purchase.items.reduce((itemSum, item) => itemSum + item.quantity, 0), 0);
    const receivedUnits = purchases.reduce((sum, purchase) =>
      sum + purchase.items.reduce((itemSum, item) => itemSum + item.receivedQty, 0), 0);

    const supplierMap = new Map<string, { supplierId: string; supplier: string; orders: number; orderedValue: number }>();
    for (const purchase of purchases) {
      const row = supplierMap.get(purchase.supplierId) ?? {
        supplierId: purchase.supplierId, supplier: purchase.supplier.name, orders: 0, orderedValue: 0,
      };
      row.orders += 1;
      row.orderedValue += purchase.total.toNumber();
      supplierMap.set(purchase.supplierId, row);
    }

    res.json({
      success: true,
      data: {
        period: { from: from.toISOString(), to: to.toISOString() },
        currency: settings?.currency ?? "RWF",
        sales: {
          revenue: netSales,
          transactions: completedSales.length,
          units: unitsSold,
          costOfGoods,
          grossProfit,
          grossMargin: netSales > 0 ? Number((grossProfit / netSales * 100).toFixed(1)) : 0,
          refunds,
          trend: [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
        },
        productPerformance,
        inventory: {
          products: inventoryRows,
          totalProducts: inventoryRows.length,
          totalUnits: inventoryRows.reduce((sum, product) => sum + product.stock, 0),
          totalValueAtCost: inventoryRows.reduce((sum, product) => sum + product.value, 0),
          lowStockCount: inventoryRows.filter((product) => product.status === "LOW_STOCK").length,
          expiredCount: inventoryRows.filter((product) => product.status === "EXPIRED").length,
          nearingExpiryCount: inventoryRows.filter((product) => product.status === "NEARING_EXPIRY").length,
        },
        purchases: {
          orders: purchases.length,
          orderedValue: purchaseValue,
          receivedValue,
          pendingValue: Math.max(0, purchaseValue - receivedValue),
          unitsOrdered: purchaseUnits,
          unitsReceived: receivedUnits,
          suppliers: [...supplierMap.values()].sort((a, b) => b.orderedValue - a.orderedValue),
        },
      },
    });
  } catch (error) {
    next(error);
  }
});
