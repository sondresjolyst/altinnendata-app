import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BuildForm from '@/app/[locale]/(protected)/admin/builds/BuildForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { BuildAdmin } from '@/services/buildService';
import { makeSession, resetTestMocks, setSession } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');
const USER_ID = 'user-1';
const KEY = `altinnendata:draft:${USER_ID}:build:7`;

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/buildClassService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentConditionService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentService', () => ({ default: { getTree: async () => [] } }));

const createBuild = vi.fn();
const updateBuild = vi.fn();
const versions = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), restore: vi.fn() }));
vi.mock('@/services/versionService', async importOriginal => ({ ...(await importOriginal<object>()), default: versions }));

vi.mock('@/services/buildService', async () => {
    const actual = await vi.importActual<typeof import('@/services/buildService')>('@/services/buildService');
    return {
        ...actual,
        default: { ...actual.default, create: (...args: unknown[]) => createBuild(...args), update: (...args: unknown[]) => updateBuild(...args) },
    };
});

const existing: BuildAdmin = {
    id: 7,
    slug: 'ryzen',
    category: null,
    availability: 'Available',
    buildClass: null,
    priceNok: 12000,
    builtOn: null,
    soldOn: null,
    coverImageId: null,
    finnUrl: null,
    published: false,
    sortOrder: 0,
    translations: [{ locale: 'no', title: 'Ryzen-maskin', summary: null, description: null }],
    components: [],
    imageIds: [],
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-18T10:05:00.123Z',
    conditions: [],
    allPartsHaveCondition: true,
};

const restored: BuildAdmin = {
    ...existing,
    translations: [{ locale: 'no', title: 'Gammel maskin', summary: null, description: null }],
    updatedAt: '2026-10-20T10:00:00.000Z',
};

const titleInput = () =>
    screen.getByText(dict.admin.buildTitle).parentElement!.querySelector('input') as HTMLInputElement;

describe('restoring an earlier version in the build form', () => {
    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: USER_ID, name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        updateBuild.mockReset().mockResolvedValue(undefined);
        versions.list.mockReset().mockResolvedValue([{ number: 1, action: 'update', source: 'admin', clientName: null, createdAt: '2026-10-10T10:00:00Z', summary: null }]);
        versions.restore.mockReset().mockResolvedValue(restored);
    });

    it('loads the restored build, offers no draft, and saves with its updatedAt', async () => {
        render(<DictionaryProvider locale="no"><BuildForm build={existing} onSaved={vi.fn()} onCancel={vi.fn()} /></DictionaryProvider>);
        await userEvent.click(await screen.findByRole('button', { name: dict.admin.versions.title }));
        await userEvent.click(await screen.findByRole('button', { name: dict.admin.versions.restore }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.click(within(dialog).getByRole('button', { name: dict.admin.versions.restore }));

        await waitFor(() => expect(titleInput()).toHaveValue('Gammel maskin'));
        expect(versions.restore).toHaveBeenCalledWith('build', 7, 1, existing.updatedAt);
        // Longer than the draft's write delay.
        await new Promise(resolve => setTimeout(resolve, 800));
        expect(window.localStorage.getItem(KEY)).toBeNull();
        expect(screen.queryByText(dict.admin.draftFound)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: dict.common.save }));
        expect(updateBuild).toHaveBeenCalledWith(7, expect.objectContaining({ expectedUpdatedAt: restored.updatedAt }));
    });
});
