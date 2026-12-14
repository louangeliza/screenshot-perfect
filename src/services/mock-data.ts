import type { StoreData, Product, Sale, PaymentMethod } from './types';
export const DEMO_TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const rows: Array<[string,string,string,number,number,number,number,string,string,string]> = [
 ['Basmati Rice','Groceries','5 kg',6200,8500,84,15,'','rice','RICE-001'],
 ['Inyange Whole Milk','Dairy & eggs','1 L',900,1200,12,20,'2026-12-11','milk','DAIRY-001'],
 ['Fresh Bananas','Fresh produce','kg',650,1000,48,10,'2026-12-10','banana','FRUIT-001'],
 ['Sunflower Cooking Oil','Groceries','3 L',5800,7500,36,12,'2027-06-20','oil','OIL-001'],
 ['Coca-Cola','Beverages','500 ml',600,800,156,30,'2027-03-10','cola','BEV-001'],
 ['Brown Bread','Bakery','400 g',1100,1500,8,15,'2026-12-09','bread','BAKE-001'],
 ['Farm Fresh Eggs','Dairy & eggs','tray / 30',3800,5000,24,10,'2026-12-21','eggs','DAIRY-002'],
 ['White Sugar','Groceries','1 kg',1400,1800,64,15,'','sugar','GROC-002'],
 ['Rwandan Coffee','Beverages','250 g',3200,4500,42,10,'2027-04-01','coffee','BEV-002'],
 ['Fresh Tomatoes','Fresh produce','kg',900,1400,6,10,'2026-12-10','tomato','VEG-001'],
 ['Omo Washing Powder','Household','1 kg',2700,3500,32,10,'','detergent','HOME-001'],
 ['Colgate Toothpaste','Personal care','100 ml',1600,2200,7,12,'2028-01-01','toothpaste','CARE-001'],
 ['Akabanga Chili Oil','Groceries','100 ml',1800,2500,28,10,'2027-08-01','chili','GROC-003'],
 ['Mineral Water','Beverages','1.5 L',400,600,180,40,'2027-11-01','water','BEV-003'],
 ['Red Kidney Beans','Groceries','1 kg',1500,2000,58,12,'','beans','GROC-004'],
 ['Avocados','Fresh produce','piece',350,600,34,10,'2026-12-12','avocado','FRUIT-002'],
 ['Dove Beauty Soap','Personal care','100 g',1100,1600,44,12,'','soap','CARE-002'],
 ['Toilet Paper','Household','4 pack',1500,2300,5,10,'','tissue','HOME-002'],
];
export function createMockData(): StoreData {
 const products: Product[] = rows.map((r,i)=>({id:`P${i+1}`,name:r[0],category:r[1],unit:r[2],cost:r[3],price:r[4],stock:r[5],minimum:r[6],expiry:r[7],image:r[8],sku:r[9],barcode:`6001000${String(i+1).padStart(6,'0')}`,description:`Quality ${r[0].toLowerCase()} · ${r[2]}`,archived:false}));
 const employees: StoreData['employees'] = [{id:'E1',name:'Jean Claude',email:'jean@windmart.rw',phone:'+250 788 123 456',role:'Administrator',active:true},{id:'E2',name:'Ange Uwase',email:'ange@windmart.rw',phone:'+250 788 234 567',role:'Cashier',active:true},{id:'E3',name:'Eric Mugisha',email:'eric@windmart.rw',phone:'+250 788 345 678',role:'Cashier',active:true},{id:'E4',name:'Diane Mukamana',email:'diane@windmart.rw',phone:'+250 788 456 789',role:'Manager',active:true},{id:'E5',name:'Patrick Niyonsenga',email:'patrick@windmart.rw',phone:'+250 788 567 890',role:'Inventory staff',active:true}];
 const sales: Sale[] = [];
 for(let day=0;day<30;day++) { const date=new Date(`${DEMO_TODAY}T12:00:00`); date.setDate(date.getDate()-day); const dateKey=date.toISOString().slice(0,10); const count=day===0?86:48+(day*17)%45;
  for(let n=0;n<count;n++){ const items=Array.from({length:2+(n%4)},(_,j)=>{const p=products[(n*3+j*5+day)%products.length]; if(!p) throw new Error('Missing seed product'); return {productId:p.id,name:p.name,quantity:1+(n+j)%3,price:p.price,cost:p.cost};}); const subtotal=items.reduce((s,i)=>s+i.price*i.quantity,0); const payment:PaymentMethod=n%3===0?'Cash':n%3===1?'Mobile money':'Card'; sales.push({id:`FM-${String(1086-day*100-n).padStart(5,'0')}`,date:`${dateKey}T${String(8+Math.floor(n/count*9)).padStart(2,'0')}:${String((n*7)%60).padStart(2,'0')}:00`,cashier:n%2?'Ange Uwase':'Eric Mugisha',items,subtotal,discount:0,tax:0,total:subtotal,payment,tendered:payment==='Cash'?Math.ceil(subtotal/1000)*1000:subtotal,refunded:false}); }
 }
 return {products,sales,employees,suppliers:[{id:'S1',name:'Inyange Industries',contact:'Alice Mutesi',phone:'+250 788 301 000',email:'orders@inyange.rw',address:'Masaka, Kigali',notes:'Dairy and beverages. Delivers Monday and Thursday.'},{id:'S2',name:'Kigali Wholesale Ltd',contact:'Emmanuel Habimana',phone:'+250 788 402 000',email:'sales@kigaliwholesale.rw',address:'Nyabugogo, Kigali',notes:'Groceries and household essentials.'},{id:'S3',name:'Green Harvest Cooperative',contact:'Marie Nyirabazungu',phone:'+250 788 503 000',email:'hello@greenharvest.rw',address:'Musanze, Rwanda',notes:'Fresh produce. Daily morning deliveries.'},{id:'S4',name:'East African Distributors',contact:'David Kamau',phone:'+250 788 604 000',email:'orders@ead.rw',address:'Gikondo, Kigali',notes:'Personal care and household products.'}],movements:products.slice(0,10).map((p,i)=>({id:`MV-${400+i}`,date:`2026-12-07T${String(9+i%5).padStart(2,'0')}:30:00`,productId:p.id,product:p.name,type:i%2?'Sale':'Purchase received',quantity:i%2?-3:20,before:p.stock-(i%2?-3:20),after:p.stock,note:i%2?'Counter sale':'Morning delivery'})),purchases:[{id:'PO-00241',date:DEMO_TODAY,supplierId:'S1',status:'Pending',items:[{productId:'P2',quantity:100,cost:900,received:0},{productId:'P14',quantity:120,cost:400,received:0}]},{id:'PO-00240',date:DEMO_TODAY,supplierId:'S2',status:'Partially received',items:[{productId:'P1',quantity:40,cost:6200,received:20}]},{id:'PO-00239',date:DEMO_TODAY,supplierId:'S3',status:'Received',items:[{productId:'P3',quantity:50,cost:650,received:50}]},{id:'PO-00238',date:DEMO_TODAY,supplierId:'S4',status:'Draft',items:[{productId:'P12',quantity:30,cost:1600,received:0}]}],settings:{name:'windmart',address:'KG 11 Avenue, Kigali, Rwanda',phone:'+250 788 123 456',currency:'RWF',taxRate:0,expiryDays:7,receiptFooter:'Thank you for shopping with us. See you again!',showTax:true}};
}
