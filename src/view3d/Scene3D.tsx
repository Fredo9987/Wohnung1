import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { activeItems, selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { snapItem, snapSegments } from '../editor/snap';
import { labelPoint } from '../render/planData';
import { openingGeometry } from '../geometry/geom';
import { M, apartmentCenter, buildWalls, ceilingGeometry, doorLeaf, floorGeometry, roofWindowGeometry, slopeGeometries, toWorld } from './build';
import { FurnitureMesh, mat } from './Furniture3D';
import type { FurnitureItem } from '../model/types';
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

function Apartment3D({ cut, showCeiling, pastel }: { cut: boolean; showCeiling: boolean; pastel: boolean }) {
  const apt = useStore((s) => s.project.apartment);
  const parts = useMemo(() => buildWalls(apt), [apt]);
  const clip = useMemo(() => (cut ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.25)] : []), [cut]);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pastel ? '#f6f1ff' : '#f2f0eb', roughness: 0.95, clippingPlanes: clip, clipShadows: true, side: THREE.DoubleSide }), [clip, pastel]);
  const slopeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pastel ? '#ffe9e2' : '#f6f4f0', roughness: 0.95, side: THREE.DoubleSide, clippingPlanes: clip }), [clip, pastel]);
  const ceilMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 1, side: THREE.DoubleSide }), []);
  const glassMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#bfe0ff', transparent: true, opacity: 0.28, roughness: 0.05, clippingPlanes: clip }), [clip]);
  const leafMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, clippingPlanes: clip }), [clip]);
  const floors = useMemo(() => apt.rooms.map((r) => ({ r, g: floorGeometry(r) })), [apt]);
  const ceilings = useMemo(() => apt.rooms.filter((r) => r.type !== 'balcony').map((r) => ({ r, g: ceilingGeometry(r) })), [apt]);
  const slopes = useMemo(() => apt.slopes.flatMap((s) => slopeGeometries(apt, s)), [apt]);
  const roofWins = useMemo(() => apt.openings.filter((o) => o.kind === 'roofWindow').map((o) => roofWindowGeometry(apt, o)).filter(Boolean) as THREE.BufferGeometry[], [apt]);
  return (
    <group>
      {floors.map(({ r, g }) => g && <mesh key={r.id} geometry={g} receiveShadow material={mat(pastel ? (FLOOR[r.type] === '#d2b48c' ? '#e8cfae' : FLOOR[r.type]) : FLOOR[r.type] ?? '#ccc')} />)}
      {parts.solid.map((g, i) => (
        <mesh key={i} geometry={g} material={wallMat} castShadow receiveShadow />
      ))}
      {parts.glass.map((gl) => (
        <mesh key={gl.key} geometry={gl.geo} material={glassMat} />
      ))}
      {parts.doors.map(({ opening, wall }) => {
        const leaf = doorLeaf(opening, wall);
        return (
          <mesh key={opening.id} position={leaf.pos} rotation={[0, leaf.rotY, 0]} material={opening.kind === 'balconyDoor' ? glassMat : leafMat} castShadow>
            <boxGeometry args={leaf.size} />
          </mesh>
        );
      })}
      {slopes.map((g, i) => (
        <mesh key={`s${i}`} geometry={g} material={slopeMat} receiveShadow />
      ))}
      {roofWins.map((g, i) => (
        <mesh key={`rw${i}`} geometry={g} material={glassMat} />
      ))}
      {showCeiling && ceilings.map(({ r, g }) => g && <mesh key={`c${r.id}`} geometry={g} material={ceilMat} />)}
    </group>
  );
}

function Items3D({ onItemDown }: { onItemDown: (it: FurnitureItem, e: ThreeEvent<PointerEvent>) => void }) {
  const items = useStore(activeItems);
  const fixtures = useStore((s) => s.project.apartment.fixtures);
  const sel = useStore((s) => (s.selection?.kind === 'item' ? s.selection.id : null));
  const showChecks = useStore((s) => s.prefs.showChecks);
  const v = useValidation();
  return (
    <group>
      {fixtures.map((f) => (
        <FurnitureMesh key={f.id} it={f} />
      ))}
      {items.map((it) => {
        const w = v.worst.get(it.id);
        const state = sel === it.id ? 'selected' : showChecks && (w === 'error' || w === 'warning') ? w : null;
        return <FurnitureMesh key={it.id} it={it} state={state} onDown={(e) => onItemDown(it, e as ThreeEvent<PointerEvent>)} />;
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
    const damp = 2 * Math.sqrt(k) * 0.78; // leicht unterdämpft → kleines Nachfedern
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
  return { onItemDown, onMove, onUp, dragging: drag };
}

function SceneContent({ goal, cut, showCeiling, pastel, controls }: { goal: CamGoal; cut: boolean; showCeiling: boolean; pastel: boolean; controls: React.RefObject<OrbitControlsImpl | null> }) {
  const apt = useStore((s) => s.project.apartment);
  const c = useMemo(() => apartmentCenter(apt), [apt]);
  const { onItemDown, onMove, onUp } = useFloorDrag(controls);
  const { gl } = useThree();
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
  return (
    <>
      <hemisphereLight args={[pastel ? '#fff6ff' : '#ffffff', pastel ? '#e9dcc8' : '#d8cfc2', 1.15]} />
      <directionalLight position={[c.x * M - 3, 8, c.y * M - 6]} intensity={1.6} castShadow shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-mapSize={[2048, 2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={10} shadow-camera-bottom={-10} />
      <ambientLight intensity={0.25} />
      <Apartment3D cut={cut} showCeiling={showCeiling} pastel={pastel} />
      <Items3D onItemDown={onItemDown} />
      {/* Unsichtbare Bodenfläche: empfängt Zugbewegungen */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x * M, -0.001, c.y * M]} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} visible={false}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial />
      </mesh>
      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.495} minDistance={0.3} maxDistance={40} target={[c.x * M, 0.6, c.y * M]} />
      <CameraRig goal={goal} controls={controls} />
    </>
  );
}

export default function Scene3D() {
  const apt = useStore((s) => s.project.apartment);
  const skin = useStore((s) => s.skin);
  const pastel = skin === 'app';
  const [cut, setCut] = useState(false);
  const [showCeiling, setShowCeiling] = useState(false);
  const [goal, setGoal] = useState<CamGoal>(null);
  const controls = useRef<OrbitControlsImpl | null>(null);
  const c = useMemo(() => apartmentCenter(apt), [apt]);
  const overview = () => {
    setShowCeiling(false);
    setCut(true);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const k = aspect < 1 ? 0.95 / Math.max(0.5, aspect) : 1;
    setGoal({ pos: new THREE.Vector3(c.x * M + 4.2 * k, 9.5 * k, c.y * M + 5.8 * k), target: new THREE.Vector3(c.x * M, 0.4, c.y * M), key: Date.now() });
  };
  const top = () => {
    setShowCeiling(false);
    setCut(true);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    setGoal({ pos: new THREE.Vector3(c.x * M, aspect < 1 ? 16 / Math.max(0.5, aspect) * 0.8 : 16, c.y * M + 0.01), target: new THREE.Vector3(c.x * M, 0, c.y * M), key: Date.now() });
  };
  const roomView = (roomId: string) => {
    const r = apt.rooms.find((x) => x.id === roomId);
    if (!r) return;
    const lp = labelPoint(r.polygon);
    const door = apt.openings.find((o) => (o.kind === 'door' || o.kind === 'balconyDoor' || o.kind === 'entranceDoor') && (o.rooms ?? []).includes(roomId));
    let eye = { x: lp.x, y: lp.y };
    if (door) {
      const w = apt.walls.find((x) => x.id === door.wallId)!;
      const g = openingGeometry(door, w);
      // auf die Raumseite der Tür
      const toRoom = (g.n.x * (lp.x - g.center.x) + g.n.y * (lp.y - g.center.y)) >= 0 ? 1 : -1;
      eye = { x: g.center.x + g.n.x * toRoom * (w.thickness / 2 + 15), y: g.center.y + g.n.y * toRoom * (w.thickness / 2 + 15) };
    }
    setShowCeiling(true);
    setCut(false);
    const pos = toWorld(eye, 165);
    const dir = new THREE.Vector3(lp.x * M - pos.x, 0, lp.y * M - pos.z).normalize();
    setGoal({ pos, target: pos.clone().add(dir.multiplyScalar(0.6)).setY(1.5), key: Date.now() });
  };
  useEffect(() => {
    overview();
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
  return (
    <div className="absolute inset-0" style={{ background: pastel ? 'linear-gradient(#fbf7f4, #efe8ff)' : 'linear-gradient(#eef0f2, #dfe3e6)', touchAction: 'none' }} data-testid="scene3d">
      <Canvas
        shadows={skin === 'cad'}
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ fov: 58, near: 0.05, far: 200, position: [c.x * M + 5.5, 9.5, c.y * M + 7.5] }}
        onPointerMissed={() => !sel?.locked && useStore.getState().select(null)}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <SceneContent goal={goal} cut={cut} showCeiling={showCeiling} pastel={pastel} controls={controls} />
      </Canvas>
      <div className="absolute left-2 right-2 top-2 z-10 flex gap-1.5 overflow-x-auto pb-1">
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
        {rooms.map((r) => (
          <button key={r.id} type="button" className={chip(false)} onClick={() => roomView(r.id)}>
            {pastel ? '👁️ ' : ''}
            {r.name}
          </button>
        ))}
      </div>
      <div className={cx('pointer-events-none absolute bottom-3 left-1/2 max-w-[92%] -translate-x-1/2 truncate rounded-full px-3 py-1 text-[11.5px]', pastel ? 'bg-white/85 text-[#8a83a0] dark:bg-[#2a2738]/85' : 'bg-white/80 font-mono text-neutral-500 dark:bg-neutral-800/80')}>
        {pastel ? '👆 drehen · 🤏 zoomen · Möbel antippen, dann ziehen' : 'Linke Maustaste drehen · rechte schieben · Rad zoomen · Möbel ziehen'}
      </div>
    </div>
  );
}

