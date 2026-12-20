import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { request } from '@sjolystinnovation/app-kit/api';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import AdminSuggestionsPage from '@/app/[locale]/(protected)/admin/suggestions/page';
import AdminLayout from '@/app/[locale]/(protected)/admin/layout';
import AdminOverview from '@/app/[locale]/(protected)/admin/page';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { formatDateTime } from '@/lib/format';
import type { BuildAdmin } from '@/services/buildService';
import { APPROVE_FALLBACK, SUGGESTION_GONE, type BuildSuggestion } from '@/services/buildSuggestionService';

const dict = getDictionary('no');
const text = dict.admin.suggestions;

const service = vi.hoisted(() => ({ list: vi.fn(), count: vi.fn(), get: vi.fn(), approve: vi.fn(), reject: vi.fn() }));
const shell = vi.hoisted(() => ({ tabs: [] as { href: string; label: string }[] }));
vi.mock('@/services/buildSuggestionService', async importOriginal => ({ ...(await importOriginal<object>()), default: service }));
vi.mock('@/services/enquiryService', () => ({ default: { count: async () => 0 } }));
vi.mock('@/services/adminService', () => ({ default: { getStats: async () => ({}) } }));
vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('@sjolystinnovation/app-kit/admin', async importOriginal => ({
    ...(await importOriginal<object>()),
    AdminShell: ({ tabs }: { tabs: { href: string; label: string }[] }) => {
        shell.tabs = tabs;
        return null;
    },
}));

const suggestion = (overrides: Partial<BuildSuggestion> = {}): BuildSuggestion => ({
    id: 1,
    buildId: 7,
    buildTitle: 'Gaming-PC med RTX 3070',
    buildSlug: 'gaming-pc',
    clientName: 'Claude',
    reason: 'Tilsvarende maskiner selges for rundt 13 500 kr.',
    status: 'pending',
    createdAt: '2026-12-20T13:32:00Z',
    baseUpdatedAt: '2026-12-01T10:00:00Z',
    decidedAt: null,
    outdatedReason: null,
    ...overrides,
});

const build = (overrides: Partial<BuildAdmin> = {}): BuildAdmin => ({
    id: 7,
    slug: 'gaming-pc',
    category: 'gaming',
    availability: 'Available',
    buildClass: null,
    priceNok: 14990,
    builtOn: null,
    soldOn: null,
    coverImageId: null,
    finnUrl: null,
    published: true,
    sortOrder: 0,
    translations: [{ locale: 'no', title: 'Gaming-PC med RTX 3070', summary: null, description: null }],
    components: [],
    imageIds: [],
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    conditions: [],
    allPartsHaveCondition: true,
    ...overrides,
});

/** The Error that `request` throws for this API answer. */
const refused = (status: number, data: object) =>
    request(
        () => Promise.reject(Object.assign(new Error(`Request failed with status code ${status}`), { isAxiosError: true, response: { status, data } })),
        'Failed',
    ).catch((e: unknown) => e);

const view = (locale: 'no' | 'en' = 'no') => render(<DictionaryProvider locale={locale}><AdminSuggestionsPage /></DictionaryProvider>);

describe('the Forslag page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(service).forEach(fn => fn.mockReset());
        service.list.mockImplementation(async (status?: string) => status === 'pending' ? [suggestion()] : [suggestion({
            id: 2,
            buildTitle: 'Gaming-PC med RTX 2060',
            status: 'outdated',
            reason: 'Prisen er satt ned med 1 000 kr.',
            outdatedReason: 'changed',
        }), suggestion({ id: 3, status: 'approved', buildTitle: 'Kontor-PC' })]);
        service.count.mockResolvedValue(1);
        service.get.mockResolvedValue({ suggestion: suggestion(), current: build(), proposed: build({ priceNok: 13490 }) });
    });

    it('lists the waiting suggestions with the app, the time, the reason and the changes', async () => {
        view();
        expect(await screen.findByText('13 490 kr')).toBeInTheDocument();
        const card = screen.getByRole('article', { name: 'Gaming-PC med RTX 3070' });
        expect(within(card).getByText(`Claude · ${formatDateTime('2026-12-20T13:32:00Z', 'no')}`)).toBeInTheDocument();
        expect(within(card).getByText(text.status.pending)).toBeInTheDocument();
        expect(card).toHaveTextContent(`${text.reason} Tilsvarende maskiner selges for rundt 13 500 kr.`);
        expect(within(card).getByRole('button', { name: text.approve })).toBeInTheDocument();
        expect(within(card).getByRole('button', { name: text.reject })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Venter (1)' })).toHaveAttribute('aria-pressed', 'true');
        expect(service.list).toHaveBeenCalledWith('pending');
    });

    it('leaves the title to the admin shell and shows the lead text', async () => {
        view();
        await screen.findByText('13 490 kr');
        expect(screen.queryByRole('heading', { name: text.title })).not.toBeInTheDocument();
        expect(screen.getByText(text.lead)).toBeInTheDocument();
    });

    it('asks to try again when the computer was saved at the same moment, and keeps the card', async () => {
        service.approve.mockRejectedValue(await refused(409, { code: 'suggestionBusy', message: 'Datamaskinen ble lagret samtidig. Prøv igjen.' }));
        view();
        await screen.findByText('13 490 kr');
        const card = screen.getByRole('article', { name: 'Gaming-PC med RTX 3070' });

        fireEvent.click(within(card).getByRole('button', { name: text.approve }));

        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.approveFailed));
        expect(screen.queryByText('Datamaskinen ble lagret samtidig. Prøv igjen.')).not.toBeInTheDocument();
        expect(within(card).getByRole('button', { name: text.approve })).toBeEnabled();
        expect(within(card).getByRole('button', { name: text.reject })).toBeEnabled();
        expect(service.list).toHaveBeenCalledTimes(1);
    });

    it('shows an outdated suggestion with its reason and without Godkjenn', async () => {
        view();
        await screen.findByText('13 490 kr');
        fireEvent.click(screen.getByRole('button', { name: text.tabDecided }));

        const card = await screen.findByRole('article', { name: 'Gaming-PC med RTX 2060' });
        expect(within(card).getByText(text.status.outdated)).toBeInTheDocument();
        expect(card).toHaveTextContent('Datamaskinen er endret etter at forslaget ble laget. Be Claude om å lage et nytt forslag.');
        expect(within(card).queryByRole('button')).not.toBeInTheDocument();
        expect(within(screen.getByRole('article', { name: 'Kontor-PC' })).getByText(text.status.approved)).toBeInTheDocument();
        expect(screen.queryByRole('article', { name: 'Gaming-PC med RTX 3070' })).not.toBeInTheDocument();
    });

    it('approves, then reloads the list and the count', async () => {
        service.approve.mockResolvedValue(suggestion({ status: 'approved' }));
        view();
        await screen.findByText('13 490 kr');
        service.list.mockResolvedValue([]);
        service.count.mockResolvedValue(0);

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        await waitFor(() => expect(service.approve).toHaveBeenCalledWith(1));
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
        expect(toastSpies.success).toHaveBeenCalledWith(text.approved);
        expect(service.count).toHaveBeenCalledTimes(2);
        expect(screen.getByRole('button', { name: 'Venter (0)' })).toBeInTheDocument();
    });

    it('shows an outdated reason it does not know as it is, and translates the known ones', async () => {
        service.list.mockImplementation(async (status?: string) => status === 'pending' ? [] : [
            suggestion({ id: 2, status: 'outdated', buildTitle: 'A', outdatedReason: 'Noe annet skjedde.' }),
            suggestion({ id: 4, status: 'outdated', buildTitle: 'B', outdatedReason: 'held' }),
        ]);
        view('en');
        await screen.findByText('No suggestions are waiting.');
        fireEvent.click(screen.getByRole('button', { name: 'Handled' }));
        expect(await screen.findByRole('article', { name: 'A' })).toHaveTextContent('Noe annet skjedde. Ask Claude to make a new suggestion.');
        expect(screen.getByRole('article', { name: 'B' })).toHaveTextContent('The computer is in an active checkout. Ask Claude to make a new suggestion.');
    });

    it('keeps the buttons off after a decision until the list has reloaded', async () => {
        service.approve.mockResolvedValue(suggestion({ status: 'approved' }));
        view();
        await screen.findByText('13 490 kr');
        let finish: (list: BuildSuggestion[]) => void = () => {};
        service.list.mockReturnValue(new Promise(resolve => { finish = resolve; }));

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        await waitFor(() => expect(service.list).toHaveBeenCalledTimes(2));
        expect(screen.getByRole('button', { name: text.approve })).toBeDisabled();
        expect(screen.getByRole('button', { name: text.reject })).toBeDisabled();

        finish([]);
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
        expect(service.approve).toHaveBeenCalledTimes(1);
    });

    it('turns the buttons back on when the card is still there after the reload', async () => {
        service.approve.mockRejectedValue(await refused(409, { code: 'suggestionDecided', message: 'Forslaget er allerede behandlet.' }));
        view();
        await screen.findByText('13 490 kr');
        let finish: (list: BuildSuggestion[]) => void = () => {};
        service.list.mockReturnValue(new Promise(resolve => { finish = resolve; }));

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        await waitFor(() => expect(service.list).toHaveBeenCalledTimes(2));
        expect(screen.getByRole('button', { name: text.approve })).toBeDisabled();

        finish([suggestion()]);
        await waitFor(() => expect(screen.getByRole('button', { name: text.approve })).toBeEnabled());
        expect(screen.getByRole('button', { name: text.reject })).toBeEnabled();
    });

    it('turns the buttons back on after a failure', async () => {
        service.approve.mockRejectedValue(new Error(APPROVE_FALLBACK));
        view();
        await screen.findByText('13 490 kr');
        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(text.approveFailed));
        expect(screen.getByRole('button', { name: text.approve })).toBeEnabled();
    });

    it('rejects, then reloads', async () => {
        service.reject.mockResolvedValue(suggestion({ status: 'rejected' }));
        view();
        await screen.findByText('13 490 kr');
        service.list.mockResolvedValue([]);

        fireEvent.click(screen.getByRole('button', { name: text.reject }));
        await waitFor(() => expect(service.reject).toHaveBeenCalledWith(1));
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
        expect(toastSpies.success).toHaveBeenCalledWith(text.rejected);
        expect(service.approve).not.toHaveBeenCalled();
    });

    it('shows why an approval was refused as outdated, and reloads', async () => {
        service.approve.mockRejectedValue(await refused(409, { code: 'suggestionOutdated', message: 'changed' }));
        view();
        await screen.findByText('13 490 kr');
        service.list.mockResolvedValue([]);
        service.get.mockResolvedValue({
            suggestion: suggestion({ status: 'outdated', outdatedReason: 'held' }),
            current: build(),
            proposed: build(),
        });

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        const alert = await screen.findByText(/ble ikke godkjent/);
        expect(alert).toHaveTextContent('Forslaget til «Gaming-PC med RTX 3070» ble ikke godkjent. Datamaskinen er i en aktiv betaling. Be Claude om å lage et nytt forslag.');
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
        expect(service.count).toHaveBeenCalledTimes(2);
    });

    it('says when another decision came first, and reloads', async () => {
        service.approve.mockRejectedValue(await refused(409, { code: 'suggestionDecided', message: 'Forslaget er allerede behandlet.' }));
        view();
        await screen.findByText('13 490 kr');
        service.list.mockResolvedValue([]);

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        expect(await screen.findByText(text.decided)).toBeInTheDocument();
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
    });

    it('shows the validation errors and keeps the suggestion waiting', async () => {
        service.approve.mockRejectedValue(await refused(400, {
            errors: { 'Components[0].ComponentConditionId': ['Velg en tilstand for delen.'], Translations: ['Tittelen mangler.'] },
        }));
        view();
        await screen.findByText('13 490 kr');

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        const card = screen.getByRole('article', { name: 'Gaming-PC med RTX 3070' });
        expect(await within(card).findByText('Velg en tilstand for delen.')).toBeInTheDocument();
        expect(within(card).getByText('Tittelen mangler.')).toBeInTheDocument();
        expect(within(card).getByText(text.invalid.replace('{client}', 'Claude'))).toBeInTheDocument();
        expect(within(card).getByRole('button', { name: text.approve })).toBeInTheDocument();
        expect(service.list).toHaveBeenCalledTimes(1);
    });

    it('shows the reason the API gives for a refusal without field errors, and keeps the suggestion waiting', async () => {
        service.approve.mockRejectedValue(await refused(400, { detail: 'That build class does not exist.' }));
        view();
        await screen.findByText('13 490 kr');

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        const card = screen.getByRole('article', { name: 'Gaming-PC med RTX 3070' });
        expect(await within(card).findByText('That build class does not exist.')).toBeInTheDocument();
        expect(within(card).getByRole('button', { name: text.approve })).toBeEnabled();
        expect(toastSpies.error).not.toHaveBeenCalled();
        expect(service.list).toHaveBeenCalledTimes(1);
    });

    it('reloads the list when the suggestion or its computer is gone', async () => {
        service.approve.mockRejectedValue(new Error(SUGGESTION_GONE));
        view();
        await screen.findByText('13 490 kr');
        service.list.mockResolvedValue([]);

        fireEvent.click(screen.getByRole('button', { name: text.approve }));
        expect(await screen.findByText(text.noPending)).toBeInTheDocument();
        expect(service.list).toHaveBeenCalledTimes(2);
        expect(toastSpies.error).not.toHaveBeenCalled();
    });

    it('has a Forslag tab and an overview card with the number waiting', async () => {
        render(<DictionaryProvider locale="no"><AdminLayout><div /></AdminLayout></DictionaryProvider>);
        expect(shell.tabs).toContainEqual({ href: '/no/admin/suggestions', label: text.title });

        service.count.mockResolvedValue(2);
        render(<DictionaryProvider locale="no"><AdminOverview /></DictionaryProvider>);
        const link = screen.getByRole('link', { name: new RegExp(`^${text.title}`) });
        expect(link).toHaveAttribute('href', '/no/admin/suggestions');
        expect(within(link).getByText(text.card)).toBeInTheDocument();
        expect(await within(link).findByText('2 venter')).toBeInTheDocument();
    });

    it('renders in English', async () => {
        view('en');
        expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Waiting (1)' })).toBeInTheDocument();
    });
});
