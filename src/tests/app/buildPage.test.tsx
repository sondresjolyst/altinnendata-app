import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import BuildPage from '@/app/[locale]/builds/[slug]/page';
import { publicGet, publicGetOptional } from '@/lib/publicApi';
import { getCompanyInfo, type CompanyInfo } from '@/lib/companyInfo';
import type { BuildComponent, BuildDetail } from '@/services/buildService';
import { BUILD_PAGE_READ } from '@/lib/publicBuild';
import { checkBuildPages } from '@/lib/buildPagesCheck';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));
vi.mock('@/lib/companyInfo', () => ({ getCompanyInfo: vi.fn() }));
vi.mock('@/lib/buildPagesCheck', () => ({ checkBuildPages: vi.fn() }));
vi.mock('@/components/shop/BuyButton', () => ({
    default: ({ mode, hasDelivery }: { mode: string | undefined; hasDelivery: boolean }) => <span data-testid="buy-button">{`${String(mode)} ${hasDelivery}`}</span>,
}));

const component = (id: number, overrides: Partial<BuildComponent>): BuildComponent => ({
    id,
    componentPartId: null,
    translations: [],
    componentCategoryId: null,
    categoryKey: null,
    categoryName: 'Grafikkort',
    manufacturerName: null,
    name: 'RTX 3070',
    details: null,
    condition: null,
    sortOrder: id,
    ...overrides,
});

const build = (components: BuildComponent[]): BuildDetail => ({
    conditions: [...new Map(components.flatMap(c => (c.condition ? [[c.condition.id, c.condition] as const] : []))).values()],
    id: 1,
    slug: 'gaming-pc',
    category: null,
    availability: 'Available',
    buildClass: null,
    priceNok: null,
    builtOn: null,
    soldOn: null,
    coverImageId: null,
    published: true,
    sortOrder: 0,
    locale: 'no',
    title: 'Gaming PC',
    summary: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    allPartsHaveCondition: true,
    finnUrl: null,
    description: null,
    imageIds: [],
    components,
    availableLocales: ['no'],
});

async function renderPage(components: BuildComponent[]) {
    vi.mocked(publicGet).mockResolvedValue(build(components));
    render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));
    return screen.getAllByRole('row').map(row =>
        [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map(cell => cell.textContent));
}

beforeEach(() => {
    vi.mocked(publicGet).mockReset();
    vi.mocked(publicGetOptional).mockReset();
    vi.mocked(publicGetOptional).mockResolvedValue(null);
    vi.mocked(getCompanyInfo).mockReset().mockResolvedValue({ vatRegistered: false } as CompanyInfo);
});

describe('build page price', () => {
    const renderPriced = async (availability: BuildDetail['availability'] = 'Available') => {
        vi.mocked(publicGet).mockResolvedValue({ ...build([]), priceNok: 9990, availability });
        render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));
    };

    it('says the price includes VAT when the business is VAT registered', async () => {
        vi.mocked(getCompanyInfo).mockResolvedValue({ vatRegistered: true } as CompanyInfo);
        await renderPriced();

        expect(screen.getByText('inkl. mva')).toBeInTheDocument();
    });

    it('shows the price alone for a sold build, which was sold before VAT registration', async () => {
        vi.mocked(getCompanyInfo).mockResolvedValue({ vatRegistered: true } as CompanyInfo);
        await renderPriced('Sold');

        expect(screen.getByText(/9\s?990/)).toBeInTheDocument();
        expect(screen.queryByText('inkl. mva')).not.toBeInTheDocument();
    });

    it('shows the price alone when the business is not VAT registered', async () => {
        await renderPriced();

        expect(screen.getByText(/9\s?990/)).toBeInTheDocument();
        expect(screen.queryByText('inkl. mva')).not.toBeInTheDocument();
    });
});

describe('build page spec table', () => {
    it('shows the condition beside the category', async () => {
        const rows = await renderPage([
            component(1, { name: 'RTX 3070', condition: { id: 1, key: 'brukt', name: 'brukt' }, details: '8 GB' }),
            component(2, { categoryName: 'Prosessor', name: 'Ryzen 5 5600X' }),
        ]);

        expect(rows).toEqual([
            ['Grafikkort (brukt)', 'RTX 3070 — 8 GB'],
            ['Prosessor', 'Ryzen 5 5600X'],
        ]);
    });
});

describe('build page buy button', () => {
    it('keeps the contact link first and hands the shop mode to the buy button', async () => {
        vi.mocked(publicGet).mockResolvedValue(build([]));
        vi.mocked(publicGetOptional).mockResolvedValue({
            buyButton: 'Everyone',
            delivery: [{ method: 'Pickup', priceNok: 0, label: 'Henting', description: null, maxDistanceKm: null }],
        });
        render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));

        const contact = screen.getByRole('link', { name: 'Ta kontakt om maskinen' });
        expect(contact).toHaveAttribute('href', '/no/contact?build=gaming-pc');
        expect(screen.getByTestId('buy-button')).toHaveTextContent('Everyone true');
        expect(screen.getByTestId('buy-button').parentElement).toBe(contact.parentElement);
        expect(contact.compareDocumentPosition(screen.getByTestId('buy-button')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(publicGetOptional).toHaveBeenCalledWith('/shop/config?locale=no', { tags: ['shop'] });
    });

    it('tells the buy button when no delivery option is offered', async () => {
        vi.mocked(publicGet).mockResolvedValue(build([]));
        vi.mocked(publicGetOptional).mockResolvedValue({ buyButton: 'Everyone', delivery: [] });
        render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));

        expect(screen.getByTestId('buy-button')).toHaveTextContent('Everyone false');
    });

    it('passes no mode when the config cannot be fetched', async () => {
        vi.mocked(publicGet).mockResolvedValue(build([]));
        render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));

        expect(screen.getByTestId('buy-button')).toHaveTextContent('undefined false');
    });

    it('shows no summary of the conditions, since each part shows its own', async () => {
        vi.mocked(publicGet).mockResolvedValue({ ...build([]), conditions: [{ id: 2, key: 'ny', name: 'Ny' }, { id: 1, key: 'brukt', name: 'Brukt' }] });
        render(await BuildPage({ params: Promise.resolve({ locale: 'no', slug: 'gaming-pc' }) }));

        expect(screen.queryByText('Tilstand:')).not.toBeInTheDocument();
    });
});

describe('build page FAQ link', () => {
    const nestenNy = { id: 1, anchor: 'nesten-ny', question: 'Q', answer: 'A' };

    /** Answers the FAQ by locale and anything else, such as the shop config, with null. */
    const mockFaq = (faq: unknown[] | Error | null) =>
        vi.mocked(publicGetOptional).mockImplementation(async (path: string) => {
            if (!path.startsWith('/faq?')) return null;
            if (faq instanceof Error) throw faq;
            return faq;
        });

    const renderTitled = async (title: string, locale = 'no') => {
        vi.mocked(publicGet).mockResolvedValue({ ...build([]), title });
        render(await BuildPage({ params: Promise.resolve({ locale, slug: 'gaming-pc' }) }));
    };

    it.each(['Nesten Ny Gaming PC', 'Gaming PC (nesten ny)', 'NestenNy RTX 3070', 'Nesten-Ny Gaming PC'])('links %s to the FAQ answer', async title => {
        mockFaq([nestenNy]);
        await renderTitled(title);

        expect(screen.getByRole('link', { name: 'Hva betyr «Nesten Ny»?' })).toHaveAttribute('href', '/no/faq#nesten-ny');
        expect(publicGetOptional).toHaveBeenCalledWith('/faq?locale=no', { tags: ['faq'] });
    });

    it('links in English on the English page', async () => {
        mockFaq([nestenNy]);
        await renderTitled('Nesten Ny Gaming PC', 'en');

        expect(screen.getByRole('link', { name: 'What does "Nesten Ny" mean?' })).toHaveAttribute('href', '/en/faq#nesten-ny');
        expect(publicGetOptional).toHaveBeenCalledWith('/faq?locale=en', { tags: ['faq'] });
    });

    it.each(['Gaming PC', 'Ny Gaming PC', 'Nesten helt ny PC'])('shows no link for %s', async title => {
        mockFaq([nestenNy]);
        await renderTitled(title);

        expect(screen.queryByRole('link', { name: /Nesten Ny/ })).not.toBeInTheDocument();
    });

    it('shows no link when the FAQ has no published nesten-ny item in that language', async () => {
        mockFaq([{ ...nestenNy, anchor: 'garanti' }]);
        await renderTitled('Nesten Ny Gaming PC');

        expect(screen.queryByRole('link', { name: /Nesten Ny/ })).not.toBeInTheDocument();
    });

    it('shows no link and still renders the page when the FAQ cannot be fetched', async () => {
        mockFaq(new Error('offline'));
        await renderTitled('Nesten Ny Gaming PC');

        expect(screen.getByRole('heading', { level: 1, name: 'Nesten Ny Gaming PC' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Nesten Ny/ })).not.toBeInTheDocument();
    });

    it('shows no link when the FAQ request answers with nothing', async () => {
        mockFaq(null);
        await renderTitled('Nesten Ny Gaming PC');

        expect(screen.queryByRole('link', { name: /Nesten Ny/ })).not.toBeInTheDocument();
    });
});

describe('build page sale info', () => {
    const option = (method: string, priceNok: number) => ({ method, priceNok, label: method, description: null, maxDistanceKm: null });

    const renderWith = async (availability: BuildDetail['availability'], locale = 'no') => {
        vi.mocked(publicGet).mockResolvedValue({ ...build([]), priceNok: 9990, availability });
        render(await BuildPage({ params: Promise.resolve({ locale, slug: 'gaming-pc' }) }));
    };

    const renderWithDelivery = async (delivery: ReturnType<typeof option>[] | null) => {
        vi.mocked(publicGetOptional).mockImplementation(async (path: string) =>
            path.startsWith('/shop/config') && delivery ? { buyButton: 'Everyone', delivery } : null);
        await renderWith('Available');
    };

    it.each([
        ['no', '14 dagers angrerett', 'Les vilkårene', '/no/terms'],
        ['en', '14-day right of withdrawal', 'Read the terms', '/en/terms'],
    ])('shows consumer rights with a link to the %s terms on a build for sale', async (locale, row, name, href) => {
        await renderWith('Available', locale);

        expect(screen.getByText(row)).toBeInTheDocument();
        expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    });

    it.each(['Reserved', 'Sold'] as const)('leaves it out on a %s build, which cannot be bought', async availability => {
        await renderWith(availability);

        expect(screen.queryByText('14 dagers angrerett')).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Les vilkårene' })).not.toBeInTheDocument();
    });

    it('promises free shipping and pickup when the shop offers both for free', async () => {
        await renderWithDelivery([option('Shipping', 0), option('Pickup', 0), option('HomeDelivery', 500)]);

        expect(screen.getByText('Gratis sending eller henting på Lye')).toBeInTheDocument();
    });

    it.each([
        ['shipping has a price', [option('Shipping', 199), option('Pickup', 0)]],
        ['the shop does not ship', [option('Pickup', 0), option('HomeDelivery', 0)]],
        ['there is no pickup', [option('Shipping', 0)]],
        ['the config cannot be fetched', null],
    ])('makes no free delivery promise when %s', async (_, delivery) => {
        await renderWithDelivery(delivery);

        expect(screen.queryByText('Gratis sending eller henting på Lye')).not.toBeInTheDocument();
        expect(screen.getByText('14 dagers angrerett')).toBeInTheDocument();
    });
});

describe('build page cache', () => {
    it('reads the build with the options the stale check compares against', async () => {
        await renderPage([component(1, {})]);

        expect(publicGet).toHaveBeenCalledWith('/builds/gaming-pc?locale=no', BUILD_PAGE_READ);
        expect(BUILD_PAGE_READ).toEqual({ tags: ['builds'] });
    });

    it('asks for the stale check for its build once', async () => {
        vi.mocked(checkBuildPages).mockReset();
        await renderPage([component(1, {})]);

        expect(checkBuildPages).toHaveBeenCalledTimes(1);
        expect(checkBuildPages).toHaveBeenCalledWith('gaming-pc');
    });
});
