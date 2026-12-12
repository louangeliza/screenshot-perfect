import { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { useStore } from './store';
import { DataTable, Field, Money, PageHeading, Status, downloadCsv } from './shared';
import { getReportsOverview, type ReportsOverview } from '@/services/reports-api';
import type { Settings as S } from '@/services/types';
import { getStoreSettings, updateStoreSettings } from '@/services/settings-api';

const reports = ['Daily sales', 'Weekly sales', 'Monthly sales', 'Product performance', 'Purchases', 'Inventory valuation', 'Low stock', 'Expiry', 'Profit & loss'];

function kigaliDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function shiftDate(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getReportRange(name: string) {
  const today = kigaliDate();
  if (name === 'Daily sales') return { from: today, to: today };
  if (name === 'Weekly sales') {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    const daysSinceMonday = (weekday + 6) % 7;
    return { from: shiftDate(today, -daysSinceMonday), to: today };
  }
  if (name === 'Monthly sales') return { from: `${today.slice(0, 7)}-01`, to: today };
  return null;
}

export function Reports() {
  const [report, setReport] = useState('Daily sales');
  const [from, setFrom] = useState(kigaliDate());
  const [to, setTo] = useState(kigaliDate());
  const [overview, setOverview] = useState<ReportsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getReportsOverview(from, to)
      .then(result => { if (active) setOverview(result); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load reports.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to]);

  const sales = overview?.sales;
  const inventory = overview?.inventory;
  const purchases = overview?.purchases;
  const productRows = overview?.productPerformance ?? [];
  const inventoryRows = inventory?.products ?? [];
  const lowStockRows = inventoryRows.filter(row => row.status === 'LOW_STOCK');
  const expiryRows = inventoryRows.filter(row => row.status === 'EXPIRED' || row.status === 'NEARING_EXPIRY');

  const exportRows = (): Array<Record<string, string | number>> => {
    if (!overview) return [];
    if (report === 'Product performance') return productRows.map(row => ({ product: row.name, units: row.units, revenue: row.revenue, cost: row.cost, grossProfit: row.profit }));
    if (report === 'Purchases') return purchases?.suppliers.map(row => ({ supplier: row.supplier, orders: row.orders, orderedValue: row.orderedValue })) ?? [];
    if (report === 'Inventory valuation') return inventoryRows.map(row => ({ product: row.name, sku: row.sku, stock: row.stock, unitCost: row.cost, valueAtCost: row.value }));
    if (report === 'Low stock') return lowStockRows.map(row => ({ product: row.name, stock: row.stock, minimum: row.minimum, category: row.category }));
    if (report === 'Expiry') return expiryRows.map(row => ({ product: row.name, expiry: row.expiry ?? '', stock: row.stock, status: row.status }));
    return [{ from, to, revenue: sales?.revenue ?? 0, transactions: sales?.transactions ?? 0, units: sales?.units ?? 0, costOfGoods: sales?.costOfGoods ?? 0, grossProfit: sales?.grossProfit ?? 0, refunds: sales?.refunds ?? 0 }];
  };

  const metrics = report === 'Purchases'
    ? [['Purchase orders', purchases?.orders ?? 0], ['Ordered value', purchases?.orderedValue ?? 0], ['Received value', purchases?.receivedValue ?? 0], ['Pending value', purchases?.pendingValue ?? 0]]
    : report === 'Inventory valuation' || report === 'Low stock' || report === 'Expiry'
      ? [['Active products', inventory?.totalProducts ?? 0], ['Stock units', inventory?.totalUnits ?? 0], ['Inventory value', inventory?.totalValueAtCost ?? 0], ['Low stock', inventory?.lowStockCount ?? 0]]
      : [['Revenue', sales?.revenue ?? 0], ['Transactions', sales?.transactions ?? 0], ['Cost of goods', sales?.costOfGoods ?? 0], ['Gross profit', sales?.grossProfit ?? 0]];

  const isMoneyMetric = (label: string) => ['Ordered value', 'Received value', 'Pending value', 'Inventory value', 'Revenue', 'Cost of goods', 'Gross profit'].includes(label);

  return <>
    <PageHeading title="Reports" description="Clear numbers for better decisions.">
      <div className="date-controls">
        <Input type="date" aria-label="Report start date" value={from} max={to} onChange={e => setFrom(e.target.value)} />
        <Input type="date" aria-label="Report end date" value={to} min={from} onChange={e => setTo(e.target.value)} />
      </div>
      <Button variant="outline" disabled={!overview || loading} onClick={() => { downloadCsv(`windmart-${report.toLowerCase().replaceAll(' ', '-')}`, exportRows()); toast.success('Report exported'); }}><Download />Export CSV</Button>
    </PageHeading>
    <div className="tabs-strip">{reports.map(name => <Button key={name} variant="ghost" className={report === name ? 'tab-active' : ''} onClick={() => {
        setReport(name);
        const range = getReportRange(name);
        if (range) {
          setFrom(range.from);
          setTo(range.to);
        }
      }}>{name}</Button>)}</div>
    {error && <div className="section-surface flex items-center justify-between gap-3"><p className="text-sm text-destructive">{error}</p><Button variant="outline" onClick={() => { setLoading(true); getReportsOverview(from, to).then(setOverview).catch(e => setError(e instanceof Error ? e.message : 'Unable to load reports.')).finally(() => setLoading(false)); }}><RefreshCw />Retry</Button></div>}
    {loading && <div className="section-surface text-sm text-muted-foreground">Loading live reports…</div>}
    {overview && <>
      <div className="metric-grid">{metrics.map(([label, value]) => <div className="metric" key={String(label)}><div className="metric-top">{label}</div><div className="metric-value long-value">{isMoneyMetric(String(label)) ? <Money value={Number(value)} /> : Number(value).toLocaleString('en-US')}</div></div>)}</div>
      {['Daily sales', 'Weekly sales', 'Monthly sales', 'Profit & loss'].includes(report) && <div className="report-grid">
        <section className="section-surface"><div className="section-header"><div><h2>{report}</h2><p>{from} to {to}</p></div></div><div className="report-breakdown">{(sales?.trend ?? []).map(row => <div key={row.date}><span>{row.date}</span><strong><Money value={row.revenue} /></strong></div>)}{!sales?.trend.length && <p className="text-sm text-muted-foreground">No sales in this period.</p>}</div></section>
        <section className="section-surface"><div className="section-header"><h2>Profit & loss summary</h2></div><div className="report-breakdown"><div><span>Net sales (before tax)</span><Money value={sales?.revenue ?? 0}/></div><div><span>Cost of goods sold</span><span>−<Money value={sales?.costOfGoods ?? 0}/></span></div><div><span>Gross margin</span><span>{sales?.grossMargin ?? 0}%</span></div><div><span>Gross profit</span><Money value={sales?.grossProfit ?? 0}/></div><div><span>Refunds</span><Money value={sales?.refunds ?? 0}/></div></div></section>
      </div>}
      {report === 'Product performance' && <section className="section-surface"><DataTable rows={productRows} empty="No product sales in this period." columns={[{key:'name',label:'Product',value:r=>r.name},{key:'units',label:'Units sold',value:r=>r.units},{key:'revenue',label:'Revenue',value:r=>r.revenue,render:r=><Money value={r.revenue}/>},{key:'cost',label:'Cost',value:r=>r.cost,render:r=><Money value={r.cost}/>},{key:'profit',label:'Gross profit',value:r=>r.profit,render:r=><Money value={r.profit}/>}]}/></section>}
      {report === 'Purchases' && <section className="section-surface"><div className="section-header"><div><h2>Supplier purchases</h2><p>{purchases?.unitsReceived.toLocaleString()} of {purchases?.unitsOrdered.toLocaleString()} units received</p></div></div><DataTable rows={purchases?.suppliers ?? []} empty="No purchases in this period." columns={[{key:'supplier',label:'Supplier',value:r=>r.supplier},{key:'orders',label:'Orders',value:r=>r.orders},{key:'value',label:'Ordered value',value:r=>r.orderedValue,render:r=><Money value={r.orderedValue}/>}]}/></section>}
      {report === 'Inventory valuation' && <section className="section-surface"><DataTable rows={inventoryRows} empty="No active products." columns={[{key:'name',label:'Product',value:r=>r.name},{key:'sku',label:'SKU',value:r=>r.sku},{key:'category',label:'Category',value:r=>r.category},{key:'stock',label:'Stock',value:r=>r.stock},{key:'cost',label:'Unit cost',value:r=>r.cost,render:r=><Money value={r.cost}/>},{key:'value',label:'Value at cost',value:r=>r.value,render:r=><Money value={r.value}/>}]}/></section>}
      {report === 'Low stock' && <section className="section-surface"><DataTable rows={lowStockRows} empty="No low-stock products." columns={[{key:'name',label:'Product',value:r=>r.name},{key:'category',label:'Category',value:r=>r.category},{key:'stock',label:'Current stock',value:r=>r.stock},{key:'minimum',label:'Minimum stock',value:r=>r.minimum}]}/></section>}
      {report === 'Expiry' && <section className="section-surface"><DataTable rows={expiryRows} empty="No expired or near-expiry products." columns={[{key:'name',label:'Product',value:r=>r.name},{key:'expiry',label:'Expiry date',value:r=>r.expiry ?? '—'},{key:'stock',label:'Stock',value:r=>r.stock},{key:'status',label:'Status',value:r=>r.status,render:r=><Status tone={r.status === 'EXPIRED' ? 'danger' : 'warning'}>{r.status === 'EXPIRED' ? 'Expired' : 'Expiring soon'}</Status>}]}/></section>}
    </>}
  </>;
}

export function SettingsPage() {
  const { data, updateSettings } = useStore();
  const [form, setForm] = useState<S>(data.settings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getStoreSettings()
      .then(settings => {
        if (active) {
          setForm(settings);
          updateSettings(settings);
        }
      })
      .catch(error => toast.error(error instanceof Error ? error.message : "Could not load store settings."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function update<K extends keyof S>(key: K, value: S[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!form.name.trim() || !/^[A-Z]{3}$/.test(form.currency) || form.taxRate < 0 || form.taxRate > 100 || !Number.isInteger(form.expiryDays) || form.expiryDays < 1 || form.expiryDays > 365) {
      toast.error("Check the store name, 3-letter currency code, tax rate and expiry alert days.");
      return;
    }
    setSaving(true);
    try {
      const saved = await updateStoreSettings({ ...form, name: form.name.trim(), currency: form.currency.toUpperCase() });
      setForm(saved);
      updateSettings(saved);
      toast.success("Store settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save store settings.");
    } finally {
      setSaving(false);
    }
  }

  const field = (label: string, value: string, onChange: (value: string) => void, props: React.ComponentProps<typeof Input> = {}) =>
    <Field label={label}><Input {...props} value={value} onChange={event => onChange(event.target.value)} /></Field>;

  if (loading) return <><PageHeading title="Settings" description="Store details, receipts, and alert preferences." /><p className="p-6 text-sm text-muted-foreground">Loading store settings…</p></>;

  return <>
    <PageHeading title="Settings" description="Store details, receipts, and alert preferences." />
    <form className="settings-layout" onSubmit={submit}>
      <div className="settings-section">
        <h2>Store details</h2><p>Shown in the workspace and on receipts.</p>
        <div className="form-grid">
          {field("Supermarket name", form.name, value => update("name", value), { required: true, maxLength: 150 })}
          {field("Phone number", form.phone, value => update("phone", value), { type: "tel", maxLength: 40 })}
          <div className="form-full">{field("Business address", form.address, value => update("address", value), { maxLength: 300 })}</div>
        </div>
      </div>
      <div className="settings-section">
        <h2>Money</h2><p>Currency and tax used at checkout.</p>
        <div className="form-grid">
          {field("Currency code", form.currency, value => update("currency", value.toUpperCase()), { required: true, minLength: 3, maxLength: 3, placeholder: "RWF" })}
          <Field label="Tax rate (%)"><Input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={event => update("taxRate", Number(event.target.value))} /></Field>
        </div>
      </div>
      <div className="settings-section">
        <h2>Receipts</h2><p>Customise what customers see.</p>
        <Field label="Receipt footer"><textarea maxLength={1000} value={form.receiptFooter} onChange={event => update("receiptFooter", event.target.value)} /></Field>
        <label className="checkbox-field"><input type="checkbox" checked={form.showTax} onChange={event => update("showTax", event.target.checked)} />Show tax line on receipts</label>
      </div>
      <div className="settings-section">
        <h2>Inventory alerts</h2><p>Minimum stock is set per product.</p>
        <Field label="Warn about expiry this many days ahead"><Input type="number" min="1" max="365" step="1" value={form.expiryDays} onChange={event => update("expiryDays", Number(event.target.value))} /></Field>
      </div>
      <div className="settings-actions">
        <Button variant="outline" type="button" disabled={saving} onClick={() => setForm(data.settings)}>Discard changes</Button>
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>
      </div>
    </form>
  </>;
}
