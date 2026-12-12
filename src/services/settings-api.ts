import { apiRequest } from "./api-client";
import type { Settings } from "./types";

export function getStoreSettings() {
  return apiRequest<Settings>("/settings");
}

export function updateStoreSettings(settings: Settings) {
  return apiRequest<Settings>("/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });
}
