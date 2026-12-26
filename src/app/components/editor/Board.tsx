/** The drawing board: a keyboard- and pointer-operable SVG with a 0.5-unit snap grid. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { area } from '../../../game/geometry/area';
import type { Point } from '../../../game/geometry/types';
import { addPoint, clampToBoard, movePoint, rectLayer, removePoint, vertexAt, type CustomMaterial, type Layer } from '../../../game/editor/model';
import type { LayerName } from '../../../game/editor/validate';
import { BOARD } from '../../../game/levels/levelTypes';

export type Tool = 'poly' | 'rect';

interface Props {
  plank: Layer;
  target: Layer;
  material: CustomMaterial;
  active: LayerName;
  tool: Tool;
  onLayer: (name: LayerName, layer: Layer) => void;
  announce: (text: string, key?: string) => void;
  describedBy: string;
}

const M = 0.6;
const VIEW = `${-M} ${-M} ${BOARD.width + 2 * M} ${BOARD.height + 2 * M}`;
const HIT = 0.5;
const fmt = (v: number) => String(v);
const path = (pts: readonly Point[], closed: boolean) => (pts.length ? `M${pts.map((p) => p.join(',')).join('L')}${closed ? 'Z' : ''}` : '');
const startCursor = (l: Layer, name: LayerName): Point => l.pts[l.pts.length - 1] ?? (name === 'plank' ? [6, 13] : [6, 5]);
const nth = (i: number) => `corner ${i + 1}`;

export function Board({ plank, target, material, active, tool, onLayer, announce, describedBy }: Props) {
  const layerOf = active === 'plank' ? plank : target;
  const svg = useRef<SVGSVGElement>(null);
  const [cursor, setCursor] = useState<Point>(() => startCursor(layerOf, active));
  const [grab, setGrab] = useState<{ i: number; from: Point } | null>(null);
  const [rectA, setRectA] = useState<Point | null>(null);
  const pointerDrag = useRef(false);
  const rectDrag = useRef(false);
  const dragged = useRef(false);

  // Changing layer or tool starts fresh from a sensible spot.
  useEffect(() => {
    setCursor(startCursor(layerOf, active));
    setGrab(null);
    setRectA(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tool]);

  const set = (l: Layer) => onLayer(active, l);

  const toBoard = (e: PointerEvent): { snapped: Point; hit: number } => {
    const el = svg.current!;
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = el.getScreenCTM();
    const raw = m ? pt.matrixTransform(m.inverse()) : pt;
    const hit = vertexAt(layerOf.pts, [raw.x, raw.y], HIT);
    return { snapped: hit >= 0 ? layerOf.pts[hit] : clampToBoard([raw.x, raw.y]), hit };
  };

  /** Enter / tap at p. `hit` is a vertex index when p is on a corner of this layer. */
  const act = (p: Point, hit: number): boolean => {
    if (grab) {
      setGrab(null);
      announce(`${nth(grab.i)} placed at ${p[0]}, ${p[1]}`, 'act');
      return false;
    }
    if (tool === 'rect') {
      if (!rectA) {
        setRectA(p);
        announce(`First corner at ${p[0]}, ${p[1]}. Move to the opposite corner and press Enter`, 'act');
        return true;
      }
      const l = rectLayer(rectA, p);
      if (!l) {
        announce('The corners must differ both across and down', 'act');
        return false;
      }
      set(l);
      setRectA(null);
      const [a, b] = [l.pts[0], l.pts[2]];
      announce(`Rectangle ${b[0] - a[0]} by ${b[1] - a[1]} drawn, area ${(b[0] - a[0]) * (b[1] - a[1])}`, 'act');
      return false;
    }
    if (hit >= 0 && !(hit === 0 && !layerOf.closed && layerOf.pts.length >= 3)) {
      setGrab({ i: hit, from: layerOf.pts[hit] });
      announce(`${nth(hit)} picked up. Arrow keys move it, Enter drops it, Delete removes it`, 'act');
      return true;
    }
    const { layer, note } = addPoint(layerOf, p);
    if (note === 'ignored') {
      announce(layerOf.closed ? 'Place the cursor on an edge to add a corner, or on a corner to pick it up' : 'A corner is already there', 'act');
      return false;
    }
    if (note === 'full') {
      announce('The shape has the maximum number of corners', 'act');
      return false;
    }
    set(layer);
    announce(
      note === 'closed'
        ? `Shape closed, area ${area(layer.pts)}`
        : note === 'inserted'
          ? `Corner added on the edge at ${p[0]}, ${p[1]}`
          : `${nth(layer.pts.length - 1)} placed at ${p[0]}, ${p[1]}${layer.pts.length >= 3 ? '. Move to corner 1 and press Enter to close' : ''}`,
      'act',
    );
    return false;
  };

  const remove = () => {
    const i = grab ? grab.i : vertexAt(layerOf.pts, cursor, 0.01);
    const idx = i >= 0 ? i : layerOf.closed ? -1 : layerOf.pts.length - 1;
    if (idx < 0) return announce('No corner here. Put the cursor on a corner to delete it', 'act');
    const next = removePoint(layerOf, idx);
    if (!next) return announce('A closed shape needs at least 3 corners', 'act');
    setGrab(null);
    set(next);
    announce(`${nth(idx)} removed. ${next.pts.length} corner${next.pts.length === 1 ? '' : 's'} left`, 'act');
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 2 : 0.5;
    const d: Record<string, Point> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) {
      e.preventDefault();
      const next = clampToBoard([cursor[0] + d[e.key][0], cursor[1] + d[e.key][1]]);
      setCursor(next);
      if (grab) set(movePoint(layerOf, grab.i, next));
      const at = vertexAt(layerOf.pts, next, 0.01);
      const where = at < 0 ? '' : at === 0 && !layerOf.closed && layerOf.pts.length >= 3 ? ', first corner: Enter closes the shape' : `, on ${nth(at)}`;
      announce(`${next[0]}, ${next[1]}${where}`, 'cursor');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      act(cursor, vertexAt(layerOf.pts, cursor, 0.01));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove();
    } else if (e.key === 'Escape') {
      if (grab) {
        set(movePoint(layerOf, grab.i, grab.from));
        setCursor(grab.from);
        setGrab(null);
        announce('Move cancelled', 'act');
      } else if (rectA) {
        setRectA(null);
        announce('Rectangle cancelled', 'act');
      }
    } else if ((e.key === '[' || e.key === ']') && layerOf.pts.length) {
      e.preventDefault();
      const cur = vertexAt(layerOf.pts, cursor, 0.01);
      const n = layerOf.pts.length;
      const i = cur < 0 ? (e.key === ']' ? 0 : n - 1) : (cur + (e.key === ']' ? 1 : n - 1)) % n;
      setCursor(layerOf.pts[i]);
      announce(`${nth(i)} of ${n}, ${layerOf.pts[i][0]}, ${layerOf.pts[i][1]}`, 'cursor');
    }
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    svg.current?.focus({ preventScroll: true });
    const { snapped, hit } = toBoard(e);
    setCursor(snapped);
    dragged.current = false;
    // A tap while a corner is held (picked up by an earlier tap) puts it down right here.
    if (grab && tool === 'poly' && (hit < 0 || hit === grab.i)) set(movePoint(layerOf, grab.i, snapped));
    svg.current?.setPointerCapture(e.pointerId);
    if (tool === 'rect' && !rectA) rectDrag.current = true;
    pointerDrag.current = act(snapped, hit) && tool === 'poly';
  };
  const move = (e: PointerEvent) => {
    const { snapped } = toBoard(e);
    if (snapped[0] === cursor[0] && snapped[1] === cursor[1]) return;
    setCursor(snapped);
    if (pointerDrag.current) dragged.current = true;
    if (pointerDrag.current && grab) set(movePoint(layerOf, grab.i, snapped));
  };
  const up = (e: PointerEvent) => {
    if (pointerDrag.current) {
      pointerDrag.current = false;
      if (grab && !dragged.current) announce(`${nth(grab.i)} picked up. Tap again to put it down, or use the arrow keys`, 'act');
      else {
        if (grab) announce(`${nth(grab.i)} placed at ${cursor[0]}, ${cursor[1]}`, 'act');
        setGrab(null);
      }
    }
    if (rectDrag.current) {
      rectDrag.current = false;
      const { snapped } = toBoard(e);
      if (rectA && (snapped[0] !== rectA[0] || snapped[1] !== rectA[1])) act(snapped, -1);
    }
  };

  const shown = [
    { name: 'plank' as const, layer: plank },
    { name: 'target' as const, layer: target },
  ];
  const pending = rectA && tool === 'rect' ? rectLayer(rectA, cursor) : null;
  const rubber = !layerOf.closed && layerOf.pts.length && tool === 'poly' ? [layerOf.pts[layerOf.pts.length - 1], cursor] : null;
  const vertices = layerOf.pts;

  return (
    <svg
      ref={svg}
      className="board"
      viewBox={VIEW}
      tabIndex={0}
      role="application"
      aria-label={`Drawing board, ${active} layer, ${tool === 'rect' ? 'rectangle' : 'polygon'} tool. Cursor at ${cursor[0]}, ${cursor[1]}`}
      aria-describedby={describedBy}
      onKeyDown={onKey}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <defs>
        <pattern id="g1" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M1 0H0V1" className="board__grid" />
        </pattern>
        <pattern id="g05" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
          <path d="M0.5 0H0V0.5" className="board__grid board__grid--fine" />
        </pattern>
      </defs>
      <rect className="board__bg" x={0} y={0} width={BOARD.width} height={BOARD.height} />
      <rect x={0} y={0} width={BOARD.width} height={BOARD.height} fill="url(#g05)" />
      <rect x={0} y={0} width={BOARD.width} height={BOARD.height} fill="url(#g1)" />
      <rect className="board__edge" x={0} y={0} width={BOARD.width} height={BOARD.height} />
      {shown.map(({ name, layer }) => (
        <path
          key={name}
          d={path(layer.pts, layer.closed)}
          className={`shape shape--${name} ${name === 'plank' ? `shape--${material}` : ''} ${name === active ? '' : 'shape--dim'} ${layer.closed ? '' : 'shape--open'}`}
        />
      ))}
      {pending && <path d={path(pending.pts, true)} className="shape shape--pending" />}
      {rubber && <path d={path(rubber, false)} className="shape shape--rubber" />}
      {vertices.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={grab?.i === i ? 0.3 : i === 0 && !layerOf.closed ? 0.26 : 0.17} className={`vertex ${grab?.i === i ? 'vertex--grab' : ''}`} />
      ))}
      {rectA && <circle cx={rectA[0]} cy={rectA[1]} r={0.22} className="vertex vertex--grab" />}
      <g className="cursor" transform={`translate(${fmt(cursor[0])} ${fmt(cursor[1])})`}>
        <circle r={0.34} />
        <path d="M-0.55 0H-0.2M0.2 0H0.55M0 -0.55V-0.2M0 0.2V0.55" />
      </g>
    </svg>
  );
}
