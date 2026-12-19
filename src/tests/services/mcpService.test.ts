import { describe, it, expect, vi, beforeEach } from 'vitest';
import McpService, { mcpUrl } from '@/services/mcpService';

const mocks = vi.hoisted(() => ({ get: vi.fn(), del: vi.fn() }));
vi.mock('@/services/axiosInstance', () => ({ default: { get: mocks.get, delete: mocks.del } }));

beforeEach(() => Object.values(mocks).forEach(fn => fn.mockReset()));

describe('mcpUrl', () => {
    it('is the origin of the API address plus /mcp', () => {
        expect(mcpUrl('https://altinnendata-api.prod.tumogroup.com/api')).toBe('https://altinnendata-api.prod.tumogroup.com/mcp');
        expect(mcpUrl('http://localhost:5277/api/')).toBe('http://localhost:5277/mcp');
    });

    it('is null when the API address is empty or invalid', () => {
        expect(mcpUrl('')).toBeNull();
        expect(mcpUrl('not a url')).toBeNull();
    });
});

describe('McpService', () => {
    it('lists the connections', async () => {
        const list = [{ id: 'a', clientName: 'Claude', clientHost: 'claude.ai', createdAt: '2026-12-18T10:00:00Z', lastUsedAt: null }];
        mocks.get.mockResolvedValue({ data: list });
        expect(await McpService.listConnections()).toEqual(list);
        expect(mocks.get).toHaveBeenCalledWith('/mcp/connections');
    });

    it('removes a connection by id', async () => {
        mocks.del.mockResolvedValue({ status: 204 });
        expect(await McpService.revoke('a b')).toBe('removed');
        expect(mocks.del).toHaveBeenCalledWith('/mcp/connections/a%20b', expect.objectContaining({ validateStatus: expect.any(Function) }));
    });

    it('gives gone on a 404 and lets only 404 through as a success among the errors', async () => {
        mocks.del.mockResolvedValue({ status: 404 });
        expect(await McpService.revoke('a')).toBe('gone');
        const { validateStatus } = mocks.del.mock.calls[0][1] as { validateStatus: (s: number) => boolean };
        expect([204, 404].every(validateStatus)).toBe(true);
        expect(validateStatus(409)).toBe(false);
    });

    it('throws when the removal fails', async () => {
        mocks.del.mockRejectedValue(new Error('409'));
        await expect(McpService.revoke('a')).rejects.toThrow();
    });
});
