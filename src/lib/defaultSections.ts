import { Section } from '@/types/content';
import { COMPANY } from '@/lib/company';
import type { Locale } from '@/i18n/config';

const NO: Section[] = [
    {
        id: 'default-hero',
        type: 'hero',
        visible: true,
        heading: COMPANY.name,
        subheading: 'Lokal bygging og installasjon av stasjonære PC-er.',
        primaryLabel: 'Be om tilbud',
        primaryHref: '#contact',
        secondaryLabel: 'Se datamaskiner',
        secondaryHref: '/builds',
        backgroundImageId: null,
    },
    {
        id: 'default-feed-available',
        type: 'feed',
        visible: true,
        heading: 'Tilgjengelige datamaskiner',
        limit: 6,
        availability: 'available',
    },
    {
        id: 'default-feed-sold',
        type: 'feed',
        visible: true,
        heading: 'Solgte datamaskiner',
        limit: 6,
        availability: 'sold',
    },
    {
        id: 'default-cta',
        type: 'cta',
        visible: true,
        heading: 'Klar for en ny maskin?',
        text: 'Fortell hva den skal brukes til, så får du et forslag med pris.',
        primaryLabel: 'Be om tilbud',
        primaryHref: '#contact',
    },
    {
        id: 'default-contact',
        type: 'contact',
        visible: true,
        heading: 'Be om tilbud',
        text: '',
    },
];

const EN: Section[] = [
    {
        id: 'default-hero',
        type: 'hero',
        visible: true,
        heading: COMPANY.name,
        subheading: 'Custom desktop PCs, built and installed locally.',
        primaryLabel: 'Ask for a quote',
        primaryHref: '#contact',
        secondaryLabel: 'See computers',
        secondaryHref: '/builds',
        backgroundImageId: null,
    },
    {
        id: 'default-feed-available',
        type: 'feed',
        visible: true,
        heading: 'Available computers',
        limit: 6,
        availability: 'available',
    },
    {
        id: 'default-feed-sold',
        type: 'feed',
        visible: true,
        heading: 'Sold computers',
        limit: 6,
        availability: 'sold',
    },
    {
        id: 'default-cta',
        type: 'cta',
        visible: true,
        heading: 'Ready for a new machine?',
        text: 'Tell us what it is for, and you will get a suggestion with a price.',
        primaryLabel: 'Ask for a quote',
        primaryHref: '#contact',
    },
    {
        id: 'default-contact',
        type: 'contact',
        visible: true,
        heading: 'Ask for a quote',
        text: '',
    },
];

export function defaultSections(locale: Locale): Section[] {
    return locale === 'en' ? EN : NO;
}

/**
 * The about page until the admin saves one. The text repeats what the site already says. The bio
 * starts hidden, since it is a note to the owner until they write it and add a photo.
 */
function about(t: {
    title: string;
    intro: string;
    bioHeading: string;
    bio: string;
    whyHeading: string;
    why: string[];
    faqHeading: string;
    ctaHeading: string;
    ctaText: string;
    quote: string;
}): Section[] {
    return [
        { id: 'default-about-intro', type: 'text', visible: true, heading: t.title, body: t.intro },
        { id: 'default-about-bio', type: 'image', visible: false, imageId: null, alt: '', caption: '', layout: 'left', heading: t.bioHeading, text: t.bio },
        { id: 'default-about-why', type: 'feature', visible: true, heading: t.whyHeading, text: '', bullets: t.why },
        { id: 'default-about-faq', type: 'faq', visible: true, heading: t.faqHeading, text: '', itemIds: [] },
        { id: 'default-about-cta', type: 'cta', visible: true, heading: t.ctaHeading, text: t.ctaText, primaryLabel: t.quote, primaryHref: '#contact' },
        { id: 'default-about-contact', type: 'contact', visible: true, heading: t.quote, text: '' },
    ];
}

const ABOUT_NO = about({
    title: 'Om oss',
    intro: `${COMPANY.name} bygger og installerer stasjonære PC-er. Hver maskin er montert, testet og satt opp av oss, klar til bruk med en gang.`,
    bioHeading: 'Hvem står bak',
    bio: 'Skriv noen linjer om deg selv her. Fortell hvem du er, og hvorfor du bygger datamaskiner. Last opp et bilde av deg, skriv teksten og slå på seksjonen.',
    whyHeading: 'Derfor velger kunder oss',
    why: [
        'Lokal bygging og installasjon av stasjonære PC-er',
        'Hver maskin er montert, testet og satt opp av oss',
        'Delelisten viser om hver del er ny, brukt eller B-vare',
        'Du får et forslag med pris ut fra hva maskinen skal brukes til',
    ],
    faqHeading: 'Spørsmål og svar',
    ctaHeading: 'Klar for en ny maskin?',
    ctaText: 'Fortell hva den skal brukes til, så får du et forslag med pris.',
    quote: 'Be om tilbud',
});

const ABOUT_EN = about({
    title: 'About us',
    intro: `${COMPANY.name} builds and installs desktop PCs. Every machine is assembled, tested and set up by us, ready to use from day one.`,
    bioHeading: 'Who is behind it',
    bio: 'Write a few lines about yourself here. Say who you are and why you build computers. Upload a photo of yourself, write the text and turn the section on.',
    whyHeading: 'Why customers choose us',
    why: [
        'Desktop PCs built and installed locally',
        'Every machine is assembled, tested and set up by us',
        'The parts list shows whether each part is new, used or B-vare',
        'You get a suggestion with a price, based on what the machine is for',
    ],
    faqHeading: 'Questions',
    ctaHeading: 'Ready for a new machine?',
    ctaText: 'Tell us what it is for, and you will get a suggestion with a price.',
    quote: 'Ask for a quote',
});

export function defaultAboutSections(locale: Locale): Section[] {
    return locale === 'en' ? ABOUT_EN : ABOUT_NO;
}
