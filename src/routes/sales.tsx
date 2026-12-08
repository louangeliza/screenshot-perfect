import { createFileRoute } from '@tanstack/react-router';
import { Sales } from '@/features/mis/sales';
export const Route = createFileRoute('/sales')({ head: () => ({ meta: [{ title: 'Sales | windmart' }, { name: 'description', content: 'windmart supermarket Sales.' }] }), component: Sales });
