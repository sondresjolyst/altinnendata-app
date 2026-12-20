import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminComponentsPage from '@/app/[locale]/(protected)/admin/components/page';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { CategoryTree, ComponentCategory } from '@/services/componentService';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');

vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());

const category: ComponentCategory = { id: 1, key: 'case', name: 'Kabinett', sortOrder: 0, translations: [{ locale: 'no', name: 'Kabinett' }] };
const tree: CategoryTree[] = [{
    id: 1, key: 'case', name: 'Kabinett', sortOrder: 0,
    parts: [{
        id: 10, categoryId: 1, categoryKey: 'case', manufacturerId: null, manufacturerName: null, name: 'Pop Air, svart',
        details: 'Med glassvegg', translations: [{ locale: 'en', name: null, details: 'With a glass side panel' }],
    }],
}];

const updatePart = vi.fn();
vi.mock('@/services/componentService', () => ({
    default: {
        getTree: async () => tree,
        listCategories: async () => [category],
        listManufacturers: async () => [],
        updatePart: (...args: unknown[]) => updatePart(...args),
    },
}));

const translateTexts = vi.fn();
vi.mock('@/services/translationService', () => ({
    default: { translateTexts: (...args: unknown[]) => translateTexts(...args) },
}));

const renderPage = () =>
    render(
        <DictionaryProvider locale="no">
            <AdminComponentsPage />
        </DictionaryProvider>,
    );

const startEditing = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText('Pop Air, svart');
    const editButtons = screen.getAllByTitle(dict.common.edit);
    await user.click(editButtons[editButtons.length - 1]);
};

describe('editing a catalog part in each language', () => {
    beforeEach(() => {
        resetTestMocks();
        updatePart.mockReset().mockResolvedValue({});
        translateTexts.mockReset().mockImplementation(async (texts: string[]) => texts.map(t => (t ? `EN ${t}` : '')));
    });

    it('edits the English name and keeps the English details', async () => {
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: /^English/ })[0]);
        expect(screen.getByDisplayValue('With a glass side panel')).toBeInTheDocument();
        await user.type(screen.getByPlaceholderText('Pop Air, svart'), 'Pop Air, black');
        await user.click(screen.getByRole('button', { name: dict.common.save }));

        await waitFor(() => expect(updatePart).toHaveBeenCalled());
        expect(updatePart).toHaveBeenCalledWith(10, expect.objectContaining({
            name: 'Pop Air, svart',
            details: 'Med glassvegg',
            translations: [{ locale: 'en', name: 'Pop Air, black', details: 'With a glass side panel' }],
        }));
    });

    it('fills English from Norwegian with the translate button', async () => {
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        const translateButtons = screen.getAllByRole('button', { name: dict.admin.translate });
        await user.click(translateButtons[0]);
        await waitFor(() => expect(translateTexts).toHaveBeenCalledWith(['Pop Air, svart', 'Med glassvegg'], 'no', 'en', expect.any(AbortSignal)));

        await user.click(screen.getByRole('button', { name: dict.common.save }));
        await waitFor(() => expect(updatePart).toHaveBeenCalled());
        expect(updatePart.mock.calls[0][1].translations).toEqual([
            { locale: 'en', name: 'EN Pop Air, svart', details: 'EN Med glassvegg' },
        ]);
    });
});
