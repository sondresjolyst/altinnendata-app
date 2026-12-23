import { describe, it, expect } from 'vitest';
import { scopeBadge } from '@/lib/mcpScopes';

const text = { scopeWrite: 'Lese og lage utkast', scopeRead: 'Bare lese' };

describe('scopeBadge', () => {
    it('shows write access when the scopes include content:write', () => {
        expect(scopeBadge(['content:read', 'content:write'], text)).toEqual({ tone: 'write', label: 'Lese og lage utkast' });
        expect(scopeBadge(['content:write'], text)).toEqual({ tone: 'write', label: 'Lese og lage utkast' });
    });

    it('shows write access even next to an unknown scope', () => {
        expect(scopeBadge(['content:read', 'content:write', 'orders:read'], text)).toEqual({ tone: 'write', label: 'Lese og lage utkast' });
    });

    it('shows read only for content:read alone', () => {
        expect(scopeBadge(['content:read'], text)).toEqual({ tone: 'read', label: 'Bare lese' });
    });

    it('shows the raw scopes for an unknown set', () => {
        expect(scopeBadge(['content:read', 'orders:read'], text)).toEqual({ tone: 'read', label: 'content:read, orders:read' });
        expect(scopeBadge(['orders:read'], text)).toEqual({ tone: 'read', label: 'orders:read' });
    });

    it('shows nothing for no scopes', () => {
        expect(scopeBadge([], text)).toBeNull();
    });

    it('shows nothing when an older API sends no scopes', () => {
        expect(scopeBadge(undefined, text)).toBeNull();
    });
});
