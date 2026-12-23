/** The badge for what one AI connection may do, or null when there is nothing to show. */
export interface ScopeBadge {
    tone: 'write' | 'read';
    label: string;
}

/**
 * Picks the badge for the scopes of a connection.
 * Write access wins. Read only gets its own text. Any other set shows the raw scopes.
 * An older API sends no scopes, which gives no badge.
 */
export function scopeBadge(
    scopes: readonly string[] | undefined,
    text: { scopeWrite: string; scopeRead: string },
): ScopeBadge | null {
    if (!scopes || scopes.length === 0) return null;
    if (scopes.includes('content:write')) return { tone: 'write', label: text.scopeWrite };
    if (scopes.length === 1 && scopes[0] === 'content:read') return { tone: 'read', label: text.scopeRead };
    return { tone: 'read', label: scopes.join(', ') };
}
