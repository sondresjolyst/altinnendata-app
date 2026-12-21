import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FaqForm from '@/app/[locale]/(protected)/admin/faq/FaqForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import type { FaqItemAdmin } from '@/services/faqService';

const dict = getDictionary('no');
const text = dict.admin.faq;
const shared = dict.admin.articlesForm;

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());

const service = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn() }));
vi.mock('@/services/faqService', async importOriginal => ({ ...(await importOriginal<object>()), default: service }));

const validation = (errors: Record<string, string[]>) => Object.assign(new Error('One or more validation errors occurred.'), { fieldErrors: errors });

function item(overrides: Partial<FaqItemAdmin> = {}): FaqItemAdmin {
    return {
        id: 4,
        anchor: 'nesten-ny',
        sortOrder: 0,
        isPublished: true,
        createdAt: '2026-12-18T10:00:00Z',
        updatedAt: '2026-12-18T10:00:00Z',
        translations: [{ locale: 'no', question: 'Hva betyr «Nesten Ny»?', answer: 'En blanding.' }],
        ...overrides,
    };
}

function renderForm(value: FaqItemAdmin | null = null, takenAnchors: string[] = []) {
    const props = { onSaved: vi.fn(), onClose: vi.fn(), onDeleted: vi.fn() };
    render(
        <DictionaryProvider locale="no">
            <FaqForm item={value} takenAnchors={takenAnchors} {...props} />
        </DictionaryProvider>,
    );
    return props;
}

const saveButton = () => screen.getByRole('button', { name: text.save });
const englishTab = () => screen.getByRole('button', { name: 'English' });
const field = (label: string) => screen.getByLabelText(label);
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });

describe('FaqForm', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(service).forEach(fn => fn.mockReset());
    });

    afterEach(() => vi.restoreAllMocks());

    it('opens as a modal dialog named for what it does', () => {
        renderForm();
        expect(screen.getByRole('dialog', { name: text.newItem })).toHaveAttribute('open');
    });

    it('fills the anchor from the Norwegian question until it is edited', () => {
        renderForm();
        type(text.question, 'Hva betyr «Nesten Ny»?');
        expect(field(text.anchor)).toHaveValue('hva-betyr-nesten-ny');
        expect(screen.getByText(/\/faq#hva-betyr-nesten-ny/)).toBeInTheDocument();

        type(text.anchor, 'nesten-ny');
        type(text.question, 'Hva betyr «Nesten Ny» egentlig?');
        expect(field(text.anchor)).toHaveValue('nesten-ny');
    });

    it('keeps the anchor of an existing item when the question changes', () => {
        renderForm(item());
        type(text.question, 'Noe annet');
        expect(field(text.anchor)).toHaveValue('nesten-ny');
    });

    describe('validation', () => {
        it('asks for a question, an answer and an anchor before saving', async () => {
            renderForm();
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.questionRequired)).toBeInTheDocument();
            expect(screen.getByText(text.answerRequired)).toBeInTheDocument();
            expect(screen.getByText(text.anchorRequired)).toBeInTheDocument();
            expect(screen.getByText(text.errorsFound)).toBeInTheDocument();
            expect(service.create).not.toHaveBeenCalled();
        });

        it('lowercases the anchor as it is typed', () => {
            renderForm(item());
            type(text.anchor, 'Nesten-Ny');
            expect(field(text.anchor)).toHaveValue('nesten-ny');
        });

        it('refuses an anchor with other characters than a-z, digits and hyphens', async () => {
            renderForm(item());
            type(text.anchor, 'nesten ny');
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.anchorInvalid)).toBeInTheDocument();
            expect(service.update).not.toHaveBeenCalled();
        });

        it.each(['-nesten-ny', 'nesten-ny-', '-'])('refuses the anchor %s, which does not start and end with a letter or digit', async value => {
            renderForm(item());
            type(text.anchor, value);
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.anchorInvalid)).toBeInTheDocument();
            expect(service.update).not.toHaveBeenCalled();
        });

        it('refuses the reserved anchor main', async () => {
            renderForm(item());
            type(text.anchor, 'main');
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.anchorReserved)).toBeInTheDocument();
            expect(service.update).not.toHaveBeenCalled();
        });

        it('refuses an anchor another item has', async () => {
            renderForm(item(), ['garanti']);
            type(text.anchor, 'garanti');
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.anchorTaken)).toBeInTheDocument();
            expect(service.update).not.toHaveBeenCalled();
        });

        it('checks English only once something is written in it, and then opens its tab', async () => {
            renderForm(item());
            fireEvent.click(englishTab());
            type(text.question, 'What?');
            fireEvent.click(screen.getByRole('button', { name: 'Norsk' }));
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.answerRequired)).toBeInTheDocument();
            expect(englishTab()).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByText('Gjelder: English.')).toBeInTheDocument();
        });

        it('shows the API field errors at their fields', async () => {
            service.update.mockRejectedValue(validation({ anchor: ['Anchor is too long.'], 'translations[1].question': ['Question is too long.'] }));
            renderForm(item({ translations: [...item().translations, { locale: 'en', question: 'Q', answer: 'A' }] }));
            fireEvent.click(saveButton());

            expect(await screen.findByText('Anchor is too long.')).toBeInTheDocument();
            // Only English has a field error, so its tab opens.
            expect(englishTab()).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByText('Question is too long.')).toBeInTheDocument();
        });

        it('shows a taken anchor from the API at the anchor field', async () => {
            service.update.mockRejectedValue(new Error('Another question already uses that anchor.'));
            renderForm(item());
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.anchorTaken)).toBeInTheDocument();
        });

        it('asks for a reload when another save got there first', async () => {
            service.update.mockRejectedValue(new Error('The FAQ changed while saving. Reload and try again.'));
            renderForm(item());
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.changed)).toBeInTheDocument();
        });

        it('says the question changed on 409 faqChanged and keeps what was typed', async () => {
            service.update.mockRejectedValue(Object.assign(new Error('The question was changed by someone else.'), { errorCode: 'faqChanged' }));
            const { onSaved } = renderForm(item());
            type(text.question, 'Mitt nye spørsmål');
            fireEvent.click(saveButton());

            expect(await screen.findByText(dict.admin.faqChanged)).toBeInTheDocument();
            expect(toastSpies.error).toHaveBeenCalledWith(dict.admin.faqChanged);
            expect(field(text.question)).toHaveValue('Mitt nye spørsmål');
            expect(onSaved).not.toHaveBeenCalled();
        });

        it('shows its own text when a save fails for another reason', async () => {
            service.update.mockRejectedValue(new Error('Failed to update FAQ item'));
            renderForm(item());
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.saveFailed)).toBeInTheDocument();
        });
    });

    it('saves Norwegian only when English is empty', async () => {
        const saved = item({ id: 9 });
        service.create.mockResolvedValue(saved);
        const { onSaved } = renderForm();
        type(text.question, '  Hva betyr «Nesten Ny»? ');
        type(text.answer, 'En blanding.\n\nAv deler.');
        fireEvent.click(screen.getByRole('switch'));
        fireEvent.click(saveButton());

        await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
        expect(service.create).toHaveBeenCalledWith({
            anchor: 'hva-betyr-nesten-ny',
            isPublished: true,
            translations: [{ locale: 'no', question: 'Hva betyr «Nesten Ny»?', answer: 'En blanding.\n\nAv deler.' }],
        });
        expect(toastSpies.success).toHaveBeenCalledWith(text.saved);
    });

    it('sends the English translation unchanged when only the Norwegian is edited', async () => {
        const en = { locale: 'en', question: 'What does "Nesten Ny" mean?', answer: 'A mix.\n\nOf parts.' };
        service.update.mockResolvedValue(item());
        renderForm(item({ translations: [...item().translations, en] }));
        type(text.question, 'Hva betyr «Nesten Ny» egentlig?');
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.update).toHaveBeenCalled());
        expect(service.update).toHaveBeenCalledWith(4, {
            anchor: 'nesten-ny',
            isPublished: true,
            translations: [
                { locale: 'no', question: 'Hva betyr «Nesten Ny» egentlig?', answer: 'En blanding.' },
                en,
            ],
            expectedUpdatedAt: '2026-12-18T10:00:00Z',
        });
    });

    it('turns off both close buttons while saving', async () => {
        let finish: (value: FaqItemAdmin) => void = () => {};
        service.update.mockReturnValue(new Promise<FaqItemAdmin>(resolve => { finish = resolve; }));
        const { onSaved } = renderForm(item());
        fireEvent.click(saveButton());

        const [cross, close] = screen.getAllByRole('button', { name: shared.close });
        await waitFor(() => expect(cross).toBeDisabled());
        expect(close).toBeDisabled();
        finish(item());
        await waitFor(() => expect(onSaved).toHaveBeenCalled());
    });

    it('tells the owner that the build pages link to the nesten-ny item', () => {
        renderForm(item());
        expect(screen.getByText(text.nestenNyNote)).toBeInTheDocument();
    });

    it('has no such note on other items', () => {
        renderForm(item({ anchor: 'garanti' }));
        expect(screen.queryByText(text.nestenNyNote)).not.toBeInTheDocument();
    });

    it('saves an unpublished item when the switch is turned off', async () => {
        service.update.mockResolvedValue(item({ isPublished: false }));
        renderForm(item());
        fireEvent.click(screen.getByRole('switch'));
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.update).toHaveBeenCalledWith(4, expect.objectContaining({ isPublished: false })));
    });

    describe('translation', () => {
        it('fills the English question and answer from the Norwegian through the translate route', async () => {
            const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ texts: ['What?', 'A mix.'] }), { status: 200 }));
            renderForm(item());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));

            expect(await screen.findByText(shared.translated)).toBeInTheDocument();
            expect(field(text.question)).toHaveValue('What?');
            expect(field(text.answer)).toHaveValue('A mix.');
            expect(fetch).toHaveBeenCalledWith('/api/translate/texts', expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ from: 'no', to: 'en', texts: ['Hva betyr «Nesten Ny»?', 'En blanding.'] }),
            }));
        });

        it('asks before writing over English text', async () => {
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ texts: ['What?', 'A mix.'] }), { status: 200 }));
            renderForm(item({ translations: [...item().translations, { locale: 'en', question: 'Old', answer: 'Old' }] }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));

            const confirm = screen.getByRole('dialog', { name: shared.translateFrom });
            expect(field(text.question)).toHaveValue('Old');
            fireEvent.click(within(confirm).getByRole('button', { name: shared.translate }));
            await waitFor(() => expect(field(text.question)).toHaveValue('What?'));
        });

        it('leaves the English text alone when the overwrite confirm is cancelled', async () => {
            const fetch = vi.spyOn(globalThis, 'fetch');
            renderForm(item({ translations: [...item().translations, { locale: 'en', question: 'Old', answer: 'Old' }] }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));

            const confirm = screen.getByRole('dialog', { name: shared.translateFrom });
            expect(confirm).toHaveTextContent(shared.overwriteConfirm);
            fireEvent.click(within(confirm).getByRole('button', { name: 'Avbryt' }));

            await waitFor(() => expect(screen.queryByRole('dialog', { name: shared.translateFrom })).not.toBeInTheDocument());
            expect(fetch).not.toHaveBeenCalled();
            expect(field(text.question)).toHaveValue('Old');
        });

        it('stops on Cancel mid-run and keeps the English text, with Save off while it runs', async () => {
            vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
                init?.signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
            }));
            renderForm(item({ translations: [...item().translations, { locale: 'en', question: 'Old', answer: 'Old' }] }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));
            fireEvent.click(within(screen.getByRole('dialog', { name: shared.translateFrom })).getByRole('button', { name: shared.translate }));

            const cancel = await screen.findByRole('button', { name: shared.cancel });
            expect(saveButton()).toBeDisabled();
            expect(field(text.question)).toBeDisabled();

            fireEvent.click(cancel);

            await waitFor(() => expect(screen.getByRole('button', { name: shared.translateFrom })).toBeInTheDocument());
            expect(field(text.question)).toHaveValue('Old');
            expect(field(text.question)).toBeEnabled();
            expect(saveButton()).toBeEnabled();
            expect(screen.getByRole('status')).toBeEmptyDOMElement();
        });

        it('says the translation failed in its own words when the request cannot be sent', async () => {
            vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
            renderForm(item());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));

            expect(await screen.findByText(shared.translateFailed)).toBeInTheDocument();
        });

        it('keeps the English text and says so when the translation fails', async () => {
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }));
            renderForm(item());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: shared.translateFrom }));

            expect(await screen.findByText(shared.translateFailed)).toBeInTheDocument();
            expect(field(text.question)).toHaveValue('');
        });
    });

    describe('closing', () => {
        it('closes at once without changes', () => {
            const { onClose } = renderForm(item());
            fireEvent.click(screen.getAllByRole('button', { name: shared.close })[0]);
            expect(onClose).toHaveBeenCalled();
        });

        it('asks before closing with unsaved changes, with a red confirm', () => {
            const { onClose } = renderForm(item());
            type(text.question, 'Endret');
            fireEvent.click(screen.getAllByRole('button', { name: shared.close })[1]);

            const confirm = screen.getByRole('dialog', { name: shared.unsavedTitle });
            const leave = within(confirm).getByRole('button', { name: shared.closeWithoutSaving });
            expect(leave.closest('[data-tone="danger"]')).not.toBeNull();
            expect(onClose).not.toHaveBeenCalled();
            fireEvent.click(leave);
            expect(onClose).toHaveBeenCalled();
        });

        it('asks on Escape too', () => {
            const { onClose } = renderForm(item());
            type(text.question, 'Endret');
            fireEvent.keyDown(document, { key: 'Escape' });

            expect(screen.getByRole('dialog', { name: shared.unsavedTitle })).toBeInTheDocument();
            expect(onClose).not.toHaveBeenCalled();
        });
    });

    describe('deleting', () => {
        it('offers no delete for a new item', () => {
            renderForm();
            expect(screen.queryByRole('button', { name: text.delete })).not.toBeInTheDocument();
        });

        it('deletes after a red confirm', async () => {
            service.remove.mockResolvedValue(undefined);
            const { onDeleted } = renderForm(item());
            fireEvent.click(screen.getByRole('button', { name: text.delete }));

            const confirm = screen.getByRole('dialog', { name: text.deleteTitle });
            const yes = within(confirm).getByRole('button', { name: shared.deleteButton });
            expect(yes.closest('[data-tone="danger"]')).not.toBeNull();
            fireEvent.click(yes);

            await waitFor(() => expect(onDeleted).toHaveBeenCalled());
            expect(service.remove).toHaveBeenCalledWith(4);
        });

        it('shows its own text when a delete fails', async () => {
            service.remove.mockRejectedValue(new Error('Failed to delete FAQ item'));
            renderForm(item());
            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            fireEvent.click(within(screen.getByRole('dialog', { name: text.deleteTitle })).getByRole('button', { name: shared.deleteButton }));

            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.deleteFailed));
        });
    });
});

const versionService = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), restore: vi.fn() }));
vi.mock('@/services/versionService', async importOriginal => ({ ...(await importOriginal<object>()), default: versionService }));

describe('FaqForm version history', () => {
    const versions = dict.admin.versions;
    const entry = { number: 1, action: 'update', source: 'mcp', clientName: 'Claude', createdAt: '2026-12-11T10:00:00Z', summary: 'Endring' };

    beforeEach(() => {
        resetTestMocks();
        Object.values(versionService).forEach(fn => fn.mockReset());
        versionService.list.mockResolvedValue([entry]);
    });

    const openRestore = async () => {
        fireEvent.click(screen.getByRole('button', { name: versions.title }));
        await screen.findByText('Endring');
        fireEvent.click(screen.getByRole('button', { name: versions.restore }));
    };

    it('is not offered for a new item', () => {
        renderForm();
        expect(screen.queryByRole('button', { name: versions.title })).not.toBeInTheDocument();
    });

    it('reloads the form with the restored item and tells the page', async () => {
        const restored = item({ translations: [{ locale: 'no', question: 'Gammelt spørsmål', answer: 'Gammelt svar' }], isPublished: false });
        versionService.restore.mockResolvedValue(restored);
        const onRestored = vi.fn();
        render(
            <DictionaryProvider locale="no">
                <FaqForm item={item()} takenAnchors={[]} onSaved={vi.fn()} onRestored={onRestored} onClose={vi.fn()} onDeleted={vi.fn()} />
            </DictionaryProvider>,
        );
        await openRestore();
        fireEvent.click(within(await screen.findByRole('dialog', { name: versions.restore })).getByRole('button', { name: versions.restore }));

        await waitFor(() => expect(field(text.question)).toHaveValue('Gammelt spørsmål'));
        expect(field(text.answer)).toHaveValue('Gammelt svar');
        expect(versionService.restore).toHaveBeenCalledWith('faq', 4, 1);
        expect(onRestored).toHaveBeenCalledWith(restored);
    });

    it('saves against the restored item, so the restore is not taken for a change by someone else', async () => {
        versionService.restore.mockResolvedValue(item({ updatedAt: '2026-12-19T08:00:00Z' }));
        service.update.mockReset().mockResolvedValue(item());
        renderForm(item());
        await openRestore();
        fireEvent.click(within(await screen.findByRole('dialog', { name: versions.restore })).getByRole('button', { name: versions.restore }));
        await waitFor(() => expect(versionService.restore).toHaveBeenCalled());
        await waitFor(() => expect(screen.queryByRole('dialog', { name: versions.restore })).not.toBeInTheDocument());

        type(text.question, 'Etter gjenoppretting');
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.update).toHaveBeenCalled());
        expect(service.update.mock.calls[0][1]).toMatchObject({ expectedUpdatedAt: '2026-12-19T08:00:00Z' });
    });

    it('is blocked by unsaved changes and restores nothing', async () => {
        renderForm(item());
        type(text.question, 'Endret');
        await openRestore();
        expect(await screen.findByText(versions.blocked)).toBeInTheDocument();
        expect(versionService.restore).not.toHaveBeenCalled();
        expect(field(text.question)).toHaveValue('Endret');
    });
});
