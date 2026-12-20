import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import Navbar from '@/app/[locale]/navbar';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/no', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@sjolystinnovation/app-kit/branding', () => ({ useBranding: () => ({ logoUrl: null }) }));
vi.mock('@/components/LocaleSwitcher', () => ({ default: () => null }));

describe('Navbar', () => {
    it.each([
        ['no', 'Om oss'],
        ['en', 'About us'],
    ] as const)('links to the about page (%s)', (locale, label) => {
        render(
            <DictionaryProvider locale={locale}>
                <Navbar />
            </DictionaryProvider>,
        );

        const nav = within(screen.getByRole('navigation'));
        expect(nav.getByRole('link', { name: label })).toHaveAttribute('href', `/${locale}/about`);
    });
});
