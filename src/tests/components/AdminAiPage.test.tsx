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
const plain = (value: string) => value.replaceAll('`', '');

const mcp = vi.hoisted(() => ({ listConnections: vi.fn(), getServer: vi.fn(), revoke: vi.fn() }));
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
    scopes: ['content:read', 'content:write'],
    ...overrides,
});

const withLocale = (node: React.ReactNode, locale: 'no' | 'en' = 'no') => <DictionaryProvider locale={locale}>{node}</DictionaryProvider>;

describe('the admin AI connection page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(mcp).forEach(fn => fn.mockReset());
        mcp.listConnections.mockResolvedValue([connection('a', 'Chat-app'), connection('b', 'Annen app', { lastUsedAt: null })]);
        mcp.getServer.mockResolvedValue({ resourceUrl: 'https://api.test/mcp', name: 'altinnendata' });
        Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    });

    it('shows the MCP address from the server and copies it', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');

        expect(await screen.findByText('https://api.test/mcp')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: text.copy }));
        await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://api.test/mcp'));
        expect(toastSpies.success).toHaveBeenCalledWith(dict.admin.shop.copied);
    });

    it('explains computer suggestions above the connected apps, with a link to Forslag', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');
        const note = screen.getByText(/Claude kan lage og endre utkast til datamaskiner\./).closest('p')!;
        expect(note).toHaveTextContent('Claude kan lage og endre utkast til datamaskiner. Vil Claude endre en annen datamaskin, havner endringen under «Forslag». Ingenting endres før du godkjenner.');
        expect(within(note).getByRole('link', { name: dict.admin.suggestions.title })).toHaveAttribute('href', '/no/admin/suggestions');
        const connections = screen.getByRole('heading', { name: text.connections });
        expect(note.compareDocumentPosition(connections) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByRole('heading', { name: text.claudeCodeHeading }).compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('explains computer suggestions in English', async () => {
        render(withLocale(<AdminAiPage />, 'en'));
        await screen.findByText('Chat-app');
        const note = screen.getByText(/Claude can create and edit computer drafts\./).closest('p')!;
        expect(note).toHaveTextContent('Claude can create and edit computer drafts. When Claude wants to change another computer, the change goes to "Suggestions". Nothing changes until you approve it.');
        expect(within(note).getByRole('link', { name: 'Suggestions' })).toHaveAttribute('href', '/en/admin/suggestions');
    });

    it('shows the six setup steps', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');
        const steps = [text.step1, text.step2, text.step3, text.step4, text.step5, text.step6];
                const items = screen.getAllByRole('listitem').slice(0, 6);
        items.forEach((li, i) => expect(li.textContent).toContain(plain(steps[i])));
        expect(within(items[4]).getByText('https://api.test/mcp')).toBeInTheDocument();
    });

    it('has a Claude and a Claude Code heading, three Claude Code steps and no address heading', async () => {
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');
        expect(screen.getByRole('heading', { name: text.claudeHeading })).toBeInTheDocument();
        const heading = screen.getByRole('heading', { name: text.claudeCodeHeading });
        expect(screen.queryByRole('heading', { name: 'Adresse' })).not.toBeInTheDocument();
        const list = heading.parentElement!.querySelector('ol')!;
        expect(within(list).getAllByRole('listitem')).toHaveLength(3);
        expect(within(list).getByText(text.codeStep1)).toBeInTheDocument();
        ['/mcp', 'altinnendata', 'Authenticate'].forEach(name => expect(within(list).getByText(name).tagName).toBe('CODE'));
        expect(list.textContent).not.toMatch(/[«»“”`]/);
        expect(within(list).getAllByRole('listitem')[2].textContent).toBe(plain(text.codeStep3));
        expect(screen.queryByText(/Bruker du Claude Code/)).not.toBeInTheDocument();
    });

    it('shows the Claude Code command with the address and copies it', async () => {
        render(withLocale(<AdminAiPage />));
        const command = 'claude mcp add --scope user --transport http altinnendata https://api.test/mcp';
        expect(await screen.findByText(command)).toBeInTheDocument();
        expect(command).toContain('--scope user');
        fireEvent.click(screen.getByRole('button', { name: text.copyCommand }));
        await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(command));
    });

    it('lists each app with host dates and a never-used note', async () => {
        render(withLocale(<AdminAiPage />));
        const first = (await screen.findByText('Chat-app')).closest('li')!;
        const second = screen.getByText('Annen app').closest('li')!;

        expect(within(first).getByText('claude.ai')).toBeInTheDocument();
        expect(within(first).getByText(/18\. desember 2026/)).toBeInTheDocument();
        expect(within(first).getByText(/19\. desember 2026/)).toBeInTheDocument();
        expect(within(first).queryByText(new RegExp(text.neverUsed))).not.toBeInTheDocument();
        expect(within(second).getByText(new RegExp(text.neverUsed))).toBeInTheDocument();
    });

    it('shows a badge for what each app may do in its row', async () => {
        mcp.listConnections.mockResolvedValue([
            connection('a', 'Chat-app'),
            connection('b', 'Annen app', { scopes: ['content:read'] }),
            connection('c', 'Ny app', { scopes: ['orders:read'] }),
            connection('d', 'Tom app', { scopes: [] }),
        ]);
        render(withLocale(<AdminAiPage />));
        const write = (await screen.findByText('Chat-app')).closest('li')!;
        expect(within(write).getByText(text.scopeWrite)).toHaveClass('bg-amber-50');
        const read = screen.getByText('Annen app').closest('li')!;
        expect(within(read).getByText(text.scopeRead)).toHaveClass('bg-gray-100');
        expect(within(screen.getByText('Ny app').closest('li')!).getByText('orders:read')).toBeInTheDocument();
        const empty = screen.getByText('Tom app').closest('li')!;
        expect(within(empty).queryByText(text.scopeWrite)).not.toBeInTheDocument();
        expect(within(empty).queryByText(text.scopeRead)).not.toBeInTheDocument();
    });

    it('shows the badges in English', async () => {
        mcp.listConnections.mockResolvedValue([connection('a', 'Chat-app'), connection('b', 'Annen app', { scopes: ['content:read'] })]);
        render(withLocale(<AdminAiPage />, 'en'));
        expect(await screen.findByText('Read and create drafts')).toBeInTheDocument();
        expect(screen.getByText('Read only')).toBeInTheDocument();
    });

    it('shows no badge and does not break when an older API sends no scopes', async () => {
        const old = connection('a', 'Chat-app');
        delete old.scopes;
        mcp.listConnections.mockResolvedValue([old]);
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Chat-app')).closest('li')!;
        expect(within(row).queryByText(text.scopeWrite)).not.toBeInTheDocument();
        expect(within(row).queryByText(text.scopeRead)).not.toBeInTheDocument();
    });

    it('falls back to the host and then to a generic name when the client has none', async () => {
        mcp.listConnections.mockResolvedValue([
            connection('a', '', { clientName: null }),
            connection('b', '', { clientName: null, clientHost: null }),
        ]);
        render(withLocale(<AdminAiPage />));
        await screen.findAllByText('claude.ai');
        const [hostOnly, neither] = screen.getAllByRole('listitem').slice(-2);
        expect(within(hostOnly).getAllByText('claude.ai')).toHaveLength(2);
        expect(within(neither).getByText(text.unknownApp)).toBeInTheDocument();
        expect(within(neither).queryByText('claude.ai')).not.toBeInTheDocument();
    });

    it('shows the empty state', async () => {
        mcp.listConnections.mockResolvedValue([]);
        render(withLocale(<AdminAiPage />));
        expect(await screen.findByText(text.empty)).toBeInTheDocument();
    });

    it('asks first and then removes the access and the row', async () => {
        mcp.revoke.mockResolvedValue(undefined);
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Chat-app')).closest('li')!;

        fireEvent.click(within(row).getByRole('button', { name: text.revoke }));
        expect(mcp.revoke).not.toHaveBeenCalled();
        const confirmText = text.revokeConfirm.replaceAll('{app}', 'Chat-app');
        const dialog = screen.getByText(confirmText).closest('[data-tone="danger"]');
        expect(dialog).not.toBeNull();

        fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: text.revoke }));
        await waitFor(() => expect(mcp.revoke).toHaveBeenCalledWith('a'));
        await waitFor(() => expect(screen.queryByText('Chat-app')).not.toBeInTheDocument());
        expect(screen.getByText('Annen app')).toBeInTheDocument();
    });

    it('drops the row and fetches the list again without an error when the app is already gone', async () => {
        mcp.revoke.mockResolvedValue('gone');
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Chat-app')).closest('li')!;
        mcp.listConnections.mockResolvedValue([connection('b', 'Annen app')]);

        fireEvent.click(within(row).getByRole('button', { name: text.revoke }));
        const dialog = screen.getByText(text.revokeConfirm.replaceAll('{app}', 'Chat-app')).closest('[data-tone="danger"]') as HTMLElement;
        fireEvent.click(within(dialog).getByRole('button', { name: text.revoke }));

        await waitFor(() => expect(mcp.listConnections).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByText('Chat-app')).not.toBeInTheDocument());
        expect(toastSpies.error).not.toHaveBeenCalled();
    });

    it('shows the load error and not the empty text when the list cannot be loaded', async () => {
        mcp.listConnections.mockRejectedValue(new Error('offline'));
        render(withLocale(<AdminAiPage />));
        expect(await screen.findByText(text.loadFailed)).toBeInTheDocument();
        expect(screen.queryByText(text.empty)).not.toBeInTheDocument();
    });

    it('says so when the address cannot be copied', async () => {
        Object.assign(navigator, { clipboard: undefined });
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');
        fireEvent.click(screen.getByRole('button', { name: text.copy }));
        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.copyFailed));
    });

    it('shows a dash and has nothing to copy when the address cannot be loaded', async () => {
        mcp.getServer.mockRejectedValue(new Error('offline'));
        render(withLocale(<AdminAiPage />));
        await screen.findByText('Chat-app');
        expect(screen.getAllByText('-')).toHaveLength(2);
        expect(screen.getByRole('button', { name: text.copy })).toBeDisabled();
        expect(screen.getByRole('button', { name: text.copyCommand })).toBeDisabled();
    });

    it('keeps the row and shows an error when the removal fails', async () => {
        mcp.revoke.mockRejectedValue(new Error('409'));
        render(withLocale(<AdminAiPage />));
        const row = (await screen.findByText('Chat-app')).closest('li')!;

        fireEvent.click(within(row).getByRole('button', { name: text.revoke }));
        const dialog = screen.getByText(text.revokeConfirm.replaceAll('{app}', 'Chat-app')).closest('[data-tone="danger"]') as HTMLElement;
        fireEvent.click(within(dialog).getByRole('button', { name: text.revoke }));

        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith('Kunne ikke fjerne tilgangen. Prøv igjen.'));
        expect(screen.getByText('Chat-app')).toBeInTheDocument();
    });

    it('has an admin tab', () => {
        render(withLocale(<AdminLayout><div /></AdminLayout>));
        expect(shell.tabs).toContainEqual({ href: '/no/admin/ai', label: text.title });
    });
});
