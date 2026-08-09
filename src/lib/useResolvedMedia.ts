import { useEffect, useState } from "react";
import { isIdbMedia, resolveMediaUrl } from "./media-store";

/**
 * Resolve stage media src for <img>/<video>.
 * idb: refs load async from IndexedDB; plain paths/data URLs resolve immediately.
 */
export function useResolvedMedia(src: string | undefined | null): string {
  const raw = src || "";
  const [url, setUrl] = useState(() => {
    if (!raw || isIdbMedia(raw)) return "";
    if (raw.startsWith("blob:")) return raw;
    return raw;
  });

  useEffect(() => {
    let cancelled = false;
    if (!raw) {
      setUrl("");
      return;
    }
    if (!isIdbMedia(raw)) {
      setUrl(raw);
      return;
    }
    setUrl("");
    void resolveMediaUrl(raw).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [raw]);

  return url;
}
