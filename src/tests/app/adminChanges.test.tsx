import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';
import AdminChangesPage from '@/app/[locale]/(protected)/admin/changes/page';
import AdminLayout from '@/app/[locale]/(protected)/admin/layout';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { formatDateTime } from '@/lib/format';
import type { ContentChange } from '@/services/versionService';

const dict = getDictionary('no');
const text = dict.admin.versions;

const versions = vi.hoisted(() => ({ changes: vi.fn() }));
const shell = vi.hoisted(() => ({ tabs: [] as { href: string; label: string }[] }));
vi.mock('@/services/versionService', async importOriginal => ({ ...(await importOriginal<object>()), default: versions }));
vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('@sjolystinnovation/app-kit/admin', async importOriginal => ({
    ...(await importOriginal<object>()),
    AdminShell: ({ tabs }: { tabs: { href: string; label: string }[] }) => {
        shell.tabs = tabs;
        return null;
    },
}));

const change = (overrides: Partial<ContentChange>): ContentChange => ({
    number: 1,
    action: 'update',
    source: 'admin',
    clientName: null,
    createdAt: '2026-12-18T10:00:00Z',
    summary: 'Endret tittel',
    entityType: 'article',
    entityId: 7,
    title: 'Treg PC',
    ...overrides,
});

const view = () => render(<DictionaryProvider locale="no"><AdminChangesPage /></DictionaryProvider>);

describe('the recent changes page', () => {
    beforeEach(() => {
        resetTestMocks();
        versions.changes.mockReset();
    });

    it('lists the changes with a link to the edit view of each item', async () => {
        versions.changes.mockResolvedValue([
            change({}),
            change({ number: 3, entityType: 'faq', entityId: 4, title: 'Hvorfor?', source: 'mcp', clientName: 'Claude', summary: 'Nytt svar' }),
        ]);
        view();
        const [article, faq] = await screen.findAllByRole('listitem');
        expect(article).toHaveTextContent('Treg PC');
        expect(article).toHaveTextContent(text.typeArticle);
        expect(article).toHaveTextContent(text.sourceAdmin);
        expect(article).toHaveTextContent(formatDateTime('2026-12-18T10:00:00Z', 'no'));
        expect(within(article).getByRole('link')).toHaveAttribute('href', '/no/admin/articles?edit=7');
        expect(faq).toHaveTextContent('Claude');
        expect(faq).toHaveTextContent('Nytt svar');
        expect(within(faq).getByRole('link')).toHaveAttribute('href', '/no/admin/faq?edit=4');
    });

    it('links a computer to the build editor', async () => {
        versions.changes.mockResolvedValue([change({ entityType: 'build', entityId: 9, title: 'Spill-PC' })]);
        view();
        const item = await screen.findByRole('listitem');
        expect(item).toHaveTextContent(text.typeBuild);
        expect(within(item).getByRole('link')).toHaveAttribute('href', '/no/admin/builds?edit=9');
    });

    it('shows an untitled row without an open link when the item was deleted', async () => {
        versions.changes.mockResolvedValue([change({ title: null })]);
        view();
        const item = await screen.findByRole('listitem');
        expect(item).toHaveTextContent(text.untitled);
        expect(within(item).queryByRole('link')).not.toBeInTheDocument();
    });

    it('says so when nothing has changed', async () => {
        versions.changes.mockResolvedValue([]);
        view();
        expect(await screen.findByText(text.changesEmpty)).toBeInTheDocument();
    });

    it('says so when loading failed', async () => {
        versions.changes.mockRejectedValue(new Error('x'));
        view();
        expect(await screen.findByText(text.changesLoadFailed)).toBeInTheDocument();
    });

    it('has a tab after the AI connection', () => {
        render(<DictionaryProvider locale="no"><AdminLayout>{null}</AdminLayout></DictionaryProvider>);
        const hrefs = shell.tabs.map(tab => tab.href);
        expect(hrefs[hrefs.indexOf('/no/admin/ai') + 1]).toBe('/no/admin/changes');
        expect(shell.tabs).toContainEqual({ href: '/no/admin/changes', label: text.changesTitle });
    });
});
