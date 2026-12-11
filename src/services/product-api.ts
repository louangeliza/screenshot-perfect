import { apiRequest } from "./api-client";

export interface ApiCategory {
  id: string;
  name: string;
  _count?: { products: number };
}

interface ApiProduct {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  description: string | null;
  cost: string | number;
  price: string | number;
  stock: number;
  minimum: number;
  unit: string;
  expiry: string | null;
  archived: boolean;
  image: string | null;
  categoryId: string | null;
  category: { id: string; name: string } | null;
}

export interface ProductInput {
  name: string;
  sku: string;
  barcode: string | null;
  description: string | null;
  cost: number;
  price: number;
  stock?: number;
  minimum: number;
  unit: string;
  expiry: string | null;
  categoryId: string | null;
  image: string | null;
}

export interface ProductRecord extends Omit<ApiProduct, "cost" | "price"> {
  cost: number;
  price: number;
}

function normalizeProduct(product: ApiProduct): ProductRecord {
  return { ...product, cost: Number(product.cost), price: Number(product.price) };
}

export async function getCategories() {
  return apiRequest<ApiCategory[]>("/categories");
}

export async function getProducts(archived = false) {
  const query = new URLSearchParams({ archived: String(archived), limit: "100" });
  const products = await apiRequest<ApiProduct[]>(`/products?${query.toString()}`);
  return products.map(normalizeProduct);
}

export async function createProduct(input: ProductInput) {
  const product = await apiRequest<ApiProduct>("/products", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return normalizeProduct(product);
}

export async function updateProduct(id: string, input: ProductInput) {
  const product = await apiRequest<ApiProduct>(`/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizeProduct(product);
}

export async function archiveProduct(id: string) {
  return apiRequest<ApiProduct>(`/products/${encodeURIComponent(id)}`, { method: "DELETE" });
}
