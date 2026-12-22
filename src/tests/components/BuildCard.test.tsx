import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BuildCard from '@/components/BuildCard';
import { BuildSummary } from '@/services/buildService';

const base: BuildSummary = {
    id: 1,
    slug: 'gaming-pc-4070',
    category: 'gaming',
    availability: 'Available',
    priceNok: 18990,
    builtOn: '2026-05-01',
    soldOn: null,
    buildClass: null,
    coverImageId: null,
    published: true,
    sortOrder: 0,
    locale: 'no',
    title: 'Gaming-PC 4070',
    summary: 'Rask maskin for spill',
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
    conditions: [],
    allPartsHaveCondition: true,
};

describe('BuildCard', () => {
    it('links to the build in the current locale', () => {
        render(<BuildCard build={base} locale="en" />);
        expect(screen.getByRole('link')).toHaveAttribute('href', '/en/builds/gaming-pc-4070');
    });

    it('says the price includes VAT only when told the business is VAT registered', () => {
        const { unmount } = render(<BuildCard build={base} locale="en" vatIncluded />);
        expect(screen.getByText('incl. VAT')).toBeInTheDocument();
        unmount();

        render(<BuildCard build={base} locale="en" />);
        expect(screen.queryByText('incl. VAT')).not.toBeInTheDocument();
    });

    it('says the price includes VAT for a reserved build but not for a sold one', () => {
        const { unmount } = render(<BuildCard build={{ ...base, availability: 'Reserved' }} locale="en" vatIncluded />);
        expect(screen.getByText('incl. VAT')).toBeInTheDocument();
        unmount();

        render(<BuildCard build={{ ...base, availability: 'Sold' }} locale="en" vatIncluded />);
        expect(screen.queryByText('incl. VAT')).not.toBeInTheDocument();
    });

    it('shows the availability in the visitor language', () => {
        render(<BuildCard build={{ ...base, availability: 'Sold' }} locale="no" />);
        expect(screen.getByText('Solgt')).toBeInTheDocument();
    });

    it('marks unpublished builds as drafts', () => {
        render(<BuildCard build={{ ...base, published: false }} locale="no" />);
        expect(screen.getByText('Utkast')).toBeInTheDocument();
    });

    it('omits the price when the build has none', () => {
        render(<BuildCard build={{ ...base, priceNok: null }} locale="no" />);
        expect(screen.queryByText(/kr/)).not.toBeInTheDocument();
    });

    it('shows no condition line, the build page lists the condition of each part', () => {
        const conditions = [{ id: 1, key: 'used', name: 'Brukt' }, { id: 2, key: 'new', name: 'Ny' }];
        render(<BuildCard build={{ ...base, conditions }} locale="no" />);
        expect(screen.queryByText(/Tilstand/)).not.toBeInTheDocument();
    });
});
