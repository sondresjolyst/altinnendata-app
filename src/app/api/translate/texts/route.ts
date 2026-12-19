import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { z } from 'zod';
import { ADMIN_ROLE } from '@/lib/roles';
import { LOCALES } from '@/i18n/config';
import { translateTexts, TranslationUnavailableError } from '@/lib/translation';

const MAX_TEXTS = 40;
const MAX_TEXT_LENGTH = 20000;

const bodySchema = z.object({
    from: z.enum(LOCALES),
    to: z.enum(LOCALES),
    texts: z.array(z.string().max(MAX_TEXT_LENGTH)).max(MAX_TEXTS),
});

export async function POST(req: NextRequest) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    const roles = (token?.user as { roles?: string[] } | undefined)?.roles ?? [];
    if (!roles.includes(ADMIN_ROLE)) {
        return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ message: 'Unknown request' }, { status: 400 });
    }

    const { from, to, texts } = parsed.data;
    if (from === to) return NextResponse.json({ texts });

    try {
        return NextResponse.json({ texts: await translateTexts(texts, from, to) });
    } catch (error) {
        return NextResponse.json(
            { message: error instanceof Error ? error.message : 'Translation failed' },
            { status: error instanceof TranslationUnavailableError ? 503 : 502 },
        );
    }
}
