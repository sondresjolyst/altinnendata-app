import { describe, it, expect, vi, beforeEach } from 'vitest';
import SettingsService from '@/services/settingsService';
import type { SiteSettings } from '@sjolystinnovation/app-kit/api';

const put = vi.hoisted(() => vi.fn());
const revalidate = vi.hoisted(() => vi.fn());
vi.mock('@/services/axiosInstance', () => ({ default: { get: vi.fn(), put } }));
vi.mock('@/lib/cacheTags', async importActual => ({ ...(await importActual<typeof import('@/lib/cacheTags')>()), revalidateTarget: revalidate }));

const settings = { vatRegistered: true } as SiteSettings;

describe('SettingsService', () => {
    beforeEach(() => {
        put.mockReset();
        revalidate.mockReset();
    });

    it('purges the company tag after a save, so the footer and the VAT notes follow it', async () => {
        put.mockResolvedValueOnce({ data: settings });

        await expect(SettingsService.update(settings)).resolves.toEqual(settings);
        expect(put).toHaveBeenCalledWith('/settings', settings);
        expect(revalidate).toHaveBeenCalledWith('company');
        expect(put.mock.invocationCallOrder[0]).toBeLessThan(revalidate.mock.invocationCallOrder[0]);
    });

    it('purges nothing when the API refuses the save', async () => {
        put.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 400'), { isAxiosError: true, response: { status: 400, data: {} } }));

        await expect(SettingsService.update(settings)).rejects.toThrow();
        expect(revalidate).not.toHaveBeenCalled();
    });
});
