import { apiRequest } from "./api-client";

export interface PurchaseRecord {
  id: string;
  reference: string;
  supplierId: string;
  status: "DRAFT" | "PENDING" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";
  total: string | number;
  notes: string | null;
  createdAt: string;
  receivedAt: string | null;
  supplier: { id: string; name: string };
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    receivedQty: number;
    unitCost: string | number;
    product: { id: string; name: string; sku: string; unit: string };
  }>;
}

export interface PurchaseInput {
  supplierId: string;
  notes?: string | null;
  items: Array<{ productId: string; quantity: number; unitCost: number }>;
}

export async function getPurchases() {
  return apiRequest<PurchaseRecord[]>("/purchases?page=1&limit=100");
}

export async function createPurchase(input: PurchaseInput) {
  return apiRequest<PurchaseRecord>("/purchases", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function receivePurchase(id: string, items: Array<{ itemId: string; quantity: number }>) {
  return apiRequest<PurchaseRecord>(`/purchases/${encodeURIComponent(id)}/receive`, {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}
