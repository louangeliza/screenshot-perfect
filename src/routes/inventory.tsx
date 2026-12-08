import { createFileRoute } from '@tanstack/react-router';
import { Inventory } from '@/features/mis/inventory';
export const Route = createFileRoute('/inventory')({ head: () => ({ meta: [{ title: 'Inventory | windmart' }, { name: 'description', content: 'windmart supermarket Inventory.' }] }), component: Inventory });
