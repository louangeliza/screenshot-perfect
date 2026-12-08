import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '@/features/mis/reports';
export const Route = createFileRoute('/settings')({ head: () => ({ meta: [{ title: 'Settings | windmart' }, { name: 'description', content: 'windmart supermarket Settings.' }] }), component: SettingsPage });
