import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, CreditCard, Banknote, Smartphone, Package, ReceiptText, TrendingUp, ShoppingBag, Wallet, Clock3, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { DataTable, Money, PageHeading, ProductArt, Select, Status, downloadCsv } from './shared';
import { getDashboardOverview, type DashboardOverview } from '@/services/api-client';
import type { Sale } from '@/services/types';

function kigaliDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function dateDaysAgo(days: number) {
  const date = new Date(`${kigaliDate()}T12:00:00+02:00`);
  date.setDate(date.getDate() - days);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function amount(value: number, currency: string) {
  return `${Math.round(value).toLocaleString('en-US')} ${currency}`;
}
function paymentLabel(payment: string) {
  return payment === 'MOBILE_MONEY' ? 'Mobile money' : payment === 'CASH' ? 'Cash' : 'Card';
}
export function PaymentIcon({ payment }: { payment: string }) {
  const normalized = payment.toUpperCase().replaceAll(' ', '_');
  return normalized === 'CASH' ? <Banknote/> : normalized === 'CARD' ? <CreditCard/> : <Smartphone/>;
}

function paymentIcon(payment: string) {
  return payment === 'CASH' ? <Banknote/> : payment === 'CARD' ? <CreditCard/> : <Smartphone/>;
}

function DashboardSalesChart({ overview }: { overview: DashboardOverview }) {
  const values = overview.salesTrend.map(row => ({ time: row.date.slice(5), revenue: row.revenue }));
  return <ResponsiveContainer width="100%" height="100%"><AreaChart data={values} margin={{top:10,right:8,left:0,bottom:0}}><defs><linearGradient id="sales-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={.16}/><stop offset="100%" stopColor="var(--primary)" stopOpacity={.015}/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3"/><XAxis dataKey="time" tick={{fill:'var(--muted-foreground)',fontSize:10}} axisLine={false} tickLine={false} minTickGap={20} dy={7}/><YAxis tickFormatter={v=>v>=1000000?`${(v/1000000).toFixed(1)}M`:`${v/1000}k`} tick={{fill:'var(--muted-foreground)',fontSize:10}} axisLine={false} tickLine={false} width={48}/><Tooltip content={({active,payload,label})=>active&&payload?.length?<div className="chart-tooltip"><p>{label}</p><strong>{amount(Number(payload[0]?.value??0),overview.currency)}</strong></div>:null}/><Area type="monotone" dataKey="revenue" stroke="var(--primary)" strokeWidth={2.5} fill="url(#sales-area)" activeDot={{r:4,fill:'var(--primary)',stroke:'var(--card)',strokeWidth:2}}/></AreaChart></ResponsiveContainer>;
}

export function SalesChart({ sales, daily = false }: { sales: Sale[]; daily?: boolean }) {
  const grouped = new Map<string, number>();
  for (const sale of sales) {
    if (sale.refunded) continue;
    const key = daily ? sale.date.slice(11, 16) : sale.date.slice(0, 10);
    grouped.set(key, (grouped.get(key) ?? 0) + sale.total);
  }
  const values = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([time, revenue]) => ({ time, revenue }));
  return <ResponsiveContainer width="100%" height="100%"><AreaChart data={values} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
    <defs><linearGradient id="report-sales-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={.16}/><stop offset="100%" stopColor="var(--primary)" stopOpacity={.015}/></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3"/>
    <XAxis dataKey="time" tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} axisLine={false} tickLine={false}/>
    <YAxis tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} axisLine={false} tickLine={false} width={48}/>
    <Tooltip formatter={(value) => [Number(value).toLocaleString('en-US') + ' RWF', 'Revenue']}/>
    <Area type="monotone" dataKey="revenue" stroke="var(--primary)" strokeWidth={2.5} fill="url(#report-sales-area)"/>
  </AreaChart></ResponsiveContainer>;
}

export function Dashboard() {
  const { data, user } = useStore();
  const [period, setPeriod] = useState('Today');
  const [date, setDate] = useState(kigaliDate());
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const from = period === 'Last 7 days' ? dateDaysAgo(6) : period === 'This month' ? `${date.slice(0,7)}-01` : period === 'Yesterday' ? dateDaysAgo(1) : date;
  const to = period === 'Yesterday' ? dateDaysAgo(1) : date;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getDashboardOverview(from, to)
      .then(result => { if (active) setOverview(result); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load dashboard data.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to]);

  const cards = overview ? [
    { label: 'Total revenue', value: overview.metrics.revenue, change: overview.metrics.changes.revenue, icon: Wallet, currency: true },
    { label: 'Transactions', value: overview.metrics.transactions, change: overview.metrics.changes.transactions, icon: ReceiptText, currency: false },
    { label: 'Products sold', value: overview.metrics.units, change: overview.metrics.changes.units, icon: ShoppingBag, currency: false },
    { label: 'Estimated gross profit', value: overview.metrics.profit, change: overview.metrics.changes.profit, icon: TrendingUp, currency: true },
  ] : [];

  const recentRows = useMemo(() => overview?.recentSales ?? [], [overview]);
  const productById = new Map(data.products.map(product => [product.id, product]));
  const inventory = overview?.inventory;

  return <>
    <PageHeading title="Overview" description={`Welcome back, ${user?.name ?? 'there'}. Here’s how your store is doing.`}>
      <div className="date-controls"><CalendarDays size={14}/><Input type="date" aria-label="Dashboard date" value={date} onChange={e=>{setDate(e.target.value);setPeriod('Today');}}/></div>
      <Button variant="outline" disabled={!overview} onClick={()=>overview&&downloadCsv('supermarket-dashboard',[{period:from,revenue:overview.metrics.revenue,transactions:overview.metrics.transactions,productsSold:overview.metrics.units,grossProfit:overview.metrics.profit,refunds:overview.metrics.refunds}])}><ArrowDownToLine/> Export report</Button>
    </PageHeading>

    {error && <div className="section-surface flex items-center justify-between gap-3"><p className="text-sm text-destructive">{error}</p><Button variant="outline" onClick={()=>{setError('');setLoading(true);getDashboardOverview(from,to).then(setOverview).catch(e=>setError(e instanceof Error?e.message:'Unable to load dashboard data.')).finally(()=>setLoading(false));}}><RefreshCw/> Retry</Button></div>}
    {loading && !overview && <div className="section-surface text-sm text-muted-foreground">Loading live dashboard data…</div>}

    <div className="metric-grid">{cards.map(card=>{const Icon=card.icon;return <div className="metric" key={card.label}><div className="metric-top"><span>{card.label}</span><span className="metric-icon"><Icon size={17}/></span></div><div className="metric-value">{card.value.toLocaleString('en-US')}{card.currency&&<small>{overview?.currency}</small>}</div><div className="metric-bottom">{card.change===null?<span className="text-muted-foreground">No previous-period data</span>:<><span className={`metric-change ${card.change<0?'negative':''}`}><ArrowUpRight size={11}/>{Math.abs(card.change).toFixed(1)}%</span><span>vs. previous period</span></>}</div></div>;})}</div>

    <div className="dashboard-middle">
      <section className="section-surface"><div className="section-header"><div><h2>Sales performance</h2><p>Revenue by day · {period}</p></div><div className="chart-toolbar"><span><i className="legend-dot"/>Revenue</span><Select label="Sales performance period" value={period} onChange={setPeriod} options={['Today','Yesterday','Last 7 days','This month']}/></div></div><div className="chart-summary"><strong>{overview?amount(overview.metrics.revenue,overview.currency):'—'}</strong><span>{overview?.metrics.transactions??0} transactions</span></div><div className="sales-chart">{overview&&<DashboardSalesChart overview={overview}/>}</div></section>
      <section className="section-surface"><div className="section-header"><h2>Inventory overview</h2><Button variant="ghost" size="icon" asChild title="View inventory"><Link to="/inventory"><ArrowUpRight/></Link></Button></div><div className="inventory-stats"><div className="inventory-stat"><span>Active products</span><strong>{inventory?.activeProducts??'—'}</strong></div><div className="inventory-stat"><span>Total stock units</span><strong>{inventory?.stockUnits.toLocaleString()??'—'}</strong></div></div><div className="inventory-progress" role="img" aria-label="Inventory status"><span style={{width:`${inventory?.activeProducts?Math.max(0,inventory.activeProducts-inventory.lowStockCount)/inventory.activeProducts*100:0}%`}}/><span style={{width:`${inventory?.activeProducts?Math.max(0,inventory.lowStockCount-inventory.outOfStockCount)/inventory.activeProducts*100:0}%`}}/><span style={{width:`${inventory?.activeProducts?inventory.outOfStockCount/inventory.activeProducts*100:0}%`}}/></div><div className="inventory-legend"><span><i/>In stock {Math.max(0,(inventory?.activeProducts??0)-(inventory?.lowStockCount??0))}</span><span><i/>Low stock {Math.max(0,(inventory?.lowStockCount??0)-(inventory?.outOfStockCount??0))}</span><span><i/>Out of stock {inventory?.outOfStockCount??0}</span></div><div className="inventory-alerts"><Link to="/inventory"><span className="alert-icon"><Package size={16}/></span><div><strong>{inventory?.lowStockCount??0} products running low</strong><p>Restock to keep your shelves ready</p></div><ChevronRight/></Link><Link to="/inventory"><span className="alert-icon danger"><Clock3 size={16}/></span><div><strong>{inventory?.nearingExpiryCount??0} products nearing expiry</strong><p>{inventory?.expiredCount??0} expired products · check stock</p></div><ChevronRight/></Link></div></section>
    </div>

    <div className="dashboard-bottom">
      <section className="section-surface"><div className="section-header"><div><h2>Recent sales</h2><p>Your latest store transactions</p></div><Button variant="ghost" asChild><Link to="/sales">View all sales <ArrowRight/></Link></Button></div><DataTable rows={recentRows} pageSize={5} empty="No sales for this period" columns={[{key:'receipt',label:'Receipt',value:s=>s.id,render:s=><span className="receipt-id">#{s.id.slice(-8).toUpperCase()}</span>},{key:'time',label:'Time',value:s=>s.date,render:s=><span>{new Date(s.date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Kigali'})}</span>},{key:'cashier',label:'Cashier',value:s=>s.cashier.name,render:s=>s.cashier.name.split(' ')[0]},{key:'amount',label:'Amount',value:s=>Number(s.total),render:s=><span>{amount(Number(s.total),overview?.currency??'RWF')}</span>},{key:'payment',label:'Payment',value:s=>s.payment,render:s=><span className="payment-label">{paymentIcon(s.payment)}{paymentLabel(s.payment)}</span>},{key:'status',label:'Status',value:s=>Number(s.refunded)>0?'Refunded':'Completed',render:s=><Status tone={Number(s.refunded)>0?'warning':'success'}>{Number(s.refunded)>0?'Refunded':'Completed'}</Status>}]}/></section>
      <section className="section-surface"><div className="section-header"><div><h2>Top-selling products</h2><p>Most popular with your customers</p></div><Status>{period}</Status></div><div className="top-products">{overview?.topProducts.map((item,index)=>{const product=productById.get(item.productId);return <div className="top-product" key={item.productId}><span className="rank">{index+1}</span><ProductArt kind={product?.image??'rice'} name={item.name}/><div><strong>{item.name}</strong><span className="subtext">{item.unitsSold} units sold</span></div><div className="top-revenue"><strong>{item.revenue.toLocaleString()}</strong><span className="subtext">{overview.currency}</span></div></div>;})}{!overview?.topProducts.length&&<div className="empty-state">No sales for this period</div>}</div><Link to="/reports" className="section-link">View product performance <ArrowRight/></Link></section>
    </div>
    <div className="inventory-valuation-note"><span>Inventory value at cost</span><strong>{inventory?amount(inventory.inventoryValueAtCost,overview?.currency??'RWF'):'—'}</strong><span>{inventory?.expiredCount??0} expired · {overview?.metrics.refunds?amount(overview.metrics.refunds,overview.currency)+' refunded':''}</span></div>
  </>;
}
