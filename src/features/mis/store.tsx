import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MockMisService, type MisService } from '@/services/mis-service';
import {
  clearAuthToken, getCurrentUser, getAuthToken, loginWithPassword,
  getActiveStoreId, setActiveStoreId, getStores, createStore,
  type AuthUser, type StoreWorkspace,
} from '@/services/api-client';
import type { StoreData, Role, Settings } from '@/services/types';
import { getStoreSettings } from '@/services/settings-api';
import { toast } from 'sonner';
import { isDemoMode } from '@/services/demo-api';

interface ContextValue {
  data: StoreData;
  service: MisService;
  run: <T>(action: () => T, message?: string) => T | undefined;
  role: Role;
  setRole: (role: Role) => void;
  user: AuthUser | null;
  authLoading: boolean;
  stores: StoreWorkspace[];
  activeStore: StoreWorkspace | null;
  switchStore: (storeId: string) => Promise<void>;
  addStore: (name: string) => Promise<void>;
  updateSettings: (settings: Settings) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}
const StoreContext = createContext<ContextValue | null>(null);

function frontendRole(role: AuthUser["role"]): Role {
  switch (role) {
    case "ADMINISTRATOR": return "Administrator";
    case "MANAGER": return "Manager";
    case "CASHIER": return "Cashier";
    case "INVENTORY_STAFF": return "Inventory staff";
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [service] = useState(() => new MockMisService());
  const [data, setData] = useState(service.data);
  const [role, setRole] = useState<Role>("Administrator");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [stores, setStores] = useState<StoreWorkspace[]>([]);
  const [activeStore, setActiveStore] = useState<StoreWorkspace | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  async function loadWorkspace(preferredId?: string | null) {
    const available = await getStores();
    if (!available.length) throw new Error("Your account is not assigned to any store.");
    const selected = available.find(store => store.id === preferredId) ?? available[0];
    if (!selected) throw new Error("Your account is not assigned to any store.");
    setStores(available);
    setActiveStore(selected);
    if (!isDemoMode()) setActiveStoreId(selected.id);
    setRole(frontendRole(selected.role));
    const settings = await getStoreSettings();
    setData(current => ({ ...current, settings }));
  }

  useEffect(() => {
    if (isDemoMode()) {
      setUser({ id: "demo-admin", name: "Demo Administrator", email: "demo@windmart.rw", role: "ADMINISTRATOR", active: true });
      void loadWorkspace("demo-store-windmart")
        .catch(error => toast.error(error instanceof Error ? error.message : "Could not start demo."))
        .finally(() => setAuthLoading(false));
      return;
    }
    if (!getAuthToken()) {
      setAuthLoading(false);
      return;
    }
    getCurrentUser()
      .then(async current => {
        setUser(current);
        await loadWorkspace(getActiveStoreId());
      })
      .catch(() => {
        clearAuthToken();
        setActiveStore(null);
        setStores([]);
        setUser(null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  async function signIn(email: string, password: string) {
    if (isDemoMode()) {
      const current: AuthUser = { id: "demo-admin", name: "Demo Administrator", email: "demo@windmart.rw", role: "ADMINISTRATOR", active: true };
      setUser(current);
      await loadWorkspace("demo-store-windmart");
      return;
    }
    const current = await loginWithPassword(email, password);
    setUser(current);
    try {
      await loadWorkspace(getActiveStoreId());
    } catch (error) {
      clearAuthToken();
      setUser(null);
      throw error;
    }
  }

  async function switchStore(storeId: string) {
    const selected = stores.find(store => store.id === storeId);
    if (!selected) throw new Error("You do not have access to that store.");
    if (!isDemoMode()) setActiveStoreId(selected.id);
    setActiveStore(selected);
    setRole(frontendRole(selected.role));
    try {
      const settings = await getStoreSettings();
      setData(current => ({ ...current, settings }));
      if (!isDemoMode()) window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not switch stores.");
      throw error;
    }
  }

  async function addStore(name: string) {
    const created = await createStore(name);
    const available = await getStores();
    setStores(available);
    if (!isDemoMode()) setActiveStoreId(created.id);
    setActiveStore(created);
    setRole(frontendRole(created.role));
    if (isDemoMode()) {
      const settings = { ...data.settings, name };
      setData(current => ({ ...current, settings }));
      return;
    }
    const settings = await getStoreSettings();
    setData(current => ({ ...current, settings }));
    window.location.reload();
  }

  function updateSettings(settings: Settings) {
    setData(current => ({ ...current, settings }));
  }

  function signOut() {
    if (isDemoMode()) {
      window.location.reload();
      return;
    }
    clearAuthToken();
    setActiveStore(null);
    setStores([]);
    setUser(null);
    toast.success("You have signed out.");
  }

  function run<T>(action: () => T, message?: string): T | undefined {
    try {
      const result = action();
      setData(service.data);
      if (message) toast.success(message);
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to complete this action.");
      return undefined;
    }
  }

  return (
    <StoreContext.Provider value={{
      data, service, run, role, setRole, user, authLoading, stores, activeStore,
      switchStore, addStore, signIn, signOut, updateSettings,
    }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("Workspace provider is missing");
  return context;
}
