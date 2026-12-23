import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { publicGetOptional } from '@/lib/publicApi';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';

export interface UploadedImage {
    id: string;
    url: string;
}

interface ImageDimensionsResponse {
    id: string;
    width: number;
    height: number;
}

/** Intrinsic dimensions by image id, for reserving an image's space before it loads. */
export type ImageDimensionsMap = Record<string, { width: number; height: number }>;

/**
 * Dimensions for a set of images, in one request. An id the API cannot measure is absent. Null
 * means the request failed, so nothing is known about any of the images.
 */
export async function fetchImageDimensions(ids: readonly (string | null)[], tags?: string[]): Promise<ImageDimensionsMap | null> {
    const wanted = [...new Set(ids.filter((id): id is string => id != null))];
    if (wanted.length === 0) return {};

    const measured = await publicGetOptional<ImageDimensionsResponse[]>(
        `/content-images/dimensions?ids=${wanted.map(encodeURIComponent).join(',')}`,
        { tags },
    );
    if (measured == null) return null;
    return Object.fromEntries(measured.map(({ id, width, height }) => [id, { width, height }]));
}

// The pages that can show a content image: build photos, article covers and image sections, and the image sections of the front and about pages.
const IMAGE_TARGETS = [REVALIDATE_TARGETS.builds, REVALIDATE_TARGETS.articles, REVALIDATE_TARGETS.home, REVALIDATE_TARGETS.about];

const ImageService = {
    upload(file: File): Promise<UploadedImage> {
        const form = new FormData();
        form.append('file', file);
        return request(() => axiosInstance.post<UploadedImage>('/content-images', form), 'Failed to upload image');
    },

    remove: async (id: string) => {
        await request(() => axiosInstance.delete(`/content-images/${id}`), 'Failed to delete image');
        await Promise.all(IMAGE_TARGETS.map(target => revalidateTarget(target)));
    },
};

export default ImageService;
