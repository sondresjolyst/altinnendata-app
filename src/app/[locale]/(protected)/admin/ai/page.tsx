"use client";

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { ConfirmDialog, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import McpService, { mcpUrl, type McpConnection } from '@/services/mcpService';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { formatDate } from '@/lib/format';

/** Gives the confirm button of a ConfirmDialog inside it the danger colour, as the FAQ form does. */
function Danger({ children }: { children: React.ReactNode }) {
    return (
        <div data-tone="danger" className="contents [--color-button-primary-bg:var(--color-red-600)] [--color-button-primary-text:var(--color-white)]">
            {children}
        </div>
    );
}

export default function AdminAiPage() {
    const { locale, dict } = useDictionary();
    const text = dict.admin.ai;
    const [connections, setConnections] = useState<McpConnection[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    // The connection the confirm dialog is about.
    const [removing, setRemoving] = useState<McpConnection | null>(null);
    const [busy, setBusy] = useState(false);
    const address = mcpUrl(process.env.NEXT_PUBLIC_API_URL ?? '');

    const load = useCallback(() => {
        return McpService.listConnections()
            .then(list => { setConnections(list); setFailed(false); })
            .catch(() => setFailed(true))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        let current = true;
        McpService.listConnections()
            .then(list => { if (current) { setConnections(list); setFailed(false); } })
            .catch(() => { if (current) setFailed(true); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, []);

    const copy = async () => {
        if (!address) return;
        try {
            await navigator.clipboard.writeText(address);
            toast.success(dict.admin.shop.copied);
        } catch {
            toast.error(text.copyFailed);
        }
    };

    const revoke = async () => {
        if (!removing) return;
        setBusy(true);
        try {
            const result = await McpService.revoke(removing.id);
            setConnections(list => list.filter(c => c.id !== removing.id));
            // Already removed elsewhere, so the list may have changed in other ways too.
            if (result === 'gone') await load();
        } catch {
            toast.error(text.removeFailed);
        } finally {
            setBusy(false);
            setRemoving(null);
        }
    };

    return (
        <div className="space-y-8">
            <section className="space-y-3">
                <h2 className="font-bold text-gray-900">{text.address}</h2>
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 py-3">
                    <code className="min-w-0 break-all text-sm text-gray-900">{address ?? '-'}</code>
                    <button
                        disabled={!address}
                        type="button"
                        onClick={() => void copy()}
                        aria-label={text.copy}
                        className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-40"
                    >
                        {dict.admin.shop.copyShort}
                    </button>
                </div>
                <ol className="list-decimal space-y-1 pl-6 text-sm text-gray-700">
                    <li>{text.step1}</li>
                    <li>{text.step2}</li>
                    <li>{text.step3}</li>
                    <li>{text.step4}</li>
                </ol>
            </section>

            <section className="space-y-3">
                <h2 className="font-bold text-gray-900">{text.connections}</h2>
                {loading ? (
                    <p className="text-gray-500">{dict.common.loading}</p>
                ) : failed ? (
                    <p className="text-red-700">{text.loadFailed}</p>
                ) : connections.length === 0 ? (
                    <p className="text-gray-500">{text.empty}</p>
                ) : (
                    <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
                        {connections.map(connection => (
                            <li key={connection.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                                <div className="flex-1 min-w-[12rem]">
                                    <p className="font-semibold text-gray-900 break-words">{connection.clientName}</p>
                                    <p className="text-xs text-gray-500">{connection.clientHost}</p>
                                    <p className="text-xs text-gray-500">
                                        {fillTemplate(text.connected, { date: formatDate(connection.createdAt, locale) })}
                                        {' · '}
                                        {connection.lastUsedAt
                                            ? fillTemplate(text.lastUsed, { date: formatDate(connection.lastUsedAt, locale) })
                                            : text.neverUsed}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setRemoving(connection)}
                                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                                >
                                    {text.revoke}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {removing && (
                <Danger>
                    <ConfirmDialog
                        title={text.revoke}
                        message={fillTemplate(text.revokeConfirm, { app: removing.clientName })}
                        confirmLabel={text.revoke}
                        strings={locale === 'no' ? nbConfirmDialogStrings : undefined}
                        busy={busy}
                        onConfirm={() => void revoke()}
                        onClose={() => setRemoving(null)}
                    />
                </Danger>
            )}
        </div>
    );
}
