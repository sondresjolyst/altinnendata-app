"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useConsent } from '@sjolystinnovation/app-kit/consent';
import { TextInput, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { zodFieldErrors } from '@sjolystinnovation/app-kit/validation';
import { contactSchema, issueMessage, ContactInput } from '@/lib/validation';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { useSendContact } from '@/lib/useSendContact';
import { mailtoHref, telHref } from '@/lib/contactLinks';
import type { CompanyInfo } from '@/lib/companyInfo';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { LOCALES } from '@/i18n/config';

const empty: ContactInput = { name: '', email: '', phone: '', useCase: '', budgetNok: null, referralSource: null, buildSlug: '', message: '' };

const ICON = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

const ChatIcon = () => <svg {...ICON} strokeWidth={2} className="h-5 w-5"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>;
const CloseIcon = () => <svg {...ICON} strokeWidth={2.4} className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg>;
const CheckIcon = () => <svg {...ICON} strokeWidth={2.6} className="h-6 w-6"><path d="M20 6 9 17l-5-5" /></svg>;
const PhoneIcon = () => (
    <svg {...ICON} strokeWidth={2} className="h-[18px] w-[18px]">
        <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z" />
    </svg>
);
const MailIcon = () => (
    <svg {...ICON} strokeWidth={2} className="h-[18px] w-[18px]">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 6-10 7L2 6" />
    </svg>
);

const LINE = 'flex items-center gap-3 px-3 py-2.5 text-gray-900';

/** One row of the box, a link when the value has a usable href, otherwise text. */
function ContactLine({ href, icon, label, value }: { href: string | null; icon: ReactNode; label: string; value: string }) {
    const content = (
        <>
            <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-primary/10 text-primary">{icon}</span>
            <span className="flex min-w-0 flex-col">
                <small className="text-xs text-gray-600">{label}</small>
                <b className="text-sm font-semibold [overflow-wrap:anywhere]">{value}</b>
            </span>
        </>
    );
    return href ? <a href={href} className={`${LINE} hover:bg-gray-50`}>{content}</a> : <div className={LINE}>{content}</div>;
}

const HIDDEN_PAGES = ['contact', 'admin', 'login', 'reset-password'];

/** True on the contact page, the admin and the login pages, and anything under them, in every locale. Whole segments only. */
export function hiddenOnPath(pathname: string): boolean {
    const [locale, page] = pathname.split('/').filter(Boolean);
    return (LOCALES as readonly string[]).includes(locale ?? '') && HIDDEN_PAGES.includes(page ?? '');
}

/**
 * The floating contact box: phone, email and a short message form. It stays away from the contact page and the
 * admin, and from the cookie banner, which sits in the same corner. consentBanner is true when the banner can show.
 */
export default function ContactWidget({ company, consentBanner }: { company: CompanyInfo; consentBanner: boolean }) {
    const { dict } = useDictionary();
    const text = dict.contactWidget;
    const pathname = usePathname();
    const { ready, record, reopened } = useConsent(CONSENT_OPTIONS);
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState<ContactInput>(empty);
    const [errors, setErrors] = useState<Partial<Record<keyof ContactInput, string>>>({});
    const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
    const { submitting, send } = useSendContact({ toastOnSuccess: false });
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const panelId = useId();
    const titleId = useId();
    const messageId = useId();

    const close = () => {
        // A send in flight would land its thanks in a closed box, so the box stays open until it is done.
        if (submitting) return;
        setOpen(false);
        setErrors({});
        // A sent box starts over. A draft that was not sent stays for the next open.
        if (sent) setSent(null);
    };

    // Focus goes to the first field on open, to «Lukk» once sent, and back to the button on close. It runs after
    // render, since the button is invisible until the box has closed and a hidden button takes no focus.
    const wasOpen = useRef(false);
    useEffect(() => {
        if (open) (panelRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panelRef.current)?.focus();
        else if (wasOpen.current) buttonRef.current?.focus();
        wasOpen.current = open;
    }, [open, sent]);

    // A failed send disabled the submit button, which drops focus. Once it is enabled again, focus goes back to it.
    const submitRef = useRef<HTMLButtonElement>(null);
    const [failures, setFailures] = useState(0);
    useEffect(() => {
        if (failures) submitRef.current?.focus();
    }, [failures]);

    // No dependency list, so the listener always calls the current close and sees the current sent state.
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    });

    // The same rule as the banner. Before ready the choice is unknown, so the box waits and never flashes over it.
    const bannerUp = consentBanner && (!ready || record === null || reopened);
    const away = hiddenOnPath(pathname) || bannerUp;
    // The box closes like close() when it gets hidden, so it does not come back open. The draft stays.
    if (away && open) {
        setOpen(false);
        setErrors({});
        setSent(null);
    }

    const update = (field: keyof ContactInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [field]: e.target.value }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsed = contactSchema.safeParse(form);
        if (!parsed.success) {
            setErrors(zodFieldErrors(parsed.error, { message: (issue) => issueMessage(issue, dict) }));
            return;
        }
        setErrors({});
        if (await send(parsed.data)) {
            setSent({ name: parsed.data.name, email: parsed.data.email });
            setForm(empty);
        } else {
            setFailures(n => n + 1);
        }
    };

    if (away) return null;

    return (
        <>
            {/* Room under the footer, so its last line can scroll clear of the button. Same white as the footer. */}
            <div aria-hidden="true" data-testid="contact-widget-spacer" className="h-[calc(5rem+env(safe-area-inset-bottom,0px))] bg-white" />
            {open && <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-gray-900/20 sm:hidden" />}
            <button
                ref={buttonRef}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => {
                    // A send that finished while the box was hidden may have left its thanks behind.
                    setSent(null);
                    setOpen(true);
                }}
                className={`fixed z-40 right-[calc(16px+env(safe-area-inset-right,0px))] bottom-[calc(16px+env(safe-area-inset-bottom,0px))] flex items-center gap-2 rounded-full bg-primary py-3 pl-3.5 pr-[18px] text-sm font-semibold text-primary-foreground shadow-lg hover:brightness-95 transition ${open ? 'invisible' : ''}`}
            >
                <ChatIcon />
                {text.open}
            </button>
            {open && (
                <div
                    ref={panelRef}
                    id={panelId}
                    role="dialog"
                    aria-labelledby={titleId}
                    tabIndex={-1}
                    className="fixed z-50 outline-none left-[calc(10px+env(safe-area-inset-left,0px))] right-[calc(10px+env(safe-area-inset-right,0px))] bottom-[calc(10px+env(safe-area-inset-bottom,0px))] max-h-[calc(100dvh-20px)] overflow-y-auto rounded-2xl bg-white shadow-2xl sm:left-auto sm:right-[calc(16px+env(safe-area-inset-right,0px))] sm:bottom-[calc(16px+env(safe-area-inset-bottom,0px))] sm:w-[360px]"
                >
                    <div className="flex items-center gap-2.5 bg-primary py-3 pl-4 pr-3 text-primary-foreground">
                        <h2 id={titleId} className="flex-1 text-[15px] font-bold">{text.title}</h2>
                        <button type="button" onClick={close} aria-label={text.close} className="grid h-7 w-7 place-items-center rounded-lg bg-white/15 hover:bg-white/25">
                            <CloseIcon />
                        </button>
                    </div>
                    {sent ? (
                        <div className="flex flex-col items-center gap-2.5 px-[18px] pt-[22px] pb-5 text-center">
                            <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"><CheckIcon /></span>
                            <h3 className="text-[17px] font-bold text-gray-900">{fillTemplate(text.thanksTitle, { name: sent.name })}</h3>
                            <p className="text-sm text-gray-600">{fillTemplate(text.thanksBody, { email: sent.email })}</p>
                            <button type="button" data-autofocus onClick={close} className="rounded-lg border border-gray-300 px-3.5 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50">
                                {text.close}
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3 px-4 pt-3.5 pb-4">
                            <p className="text-sm text-gray-900">{text.intro}</p>
                            {(company.phone || company.email) && (
                                <div className="flex flex-col divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200">
                                    {company.phone && <ContactLine href={telHref(company.phone)} icon={<PhoneIcon />} label={dict.contact.callUs} value={company.phone} />}
                                    {company.email && <ContactLine href={mailtoHref(company.email)} icon={<MailIcon />} label={dict.contact.emailUs} value={company.email} />}
                                </div>
                            )}
                            <div className="flex items-center gap-2.5 text-xs text-gray-600 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">
                                {text.or}
                            </div>
                            <form onSubmit={handleSubmit} noValidate>
                                {/* Disables every field while sending, so a double click sends one message. */}
                                <fieldset disabled={submitting} className="min-w-0 space-y-3">
                                    <div className="grid grid-cols-2 gap-2">
                                        <TextInput label={dict.contact.name} name="name" autoComplete="name" value={form.name} onChange={update('name')} error={errors.name} required />
                                        <TextInput label={dict.contact.email} name="email" type="email" autoComplete="email" value={form.email} onChange={update('email')} error={errors.email} required />
                                    </div>
                                    <div>
                                        <label htmlFor={messageId} className="block text-sm font-medium text-gray-700 mb-1">
                                            {dict.contact.message}
                                            <span className="text-red-600"> *</span>
                                        </label>
                                        <textarea
                                            id={messageId}
                                            name="message"
                                            rows={3}
                                            aria-required
                                            aria-invalid={errors.message ? true : undefined}
                                            aria-describedby={errors.message ? `${messageId}-error` : undefined}
                                            value={form.message}
                                            onChange={update('message')}
                                            className={`w-full rounded-lg border px-3 py-2 text-base sm:text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary ${errors.message ? 'border-red-400' : 'border-gray-300'}`}
                                        />
                                        {errors.message && <p id={`${messageId}-error`} className="mt-1 text-xs text-red-600">{errors.message}</p>}
                                    </div>
                                    <button ref={submitRef} type="submit" className="w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:brightness-95 disabled:opacity-60 transition">
                                        {submitting ? dict.contact.sending : text.send}
                                    </button>
                                    <p className="text-xs text-gray-600">{text.footnote}</p>
                                </fieldset>
                            </form>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
