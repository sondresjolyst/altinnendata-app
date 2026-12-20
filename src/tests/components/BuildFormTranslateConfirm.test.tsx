import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BuildForm from '@/app/[locale]/(protected)/admin/builds/BuildForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { BuildAdmin, BuildComponent, BuildTranslation } from '@/services/buildService';
import { makeSession, resetTestMocks, setSession } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');
const text = dict.admin.articlesForm;

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/buildClassService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentConditionService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentService', () => ({ default: { getTree: async () => [] } }));

const translateFields = vi.fn();
const translateTexts = vi.fn();
vi.mock('@/services/translationService', () => ({
    default: {
        translate: (...args: unknown[]) => translateFields(...args),
        translateTexts: (...args: unknown[]) => translateTexts(...args),
    },
}));

const importAd = vi.fn();
vi.mock('@/services/finnService', () => ({ default: { import: (...args: unknown[]) => importAd(...args) } }));

const line = (overrides: Partial<BuildComponent>): BuildComponent => ({
    id: 1, componentPartId: null, componentCategoryId: null, categoryKey: null, categoryName: null, manufacturerName: null,
    name: '', details: null, condition: null, sortOrder: 0, translations: [], ...overrides,
});

const norwegian: BuildTranslation = { locale: 'no', title: 'Gaming-PC', summary: null, description: null };

const build = (translations: BuildTranslation[], components: BuildComponent[] = []): BuildAdmin => ({
    id: 7, slug: 'pc', category: null, availability: 'Available', buildClass: null, priceNok: null, builtOn: null, soldOn: null,
    coverImageId: null, finnUrl: 'https://www.finn.no/1', published: false, sortOrder: 0,
    translations, components, imageIds: [], createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    conditions: [], allPartsHaveCondition: false,
});

const renderForm = (value: BuildAdmin) =>
    render(
        <DictionaryProvider locale="no">
            <BuildForm build={value} onSaved={vi.fn()} onCancel={vi.fn()} />
        </DictionaryProvider>,
    );

/** The translation's Cancel, once the run has started. The form's own Cancel shares the name and comes after it. */
const stopButton = async () => {
    await waitFor(() => expect(screen.getAllByRole('button', { name: text.cancel })).toHaveLength(2));
    return screen.getAllByRole('button', { name: text.cancel })[0];
};

/** A request that waits until its signal stops it. */
const untilAborted = (...args: unknown[]) => new Promise((_resolve, reject) => {
    (args[args.length - 1] as AbortSignal).addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
});

const translateButton = () => screen.findByRole('button', { name: dict.admin.translate });
const englishTitle = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: /^English/ }));
    return screen.getByLabelText(dict.admin.buildTitle);
};

describe('translating a computer over text already written', () => {
    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: 'u1', name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        translateFields.mockReset().mockResolvedValue({ title: 'Gaming PC', summary: null, description: null });
        translateTexts.mockReset().mockImplementation(async (texts: string[]) => texts.map(t => `EN ${t}`));
        importAd.mockReset();
    });

    it('translates without asking when English is empty', async () => {
        renderForm(build([norwegian], [line({ name: 'Vannkjøling' })]));
        const user = userEvent.setup();

        await user.click(await translateButton());

        await waitFor(() => expect(translateFields).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(await screen.findByRole('status')).toHaveTextContent('Oversatt til English.');
    });

    it('asks when English has a title, and Cancel sends nothing and keeps it', async () => {
        renderForm(build([norwegian, { locale: 'en', title: 'Old PC', summary: null, description: null }]));
        const user = userEvent.setup();

        await user.click(await translateButton());
        const dialog = await screen.findByRole('dialog', { name: dict.admin.translate });
        expect(dialog).toHaveTextContent(text.overwriteConfirm);

        await user.click(within(dialog).getByRole('button', { name: 'Avbryt' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(translateFields).not.toHaveBeenCalled();
        expect(translateTexts).not.toHaveBeenCalled();
        expect(await englishTitle(user)).toHaveValue('Old PC');
    });

    it('translates over the English text once confirmed', async () => {
        renderForm(build([norwegian, { locale: 'en', title: 'Old PC', summary: 'Old summary', description: null }]));
        const user = userEvent.setup();

        await user.click(await translateButton());
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));

        await waitFor(() => expect(translateFields).toHaveBeenCalledTimes(1));
        expect(await englishTitle(user)).toHaveValue('Gaming PC');
    });

    it('asks when only the English text of a free-text part would be replaced', async () => {
        renderForm(build([norwegian], [line({ name: 'Vannkjøling', translations: [{ locale: 'en', name: 'Water cooling', details: null }] })]));
        const user = userEvent.setup();

        await user.click(await translateButton());

        expect(await screen.findByRole('dialog')).toHaveTextContent(text.overwriteConfirm);
        expect(translateFields).not.toHaveBeenCalled();
    });

    it('does not ask over English details of a catalog line, which it leaves alone', async () => {
        renderForm(build([norwegian], [line({
            componentPartId: 10, componentCategoryId: 1, details: 'Uten eske',
            translations: [{ locale: 'en', name: null, details: 'Without box' }],
        })]));
        const user = userEvent.setup();

        await user.click(await translateButton());

        await waitFor(() => expect(translateFields).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('imports the advert and asks before its translation replaces English text', async () => {
        importAd.mockResolvedValue({
            url: 'https://www.finn.no/1', title: 'Annonse-PC', summary: null, description: null,
            priceNok: null, imageIds: [], coverImageId: null, skippedImages: 0,
        });
        renderForm(build([norwegian, { locale: 'en', title: 'Old PC', summary: null, description: null }]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: dict.admin.importFromFinn }));

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent(text.overwriteConfirm);
        expect(screen.getByLabelText(dict.admin.buildTitle)).toHaveValue('Annonse-PC');

        await user.click(within(dialog).getByRole('button', { name: 'Avbryt' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(translateFields).not.toHaveBeenCalled();
        expect(await englishTitle(user)).toHaveValue('Old PC');
    });

    it('translates an imported advert without asking when English is empty', async () => {
        importAd.mockResolvedValue({
            url: 'https://www.finn.no/1', title: 'Annonse-PC', summary: null, description: null,
            priceNok: null, imageIds: [], coverImageId: null, skippedImages: 0,
        });
        renderForm(build([norwegian]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: dict.admin.importFromFinn }));

        await waitFor(() => expect(translateFields).toHaveBeenCalledWith(
            { title: 'Annonse-PC', summary: null, description: null }, 'no', 'en', expect.any(AbortSignal),
        ));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('stops on Cancel mid-run, keeps English and locks it with Save off while it runs', async () => {
        translateFields.mockImplementation(untilAborted);
        renderForm(build([norwegian, { locale: 'en', title: 'Old PC', summary: 'Old summary', description: null }], [
            line({ name: 'Vannkjøling', translations: [{ locale: 'en', name: 'Water cooling', details: null }] }),
        ]));
        const user = userEvent.setup();

        await user.click(await translateButton());
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));
        const cancel = await stopButton();
        expect(screen.getByRole('button', { name: dict.common.save })).toBeDisabled();

        const title = await englishTitle(user);
        expect(title).toBeDisabled();
        expect(screen.getByDisplayValue('Old summary')).toBeDisabled();
        expect(screen.getByDisplayValue('Water cooling')).toBeDisabled();

        await user.click(cancel);

        await waitFor(() => expect(screen.getAllByRole('button', { name: text.cancel })).toHaveLength(1));
        expect(title).toHaveValue('Old PC');
        expect(title).toBeEnabled();
        expect(screen.getByDisplayValue('Water cooling')).toBeEnabled();
        expect(screen.getByRole('button', { name: dict.common.save })).toBeEnabled();
        expect(translateTexts).not.toHaveBeenCalled();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('keeps English and shows the reason when the translation fails', async () => {
        translateFields.mockRejectedValue(new Error('LibreTranslate is not set up'));
        renderForm(build([norwegian, { locale: 'en', title: 'Old PC', summary: null, description: null }]));
        const user = userEvent.setup();

        await user.click(await translateButton());
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));

        expect(await screen.findByRole('status')).toHaveTextContent('LibreTranslate is not set up');
        expect(await englishTitle(user)).toHaveValue('Old PC');
    });

    it('keeps the imported advert when its translation is cancelled', async () => {
        importAd.mockResolvedValue({
            url: 'https://www.finn.no/1', title: 'Annonse-PC', summary: 'Rask maskin', description: 'Testet og klar.',
            priceNok: 9990, imageIds: [], coverImageId: null, skippedImages: 0,
        });
        translateFields.mockImplementation(untilAborted);
        renderForm(build([norwegian]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: dict.admin.importFromFinn }));
        await user.click(await stopButton());

        await waitFor(() => expect(screen.getAllByRole('button', { name: text.cancel })).toHaveLength(1));
        expect(translateFields).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText(dict.admin.buildTitle)).toHaveValue('Annonse-PC');
        expect(screen.getByDisplayValue('Rask maskin')).toBeInTheDocument();
        expect(screen.getByDisplayValue('Testet og klar.')).toBeInTheDocument();
        expect(await englishTitle(user)).toHaveValue('');
    });
});
