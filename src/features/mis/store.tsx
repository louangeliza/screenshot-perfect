import { createContext, useContext, useState, type ReactNode } from 'react';
import { MockMisService, type MisService } from '@/services/mis-service';
import type { StoreData, Role } from '@/services/types';
import { toast } from 'sonner';
interface ContextValue { data:StoreData; service:MisService; run:<T>(action:()=>T,message?:string)=>T|undefined; role:Role; setRole:(role:Role)=>void }
const StoreContext=createContext<ContextValue|null>(null);
export function StoreProvider({children}:{children:ReactNode}){const [service]=useState(()=>new MockMisService());const [data,setData]=useState(service.data);const [role,setRole]=useState<Role>('Administrator');function run<T>(action:()=>T,message?:string):T|undefined{try{const result=action();setData(service.data);if(message)toast.success(message);return result;}catch(error){toast.error(error instanceof Error?error.message:'Unable to complete this action.');return undefined;}}return <StoreContext.Provider value={{data,service,run,role,setRole}}>{children}</StoreContext.Provider>;}
export function useStore(){const context=useContext(StoreContext);if(!context)throw new Error('Workspace provider is missing');return context;}
