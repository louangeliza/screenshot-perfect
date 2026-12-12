import { apiRequest } from "./api-client";

export type EmployeeRole = "ADMINISTRATOR" | "MANAGER" | "CASHIER" | "INVENTORY_STAFF";

export interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  role: EmployeeRole;
  active: boolean;
  createdAt: string;
}

export interface EmployeeInput {
  name: string;
  email: string;
  role: EmployeeRole;
  password?: string;
  active?: boolean;
}

export function getEmployees() {
  return apiRequest<EmployeeRecord[]>("/auth/users");
}

export function createEmployee(input: EmployeeInput & { password: string }) {
  return apiRequest<EmployeeRecord>("/auth/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateEmployee(id: string, input: Partial<EmployeeInput>) {
  return apiRequest<EmployeeRecord>(`/auth/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
