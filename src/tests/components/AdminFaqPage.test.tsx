import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import AdminFaqPage from '@/app/[locale]/(protected)/admin/faq/page';
import AdminOverview from '@/app/[locale]/(protected)/admin/page';
import AdminLayout from '@/app/[locale]/(protected)/admin/layout';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { FaqItemAdmin } from '@/services/faqService';

const dict = getDictionary('no');
const text = dict.admin.faq;

const faq = vi.hoisted(() => ({ listAll: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), reorder: vi.fn() }));
const admin = vi.hoisted(() => ({ getStats: vi.fn() }));
const shell = vi.hoisted(() => ({ tabs: [] as { href: string; label: string }[] }));

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('@/services/faqService', async importOriginal => ({ ...(await importOriginal<object>()), default: faq }));
vi.mock('@/services/adminService', () => ({ default: admin }));
vi.mock('@/services/enquiryService', () => ({ default: { count: async () => 0 } }));
vi.mock('@sjolystinnovation/app-kit/admin', async importOriginal => ({
    ...(await importOriginal<object>()),
    AdminShell: ({ tabs }: { tabs: { href: string; label: string }[] }) => {
        shell.tabs = tabs;
        return null;
    },
}));

const entry = (id: number, question: string, overrides: Partial<FaqItemAdmin> = {}): FaqItemAdmin => ({
    id,
    anchor: `q-${id}`,
    sortOrder: id,
    isPublished: true,
    createdAt: '2026-12-18T10:00:00Z',
    updatedAt: '2026-12-18T10:00:00Z',
    translations: [{ locale: 'no', question, answer: 'Svar' }],
    ...overrides,
});

const withLocale = (node: React.ReactNode) => <DictionaryProvider locale="no">{node}</DictionaryProvider>;
const questions = () => screen.getAllByRole('listitem').map(li => li.querySelector('p')?.textContent);

describe('the admin FAQ page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(faq).forEach(fn => fn.mockReset());
        admin.getStats.mockReset();
        faq.listAll.mockResolvedValue([entry(2, 'Andre', { sortOrder: 1 }), entry(1, 'Første', { sortOrder: 0, isPublished: false })]);
    });

    it('lists the questions in order, with the anchor, and marks the drafts', async () => {
        render(withLocale(<AdminFaqPage />));
        await screen.findByText('Første');

        expect(questions()).toEqual(['Første', 'Andre']);
        const draft = screen.getByText('Første').closest('li')!;
        expect(within(draft).getByText(dict.admin.draftTag)).toBeInTheDocument();
        expect(within(draft).getByText('/faq#q-1')).toBeInTheDocument();
        expect(within(screen.getByText('Andre').closest('li')!).queryByText(dict.admin.draftTag)).not.toBeInTheDocument();
    });

    it('moves a question down and sends the new order', async () => {
        faq.reorder.mockResolvedValue(undefined);
        render(withLocale(<AdminFaqPage />));
        const first = (await screen.findByText('Første')).closest('li')!;

        expect(within(first).getByRole('button', { name: text.moveUp })).toBeDisabled();
        fireEvent.click(within(first).getByRole('button', { name: text.moveDown }));

        expect(questions()).toEqual(['Andre', 'Første']);
        await waitFor(() => expect(faq.reorder).toHaveBeenCalledWith([2, 1]));
    });

    it('fetches the list again when the move fails', async () => {
        faq.reorder.mockRejectedValue(new Error('offline'));
        render(withLocale(<AdminFaqPage />));
        const last = (await screen.findByText('Andre')).closest('li')!;
        expect(within(last).getByRole('button', { name: text.moveDown })).toBeDisabled();
        fireEvent.click(within(last).getByRole('button', { name: text.moveUp }));

        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.orderFailed));
        await waitFor(() => expect(questions()).toEqual(['Første', 'Andre']));
        expect(faq.listAll).toHaveBeenCalledTimes(2);
    });

    it('opens a question for editing in a dialog', async () => {
        render(withLocale(<AdminFaqPage />));
        const row = (await screen.findByText('Andre')).closest('li')!;
        fireEvent.click(within(row).getByRole('button', { name: dict.common.edit }));

        const dialog = screen.getByRole('dialog', { name: text.editItem });
        expect(within(dialog).getByLabelText(text.question)).toHaveValue('Andre');
        expect(within(dialog).getByLabelText(text.anchor)).toHaveValue('q-2');
    });

    it('opens an empty dialog for a new question', async () => {
        render(withLocale(<AdminFaqPage />));
        fireEvent.click(await screen.findByRole('button', { name: text.newItem }));

        expect(within(screen.getByRole('dialog', { name: text.newItem })).getByLabelText(text.question)).toHaveValue('');
    });

    it('says so when there are no questions', async () => {
        faq.listAll.mockResolvedValue([]);
        render(withLocale(<AdminFaqPage />));
        expect(await screen.findByText(text.noItems)).toBeInTheDocument();
    });

    it('has a tab after the articles', () => {
        render(withLocale(<AdminLayout>{null}</AdminLayout>));
        const labels = shell.tabs.map(tab => tab.label);
        expect(labels.indexOf(text.title)).toBe(labels.indexOf(dict.admin.articles) + 1);
        expect(shell.tabs.find(tab => tab.label === text.title)?.href).toBe('/no/admin/faq');
    });

    it('has a card on the overview with the number of questions', async () => {
        admin.getStats.mockResolvedValue({ articles: 4, faq: 3 });
        render(withLocale(<AdminOverview />));
        const link = screen.getByRole('link', { name: new RegExp(text.title) });
        expect(link).toHaveAttribute('href', '/no/admin/faq');
        expect(within(link).getByText(text.card)).toBeInTheDocument();
        expect(await within(link).findByText(dict.admin.articlesForm.cardCount.replace('{n}', '3'))).toBeInTheDocument();
    });
});

describe('the admin FAQ page opened from the recent changes page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(faq).forEach(fn => fn.mockReset());
    });

    it('opens the edit view of the item named in the address', async () => {
        window.history.pushState({}, '', '/no/admin/faq?edit=2');
        faq.listAll.mockResolvedValue([entry(1, 'Første'), entry(2, 'Andre')]);
        try {
            render(withLocale(<AdminFaqPage />));
            expect(await screen.findByLabelText(text.question)).toHaveValue('Andre');
        } finally {
            window.history.pushState({}, '', '/');
        }
    });
});
