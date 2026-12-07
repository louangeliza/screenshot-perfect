export type Role = 'Administrator' | 'Manager' | 'Cashier' | 'Inventory staff';
export type PaymentMethod = 'Cash' | 'Mobile money' | 'Card';
export type MovementType = 'Purchase received' | 'Sale' | 'Return' | 'Adjustment' | 'Damaged stock' | 'Expired stock';
export type PurchaseStatus = 'Draft' | 'Pending' | 'Partially received' | 'Received' | 'Cancelled';
export interface Product { id: string; name: string; sku: string; barcode: string; category: string; description: string; cost: number; price: number; stock: number; minimum: number; unit: string; expiry: string; archived: boolean; image: string }
export interface SaleItem { productId: string; name: string; quantity: number; price: number; cost: number }
export interface Sale { id: string; date: string; cashier: string; items: SaleItem[]; subtotal: number; discount: number; tax: number; total: number; payment: PaymentMethod; tendered: number; refunded: boolean }
export interface Supplier { id: string; name: string; contact: string; phone: string; email: string; address: string; notes: string }
export interface Employee { id: string; name: string; email: string; phone: string; role: Role; active: boolean }
export interface Movement { id: string; date: string; productId: string; product: string; type: MovementType; quantity: number; before: number; after: number; note: string }
export interface PurchaseItem { productId: string; quantity: number; cost: number; received: number }
export interface Purchase { id: string; date: string; supplierId: string; items: PurchaseItem[]; status: PurchaseStatus }
export interface Settings { name: string; address: string; phone: string; currency: string; taxRate: number; expiryDays: number; receiptFooter: string; showTax: boolean }
export interface StoreData { products: Product[]; sales: Sale[]; suppliers: Supplier[]; employees: Employee[]; movements: Movement[]; purchases: Purchase[]; settings: Settings }
export interface CartItem { productId: string; quantity: number }
export const roles: Role[] = ['Administrator', 'Manager', 'Cashier', 'Inventory staff'];
export const categories = ['Groceries', 'Beverages', 'Fresh produce', 'Dairy & eggs', 'Household', 'Personal care', 'Bakery'];
