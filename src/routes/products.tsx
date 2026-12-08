import { createFileRoute } from '@tanstack/react-router';
import { Products } from '@/features/mis/products';
export const Route = createFileRoute('/products')({ head: () => ({ meta: [{ title: 'Products | windmart' }, { name: 'description', content: 'windmart supermarket Products.' }] }), component: Products });
