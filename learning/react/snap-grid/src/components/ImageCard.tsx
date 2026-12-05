import { useEffect, useRef, useState } from 'react';
import { useLazyImage } from '../hooks/useLazyImage';
import type { GalleryImage } from '../lib/images';
import type { Limiter } from '../lib/limiter';

interface Props {
  image: GalleryImage;
  lazy: boolean;
  limiter: Limiter;
  onRequest: () => void;
}

export function ImageCard({ image, lazy, limiter, onRequest }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const visible = useLazyImage(box, { enabled: lazy });
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const slotRef = useRef<{ release(): void } | null>(null);

  // The request is made by setting `src`. A hidden <img src> would still download, so we do not
  // render the src at all until the card is visible AND a download slot is free.
  useEffect(() => {
    if (!visible) return;
    if (!lazy) {
      setSrc(image.src);
      onRequest();
      return;
    }
    let cancelled = false;
    const slot = limiter.acquire();
    slotRef.current = slot;
    slot.ready.then(() => {
      if (cancelled) return;
      setSrc(image.src);
      onRequest();
    });
    return () => {
      cancelled = true;
      slot.release(); // unmount while queued or loading must not leak a slot
    };
  }, [visible, lazy, image.src, limiter, onRequest]);

  const done = () => slotRef.current?.release();

  return (
    <div
      ref={box}
      className="card"
      style={{ ['--hue' as string]: image.hue }}
    >
      <div className={`placeholder${loaded ? ' placeholder--hidden' : ''}`} aria-hidden="true" />
      {src && !failed && (
        <img
          src={src}
          alt={image.alt}
          width={400}
          height={300}
          className={`photo${loaded ? ' photo--loaded' : ''}`}
          onLoad={() => {
            setLoaded(true);
            done();
          }}
          onError={() => {
            setFailed(true);
            done();
          }}
        />
      )}
      {failed && <span className="failed">Image unavailable</span>}
    </div>
  );
}
