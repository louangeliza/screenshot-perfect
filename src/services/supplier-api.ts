import { apiRequest } from "./api-client";

export interface SupplierRecord {
  id: string;
  name: string;
  contact: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  _count?: { purchases: number };
}

export interface SupplierInput {
  name: string;
  contact?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

export async function getSuppliers(search = "") {
  const query = new URLSearchParams({ page: "1", limit: "100" });
  if (search) query.set("search", search);
  return apiRequest<SupplierRecord[]>(`/suppliers?${query.toString()}`);
}

export async function createSupplier(input: SupplierInput) {
  return apiRequest<SupplierRecord>("/suppliers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateSupplier(id: string, input: SupplierInput) {
  return apiRequest<SupplierRecord>(`/suppliers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteSupplier(id: string) {
  return apiRequest<{ message: string }>(`/suppliers/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
