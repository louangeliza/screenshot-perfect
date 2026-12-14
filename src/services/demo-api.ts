import { MockMisService } from "./mis-service";
import { createMockData, DEMO_TODAY } from "./mock-data";
import type { Employee, Product, Purchase, Sale, Supplier, Settings, MovementType } from "./types";

const service = new MockMisService(createMockData());
const storeId = "demo-store-windmart";
const demoStores = [{ id: storeId, name: service.data.settings.name, slug: "windmart-demo", role: "ADMINISTRATOR", createdAt: DEMO_TODAY }];
const demoUser = { id: "demo-admin", name: "Demo Administrator", email: "demo@windmart.rw", role: "ADMINISTRATOR" as const, active: true };
const roleToApi = (role: Employee["role"]) => ({ Administrator: "ADMINISTRATOR", Manager: "MANAGER", Cashier: "CASHIER", "Inventory staff": "INVENTORY_STAFF" } as const)[role];
const roleFromApi = (role: string): Employee["role"] => ({ ADMINISTRATOR: "Administrator", MANAGER: "Manager", CASHIER: "Cashier", INVENTORY_STAFF: "Inventory staff" } as Record<string, Employee["role"]>)[role] ?? "Cashier";
const categories = [...new Set(service.data.products.map(p => p.category))].map((name, i) => ({ id: `CAT-${i + 1}`, name }));
const categoryFor = (id: string | null | undefined) => categories.find(c => c.id === id);
const productToApi = (p: Product) => ({ ...p, barcode: p.barcode || null, description: p.description || null, expiry: p.expiry ? new Date(`${p.expiry}T00:00:00.000Z`).toISOString() : null, image: p.image || null, cost: p.cost, price: p.price, categoryId: categories.find(c => c.name === p.category)?.id ?? null, category: { id: categories.find(c => c.name === p.category)?.id ?? "", name: p.category } });
const supplierToApi = (s: Supplier) => ({ ...s, _count: { purchases: service.data.purchases.filter(p => p.supplierId === s.id).length } });
const employeeToApi = (e: Employee) => ({ id: e.id, name: e.name, email: e.email, role: roleToApi(e.role), active: e.active, createdAt: DEMO_TODAY + "T08:00:00.000Z" });
const purchaseToApi = (p: Purchase) => {
  const supplier = service.data.suppliers.find(s => s.id === p.supplierId);
  const items = p.items.map((i, n) => {
    const product = service.data.products.find(x => x.id === i.productId)!;
    return { id: `${p.id}-ITEM-${n + 1}`, productId: i.productId, quantity: i.quantity, receivedQty: i.received, unitCost: i.cost, product: { id: product.id, name: product.name, sku: product.sku, unit: product.unit } };
  });
  return { id: p.id, reference: p.id, supplierId: p.supplierId, status: p.status.toUpperCase().replaceAll(" ", "_"), total: p.items.reduce((sum, i) => sum + i.quantity * i.cost, 0), notes: null, createdAt: p.date + "T08:00:00.000Z", receivedAt: p.status === "Received" ? p.date + "T12:00:00.000Z" : null, supplier: { id: supplier?.id ?? "", name: supplier?.name ?? "Unknown supplier" }, items };
};
const saleToApi = (s: Sale) => ({ id: s.id, date: s.date, cashierId: "demo-cashier", subtotal: s.subtotal, discount: s.discount, tax: s.tax, total: s.total, payment: s.payment === "Mobile money" ? "MOBILE_MONEY" : s.payment.toUpperCase(), tendered: s.tendered, refunded: s.refunded ? s.total : 0, cashier: { id: "demo-cashier", name: s.cashier, email: "cashier@windmart.rw" }, items: s.items.map((i, n) => ({ id: `${s.id}-${n}`, productId: i.productId, name: i.name, quantity: i.quantity, price: i.price, cost: i.cost, product: { id: i.productId, sku: service.data.products.find(p => p.id === i.productId)?.sku ?? "", unit: service.data.products.find(p => p.id === i.productId)?.unit ?? "piece" } })) });
const movementToApi = (m: typeof service.data.movements[number]) => ({ ...m, type: ({ "Purchase received": "PURCHASE_RECEIVED", Sale: "SALE", Return: "RETURN", Adjustment: "ADJUSTMENT", "Damaged stock": "DAMAGED_STOCK", "Expired stock": "EXPIRED_STOCK" } as Record<string,string>)[m.type] ?? "ADJUSTMENT" });

function dashboard(from: string, to: string) {
  const sales = service.data.sales.filter(s => s.date.slice(0, 10) >= from && s.date.slice(0, 10) <= to);
  const active = sales.filter(s => !s.refunded);
  const revenue = active.reduce((sum, s) => sum + s.total, 0);
  const cost = active.reduce((sum, s) => sum + s.items.reduce((v, i) => v + i.cost * i.quantity, 0), 0);
  const grouped = new Map<string, { revenue: number; transactions: number }>();
  for (const sale of active) { const key = sale.date.slice(0, 10); const row = grouped.get(key) ?? { revenue: 0, transactions: 0 }; row.revenue += sale.total; row.transactions++; grouped.set(key, row); }
  const productTotals = new Map<string, { units: number; revenue: number }>();
  for (const sale of active) for (const item of sale.items) { const row = productTotals.get(item.productId) ?? { units: 0, revenue: 0 }; row.units += item.quantity; row.revenue += item.price * item.quantity; productTotals.set(item.productId, row); }
  const products = service.data.products.filter(p => !p.archived);
  const expired = products.filter(p => p.expiry && p.expiry < DEMO_TODAY);
  const nearing = products.filter(p => p.expiry && p.expiry >= DEMO_TODAY && p.expiry <= shift(DEMO_TODAY, service.data.settings.expiryDays));
  const low = products.filter(p => p.stock <= p.minimum);
  return {
    period: { from, to, previousFrom: from, previousTo: to }, currency: service.data.settings.currency,
    metrics: { revenue, transactions: active.length, units: active.reduce((sum,s)=>sum+s.items.reduce((n,i)=>n+i.quantity,0),0), profit: revenue-cost, refunds: sales.filter(s=>s.refunded).reduce((sum,s)=>sum+s.total,0), changes: { revenue: null, transactions: null, units: null, profit: null } },
    salesTrend: [...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([date,v])=>({date,...v})),
    paymentBreakdown: (["CASH","MOBILE_MONEY","CARD"] as const).map(payment=>{const rows=active.filter(s=>(s.payment==="Mobile money"?"MOBILE_MONEY":s.payment.toUpperCase())===payment);return {payment,transactions:rows.length,revenue:rows.reduce((n,s)=>n+s.total,0)}}),
    topProducts: [...productTotals].map(([productId,v])=>({productId,name:service.data.products.find(p=>p.id===productId)?.name??"Product",sku:service.data.products.find(p=>p.id===productId)?.sku??"",unitsSold:v.units,revenue:v.revenue})).sort((a,b)=>b.unitsSold-a.unitsSold).slice(0,5),
    inventory: { activeProducts:products.length,stockUnits:products.reduce((n,p)=>n+p.stock,0),inventoryValueAtCost:products.reduce((n,p)=>n+p.stock*p.cost,0),lowStockCount:low.length,outOfStockCount:products.filter(p=>p.stock===0).length,nearingExpiryCount:nearing.length,expiredCount:expired.length,lowStockProducts:low.map(p=>({id:p.id,name:p.name,sku:p.sku,stock:p.stock,minimum:p.minimum,unit:p.unit})),nearingExpiryProducts:[...expired,...nearing].map(p=>({id:p.id,name:p.name,sku:p.sku,stock:p.stock,expiry:p.expiry,unit:p.unit})) },
    recentSales: service.data.sales.slice(0,8).map(saleToApi),
  };
}
function shift(day: string, days: number) { const d=new Date(day+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }
function reports(from: string, to: string) {
  const overview=dashboard(from,to);
  const sales=service.data.sales.filter(s=>s.date.slice(0,10)>=from&&s.date.slice(0,10)<=to);
  const active=sales.filter(s=>!s.refunded);
  const productMap=new Map<string,{units:number;revenue:number;cost:number}>();
  for(const s of active)for(const i of s.items){const v=productMap.get(i.productId)??{units:0,revenue:0,cost:0};v.units+=i.quantity;v.revenue+=i.price*i.quantity;v.cost+=i.cost*i.quantity;productMap.set(i.productId,v);}
  const products=service.data.products.filter(p=>!p.archived);
  const inventoryProducts=products.map(p=>({id:p.id,name:p.name,sku:p.sku,category:p.category,stock:p.stock,minimum:p.minimum,unit:p.unit,cost:p.cost,value:p.cost*p.stock,expiry:p.expiry||null,status:(p.expiry&&p.expiry<DEMO_TODAY?"EXPIRED":p.expiry&&p.expiry<=shift(DEMO_TODAY,service.data.settings.expiryDays)?"NEARING_EXPIRY":p.stock<=p.minimum?"LOW_STOCK":"OK") as "EXPIRED"|"NEARING_EXPIRY"|"LOW_STOCK"|"OK"}));
  const purchases=service.data.purchases.filter(p=>p.date>=from&&p.date<=to&&p.status!=="Cancelled");
  const supplierTotals=new Map<string,{orders:number;orderedValue:number}>();
  for(const p of purchases){const v=supplierTotals.get(p.supplierId)??{orders:0,orderedValue:0};v.orders++;v.orderedValue+=p.items.reduce((n,i)=>n+i.quantity*i.cost,0);supplierTotals.set(p.supplierId,v);}
  const revenue=active.reduce((n,s)=>n+s.total,0),cost=active.reduce((n,s)=>n+s.items.reduce((v,i)=>v+i.cost*i.quantity,0),0);
  return {period:{from,to},currency:service.data.settings.currency,sales:{revenue,transactions:active.length,units:active.reduce((n,s)=>n+s.items.reduce((v,i)=>v+i.quantity,0),0),costOfGoods:cost,grossProfit:revenue-cost,grossMargin:revenue?Math.round((revenue-cost)/revenue*100):0,refunds:sales.filter(s=>s.refunded).reduce((n,s)=>n+s.total,0),trend:overview.salesTrend},productPerformance:[...productMap].map(([productId,v])=>({productId,name:service.data.products.find(p=>p.id===productId)?.name??"Product",...v,profit:v.revenue-v.cost})),inventory:{products:inventoryProducts,totalProducts:products.length,totalUnits:products.reduce((n,p)=>n+p.stock,0),totalValueAtCost:products.reduce((n,p)=>n+p.stock*p.cost,0),lowStockCount:inventoryProducts.filter(p=>p.status==="LOW_STOCK").length,expiredCount:inventoryProducts.filter(p=>p.status==="EXPIRED").length,nearingExpiryCount:inventoryProducts.filter(p=>p.status==="NEARING_EXPIRY").length},purchases:{orders:purchases.length,orderedValue:purchases.reduce((n,p)=>n+p.items.reduce((v,i)=>v+i.quantity*i.cost,0),0),receivedValue:purchases.reduce((n,p)=>n+p.items.reduce((v,i)=>v+i.received*i.cost,0),0),pendingValue:purchases.reduce((n,p)=>n+p.items.reduce((v,i)=>v+(i.quantity-i.received)*i.cost,0),0),unitsOrdered:purchases.reduce((n,p)=>n+p.items.reduce((v,i)=>v+i.quantity,0),0),unitsReceived:purchases.reduce((n,p)=>n+p.items.reduce((v,i)=>v+i.received,0),0),suppliers:[...supplierTotals].map(([supplierId,v])=>({supplierId,supplier:service.data.suppliers.find(s=>s.id===supplierId)?.name??"Supplier",...v}))}};
}
export function isDemoMode() { return import.meta.env["VITE_DEMO_MODE"] === "true"; }
export function getDemoSnapshot() { return service.data; }

export async function demoApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method=(init.method??"GET").toUpperCase();
  const url=new URL(path,"http://demo.local");
  const p=url.pathname.replace(/^\/api\/v1/,"");
  const body=init.body?JSON.parse(String(init.body)) as Record<string,unknown>:{};
  const id=decodeURIComponent(p.split("/").filter(Boolean).at(-1)??"");
  let result: unknown;
  if(p==="/auth/login"&&method==="POST") result={token:"demo-session",user:demoUser};
  else if(p==="/auth/me") result=demoUser;
  else if(p==="/stores"&&method==="GET") result=demoStores.map(store => ({...store}));
  else if(p==="/stores"&&method==="POST") { const created={id:`demo-store-${Date.now()}`,name:String(body["name"]),slug:String(body["name"]).toLowerCase().replace(/[^a-z0-9]+/g,"-"),role:"ADMINISTRATOR",createdAt:new Date().toISOString()}; demoStores.push(created); result=created; }
  else if(p==="/settings"&&method==="GET") result=service.data.settings;
  else if(p==="/settings"&&method==="PUT") { service.saveSettings(body as unknown as Settings); result=service.data.settings; }
  else if(p==="/categories") result=categories.map(c=>({...c,_count:{products:service.data.products.filter(x=>x.category===c.name).length}}));
  else if(p==="/products"&&method==="GET") result=service.data.products.filter(x=>x.archived=== (url.searchParams.get("archived")==="true")).map(productToApi);
  else if(p==="/products"&&method==="POST") { const c=categoryFor(String(body["categoryId"]??"")); const product={id:`P-DEMO-${Date.now()}`,name:String(body["name"]),sku:String(body["sku"]),barcode:String(body["barcode"]??""),description:String(body["description"]??""),cost:Number(body["cost"]),price:Number(body["price"]),stock:Number(body["stock"]??0),minimum:Number(body["minimum"]),unit:String(body["unit"]),expiry:body["expiry"]?String(body["expiry"]).slice(0,10):"",archived:false,image:String(body["image"]??"rice"),category:c?.name??"Uncategorized"} satisfies Product; service.saveProduct(product); result=productToApi(product); }
  else if(p.startsWith("/products/")&&method==="PATCH") { const old=service.data.products.find(x=>x.id===id); if(!old) throw new Error("Product not found."); const c=categoryFor(String(body["categoryId"]??"")); const updated={...old,name:String(body["name"]),sku:String(body["sku"]),barcode:String(body["barcode"]??""),description:String(body["description"]??""),cost:Number(body["cost"]),price:Number(body["price"]),minimum:Number(body["minimum"]),unit:String(body["unit"]),expiry:body["expiry"]?String(body["expiry"]).slice(0,10):"",image:String(body["image"]??old.image),category:c?.name??old.category}; service.saveProduct(updated); result=productToApi(updated); }
  else if(p.startsWith("/products/")&&method==="DELETE") { service.archiveProduct(id); result=productToApi(service.data.products.find(x=>x.id===id)!); }
  else if(p==="/sales"&&method==="GET") result=[...service.data.sales].sort((a,b)=>b.date.localeCompare(a.date)).map(saleToApi);
  else if(p==="/sales"&&method==="POST") { const items=body["items"] as Array<{productId:string;quantity:number}>; const sale=service.checkout(items.map(i=>({productId:i.productId,quantity:i.quantity})),Number(body["discount"]??0),body["payment"]==="MOBILE_MONEY"?"Mobile money":body["payment"]==="CARD"?"Card":"Cash",Number(body["tendered"]??0),demoUser.name); result=saleToApi(sale); }
  else if(p.startsWith("/sales/")&&p.endsWith("/refund")&&method==="POST") { service.refundSale(p.split("/")[2]??id); result=saleToApi(service.data.sales.find(s=>s.id===p.split("/")[2])!); }
  else if(p==="/inventory/movements"&&method==="GET") result=[...service.data.movements].sort((a,b)=>b.date.localeCompare(a.date)).map(movementToApi);
  else if(p==="/inventory/movements"&&method==="POST") { const type=String(body["type"]); const map:Record<string,MovementType>={PURCHASE_RECEIVED:"Purchase received",SALE:"Sale",RETURN:"Return",ADJUSTMENT:"Adjustment",DAMAGED_STOCK:"Damaged stock",EXPIRED_STOCK:"Expired stock"}; const movementType=map[type]??"Adjustment"; const qty=Number(body["quantity"]); const signed=movementType==="Adjustment"||movementType==="Purchase received"||movementType==="Return"?qty:-qty; service.moveStock(String(body["productId"]),qty,movementType,String(body["note"]??"")); result=movementToApi(service.data.movements[0]!); }
  else if(p==="/dashboard/overview") result=dashboard(url.searchParams.get("from")??DEMO_TODAY,url.searchParams.get("to")??DEMO_TODAY);
  else if(p==="/reports/overview") result=reports(url.searchParams.get("from")??DEMO_TODAY,url.searchParams.get("to")??DEMO_TODAY);
  else if(p==="/suppliers"&&method==="GET") result=service.data.suppliers.map(supplierToApi);
  else if(p==="/suppliers"&&method==="POST") { const s={id:`SUP-${Date.now()}`,name:String(body["name"]),contact:String(body["contact"]??""),phone:String(body["phone"]??""),email:String(body["email"]??""),address:String(body["address"]??""),notes:String(body["notes"]??"")};service.saveSupplier(s);result=supplierToApi(s); }
  else if(p.startsWith("/suppliers/")&&method==="PATCH") { const old=service.data.suppliers.find(s=>s.id===id);if(!old)throw new Error("Supplier not found.");const s={...old,...body} as Supplier;service.saveSupplier(s);result=supplierToApi(s); }
  else if(p.startsWith("/suppliers/")&&method==="DELETE") { service.data={...service.data,suppliers:service.data.suppliers.filter(s=>s.id!==id)};result={message:"Supplier deleted."}; }
  else if(p==="/purchases"&&method==="GET") result=[...service.data.purchases].sort((a,b)=>b.date.localeCompare(a.date)).map(purchaseToApi);
  else if(p==="/purchases"&&method==="POST") { const items=body["items"] as Array<{productId:string;quantity:number;unitCost:number}>;const purchase:Purchase={id:`PO-DEMO-${Date.now()}`,date:DEMO_TODAY,supplierId:String(body["supplierId"]),status:"Pending",items:items.map(i=>({productId:i.productId,quantity:i.quantity,cost:i.unitCost,received:0}))};service.savePurchase(purchase);result=purchaseToApi(purchase); }
  else if(p.startsWith("/purchases/")&&p.endsWith("/receive")&&method==="POST") { const purchase=service.data.purchases.find(x=>x.id===p.split("/")[2]);if(!purchase)throw new Error("Purchase not found.");const rows=body["items"] as Array<{itemId:string;quantity:number}>;const quantities:Record<string,number>={};for(const row of rows){const index=Number(row.itemId.split("-ITEM-")[1])-1;const item=purchase.items[index];if(item)quantities[item.productId]=row.quantity;}service.receivePurchase(purchase.id,quantities);result=purchaseToApi(service.data.purchases.find(x=>x.id===purchase.id)!); }
  else if(p==="/auth/users"&&method==="GET") result=service.data.employees.map(employeeToApi);
  else if(p==="/auth/users"&&method==="POST") { const e:Employee={id:`EMP-${Date.now()}`,name:String(body["name"]),email:String(body["email"]),role:roleFromApi(String(body["role"])),active:true,phone:""};service.saveEmployee(e);result=employeeToApi(e); }
  else if(p.startsWith("/auth/users/")&&method==="PATCH") { const old=service.data.employees.find(e=>e.id===id);if(!old)throw new Error("Employee not found.");const e={...old,...(body["name"]?{name:String(body["name"])}:{}),...(body["email"]?{email:String(body["email"])}:{}),...(body["role"]?{role:roleFromApi(String(body["role"]))}:{}),...(typeof body["active"]==="boolean"?{active:body["active"]}:{})};service.saveEmployee(e);result=employeeToApi(e); }
  else throw new Error(`Demo mode does not support ${method} ${p} yet.`);
  if (method !== "GET" && typeof window !== "undefined") window.dispatchEvent(new Event("mis-demo-change"));
  return result as T;
}
