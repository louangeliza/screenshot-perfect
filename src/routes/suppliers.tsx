import { createFileRoute } from '@tanstack/react-router';
import { Suppliers } from '@/features/mis/operations';
export const Route = createFileRoute('/suppliers')({ head: () => ({ meta: [{ title: 'Suppliers | windmart' }, { name: 'description', content: 'windmart supermarket Suppliers.' }] }), component: Suppliers });
