import { apiRequest } from "./api-client";

export interface StoreWorkspace {
  id: string;
  name: string;
  slug: string;
  role: "ADMINISTRATOR" | "MANAGER" | "CASHIER" | "INVENTORY_STAFF";
  createdAt: string;
}

export function getStores() {
  return apiRequest<StoreWorkspace[]>("/stores");
}

export function createStore(name: string) {
  return apiRequest<StoreWorkspace>("/stores", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}
