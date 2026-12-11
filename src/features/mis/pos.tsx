import { useEffect, useMemo, useRef, useState } from 'react';
import { ShoppingCart, Plus, Minus, Trash2, CreditCard, Banknote, Smartphone, Check, Printer, Download, Pause, Play, Barcode, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from './store';
import { Field, Modal, Money, PageHeading, ProductArt, SearchInput } from './shared';
import { type CartItem, type PaymentMethod, type Product, type Sale } from '@/services/types';
import { cartTotals } from '@/services/mis-service';
import { getProducts } from '@/services/product-api';
import { createSale } from '@/services/sales-api';
import { Receipt, downloadReceipt } from './receipt';

export function PointOfSale() {
  const { data, user } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All products');
  const [barcode, setBarcode] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [held, setHeld] = useState<Array<{ id: number; cart: CartItem[]; discount: number }>>([]);
  const [discount, setDiscount] = useState(0);
  const [checkout, setCheckout] = useState(false);
  const [payment, setPayment] = useState<PaymentMethod>('Cash');
  const [cash, setCash] = useState('');
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [heldOpen, setHeldOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const barcodeRef = useRef<HTMLInputElement>(null);
  const cashier = user?.name ?? 'Current cashier';

  async function refreshProducts() {
    const rows = await getProducts(false);
    setProducts(rows.map(item => ({
      id: item.id, name: item.name, sku: item.sku, barcode: item.barcode ?? '',
      category: item.category?.name ?? 'Uncategorized', description: item.description ?? '',
      cost: item.cost, price: item.price, stock: item.stock, minimum: item.minimum,
      unit: item.unit, expiry: item.expiry?.slice(0, 10) ?? '', archived: item.archived,
      image: item.image ?? 'rice',
    })));
  }

  useEffect(() => {
    let active = true;
    getProducts(false).then(rows => {
      if (!active) return;
      setProducts(rows.map(item => ({
        id: item.id, name: item.name, sku: item.sku, barcode: item.barcode ?? '',
        category: item.category?.name ?? 'Uncategorized', description: item.description ?? '',
        cost: item.cost, price: item.price, stock: item.stock, minimum: item.minimum,
        unit: item.unit, expiry: item.expiry?.slice(0, 10) ?? '', archived: item.archived,
        image: item.image ?? 'rice',
      })));
    }).catch(error => toast.error(error instanceof Error ? error.message : 'Could not load checkout products.'))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const categories = useMemo(() => ['All products', ...new Set(products.map(product => product.category).filter(Boolean))], [products]);
  const visibleProducts = products.filter(product =>
    !product.archived &&
    `${product.name} ${product.sku} ${product.barcode}`.toLowerCase().includes(query.toLowerCase()) &&
    (category === 'All products' || product.category === category)
  );
  let totals = { subtotal: 0, discount: 0, tax: 0, total: 0 };
  let discountError = '';
  try {
    totals = cartTotals(cart, products, discount, data.settings.taxRate);
  } catch (error) {
    discountError = error instanceof Error ? error.message : 'Invalid discount';
    totals = cartTotals(cart, products, 0, data.settings.taxRate);
  }

  function add(id: string) {
    const product = products.find(item => item.id === id);
    if (!product) return;
    const previous = cart.find(item => item.productId === id);
    if ((previous?.quantity ?? 0) >= product.stock) {
      toast.error('Available stock reached.');
      return;
    }
    setCart(previous
      ? cart.map(item => item.productId === id ? { ...item, quantity: item.quantity + 1 } : item)
      : [...cart, { productId: id, quantity: 1 }]);
  }

  function quantity(id: string, value: number) {
    const product = products.find(item => item.id === id);
    if (!Number.isInteger(value) || value < 1 || value > (product?.stock ?? 0)) return;
    setCart(current => current.map(item => item.productId === id ? { ...item, quantity: value } : item));
  }

  async function completeSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length || saving) return;
    setSaving(true);
    try {
      const sale = await createSale({
        items: cart,
        discount,
        payment,
        ...(payment === 'Cash' ? { tendered: Number(cash) } : {}),
      });
      setReceipt(sale);
      setCart([]);
      setDiscount(0);
      setCheckout(false);
      setCash('');
      await refreshProducts();
      toast.success('Sale completed and inventory updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not complete the sale.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <PageHeading title="Point of Sale" description="A fresh start for every customer.">
      <Button variant="outline" onClick={() => setHeldOpen(true)}><Play />Held sales ({held.length})</Button>
    </PageHeading>
    <div className="pos-layout">
      <div className="pos-catalog">
        <div className="pos-search-row">
          <SearchInput value={query} onChange={setQuery} placeholder="Search products…" />
          <form onSubmit={event => {
            event.preventDefault();
            const product = products.find(item => !item.archived && item.barcode === barcode.trim());
            if (product) { add(product.id); setBarcode(''); }
            else toast.error('No product matches this barcode.');
            barcodeRef.current?.focus();
          }} className="barcode-input">
            <Barcode size={17} />
            <Input ref={barcodeRef} aria-label="Scan barcode" placeholder="Scan barcode…" value={barcode} onChange={event => setBarcode(event.target.value)} />
            <Button variant="ghost" size="icon" title="Add barcode product" type="submit"><ArrowRight /></Button>
          </form>
        </div>
        <div className="pos-category-strip">{categories.map(item => <Button key={item} variant={category === item ? 'default' : 'outline'} size="sm" onClick={() => setCategory(item)}>{item}</Button>)}</div>
        {loading ? <div className="empty-state">Loading products…</div> : <div className="pos-product-grid">
          {visibleProducts.map(product => <Button key={product.id} variant="ghost" className="pos-product" disabled={product.stock === 0} onClick={() => add(product.id)} title={`Add ${product.name} to cart`}>
            <ProductArt kind={product.image} name={product.name} />
            <strong>{product.name}</strong><small>{product.unit} · {product.stock} in stock</small><span><Money value={product.price} /></span>
          </Button>)}
        </div>}
        {!loading && !visibleProducts.length && <div className="empty-state">No products match your search</div>}
      </div>
      <aside className="pos-cart">
        <div className="cart-header"><div><h2>Current sale</h2><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} units · {cashier}</span></div>
          <Button variant="ghost" size="icon" title="Clear cart" disabled={!cart.length} onClick={() => { setCart([]); setDiscount(0); }}><Trash2 /></Button>
        </div>
        <div className="cart-items">
          {!cart.length && <div className="empty-state"><ShoppingCart /><p>Your cart is empty</p></div>}
          {cart.map(item => {
            const product = products.find(row => row.id === item.productId);
            return <div className="cart-item" key={item.productId}>
              <div className="cart-item-top"><strong>{product?.name}</strong><Button variant="ghost" size="icon" title={`Remove ${product?.name}`} onClick={() => setCart(current => current.filter(row => row.productId !== item.productId))}><Trash2 /></Button></div>
              <div className="cart-item-bottom"><div className="quantity-stepper">
                <Button variant="ghost" size="icon" title="Decrease quantity" disabled={item.quantity <= 1} onClick={() => quantity(item.productId, item.quantity - 1)}><Minus /></Button>
                <input type="number" min="1" max={product?.stock} aria-label={`${product?.name} quantity`} value={item.quantity} onChange={event => quantity(item.productId, Number(event.target.value))} />
                <Button variant="ghost" size="icon" title="Increase quantity" disabled={item.quantity >= (product?.stock ?? 0)} onClick={() => quantity(item.productId, item.quantity + 1)}><Plus /></Button>
              </div><span><Money value={(product?.price ?? 0) * item.quantity} /></span></div>
            </div>;
          })}
        </div>
        <div className="cart-totals">
          <div><span>Subtotal</span><span><Money value={totals.subtotal} /></span></div>
          <Field label={`Discount (${data.settings.currency})`}><Input type="number" min="0" max={totals.subtotal} aria-label="Cart discount" value={discount} onChange={event => setDiscount(Number(event.target.value))} /></Field>
          {discountError && <p className="form-error">{discountError}</p>}
          <div><span>Tax ({data.settings.taxRate}%)</span><span><Money value={totals.tax} /></span></div>
          <div className="total"><span>Total</span><span><Money value={totals.total} /></span></div>
          <Button disabled={!cart.length || Boolean(discountError) || loading} onClick={() => { setCash(''); setCheckout(true); }}><CreditCard />Charge <Money value={totals.total} /></Button>
          <Button variant="outline" disabled={!cart.length} onClick={() => { setHeld(current => [...current, { id: Date.now(), cart, discount }]); setCart([]); setDiscount(0); toast.success('Sale held for later.'); }}><Pause />Hold sale</Button>
        </div>
      </aside>
    </div>
    <Modal title="Complete payment" description={`${cart.length} items · ${cashier}`} open={checkout} onClose={() => !saving && setCheckout(false)}>
      <div className="checkout-total"><Money value={totals.total} /></div>
      <div className="payment-options">{[{ name: 'Cash' as const, icon: Banknote }, { name: 'Mobile money' as const, icon: Smartphone }, { name: 'Card' as const, icon: CreditCard }].map(option => <Button key={option.name} variant="outline" className={payment === option.name ? 'selected' : ''} onClick={() => setPayment(option.name)}><option.icon />{option.name}</Button>)}</div>
      <form onSubmit={completeSale}>
        {payment === 'Cash' ? <>
          <Field label={`Cash received (${data.settings.currency})`}><Input type="number" min={totals.total} step="any" required autoFocus value={cash} onChange={event => setCash(event.target.value)} /></Field>
          <div className="change-row"><span>Change due</span><strong><Money value={Math.max(0, Number(cash) - totals.total)} /></strong></div>
        </> : <div className="payment-confirmation"><p>{payment === 'Mobile money' ? 'Mobile money payment' : 'Card payment'}</p><span className="muted-note">Record the payment using your external payment terminal or provider before confirming.</span></div>}
        <div className="form-actions"><Button variant="outline" type="button" disabled={saving} onClick={() => setCheckout(false)}>Cancel</Button><Button type="submit" disabled={saving || (payment === 'Cash' && Number(cash) < totals.total)}><Check />{saving ? 'Processing…' : 'Complete sale'}</Button></div>
      </form>
    </Modal>
    <Modal title="Payment complete" open={Boolean(receipt)} onClose={() => { setReceipt(null); barcodeRef.current?.focus(); }}>
      {receipt && <><Receipt sale={receipt} /><div className="form-actions">
        <Button variant="outline" onClick={() => downloadReceipt(receipt, data.settings.name, data.settings.currency)}><Download />Download</Button>
        <Button variant="outline" onClick={() => window.print()}><Printer />Print</Button>
        <Button onClick={() => { setReceipt(null); barcodeRef.current?.focus(); }}>Next customer</Button>
      </div></>}
    </Modal>
    <Modal title="Held sales" open={heldOpen} onClose={() => setHeldOpen(false)}>
      {held.length ? held.map((heldSale, index) => <div className="held-sale" key={heldSale.id}>
        <div><strong>Held sale {index + 1}</strong><p>{heldSale.cart.reduce((sum, item) => sum + item.quantity, 0)} units · <Money value={cartTotals(heldSale.cart, products, Math.min(heldSale.discount, cartTotals(heldSale.cart, products, 0, 0).subtotal), data.settings.taxRate).total} /></p></div>
        <Button variant="outline" onClick={() => { if (cart.length) { toast.error('Hold or clear the current sale first.'); return; } setCart(heldSale.cart); setDiscount(heldSale.discount); setHeld(current => current.filter(item => item.id !== heldSale.id)); setHeldOpen(false); }}><Play />Resume</Button>
        <Button variant="ghost" size="icon" title="Delete held sale" onClick={() => setHeld(current => current.filter(item => item.id !== heldSale.id))}><Trash2 /></Button>
      </div>) : <div className="empty-state">No held sales</div>}
    </Modal>
  </>;
}
