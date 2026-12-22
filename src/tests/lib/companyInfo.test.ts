import { describe, it, expect } from 'vitest';
import { afterEach, vi } from 'vitest';
import { formatOrgNumber, getCompanyInfo, CompanyInfo } from '@/lib/companyInfo';
import { COMPANY } from '@/lib/company';

const base: CompanyInfo = {
    name: 'Altinnendata',
    legalName: 'Altinnendata',
    orgNumber: '999 888 777',
    vatRegistered: true,
    address: 'Mårvegen 21a, 4347 Lye',
    streetAddress: 'Mårvegen 21a',
    postalCode: '4347',
    addressLocality: 'Lye',
    addressRegion: 'Rogaland',
    email: 'havard@altinnendata.no',
    phone: '+47 473 88 759',
};

describe('formatOrgNumber', () => {
    it('appends MVA when VAT-registered', () => {
        expect(formatOrgNumber(base)).toBe('999 888 777 MVA');
    });

    it('omits MVA when not VAT-registered', () => {
        expect(formatOrgNumber({ ...base, vatRegistered: false })).toBe('999 888 777');
    });

    it('returns nothing while the business has no org number', () => {
        expect(formatOrgNumber({ ...base, orgNumber: '', vatRegistered: false })).toBe('');
    });
});

describe('getCompanyInfo', () => {
    afterEach(() => vi.restoreAllMocks());

    const respond = (body: unknown) =>
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }),
        );

    it('tags the read so a settings save purges it, and reads live for the checkout', async () => {
        const fetch = respond({});

        await getCompanyInfo();
        expect(fetch.mock.calls[0][1]).toMatchObject({ next: { tags: ['company'] } });

        await getCompanyInfo({ live: true });
        expect(fetch.mock.calls[1][1]).toEqual({ next: { revalidate: 0 } });
    });

    it('passes the structured address parts through', async () => {
        respond({ streetAddress: 'Mårvegen 21a', postalCode: '4347', addressLocality: 'Lye', addressRegion: 'Rogaland' });

        const info = await getCompanyInfo();
        expect(info.streetAddress).toBe('Mårvegen 21a');
        expect(info.postalCode).toBe('4347');
        expect(info.addressRegion).toBe('Rogaland');
    });

    it('leaves the parts empty against an API that does not send them', async () => {
        // An API that sends no address parts.
        respond({ name: 'Altinnendata', address: 'Mårvegen 21a, 4347 Lye' });

        const info = await getCompanyInfo();
        expect(info.address).toBe('Mårvegen 21a, 4347 Lye');
        expect(info.streetAddress).toBe('');
        expect(info.postalCode).toBe('');
    });

    it('takes the email and phone from the API over the built-in ones, and the built-in ones for blanks', async () => {
        respond({ email: 'post@example.no', phone: '' });

        const info = await getCompanyInfo();
        expect(info.email).toBe('post@example.no');
        expect(info.phone).toBe(COMPANY.phone);
    });

    it('falls back to the built-in details when the API is unreachable', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

        const info = await getCompanyInfo();
        expect(info.name).toBe(COMPANY.name);
        expect(info.address).toBe(COMPANY.address);
        expect(info.streetAddress).toBe('');
    });
});
