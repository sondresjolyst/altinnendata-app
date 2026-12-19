"use client";

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { PencilIcon, PlusIcon } from '@heroicons/react/24/outline';
import ArticleService, { type ArticleAdmin, type ArticleSummary } from '@/services/articleService';
import ArticleForm from './ArticleForm';
import { formatDate } from '@/lib/format';
import { useDictionary } from '@/i18n/DictionaryProvider';

export default function AdminArticlesPage() {
    const { locale, dict } = useDictionary();
    const text = dict.admin.articlesForm;
    const [articles, setArticles] = useState<ArticleSummary[]>([]);
    const [editing, setEditing] = useState<ArticleAdmin | null>(null);
    const [creating, setCreating] = useState(false);
    const [loading, setLoading] = useState(true);

    // Leaves `loading` alone: the first render already shows the spinner, and an effect must not set state synchronously.
    const load = useCallback(() => {
        ArticleService.listAll()
            .then(setArticles)
            .catch(() => toast.error(text.loadFailed))
            .finally(() => setLoading(false));
    }, [text.loadFailed]);

    useEffect(() => { load(); }, [load]);

    // A link from the recent changes page opens the article it names.
    useEffect(() => {
        const id = Number(new URLSearchParams(window.location.search).get('edit'));
        if (!Number.isInteger(id) || id <= 0) return;
        ArticleService.getForEdit(id)
            .then(setEditing)
            .catch(() => toast.error(text.loadFailed));
        // Reads the address once, on arrival.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const edit = async (id: number) => {
        try {
            setEditing(await ArticleService.getForEdit(id));
            setCreating(false);
        } catch {
            toast.error(text.loadFailed);
        }
    };

    const closeForm = () => {
        setEditing(null);
        setCreating(false);
        setLoading(true);
        load();
    };

    if (creating || editing) {
        return (
            <ArticleForm
                key={editing?.id ?? 'new'}
                article={editing}
                // The form stays open after a save, so the list behind it is only refreshed.
                onSaved={load}
                onClose={closeForm}
                onDeleted={closeForm}
            />
        );
    }

    return (
        <div className="space-y-4">
            {/* The admin shell already shows the page title. */}
            <div className="flex items-center justify-end">
                <button
                    onClick={() => { setCreating(true); setEditing(null); }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground font-semibold px-4 py-2 text-sm hover:brightness-95 transition"
                >
                    <PlusIcon className="h-4 w-4" /> {text.newArticle}
                </button>
            </div>

            {loading ? (
                <p className="text-gray-500">{dict.common.loading}</p>
            ) : articles.length === 0 ? (
                <p className="text-gray-500">{text.noArticles}</p>
            ) : (
                <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
                    {articles.map(article => (
                        <li key={article.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                            <div className="flex-1 min-w-[12rem]">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold text-gray-900">{article.title}</p>
                                    {!article.published && (
                                        <span className="rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500">
                                            {dict.admin.draftTag}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-500">
                                    /{article.slug} · {formatDate(article.updatedAt, locale)}
                                </p>
                            </div>
                            <button onClick={() => edit(article.id)} title={dict.common.edit} className="p-2 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100">
                                <PencilIcon className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
