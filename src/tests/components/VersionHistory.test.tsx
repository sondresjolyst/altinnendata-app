import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import VersionHistory from '@/components/admin/VersionHistory';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { formatDateTime } from '@/lib/format';
import type { BuildNames } from '@/components/admin/VersionSnapshot';
import { RESTORE_FALLBACK, type VersionEntry } from '@/services/versionService';

const dict = getDictionary('no');
const text = dict.admin.versions;

const versions = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), restore: vi.fn() }));
vi.mock('@/services/versionService', async importOriginal => ({ ...(await importOriginal<object>()), default: versions }));
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/app/[locale]/(protected)/admin/articles/ArticlePreview', () => ({
    default: ({ title, sections }: { title: string; sections: unknown[] }) => <div data-testid="article-preview">{title} ({sections.length})</div>,
}));

const entry = (number: number, overrides: Partial<VersionEntry> = {}): VersionEntry => ({
    number,
    action: 'update',
    source: 'admin',
    clientName: null,
    createdAt: `2026-12-1${number}T10:00:00Z`,
    summary: `Endring ${number}`,
    ...overrides,
});

function renderHistory(props: { kind?: 'article' | 'faq' | 'build'; updatedAt?: string; dirty?: boolean; names?: BuildNames } = {}) {
    const onRestored = vi.fn();
    const view = render(
        <DictionaryProvider locale="no">
            <VersionHistory kind={props.kind ?? 'article'} id={7} updatedAt={props.updatedAt} dirty={props.dirty ?? false} names={props.names} onRestored={onRestored} />
        </DictionaryProvider>,
    );
    return { onRestored, ...view };
}

const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: text.title }));
    await screen.findAllByRole('listitem');
};

describe('VersionHistory', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(versions).forEach(fn => fn.mockReset());
        versions.list.mockResolvedValue([entry(2, { source: 'mcp', clientName: 'Claude' }), entry(1)]);
    });

    it('stays closed and loads nothing until the button is pressed', () => {
        renderHistory();
        expect(versions.list).not.toHaveBeenCalled();
    });

    it('lists the versions with time, source and summary', async () => {
        renderHistory();
        await open();
        const [newest, oldest] = screen.getAllByRole('listitem');
        expect(newest).toHaveTextContent(formatDateTime('2026-12-12T10:00:00Z', 'no'));
        expect(newest).toHaveTextContent('Claude');
        expect(newest).toHaveTextContent('Endring 2');
        expect(oldest).toHaveTextContent(text.sourceAdmin);
        expect(oldest).toHaveTextContent('Endring 1');
        expect(versions.list).toHaveBeenCalledWith('article', 7);
    });

    it('says so when there are no versions', async () => {
        versions.list.mockResolvedValue([]);
        renderHistory({ kind: 'faq' });
        fireEvent.click(screen.getByRole('button', { name: text.title }));
        expect(await screen.findByText(text.empty)).toBeInTheDocument();
    });

    it('says so when loading failed', async () => {
        versions.list.mockRejectedValue(new Error('x'));
        renderHistory({ kind: 'faq' });
        fireEvent.click(screen.getByRole('button', { name: text.title }));
        expect(await screen.findByText(text.loadFailed)).toBeInTheDocument();
    });

    it('previews an article snapshot read-only with the article preview', async () => {
        versions.get.mockResolvedValue({
            ...entry(1),
            snapshot: { coverImageId: 'c', translations: [{ locale: 'no', title: 'Gammel tittel', summary: 's', sections: [{ id: 'a', type: 'text', visible: true, heading: 'h', body: 'b' }] }] },
        });
        renderHistory();
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.preview }));
        expect(await screen.findByTestId('article-preview')).toHaveTextContent('Gammel tittel (1)');
        expect(versions.get).toHaveBeenCalledWith('article', 7, 1);
        // Nothing in the preview can be edited.
        expect(within(screen.getByTestId('version-preview')).queryByRole('textbox')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: text.hidePreview }));
        expect(screen.queryByTestId('article-preview')).not.toBeInTheDocument();
    });

    it('previews a FAQ snapshot as questions and answers, and survives missing fields', async () => {
        versions.list.mockResolvedValue([entry(1)]);
        versions.get.mockResolvedValue({ ...entry(1), snapshot: { translations: [{ locale: 'no', question: 'Hvorfor?' }, { locale: 'xx', question: 'skjules' }, 'rar'] } });
        renderHistory({ kind: 'faq' });
        await open();
        fireEvent.click(screen.getByRole('button', { name: text.preview }));
        const preview = await screen.findByTestId('version-preview');
        expect(preview).toHaveTextContent('Hvorfor?');
        expect(preview).not.toHaveTextContent('skjules');
    });

    it('draws nothing, without crashing, for a snapshot that is not an object', async () => {
        versions.get.mockResolvedValue({ ...entry(1), snapshot: null });
        renderHistory();
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.preview }));
        const preview = await screen.findByTestId('version-preview');
        expect(within(preview).queryByTestId('article-preview')).not.toBeInTheDocument();
    });

    it('asks first, restores, hands the item on and reloads the list', async () => {
        const restored = { id: 7 };
        versions.restore.mockResolvedValue(restored);
        const { onRestored } = renderHistory();
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.restore }));

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent(text.restoreConfirm.replace('{time}', formatDateTime('2026-12-11T10:00:00Z', 'no')));
        expect(within(dialog).getByRole('button', { name: text.restore }).closest('[data-tone="danger"]')).not.toBeNull();
        expect(versions.restore).not.toHaveBeenCalled();

        fireEvent.click(within(dialog).getByRole('button', { name: text.restore }));
        await waitFor(() => expect(onRestored).toHaveBeenCalledWith(restored));
        expect(versions.restore).toHaveBeenCalledWith('article', 7, 1);
        expect(toastSpies.success).toHaveBeenCalledWith(text.restored);
        await waitFor(() => expect(versions.list).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('restores nothing when the owner cancels', async () => {
        renderHistory();
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Avbryt' }));
        expect(versions.restore).not.toHaveBeenCalled();
    });

    it('is blocked while the form has unsaved changes', async () => {
        const { onRestored } = renderHistory({ dirty: true });
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent(text.blocked);
        expect(within(dialog).queryByRole('button', { name: text.restore })).not.toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: text.blockedClose }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(versions.restore).not.toHaveBeenCalled();
        expect(onRestored).not.toHaveBeenCalled();
    });

    it('shows an error and keeps the form as it is when the restore fails', async () => {
        versions.restore.mockRejectedValue(new Error('x'));
        const { onRestored } = renderHistory();
        await open();
        fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.restore }));
        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.restoreFailed));
        expect(onRestored).not.toHaveBeenCalled();
    });

    describe('for a build', () => {
        const snapshot = {
            category: 'gaming',
            availability: 'Reserved',
            buildClassId: 3,
            priceNok: 12000,
            published: true,
            imageIds: ['a', 'b'],
            translations: [{ locale: 'no', title: 'Gammel maskin', summary: 'Kort', description: 'Lang tekst' }],
            components: [
                { componentPartId: 5, componentConditionId: 2, name: '', details: null },
                { componentPartId: 9, componentConditionId: null, name: '', details: null },
                { componentPartId: null, componentConditionId: 77, name: 'Kabinett', details: null },
            ],
        };
        const names: BuildNames = {
            classes: [{ id: 3, name: 'Spillklasse' } as never],
            conditions: [{ id: 2, name: 'Brukt' } as never],
            tree: [{ parts: [{ id: 5, name: 'Ryzen 5' }] } as never],
        };

        it('previews title, price, parts with condition names, and falls back to numbers', async () => {
            versions.get.mockResolvedValue({ ...entry(1), snapshot });
            renderHistory({ kind: 'build', names });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.preview }));
            const preview = await screen.findByTestId('version-preview');
            expect(versions.get).toHaveBeenCalledWith('build', 7, 1);
            expect(preview).toHaveTextContent('Gammel maskin');
            expect(preview).toHaveTextContent('Lang tekst');
            expect(preview).toHaveTextContent('Spillklasse');
            expect(preview).toHaveTextContent(/12\s?000/);
            expect(preview).toHaveTextContent('Ryzen 5 · Brukt');
            expect(preview).toHaveTextContent('Del #9 · ' + text.noCondition);
            expect(preview).toHaveTextContent('Kabinett · Tilstand #77');
            expect(preview).toHaveTextContent('Bilder: 2');
        });

        it('previews without names and survives a snapshot that is not an object', async () => {
            versions.get.mockResolvedValue({ ...entry(1), snapshot: null });
            renderHistory({ kind: 'build' });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.preview }));
            expect(await screen.findByTestId('version-preview')).toBeInTheDocument();
        });

        it('restores through the build endpoint and hands the build on', async () => {
            const restored = { id: 7, updatedAt: 'x' };
            versions.restore.mockResolvedValue(restored);
            const { onRestored } = renderHistory({ kind: 'build', updatedAt: '2026-12-01T10:00:00.123Z' });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: text.restore }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.restore }));
            await waitFor(() => expect(onRestored).toHaveBeenCalledWith(restored));
            expect(versions.restore).toHaveBeenCalledWith('build', 7, 1, '2026-12-01T10:00:00.123Z');
        });

        it('says the computer was changed when it was saved after the form opened', async () => {
            versions.restore.mockRejectedValue(Object.assign(new Error('The build was changed.'), { errorCode: 'buildChanged' }));
            const { onRestored } = renderHistory({ kind: 'build', updatedAt: '2026-12-01T10:00:00.123Z' });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.restore }));
            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(dict.admin.buildChanged));
            expect(onRestored).not.toHaveBeenCalled();
        });

        it('shows the generic text when the restore fails without a reason from the API', async () => {
            versions.restore.mockRejectedValue(new Error(RESTORE_FALLBACK));
            renderHistory({ kind: 'build' });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.restore }));
            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.restoreFailed));
        });

        it('shows the message of the API when a restore is refused', async () => {
            versions.restore.mockRejectedValue(new Error('Datamaskinen er i en kasse.'));
            renderHistory({ kind: 'build' });
            await open();
            fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: text.restore }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.restore }));
            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith('Datamaskinen er i en kasse.'));
        });
    });
});
