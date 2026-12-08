import { createFileRoute } from '@tanstack/react-router';
import { Employees } from '@/features/mis/operations';
export const Route = createFileRoute('/employees')({ head: () => ({ meta: [{ title: 'Employees | windmart' }, { name: 'description', content: 'windmart supermarket Employees.' }] }), component: Employees });
