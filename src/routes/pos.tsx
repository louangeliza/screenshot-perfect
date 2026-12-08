import { createFileRoute } from '@tanstack/react-router';
import { PointOfSale } from '@/features/mis/pos';
export const Route = createFileRoute('/pos')({ head: () => ({ meta: [{ title: 'Point of Sale | windmart' }, { name: 'description', content: 'windmart supermarket Point of Sale.' }] }), component: PointOfSale });
