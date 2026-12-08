import { createFileRoute } from '@tanstack/react-router';
import { Purchases } from '@/features/mis/operations';
export const Route = createFileRoute('/purchases')({ head: () => ({ meta: [{ title: 'Purchases | windmart' }, { name: 'description', content: 'windmart supermarket Purchases.' }] }), component: Purchases });
