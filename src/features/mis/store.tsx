import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MockMisService, type MisService } from '@/services/mis-service';
import { clearAuthToken, getCurrentUser, getAuthToken, loginWithPassword, type AuthUser } from '@/services/api-client';
import type { StoreData, Role } from '@/services/types';
import { toast } from 'sonner';

interface ContextValue {
  data: StoreData;
  service: MisService;
  run: <T>(action: () => T, message?: string) => T | undefined;
  role: Role;
  setRole: (role: Role) => void;
  user: AuthUser | null;
  authLoading: boolean;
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
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    if (!getAuthToken()) {
      setAuthLoading(false);
      return;
    }
    getCurrentUser()
      .then((current) => { setUser(current); setRole(frontendRole(current.role)); })
      .catch(() => { clearAuthToken(); setUser(null); })
      .finally(() => setAuthLoading(false));
  }, []);

  async function signIn(email: string, password: string) {
    const current = await loginWithPassword(email, password);
    setUser(current);
    setRole(frontendRole(current.role));
  }

  function signOut() {
    clearAuthToken();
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
    <StoreContext.Provider value={{ data, service, run, role, setRole, user, authLoading, signIn, signOut }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("Workspace provider is missing");
  return context;
}
