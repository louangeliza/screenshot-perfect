import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { LayoutDashboard, ShoppingCart, Package, Boxes, ReceiptText, Truck, UsersRound, Users, ChartNoAxesCombined, Settings, Bell, Search, ChevronDown, PanelLeftClose, PanelLeftOpen, Sprout, CircleHelp, ArrowUpRight, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal, SearchInput, Status } from './shared';
import { useStore } from './store';
import { lowStock, nearExpiry, navigationForRole } from '@/services/mis-service';
import { getProducts } from '@/services/product-api';
import { isDemoMode } from '@/services/demo-api';

const navigation = [
  { title: 'Dashboard', path: '/', icon: LayoutDashboard },
  { title: 'Point of Sale', path: '/pos', icon: ShoppingCart },
  { title: 'Products', path: '/products', icon: Package },
  { title: 'Inventory', path: '/inventory', icon: Boxes },
  { title: 'Sales', path: '/sales', icon: ReceiptText },
  { title: 'Purchases', path: '/purchases', icon: Truck },
  { title: 'Suppliers', path: '/suppliers', icon: UsersRound },
  { title: 'Employees', path: '/employees', icon: Users },
  { title: 'Reports', path: '/reports', icon: ChartNoAxesCombined },
  { title: 'Settings', path: '/settings', icon: Settings },
] as const;

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { data, role, user, authLoading, signIn, signOut, stores, activeStore, switchStore, addStore } = useStore();
  const path = useRouterState({ select: s => s.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [panel, setPanel] = useState('');
  const [query, setQuery] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [activeInventoryCount, setActiveInventoryCount] = useState<number | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [addStoreOpen, setAddStoreOpen] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [storeBusy, setStoreBusy] = useState(false);
  const [storeError, setStoreError] = useState('');
  const active = navigation.find(n => n.path === path);
  const alerts = data.products.filter(p => lowStock(p) || nearExpiry(p, data.settings.expiryDays));

  useEffect(() => {
    const storeName = data.settings.name?.trim() || activeStore?.name?.trim() || 'Supermarket';
    document.title = `${storeName} | Supermarket MIS`;
  }, [data.settings.name, activeStore?.name]);

  useEffect(() => {
    let active = true;
    getProducts(false)
      .then(products => { if (active) setActiveInventoryCount(products.filter(product => !product.archived && product.stock <= product.minimum).length); })
      .catch(() => { if (active) setActiveInventoryCount(null); });
    return () => { active = false; };
  }, [path]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      await signIn(email, password);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setLoginBusy(false);
    }
  }

  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">Checking your session…</div>;

  if (!user) return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <form onSubmit={submitLogin} className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-7 shadow-sm">
        <div className="flex items-center gap-3"><span className="brand-mark"><Sprout size={25}/></span><div><h1 className="text-xl font-semibold">{data.settings.name}</h1><p className="text-sm text-muted-foreground">Supermarket Management System</p></div></div>
        <div><h2 className="text-lg font-semibold">Sign in</h2><p className="text-sm text-muted-foreground">Use your store account to continue.</p></div>
        <label className="field"><span>Email address</span><Input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@store.com"/></label>
        <label className="field"><span>Password</span><Input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></label>
        {loginError && <p className="text-sm text-destructive" role="alert">{loginError}</p>}
        <Button className="w-full" type="submit" disabled={loginBusy}>{loginBusy?'Signing in…':'Sign in'}</Button>
        <p className="text-xs text-muted-foreground">{isDemoMode() ? "Demo access is automatic. No account or backend required." : "Connects to your MIS backend."}</p>
      </form>
    </div>
  );

  return <div className={`workspace ${collapsed ? 'sidebar-collapsed' : ''}`}>
    {mobile && <div className="sidebar-backdrop" onClick={()=>setMobile(false)}/>}
    <aside className={`workspace-sidebar ${mobile ? 'mobile-open' : ''}`}>
      <Link to="/" className="brand"><span className="brand-mark"><Sprout size={25}/></span><span>{data.settings.name}<small>SUPERMARKET MIS</small></span></Link>
      <div className="relative px-3">
        <button
          type="button"
          className="store-location w-full"
          aria-expanded={workspaceOpen}
          aria-haspopup="true"
          onClick={() => setWorkspaceOpen(open => !open)}
        >
          <span className="location-icon"><ShoppingCart size={18}/></span>
          <div className="min-w-0 flex-1 text-left">
            <strong className="block truncate">{data.settings.name || 'Store workspace'}</strong>
            <small className="block truncate">{user.email}</small>
          </div>
          <ChevronDown size={14} className={workspaceOpen ? 'rotate-180 transition-transform' : 'transition-transform'}/>
        </button>
        {workspaceOpen && (
          <div className="absolute left-3 right-3 top-full z-50 mt-2 rounded-lg border bg-card p-3 shadow-lg">
            <div className="border-b pb-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Your stores</p>
              <div className="max-h-52 space-y-1 overflow-y-auto">
                {stores.map(store => (
                  <button key={store.id} type="button"
                    className={`flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-muted ${activeStore?.id === store.id ? 'bg-muted font-semibold' : ''}`}
                    onClick={async () => {
                      if (store.id === activeStore?.id) { setWorkspaceOpen(false); return; }
                      try { await switchStore(store.id); }
                      catch (error) { setStoreError(error instanceof Error ? error.message : 'Could not switch stores.'); }
                    }}>
                    <span className="min-w-0 truncate">{store.name}</span>
                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">{store.role.replace('_', ' ')}</span>
                  </button>
                ))}
              </div>
              <Button variant="outline" className="mt-2 w-full"
                onClick={() => { setWorkspaceOpen(false); setAddStoreOpen(true); setStoreError(''); }}>
                + Add a store
              </Button>
            </div>
            <div className="py-3">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              <p className="mt-1 text-xs text-muted-foreground">{role}</p>
            </div>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => { setWorkspaceOpen(false); setMobile(false); window.location.href = '/settings'; }}
            >
              <Settings size={15}/> Store settings
            </Button>
          </div>
        )}
      </div>
      <span className="nav-label">WORKSPACE</span>
      <nav>{navigation.filter(n=>navigationForRole(role).includes(n.title)).map((n,i)=><Button key={n.path} variant="ghost" asChild className={`nav-item ${path===n.path?'nav-active':''} ${i===8?'nav-break':''}`} title={n.title}><Link to={n.path} onClick={()=>setMobile(false)}><n.icon size={18}/><span>{n.title}</span>{n.title==='Inventory'&&activeInventoryCount!==null&&activeInventoryCount>0&&<small>{activeInventoryCount}</small>}</Link></Button>)}</nav>
      <div className="sidebar-bottom">
        <Button variant="ghost" onClick={()=>setPanel('help')}><CircleHelp size={18}/><span>Help & support</span><ArrowUpRight size={14}/></Button>
        <div className="sidebar-user"><span className="avatar">{user.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase()}</span><div><strong>{user.name}</strong><small>{role}</small></div><Button variant="ghost" size="icon" title="Sign out" onClick={signOut}><LogOut/></Button></div>
      </div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-header"><div className="header-left"><Button variant="ghost" size="icon" title={collapsed?'Expand navigation':'Collapse navigation'} onClick={()=>{if(window.innerWidth<900)setMobile(!mobile);else setCollapsed(!collapsed);}}>{collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}</Button><span className="header-divider"/><strong>{active?.title??'Dashboard'}</strong></div><div className="header-right">{isDemoMode() && <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700">DEMO · resets on refresh</span>}<Button variant="ghost" className="global-search" onClick={()=>setPanel('search')}><Search/><span>Search anything…</span><kbd>⌘ K</kbd></Button><Button variant="ghost" size="icon" className="notification-button" title="Notifications" onClick={()=>setPanel('notifications')}><Bell/><span/></Button><span className="header-divider"/><Button variant="ghost" className="profile-button" onClick={()=>setPanel('profile')}><span className="avatar small">{user.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase()}</span><span>{user.name}</span><ChevronDown size={14}/></Button></div></header>
      <main className="page-content">{children}</main>
      <footer className="workspace-footer"><span>© {new Date().getFullYear()} {data.settings.name}. All rights reserved.</span><span><i/> API connected <span className="footer-version">v1.0.0</span></span></footer>
    </div>
    <Modal title="Add a store" open={addStoreOpen} onClose={()=>{if(!storeBusy)setAddStoreOpen(false);}}>
      <form className="space-y-4" onSubmit={async event => {
        event.preventDefault();
        setStoreBusy(true);
        setStoreError('');
        try {
          await addStore(newStoreName.trim());
          setAddStoreOpen(false);
          setNewStoreName('');
        } catch (error) {
          setStoreError(error instanceof Error ? error.message : 'Could not create store.');
        } finally {
          setStoreBusy(false);
        }
      }}>
        <p className="text-sm text-muted-foreground">Create another supermarket workspace. Your account will automatically become its Administrator.</p>
        <label className="field"><span>Store name</span><Input required minLength={2} maxLength={150} value={newStoreName} onChange={event=>setNewStoreName(event.target.value)} placeholder="e.g. Downtown Supermarket"/></label>
        {storeError && <p className="text-sm text-destructive" role="alert">{storeError}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={storeBusy} onClick={()=>setAddStoreOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={storeBusy || newStoreName.trim().length<2}>{storeBusy?'Creating…':'Create store'}</Button>
        </div>
      </form>
    </Modal>
    <Modal title={panel==='search'?'Search store':panel==='notifications'?'Notifications':panel==='profile'?'Your account':'Help & support'} open={Boolean(panel)} onClose={()=>setPanel('')}>
      {panel==='search'?<><SearchInput value={query} onChange={setQuery} placeholder="Search products, SKU or barcode…"/><div className="search-results">{data.products.filter(p=>!p.archived&&`${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(query.toLowerCase())).slice(0,8).map(p=><Button key={p.id} variant="ghost" asChild><Link to="/products" onClick={()=>setPanel('')}><Package/><span>{p.name}<small>{p.sku}</small></span><ArrowUpRight/></Link></Button>)}</div></>:panel==='notifications'?<div className="notification-list">{alerts.map(p=><Link key={p.id} to="/inventory" onClick={()=>setPanel('')}><span className="alert-icon"><Package size={18}/></span><div><strong>{p.name}</strong><p>{lowStock(p)?`${p.stock} in stock · minimum ${p.minimum}`:`Expires ${p.expiry}`}</p></div><Status tone="warning">Attention</Status></Link>)}</div>:panel==='profile'?<><div className="profile-summary"><span className="avatar">{user.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase()}</span><div><strong>{user.name}</strong><p>{user.email}</p></div></div><p className="muted-note">Signed in with your store account.</p><Button variant="outline" onClick={()=>{setPanel('');signOut();}}><LogOut/> Sign out</Button></>:<div className="help-content"><p>For store assistance, contact your manager.</p><strong>{data.settings.phone}</strong><p>{data.settings.address}</p></div>}
    </Modal>
  </div>;
}
