import { apiRequest } from "./api-client";
import { getProducts, type ProductRecord } from "./product-api";

export type InventoryMovementType = "Purchase received" | "Sale" | "Return" | "Adjustment" | "Damaged stock" | "Expired stock";
export interface InventoryMovement {
  id: string;
  date: string;
  productId: string;
  product: string;
  type: InventoryMovementType;
  quantity: number;
  before: number;
  after: number;
  note: string;
  user?: string;
}

const toApiType: Record<InventoryMovementType, string> = {
  "Purchase received": "PURCHASE_RECEIVED",
  Sale: "SALE",
  Return: "RETURN",
  Adjustment: "ADJUSTMENT",
  "Damaged stock": "DAMAGED_STOCK",
  "Expired stock": "EXPIRED_STOCK",
};

function fromApiType(type: string): InventoryMovementType {
  const match = Object.entries(toApiType).find(([, value]) => value === type);
  return match?.[0] as InventoryMovementType ?? "Adjustment";
}

interface ApiMovement extends Omit<InventoryMovement, "type"> { type: string }

export async function getInventoryProducts(): Promise<ProductRecord[]> {
  return getProducts(false);
}

export async function getInventoryMovements(): Promise<InventoryMovement[]> {
  const rows = await apiRequest<ApiMovement[]>("/inventory/movements?limit=200");
  return rows.map(row => ({ ...row, type: fromApiType(row.type) }));
}

export async function createInventoryMovement(input: {
  productId: string;
  type: InventoryMovementType;
  quantity: number;
  note: string;
}): Promise<InventoryMovement> {
  const row = await apiRequest<ApiMovement>("/inventory/movements", {
    method: "POST",
    body: JSON.stringify({ ...input, type: toApiType[input.type] }),
  });
  return { ...row, type: fromApiType(row.type) };
}
