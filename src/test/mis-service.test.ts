import { describe, expect, it } from 'vitest';
import { MockMisService, cartTotals } from '@/services/mis-service';
describe('store rules', () => {
  it('calculates cash change and reduces stock on checkout', () => { const s=new MockMisService(); const p=s.data.products[0]!; const sale=s.checkout([{productId:p.id,quantity:2}],1000,'Cash',20000,'Ange Uwase'); expect(sale.total).toBe(p.price*2-1000); expect(sale.tendered-sale.total).toBe(20000-sale.total); expect(s.data.products[0]!.stock).toBe(p.stock-2); });
  it('rejects selling more than in stock', () => { const s=new MockMisService(); const p=s.data.products[0]!; expect(()=>s.checkout([{productId:p.id,quantity:p.stock+1}],0,'Card',0,'Ange')).toThrow(); });
  it('rejects a discount larger than the subtotal', () => { const s=new MockMisService(); expect(()=>cartTotals([{productId:'P1',quantity:1}],s.data.products,999999,0)).toThrow(); });
  it('refund returns items to stock', () => { const s=new MockMisService(); const sale=s.checkout([{productId:'P1',quantity:3}],0,'Card',0,'Ange'); const before=s.data.products[0]!.stock; s.refundSale(sale.id); expect(s.data.products[0]!.stock).toBe(before+3); });
});
