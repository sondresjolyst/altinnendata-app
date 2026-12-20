"use client";

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon } from '@heroicons/react/24/outline';
import FaqService, { type FaqItemAdmin } from '@/services/faqService';
import { DEFAULT_LOCALE } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import FaqForm from './FaqForm';
import { takeEditParam } from '@/lib/editParam';

const question = (item: FaqItemAdmin) =>
    (item.translations.find(t => t.locale === DEFAULT_LOCALE) ?? item.translations[0])?.question ?? item.anchor;

export default function AdminFaqPage() {
    const { dict } = useDictionary();
    const text = dict.admin.faq;
    const [items, setItems] = useState<FaqItemAdmin[]>([]);
    const [loading, setLoading] = useState(true);
    // The item open in the dialog, `new` for a new one.
    const [open, setOpen] = useState<FaqItemAdmin | 'new' | null>(null);
    const [moving, setMoving] = useState(false);

    // Leaves `loading` alone: the first render already shows the spinner, and an effect must not set state synchronously.
    const load = useCallback((onLoaded?: (list: FaqItemAdmin[]) => void) => {
        FaqService.listAll()
            .then(list => {
                const sorted = [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
                setItems(sorted);
                onLoaded?.(sorted);
            })
            .catch(() => toast.error(text.loadFailed))
            .finally(() => setLoading(false));
    }, [text.loadFailed]);

    // A link from the recent changes page opens the item it names, from the same fetch as the list.
    useEffect(() => {
        const id = takeEditParam();
        load(id === null ? undefined : list => {
            const found = list.find(item => item.id === id);
            if (found) setOpen(found);
            else toast.error(dict.admin.versions.itemGone);
        });
    }, [load, text.loadFailed, dict.admin.versions.itemGone]);

    const closeForm = () => {
        setOpen(null);
        load();
    };

    const move = async (index: number, by: -1 | 1) => {
        const next = [...items];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        setItems(next);
        setMoving(true);
        try {
            await FaqService.reorder(next.map(item => item.id));
        } catch {
            toast.error(text.orderFailed);
            // The list may be out of date, such as when another item was added, so it is fetched again.
            load();
        } finally {
            setMoving(false);
        }
    };

    const editing = open === 'new' ? null : open;
    const iconButton = 'p-2 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent';

    return (
        <div className="space-y-4">
            {/* The admin shell already shows the page title. */}
            <div className="flex items-center justify-end">
                <button
                    onClick={() => setOpen('new')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground font-semibold px-4 py-2 text-sm hover:brightness-95 transition"
                >
                    <PlusIcon className="h-4 w-4" /> {text.newItem}
                </button>
            </div>

            {loading ? (
                <p className="text-gray-500">{dict.common.loading}</p>
            ) : items.length === 0 ? (
                <p className="text-gray-500">{text.noItems}</p>
            ) : (
                <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
                    {items.map((item, index) => (
                        <li key={item.id} className="flex flex-wrap items-center gap-1 px-4 py-3">
                            <div className="flex-1 min-w-[12rem] pr-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold text-gray-900 break-words">{question(item)}</p>
                                    {!item.isPublished && (
                                        <span className="rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500">
                                            {dict.admin.draftTag}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-500">/faq#{item.anchor}</p>
                            </div>
                            <button onClick={() => void move(index, -1)} disabled={moving || index === 0} title={text.moveUp} aria-label={text.moveUp} className={iconButton}>
                                <ArrowUpIcon className="h-4 w-4" />
                            </button>
                            <button onClick={() => void move(index, 1)} disabled={moving || index === items.length - 1} title={text.moveDown} aria-label={text.moveDown} className={iconButton}>
                                <ArrowDownIcon className="h-4 w-4" />
                            </button>
                            <button onClick={() => setOpen(item)} title={dict.common.edit} aria-label={dict.common.edit} className={iconButton}>
                                <PencilIcon className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {open && (
                <FaqForm
                    key={editing?.id ?? 'new'}
                    item={editing}
                    takenAnchors={items.filter(item => item.id !== editing?.id).map(item => item.anchor)}
                    onSaved={closeForm}
                    onRestored={restored => { setOpen(restored); load(); }}
                    onClose={() => setOpen(null)}
                    onDeleted={closeForm}
                />
            )}
        </div>
    );
}
