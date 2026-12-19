import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import AdminAiPage from '@/app/[locale]/(protected)/admin/ai/page';
import AdminLayout from '@/app/[locale]/(protected)/admin/layout';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { McpConnection } from '@/services/mcpService';

const dict = getDictionary('no');
const text = dict.admin.ai;

const mcp = vi.hoisted(() => ({ listConnections: vi.fn(), revoke: vi.fn() }));
const shell = vi.hoisted(() => ({ tabs: [] as { href: string; label: string }[] }));

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('@/services/mcpService', async importOriginal => ({ ...(await importOriginal<object>()), default: mcp }));
vi.mock('@sjolystinnovation/app-kit/admin', async importOriginal => ({
    ...(await importOriginal<object>()),
    AdminShell: ({ tabs }: { tabs: { href: string; label: string }[] }) => {
        shell.tabs = tabs;
        return null;
    },
}));

const connection = (id: string, name: string, overrides: Partial<McpConnection> = {}): McpConnection => ({
    id,
    clientName: name,
    clientHost: 'claude.ai',
    createdAt: '2026-12-18T10:00:00Z',
    lastUsedAt: '2026-12-19T08:00:00Z',
    ...overrides,
});

const withLocale = (node: React.ReactNode, locale: 'no' | 'en' = 'no') => <DictionaryProvider locale={locale}>{node}</DictionaryProvider>;

describe('the admin AI connection page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(mcp).forEach(fn => fn.mockReset());
        mcp.listConnections.mockResolvedValue([connection('a', 'Claude'), connection('b', 'Annen app', { lastUsedAt: null })]);
        Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    });

    it('shows the MCP address from the API origin and copies it', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Claude');

        expect(screen.getByText('http://api.test/mcp')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: text.copy }));
        await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('http://api.test/mcp'));
        expect(toastSpies.success).toHaveBeenCalledWith(dict.admin.shop.copied);
    });

    it('shows the setup steps', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Claude');
        expect(screen.getByText(text.step1)).toBeInTheDocument();
        expect(screen.getByText(text.step2)).toBeInTheDocument();
        expect(screen.getByText(text.step3)).toBeInTheDocument();
    });

    it('lists each app with host dates and a never-used note', async () => {
        render(withLocale(<AdminAiPage />));
        const first = (await screen.findByText('Claude')).closest('li')!;
        const second = screen.getByText('Annen app').closest('li')!;

        expect(within(first).getByText('claude.ai')).toBeInTheDocument();
        expect(within(first).getByText(/18\. desember 2026/)).toBeInTheDocument();
        expect(within(first).getByText(/19\. desember 2026/)).toBeInTheDocument();
        expect(within(first).queryByText(new RegExp(text.neverUsed))).not.toBeInTheDocument();
        expect(within(second).getByText(new RegExp(text.neverUsed))).toBeInTheDocument();
    });

    it('shows the empty state', async () => {
        mcp.listConnections.mockResolvedValue([]);
        render(withLocale(<AdminAiPage />));
        expect(await screen.findByText(text.empty)).toBeInTheDocument();
    });

    it('shows an error when the list cannot be loaded', async () => {
        mcp.listConnections.mockRejectedValue(new Error('offline'));
        render(withLocale(<AdminAiPage />));
        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.loadFailed));
    });

    it('asks first and then removes the access and the row', async () => {
        mcp.revoke.mockResolvedValue(undefined);
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Claude')).closest('li')!;

        fireEvent.click(within(row).getByRole('button', { name: text.revoke }));
        expect(mcp.revoke).not.toHaveBeenCalled();
        const confirmText = text.revokeConfirm.replaceAll('{app}', 'Claude');
        const dialog = screen.getByText(confirmText).closest('[data-tone="danger"]');
        expect(dialog).not.toBeNull();

        fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: text.revoke }));
        await waitFor(() => expect(mcp.revoke).toHaveBeenCalledWith('a'));
        await waitFor(() => expect(screen.queryByText('Claude')).not.toBeInTheDocument());
        expect(screen.getByText('Annen app')).toBeInTheDocument();
    });

    it('keeps the row and shows an error when the removal fails', async () => {
        mcp.revoke.mockRejectedValue(new Error('409'));
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Claude')).closest('li')!;

        fireEvent.click(within(row).getByRole('button', { name: text.revoke }));
        const dialog = screen.getByText(text.revokeConfirm.replaceAll('{app}', 'Claude')).closest('[data-tone="danger"]') as HTMLElement;
        fireEvent.click(within(dialog).getByRole('button', { name: text.revoke }));

        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith('Kunne ikke fjerne tilgangen. Prøv igjen.'));
        expect(screen.getByText('Claude')).toBeInTheDocument();
    });

    it('has an admin tab', () => {
        render(withLocale(<AdminLayout><div /></AdminLayout>));
        expect(shell.tabs).toContainEqual({ href: '/no/admin/ai', label: text.title });
    });
});
