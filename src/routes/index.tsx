import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/features/mis/dashboard';
export const Route = createFileRoute('/')({ head: () => ({ meta: [{ title: 'Dashboard | windmart' }, { name: 'description', content: 'windmart supermarket Dashboard.' }] }), component: Dashboard });
