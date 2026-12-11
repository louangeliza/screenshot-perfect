import { useEffect, useMemo, useState } from 'react';
import { Plus, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { DataTable, Field, Modal, Money, PageHeading, ProductArt, SearchInput, Select, Status, downloadCsv } from './shared';
import type { Product, MovementType } from '@/services/types';
import { getInventoryMovements, getInventoryProducts, createInventoryMovement, type InventoryMovement } from '@/services/inventory-api';
import type { ProductRecord } from '@/services/product-api';

const movementTypes: MovementType[] = ['Adjustment', 'Damaged stock', 'Expired stock'];
const allMovementTypes: MovementType[] = ['Purchase received', 'Sale', 'Return', 'Adjustment', 'Damaged stock', 'Expired stock'];

function toProduct(item: ProductRecord): Product {
  return {
    id: item.id, name: item.name, sku: item.sku, barcode: item.barcode ?? '',
    category: item.category?.name ?? 'Uncategorized', description: item.description ?? '',
    cost: item.cost, price: item.price, stock: item.stock, minimum: item.minimum,
    unit: item.unit, expiry: item.expiry ?? '',
    archived: item.archived, image: item.image ?? 'rice',
  };
}

function kigaliDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function expiryInstant(product: Product) {
  if (!product.expiry) return null;
  // Date-only values expire at the end of that calendar day in Kigali.
  const value = /^\d{4}-\d{2}-\d{2}$/.test(product.expiry)
    ? `${product.expiry}T23:59:59.999+02:00`
    : product.expiry;
  const instant = Date.parse(value);
  return Number.isFinite(instant) ? instant : null;
}

function daysUntilExpiry(product: Product) {
  const instant = expiryInstant(product);
  if (instant === null) return null;
  const expiryDate = new Date(instant);
  const expiryKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(expiryDate);
  const expiryDay = Date.parse(`${expiryKey}T00:00:00Z`);
  const todayDay = Date.parse(`${kigaliDateKey()}T00:00:00Z`);
  if (!Number.isFinite(expiryDay) || !Number.isFinite(todayDay)) return null;
  return Math.round((expiryDay - todayDay) / 86400000);
}

function isExpired(product: Product) {
  const instant = expiryInstant(product);
  return product.stock > 0 && instant !== null && instant < Date.now();
}

function isNearExpiry(product: Product, days: number) {
  if (product.stock <= 0) return false;
  const instant = expiryInstant(product);
  if (instant === null || instant < Date.now()) return false;
  const remaining = daysUntilExpiry(product);
  return remaining !== null && remaining <= days;
}

function isLowStock(product: Product) {
  return product.stock <= product.minimum;
}

export function Inventory() {
  const { data } = useStore();
  const [tab, setTab] = useState('Stock levels');
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All stock');
  const [movementFilter, setMovementFilter] = useState('All movements');
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<MovementType>('Adjustment');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    const [productRows, movementRows] = await Promise.all([getInventoryProducts(), getInventoryMovements()]);
    setProducts(productRows.map(toProduct));
    setMovements(movementRows);
    setProductId(current => current || productRows.find(p => !p.archived)?.id || '');
  }

  useEffect(() => {
    let active = true;
    Promise.all([getInventoryProducts(), getInventoryMovements()])
      .then(([productRows, movementRows]) => {
        if (!active) return;
        setProducts(productRows.map(toProduct));
        setMovements(movementRows);
        setProductId(productRows.find(p => !p.archived)?.id ?? '');
      })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'Could not load inventory.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const activeProducts = products.filter(product => !product.archived);
  const visibleProducts = useMemo(() => activeProducts.filter(product =>
    `${product.name} ${product.sku}`.toLowerCase().includes(query.toLowerCase()) &&
    (filter === 'All stock' ||
      (filter === 'Low stock' && isLowStock(product)) ||
      (filter === 'Nearing expiry' && isNearExpiry(product, data.settings.expiryDays)) ||
      (filter === 'Expired' && isExpired(product)) ||
      (filter === 'Out of stock' && product.stock === 0))
  ), [activeProducts, query, filter, data.settings.expiryDays]);

  const visibleMovements = useMemo(() => movements.filter(movement =>
    `${movement.product} ${movement.note}`.toLowerCase().includes(query.toLowerCase()) &&
    (movementFilter === 'All movements' || movement.type === movementFilter)
  ), [movements, query, movementFilter]);

  const stockUnits = activeProducts.reduce((sum, product) => sum + product.stock, 0);
  const inventoryValue = activeProducts.reduce((sum, product) => sum + product.cost * product.stock, 0);
  const lowCount = activeProducts.filter(isLowStock).length;
  const expiryCount = activeProducts.filter(product => isNearExpiry(product, data.settings.expiryDays)).length;
  const expiredCount = activeProducts.filter(isExpired).length;

  async function submitMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productId || !note.trim() || !Number.isInteger(quantity) || quantity === 0) {
      toast.error('Choose a product and enter a valid quantity and note.');
      return;
    }
    const signedQuantity = type === 'Adjustment' ? quantity : -Math.abs(quantity);
    setSaving(true);
    try {
      await createInventoryMovement({ productId, type, quantity: signedQuantity, note: note.trim() });
      await refresh();
      toast.success('Stock movement recorded.');
      setOpen(false);
      setNote('');
      setQuantity(1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not record stock movement.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <PageHeading title="Inventory" description="Keep stock moving and shelves well supplied.">
      <Button variant="outline" onClick={() => downloadCsv('windmart-inventory', tab === 'Stock levels' ? visibleProducts.map(p => ({ product: p.name, stock: p.stock, minimum: p.minimum, expiry: p.expiry, value: p.stock * p.cost })) : visibleMovements.map(m => ({ date: m.date, product: m.product, type: m.type, quantity: m.quantity, before: m.before, after: m.after, note: m.note })))}><Download />Export</Button>
      <Button onClick={() => { setProductId(activeProducts[0]?.id ?? ''); setOpen(true); }} disabled={!activeProducts.length}><Plus />Record movement</Button>
    </PageHeading>
    <div className="metric-grid">
      {[{ label: 'Stock units', value: stockUnits }, { label: 'Inventory value', value: <Money value={inventoryValue} /> }, { label: 'Low-stock products', value: lowCount }, { label: 'Nearing expiry', value: expiryCount }, { label: 'Expired products', value: expiredCount }].map(metric => <div className="metric" key={metric.label}><div className="metric-top">{metric.label}</div><div className="metric-value long-value">{metric.value}</div></div>)}
    </div>
    <div className="tabs-strip">
      {['Stock levels', 'Movement history'].map(item => <Button key={item} variant="ghost" className={tab === item ? 'tab-active' : ''} onClick={() => { setTab(item); setQuery(''); }}>{item}</Button>)}
    </div>
    <section className="section-surface">
      <div className="table-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search inventory…" />
        {tab === 'Stock levels'
          ? <Select label="Stock status" value={filter} onChange={setFilter} options={['All stock', 'Low stock', 'Nearing expiry', 'Expired', 'Out of stock']} />
          : <Select label="Movement type" value={movementFilter} onChange={setMovementFilter} options={['All movements', ...allMovementTypes]} />}
      </div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading inventory…</p> : tab === 'Stock levels'
        ? <DataTable rows={visibleProducts} columns={[
          { key: 'product', label: 'Product', value: p => p.name, render: p => <div className="product-cell"><ProductArt kind={p.image} name={p.name} /><div><strong>{p.name}</strong><span className="subtext">{p.sku}</span></div></div> },
          { key: 'stock', label: 'On hand', value: p => p.stock },
          { key: 'minimum', label: 'Minimum', value: p => p.minimum },
          { key: 'value', label: 'Stock value', value: p => p.cost * p.stock, render: p => <Money value={p.cost * p.stock} /> },
          { key: 'expiry', label: 'Expiry date', value: p => p.expiry || '—', render: p => <span>{p.expiry || '—'}{isExpired(p) ? <span className="subtext negative-text">Expired</span> : isNearExpiry(p, data.settings.expiryDays) ? <span className="subtext negative-text">Expiring soon</span> : null}</span> },
          { key: 'status', label: 'Stock status', value: p => p.stock, render: p => <Status tone={p.stock === 0 ? 'danger' : isLowStock(p) ? 'warning' : 'success'}>{p.stock === 0 ? 'Out of stock' : isLowStock(p) ? 'Low stock' : 'Healthy'}</Status> },
          { key: 'action', label: '', value: p => p.id, render: p => <Button variant="outline" size="sm" onClick={() => { setProductId(p.id); setOpen(true); }}>Adjust</Button> },
        ]} />
        : <DataTable rows={visibleMovements} columns={[
          { key: 'id', label: 'Reference', value: m => m.id },
          { key: 'date', label: 'Date', value: m => m.date, render: m => new Date(m.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) },
          { key: 'product', label: 'Product', value: m => m.product },
          { key: 'type', label: 'Type', value: m => m.type, render: m => <Status tone={m.quantity > 0 ? 'success' : 'warning'}>{m.type}</Status> },
          { key: 'quantity', label: 'Change', value: m => m.quantity, render: m => <span className={m.quantity > 0 ? 'positive' : 'negative-text'}>{m.quantity > 0 ? '+' : ''}{m.quantity}</span> },
          { key: 'before', label: 'Before', value: m => m.before },
          { key: 'after', label: 'After', value: m => m.after },
          { key: 'note', label: 'Note', value: m => m.note },
        ]} />}
    </section>
    <Modal title="Record stock movement" open={open} onClose={() => setOpen(false)}>
      <form onSubmit={submitMovement}>
        <div className="form-grid">
          <div className="form-full"><Field label="Product"><Select label="Movement product" value={productId} onChange={setProductId} options={activeProducts.map(p => ({ value: p.id, label: `${p.name} · ${p.stock} in stock` }))} /></Field></div>
          <Field label="Movement type"><Select label="Movement type" value={type} onChange={value => setType(value as MovementType)} options={movementTypes} /></Field>
          <Field label={type === 'Adjustment' ? 'Quantity change (+ / −)' : 'Quantity to remove'}><Input type="number" required min={type === 'Adjustment' ? undefined : 1} step="1" value={quantity} onChange={event => setQuantity(Number(event.target.value))} /></Field>
          <div className="form-full"><Field label="Reference / note"><Input required value={note} onChange={event => setNote(event.target.value)} placeholder="Adjustment reason or damage details" /></Field></div>
          <p className="form-full subtext">Sales, returns, and purchase receipts are recorded automatically by their respective workflows. This form is for manual adjustments and stock write-offs.</p>
        </div>
        <div className="form-actions"><Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Record movement'}</Button></div>
      </form>
    </Modal>
  </>;
}
