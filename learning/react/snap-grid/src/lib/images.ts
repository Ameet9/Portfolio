export const IMAGE_COUNT = 30;
const FIRST_ID = 10;

export interface GalleryImage {
  id: number;
  src: string;
  alt: string;
  hue: number;
}

/** Deterministic placeholder colour per image, so the blur-up needs no network request. */
export const hueFor = (id: number): number => (id * 47) % 360;

export function buildImages(count = IMAGE_COUNT): GalleryImage[] {
  return Array.from({ length: count }, (_, i) => {
    const id = FIRST_ID + i;
    return { id, src: `https://picsum.photos/id/${id}/400/300`, alt: `Sample photo ${i + 1}`, hue: hueFor(id) };
  });
}
