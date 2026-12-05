import { buildImages, hueFor, IMAGE_COUNT } from './images';

describe('images', () => {
  it('builds the configured number of unique images', () => {
    const imgs = buildImages();
    expect(imgs).toHaveLength(IMAGE_COUNT);
    expect(new Set(imgs.map((i) => i.id)).size).toBe(IMAGE_COUNT);
    expect(imgs[0].src).toBe('https://picsum.photos/id/10/400/300');
  });
  it('every image has non-empty alt text', () => {
    expect(buildImages().every((i) => i.alt.length > 0)).toBe(true);
  });
  it('hue is deterministic and within 0-359', () => {
    expect(hueFor(10)).toBe(hueFor(10));
    expect(buildImages().every((i) => i.hue >= 0 && i.hue < 360)).toBe(true);
  });
});
