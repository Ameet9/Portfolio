import { useCallback, useMemo, useState } from 'react';
import { buildImages, IMAGE_COUNT } from '../lib/images';
import { Limiter } from '../lib/limiter';
import { ImageCard } from './ImageCard';

const MAX_CONCURRENT_DOWNLOADS = 6;

export function Gallery() {
  const [lazy, setLazy] = useState(true);
  const [requested, setRequested] = useState(0);
  const images = useMemo(() => buildImages(), []);
  // New limiter per mode so a mode switch cannot inherit stale slots.
  const limiter = useMemo(() => new Limiter(MAX_CONCURRENT_DOWNLOADS), [lazy]);
  const onRequest = useCallback(() => setRequested((n) => n + 1), []);

  const switchMode = (next: boolean) => {
    setRequested(0);
    setLazy(next);
  };

  return (
    <main>
      <h1>SnapGrid</h1>
      <div className="toolbar">
        <label>
          <input type="radio" checked={lazy} onChange={() => switchMode(true)} /> Lazy (IntersectionObserver)
        </label>
        <label>
          <input type="radio" checked={!lazy} onChange={() => switchMode(false)} /> Eager baseline
        </label>
        <output aria-live="polite">
          Requested {requested} of {IMAGE_COUNT} images
        </output>
      </div>
      {/* key remounts every card on mode change so each starts from a clean state */}
      <div className="grid" key={String(lazy)}>
        {images.map((image) => (
          <ImageCard key={image.id} image={image} lazy={lazy} limiter={limiter} onRequest={onRequest} />
        ))}
      </div>
    </main>
  );
}
