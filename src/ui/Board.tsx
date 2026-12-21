import { useEffect, useMemo, useRef, useState } from 'react';
import type { Built } from '../engine/layout';
import { sceneToSvg } from '../engine/scene';
import { num } from '../engine/geom';
import { Canvas, type CanvasEdit } from './Canvas';
import { Seg } from './controls';
import { Parts } from './Parts';

type View = 'dimensions' | 'tiles' | 'plain';

/** The drawing is shown as an image, so nothing in the interface's styling can alter it. */
export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export interface HistoryControls { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }

interface Props {
  built: Built; title: [string, string][]; history: HistoryControls;
  edit?: CanvasEdit; names?: (id: string) => string;
  /** For signs built by the rules: the field last clicked, and what a click does. */
  part?: string; onPart?: (field: string) => void;
}

export function Board({ built, title, history, edit, names, part = '', onPart }: Props) {
  const [view, setView] = useState<View>('dimensions');
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState({ w: 640, h: 480 });
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = area.current!;
    const watch = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const url = useMemo(() => {
    let svg = sceneToSvg(built, { physical: true });
    if (view === 'tiles') {
      const line = Math.max(built.w, built.h) / 700;
      const boxes = built.tiles.map((t) => `<rect x="${num(t.x)}" y="${num(t.y)}" width="${num(t.w)}" height="${num(t.h)}" fill="none" stroke="#ff00ff" stroke-width="${num(line)}"/>`).join('');
      svg = svg.replace(/<\/svg>$/, `${boxes}</svg>`);
    }
    return svgUrl(svg);
  }, [built, view]);

  // Fit the sign inside the sheet, leaving the margins the dimension lines need.
  const fit = Math.max(40, Math.min(room.w - 76, ((room.h - 68) * built.w) / built.h));
  const width = fit * zoom;
  const size = (v: number) => (built.unit === 'in' ? `${+v.toFixed(2)} in` : `${Math.round(v * built.unitMm)} mm`);

  return (
    <section className="board" aria-label="Drawing">
      <div className="boardtools">
        <div className="seg history" role="group" aria-label="History">
          <button type="button" onClick={history.undo} disabled={!history.canUndo} title="Undo (Ctrl or Cmd Z)">Undo</button>
          <button type="button" onClick={history.redo} disabled={!history.canRedo} title="Redo (Ctrl or Cmd Shift Z)">Redo</button>
        </div>
        <Seg<View> label="View" className="views" value={view} onChange={setView} options={[['dimensions', 'Dimensions'], ['tiles', 'Tile outlines'], ['plain', 'Sign only']]} />
        <Seg label="Zoom" className="zoom" value="fit" onChange={(v: string) => setZoom(v === 'fit' ? 1 : Math.min(8, Math.max(0.25, zoom * (v === 'in' ? 1.25 : 0.8))))}
          options={[['out', '−'], ['fit', zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`], ['in', '+']]} />
      </div>
      <div className="sheet">
        <div className="drawing" ref={area}>
          <div className="signbox" style={{ width }}>
            <img src={url} alt={title[0][1]} width={width} height={(width * built.h) / built.w} draggable={false} />
            {edit && names && view !== 'tiles' && <Canvas handles={built.handles ?? []} w={built.w} h={built.h} width={width} edit={edit} names={names} />}
            {onPart && view !== 'tiles' && <Parts boxes={[...built.tiles, ...(built.picks ?? [])]} w={built.w} h={built.h} selected={part} onPick={onPart} />}
            {view === 'dimensions' && (
              <>
                <div className="dim across"><span>{size(built.w)}</span></div>
                <div className="dim down"><span>{size(built.h)}</span></div>
              </>
            )}
          </div>
        </div>
        {onPart && <p className="hint">Click any part of the sign to change it.</p>}
        <dl className="titleblock">
          {title.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}
