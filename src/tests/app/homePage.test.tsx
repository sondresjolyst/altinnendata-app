import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import Home from '@/app/[locale]/page';
import { publicGet, publicGetOptional } from '@/lib/publicApi';
import type { Section } from '@/types/content';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));

const sections = [
    { id: 'i1', type: 'image', visible: true, imageId: 'photo', alt: 'Verkstedet', caption: '', layout: 'standard', text: '' },
] as Section[];

describe('front page', () => {
    it('still shows an image section when its size cannot be fetched', async () => {
        vi.mocked(publicGet).mockResolvedValue(sections);
        vi.mocked(publicGetOptional).mockResolvedValue(null);
        render(await Home({ params: Promise.resolve({ locale: 'no' }) }));

        expect(screen.getByRole('img', { name: 'Verkstedet' })).not.toHaveAttribute('width');
    });
});
