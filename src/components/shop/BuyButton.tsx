"use client";

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { ADMIN_ROLE } from '@/lib/roles';
import { canBuy, isBuyable, lacksConditions } from '@/lib/shop';
import type { BuildDetail } from '@/services/buildService';
import type { BuyButtonMode } from '@/services/shopService';

interface BuyButtonProps {
    build: BuildDetail;
    mode: BuyButtonMode | undefined;
    /** Whether the shop offers at least one delivery option. Without one the checkout cannot be completed. */
    hasDelivery: boolean;
    locale: Locale;
}

const BUTTON = 'rounded-lg border font-semibold px-6 py-3 transition';

/**
 * The link to the checkout page. It shows when the build can be sold and the shop is open to this visitor.
 * A reserved or sold build, or one with a part without a condition, keeps the button in its place, disabled, with a note under
 * the button row, so the page does not move.
 * A build that can never be bought, without a price or unpublished, shows nothing.
 */
export default function BuyButton({ build, mode, hasDelivery, locale }: BuyButtonProps) {
    const { data: session } = useSession();
    const roles = session?.user?.roles ?? [];

    if (!hasDelivery || !canBuy(mode, roles) || !build.published || build.priceNok == null) return null;

    const text = getDictionary(locale).shop;

    if (isBuyable(build)) {
        return (
            <Link href={localeHref(locale, `/builds/${build.slug}/buy`)} className={`${BUTTON} border-primary bg-primary text-primary-foreground hover:brightness-95`}>
                {text.buy}
            </Link>
        );
    }

    // Visitors get a neutral reason. Only an admin can add the missing conditions, so only an admin is told about them.
    const conditionsNote = roles.includes(ADMIN_ROLE) ? text.missingConditionsAdmin : text.missingConditions;
    const note = lacksConditions(build) ? conditionsNote : build.availability === 'Reserved' ? text.reserved : text.sold;

    return (
        <>
            <button type="button" disabled className={`${BUTTON} border-dashed border-gray-200 bg-gray-100 text-gray-600 cursor-not-allowed`}>
                {text.buy}
            </button>
            {/* order-last with a full basis puts the note on its own line under the row of buttons. */}
            <p className="order-last basis-full text-sm text-gray-700">{note}</p>
        </>
    );
}
