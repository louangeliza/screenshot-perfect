import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Printer, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { DataTable, Modal, Money, PageHeading, SearchInput, Select, Status, downloadCsv } from './shared';
import { Receipt, downloadReceipt } from './receipt';
import { PaymentIcon } from './dashboard';
import { saleMetrics } from '@/services/mis-service';
import { getSales, refundSale } from '@/services/sales-api';
import type { Sale } from '@/services/types';

export function Sales() {
  const { data, role } = useStore();
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [payment, setPayment] = useState('All payments');
  const [cashier, setCashier] = useState('All cashiers');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<Sale | null>(null);
  const [refundMode, setRefundMode] = useState(false);
  const [reason, setReason] = useState('');
  const [savingRefund, setSavingRefund] = useState(false);

  async function refresh() {
    const rows = await getSales();
    setSales(rows);
  }

  useEffect(() => {
    let active = true;
    getSales()
      .then(rows => { if (active) setSales(rows); })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'Could not load sales.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const cashiers = useMemo(() => [...new Set(sales.map(sale => sale.cashier))], [sales]);
  const visibleSales = useMemo(() => sales.filter(sale =>
    sale.id.toLowerCase().includes(query.toLowerCase()) &&
    (payment === 'All payments' || sale.payment === payment) &&
    (cashier === 'All cashiers' || sale.cashier === cashier) &&
    (!from || sale.date.slice(0, 10) >= from) &&
    (!to || sale.date.slice(0, 10) <= to)
  ).sort((a, b) => b.date.localeCompare(a.date)), [sales, query, payment, cashier, from, to]);
  const metrics = saleMetrics(visibleSales);
  const current = selected ? sales.find(sale => sale.id === selected.id) ?? selected : null;
  const canRefund = role === 'Administrator' || role === 'Manager';

  async function submitRefund(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || !reason.trim() || savingRefund) return;
    setSavingRefund(true);
    try {
      await refundSale(current.id, reason.trim());
      await refresh();
      toast.success('Refund recorded and stock returned to inventory.');
      setRefundMode(false);
      setReason('');
      setSelected(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not refund this sale.');
    } finally {
      setSavingRefund(false);
    }
  }

  return <>
    <PageHeading title="Sales" description="Every transaction, all in one place.">
      <Button variant="outline" onClick={() => downloadCsv('windmart-sales', visibleSales.map(sale => ({
        receipt: sale.id, date: sale.date, cashier: sale.cashier, payment: sale.payment,
        subtotal: sale.subtotal, discount: sale.discount, tax: sale.tax, total: sale.total,
        status: sale.refunded ? 'Refunded' : 'Completed',
      })))}><Download />Export sales</Button>
    </PageHeading>
    <section className="section-surface">
      <div className="mini-summary">
        <div><span>Net revenue</span><strong><Money value={metrics.revenue} /></strong></div>
        <div><span>Completed transactions</span><strong>{metrics.transactions}</strong></div>
        <div><span>Average sale</span><strong><Money value={metrics.transactions ? metrics.revenue / metrics.transactions : 0} /></strong></div>
        <div><span>Refunded transactions</span><strong>{visibleSales.filter(sale => sale.refunded).length}</strong></div>
      </div>
      <div className="table-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search receipt number…" />
        <div>
          <Select label="Payment method" value={payment} onChange={setPayment} options={['All payments', 'Cash', 'Mobile money', 'Card']} />
          <Select label="Cashier filter" value={cashier} onChange={setCashier} options={['All cashiers', ...cashiers]} />
        </div>
        <div className="date-controls">
          <Input type="date" aria-label="Sales start date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} />
          <span>to</span>
          <Input type="date" aria-label="Sales end date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} />
        </div>
      </div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading sales…</p> : <DataTable rows={visibleSales} columns={[
        { key: 'id', label: 'Receipt', value: sale => sale.id, render: sale => <span className="receipt-id">#{sale.id}</span> },
        { key: 'date', label: 'Date & time', value: sale => sale.date, render: sale => new Date(sale.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) },
        { key: 'cashier', label: 'Cashier', value: sale => sale.cashier },
        { key: 'items', label: 'Items', value: sale => sale.items.reduce((sum, item) => sum + item.quantity, 0) },
        { key: 'total', label: 'Total', value: sale => sale.total, render: sale => <Money value={sale.total} /> },
        { key: 'payment', label: 'Payment', value: sale => sale.payment, render: sale => <span className="payment-label"><PaymentIcon payment={sale.payment} />{sale.payment}</span> },
        { key: 'status', label: 'Status', value: sale => sale.refunded ? 'Refunded' : 'Completed', render: sale => <Status tone={sale.refunded ? 'warning' : 'success'}>{sale.refunded ? 'Refunded' : 'Completed'}</Status> },
        { key: 'actions', label: '', value: sale => sale.id, render: sale => <Button variant="ghost" size="icon" title={`View receipt ${sale.id}`} onClick={() => { setSelected(sale); setRefundMode(false); }}><Eye /></Button> },
      ]} />}
    </section>
    <Modal title={refundMode ? 'Return & refund' : `Receipt ${current?.id ?? ''}`} open={Boolean(current)} onClose={() => { if (!savingRefund) { setSelected(null); setRefundMode(false); setReason(''); } }}>
      {current && (!refundMode ? <>
        <Receipt sale={current} />
        <div className="form-actions">
          {canRefund && <Button variant="outline" disabled={current.refunded} onClick={() => setRefundMode(true)}><RotateCcw />Refund</Button>}
          <Button variant="outline" onClick={() => downloadReceipt(current, data.settings.name, data.settings.currency)}><Download /></Button>
          <Button onClick={() => window.print()}><Printer />Print</Button>
        </div>
      </> : <form onSubmit={submitRefund}>
        <p className="muted-note">This performs a full refund. All items from this sale will be returned to inventory.</p>
        <div className="checkout-total"><Money value={current.total} /></div>
        <label className="field"><span>Reason for return</span><Input required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Enter return reason" /></label>
        <div className="form-actions">
          <Button variant="outline" type="button" disabled={savingRefund} onClick={() => setRefundMode(false)}>Cancel</Button>
          <Button variant="destructive" type="submit" disabled={savingRefund || !reason.trim()}>{savingRefund ? 'Processing…' : 'Confirm refund'}</Button>
        </div>
      </form>)}
    </Modal>
  </>;
}
