import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { activeItems, selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { snapItem, snapSegments } from '../editor/snap';
import { labelPoint } from '../render/planData';
import { openingGeometry, pointInPolygon, distPointSegment, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { ceilingAt, isFloorCovering, roomAt } from '../checks/validate';
import { footprintParts } from '../checks/footprint';
import { M, apartmentCenter, buildWalls, ceilingGeometry, doorLeaf, floorGeometry, roofWindowGeometry, slopeGeometries } from './build';
import { FurnitureMesh, mat } from './Furniture3D';
import type { Apartment, FurnitureItem, Vec2 } from '../model/types';
import { cx } from '../ui/components';

type CamGoal = { pos: THREE.Vector3; target: THREE.Vector3; key: number } | null;

const FLOOR: Record<string, string> = {
  living: '#d2b48c',
  bedroom: '#d2b48c',
  office: '#d2b48c',
  hall: '#d2b48c',
  kitchen: '#e6e3dd',
  bath: '#e3e8ec',
  wc: '#e3e8ec',
  balcony: '#c9bba0',
  stairwell: '#bdb8af',
};

const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!geos.length) return null;
  const norm = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    return n;
  });
  return mergeGeometries(norm, false);
}

// ---------------------------------------------------------------- Wohnung (statisch, zusammengefasst)
function Apartment3D({ cut, showCeiling, pastel }: { cut: boolean; showCeiling: boolean; pastel: boolean }) {
  const apt = useStore((s) => s.project.apartment);
  const clip = useMemo(() => (cut ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.25)] : []), [cut]);
  const geo = useMemo(() => {
    const parts = buildWalls(apt);
    return {
      walls: merge(parts.solid),
      glass: merge(parts.glass.map((g) => g.geo)),
      slopes: merge(apt.slopes.flatMap((s) => slopeGeometries(apt, s))),
      roofWins: merge(apt.openings.filter((o) => o.kind === 'roofWindow').map((o) => roofWindowGeometry(apt, o)).filter(Boolean) as THREE.BufferGeometry[]),
      ceiling: merge(apt.rooms.filter((r) => r.type !== 'balcony').map(ceilingGeometry).filter(Boolean) as THREE.BufferGeometry[]),
      floors: apt.rooms.map((r) => ({ r, g: floorGeometry(r) })),
      doors: parts.doors,
    };
  }, [apt]);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pastel ? '#f6f1ff' : '#f2f0eb', roughness: 0.95, clippingPlanes: clip, side: THREE.DoubleSide }), [clip, pastel]);
  const slopeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pastel ? '#ffe9e2' : '#f6f4f0', roughness: 0.95, side: THREE.DoubleSide, clippingPlanes: clip }), [clip, pastel]);
  const ceilMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 1, side: THREE.DoubleSide }), []);
  const glassMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#bfe0ff', transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, clippingPlanes: clip }), [clip]);
  const leafMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, clippingPlanes: clip }), [clip]);
  const wood = pastel ? '#e8cfae' : '#d2b48c';
  return (
    <group>
      {geo.floors.map(({ r, g }) => g && <mesh key={r.id} geometry={g} receiveShadow material={mat(FLOOR[r.type] === '#d2b48c' ? wood : FLOOR[r.type] ?? '#ccc')} />)}
      {geo.walls && <mesh geometry={geo.walls} material={wallMat} castShadow receiveShadow />}
      {geo.glass && <mesh geometry={geo.glass} material={glassMat} />}
      {geo.doors.map(({ opening, wall }) => {
        const leaf = doorLeaf(opening, wall);
        return (
          <mesh key={opening.id} position={leaf.pos} rotation={[0, leaf.rotY, 0]} material={opening.kind === 'balconyDoor' ? glassMat : leafMat}>
            <boxGeometry args={leaf.size} />
          </mesh>
        );
      })}
      {geo.slopes && <mesh geometry={geo.slopes} material={slopeMat} receiveShadow />}
      {geo.roofWins && <mesh geometry={geo.roofWins} material={glassMat} />}
      {showCeiling && geo.ceiling && <mesh geometry={geo.ceiling} material={ceilMat} />}
    </group>
  );
}

function Items3D({ onItemDown, shadows }: { onItemDown: (it: FurnitureItem, e: ThreeEvent<PointerEvent>) => void; shadows: boolean }) {
  const items = useStore(activeItems);
  const fixtures = useStore((s) => s.project.apartment.fixtures);
  const sel = useStore((s) => (s.selection?.kind === 'item' ? s.selection.id : null));
  const showChecks = useStore((s) => s.prefs.showChecks);
  const v = useValidation();
  return (
    <group>
      {fixtures.map((f) => (
        <FurnitureMesh key={f.id} it={f} shadows={shadows} />
      ))}
      {items.map((it) => {
        const w = v.worst.get(it.id);
        const state = sel === it.id ? 'selected' : showChecks && (w === 'error' || w === 'warning') ? w : null;
        return <FurnitureMesh key={it.id} it={it} state={state} shadows={shadows} onDown={(e) => onItemDown(it, e as ThreeEvent<PointerEvent>)} />;
      })}
    </group>
  );
}

/** Federnde Kamerafahrt zu einem Ziel. */
function CameraRig({ goal, controls }: { goal: CamGoal; controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera, invalidate } = useThree();
  const active = useRef<CamGoal>(null);
  const vel = useRef({ p: new THREE.Vector3(), t: new THREE.Vector3() });
  useEffect(() => {
    active.current = goal;
    vel.current.p.set(0, 0, 0);
    vel.current.t.set(0, 0, 0);
    invalidate();
  }, [goal, invalidate]);
  useFrame((_, dt) => {
    const g = active.current;
    const c = controls.current;
    if (!g || !c) return;
    const k = 120;
    const damp = 2 * Math.sqrt(k) * 0.78;
    const step = Math.min(dt, 1 / 30);
    const ap = g.pos.clone().sub(camera.position).multiplyScalar(k).sub(vel.current.p.clone().multiplyScalar(damp));
    vel.current.p.addScaledVector(ap, step);
    camera.position.addScaledVector(vel.current.p, step);
    const at = g.target.clone().sub(c.target).multiplyScalar(k).sub(vel.current.t.clone().multiplyScalar(damp));
    vel.current.t.addScaledVector(at, step);
    c.target.addScaledVector(vel.current.t, step);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.002 && c.target.distanceTo(g.target) < 0.002 && vel.current.p.length() < 0.01) active.current = null;
    invalidate();
  });
  return null;
}

/** Möbel auf dem Boden verschieben (Maus oder Finger). */
function useFloorDrag(controls: React.RefObject<OrbitControlsImpl | null>) {
  const drag = useRef<{ id: string; offset: THREE.Vector3; start: FurnitureItem; moved: boolean; pointerId: number; segs: ReturnType<typeof snapSegments> } | null>(null);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const onItemDown = (it: FurnitureItem, e: ThreeEvent<PointerEvent>) => {
    if (walkState.active) return;
    e.stopPropagation();
    const s = useStore.getState();
    const isSelected = s.selection?.kind === 'item' && s.selection.id === it.id;
    s.select({ kind: 'item', id: it.id });
    if (it.locked || (!isSelected && e.pointerType !== 'mouse')) return; // Touch: erst auswählen, dann ziehen
    if (!e.ray.intersectPlane(plane, hit)) return;
    (e.target as Element)?.setPointerCapture?.(e.pointerId);
    if (controls.current) controls.current.enabled = false;
    drag.current = { id: it.id, offset: new THREE.Vector3(it.x * M - hit.x, 0, it.y * M - hit.z), start: it, moved: false, pointerId: e.pointerId, segs: snapSegments(s.project.apartment, activeItems(s), it.id) };
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!e.ray.intersectPlane(plane, hit)) return;
    const s = useStore.getState();
    if (!d.moved) {
      d.moved = true;
      s.checkpoint();
      s.setDragging(true);
    }
    let x = (hit.x + d.offset.x) / M;
    let y = (hit.z + d.offset.z) / M;
    if (s.prefs.snap && !e.altKey) {
      const r = snapItem({ ...d.start, x, y }, d.segs, 8, s.prefs.grid);
      x = r.x;
      y = r.y;
    }
    s.updateItem(d.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }, { record: false });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (controls.current) controls.current.enabled = true;
    if (d?.moved) {
      const s = useStore.getState();
      s.setDragging(false);
      s.refreshRooms();
      s.setFlash({ itemId: d.id, text: 'Passt!' });
    }
  };
  return { onItemDown, onMove, onUp };
}

// ---------------------------------------------------------------- Rundgang (Ich-Perspektive)
/** Gemeinsamer Eingabezustand für Joystick, Tastatur und Blick-Ziehen. */
export const walkState = { active: false, mx: 0, my: 0, lookX: 0, lookY: 0, keys: new Set<string>() };

const EYE = 165;
const RADIUS = 18;

function buildObstacles(apt: Apartment, items: FurnitureItem[]) {
  const polys: Vec2[][] = [];
  for (const w of apt.walls) for (const [a, b] of wallSolidIntervals(w, apt.openings, true)) polys.push(wallSegmentPolygon(w, a, b));
  for (const it of items) if (!isFloorCovering(it) && it.z < 150 && it.z + it.height > 25) polys.push(...footprintParts(it));
  for (const f of apt.fixtures) if (f.solid && f.z < 150 && f.z + f.height > 25) polys.push(...footprintParts(f));
  const walkable = [
    ...apt.rooms.map((r) => r.polygon),
    ...apt.openings
      .filter((o) => o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor' || o.kind === 'passage')
      .map((o) => openingGeometry(o, apt.walls.find((w) => w.id === o.wallId)!).polygon),
  ];
  return { polys, walkable };
}

function canStand(p: Vec2, obs: ReturnType<typeof buildObstacles>) {
  if (!obs.walkable.some((poly) => pointInPolygon(p, poly, 1))) return false;
  for (const poly of obs.polys) {
    if (pointInPolygon(p, poly, 0)) return false;
    for (let i = 0; i < poly.length; i++) if (distPointSegment(p, poly[i], poly[(i + 1) % poly.length]) < RADIUS) return false;
  }
  return true;
}

function WalkControls({ start, onHud }: { start: { pos: Vec2; yaw: number }; onHud: (h: { room: string; ceil: number }) => void }) {
  const { camera, invalidate } = useThree();
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const obs = useMemo(() => buildObstacles(apt, items), [apt, items]);
  const st = useRef({ pos: { ...start.pos }, yaw: start.yaw, pitch: -0.05, eye: EYE, hudT: 0 });
  useEffect(() => {
    st.current.pos = { ...start.pos };
    st.current.yaw = start.yaw;
    st.current.pitch = -0.05;
    camera.rotation.order = 'YXZ';
    invalidate();
  }, [start, camera, invalidate]);
  useFrame((_, dt) => {
    const s = st.current;
    const step = Math.min(dt, 1 / 20);
    // Blick
    s.yaw -= walkState.lookX * 0.0042;
    s.pitch = Math.max(-1.2, Math.min(1.0, s.pitch - walkState.lookY * 0.0035));
    walkState.lookX = 0;
    walkState.lookY = 0;
    // Bewegung (Joystick + Tasten)
    let fwd = -walkState.my;
    let side = walkState.mx;
    const k = walkState.keys;
    if (k.has('w') || k.has('arrowup')) fwd += 1;
    if (k.has('s') || k.has('arrowdown')) fwd -= 1;
    if (k.has('a')) side -= 1;
    if (k.has('d')) side += 1;
    if (k.has('arrowleft')) s.yaw += 2.2 * step;
    if (k.has('arrowright')) s.yaw -= 2.2 * step;
    const len = Math.hypot(fwd, side);
    if (len > 1) {
      fwd /= len;
      side /= len;
    }
    const speed = 140; // cm/s
    if (len > 0.05) {
      const dx = (-Math.sin(s.yaw) * fwd + Math.cos(s.yaw) * side) * speed * step;
      const dy = (-Math.cos(s.yaw) * fwd - Math.sin(s.yaw) * side) * speed * step;
      const p = s.pos;
      if (canStand({ x: p.x + dx, y: p.y + dy }, obs)) s.pos = { x: p.x + dx, y: p.y + dy };
      else if (canStand({ x: p.x + dx, y: p.y }, obs)) s.pos = { x: p.x + dx, y: p.y };
      else if (canStand({ x: p.x, y: p.y + dy }, obs)) s.pos = { x: p.x, y: p.y + dy };
    }
    // Kopfhöhe: unter Schrägen ducken
    const room = roomAt(apt.rooms, s.pos);
    const ceil = ceilingAt(apt, s.pos, room);
    const targetEye = Math.min(EYE, ceil - 14);
    s.eye += (targetEye - s.eye) * Math.min(1, step * 8);
    camera.position.set(s.pos.x * M, s.eye * M, s.pos.y * M);
    camera.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    s.hudT += step;
    if (s.hudT > 0.15) {
      s.hudT = 0;
      onHud({ room: room?.name ?? '', ceil });
    }
  });
  return null;
}

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const R = 48;
  const end = () => {
    origin.current = null;
    walkState.mx = 0;
    walkState.my = 0;
    setKnob({ x: 0, y: 0 });
  };
  return (
    <div
      className="absolute bottom-6 left-6 z-20 h-32 w-32 touch-none rounded-full bg-white/50 shadow-[0_8px_24px_rgba(80,60,140,0.2)] backdrop-blur dark:bg-black/30"
      onPointerDown={(e) => {
        e.stopPropagation();
        try {
          (e.target as Element).setPointerCapture(e.pointerId);
        } catch {
          /* synthetische Events */
        }
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (!o || o.id !== e.pointerId) return;
        let x = e.clientX - o.x;
        let y = e.clientY - o.y;
        const l = Math.hypot(x, y);
        if (l > R) {
          x = (x / l) * R;
          y = (y / l) * R;
        }
        walkState.mx = x / R;
        walkState.my = y / R;
        setKnob({ x, y });
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-accent shadow-lg" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

// ---------------------------------------------------------------- Szene
function SceneContent({ goal, cut, showCeiling, pastel, controls, walk, walkStart, onHud }: { goal: CamGoal; cut: boolean; showCeiling: boolean; pastel: boolean; controls: React.RefObject<OrbitControlsImpl | null>; walk: boolean; walkStart: { pos: Vec2; yaw: number } | null; onHud: (h: { room: string; ceil: number }) => void }) {
  const apt = useStore((s) => s.project.apartment);
  const c = useMemo(() => apartmentCenter(apt), [apt]);
  const { onItemDown, onMove, onUp } = useFloorDrag(controls);
  const { gl } = useThree();
  const shadows = !isMobile();
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
  return (
    <>
      <hemisphereLight args={[pastel ? '#fff6ff' : '#ffffff', pastel ? '#e9dcc8' : '#d8cfc2', 1.15]} />
      <directionalLight position={[c.x * M - 3, 8, c.y * M - 6]} intensity={1.6} castShadow={shadows} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-mapSize={[2048, 2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={10} shadow-camera-bottom={-10} />
      <ambientLight intensity={0.25} />
      <Apartment3D cut={cut && !walk} showCeiling={showCeiling || walk} pastel={pastel} />
      <Items3D onItemDown={onItemDown} shadows={shadows} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x * M, -0.001, c.y * M]} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} visible={false}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial />
      </mesh>
      {walk && walkStart ? (
        <WalkControls start={walkStart} onHud={onHud} />
      ) : (
        <>
          <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.495} minDistance={0.3} maxDistance={40} target={[c.x * M, 0.6, c.y * M]} />
          <CameraRig goal={goal} controls={controls} />
        </>
      )}
    </>
  );
}

export default function Scene3D() {
  const apt = useStore((s) => s.project.apartment);
  const skin = useStore((s) => s.skin);
  const pastel = skin === 'app';
  const [cut, setCut] = useState(true);
  const [showCeiling, setShowCeiling] = useState(false);
  const [goal, setGoal] = useState<CamGoal>(null);
  const [walk, setWalk] = useState(false);
  const [walkStart, setWalkStart] = useState<{ pos: Vec2; yaw: number } | null>(null);
  const [hud, setHud] = useState<{ room: string; ceil: number }>({ room: '', ceil: 232 });
  const controls = useRef<OrbitControlsImpl | null>(null);
  const c = useMemo(() => apartmentCenter(apt), [apt]);
  const lookDrag = useRef<{ x: number; y: number; id: number } | null>(null);

  const overview = () => {
    setWalk(false);
    walkState.active = false;
    setShowCeiling(false);
    setCut(true);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const k = aspect < 1 ? 0.95 / Math.max(0.5, aspect) : 1;
    setGoal({ pos: new THREE.Vector3(c.x * M + 4.2 * k, 9.5 * k, c.y * M + 5.8 * k), target: new THREE.Vector3(c.x * M, 0.4, c.y * M), key: Date.now() });
  };
  const top = () => {
    setWalk(false);
    walkState.active = false;
    setShowCeiling(false);
    setCut(true);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    setGoal({ pos: new THREE.Vector3(c.x * M, aspect < 1 ? (16 / Math.max(0.5, aspect)) * 0.8 : 16, c.y * M + 0.01), target: new THREE.Vector3(c.x * M, 0, c.y * M), key: Date.now() });
  };
  const startWalk = (roomId?: string) => {
    let pos: Vec2;
    let yaw = 0;
    const room = roomId ? apt.rooms.find((r) => r.id === roomId) : undefined;
    const door = room
      ? apt.openings.find((o) => (o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor') && (o.rooms ?? []).includes(room.id) && !(room.type === 'living' && o.kind === 'balconyDoor'))
      : apt.openings.find((o) => o.kind === 'entranceDoor');
    if (door) {
      const w = apt.walls.find((x) => x.id === door.wallId)!;
      const g = openingGeometry(door, w);
      const target = room ? labelPoint(room.polygon) : apt.rooms.find((r) => r.type === 'living') ? labelPoint(apt.rooms.find((r) => r.type === 'hall')!.polygon) : g.center;
      const toRoom = g.n.x * (target.x - g.center.x) + g.n.y * (target.y - g.center.y) >= 0 ? 1 : -1;
      pos = { x: g.center.x + g.n.x * toRoom * (w.thickness / 2 + 45), y: g.center.y + g.n.y * toRoom * (w.thickness / 2 + 45) };
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      yaw = Math.atan2(-dx, -dy);
    } else {
      pos = room ? labelPoint(room.polygon) : { x: c.x, y: c.y };
    }
    useStore.getState().select(null);
    walkState.active = true;
    setWalkStart({ pos, yaw });
    setWalk(true);
  };
  const stopWalk = () => overview();

  useEffect(() => {
    overview();
    const down = (e: KeyboardEvent) => walkState.active && walkState.keys.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => walkState.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      walkState.active = false;
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sel = useStore(selectedItem);
  const rooms = apt.rooms.filter((r) => r.furnishable);
  const chip = (on: boolean) =>
    cx(
      'spring shrink-0 whitespace-nowrap px-3 text-[12.5px] font-semibold',
      pastel ? 'h-9 rounded-full shadow-[0_4px_14px_rgba(80,60,140,0.12)]' : 'h-7 rounded-md border font-mono text-[11px]',
      on ? (pastel ? 'bg-accent text-white' : 'border-accent bg-accent/10 text-accent') : pastel ? 'bg-white text-[#5b5470] dark:bg-[#2a2738] dark:text-[#e9e4ff]' : 'border-black/10 bg-white/90 text-neutral-700 dark:border-white/10 dark:bg-neutral-800/90 dark:text-neutral-200',
    );
  const duck = walk && hud.ceil < EYE + 14;
  return (
    <div
      className="absolute inset-0"
      style={{ background: pastel ? 'linear-gradient(#fbf7f4, #efe8ff)' : 'linear-gradient(#eef0f2, #dfe3e6)', touchAction: 'none' }}
      data-testid="scene3d"
      onPointerDown={(e) => {
        if (!walk) return;
        lookDrag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const l = lookDrag.current;
        if (!walk || !l || l.id !== e.pointerId) return;
        walkState.lookX += e.clientX - l.x;
        walkState.lookY += e.clientY - l.y;
        l.x = e.clientX;
        l.y = e.clientY;
      }}
      onPointerUp={() => (lookDrag.current = null)}
      onPointerCancel={() => (lookDrag.current = null)}
    >
      <Canvas
        shadows={!isMobile()}
        dpr={isMobile() ? [1, 1.5] : [1, 2]}
        frameloop={walk ? 'always' : 'demand'}
        camera={{ fov: walk ? 70 : 58, near: 0.05, far: 200, position: [c.x * M + 5.5, 9.5, c.y * M + 7.5] }}
        onPointerMissed={() => !walk && !sel?.locked && useStore.getState().select(null)}
        gl={{ antialias: !isMobile(), powerPreference: 'high-performance' }}
      >
        <SceneContent goal={goal} cut={cut} showCeiling={showCeiling} pastel={pastel} controls={controls} walk={walk} walkStart={walkStart} onHud={setHud} />
      </Canvas>
      <div className="absolute left-2 right-2 top-2 z-10 flex gap-1.5 overflow-x-auto pb-1">
        {walk ? (
          <button type="button" className={chip(true)} onClick={stopWalk}>
            {pastel ? '✋ ' : ''}Rundgang beenden
          </button>
        ) : (
          <>
            <button type="button" className={chip(false)} onClick={() => startWalk()}>
              {pastel ? '🚶 ' : ''}Rundgang
            </button>
            <button type="button" className={chip(false)} onClick={overview}>
              {pastel ? '🏡 ' : ''}Übersicht
            </button>
            <button type="button" className={chip(false)} onClick={top}>
              {pastel ? '🗺️ ' : ''}Von oben
            </button>
            <button type="button" className={chip(cut)} onClick={() => setCut(!cut)}>
              {pastel ? '✂️ ' : ''}Wände halbhoch
            </button>
            <button type="button" className={chip(showCeiling)} onClick={() => setShowCeiling(!showCeiling)}>
              {pastel ? '☁️ ' : ''}Decke
            </button>
          </>
        )}
        {rooms.map((r) => (
          <button key={r.id} type="button" className={chip(walk && hud.room === r.name)} onClick={() => startWalk(r.id)}>
            {pastel ? '👁️ ' : ''}
            {r.name}
          </button>
        ))}
      </div>
      {walk && (
        <>
          <div
            className={cx(
              'pointer-events-none absolute left-1/2 top-14 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-semibold shadow',
              duck ? 'hint-bubble shake bg-[#ffe3ea] text-[#b8204a]' : pastel ? 'bg-white/90 text-[#5b5470]' : 'bg-white/90 font-mono text-neutral-700',
            )}
            key={duck ? 'duck' : 'ok'}
          >
            {duck ? `🏠 Kopf einziehen! Hier nur ${(hud.ceil / 100).toFixed(2).replace('.', ',')} m hoch` : `${hud.room || 'Wohnung'} · Decke ${(hud.ceil / 100).toFixed(2).replace('.', ',')} m`}
          </div>
          {isMobile() && <Joystick />}
        </>
      )}
      <div className={cx('pointer-events-none absolute bottom-3 left-1/2 max-w-[92%] -translate-x-1/2 truncate rounded-full px-3 py-1 text-[11.5px]', pastel ? 'bg-white/85 text-[#8a83a0] dark:bg-[#2a2738]/85' : 'bg-white/80 font-mono text-neutral-500 dark:bg-neutral-800/80', walk && isMobile() && 'hidden')}>
        {walk
          ? isMobile()
            ? 'Joystick: laufen · Wischen: umschauen'
            : 'W A S D / Pfeiltasten laufen · Maus ziehen: umschauen'
          : pastel
            ? '👆 drehen · 🤏 zoomen · Möbel antippen, dann ziehen'
            : 'Linke Maustaste drehen · rechte schieben · Rad zoomen · Möbel ziehen'}
      </div>
    </div>
  );
}
