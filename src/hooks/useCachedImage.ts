/**
 * Gives a component an object URL for a garment image, loaded only when it scrolls near
 * the screen. Depends on React and the cache-first image loader.
 */
import { useEffect, useRef, useState } from 'react';
import { loadGarmentImage } from '../lib/imageLoader';

/** Where an image is in loading. */
export type ImageState = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; url: string };

/**
 * Loads a cached garment image lazily.
 *
 * @param path - Storage path of the image.
 * @returns A ref to attach to the element that shows the image, and the load state.
 * @remarks An IntersectionObserver starts the load 300 px before the element is visible.
 * The object URL is revoked when the component unmounts or the path changes. Without
 * IntersectionObserver (very old browsers) the image loads immediately.
 */
export function useCachedImage<T extends Element>(path: string): { ref: React.RefObject<T | null>; state: ImageState } {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<ImageState>({ status: 'idle' });

  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: 'loading' });
    void loadGarmentImage(path).then((blob) => {
      if (cancelled) return;
      if (!blob) {
        setState({ status: 'failed' });
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      setState({ status: 'ready', url: objectUrl });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [near, path]);

  return { ref, state };
}
