'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/** A box over the page. Escape, the cross or a click outside closes it. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className="cx-modal" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current!.close(); }}>
      <div className="cx-modal-top">
        <h2>{title}</h2>
        <button type="button" className="ib" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="x" size={16} /></button>
      </div>
      <div className="cx-modal-body">{children}</div>
    </dialog>
  );
}
