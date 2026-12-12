import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Eye, Truck, Download, PackageCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { DataTable, Field, Modal, Money, PageHeading, SearchInput, Select, Status, downloadCsv } from './shared';
import { roles, type Employee, type PurchaseStatus, type Supplier } from '@/services/types';
import { getProducts, type ProductRecord } from '@/services/product-api';
import { createPurchase, getPurchases, receivePurchase, type PurchaseRecord } from '@/services/purchase-api';
import { createSupplier, getSuppliers, updateSupplier, type SupplierRecord } from '@/services/supplier-api';
import { createEmployee, getEmployees, updateEmployee } from '@/services/employee-api';

const purchaseStatus = (status: PurchaseRecord['status']): PurchaseStatus => ({
  DRAFT: 'Draft', PENDING: 'Pending', PARTIALLY_RECEIVED: 'Partially received',
  RECEIVED: 'Received', CANCELLED: 'Cancelled',
})[status] as PurchaseStatus;
const statusTone = (status: PurchaseStatus) => status === 'Received' ? 'success' : status === 'Cancelled' ? 'danger' : status === 'Draft' ? 'neutral' : 'warning';
const money = (value: string | number) => Number(value);
const toSupplier = (s: SupplierRecord): Supplier => ({
  id: s.id, name: s.name, contact: s.contact ?? '', phone: s.phone ?? '',
  email: s.email ?? '', address: s.address ?? '', notes: s.notes ?? '',
});
const purchaseTotal = (p: PurchaseRecord) => money(p.total);

export function Purchases() {
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All statuses');
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ productId: string; quantity: number; unitCost: number }>>([]);
  const [creating, setCreating] = useState(false);
  const [receiving, setReceiving] = useState<PurchaseRecord | null>(null);
  const [received, setReceived] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  async function refresh() {
    const [purchaseRows, supplierRows, productRows] = await Promise.all([getPurchases(), getSuppliers(), getProducts(false)]);
    setPurchases(purchaseRows);
    setSuppliers(supplierRows);
    setProducts(productRows);
  }
  useEffect(() => {
    let active = true;
    Promise.all([getPurchases(), getSuppliers(), getProducts(false)])
      .then(([purchaseRows, supplierRows, productRows]) => {
        if (!active) return;
        setPurchases(purchaseRows); setSuppliers(supplierRows); setProducts(productRows);
      })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'Could not load purchases.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const supplierName = (id: string) => suppliers.find(s => s.id === id)?.name ?? 'Unknown supplier';
  const rows = useMemo(() => purchases.filter(p =>
    `${p.reference} ${p.supplier.name}`.toLowerCase().includes(query.toLowerCase()) &&
    (status === 'All statuses' || purchaseStatus(p.status) === status)
  ), [purchases, query, status]);

  function openCreate() {
    setSupplierId(suppliers[0]?.id ?? '');
    setNotes('');
    const firstProduct = products[0];
    setLines(firstProduct ? [{ productId: firstProduct.id, quantity: 1, unitCost: firstProduct.cost }] : []);
    setCreating(true);
  }
  function updateLine(index: number, patch: Partial<(typeof lines)[number]>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  }
  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supplierId || !lines.length || saving) return;
    setSaving(true);
    try {
      await createPurchase({ supplierId, notes: notes.trim() || null, items: lines });
      await refresh();
      setCreating(false);
      toast.success('Purchase order created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create purchase order.');
    } finally { setSaving(false); }
  }
  async function submitReceive(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receiving || saving) return;
    const items = receiving.items.flatMap(item => {
      const quantity = received[item.id] ?? 0;
      return quantity > 0 ? [{ itemId: item.id, quantity }] : [];
    });
    if (!items.length) { toast.error('Enter at least one received quantity.'); return; }
    setSaving(true);
    try {
      await receivePurchase(receiving.id, items);
      await refresh();
      setReceiving(null); setReceived({});
      toast.success('Delivery received and inventory updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not receive this delivery.');
    } finally { setSaving(false); }
  }

  return <>
    <PageHeading title="Purchases" description="Order stock and receive deliveries.">
      <Button variant="outline" onClick={() => downloadCsv('windmart-purchases', rows.map(p => ({
        order: p.reference, date: p.createdAt, supplier: p.supplier.name,
        status: purchaseStatus(p.status), total: purchaseTotal(p),
      })))}><Download />Export</Button>
      <Button onClick={openCreate} disabled={!suppliers.length || !products.length}><Plus />New purchase order</Button>
    </PageHeading>
    <section className="section-surface">
      <div className="table-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search order or supplier…" />
        <Select label="Purchase status" value={status} onChange={setStatus} options={['All statuses','Draft','Pending','Partially received','Received','Cancelled']} />
      </div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading purchases…</p> : <DataTable rows={rows} columns={[
        { key: 'reference', label: 'Order', value: p => p.reference, render: p => <span className="receipt-id">{p.reference}</span> },
        { key: 'date', label: 'Date', value: p => p.createdAt, render: p => new Date(p.createdAt).toLocaleDateString('en-GB') },
        { key: 'supplier', label: 'Supplier', value: p => p.supplier.name },
        { key: 'items', label: 'Items', value: p => p.items.length },
        { key: 'received', label: 'Received', value: p => p.items.reduce((sum, item) => sum + item.receivedQty, 0), render: p => `${p.items.reduce((sum, item) => sum + item.receivedQty, 0)} / ${p.items.reduce((sum, item) => sum + item.quantity, 0)}` },
        { key: 'total', label: 'Total', value: purchaseTotal, render: p => <Money value={purchaseTotal(p)} /> },
        { key: 'status', label: 'Status', value: p => purchaseStatus(p.status), render: p => <Status tone={statusTone(purchaseStatus(p.status))}>{purchaseStatus(p.status)}</Status> },
        { key: 'actions', label: '', value: p => p.id, render: p => (p.status === 'PENDING' || p.status === 'PARTIALLY_RECEIVED') ? <Button variant="ghost" size="icon" title={`Receive ${p.reference}`} onClick={() => { setReceived({}); setReceiving(p); }}><PackageCheck /></Button> : null },
      ]} />}
    </section>
    <Modal title="New purchase order" open={creating} onClose={() => !saving && setCreating(false)}>
      <form onSubmit={submitCreate}>
        <Field label="Supplier"><Select label="Supplier" value={supplierId} onChange={setSupplierId} options={suppliers.map(s => ({ value: s.id, label: s.name }))} /></Field>
        <Field label="Notes"><Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional order notes" /></Field>
        <div className="purchase-lines">
          <div className="purchase-line purchase-line-header"><span>Product</span><span>Qty</span><span>Unit cost</span><span /></div>
          {lines.map((line, index) => <div className="purchase-line" key={index}>
            <Select label="Order product" value={line.productId} onChange={value => updateLine(index, { productId: value, unitCost: products.find(p => p.id === value)?.cost ?? 0 })} options={products.map(p => ({ value: p.id, label: p.name }))} />
            <Input type="number" min="1" step="1" required aria-label="Order quantity" value={line.quantity} onChange={e => updateLine(index, { quantity: Number(e.target.value) })} />
            <Input type="number" min="0" step="any" required aria-label="Unit cost" value={line.unitCost} onChange={e => updateLine(index, { unitCost: Number(e.target.value) })} />
            <Button type="button" variant="ghost" size="icon" title="Remove line" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, i) => i !== index))}><Trash2 /></Button>
          </div>)}
          <Button type="button" variant="outline" onClick={() => {
            const firstProduct = products[0];
            if (!firstProduct) return;
            setLines(current => [...current, { productId: firstProduct.id, quantity: 1, unitCost: firstProduct.cost }]);
          }} disabled={!products.length}><Plus />Add product</Button>
        </div>
        <div className="change-row"><span>Order total</span><strong><Money value={lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0)} /></strong></div>
        <div className="form-actions"><Button type="button" variant="outline" disabled={saving} onClick={() => setCreating(false)}>Cancel</Button><Button type="submit" disabled={saving || !supplierId || !lines.length}>{saving ? 'Saving…' : 'Create order'}</Button></div>
      </form>
    </Modal>
    <Modal title={`Receive ${receiving?.reference ?? ''}`} description="Enter quantities delivered today." open={Boolean(receiving)} onClose={() => !saving && setReceiving(null)}>
      {receiving && <form onSubmit={submitReceive}>
        {receiving.items.map(item => {
          const remaining = item.quantity - item.receivedQty;
          return <div className="receive-line" key={item.id}>
            <div><strong>{item.product.name}</strong><small>{remaining} remaining of {item.quantity}</small></div>
            <Input type="number" min="0" max={remaining} step="1" aria-label={`Quantity received for ${item.product.name}`} value={received[item.id] ?? 0} onChange={e => setReceived(current => ({ ...current, [item.id]: Math.min(remaining, Math.max(0, Number(e.target.value))) }))} />
          </div>;
        })}
        <div className="form-actions"><Button type="button" variant="outline" disabled={saving} onClick={() => setReceiving(null)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Receiving…' : <><Truck />Receive stock</>}</Button></div>
      </form>}
    </Modal>
  </>;
}

export function Suppliers() {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [viewing, setViewing] = useState<SupplierRecord | null>(null);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    const [supplierRows, purchaseRows] = await Promise.all([getSuppliers(), getPurchases()]);
    setSuppliers(supplierRows); setPurchases(purchaseRows);
  }
  useEffect(() => {
    let active = true;
    Promise.all([getSuppliers(), getPurchases()])
      .then(([supplierRows, purchaseRows]) => { if (active) { setSuppliers(supplierRows); setPurchases(purchaseRows); } })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'Could not load suppliers.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const rows = suppliers.filter(s => `${s.name} ${s.contact ?? ''} ${s.email ?? ''} ${s.phone ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const field = (key: keyof Supplier, label: string, type = 'text') => editing && <Field label={label}><Input type={type} required={key === 'name' || key === 'email' && Boolean(editing.email)} value={editing[key]} onChange={e => setEditing(current => current ? { ...current, [key]: e.target.value } : current)} /></Field>;

  async function submitSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      const input = {
        name: editing.name.trim(), contact: editing.contact.trim() || null,
        phone: editing.phone.trim() || null, email: editing.email.trim() || null,
        address: editing.address.trim() || null, notes: editing.notes.trim() || null,
      };
      if (editing.id) await updateSupplier(editing.id, input);
      else await createSupplier(input);
      await refresh();
      setEditing(null);
      toast.success(editing.id ? 'Supplier updated.' : 'Supplier created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save supplier.');
    } finally { setSaving(false); }
  }

  return <>
    <PageHeading title="Suppliers" description="The partners who keep your shelves stocked.">
      <Button onClick={() => setEditing({ id: '', name: '', contact: '', phone: '', email: '', address: '', notes: '' })}><Plus />Add supplier</Button>
    </PageHeading>
    <section className="section-surface">
      <div className="table-toolbar"><SearchInput value={query} onChange={setQuery} placeholder="Search suppliers…" /></div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading suppliers…</p> : <DataTable rows={rows} onRow={setViewing} columns={[
        { key: 'name', label: 'Supplier', value: s => s.name, render: s => <strong>{s.name}</strong> },
        { key: 'contact', label: 'Contact person', value: s => s.contact ?? '—' },
        { key: 'phone', label: 'Phone', value: s => s.phone ?? '—' },
        { key: 'email', label: 'Email', value: s => s.email ?? '—' },
        { key: 'orders', label: 'Orders', value: s => s._count?.purchases ?? purchases.filter(p => p.supplierId === s.id).length },
        { key: 'actions', label: '', value: s => s.id, render: s => <div className="row-actions">
          <Button variant="ghost" size="icon" title={`View ${s.name}`} onClick={e => { e.stopPropagation(); setViewing(s); }}><Eye /></Button>
          <Button variant="ghost" size="icon" title={`Edit ${s.name}`} onClick={e => { e.stopPropagation(); setEditing(toSupplier(s)); }}><Pencil /></Button>
        </div> },
      ]} />}
    </section>
    <Modal title={editing?.id ? 'Edit supplier' : 'Add supplier'} open={Boolean(editing)} onClose={() => !saving && setEditing(null)}>
      {editing && <form onSubmit={submitSupplier}><div className="form-grid">
        {field('name', 'Supplier name')}{field('contact', 'Contact person')}{field('phone', 'Phone number', 'tel')}{field('email', 'Email', 'email')}
        <div className="form-full">{field('address', 'Address')}</div>
        <div className="form-full"><Field label="Notes"><Input value={editing.notes} onChange={e => setEditing(current => current ? { ...current, notes: e.target.value } : current)} /></Field></div>
      </div><div className="form-actions"><Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save supplier'}</Button></div></form>}
    </Modal>
    <Modal title={viewing?.name ?? ''} open={Boolean(viewing)} onClose={() => setViewing(null)}>
      {viewing && <><dl className="detail-list">
        {([['Contact', viewing.contact], ['Phone', viewing.phone], ['Email', viewing.email], ['Address', viewing.address]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
      </dl><p className="muted-note">{viewing.notes}</p><h3>Purchase history</h3>
        {purchases.filter(p => p.supplierId === viewing.id).map(p => <div className="receive-line" key={p.id}>
          <div><strong>{p.reference}</strong><small>{new Date(p.createdAt).toLocaleDateString('en-GB')}</small></div>
          <Status tone={statusTone(purchaseStatus(p.status))}>{purchaseStatus(p.status)}</Status><Money value={purchaseTotal(p)} />
        </div>)}
      </>}
    </Modal>
  </>;
}


const employeeRoles = [
  { value: "ADMINISTRATOR", label: "Administrator" },
  { value: "MANAGER", label: "Manager" },
  { value: "CASHIER", label: "Cashier" },
  { value: "INVENTORY_STAFF", label: "Inventory staff" },
] as const;

type EmployeeRoleValue = typeof employeeRoles[number]["value"];
type EmployeeForm = { id: string; name: string; email: string; role: EmployeeRoleValue; active: boolean; password: string };

const employeeRoleLabel = (role: EmployeeRoleValue) =>
  employeeRoles.find(option => option.value === role)?.label ?? role;

export function Employees() {
  const [employees, setEmployees] = useState<import("@/services/employee-api").EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All roles");
  const [editing, setEditing] = useState<EmployeeForm | null>(null);

  async function refresh() {
    setEmployees(await getEmployees());
  }

  useEffect(() => {
    let active = true;
    getEmployees()
      .then(rows => { if (active) setEmployees(rows); })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : "Could not load employees."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const rows = employees.filter(employee =>
    `${employee.name} ${employee.email}`.toLowerCase().includes(query.toLowerCase()) &&
    (role === "All roles" || employee.role === role)
  );

  function openCreate() {
    setEditing({ id: "", name: "", email: "", role: "CASHIER", active: true, password: "" });
  }

  async function submitEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      const input = {
        name: editing.name.trim(),
        email: editing.email.trim().toLowerCase(),
        role: editing.role,
        ...(editing.id ? {} : { password: editing.password }),
        ...(editing.id && editing.password ? { password: editing.password } : {}),
        ...(!editing.id ? {} : { active: editing.active }),
      };
      if (editing.id) await updateEmployee(editing.id, input);
      else await createEmployee({ ...input, password: editing.password });
      await refresh();
      setEditing(null);
      toast.success(editing.id ? "Employee updated." : "Employee account created.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save employee.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleEmployee(employee: import("@/services/employee-api").EmployeeRecord) {
    try {
      await updateEmployee(employee.id, { active: !employee.active });
      await refresh();
      toast.success(employee.active ? "Employee deactivated." : "Employee activated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update employee status.");
    }
  }

  return <>
    <PageHeading title="Employees" description="Manage staff accounts, roles and access.">
      <Button onClick={openCreate}><Plus />Add employee</Button>
    </PageHeading>
    <section className="section-surface">
      <div className="table-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search employees…" />
        <Select label="Role filter" value={role} onChange={setRole} options={[
          { value: "All roles", label: "All roles" },
          ...employeeRoles.map(option => ({ value: option.value, label: option.label })),
        ]} />
      </div>
      {loading ? <p className="p-6 text-sm text-muted-foreground">Loading employees…</p> : <DataTable rows={rows} columns={[
        { key: "name", label: "Name", value: employee => employee.name, render: employee => <div className="product-cell"><span className="avatar small">{employee.name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase()}</span><strong>{employee.name}</strong></div> },
        { key: "email", label: "Email", value: employee => employee.email },
        { key: "role", label: "Role", value: employee => employeeRoleLabel(employee.role) },
        { key: "created", label: "Created", value: employee => employee.createdAt, render: employee => new Date(employee.createdAt).toLocaleDateString("en-GB") },
        { key: "status", label: "Status", value: employee => String(employee.active), render: employee => <Status tone={employee.active ? "success" : "neutral"}>{employee.active ? "Active" : "Inactive"}</Status> },
        { key: "actions", label: "", value: employee => employee.id, render: employee => <div className="row-actions">
          <Button variant="ghost" size="icon" title={`Edit ${employee.name}`} onClick={() => setEditing({ id: employee.id, name: employee.name, email: employee.email, role: employee.role, active: employee.active, password: "" })}><Pencil /></Button>
          <Button variant="ghost" size="icon" title={employee.active ? `Deactivate ${employee.name}` : `Activate ${employee.name}`} onClick={() => void toggleEmployee(employee)}>{employee.active ? <UserX /> : <UserCheck />}</Button>
        </div> },
      ]} />}
    </section>
    <Modal title={editing?.id ? "Edit employee" : "Add employee"} description={editing?.id ? "Update account details, access role or password." : "Create a staff login for this supermarket."} open={Boolean(editing)} onClose={() => !saving && setEditing(null)}>
      {editing && <form onSubmit={submitEmployee}>
        <div className="form-grid">
          <Field label="Full name"><Input required minLength={2} maxLength={100} value={editing.name} onChange={event => setEditing(current => current ? { ...current, name: event.target.value } : current)} /></Field>
          <Field label="Email address"><Input type="email" required value={editing.email} onChange={event => setEditing(current => current ? { ...current, email: event.target.value } : current)} /></Field>
          <Field label="Role"><Select label="Employee role" value={editing.role} onChange={value => setEditing(current => current ? { ...current, role: value as EmployeeRoleValue } : current)} options={employeeRoles.map(option => ({ value: option.value, label: option.label }))} /></Field>
          <Field label={editing.id ? "New password (optional)" : "Temporary password"}><Input type="password" minLength={12} maxLength={128} required={!editing.id} autoComplete="new-password" value={editing.password} onChange={event => setEditing(current => current ? { ...current, password: event.target.value } : current)} placeholder="At least 12 characters" /></Field>
        </div>
        {editing.id && <label className="checkbox-field"><input type="checkbox" checked={editing.active} onChange={event => setEditing(current => current ? { ...current, active: event.target.checked } : current)} />Account active</label>}
        <div className="form-actions">
          <Button variant="outline" type="button" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing.id ? "Save changes" : "Create account"}</Button>
        </div>
      </form>}
    </Modal>
  </>;
}
