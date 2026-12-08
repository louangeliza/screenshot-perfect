import { createFileRoute } from '@tanstack/react-router';
import { Reports } from '@/features/mis/reports';
export const Route = createFileRoute('/reports')({ head: () => ({ meta: [{ title: 'Reports | windmart' }, { name: 'description', content: 'windmart supermarket Reports.' }] }), component: Reports });
