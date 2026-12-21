'use client';
import { useEffect, useRef, useState } from 'react';
import type { Doc } from '@/engine/model';
import { loadPicture, pictureSvg } from '@/engine/picture';
import { svgUrl, thumbnail } from '@/lib/thumb';

/** True once the box is near the screen, so that only signs being looked at are drawn. */
function useNear<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const watch = new IntersectionObserver((e) => { if (e.some((v) => v.isIntersecting)) setNear(true); }, { rootMargin: '300px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [near]);
  return [ref, near] as const;
}

/** The picture of a sign: either a whole design, or one sign from the library. */
export function Thumb({ doc, id }: { doc?: Doc; id?: string }) {
  const [ref, near] = useNear<HTMLSpanElement>();
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!near) return;
    let live = true;
    const job = id ? loadPicture(id).then(() => svgUrl(pictureSvg(id)!)) : thumbnail(doc!);
    job.then((v) => { if (live) setSrc(v); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [near, doc, id]);
  return <span className="thumb" ref={ref}>{src ? <img src={src} alt="" /> : failed ? <small>Picture did not load</small> : null}</span>;
}
