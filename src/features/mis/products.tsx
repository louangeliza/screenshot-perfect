import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Archive, Eye, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { DataTable, Field, Modal, Money, PageHeading, ProductArt, SearchInput, Select, Status, downloadCsv } from './shared';
import type { Product } from '@/services/types';
import { lowStock } from '@/services/mis-service';
import { archiveProduct, createProduct, getCategories, getProducts, updateProduct, type ApiCategory, type ProductInput, type ProductRecord } from '@/services/product-api';

const blank: Product = { id: '', name: '', sku: '', barcode: '', category: '', description: '', cost: 0, price: 0, stock: 0, minimum: 10, unit: 'piece', expiry: '', archived: false, image: 'rice' };

function toViewProduct(item: ProductRecord): Product {
  return {
    id: item.id, name: item.name, sku: item.sku, barcode: item.barcode ?? '',
    category: item.category?.name ?? 'Uncategorized', description: item.description ?? '',
    cost: item.cost, price: item.price, stock: item.stock, minimum: item.minimum,
    unit: item.unit, expiry: item.expiry ? item.expiry.slice(0, 10) : '',
    archived: item.archived, image: item.image ?? 'rice',
  };
}

export function ProductForm({ product, categories, onClose, onSaved }: { product: Product; categories: ApiCategory[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState(product);
  const [saving, setSaving] = useState(false);
  const editing = Boolean(product.id);
  const text = (key: 'name' | 'sku' | 'barcode' | 'unit', label: string, required = false) => (
    <Field label={label}><Input required={required} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></Field>
  );
  const number = (key: 'cost' | 'price' | 'stock' | 'minimum', label: string) => (
    <Field label={label}><Input type="number" min="0" step={key === 'stock' || key === 'minimum' ? '1' : 'any'} required value={form[key]} disabled={editing && key === 'stock'} onChange={e => setForm({ ...form, [key]: Number(e.target.value) })} /></Field>
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const selectedCategory = categories.find(category => category.name === form.category);
      const payload: ProductInput = {
        name: form.name.trim(), sku: form.sku.trim(), barcode: form.barcode.trim() || null,
        description: form.description.trim() || null, cost: form.cost, price: form.price,
        minimum: form.minimum, unit: form.unit.trim(),
        expiry: form.expiry ? new Date(`${form.expiry}T00:00:00.000Z`).toISOString() : null,
        categoryId: selectedCategory?.id ?? null, image: form.image || null,
        ...(!editing ? { stock: form.stock } : {}),
      };
      if (editing) await updateProduct(form.id, payload);
      else await createProduct(payload);
      await onSaved();
      toast.success(editing ? 'Product updated.' : 'Product added.');
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the product.');
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={submit}>
    <div className="form-grid">
      {text('name', 'Product name', true)}
      {text('sku', 'SKU', true)}
      {text('barcode', 'Barcode')}
      <Field label="Category"><Select label="Product category" value={form.category} onChange={category => setForm({ ...form, category })} options={categories.map(category => category.name)} /></Field>
      {number('cost', 'Purchase price (RWF)')}
      {number('price', 'Selling price (RWF)')}
      {number('stock', 'Stock quantity')}
      {number('minimum', 'Minimum stock')}
      {text('unit', 'Unit of measurement', true)}
      <Field label="Expiry date"><Input type="date" value={form.expiry} onChange={e => setForm({ ...form, expiry: e.target.value })} /></Field>
      {editing && <p className="form-full subtext">Stock is changed through purchases and inventory movements so the stock history stays accurate.</p>}
      <div className="form-full"><Field label="Description"><textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field></div>
    </div>
    <div className="form-actions"><Button variant="outline" type="button" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add product'}</Button></div>
  </form>;
}

export function Products() {
  const { role } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [stock, setStock] = useState('All stock');
  const [archive, setArchive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [toArchive, setToArchive] = useState<Product | null>(null);
  const [archiving, setArchiving] = useState(false);

  async function refreshProducts() {
    const records = await getProducts(archive);
    setProducts(records.map(toViewProduct));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getProducts(archive), getCategories()])
      .then(([items, categoryItems]) => {
        if (!active) return;
        setProducts(items.map(toViewProduct));
        setCategories(categoryItems);
      })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'Could not load products.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [archive]);

  const visibleProducts = useMemo(() => products.filter(product =>
    `${product.name} ${product.sku} ${product.barcode}`.toLowerCase().includes(query.toLowerCase()) &&
    (category === 'All categories' || product.category === category) &&
    (archive || stock === 'All stock' || (stock === 'Low stock' ? lowStock(product) : stock === 'Out of stock' ? product.stock === 0 : product.stock > product.minimum))
  ), [products, query, category, stock, archive]);

  async function confirmArchive() {
    if (!toArchive) return;
    setArchiving(true);
    try {
      await archiveProduct(toArchive.id);
      await refreshProducts();
      toast.success('Product archived.');
      setToArchive(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not archive product.');
    } finally {
      setArchiving(false);
    }
  }

  return <>
    <PageHeading title="Products" description="Your product catalog, organized and up to date.">
      <Button variant="outline" onClick={() => downloadCsv('windmart-products', visibleProducts.map(p => ({ name: p.name, sku: p.sku, category: p.category, stock: p.stock, purchasePrice: p.cost, sellingPrice: p.price, expiry: p.expiry })))}><Download />Export</Button>
      {!archive && <Button onClick={() => setEditing({ ...blank, category: categories[0]?.name ?? '' })}><Plus />Add product</Button>}
    </PageHeading>
    <div className="tabs-strip">
      <Button variant="ghost" className={!archive ? 'tab-active' : ''} onClick={() => setArchive(false)}>Active products <Status>{!archive ? products.length : '—'}</Status></Button>
      <Button variant="ghost" className={archive ? 'tab-active' : ''} onClick={() => setArchive(true)}>Archived <Status>{archive ? products.length : '—'}</Status></Button>
    </div>
    <section className="section-surface">
      <div className="table-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, SKU or barcode…" />
        <div><Select label="Filter category" value={category} onChange={setCategory} options={['All categories', ...categories.map(item => item.name)]} /><Select label="Filter stock" value={stock} onChange={setStock} options={['All stock', 'In stock', 'Low stock', 'Out of stock']} /></div>
      </div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading products…</p> : <DataTable rows={visibleProducts} columns={[
        { key: 'name', label: 'Product', value: p => p.name, render: p => <div className="product-cell"><ProductArt kind={p.image} name={p.name} /><div><strong>{p.name}</strong><span className="subtext">{p.unit}</span></div></div> },
        { key: 'sku', label: 'SKU', value: p => p.sku },
        { key: 'category', label: 'Category', value: p => p.category },
        { key: 'price', label: 'Selling price', value: p => p.price, render: p => <Money value={p.price} /> },
        { key: 'stock', label: 'Stock', value: p => p.stock, render: p => <span>{p.stock} <span className="subtext">Min. {p.minimum}</span></span> },
        { key: 'status', label: 'Status', value: p => p.stock, render: p => <Status tone={p.stock === 0 ? 'danger' : lowStock(p) ? 'warning' : 'success'}>{p.stock === 0 ? 'Out of stock' : lowStock(p) ? 'Low stock' : 'In stock'}</Status> },
        { key: 'actions', label: 'Actions', value: p => p.id, render: p => <div className="row-actions">
          <Button variant="ghost" size="icon" title={`View ${p.name}`} onClick={() => setViewing(p)}><Eye /></Button>
          {!archive && <Button variant="ghost" size="icon" title={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil /></Button>}
          {!archive && (role === 'Administrator' || role === 'Manager') && <Button variant="ghost" size="icon" title={`Archive ${p.name}`} onClick={() => setToArchive(p)}><Archive /></Button>}
        </div> },
      ]} />}
    </section>
    <Modal title={editing?.id ? 'Edit product' : 'Add product'} open={Boolean(editing)} onClose={() => setEditing(null)}>{editing && <ProductForm key={editing.id || 'new'} product={editing} categories={categories} onClose={() => setEditing(null)} onSaved={refreshProducts} />}</Modal>
    <Modal title={viewing?.name ?? 'Product details'} open={Boolean(viewing)} onClose={() => setViewing(null)}>{viewing && <>
      <div className="product-detail-header"><ProductArt kind={viewing.image} name={viewing.name} /><p>{viewing.description}</p></div>
      <dl className="detail-list">{[['SKU', viewing.sku], ['Barcode', viewing.barcode || '—'], ['Category', viewing.category], ['Unit', viewing.unit], ['Stock', viewing.stock], ['Minimum stock', viewing.minimum], ['Purchase price', <Money value={viewing.cost} />], ['Selling price', <Money value={viewing.price} />], ['Expiry', viewing.expiry || 'Not applicable']].map(([key, value]) => <div key={String(key)}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      {!archive && <div className="form-actions"><Button onClick={() => { setEditing(viewing); setViewing(null); }}><Pencil />Edit product</Button></div>}
    </>}</Modal>
    <Modal title="Archive product?" description="Archived products are removed from checkout. Their sales history is kept." open={Boolean(toArchive)} onClose={() => setToArchive(null)}><p>{toArchive?.name}</p><div className="form-actions"><Button variant="outline" onClick={() => setToArchive(null)} disabled={archiving}>Cancel</Button><Button variant="destructive" onClick={confirmArchive} disabled={archiving}>{archiving ? 'Archiving…' : 'Archive product'}</Button></div></Modal>
  </>;
}
