"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { ConfirmDialog, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import McpService, { type McpConnection } from '@/services/mcpService';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { localeHref } from '@/i18n/config';
import { formatDate } from '@/lib/format';
import { scopeBadge, type ScopeBadge } from '@/lib/mcpScopes';
import Danger from '@/components/admin/Danger';

const codeClass = 'rounded bg-gray-100 px-1 text-gray-900';

const badgeClass: Record<ScopeBadge['tone'], string> = {
    write: 'rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200',
    read: 'rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200',
};

// Words between backticks are button or menu names, shown as inline code.
function marked(value: string) {
    return value.split('`').map((part, i) => i % 2 === 1 ? <code key={i} className={codeClass}>{part}</code> : part);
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
    // Null while loading and when the server cannot be asked.
    const [address, setAddress] = useState<string | null>(null);
    const command = address ? `claude mcp add --scope user --transport http altinnendata ${address}` : null;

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

    useEffect(() => {
        let current = true;
        McpService.getServer()
            .then(info => { if (current) setAddress(info.resourceUrl || null); })
            .catch(() => { if (current) setAddress(null); });
        return () => { current = false; };
    }, []);

    const copy = async (value: string | null) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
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
            <div className="grid gap-8 lg:grid-cols-2">
                <section className="space-y-3">
                    <h2 className="font-bold text-gray-900">{text.claudeHeading}</h2>
                    <ol className="list-decimal space-y-2 rounded-2xl border border-gray-200 py-4 pl-10 pr-4 text-sm text-gray-700">
                        <li>{marked(text.step1)}</li>
                        <li>{marked(text.step2)}</li>
                        <li>{marked(text.step3)}</li>
                        <li>{marked(text.step4)}</li>
                        <li className="space-y-2">
                            <p>{marked(text.step5)}</p>
                            <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 py-3">
                                <code className="min-w-0 break-all text-sm text-gray-900">{address ?? '-'}</code>
                                <button
                                    disabled={!address}
                                    type="button"
                                    onClick={() => void copy(address)}
                                    aria-label={text.copy}
                                    className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-40"
                                >
                                    {dict.admin.shop.copyShort}
                                </button>
                            </div>
                        </li>
                        <li>{marked(text.step6)}</li>
                    </ol>
                </section>

                <section className="space-y-3">
                    <h2 className="font-bold text-gray-900">{text.claudeCodeHeading}</h2>
                    <ol className="list-decimal space-y-2 rounded-2xl border border-gray-200 py-4 pl-10 pr-4 text-sm text-gray-700">
                        <li className="space-y-2">
                            <p>{text.codeStep1}</p>
                            <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 py-3">
                                <code className="min-w-0 break-all text-sm text-gray-900">{command ?? '-'}</code>
                                <button
                                    disabled={!command}
                                    type="button"
                                    onClick={() => void copy(command)}
                                    aria-label={text.copyCommand}
                                    className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-40"
                                >
                                    {dict.admin.shop.copyShort}
                                </button>
                            </div>
                        </li>
                        <li>
                            {marked(text.codeStep2)}
                        </li>
                        <li>{marked(text.codeStep3)}</li>
                    </ol>
                </section>
            </div>

            <p className="text-sm text-gray-500">
                {text.suggestionsNote.split('{link}').map((part, i) => (
                    <span key={i}>
                        {i > 0 && (
                            <Link href={localeHref(locale, '/admin/suggestions')} className="underline underline-offset-2 hover:text-gray-900">
                                {dict.admin.suggestions.title}
                            </Link>
                        )}
                        {part}
                    </span>
                ))}
            </p>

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
                        {connections.map(connection => {
                            const badge = scopeBadge(connection.scopes, text);
                            return (
                                <li key={connection.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                                    <div className="flex-1 min-w-[12rem]">
                                        <p className="font-semibold text-gray-900 break-words">
                                            {connection.clientName ?? connection.clientHost ?? text.unknownApp}
                                            {badge && (
                                                <span className={`ml-2 inline-block align-middle ${badgeClass[badge.tone]}`}>{badge.label}</span>
                                            )}
                                        </p>
                                        {connection.clientHost && <p className="text-xs text-gray-500">{connection.clientHost}</p>}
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
                            );
                        })}
                    </ul>
                )}
            </section>

            {removing && (
                <Danger>
                    <ConfirmDialog
                        title={text.revoke}
                        message={fillTemplate(text.revokeConfirm, { app: removing.clientName ?? removing.clientHost ?? text.unknownApp })}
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
