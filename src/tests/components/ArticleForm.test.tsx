import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ArticleForm from '@/app/[locale]/(protected)/admin/articles/ArticleForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { nbSectionTypeLabels, nbSectionsEditorStrings as nb } from '@sjolystinnovation/app-kit/locales/nb';
import { makeSession, resetTestMocks, setSession, toastSpies } from '@sjolystinnovation/app-kit/testing';
import type { ArticleAdmin, ArticleSection } from '@/services/articleService';

const dict = getDictionary('no');
const text = dict.admin.articlesForm;

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());

const service = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn() }));
vi.mock('@/services/articleService', () => ({ default: service }));

const translateArticle = vi.hoisted(() => vi.fn());
vi.mock('@/lib/articleTranslation', () => ({ translateArticle }));

const fetchImageDimensions = vi.hoisted(() => vi.fn());
vi.mock('@/services/imageService', () => ({ default: { upload: vi.fn() }, fetchImageDimensions }));

const validation = (errors: Record<string, string[]>) => Object.assign(new Error('One or more validation errors occurred.'), { fieldErrors: errors });

const textBlock = (id: string, heading: string, body = ''): ArticleSection => ({ id, type: 'text', visible: true, heading, body });
const imageBlock = (id: string, imageId: string | null, alt: string): ArticleSection => ({ id, type: 'image', visible: true, imageId, alt, caption: '', layout: 'standard', text: '' });

function article(overrides: Partial<ArticleAdmin> = {}): ArticleAdmin {
    return {
        id: 7,
        slug: 'treg-pc',
        published: false,
        publishedAt: null,
        updatedAt: '2026-12-18T10:00:00Z',
        coverImageId: 'cover-1',
        translations: [
            { locale: 'no', title: 'Treg PC', summary: 'Hva du gjør', sections: [textBlock('a', 'Start her', 'Sjekk disken.')] },
        ],
        ...overrides,
    };
}

const DRAFT_KEY = 'altinnendata:draft:user-1:article:new';

function renderForm(value: ArticleAdmin | null = null) {
    const props = { onSaved: vi.fn(), onClose: vi.fn(), onDeleted: vi.fn() };
    const view = render(
        <DictionaryProvider locale="no">
            <ArticleForm article={value} {...props} />
        </DictionaryProvider>,
    );
    return { ...props, unmount: view.unmount };
}

const saveButton = () => screen.getByRole('button', { name: text.save });
const englishTab = () => screen.getByRole('button', { name: 'English' });
const block = (id: string) => document.getElementById(`article-section-${id}`)!;

describe('ArticleForm', () => {
    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: 'user-1', name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        service.create.mockReset();
        service.update.mockReset();
        service.remove.mockReset();
        translateArticle.mockReset();
        // A failed check by default, which marks nothing.
        fetchImageDimensions.mockReset().mockResolvedValue(null);
    });

    it('offers only text and image blocks', () => {
        renderForm();
        const options = screen.getAllByRole('option').map(option => option.textContent);
        expect(options).toEqual([nbSectionTypeLabels.text, nbSectionTypeLabels.image]);
        expect(screen.getByText(text.sectionsHelp)).toBeInTheDocument();
    });

    it('sends the updatedAt it loaded with a save, and the new one with the next save', async () => {
        service.update
            .mockResolvedValueOnce(article({ updatedAt: '2026-12-19T08:00:00Z' }))
            .mockResolvedValueOnce(article({ updatedAt: '2026-12-19T09:00:00Z' }));
        renderForm(article());

        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Første' } });
        fireEvent.click(saveButton());
        await waitFor(() => expect(service.update).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(saveButton()).not.toBeDisabled());
        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Andre' } });
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.update).toHaveBeenCalledTimes(2));
        expect(service.update.mock.calls[0][1]).toMatchObject({ expectedUpdatedAt: '2026-12-18T10:00:00Z' });
        expect(service.update.mock.calls[1][1]).toMatchObject({ expectedUpdatedAt: '2026-12-19T08:00:00Z' });
    });

    it('sends no updatedAt on create', async () => {
        service.create.mockResolvedValue(article());
        renderForm();
        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Treg PC' } });
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.create).toHaveBeenCalled());
        expect(service.create.mock.calls[0][0]).not.toHaveProperty('expectedUpdatedAt');
    });

    it('sends no slug on create, then shows the generated slug with its help text', async () => {
        service.create.mockResolvedValue(article());
        const { onSaved } = renderForm();
        expect(screen.queryByLabelText(text.slug)).not.toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Treg PC' } });
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.create).toHaveBeenCalled());
        expect(service.create.mock.calls[0][0]).toMatchObject({ slug: null, published: false, translations: [{ locale: 'no', title: 'Treg PC' }] });
        expect(await screen.findByLabelText(text.slug)).toHaveValue('treg-pc');
        expect(screen.getByText(text.slugHelp)).toBeInTheDocument();
        expect(onSaved).toHaveBeenCalledWith(article());
    });

    it('mirrors the API limits on the inputs', () => {
        renderForm(article({ translations: [{ locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img', 'Alt')] }] }));
        expect(screen.getByLabelText(text.title)).toHaveAttribute('maxLength', '200');
        expect(screen.getByLabelText(text.summary)).toHaveAttribute('maxLength', '300');
        expect(screen.getByLabelText(text.slug)).toHaveAttribute('maxLength', '160');
        expect(within(block('a')).getByLabelText(nb.heading)).toHaveAttribute('maxLength', '200');
        expect(within(block('a')).getByLabelText(nb.body)).toHaveAttribute('maxLength', '20000');
        expect(within(block('b')).getByLabelText(nb.altText)).toHaveAttribute('maxLength', '200');
        expect(within(block('b')).getByLabelText(nb.caption)).toHaveAttribute('maxLength', '300');
    });

    describe('translating', () => {
        it('asks before overwriting English that is already written', async () => {
            translateArticle.mockResolvedValue({ result: { locale: 'en', title: 'Slow PC', summary: 'What to do', sections: [] }, failed: 0 });
            renderForm(article({
                translations: [
                    article().translations[0],
                    { locale: 'en', title: 'Old title', summary: '', sections: [] },
                ],
            }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));

            const dialog = await screen.findByRole('dialog');
            expect(dialog).toHaveTextContent(text.overwriteConfirm);
            expect(translateArticle).not.toHaveBeenCalled();

            fireEvent.click(within(dialog).getByRole('button', { name: text.translate }));
            await waitFor(() => expect(screen.getByLabelText(text.title)).toHaveValue('Slow PC'));
            expect(translateArticle.mock.calls[0][0]).toMatchObject({ locale: 'no', title: 'Treg PC' });
            expect(translateArticle.mock.calls[0].slice(1, 3)).toEqual(['no', 'en']);
        });

        it('translates an empty English tab without asking', async () => {
            translateArticle.mockResolvedValue({ result: { locale: 'en', title: 'Slow PC', summary: '', sections: [] }, failed: 0 });
            renderForm(article());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));
            await waitFor(() => expect(screen.getByLabelText(text.title)).toHaveValue('Slow PC'));
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(screen.getByRole('status')).toHaveTextContent(text.translated);
        });

        it('shows progress with a cancel button and reports the pieces that failed', async () => {
            let finish!: (value: unknown) => void;
            let progress!: (done: number, total: number) => void;
            translateArticle.mockImplementation((_source, _from, _to, options: { onProgress: (d: number, t: number) => void }) => {
                progress = options.onProgress;
                return new Promise(resolve => { finish = resolve; });
            });
            renderForm(article());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));

            act(() => progress(1, 3));
            expect(screen.getByText('1 av 3')).toHaveClass('text-sm', 'text-gray-700');
            expect(screen.getByRole('button', { name: text.cancel })).toHaveClass('border');

            await act(async () => finish({ result: { locale: 'en', title: 'Slow PC', summary: 'Hva du gjør', sections: [] }, failed: 2 }));
            expect(screen.getByRole('status')).toHaveTextContent(text.translatedPartly.replace('{n}', '2'));
            expect(screen.queryByRole('button', { name: text.cancel })).not.toBeInTheDocument();
        });

        it('makes the English fields read-only while it runs', async () => {
            translateArticle.mockImplementation(() => new Promise(() => {}));
            renderForm(article({
                translations: [article().translations[0], { locale: 'en', title: 'Old', summary: '', sections: [textBlock('e', 'H')] }],
            }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));

            await waitFor(() => expect(screen.getByLabelText(text.title)).toBeDisabled());
            expect(screen.getByLabelText(text.summary)).toBeDisabled();
            expect(within(block('e')).getByLabelText(nb.heading)).toBeDisabled();
            expect(screen.getByRole('button', { name: new RegExp(nb.addSection) })).toBeDisabled();
        });

        it('shows the progress and the cancel button on every tab', async () => {
            let progress!: (done: number, total: number) => void;
            translateArticle.mockImplementation((_source, _from, _to, options: { onProgress: (d: number, t: number) => void }) => {
                progress = options.onProgress;
                return new Promise(() => {});
            });
            renderForm(article());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));
            act(() => progress(2, 5));

            fireEvent.click(screen.getByRole('button', { name: 'Norsk' }));
            expect(screen.getByText('2 av 5 (English)')).toBeInTheDocument();
            expect(screen.getByRole('button', { name: text.cancel })).toBeInTheDocument();
            expect(screen.getByLabelText(text.title)).toBeEnabled();
        });

        it('keeps the English tab as it was when every request fails', async () => {
            translateArticle.mockResolvedValue({ result: { locale: 'en', title: 'Treg PC', summary: 'Hva du gjør', sections: [] }, failed: 2, total: 2 });
            renderForm(article({
                translations: [article().translations[0], { locale: 'en', title: 'Old title', summary: '', sections: [] }],
            }));
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));

            expect(await screen.findByText(text.translateFailed)).toBeInTheDocument();
            expect(screen.getByLabelText(text.title)).toHaveValue('Old title');
        });

        it('stops on cancel and keeps the English tab as it was', async () => {
            translateArticle.mockImplementation((_source, _from, _to, { signal }: { signal: AbortSignal }) =>
                new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')))));
            renderForm(article());
            fireEvent.click(englishTab());
            fireEvent.click(screen.getByRole('button', { name: text.translateFrom }));
            fireEvent.click(await screen.findByRole('button', { name: text.cancel }));

            await waitFor(() => expect(screen.queryByRole('button', { name: text.cancel })).not.toBeInTheDocument());
            expect(screen.getByLabelText(text.title)).toHaveValue('');
            expect(toastSpies.error).not.toHaveBeenCalled();
        });
    });

    describe('checks before saving', () => {
        it('blocks publishing without a cover and says so at the cover', async () => {
            renderForm(article({ coverImageId: null }));
            fireEvent.click(screen.getByRole('switch', { name: text.published }));
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.coverRequired)).toBeInTheDocument();
            expect(screen.getByText(text.errorsFound).closest('.sticky')).not.toBeNull();
            expect(toastSpies.error).not.toHaveBeenCalled();
            expect(service.update).not.toHaveBeenCalled();
        });

        it('blocks saving and points at an image block without alt text', async () => {
            renderForm(article({ translations: [{ locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img-1', '  ')] }] }));
            fireEvent.click(saveButton());

            const alt = await within(block('b')).findByLabelText(nb.altText);
            expect(alt).toHaveAttribute('aria-invalid', 'true');
            expect(within(block('b')).getByText(text.altRequired)).toBeInTheDocument();
            expect(within(block('a')).queryByText(text.altRequired)).not.toBeInTheDocument();
            expect(service.update).not.toHaveBeenCalled();
        });

        it('scrolls the marked block to below the navbar and the sticky alert, label included', async () => {
            const scroll = vi.fn();
            const original = Element.prototype.scrollIntoView;
            Element.prototype.scrollIntoView = scroll;
            try {
                renderForm(article({ translations: [{ locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img-1', '  ')] }] }));
                fireEvent.click(saveButton());

                await waitFor(() => expect(scroll).toHaveBeenCalled());
                const target = scroll.mock.contexts[0] as HTMLElement;
                expect(target).toBe(block('b'));
                expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
                // 80px for the alert's sticky top, plus its own height and room for the label.
                expect(parseInt(target.style.scrollMarginTop, 10)).toBeGreaterThanOrEqual(80 + 24);
            } finally {
                Element.prototype.scrollIntoView = original;
            }
        });

        it('switches to the language tab that has the problem', async () => {
            renderForm(article({
                translations: [
                    article().translations[0],
                    { locale: 'en', title: 'Slow PC', summary: '', sections: [imageBlock('e', null, 'A disk')] },
                ],
            }));
            fireEvent.click(saveButton());

            expect(await within(block('e')).findByText(text.imageRequired)).toBeInTheDocument();
            expect(englishTab()).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByText(text.errorsIn.replace('{locales}', 'English'))).toBeInTheDocument();
        });
    });

    describe('API errors', () => {

        it('shows the API refusing a publish without a cover at the cover', async () => {
            service.update.mockRejectedValue(validation({ coverImageId: ['An article needs a cover image before it is published.'] }));
            renderForm(article({ published: true }));
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.coverRequired)).toBeInTheDocument();
            expect(screen.queryByText('An article needs a cover image before it is published.')).not.toBeInTheDocument();
            expect(screen.getByText(text.errorsFound)).toBeInTheDocument();
        });

        it('says in Norwegian at the block when the API says its image no longer exists', async () => {
            service.update.mockRejectedValue(validation({ 'translations[0].Sections[1].ImageId': ['Image img-1 does not exist.'] }));
            renderForm(article({ translations: [{ locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img-1', 'Disk')] }] }));
            fireEvent.click(saveButton());

            expect(await within(block('b')).findByText(text.imageGone)).toBeInTheDocument();
            expect(screen.queryByText('Image img-1 does not exist.')).not.toBeInTheDocument();
            expect(toastSpies.error).not.toHaveBeenCalled();
        });

        it('says in Norwegian at the cover when the API says it no longer exists', async () => {
            service.update.mockRejectedValue(validation({ coverImageId: ['That image does not exist.'] }));
            renderForm(article());
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.coverGone)).toBeInTheDocument();
            expect(screen.queryByText('That image does not exist.')).not.toBeInTheDocument();
        });

        it('says the article changed on 409 articleChanged and keeps what was typed', async () => {
            service.update.mockRejectedValue(Object.assign(new Error('The article was changed by someone else.'), { errorCode: 'articleChanged' }));
            const { onSaved } = renderForm(article());
            fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Min nye tittel' } });
            fireEvent.click(saveButton());

            expect(await screen.findByText(dict.admin.articleChanged)).toBeInTheDocument();
            expect(toastSpies.error).toHaveBeenCalledWith(dict.admin.articleChanged);
            expect(screen.getByLabelText(text.title)).toHaveValue('Min nye tittel');
            expect(onSaved).not.toHaveBeenCalled();
        });

        it('shows its own text when a save fails without a reason it knows', async () => {
            service.update.mockRejectedValue(new Error('Failed to update article'));
            renderForm(article());
            fireEvent.click(saveButton());

            expect(await screen.findByText(text.saveFailed)).toBeInTheDocument();
            expect(screen.queryByText('Failed to update article')).not.toBeInTheDocument();
        });

        it('highlights the block a 400 names', async () => {
            service.update.mockRejectedValue(validation({ 'translations[0].Sections[1].Alt': ['sections[1].alt is required'] }));
            renderForm(article({ translations: [{ locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img-1', 'Disk')] }] }));
            fireEvent.click(saveButton());

            const alt = await within(block('b')).findByLabelText(nb.altText);
            await waitFor(() => expect(alt).toHaveAttribute('aria-invalid', 'true'));
            expect(within(block('b')).getByText('sections[1].alt is required')).toBeInTheDocument();
            expect(within(block('a')).queryByText('sections[1].alt is required')).not.toBeInTheDocument();
        });

        it('maps the translation index back to its language', async () => {
            service.update.mockRejectedValue(validation({ 'translations[1].Summary': ['Every translation needs a summary before the article is published.'] }));
            renderForm(article({
                translations: [
                    article().translations[0],
                    { locale: 'en', title: 'Slow PC', summary: 'x', sections: [] },
                ],
            }));
            fireEvent.click(saveButton());

            expect(await screen.findByText('Every translation needs a summary before the article is published.')).toBeInTheDocument();
            expect(englishTab()).toHaveAttribute('aria-pressed', 'true');
        });

        it('shows a taken slug at the slug field', async () => {
            service.update.mockRejectedValue(new Error('Another article already uses that slug, or used it before.'));
            renderForm(article());
            fireEvent.click(saveButton());
            expect(await screen.findByText(text.slugTaken)).toBeInTheDocument();
        });
    });

    describe('deleting', () => {
        it('shows its own text when a delete fails', async () => {
            service.remove.mockRejectedValue(new Error('Failed to delete article'));
            renderForm(article());
            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.deleteButton }));

            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.deleteFailed));
        });

        it('shows its own text when an unpublish fails without a reason it knows', async () => {
            service.update.mockRejectedValue(new Error('Failed to update article'));
            renderForm(article({ published: true, publishedAt: '2026-12-18T10:00:00Z' }));
            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.unpublishInstead }));

            expect(await screen.findByText(text.saveFailed)).toBeInTheDocument();
            expect(screen.queryByText('Failed to update article')).not.toBeInTheDocument();
        });

        it('asks before deleting a published article and offers to unpublish it instead', async () => {
            const saved = article({ published: true, publishedAt: '2026-12-18T10:00:00Z' });
            service.update.mockResolvedValue({ ...saved, published: false });
            const { onSaved } = renderForm(saved);

            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            const dialog = await screen.findByRole('dialog');
            expect(within(dialog).getByRole('heading', { name: text.deleteTitle })).toBeInTheDocument();
            expect(dialog).toHaveTextContent(text.deleteConfirm);
            expect(within(dialog).getByRole('button', { name: text.deleteButton }).closest('[data-tone="danger"]')).not.toBeNull();
            expect(service.remove).not.toHaveBeenCalled();

            fireEvent.click(within(dialog).getByRole('button', { name: text.unpublishInstead }));
            await waitFor(() => expect(service.update).toHaveBeenCalled());
            expect(service.update.mock.calls[0]).toEqual([7, { slug: null, published: false, coverImageId: 'cover-1', translations: saved.translations, expectedUpdatedAt: saved.updatedAt }]);
            expect(service.remove).not.toHaveBeenCalled();
            await waitFor(() => expect(onSaved).toHaveBeenCalled());
            expect(screen.getByRole('switch', { name: text.published })).not.toBeChecked();
        });

        it('shows a refused unpublish in the form and keeps the article published', async () => {
            const saved = article({
                published: true,
                publishedAt: '2026-12-18T10:00:00Z',
                translations: [{ locale: 'no', title: 'T', summary: 'S', sections: [textBlock('a', 'H'), imageBlock('b', 'gone-1', 'Disk')] }],
            });
            service.update.mockRejectedValue(validation({ 'translations[0].Sections[1].ImageId': ['Image gone-1 does not exist.'] }));
            const { onSaved } = renderForm(saved);

            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.unpublishInstead }));

            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(within(block('b')).getByText(text.imageGone)).toBeInTheDocument();
            expect(screen.getByText(text.errorsFound)).toBeInTheDocument();
            expect(toastSpies.error).not.toHaveBeenCalled();
            expect(onSaved).not.toHaveBeenCalled();
            expect(screen.getByRole('switch', { name: text.published })).toBeChecked();
        });

        it('deletes once confirmed', async () => {
            service.remove.mockResolvedValue(undefined);
            const { onDeleted } = renderForm(article());
            fireEvent.click(screen.getByRole('button', { name: text.delete }));
            const dialog = await screen.findByRole('dialog');
            expect(within(dialog).queryByRole('button', { name: text.unpublishInstead })).not.toBeInTheDocument();

            fireEvent.click(within(dialog).getByRole('button', { name: text.deleteButton }));
            await waitFor(() => expect(service.remove).toHaveBeenCalledWith(7));
            expect(onDeleted).toHaveBeenCalled();
        });
    });

    describe('unsaved work', () => {
        const typeTitle = (value: string) => fireEvent.change(screen.getByLabelText(text.title), { target: { value } });
        const stored = () => waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).not.toBeNull());

        it('offers the draft again after the form is opened anew, and restores it', async () => {
            const first = renderForm();
            typeTitle('Halvferdig artikkel');
            await stored();
            first.unmount();

            renderForm();
            expect(await screen.findByText(dict.admin.draftFound)).toBeInTheDocument();
            expect(screen.getByLabelText(text.title)).toHaveValue('');
            fireEvent.click(screen.getByRole('button', { name: dict.admin.restoreDraft }));
            expect(screen.getByLabelText(text.title)).toHaveValue('Halvferdig artikkel');
            expect(screen.queryByText(dict.admin.draftFound)).not.toBeInTheDocument();
        });

        it('throws the draft away when discarded', async () => {
            const empty = { title: '', summary: '', sections: [] };
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), value: { drafts: { no: { ...empty, title: 'X' }, en: empty }, slug: '', coverImageId: null, published: false } }));
            renderForm();
            fireEvent.click(await screen.findByRole('button', { name: dict.admin.discardDraft }));
            expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
            expect(screen.getByLabelText(text.title)).toHaveValue('');
        });

        it('clears the draft after a save', async () => {
            service.create.mockResolvedValue(article());
            renderForm();
            typeTitle('Treg PC');
            await stored();
            fireEvent.click(saveButton());
            await waitFor(() => expect(service.create).toHaveBeenCalled());
            await waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull());
        });

        it('asks before closing with unsaved changes', async () => {
            const { onClose } = renderForm(article());
            typeTitle('Endret');
            fireEvent.click(screen.getByRole('button', { name: text.close }));

            const dialog = await screen.findByRole('dialog');
            expect(within(dialog).getByRole('heading', { name: text.unsavedTitle })).toBeInTheDocument();
            expect(dialog).toHaveTextContent(text.unsavedConfirm);
            expect(within(dialog).getByRole('button', { name: text.closeWithoutSaving }).closest('[data-tone="danger"]')).not.toBeNull();
            expect(onClose).not.toHaveBeenCalled();
            fireEvent.click(within(dialog).getByRole('button', { name: text.closeWithoutSaving }));
            expect(onClose).toHaveBeenCalled();
        });

        it('closes at once without changes', () => {
            const { onClose } = renderForm(article());
            fireEvent.click(screen.getByRole('button', { name: text.close }));
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(onClose).toHaveBeenCalled();
        });

        it('closes at once after the changes are saved', async () => {
            service.update.mockResolvedValue(article());
            const { onClose } = renderForm(article());
            typeTitle('Endret');
            fireEvent.click(saveButton());
            await waitFor(() => expect(service.update).toHaveBeenCalled());
            await waitFor(() => expect(saveButton()).toBeEnabled());
            fireEvent.click(screen.getByRole('button', { name: text.close }));
            expect(onClose).toHaveBeenCalled();
        });

        it('warns before the page is left with unsaved changes', () => {
            renderForm(article());
            const clean = new Event('beforeunload', { cancelable: true });
            window.dispatchEvent(clean);
            expect(clean.defaultPrevented).toBe(false);

            typeTitle('Endret');
            const dirty = new Event('beforeunload', { cancelable: true });
            window.dispatchEvent(dirty);
            expect(dirty.defaultPrevented).toBe(true);
        });
    });

    describe('images that no longer exist', () => {
        const withImages = () => article({
            coverImageId: 'cover-1',
            translations: [
                { locale: 'no', title: 'T', summary: '', sections: [textBlock('a', 'H'), imageBlock('b', 'img-1', 'Disk'), imageBlock('c', 'img-ok', 'OK')] },
                { locale: 'en', title: 'T', summary: '', sections: [imageBlock('e', 'img-2', 'Disk')] },
            ],
        });
        const size = { width: 800, height: 600 };

        it('checks every image of the article and marks the blocks whose image is gone', async () => {
            fetchImageDimensions.mockResolvedValue({ 'cover-1': size, 'img-ok': size });
            renderForm(withImages());

            expect(await within(block('b')).findByText(text.imageGone)).toBeInTheDocument();
            expect(within(block('c')).queryByText(text.imageGone)).not.toBeInTheDocument();
            expect(screen.queryByText(text.coverGone)).not.toBeInTheDocument();
            expect(new Set(fetchImageDimensions.mock.calls[0][0])).toEqual(new Set(['cover-1', 'img-1', 'img-ok', 'img-2']));

            fireEvent.click(englishTab());
            expect(within(block('e')).getByText(text.imageGone)).toBeInTheDocument();
        });

        it('marks a cover that is gone', async () => {
            fetchImageDimensions.mockResolvedValue({ 'img-1': size, 'img-ok': size, 'img-2': size });
            renderForm(withImages());
            expect(await screen.findByText(text.coverGone)).toBeInTheDocument();
        });

        it('marks nothing when the check fails', async () => {
            fetchImageDimensions.mockResolvedValue(null);
            renderForm(withImages());
            await waitFor(() => expect(fetchImageDimensions).toHaveBeenCalled());
            await act(async () => {});
            expect(screen.queryByText(text.imageGone)).not.toBeInTheDocument();
            expect(screen.queryByText(text.coverGone)).not.toBeInTheDocument();
        });

        it('does not check a new article', () => {
            renderForm();
            expect(fetchImageDimensions).not.toHaveBeenCalled();
        });
    });

    it('previews the unsaved title, cover, summary and visible blocks', () => {
        renderForm(article({
            translations: [{ locale: 'no', title: 'Treg PC', summary: 'Hva du gjør', sections: [textBlock('a', 'Start her', 'Sjekk disken.'), { ...textBlock('h', 'Skjult blokk'), visible: false }] }],
        }));
        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Ny tittel' } });
        fireEvent.click(screen.getByRole('button', { name: text.preview }));

        const preview = screen.getByTestId('article-preview');
        expect(within(preview).getByRole('heading', { level: 1, name: 'Ny tittel' })).toBeInTheDocument();
        expect(within(preview).getByText('Hva du gjør')).toBeInTheDocument();
        expect(preview.querySelector('img')?.getAttribute('src')).toContain('cover-1');
        expect(within(preview).getByRole('heading', { name: 'Start her' })).toBeInTheDocument();
        expect(within(preview).getByText('Sjekk disken.')).toBeInTheDocument();
        expect(within(preview).queryByText('Skjult blokk')).not.toBeInTheDocument();
    });

    it('links to the article only when it is published', () => {
        renderForm(article());
        expect(screen.queryByRole('link', { name: text.view })).not.toBeInTheDocument();
    });

    it('links to the published article in a new tab', () => {
        renderForm(article({ published: true, publishedAt: '2026-12-18T10:00:00Z' }));
        const link = screen.getByRole('link', { name: text.view });
        expect(link).toHaveAttribute('href', '/no/articles/treg-pc');
        expect(link).toHaveAttribute('target', '_blank');
    });
});

const versionService = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), restore: vi.fn() }));
vi.mock('@/services/versionService', async importOriginal => ({ ...(await importOriginal<object>()), default: versionService }));

describe('ArticleForm version history', () => {
    const versions = dict.admin.versions;
    const entry = { number: 1, action: 'update', source: 'admin', clientName: null, createdAt: '2026-12-11T10:00:00Z', summary: 'Endring' };

    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: 'user-1', name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        Object.values(versionService).forEach(fn => fn.mockReset());
        versionService.list.mockResolvedValue([entry]);
        fetchImageDimensions.mockReset().mockResolvedValue(null);
    });

    const openRestore = async () => {
        fireEvent.click(screen.getByRole('button', { name: versions.title }));
        await screen.findByText('Endring');
        fireEvent.click(screen.getByRole('button', { name: versions.restore }));
    };

    it('is not offered for an article that is not saved yet', () => {
        renderForm();
        expect(screen.queryByRole('button', { name: versions.title })).not.toBeInTheDocument();
    });

    it('reloads the form with the restored article and leaves it clean', async () => {
        versionService.restore.mockResolvedValue(article({ translations: [{ locale: 'no', title: 'Eldre tittel', summary: 'Eldre', sections: [] }], published: false }));
        const { onSaved } = renderForm(article());
        await openRestore();
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: versions.restore }));

        await waitFor(() => expect(screen.getByLabelText(text.title)).toHaveValue('Eldre tittel'));
        expect(versionService.restore).toHaveBeenCalledWith('article', 7, 1);
        expect(onSaved).toHaveBeenCalled();
        // The form is clean, so closing does not ask.
        fireEvent.click(screen.getByRole('button', { name: text.close }));
        expect(screen.queryByText(text.unsavedConfirm)).not.toBeInTheDocument();
    });

    it('saves against the restored article, so the restore is not taken for a change by someone else', async () => {
        versionService.restore.mockResolvedValue(article({ updatedAt: '2026-12-19T08:00:00Z' }));
        service.update.mockReset().mockResolvedValue(article());
        renderForm(article());
        await openRestore();
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: versions.restore }));
        await waitFor(() => expect(versionService.restore).toHaveBeenCalled());
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Etter gjenoppretting' } });
        fireEvent.click(saveButton());

        await waitFor(() => expect(service.update).toHaveBeenCalled());
        expect(service.update.mock.calls[0][1]).toMatchObject({ expectedUpdatedAt: '2026-12-19T08:00:00Z' });
    });

    it('is blocked by unsaved changes and restores nothing', async () => {
        renderForm(article());
        fireEvent.change(screen.getByLabelText(text.title), { target: { value: 'Ny tittel' } });
        await openRestore();
        expect(await screen.findByRole('dialog')).toHaveTextContent(versions.blocked);
        expect(versionService.restore).not.toHaveBeenCalled();
        expect(screen.getByLabelText(text.title)).toHaveValue('Ny tittel');
    });
});
