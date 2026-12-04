import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layer, Line, Stage } from 'react-konva';
import Konva from 'konva';
import { create } from 'zustand';

// Auf dem iPhone (Pixeldichte 3) genügt 2 – spürbar flüssiger beim Ziehen und Zoomen
if (typeof window !== 'undefined') Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

/** Mausposition in Weltkoordinaten (nur Computer; eigener Store, damit nur Lineale/Statusleiste neu zeichnen). */
export const useCursor = create<{ world: Vec2 | null }>(() => ({ world: null }));
/** Fingerposition beim Ziehen eines Möbels (Bildschirm) – für die Lupe. */
export const useDragPoint = create<{ p: { x: number; y: number } | null }>(() => ({ p: null }));

type MoveEv = { pointerId: number; pointerType: string; clientX: number; clientY: number; altKey: boolean; shiftKey: boolean };
import type { FurnitureItem, Vec2 } from '../model/types';
import { activeItems, selectedItem, useStore, type View } from '../store/useStore';
import { useValidation } from './validation';
import { useTheme } from '../ui/useTheme';
import {
  DimsLayer,
  DistanceLines,
  FixturesLayer,
  GridLayer,
  ItemNode,
  MeasureLines,
  RoomLabels,
  RoomsLayer,
  SelectionOverlay,
  SlopesLayer,
  WallsLayer,
  resizeHandles,
  rotationHandlePos,
  type ResizeEdge,
} from './PlanLayers';
import { sideDistances, snapAngle, snapItem, snapPoint, snapSegments, type SnapGuide } from './snap';
import { footprintParts } from '../checks/footprint';
import { isFloorCovering } from '../checks/validate';
import { add, dot, mul, openingGeometry, pointInPolygon, rotate, sub, v, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { drawingBounds } from '../render/planData';
import { haptic } from '../ui/haptics';
import { catalogById } from '../data/catalog';

export const stageRefGlobal: { current: Konva.Stage | null } = { current: null };

type Hit =
  | { kind: 'rotate'; id: string }
  | { kind: 'resize'; id: string; edge: ResizeEdge }
  | { kind: 'item'; id: string }
  | { kind: 'fixture'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'wall'; id: string }
  | { kind: 'room'; id: string }
  | null;

type Mode =
  | { t: 'idle' }
  | { t: 'pending'; start: Vec2; hit: Hit; dragOnMove: boolean; timer?: ReturnType<typeof setTimeout> }
  | { t: 'pan'; last: Vec2 }
  | { t: 'drag'; id: string; startWorld: Vec2; startItem: FurnitureItem; moved: boolean }
  | { t: 'rotate'; id: string; startItem: FurnitureItem; moved: boolean }
  | { t: 'resize'; id: string; edge: ResizeEdge; startWorld: Vec2; startItem: FurnitureItem; moved: boolean }
  | { t: 'pinch'; startDist: number; startMid: Vec2; startView: View }
  | { t: 'twist'; id: string; startItem: FurnitureItem; rot0: number; a0: number; moved: boolean; snapped: boolean };

export function fitView(w: number, h: number, pad = 28): View {
  const apt = useStore.getState().project.apartment;
  const bb = drawingBounds(apt);
  const extra = 10;
  const bw = bb.width + extra * 2;
  const bh = bb.height + extra * 2;
  const scale = Math.max(0.05, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh));
  return { scale, x: (w - bw * scale) / 2 - (bb.minX - extra) * scale, y: (h - bh * scale) / 2 - (bb.minY - extra) * scale };
}

export default function PlanCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const theme = useTheme();
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const view = useStore((s) => s.view);
  const viewport = useStore((s) => s.viewport);
  const prefs = useStore((s) => s.prefs);
  const selection = useStore((s) => s.selection);
  const sel = useStore(selectedItem);
  const tool = useStore((s) => s.tool);
  const measurements = useStore((s) => s.measurements);
  const pendingMeasure = useStore((s) => s.pendingMeasure);
  const dragging = useStore((s) => s.dragging);
  const liftedId = useStore((s) => s.liftedId);
  const loaded = useStore((s) => s.loaded);
  const validation = useValidation();
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  // Darstellungs-Maßstab für Texte/Griffe: folgt dem Zoom erst, wenn die Geste kurz ruht
  // (oder bei großen Sprüngen). Die Stage selbst skaliert sofort → flüssiges Zoomen ohne Neuaufbau.
  const [ls, setLs] = useState(view.scale);
  useEffect(() => {
    const r = view.scale / ls;
    if (r > 1.8 || r < 1 / 1.8) {
      setLs(view.scale);
      return;
    }
    if (r === 1) return;
    const t = setTimeout(() => setLs(view.scale), 160);
    return () => clearTimeout(t);
  }, [view.scale, ls]);

  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  const mode = useRef<Mode>({ t: 'idle' });
  const segsRef = useRef<ReturnType<typeof snapSegments> | null>(null);
  const fitted = useRef(false);
  const userMoved = useRef(false);

  // Größe beobachten
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      useStore.getState().setViewport(Math.round(r.width), Math.round(r.height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    stageRefGlobal.current = stageRef.current;
  });

  // Einpassen beim Start und bei Größenänderung, solange noch nicht manuell gezoomt/verschoben wurde
  useEffect(() => {
    if (!loaded || viewport.w < 50 || viewport.h < 50) return;
    if (fitted.current && userMoved.current) return;
    fitted.current = true;
    useStore.getState().setView(fitView(viewport.w, viewport.h));
  }, [loaded, viewport]);

  const toWorld = useCallback((p: Vec2): Vec2 => {
    const vw = useStore.getState().view;
    return { x: (p.x - vw.x) / vw.scale, y: (p.y - vw.y) / vw.scale };
  }, []);

  const localPoint = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = containerRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // ------------------------------------------------------------ Trefferprüfung
  const hitTest = useCallback((world: Vec2, touch: boolean): Hit => {
    const s = useStore.getState();
    const scale = s.view.scale;
    const list = activeItems(s);
    const cur = selectedItem(s);
    const slop = (touch ? 22 : 12) / scale;
    if (cur && !cur.locked) {
      const rh = rotationHandlePos(cur, scale);
      if (Math.hypot(world.x - rh.x, world.y - rh.y) < slop) return { kind: 'rotate', id: cur.id };
      for (const h of resizeHandles(cur, scale)) if (Math.hypot(world.x - h.p.x, world.y - h.p.y) < slop * 0.75) return { kind: 'resize', id: cur.id, edge: h.edge };
    }
    const inItem = (it: FurnitureItem, tol: number) => footprintParts(it).some((p) => pointInPolygon(world, p, tol));
    // ausgewähltes Möbel zuerst (leichter zu greifen)
    if (cur && inItem(cur, 6 / scale)) return { kind: 'item', id: cur.id };
    const ordered = [...list].reverse();
    for (const it of ordered) if (!isFloorCovering(it) && inItem(it, 2 / scale)) return { kind: 'item', id: it.id };
    // kleine Möbel: Radius um den Mittelpunkt
    for (const it of ordered) if (!isFloorCovering(it) && Math.max(it.width, it.depth) * scale < 30 && Math.hypot(world.x - it.x, world.y - it.y) < slop) return { kind: 'item', id: it.id };
    for (const it of ordered) if (isFloorCovering(it) && inItem(it, 0)) return { kind: 'item', id: it.id };
    const a = s.project.apartment;
    for (const f of a.fixtures) if (footprintParts(f).some((p) => pointInPolygon(world, p, 0))) return { kind: 'fixture', id: f.id };
    const wallById = new Map(a.walls.map((w) => [w.id, w]));
    for (const o of a.openings) {
      const w = wallById.get(o.wallId);
      if (w && pointInPolygon(world, openingGeometry(o, w).polygon, 3 / scale)) return { kind: 'opening', id: o.id };
    }
    for (const w of a.walls) for (const [t0, t1] of wallSolidIntervals(w, a.openings)) if (pointInPolygon(world, wallSegmentPolygon(w, t0, t1), 2 / scale)) return { kind: 'wall', id: w.id };
    for (const r of a.rooms) if (pointInPolygon(world, r.polygon, 0)) return { kind: 'room', id: r.id };
    return null;
  }, []);

  const applyHitSelection = (hit: Hit) => {
    const s = useStore.getState();
    if (!hit) return s.select(null);
    if (hit.kind === 'rotate' || hit.kind === 'resize') return;
    s.select({ kind: hit.kind, id: hit.id });
  };

  // ------------------------------------------------------------ Zeiger
  const startItemMode = (kind: 'drag' | 'rotate' | 'resize', id: string, world: Vec2, edge?: ResizeEdge) => {
    const it = activeItems(useStore.getState()).find((i) => i.id === id);
    if (!it || it.locked) {
      mode.current = { t: 'idle' };
      return;
    }
    segsRef.current = snapSegments(useStore.getState().project.apartment, activeItems(useStore.getState()), id);
    if (kind === 'drag') mode.current = { t: 'drag', id, startWorld: world, startItem: it, moved: false };
    else if (kind === 'rotate') mode.current = { t: 'rotate', id, startItem: it, moved: false };
    else mode.current = { t: 'resize', id, edge: edge!, startWorld: world, startItem: it, moved: false };
  };

  const beginEdit = () => {
    const s = useStore.getState();
    s.checkpoint();
    s.setDragging(true);
  };

  const cancelItemMode = () => {
    const m = mode.current;
    useStore.getState().setLiftedId(null);
    useStore.getState().setTrashHover(false);
    useDragPoint.setState({ p: null });
    if ((m.t === 'drag' || m.t === 'rotate' || m.t === 'resize' || m.t === 'twist') && m.moved) {
      const s = useStore.getState();
      const { x, y, rotation, width, depth } = m.startItem;
      s.updateItem(m.id, { x, y, rotation, width, depth }, { record: false });
      s.dropCheckpoint();
      s.setDragging(false);
    }
    setGuides([]);
  };

  const finishItemMode = () => {
    const m = mode.current;
    const st0 = useStore.getState();
    st0.setLiftedId(null);
    useDragPoint.setState({ p: null });
    if (m.t === 'drag' && m.moved && st0.trashHover) {
      // In den Papierkorb: erst zurück an den Ausgangsort (sauberer Verlauf), dann löschen
      const { x, y } = m.startItem;
      st0.updateItem(m.id, { x, y }, { record: false });
      st0.dropCheckpoint();
      st0.setDragging(false);
      st0.setTrashHover(false);
      st0.deleteItem(m.id);
      haptic('heavy');
      st0.showToast(`🗑️ ${m.startItem.name} gelöscht – ↶ macht es rückgängig`);
      setGuides([]);
      return;
    }
    st0.setTrashHover(false);
    if ((m.t === 'drag' || m.t === 'rotate' || m.t === 'resize' || m.t === 'twist') && m.moved) {
      const s = useStore.getState();
      s.setDragging(false);
      const it = activeItems(s).find((i) => i.id === m.id);
      if (it) {
        s.refreshRooms(); // Raumzuordnung aktualisieren, ohne zusätzlichen Verlaufsschritt
        s.setFlash({ itemId: it.id, text: 'Passt!' });
      }
    }
    setGuides([]);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    stopViewAnimation();
    const el = containerRef.current!;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      /* synthetische Events */
    }
    const p = localPoint(e);
    pointers.current.set(e.pointerId, { ...p, type: e.pointerType });
    const s = useStore.getState();

    if (pointers.current.size === 2) {
      // Zwei Finger auf dem ausgewählten Möbel (oder während es gezogen wird): frei drehen
      const m0 = mode.current;
      const selId = s.selection?.kind === 'item' ? s.selection.id : null;
      const [f1, f2] = [...pointers.current.values()];
      const midW = toWorld({ x: (f1.x + f2.x) / 2, y: (f1.y + f2.y) / 2 });
      const selItem = selId ? activeItems(s).find((i) => i.id === selId) : undefined;
      // Finger „umfassen“ das ausgewählte Möbel (Mitte zwischen den Fingern liegt darauf)?
      const straddles = !!selItem && footprintParts(selItem).some((part) => pointInPolygon(midW, part, 25 / s.view.scale));
      const editing = m0.t === 'drag' || m0.t === 'rotate' || m0.t === 'resize' ? m0 : null;
      const twistId = editing ? editing.id : (m0.t === 'pending' && m0.hit?.kind === 'item' && m0.hit.id === selId) || straddles ? selId : null;
      const twistItem = twistId ? activeItems(s).find((i) => i.id === twistId) : undefined;
      if (twistItem && !twistItem.locked && e.pointerType !== 'mouse') {
        if (m0.t === 'pending' && m0.timer) clearTimeout(m0.timer);
        const [a, b] = [...pointers.current.values()];
        mode.current = { t: 'twist', id: twistItem.id, startItem: editing ? editing.startItem : twistItem, rot0: twistItem.rotation, a0: Math.atan2(b.y - a.y, b.x - a.x), moved: !!editing?.moved, snapped: false };
        setGuides([]);
        useDragPoint.setState({ p: null });
        return;
      }
      // sonst: laufende Bearbeitung abbrechen, Pinch starten
      if (mode.current.t === 'pending' && mode.current.timer) clearTimeout(mode.current.timer);
      cancelItemMode();
      const [a, b] = [...pointers.current.values()];
      mode.current = { t: 'pinch', startDist: Math.hypot(a.x - b.x, a.y - b.y), startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, startView: s.view };
      return;
    }
    if (pointers.current.size > 2) return;

    if (e.pointerType === 'mouse' && e.button !== 0) {
      mode.current = { t: 'pan', last: p };
      return;
    }

    const world = toWorld(p);
    const touch = e.pointerType !== 'mouse';
    if (s.tool === 'measure') {
      mode.current = { t: 'pending', start: p, hit: null, dragOnMove: false };
      return;
    }
    const hit = hitTest(world, touch);
    if (hit?.kind === 'rotate' || hit?.kind === 'resize') {
      startItemMode(hit.kind, hit.id, world, hit.kind === 'resize' ? hit.edge : undefined);
      return;
    }
    if (hit?.kind === 'item') {
      const alreadySelected = s.selection?.kind === 'item' && s.selection.id === hit.id;
      if (!touch || alreadySelected) {
        if (!touch && !alreadySelected) s.select({ kind: 'item', id: hit.id });
        mode.current = { t: 'pending', start: p, hit, dragOnMove: true };
        return;
      }
      // Touch auf nicht ausgewähltes Möbel: Tippen wählt aus, langes Drücken startet Verschieben, Wischen verschiebt die Ansicht
      const timer = setTimeout(() => {
        if (mode.current.t !== 'pending') return;
        useStore.getState().select({ kind: 'item', id: hit.id });
        useStore.getState().setLiftedId(hit.id);
        haptic('medium');
        startItemMode('drag', hit.id, world);
      }, 320);
      mode.current = { t: 'pending', start: p, hit, dragOnMove: false, timer };
      return;
    }
    mode.current = { t: 'pending', start: p, hit, dragOnMove: false };
  };

  // Bewegungen pro Bildschirm-Frame bündeln (120-Hz-Displays liefern sonst doppelt so viele Updates)
  const pendingMoves = useRef(new Map<number, MoveEv>());
  const lastSnap = useRef(false);
  const rafId = useRef(0);
  const flushMoves = () => {
    if (rafId.current) cancelAnimationFrame(rafId.current);
    rafId.current = 0;
    const list = [...pendingMoves.current.values()];
    pendingMoves.current.clear();
    for (const ev of list) processMove(ev);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    pendingMoves.current.set(e.pointerId, { pointerId: e.pointerId, pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY, altKey: e.altKey, shiftKey: e.shiftKey });
    if (!rafId.current) rafId.current = requestAnimationFrame(flushMoves);
  };

  const processMove = (e: MoveEv) => {
    const p = localPoint(e);
    const s = useStore.getState();
    if (e.pointerType === 'mouse') useCursor.setState({ world: toWorld(p) });
    if (s.tool === 'measure' && e.pointerType === 'mouse' && s.pendingMeasure) {
      setCursor(snapPoint(toWorld(p), s.project.apartment, activeItems(s), 12 / s.view.scale));
    }
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { ...p, type: e.pointerType });
    const m = mode.current;

    if (m.t === 'pinch') {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return;
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sv = m.startView;
      userMoved.current = true;
      const scale = clampScale(sv.scale * (dist / Math.max(m.startDist, 1)));
      const w0 = { x: (m.startMid.x - sv.x) / sv.scale, y: (m.startMid.y - sv.y) / sv.scale };
      s.setView({ scale, x: mid.x - w0.x * scale, y: mid.y - w0.y * scale });
      return;
    }
    if (m.t === 'twist') {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return;
      const [a, b] = pts;
      const delta = ((Math.atan2(b.y - a.y, b.x - a.x) - m.a0) * 180) / Math.PI;
      if (!m.moved && Math.abs(delta) < 3) return;
      if (!m.moved) {
        m.moved = true;
        beginEdit();
      }
      s.setLiftedId(m.id);
      let r = m.rot0 + delta;
      const nearest = Math.round(r / 90) * 90;
      const snapped = Math.abs(r - nearest) < 7;
      if (snapped) r = nearest;
      else r = Math.round(r);
      if (snapped && !m.snapped) haptic('light');
      m.snapped = snapped;
      s.updateItem(m.id, { rotation: r }, { record: false });
      return;
    }
    if (m.t === 'pending') {
      const moved = Math.hypot(p.x - m.start.x, p.y - m.start.y);
      const threshold = e.pointerType === 'mouse' ? 3 : 7;
      if (moved < threshold) return;
      if (m.timer) clearTimeout(m.timer);
      if (s.tool === 'measure') {
        mode.current = { t: 'pan', last: m.start };
      } else if (m.dragOnMove && m.hit?.kind === 'item') {
        startItemMode('drag', m.hit.id, toWorld(m.start));
      } else {
        mode.current = { t: 'pan', last: m.start };
      }
    }
    const m2 = mode.current;
    if (m2.t === 'pan') {
      userMoved.current = true;
      s.setView({ ...s.view, x: s.view.x + p.x - m2.last.x, y: s.view.y + p.y - m2.last.y });
      m2.last = p;
      return;
    }
    const world = toWorld(p);
    const fine = e.altKey;
    if (m2.t === 'drag') {
      if (!m2.moved) {
        m2.moved = true;
        beginEdit();
        s.setLiftedId(m2.id);
      }
      const st = m2.startItem;
      let x = st.x + (world.x - m2.startWorld.x);
      let y = st.y + (world.y - m2.startWorld.y);
      let g: SnapGuide[] = [];
      if (s.prefs.snap && !fine && segsRef.current) {
        const r = snapItem({ ...st, x, y }, segsRef.current, Math.min(14, 11 / s.view.scale), s.prefs.grid);
        x = r.x;
        y = r.y;
        g = r.guides;
      } else {
        x = Math.round(x * 10) / 10;
        y = Math.round(y * 10) / 10;
      }
      setGuides(g);
      // kurzes Klicken, sobald das Möbel an einer Kante einrastet
      const snapNow = g.length > 0;
      if (snapNow && !lastSnap.current) haptic('light');
      lastSnap.current = snapNow;
      if (e.pointerType !== 'mouse') useDragPoint.setState({ p: { x: e.clientX, y: e.clientY } });
      s.updateItem(m2.id, { x, y }, { record: false });
      s.setTrashHover(overTrash(e.clientX, e.clientY));
    } else if (m2.t === 'rotate') {
      if (!m2.moved) {
        m2.moved = true;
        beginEdit();
      }
      const st = m2.startItem;
      const ang = (Math.atan2(world.y - st.y, world.x - st.x) * 180) / Math.PI + 90;
      s.updateItem(m2.id, { rotation: snapAngle(ang, e.shiftKey) }, { record: false });
    } else if (m2.t === 'resize') {
      if (!m2.moved) {
        m2.moved = true;
        beginEdit();
      }
      const st = m2.startItem;
      const ux = rotate(v(1, 0), st.rotation);
      const uy = rotate(v(0, 1), st.rotation);
      const n = m2.edge === 'r' ? ux : m2.edge === 'l' ? mul(ux, -1) : m2.edge === 'b' ? uy : mul(uy, -1);
      let delta = dot(sub(world, m2.startWorld), n);
      const base = m2.edge === 'r' || m2.edge === 'l' ? st.width : st.depth;
      const step = s.prefs.grid || 1;
      const size = Math.max(10, Math.round((base + delta) / step) * step);
      delta = size - base;
      const c = add(v(st.x, st.y), mul(n, delta / 2));
      if (m2.edge === 'r' || m2.edge === 'l') s.updateItem(m2.id, { width: size, x: c.x, y: c.y }, { record: false });
      else s.updateItem(m2.id, { depth: size, x: c.x, y: c.y }, { record: false });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    flushMoves();
    const p = localPoint(e);
    const m = mode.current;
    const s = useStore.getState();
    pointers.current.delete(e.pointerId);
    if (m.t === 'twist') {
      finishItemMode();
      mode.current = { t: 'idle' };
      return;
    }
    if (m.t === 'pinch') {
      if (pointers.current.size === 1) {
        const rest = [...pointers.current.values()][0];
        mode.current = { t: 'pan', last: rest };
      } else mode.current = { t: 'idle' };
      return;
    }
    if (m.t === 'pending') {
      if (m.timer) clearTimeout(m.timer);
      if (s.tool === 'measure') {
        const w = snapPoint(toWorld(p), s.project.apartment, activeItems(s), (e.pointerType === 'mouse' ? 12 : 20) / s.view.scale);
        if (!s.pendingMeasure) s.setPendingMeasure(w);
        else {
          s.addMeasurement(s.pendingMeasure, w);
          setCursor(null);
        }
      } else applyHitSelection(m.hit);
    } else if (m.t === 'drag' || m.t === 'rotate' || m.t === 'resize') {
      finishItemMode();
    }
    if (pointers.current.size === 0) mode.current = { t: 'idle' };
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    flushMoves();
    pointers.current.delete(e.pointerId);
    const m = mode.current;
    if (m.t === 'pending' && m.timer) clearTimeout(m.timer);
    if (m.t === 'drag' || m.t === 'rotate' || m.t === 'resize' || m.t === 'twist') finishItemMode();
    if (pointers.current.size === 0 || m.t === 'twist') mode.current = { t: 'idle' };
  };

  // Mausrad / Trackpad
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopViewAnimation();
      userMoved.current = true;
      const s = useStore.getState();
      const r = el.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      const isMouseWheel = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 60 && e.deltaX === 0 && Number.isInteger(e.deltaY));
      if (e.ctrlKey || e.metaKey || isMouseWheel) {
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018) * (e.deltaMode === 1 ? 30 : 1));
        zoomAt(p, factor);
      } else {
        s.setView({ ...s.view, x: s.view.x - e.deltaX, y: s.view.y - e.deltaY });
      }
    };
    // Safari (macOS Trackpad) Pinch-Gesten
    let gStart = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gStart = useStore.getState().view.scale;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      if (pointers.current.size > 0) return; // iOS: Pointer-Pinch übernimmt
      const ge = e as Event & { scale: number; clientX: number; clientY: number };
      const s = useStore.getState();
      const r = el.getBoundingClientRect();
      const p = { x: ge.clientX - r.left, y: ge.clientY - r.top };
      zoomAt(p, clampScale(gStart * ge.scale) / s.view.scale);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart as EventListener, { passive: false } as AddEventListenerOptions);
    el.addEventListener('gesturechange', onGestureChange as EventListener, { passive: false } as AddEventListenerOptions);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart as EventListener);
      el.removeEventListener('gesturechange', onGestureChange as EventListener);
    };
  }, []);

  // Drag & Drop aus der Bibliothek (Desktop)
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/x-wohnplaner-catalog');
    if (!id) return;
    const s = useStore.getState();
    const entry = catalogById(id, s.project.customCatalog);
    if (!entry) return;
    s.addItem(entry, toWorld(localPoint(e)));
  };

  // Abstände
  const distanceRays = useMemo(() => {
    if (!sel || !prefs.showDistances || isFloorCovering(sel)) return [];
    const segs = snapSegments(apt, items, sel.id);
    return sideDistances(sel, segs);
  }, [sel, prefs.showDistances, apt, items]);

  const fixtureSel = selection?.kind === 'fixture' ? selection.id : undefined;
  const roomSel = selection?.kind === 'room' ? selection.id : undefined;
  const showHandles = !!sel && !sel.locked && tool === 'select';

  return (
    <div
      ref={containerRef}
      className="plan-canvas absolute inset-0 select-none"
      style={{ touchAction: 'none', background: theme.bg, cursor: tool === 'measure' ? 'crosshair' : 'default' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        setCursor(null);
        useCursor.setState({ world: null });
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      data-testid="plan"
    >
      <Stage ref={stageRef} width={viewport.w} height={viewport.h} scaleX={view.scale} scaleY={view.scale} x={view.x} y={view.y} listening={false}>
        <Layer listening={false}>
          <RoomsLayer apt={apt} theme={theme} selectedRoom={roomSel} />
          {prefs.grid > 0 && <GridLayer apt={apt} spacing={prefs.grid} scale={ls} theme={theme} />}
          {prefs.showSlopes && <SlopesLayer apt={apt} theme={theme} scale={ls} showLabels={prefs.showLabels} />}
          <FixturesLayer fixtures={apt.fixtures} theme={theme} selectedId={fixtureSel} />
          <WallsLayer apt={apt} theme={theme} scale={ls} selected={selection} />
          <DimsLayer apt={apt} theme={theme} scale={ls} showDims={prefs.showDims} editable={false} />
        </Layer>
        <Layer listening={false}>
          {items
            .slice()
            .sort((a, b) => Number(!isFloorCovering(a)) - Number(!isFloorCovering(b)) || a.z - b.z)
            .map((it) => (
              <ItemNode
                key={it.id}
                it={it}
                theme={theme}
                scale={ls}
                severity={prefs.showChecks ? (validation.worst.get(it.id) === 'info' ? undefined : validation.worst.get(it.id)) : undefined}
                selected={sel?.id === it.id}
                lifted={liftedId === it.id}
                showLabel={prefs.showLabels}
              />
            ))}
        </Layer>
        <Layer listening={false}>
          {prefs.showLabels && <RoomLabels apt={apt} theme={theme} scale={ls} showDims={prefs.showDims} />}
          {sel && <SelectionOverlay it={sel} theme={theme} scale={ls} showHandles={showHandles} />}
          {distanceRays.length > 0 && !dragging && <DistanceLines rays={distanceRays} theme={theme} scale={ls} />}
          {dragging && sel && prefs.showDistances && <DistanceLines rays={sideDistances(sel, segsRef.current ?? [])} theme={theme} scale={ls} />}
          {guides.map((g, i) => (
            <Line key={i} points={[g.a.x, g.a.y, g.b.x, g.b.y]} stroke={theme.snap} strokeWidth={1.5} dash={[6, 4]} strokeScaleEnabled={false} />
          ))}
          <MeasureLines list={measurements} pending={pendingMeasure} cursor={cursor} theme={theme} scale={ls} />
        </Layer>
      </Stage>
    </div>
  );
}

/** Liegt ein Bildschirmpunkt über dem Papierkorb? */
export function overTrash(cx: number, cy: number): boolean {
  const el = document.getElementById('trash-zone');
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const pad = 18;
  return cx >= r.left - pad && cx <= r.right + pad && cy >= r.top - pad && cy <= r.bottom + pad;
}

/** Bildschirmpunkt → Weltkoordinate im 2D-Plan (oder null, wenn außerhalb). */
export function clientToPlan(cx: number, cy: number): Vec2 | null {
  const el = document.querySelector('[data-testid=plan]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
  const v = useStore.getState().view;
  return { x: (cx - r.left - v.x) / v.scale, y: (cy - r.top - v.y) / v.scale };
}

export function clampScale(s: number) {
  return Math.max(0.08, Math.min(8, s));
}

export function zoomAt(p: Vec2, factor: number) {
  const s = useStore.getState();
  const vw = s.view;
  const scale = clampScale(vw.scale * factor);
  const wx = (p.x - vw.x) / vw.scale;
  const wy = (p.y - vw.y) / vw.scale;
  s.setView({ scale, x: p.x - wx * scale, y: p.y - wy * scale });
}

export function zoomCenter(factor: number) {
  const { viewport } = useStore.getState();
  zoomAt({ x: viewport.w / 2, y: viewport.h / 2 }, factor);
}

export function centerOn(p: Vec2) {
  const s = useStore.getState();
  const scale = Math.max(s.view.scale, 0.9);
  animateView({ scale, x: s.viewport.w / 2 - p.x * scale, y: s.viewport.h * 0.38 - p.y * scale });
}

let anim = 0;
export function stopViewAnimation() {
  if (anim) cancelAnimationFrame(anim);
  anim = 0;
}

/** Federnde Kamerafahrt (leichtes Überschwingen), bricht bei Berührung ab. */
export function animateView(to: View, duration = 520) {
  stopViewAnimation();
  const s = useStore.getState();
  const from = s.view;
  const { w, h } = s.viewport;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !w) return s.setView(to);
  const c0 = { x: (w / 2 - from.x) / from.scale, y: (h / 2 - from.y) / from.scale };
  const c1 = { x: (w / 2 - to.x) / to.scale, y: (h / 2 - to.y) / to.scale };
  const t0 = performance.now();
  const ease = (t: number) => {
    const c = 1.2;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / duration);
    const k = ease(t);
    const scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * k);
    const cx = c0.x + (c1.x - c0.x) * k;
    const cy = c0.y + (c1.y - c0.y) * k;
    useStore.getState().setView({ scale, x: w / 2 - cx * scale, y: h / 2 - cy * scale });
    if (t < 1) anim = requestAnimationFrame(step);
    else {
      anim = 0;
      useStore.getState().setView(to);
    }
  };
  anim = requestAnimationFrame(step);
}
