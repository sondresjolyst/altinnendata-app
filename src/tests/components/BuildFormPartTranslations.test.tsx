import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BuildForm from '@/app/[locale]/(protected)/admin/builds/BuildForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { BuildAdmin, BuildComponent } from '@/services/buildService';
import type { CategoryTree } from '@/services/componentService';
import { makeSession, resetTestMocks, setSession } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/buildClassService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentConditionService', () => ({ default: { list: async () => [] } }));

const tree: CategoryTree[] = [{
    id: 1, key: 'cpu', name: 'Prosessor', sortOrder: 0,
    parts: [{
        id: 10, categoryId: 1, categoryKey: 'cpu', manufacturerId: null, manufacturerName: 'AMD', name: 'Ryzen 5 5600X',
        details: '6 kjerner', translations: [{ locale: 'en', name: null, details: '6 cores' }],
    }],
}];
vi.mock('@/services/componentService', () => ({ default: { getTree: async () => tree } }));

const translateFields = vi.fn();
const translateTexts = vi.fn();
vi.mock('@/services/translationService', () => ({
    default: {
        translate: (...args: unknown[]) => translateFields(...args),
        translateTexts: (...args: unknown[]) => translateTexts(...args),
    },
}));

const updateBuild = vi.fn();
vi.mock('@/services/buildService', async () => {
    const actual = await vi.importActual<typeof import('@/services/buildService')>('@/services/buildService');
    return { ...actual, default: { ...actual.default, update: (...args: unknown[]) => updateBuild(...args) } };
});

const line = (overrides: Partial<BuildComponent>): BuildComponent => ({
    id: 1, componentPartId: null, componentCategoryId: null, categoryKey: null, categoryName: null, manufacturerName: null,
    name: '', details: null, condition: null, sortOrder: 0, translations: [], ...overrides,
});

const build = (components: BuildComponent[]): BuildAdmin => ({
    id: 7, slug: 'pc', category: null, availability: 'Available', buildClass: null, priceNok: null, builtOn: null, soldOn: null,
    coverImageId: null, finnUrl: null, published: false, sortOrder: 0,
    translations: [{ locale: 'no', title: 'Gaming-PC', summary: null, description: null }],
    components, imageIds: [], createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    conditions: [], allPartsHaveCondition: false,
});

const renderForm = (value: BuildAdmin) =>
    render(
        <DictionaryProvider locale="no">
            <BuildForm build={value} onSaved={vi.fn()} onCancel={vi.fn()} />
        </DictionaryProvider>,
    );

const savedComponents = () => updateBuild.mock.calls[0][1].components;

describe('the parts list in each language', () => {
    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: 'u1', name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        translateFields.mockReset().mockResolvedValue({ title: 'Gaming PC', summary: null, description: null });
        translateTexts.mockReset().mockImplementation(async (texts: string[]) => texts.map(t => `EN ${t}`));
        updateBuild.mockReset().mockResolvedValue({});
    });

    it('edits the English text of a free-text line on the English tab and keeps the Norwegian', async () => {
        renderForm(build([line({ name: 'Vannkjøling', details: 'Med RGB' })]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: /^English/ }));
        const name = screen.getByPlaceholderText('Vannkjøling');
        await user.type(name, 'Water cooling');
        await user.click(screen.getByRole('button', { name: dict.common.save }));

        await waitFor(() => expect(updateBuild).toHaveBeenCalled());
        expect(savedComponents()[0]).toMatchObject({
            name: 'Vannkjøling',
            details: 'Med RGB',
            translations: [{ locale: 'en', name: 'Water cooling', details: null }],
        });
    });

    it('translates free-text lines and leaves catalog lines to the catalog', async () => {
        renderForm(build([
            line({ id: 1, name: 'Vannkjøling', details: 'Med RGB', sortOrder: 0 }),
            line({ id: 2, componentPartId: 10, componentCategoryId: 1, name: 'AMD Ryzen 5 5600X', details: null, sortOrder: 1 }),
        ]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: dict.admin.translate }));
        await waitFor(() => expect(translateTexts).toHaveBeenCalledTimes(1));
        expect(translateTexts).toHaveBeenCalledWith(['Vannkjøling', 'Med RGB'], 'no', 'en', expect.any(AbortSignal));

        await user.click(screen.getByRole('button', { name: dict.common.save }));
        await waitFor(() => expect(updateBuild).toHaveBeenCalled());
        expect(savedComponents()[0].translations).toEqual([{ locale: 'en', name: 'EN Vannkjøling', details: 'EN Med RGB' }]);
        expect(savedComponents()[1].translations).toEqual([]);
    });

    it('translates details written on a catalog line only while English has none', async () => {
        renderForm(build([
            line({ id: 1, componentPartId: 10, componentCategoryId: 1, details: 'Testet', sortOrder: 0 }),
            line({
                id: 2, componentPartId: 10, componentCategoryId: 1, details: 'Uten eske', sortOrder: 1,
                translations: [{ locale: 'en', name: null, details: 'Without box' }],
            }),
        ]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: dict.admin.translate }));
        await waitFor(() => expect(translateTexts).toHaveBeenCalledTimes(1));
        expect(translateTexts).toHaveBeenCalledWith(['Testet'], 'no', 'en', expect.any(AbortSignal));

        await user.click(screen.getByRole('button', { name: dict.common.save }));
        await waitFor(() => expect(updateBuild).toHaveBeenCalled());
        expect(savedComponents()[0].translations).toEqual([{ locale: 'en', name: null, details: 'EN Testet' }]);
        expect(savedComponents()[1].translations).toEqual([{ locale: 'en', name: null, details: 'Without box' }]);
    });

    it("shows the catalog part's English details as the hint on the English tab", async () => {
        renderForm(build([line({ componentPartId: 10, componentCategoryId: 1 })]));
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: /^English/ }));

        expect(await screen.findByPlaceholderText('6 cores')).toBeInTheDocument();
    });
});
