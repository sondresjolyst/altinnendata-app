import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { POST } from '@/app/api/translate/texts/route';
import { translateTexts, TranslationUnavailableError } from '@/lib/translation';

vi.mock('next-auth/jwt', () => ({ getToken: vi.fn() }));
vi.mock('@/lib/translation', async importOriginal => ({
    ...(await importOriginal<typeof import('@/lib/translation')>()),
    translateTexts: vi.fn(),
}));

const call = (body: unknown) =>
    POST(new NextRequest('http://localhost/api/translate/texts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    }));

const asAdmin = () => vi.mocked(getToken).mockResolvedValue({ user: { roles: ['Admin'] } } as never);

describe('the translate texts route', () => {
    beforeEach(() => {
        vi.mocked(getToken).mockReset();
        vi.mocked(translateTexts).mockReset();
    });

    it('answers 403 without the admin role', async () => {
        vi.mocked(getToken).mockResolvedValue({ user: { roles: ['User'] } } as never);

        const res = await call({ from: 'no', to: 'en', texts: ['hei'] });

        expect(res.status).toBe(403);
        expect(translateTexts).not.toHaveBeenCalled();
    });

    it('answers 400 for 41 texts, a text over 20000 characters or an unknown locale', async () => {
        asAdmin();

        expect((await call({ from: 'no', to: 'en', texts: Array.from({ length: 41 }, () => 'hei') })).status).toBe(400);
        expect((await call({ from: 'no', to: 'en', texts: ['x'.repeat(20001)] })).status).toBe(400);
        expect((await call({ from: 'no', to: 'de', texts: ['hei'] })).status).toBe(400);
        expect(translateTexts).not.toHaveBeenCalled();
    });

    it('answers 200 with the translated texts', async () => {
        asAdmin();
        vi.mocked(translateTexts).mockResolvedValue(['hello', 'world']);

        const res = await call({ from: 'no', to: 'en', texts: ['hei', 'verden'] });

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ texts: ['hello', 'world'] });
        expect(translateTexts).toHaveBeenCalledWith(['hei', 'verden'], 'no', 'en');
    });

    it('answers 503 when LibreTranslate is not set and 502 when it fails', async () => {
        asAdmin();
        vi.mocked(translateTexts).mockRejectedValueOnce(new TranslationUnavailableError('LIBRETRANSLATE_URL is not set'));
        expect((await call({ from: 'no', to: 'en', texts: ['hei'] })).status).toBe(503);

        vi.mocked(translateTexts).mockRejectedValueOnce(new Error('busy'));
        const res = await call({ from: 'no', to: 'en', texts: ['hei'] });
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ message: 'busy' });
    });
});
