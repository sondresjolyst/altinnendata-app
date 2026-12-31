"use client";

import { useState } from 'react';
import { TextInput } from '@sjolystinnovation/app-kit/ui';
import { zodFieldErrors } from '@sjolystinnovation/app-kit/validation';
import { contactSchema, issueMessage, budgetRanges, referralSources, ContactInput } from '@/lib/validation';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { useSendContact } from '@/lib/useSendContact';

export default function ContactForm({ build }: { build?: { slug: string; title: string } | null }) {
    const { dict } = useDictionary();

    const empty: ContactInput = {
        name: '',
        email: '',
        phone: '',
        useCase: '',
        budgetNok: null,
        referralSource: null,
        buildSlug: build?.slug ?? '',
        message: '',
    };

    const [form, setForm] = useState<ContactInput>(empty);
    const [errors, setErrors] = useState<Partial<Record<keyof ContactInput, string>>>({});
    const { submitting, send } = useSendContact();

    const update = (field: keyof ContactInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [field]: e.target.value }));

    const updateBudget = (e: React.ChangeEvent<HTMLSelectElement>) =>
        setForm(f => ({ ...f, budgetNok: e.target.value === '' ? null : (e.target.value as ContactInput['budgetNok']) }));

    const updateReferralSource = (e: React.ChangeEvent<HTMLSelectElement>) =>
        setForm(f => ({ ...f, referralSource: e.target.value === '' ? null : (e.target.value as ContactInput['referralSource']) }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsed = contactSchema.safeParse(form);
        if (!parsed.success) {
            setErrors(zodFieldErrors(parsed.error, { message: (issue) => issueMessage(issue, dict) }));
            return;
        }
        setErrors({});
        if (await send(parsed.data)) setForm(empty);
    };

    return (
        <form onSubmit={handleSubmit}>
            {/* Disables every field while sending, so nothing changes under a request in flight. */}
            <fieldset disabled={submitting} className="min-w-0 space-y-4">
                {build && (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
                        <span className="block text-sm font-medium text-gray-700">{dict.contact.build}</span>
                        <span className="text-sm text-gray-900">{build.title}</span>
                    </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                    <TextInput label={dict.contact.name} name="name" autoComplete="name" value={form.name} onChange={update('name')} error={errors.name} placeholder={dict.contact.namePlaceholder} required />
                    <TextInput label={dict.contact.email} name="email" type="email" autoComplete="email" value={form.email} onChange={update('email')} error={errors.email} placeholder={dict.contact.emailPlaceholder} required />
                    <TextInput label={dict.contact.phone} name="phone" type="tel" autoComplete="tel" value={form.phone ?? ''} onChange={update('phone')} error={errors.phone} />
                    {!build && (
                        <>
                            <TextInput
                                label={dict.contact.useCase}
                                name="useCase"
                                value={form.useCase ?? ''}
                                onChange={update('useCase')}
                                error={errors.useCase}
                                placeholder={dict.contact.useCasePlaceholder}
                            />
                            <div>
                                <label htmlFor="budgetNok" className="block text-sm font-medium text-gray-700 mb-1">
                                    {dict.contact.budget}
                                </label>
                                <select
                                    id="budgetNok"
                                    name="budgetNok"
                                    value={form.budgetNok ?? ''}
                                    onChange={updateBudget}
                                    aria-invalid={errors.budgetNok ? true : undefined}
                                    aria-describedby={errors.budgetNok ? 'budgetNok-error' : undefined}
                                    className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary ${errors.budgetNok ? 'border-red-400' : 'border-gray-300'}`}
                                >
                                    <option value="">{dict.contact.budgetPlaceholder}</option>
                                    {budgetRanges.map(range => (
                                        <option key={range} value={range}>
                                            {dict.contact.budgetRanges[range]}
                                        </option>
                                    ))}
                                </select>
                                {errors.budgetNok && <p id="budgetNok-error" className="mt-1 text-xs text-red-600">{errors.budgetNok}</p>}
                            </div>
                        </>
                    )}
                    <div>
                        <label htmlFor="referralSource" className="block text-sm font-medium text-gray-700 mb-1">
                            {dict.contact.referralSource}
                        </label>
                        <select
                            id="referralSource"
                            name="referralSource"
                            value={form.referralSource ?? ''}
                            onChange={updateReferralSource}
                            aria-invalid={errors.referralSource ? true : undefined}
                            aria-describedby={errors.referralSource ? 'referralSource-error' : undefined}
                            className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary ${errors.referralSource ? 'border-red-400' : 'border-gray-300'}`}
                        >
                            <option value="">{dict.contact.referralSourcePlaceholder}</option>
                            {referralSources.map(source => (
                                <option key={source} value={source}>
                                    {dict.contact.referralSources[source]}
                                </option>
                            ))}
                        </select>
                        {errors.referralSource && <p id="referralSource-error" className="mt-1 text-xs text-red-600">{errors.referralSource}</p>}
                    </div>
                </div>
                <div>
                    <label htmlFor="message" className="block text-sm font-medium text-gray-700 mb-1">
                        {dict.contact.message}
                        <span className="text-red-600"> *</span>
                    </label>
                    <textarea
                        id="message"
                        name="message"
                        rows={5}
                        aria-required
                        aria-invalid={errors.message ? true : undefined}
                        aria-describedby={errors.message ? 'message-error' : undefined}
                        value={form.message}
                        placeholder={dict.contact.messagePlaceholder}
                        onChange={update('message')}
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary ${errors.message ? 'border-red-400' : 'border-gray-300'}`}
                    />
                    {errors.message && <p id="message-error" className="mt-1 text-xs text-red-600">{errors.message}</p>}
                </div>
                <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2.5 hover:brightness-95 disabled:opacity-60 transition"
                >
                    {submitting ? dict.contact.sending : dict.contact.send}
                </button>
            </fieldset>
        </form>
    );
}
