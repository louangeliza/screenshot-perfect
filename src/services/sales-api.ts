import { apiRequest } from "./api-client";
import type { PaymentMethod, Sale } from "./types";

interface ApiSale {
  id: string;
  date: string;
  cashierId: string;
  subtotal: string | number;
  discount: string | number;
  tax: string | number;
  total: string | number;
  payment: "CASH" | "MOBILE_MONEY" | "CARD";
  tendered: string | number;
  refunded: string | number;
  cashier: { id: string; name: string; email: string };
  items: Array<{
    id: string;
    productId: string;
    name: string;
    quantity: number;
    price: string | number;
    cost: string | number;
    product: { id: string; sku: string; unit: string };
  }>;
}

const paymentFromApi: Record<ApiSale["payment"], PaymentMethod> = {
  CASH: "Cash",
  MOBILE_MONEY: "Mobile money",
  CARD: "Card",
};

const paymentToApi: Record<PaymentMethod, ApiSale["payment"]> = {
  Cash: "CASH",
  "Mobile money": "MOBILE_MONEY",
  Card: "CARD",
};

function number(value: string | number) {
  return Number(value);
}

function normalizeSale(sale: ApiSale): Sale {
  return {
    id: sale.id,
    date: sale.date,
    cashier: sale.cashier.name,
    items: sale.items.map(item => ({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      price: number(item.price),
      cost: number(item.cost),
    })),
    subtotal: number(sale.subtotal),
    discount: number(sale.discount),
    tax: number(sale.tax),
    total: number(sale.total),
    payment: paymentFromApi[sale.payment],
    tendered: number(sale.tendered),
    refunded: number(sale.refunded) > 0,
  };
}

export async function getSales() {
  const query = new URLSearchParams({ page: "1", limit: "100" });
  const rows = await apiRequest<ApiSale[]>(`/sales?${query.toString()}`);
  return rows.map(normalizeSale);
}

export async function createSale(input: {
  items: Array<{ productId: string; quantity: number }>;
  discount: number;
  payment: PaymentMethod;
  tendered?: number;
}) {
  const sale = await apiRequest<ApiSale>("/sales", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      payment: paymentToApi[input.payment],
    }),
  });
  return normalizeSale(sale);
}

export async function refundSale(id: string, reason: string) {
  const sale = await apiRequest<ApiSale>(`/sales/${encodeURIComponent(id)}/refund`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  return normalizeSale(sale);
}
