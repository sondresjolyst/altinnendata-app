"use client";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { ArrowDownTrayIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiErrorCode, apiFieldErrors } from '@sjolystinnovation/app-kit/api';
import { Alert, fillTemplate, TextArea, TextInput, Toggle } from '@sjolystinnovation/app-kit/ui';
import BuildService, { Availability, BuildAdmin, BuildInput, BuildTranslation } from '@/services/buildService';
import BuildClassService, { BuildClass } from '@/services/buildClassService';
import ComponentConditionService, { ComponentCondition } from '@/services/componentConditionService';
import ComponentService, { CategoryTree } from '@/services/componentService';
import FinnService from '@/services/finnService';
import { contentImagePath } from '@sjolystinnovation/app-kit/ui';
import ImageService from '@/services/imageService';
import TranslationService, { TranslatableFields } from '@/services/translationService';
import { ImagePicker } from '@sjolystinnovation/app-kit/sections';
import { sectionImages, sectionsEditorStrings } from '@/components/SectionsEditor';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import VersionHistory from '@/components/admin/VersionHistory';
import BuildSuggestionService, { type BuildSuggestion } from '@/services/buildSuggestionService';

import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, localeHref, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { useFormDraft } from '@sjolystinnovation/app-kit/forms';
import { sessionConfig } from '@/lib/session';
import { EMPTY_PART_TEXT, type PartText, type PartTexts, toPartTexts, toPartTranslations } from '@/lib/partText';
import { TranslateButton, TranslateStatus, useTranslator, type TranslateRun } from '@/components/admin/TranslateButton';

const AVAILABILITIES: Availability[] = ['Available', 'Reserved', 'Sold'];

const AVAILABILITY_KEYS = { Available: 'available', Reserved: 'reserved', Sold: 'sold' } as const;

const CATEGORIES = ['gaming', 'office', 'streaming', 'workstation'] as const;

interface PartLine {
    componentPartId: number | null;
    componentCategoryId: number | null;
    componentConditionId: number | null;
    name: string;
    details: string;
    /** The line's name and details in the other locales. Missing in a draft saved before they existed. */
    translations?: PartTexts;
}

/** The line's own name and details in one locale. */
const lineText = (line: PartLine, locale: Locale): PartText =>
    locale === DEFAULT_LOCALE ? { name: line.name, details: line.details } : line.translations?.[locale] ?? EMPTY_PART_TEXT;

/** The line with its own text in one locale changed. */
const withLineText = (line: PartLine, locale: Locale, changes: Partial<PartText>): PartLine =>
    locale === DEFAULT_LOCALE
        ? { ...line, ...changes }
        : { ...line, translations: { ...line.translations, [locale]: { ...lineText(line, locale), ...changes } } };

/**
 * The part texts a translation from `source` into `target` sends, with the line and field each one goes to.
 * A free-text line's name and details are always translated. A catalog line takes its text from the catalog,
 * which has its own translations, so only details written on the line itself are translated, and only while
 * the target locale has none yet.
 */
function partJobs(parts: PartLine[], source: Locale, target: Locale) {
    const jobs: Array<{ index: number; field: keyof PartText; text: string }> = [];
    parts.forEach((line, index) => {
        const from = lineText(line, source);
        const to = lineText(line, target);
        if (line.componentPartId == null) {
            if (from.name.trim()) jobs.push({ index, field: 'name', text: from.name.trim() });
            if (from.details.trim()) jobs.push({ index, field: 'details', text: from.details.trim() });
        } else if (from.details.trim() && !to.details.trim()) {
            jobs.push({ index, field: 'details', text: from.details.trim() });
        }
    });
    return jobs;
}

const emptyTranslation = (locale: Locale): BuildTranslation => ({ locale, title: '', summary: '', description: '' });

/** What the form holds for a build, or for a new one when it is null. */
function valuesOf(build: BuildAdmin | null) {
    return {
        translations: Object.fromEntries(
            LOCALES.map(locale => [
                locale,
                build?.translations.find(t => t.locale === locale) ?? emptyTranslation(locale),
            ]),
        ) as Record<Locale, BuildTranslation>,
        category: build?.category ?? '',
        buildClassId: (build?.buildClass?.id ?? '') as number | '',
        availability: (build?.availability ?? 'Available') as Availability,
        priceNok: build?.priceNok?.toString() ?? '',
        builtOn: build?.builtOn ?? '',
        soldOn: build?.soldOn ?? '',
        coverImageId: build?.coverImageId ?? null as string | null,
        published: build?.published ?? false,
        sortOrder: build?.sortOrder ?? 0,
        parts: (build?.components.map(c => ({
            componentPartId: c.componentPartId,
            componentCategoryId: c.componentCategoryId,
            componentConditionId: c.condition?.id ?? null,
            name: c.componentPartId ? '' : c.name,
            details: c.details ?? '',
            translations: toPartTexts(c.translations),
        })) ?? []) as PartLine[],
        finnUrl: build?.finnUrl ?? '',
        imageIds: build?.imageIds ?? [] as string[],
    };
}

export default function BuildForm({ build, onSaved, onRestored, onCancel }: {
    build: BuildAdmin | null;
    onSaved: () => void;
    /** Called when an earlier version is restored, so the list behind the form can reload. */
    onRestored?: () => void;
    onCancel: () => void;
}) {
    const { dict, locale } = useDictionary();
    const { data: session } = useSession();
    const [activeLocale, setActiveLocale] = useState<Locale>(DEFAULT_LOCALE);
    const [initial] = useState(() => valuesOf(build));
    // The build as last loaded or restored. A save needs its updatedAt.
    const [current, setCurrent] = useState(build);
    const [translations, setTranslations] = useState(initial.translations);

    const [category, setCategory] = useState(initial.category);
    const [buildClassId, setBuildClassId] = useState(initial.buildClassId);
    const [availability, setAvailability] = useState(initial.availability);
    const [priceNok, setPriceNok] = useState(initial.priceNok);
    const [builtOn, setBuiltOn] = useState(initial.builtOn);
    const [soldOn, setSoldOn] = useState(initial.soldOn);
    const [coverImageId, setCoverImageId] = useState(initial.coverImageId);
    const [published, setPublished] = useState(initial.published);
    const [sortOrder, setSortOrder] = useState(initial.sortOrder);
    const [parts, setParts] = useState(initial.parts);

    const [finnUrl, setFinnUrl] = useState(initial.finnUrl);
    const [imageIds, setImageIds] = useState(initial.imageIds);
    const [importing, setImporting] = useState(false);
    const translator = useTranslator();
    const [uploading, setUploading] = useState(false);

    const [tree, setTree] = useState<CategoryTree[]>([]);
    const [classes, setClasses] = useState<BuildClass[]>([]);
    const [conditions, setConditions] = useState<ComponentCondition[]>([]);
    const [saving, setSaving] = useState(false);
    const [changedElsewhere, setChangedElsewhere] = useState(false);
    // The part rows the API refused for a missing condition, and whether it refused a build with no parts.
    const [conditionErrorRows, setConditionErrorRows] = useState<ReadonlySet<number>>(new Set());
    const [partsMissing, setPartsMissing] = useState(false);
    // The suggestions from connected apps that wait for a decision on this computer.
    const [suggestions, setSuggestions] = useState<BuildSuggestion[]>([]);

    const values = {
        translations, category, buildClassId, availability, priceNok, builtOn, soldOn,
        coverImageId, published, sortOrder, parts, finnUrl, imageIds,
    };
    // The values as last loaded or restored. The form is dirty while it differs from them.
    const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
    const valuesJson = JSON.stringify(values);
    const dirty = valuesJson !== baseline;

    const draft = useFormDraft(sessionConfig, {
        owner: session?.user?.id,
        scope: `build:${build?.id ?? 'new'}`,
        value: values,
    });

    // One setter per persisted field, checked by the compiler: adding a field to `values`
    // without one here is an error rather than a field that silently fails to restore.
    const setters: { [K in keyof typeof values]: (value: (typeof values)[K]) => void } = {
        translations: setTranslations,
        category: setCategory,
        buildClassId: setBuildClassId,
        availability: setAvailability,
        priceNok: setPriceNok,
        builtOn: setBuiltOn,
        soldOn: setSoldOn,
        coverImageId: setCoverImageId,
        published: setPublished,
        sortOrder: setSortOrder,
        parts: setParts,
        finnUrl: setFinnUrl,
        imageIds: setImageIds,
    };

    const justRestored = useRef(false);
    useEffect(() => {
        if (justRestored.current && valuesJson === baseline) {
            justRestored.current = false;
            draft.clear();
        }
        // Runs when the values or the baseline change. `draft` and `values` are read as of that render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [baseline, valuesJson]);

    /** Loads a restored version into the form, as if it had just been opened. */
    const loadRestored = (restored: BuildAdmin) => {
        const next = valuesOf(restored);
        for (const [key, set] of Object.entries(setters) as [keyof typeof values, (value: unknown) => void][]) set(next[key]);
        setCurrent(restored);
        setBaseline(JSON.stringify(next));
        setChangedElsewhere(false);
        setConditionErrorRows(new Set());
        setPartsMissing(false);
        draft.clear();
        draft.dismiss();
        // `clear` only knows the values of this render. The effect below clears again once the restored ones are on screen.
        justRestored.current = true;
        onRestored?.();
    };

    const restoreDraft = () => {
        const stored = draft.pending;
        if (!stored) return;
        for (const [key, set] of Object.entries(setters) as [keyof typeof values, (value: unknown) => void][]) {
            // A draft saved before a field was added lacks that key, and assigning undefined
            // would drop the field's own default.
            if (stored[key] !== undefined) set(stored[key]);
        }
        draft.dismiss();
    };

    const moveImage = (index: number, delta: number) => {
        const target = index + delta;
        if (target < 0 || target >= imageIds.length) return;
        const next = [...imageIds];
        [next[index], next[target]] = [next[target], next[index]];
        setImageIds(next);
    };

    const addImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length === 0) return;

        setUploading(true);
        try {
            const uploaded = await Promise.all(files.map(file => ImageService.upload(file)));
            setImageIds(current => [...current, ...uploaded.map(u => u.id)]);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : dict.admin.uploadFailed);
        } finally {
            setUploading(false);
        }
    };

    const importFromFinn = async () => {
        setImporting(true);
        try {
            const ad = await FinnService.import(finnUrl.trim());

            // A link copied from the finn.no app is a short one; store the advert it leads to.
            setFinnUrl(ad.url);
            if (ad.title) patchTranslation(activeLocale, { title: ad.title });
            if (ad.summary) patchTranslation(activeLocale, { summary: ad.summary });
            if (ad.description) patchTranslation(activeLocale, { description: ad.description });
            if (ad.priceNok != null) setPriceNok(ad.priceNok.toString());
            if (ad.imageIds.length > 0) {
                setImageIds(current => [...current, ...ad.imageIds.filter(id => !current.includes(id))]);
                if (!coverImageId && ad.coverImageId) setCoverImageId(ad.coverImageId);
            }

            toast.success(
                ad.skippedImages > 0
                    ? dict.admin.importedSkipped.replace('{count}', String(ad.skippedImages))
                    : dict.admin.imported,
            );

            const imported = { title: ad.title, summary: ad.summary, description: ad.description };
            if (imported.title || imported.summary || imported.description) {
                translator.start({
                    source: activeLocale,
                    willOverwrite: () => overwritesText(activeLocale, { withParts: false }),
                    run: translateInto(activeLocale, imported, { withParts: false }),
                });
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : dict.admin.importFailed);
        } finally {
            setImporting(false);
        }
    };

    // The advert is Norwegian; the other languages are filled from it so the admin edits a
    // draft instead of writing each one from scratch.
    const translateInto = (source: Locale, fields: TranslatableFields, { withParts = true } = {}): TranslateRun => async signal => {
        const targets = LOCALES.filter(locale => locale !== source);
        for (const target of targets) {
            const translated = await TranslationService.translate(fields, source, target, signal);
            // Both requests are done before anything changes, so Cancel leaves the target as it was.
            const applyParts = withParts ? await translateParts(source, target, signal) : null;
            patchTranslation(target, {
                title: translated.title ?? '',
                summary: translated.summary,
                description: translated.description,
            });
            applyParts?.();
        }
        return dict.admin.translated.replace('{locales}', targets.map(l => LOCALE_LABELS[l]).join(', '));
    };

    /**
     * True when translating from `source` would replace text already written in another language: a title,
     * summary or description, which are all replaced, or a part text that {@link partJobs} sends.
     */
    const overwritesText = (source: Locale, { withParts = true } = {}) =>
        LOCALES.filter(locale => locale !== source).some(target => {
            const { title, summary, description } = translations[target];
            if ([title, summary, description].some(field => (field ?? '').trim() !== '')) return true;
            return withParts && partJobs(parts, source, target).some(job => lineText(parts[job.index], target)[job.field].trim() !== '');
        });

    /**
     * Translates the parts list's own text, and gives what writes it into the lines. See {@link partJobs} for
     * the texts it sends.
     */
    const translateParts = async (source: Locale, target: Locale, signal: AbortSignal) => {
        const jobs = partJobs(parts, source, target);
        if (jobs.length === 0) return null;

        const translated = await TranslationService.translateTexts(jobs.map(job => job.text), source, target, signal);
        // A line added, removed or edited while the request ran no longer holds the text that was sent, so its
        // translation is dropped instead of landing on another line.
        return () => setParts(prev => {
            const next = [...prev];
            jobs.forEach((job, n) => {
                const current = next[job.index];
                if (current && lineText(current, source)[job.field].trim() === job.text) {
                    next[job.index] = withLineText(current, target, { [job.field]: translated[n] });
                }
            });
            return next;
        });
    };

    useEffect(() => {
        ComponentService.getTree(DEFAULT_LOCALE).then(setTree).catch(() => setTree([]));
        BuildClassService.list(DEFAULT_LOCALE).then(setClasses).catch(() => setClasses([]));
        ComponentConditionService.list(DEFAULT_LOCALE).then(setConditions).catch(() => setConditions([]));
    }, []);

    const buildId = build?.id;
    useEffect(() => {
        if (buildId == null) return;
        let active = true;
        BuildSuggestionService.list('pending')
            .then(list => { if (active) setSuggestions(list.filter(s => s.buildId === buildId)); })
            .catch(() => { /* The editor works without the notice. */ });
        return () => { active = false; };
    }, [buildId]);

    // One notice per app, since each names the app that made the suggestions.
    const suggestionsByApp = [...new Set(suggestions.map(s => s.clientName))]
        .map(client => [client, suggestions.filter(s => s.clientName === client)] as const);

    const patchTranslation = (locale: Locale, changes: Partial<BuildTranslation>) =>
        setTranslations(prev => ({ ...prev, [locale]: { ...prev[locale], ...changes } }));

    const patchPart = (index: number, changes: Partial<PartLine>) =>
        setParts(prev => prev.map((p, i) => (i === index ? { ...p, ...changes } : p)));

    /** Changes a line's name or details in the language tab on screen. */
    const patchLineText = (index: number, changes: Partial<PartText>) =>
        setParts(prev => prev.map((p, i) => (i === index ? withLineText(p, activeLocale, changes) : p)));

    /** Marks the part rows the API refused for a missing condition. True when it refused any. */
    const showConditionErrors = (err: unknown) => {
        const rows = new Set<number>();
        let missing = false;
        for (const key of Object.keys(apiFieldErrors(err) ?? {})) {
            const row = /^components\[(\d+)\]\.componentConditionId$/i.exec(key);
            if (row) rows.add(Number(row[1]));
            else if (key.toLowerCase() === 'components') missing = true;
        }
        setConditionErrorRows(rows);
        setPartsMissing(missing);
        return rows.size > 0 || missing;
    };

    const save = async () => {
        const filled = LOCALES
            .map(locale => translations[locale])
            .filter(t => t.title.trim() !== '');

        if (!filled.some(t => t.locale === DEFAULT_LOCALE)) {
            toast.error(dict.admin.titleRequired);
            return;
        }

        const input: BuildInput = {
            ...(current ? { expectedUpdatedAt: current.updatedAt } : {}),
            category: category || null,
            buildClassId: buildClassId === '' ? null : Number(buildClassId),
            availability,
            priceNok: priceNok === '' ? null : Number(priceNok),
            builtOn: builtOn || null,
            soldOn: availability === 'Sold' ? soldOn || null : null,
            finnUrl: finnUrl.trim() || null,
            published,
            sortOrder,
            imageIds,
            translations: filled.map(t => ({
                ...t,
                summary: t.summary?.trim() || null,
                description: t.description?.trim() || null,
            })),
            components: parts.map((p, i) => ({
                componentPartId: p.componentPartId,
                componentCategoryId: p.componentCategoryId,
                componentConditionId: p.componentConditionId,
                name: p.componentPartId ? null : p.name.trim() || null,
                details: p.details.trim() || null,
                sortOrder: i,
                translations: toPartTranslations(p.translations, { withName: p.componentPartId == null }),
            })),
        };

        setSaving(true);
        setChangedElsewhere(false);
        setConditionErrorRows(new Set());
        setPartsMissing(false);
        try {
            if (current) await BuildService.update(current.id, input);
            else await BuildService.create(input);
            toast.success(current ? dict.admin.buildSaved : dict.admin.buildCreated);
            draft.clear();
            onSaved();
        } catch (err) {
            if (apiErrorCode(err) === 'buildChanged') {
                // The form stays as it is, so nothing typed is lost and the draft keeps it too.
                setChangedElsewhere(true);
                toast.error(dict.admin.buildChanged);
            } else if (showConditionErrors(err)) {
                toast.error(dict.admin.conditionRequired);
            } else {
                toast.error(err instanceof Error ? err.message : dict.admin.buildSaveFailed);
            }
        } finally {
            setSaving(false);
        }
    };

    const translation = translations[activeLocale];
    // The languages a run writes into are read-only while it goes on, so nothing typed there is overwritten.
    const locked = translator.running && translator.runningSource !== activeLocale;
    const selectedClass = classes.find(c => c.id === buildClassId);
    const allParts = tree.flatMap(category => category.parts);

    // What the site shows for a line's details when the field on this tab is left empty.
    const detailsFallback = (line: PartLine): string | undefined => {
        const part = allParts.find(p => p.id === line.componentPartId);
        const partDetails = part?.translations?.find(t => t.locale === activeLocale)?.details ?? part?.details;
        if (activeLocale === DEFAULT_LOCALE) return partDetails ?? undefined;
        return line.details.trim() || partDetails || undefined;
    };

    return (
        <div className="space-y-6 rounded-2xl border border-gray-200 p-5">
            {suggestionsByApp.map(([client, list]) => (
                <Alert key={client} variant="warning" role="status">
                    <span>
                        {list.length === 1
                            ? fillTemplate(dict.admin.suggestions.noticeOne, { client })
                            : fillTemplate(dict.admin.suggestions.notice, { client, n: String(list.length) })}
                    </span>{' '}
                    <Link href={localeHref(locale, `/admin/suggestions#suggestion-${list[0].id}`)} className="font-bold underline underline-offset-2">
                        {list.length === 1 ? dict.admin.suggestions.noticeLinkOne : dict.admin.suggestions.noticeLinkMany}
                    </Link>
                </Alert>
            ))}
            {changedElsewhere && <Alert variant="error">{dict.admin.buildChanged}</Alert>}
            {draft.pending && (
                <Alert variant="warning">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{dict.admin.draftFound}</span>
                        <span className="flex gap-3">
                            <button type="button" onClick={restoreDraft} className="font-semibold underline underline-offset-2">
                                {dict.admin.restoreDraft}
                            </button>
                            <button type="button" onClick={() => { draft.clear(); draft.dismiss(); }} className="underline underline-offset-2">
                                {dict.admin.discardDraft}
                            </button>
                        </span>
                    </div>
                </Alert>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{dict.builds.category.label}</label>
                    <select
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                        <option value="">—</option>
                        {CATEGORIES.map(key => <option key={key} value={key}>{dict.builds.category[key]}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{dict.builds.buildClass}</label>
                    <select
                        value={buildClassId}
                        onChange={e => setBuildClassId(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                        <option value="">—</option>
                        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    {selectedClass?.description && (
                        <p className="mt-1 text-xs text-gray-500">{selectedClass.description}</p>
                    )}
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{dict.builds.availability.label}</label>
                    <select
                        value={availability}
                        onChange={e => setAvailability(e.target.value as Availability)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                        {AVAILABILITIES.map(a => <option key={a} value={a}>{dict.builds.availability[AVAILABILITY_KEYS[a]]}</option>)}
                    </select>
                </div>

                <TextInput label={dict.admin.price} type="number" value={priceNok} onChange={e => setPriceNok(e.target.value)} />
                <TextInput label={dict.builds.builtOn} type="date" value={builtOn} onChange={e => setBuiltOn(e.target.value)} />
                {availability === 'Sold' && (
                    <TextInput label={dict.admin.soldOn} type="date" value={soldOn} onChange={e => setSoldOn(e.target.value)} />
                )}
                <TextInput label={dict.admin.sortOrder} type="number" value={sortOrder.toString()} onChange={e => setSortOrder(Number(e.target.value) || 0)} />

                <div className="flex items-end">
                    <Toggle checked={published} onChange={setPublished} label={dict.admin.published} />
                </div>
            </div>

            <div className="rounded-2xl border border-gray-200 p-4 space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[18rem]">
                        <TextInput
                            label={dict.admin.finnUrl}
                            value={finnUrl}
                            onChange={e => setFinnUrl(e.target.value)}
                            placeholder="https://www.finn.no/..."
                        />
                    </div>
                    <button
                        type="button"
                        onClick={importFromFinn}
                        disabled={importing || translator.running || finnUrl.trim() === ''}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-4 py-2 text-sm hover:bg-gray-200 disabled:opacity-50"
                    >
                        <ArrowDownTrayIcon className="h-4 w-4" />
                        {translator.running ? dict.admin.translating : importing ? dict.admin.importing : dict.admin.importFromFinn}
                    </button>
                </div>
                <p className="text-xs text-gray-500">
                    {dict.admin.finnHelp}
                </p>
            </div>

            <ImagePicker imageId={coverImageId} onChange={setCoverImageId} label={dict.admin.coverImage} images={sectionImages} strings={sectionsEditorStrings(locale)} />

            <div>
                <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-gray-700">{dict.admin.gallery}</h3>
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 cursor-pointer">
                        {uploading ? dict.admin.uploading : dict.admin.addImage}
                        <input type="file" accept="image/*" multiple onChange={addImages} disabled={uploading} className="hidden" />
                    </label>
                </div>
                {imageIds.length === 0 ? (
                    <p className="text-sm text-gray-500">{dict.admin.noImages}</p>
                ) : (
                    <ul className="flex flex-wrap gap-3">
                        {imageIds.map((id, index) => (
                            <li key={id} className="relative">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={`${contentImagePath(id)}?w=384`} alt="" className="h-24 w-32 rounded-lg border border-gray-200 object-cover" />
                                <div className="mt-1 flex items-center justify-between gap-1">
                                    <div className="flex gap-1">
                                        <button type="button" onClick={() => moveImage(index, -1)} disabled={index === 0} className="rounded px-1.5 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30">←</button>
                                        <button type="button" onClick={() => moveImage(index, 1)} disabled={index === imageIds.length - 1} className="rounded px-1.5 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30">→</button>
                                    </div>
                                    <button type="button" onClick={() => setImageIds(imageIds.filter(x => x !== id))} className="rounded p-1 text-red-500 hover:bg-red-50">
                                        <TrashIcon className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className="space-y-4">
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <LocaleTabs
                            locales={LOCALES}
                            labels={LOCALE_LABELS}
                            active={activeLocale}
                            onChange={setActiveLocale}
                            filled={Object.fromEntries(LOCALES.map(l => [l, translations[l].title.trim() !== ''])) as Record<Locale, boolean>}
                            notFilled={dict.admin.notFilled}
                        />
                        <TranslateButton
                            translator={translator}
                            label={dict.admin.translate}
                            source={activeLocale}
                            disabled={importing || translation.title.trim() === ''}
                            willOverwrite={() => overwritesText(activeLocale)}
                            run={translateInto(activeLocale, {
                                title: translation.title.trim() || null,
                                summary: translation.summary?.trim() || null,
                                description: translation.description?.trim() || null,
                            })}
                        />
                    </div>
                    <TranslateStatus translator={translator} />
                </div>
                <fieldset disabled={locked} className="min-w-0 space-y-4">
                    <TextInput
                        label={dict.admin.buildTitle}
                        value={translation.title}
                        onChange={e => patchTranslation(activeLocale, { title: e.target.value })}
                    />
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{dict.admin.buildSummary}</label>
                        <textarea
                            rows={2}
                            value={translation.summary ?? ''}
                            onChange={e => patchTranslation(activeLocale, { summary: e.target.value })}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{dict.admin.buildBody}</label>
                        <textarea
                            rows={8}
                            value={translation.description ?? ''}
                            onChange={e => patchTranslation(activeLocale, { description: e.target.value })}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <p className="mt-1 text-xs text-gray-500">{dict.admin.markdownHint}</p>
                    </div>
                </fieldset>
            </div>

            <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">{dict.admin.partsList}</h3>
                {partsMissing && <p className="mb-2 text-sm text-red-600">{dict.admin.conditionRequired}</p>}
                <div className="space-y-2">
                    {parts.map((part, i) => (
                        <div key={i} className="space-y-3 rounded-lg border border-gray-200 p-3">
                            <div className="flex items-end gap-3">
                                <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">{dict.admin.partFromCatalog}</label>
                                        <select
                                            value={part.componentPartId ?? ''}
                                            onChange={e => {
                                                const id = e.target.value === '' ? null : Number(e.target.value);
                                                const chosen = allParts.find(p => p.id === id);
                                                patchPart(i, {
                                                    componentPartId: id,
                                                    componentCategoryId: chosen?.categoryId ?? part.componentCategoryId,
                                                });
                                            }}
                                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                                        >
                                            <option value="">{dict.admin.freeTextOption}</option>
                                            {tree.map(category => (
                                                <optgroup key={category.id} label={category.name}>
                                                    {category.parts.map(p => (
                                                        <option key={p.id} value={p.id}>
                                                            {[p.manufacturerName, p.name].filter(Boolean).join(' ')}
                                                        </option>
                                                    ))}
                                                </optgroup>
                                            ))}
                                        </select>
                                    </div>

                                    {part.componentPartId == null && (
                                        <>
                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">{dict.builds.category.label}</label>
                                                <select
                                                    value={part.componentCategoryId ?? ''}
                                                    onChange={e => patchPart(i, { componentCategoryId: e.target.value === '' ? null : Number(e.target.value) })}
                                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                                                >
                                                    <option value="">—</option>
                                                    {tree.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                                </select>
                                            </div>
                                            <TextInput
                                                label={dict.admin.name}
                                                value={lineText(part, activeLocale).name}
                                                placeholder={activeLocale === DEFAULT_LOCALE ? undefined : part.name}
                                                disabled={locked}
                                                onChange={e => patchLineText(i, { name: e.target.value })}
                                            />
                                        </>
                                    )}

                                    <div>
                                        <label htmlFor={`part-condition-${i}`} className="block text-sm font-medium text-gray-700 mb-1">{dict.builds.condition}</label>
                                        <select
                                            id={`part-condition-${i}`}
                                            value={part.componentConditionId ?? ''}
                                            aria-invalid={conditionErrorRows.has(i) || undefined}
                                            aria-describedby={conditionErrorRows.has(i) ? `part-condition-error-${i}` : undefined}
                                            onChange={e => {
                                                patchPart(i, { componentConditionId: e.target.value === '' ? null : Number(e.target.value) });
                                                setConditionErrorRows(prev => new Set([...prev].filter(row => row !== i)));
                                            }}
                                            className={`w-full rounded-lg border px-3 py-2 text-sm ${conditionErrorRows.has(i) ? 'border-red-500' : 'border-gray-300'}`}
                                        >
                                            <option value="">—</option>
                                            {conditions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                        {conditionErrorRows.has(i) && (
                                            <p id={`part-condition-error-${i}`} className="mt-1 text-sm text-red-600">{dict.admin.conditionRequired}</p>
                                        )}
                                    </div>
                                </div>

                                <button type="button" onClick={() => setParts(parts.filter((_, j) => j !== i))} className="p-2 rounded-lg text-red-500 hover:bg-red-50">
                                    <TrashIcon className="h-4 w-4" />
                                </button>
                            </div>

                            <TextArea
                                label={dict.admin.details}
                                rows={2}
                                value={lineText(part, activeLocale).details}
                                placeholder={detailsFallback(part)}
                                disabled={locked}
                                onChange={e => patchLineText(i, { details: e.target.value })}
                            />
                        </div>
                    ))}
                    <button
                        type="button"
                        onClick={() => setParts([...parts, { componentPartId: null, componentCategoryId: null, componentConditionId: null, name: '', details: '' }])}
                        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
                    >
                        <PlusIcon className="h-4 w-4" /> {dict.admin.addPart}
                    </button>
                </div>
            </div>

            {current && <VersionHistory<BuildAdmin> kind="build" id={current.id} updatedAt={current.updatedAt} dirty={dirty} names={{ tree, classes, conditions }} onRestored={loadRestored} />}

            <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
                <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:text-gray-900">
                    {dict.common.cancel}
                </button>
                <button
                    onClick={save}
                    disabled={saving || translator.running}
                    className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                >
                    {saving ? dict.common.saving : dict.common.save}
                </button>
            </div>
        </div>
    );
}
