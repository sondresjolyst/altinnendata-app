import { mergeCompanyInfo, type CompanyInfo } from '@sjolystinnovation/app-kit/company';
import { publicGetOptional } from '@/lib/publicApi';
import { COMPANY } from '@/lib/company';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';

export { formatOrgNumber, type CompanyInfo } from '@sjolystinnovation/app-kit/company';

/**
 * The API's company details, with the built-in ones for any field it leaves blank or cannot give.
 * `live` reads past the data cache, for the checkout, where the VAT shown must match what the API charges.
 */
export async function getCompanyInfo({ live = false }: { live?: boolean } = {}): Promise<CompanyInfo> {
    const options = live ? { revalidate: 0 } : { tags: [REVALIDATE_TARGETS.company] };
    return mergeCompanyInfo(await publicGetOptional<CompanyInfo>('/company', options), COMPANY);
}
