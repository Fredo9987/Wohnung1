import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Sunbeams, useSunLight } from './Sunbeams';
import { useGameMode } from '../game/rules';
import * as THREE from 'three';
import { create } from 'zustand';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { activeItems, selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { snapItem, snapSegments } from '../editor/snap';
import { labelPoint } from '../render/planData';
import { openingGeometry, pointInPolygon, distPointSegment, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { ceilingAt, isFloorCovering, roomAt } from '../checks/validate';
import { footprintParts } from '../checks/footprint';
import Surroundings from './Surroundings';
import { LOCATION, berlinDate, berlinParts, berlinTime, compassName, fromBerlin, sunDirection, sunPosition, sunTimes, sunnyOpenings } from './sun';
import { hexTiles, oakFloor, tiles, woodCeiling, woodSlats } from './textures';
import { M, apartmentCenter, baseboards, buildWalls, ceilingGeometry, doorLeaf, floorGeometry, roofWindowGeometry, slopeGeometries } from './build';
import { FurnitureMesh } from './Furniture3D';
import type { Apartment, FurnitureItem, Vec2 } from '../model/types';
import { cx } from '../ui/components';

type CamGoal = { pos: THREE.Vector3; target: THREE.Vector3; key: number } | null;


const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

function merge(geos: THREE.BufferGeometry[], keepUv = false): THREE.BufferGeometry | null {
  if (!geos.length) return null;
  const norm = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) n.deleteAttribute(k);
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    return n;
  });
  return mergeGeometries(norm, false);
}

// ---------------------------------------------------------------- Wohnung (statisch, zusammengefasst)
function floorMaterial(type: string, pastel: boolean) {
  if (['living', 'bedroom', 'office', 'hall'].includes(type)) return new THREE.MeshStandardMaterial({ map: oakFloor(), roughness: 0.55, color: pastel ? '#fff4ea' : '#ffffff' });
  if (type === 'bath' || type === 'wc') return new THREE.MeshStandardMaterial({ map: tiles('bath', '#eceeef', '#c9cdd1', 0.3, 0.3), roughness: 0.35 });
  if (type === 'kitchen') return new THREE.MeshStandardMaterial({ map: tiles('kitchen', '#e9e2d6', '#bdb3a4', 0.3, 0.3), roughness: 0.4 });
  if (type === 'balcony') return new THREE.MeshStandardMaterial({ map: hexTiles(), roughness: 0.8 });
  return new THREE.MeshStandardMaterial({ color: '#bdb8af', roughness: 0.9 });
}

function Apartment3D({ cut, showCeiling, pastel }: { cut: boolean; showCeiling: boolean; pastel: boolean }) {
  const apt = useStore((s) => s.project.apartment);
  const clip = useMemo(() => (cut ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.25)] : []), [cut]);
  const geo = useMemo(() => {
    const parts = buildWalls(apt);
    return {
      walls: merge(parts.solid),
      railing: merge(parts.railing, true),
      frames: merge(parts.frames),
      skirting: merge(baseboards(apt)),
      glass: merge(parts.glass.map((g) => g.geo)),
      slopes: merge(apt.slopes.flatMap((s) => slopeGeometries(apt, s))),
      roofWins: merge(apt.openings.filter((o) => o.kind === 'roofWindow').map((o) => roofWindowGeometry(apt, o)).filter(Boolean) as THREE.BufferGeometry[]),
      ceiling: merge(apt.rooms.filter((r) => r.type !== 'balcony').map(ceilingGeometry).filter(Boolean) as THREE.BufferGeometry[]),
      floors: apt.rooms.map((r) => ({ r, g: floorGeometry(r) })),
      doors: parts.doors,
    };
  }, [apt]);
  const balcony = apt.rooms.find((r) => r.type === 'balcony');
  const soffit = useMemo(() => {
    if (!balcony) return null;
    const xs = balcony.polygon.map((p) => p.x);
    const ys = balcony.polygon.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys);
    return { pos: [((x0 + x1) / 2) * M, 2.34, (y1 - 50) * M] as [number, number, number], size: [(x1 - x0) * M, 0.04, 1.0] as [number, number, number] };
  }, [balcony]);
  const m = useMemo(() => {
    const t = woodCeiling().clone();
    t.repeat.set(2.5, 1);
    t.needsUpdate = true;
    return {
      wall: new THREE.MeshStandardMaterial({ color: pastel ? '#f8f3ff' : '#f5f2ec', roughness: 0.95, clippingPlanes: clip, side: THREE.DoubleSide }),
      slope: new THREE.MeshStandardMaterial({ color: pastel ? '#fff0ea' : '#f0ede8', roughness: 0.95, side: THREE.DoubleSide, clippingPlanes: clip }),
      ceil: new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 1, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: '#d8ecff', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false, clippingPlanes: clip }),
      leaf: new THREE.MeshStandardMaterial({ color: '#fbfbfa', roughness: 0.6, clippingPlanes: clip }),
      frame: new THREE.MeshStandardMaterial({ color: '#fafafa', roughness: 0.5, clippingPlanes: clip }),
      skirting: new THREE.MeshStandardMaterial({ color: '#cfae86', roughness: 0.6 }),
      railing: new THREE.MeshStandardMaterial({ map: woodSlats(), roughness: 0.8, side: THREE.DoubleSide }),
      soffit: new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }),
      // unsichtbar, wirft aber Schatten (ausgeblendete Decke, abgeschnittene Wände)
      shadowOnly: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
    };
  }, [clip, pastel]);
  const floorMats = useMemo(() => Object.fromEntries(apt.rooms.map((r) => [r.id, floorMaterial(r.type, pastel)])), [apt.rooms, pastel]);
  return (
    <group name="sun-apartment">
      {geo.floors.map(({ r, g }) => g && <mesh key={r.id} geometry={g} receiveShadow material={floorMats[r.id]} />)}
      {geo.walls && <mesh geometry={geo.walls} material={m.wall} castShadow={!cut} receiveShadow />}
      {cut && geo.walls && <mesh geometry={geo.walls} material={m.shadowOnly} castShadow />}
      {cut && geo.slopes && <mesh geometry={geo.slopes} material={m.shadowOnly} castShadow />}
      {geo.railing && <mesh name="railing" geometry={geo.railing} material={m.railing} castShadow receiveShadow />}
      {geo.frames && <mesh name="frames" geometry={geo.frames} material={m.frame} castShadow />}
      {geo.skirting && <mesh geometry={geo.skirting} material={m.skirting} />}
      {geo.glass && <mesh name="glass" geometry={geo.glass} material={m.glass} />}
      {geo.doors.map(({ opening, wall }) => {
        const leaf = doorLeaf(opening, wall);
        return (
          <mesh key={opening.id} name={opening.kind === 'balconyDoor' ? 'glass' : 'door'} position={leaf.pos} rotation={[0, leaf.rotY, 0]} material={opening.kind === 'balconyDoor' ? m.glass : m.leaf} castShadow={opening.kind !== 'balconyDoor'}>
            <boxGeometry args={leaf.size} />
          </mesh>
        );
      })}
      {geo.slopes && <mesh geometry={geo.slopes} material={m.slope} castShadow={!cut} receiveShadow />}
      {geo.roofWins && <mesh name="glass" geometry={geo.roofWins} material={m.glass} />}
      {geo.ceiling && <mesh geometry={geo.ceiling} material={showCeiling ? m.ceil : m.shadowOnly} castShadow receiveShadow={showCeiling} />}
      {soffit && (
        <mesh name="soffit" position={soffit.pos} material={m.soffit} castShadow receiveShadow>
          <boxGeometry args={soffit.size} />
        </mesh>
      )}
    </group>
  );
}

/** Sonne (Richtung aus Datum/Uhrzeit), Himmel, Nachtlicht. */
function SunLights({ az, alt, center, shadowSize }: { az: number; alt: number; center: { x: number; y: number }; shadowSize: number }) {
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene, invalidate } = useThree();
  const dir = sunDirection(az, alt, apt.northDeg ?? 0);
  const day = Math.max(0, Math.min(1, (alt + 2) / 12));
  const low = Math.max(0, Math.min(1, alt / 25));
  const sunColor = new THREE.Color('#ffb36b').lerp(new THREE.Color('#fff6e8'), low);
  const target = useMemo(() => new THREE.Vector3(center.x * M, 0, center.y * M), [center.x, center.y]);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.copy(target);
    scene.add(l.target);
    invalidate();
    return () => {
      scene.remove(l.target);
    };
  }, [scene, target, invalidate]);
  const lamps = items.filter((i) => i.symbol === 'floorLamp').slice(0, isMobile() ? 1 : 4);
  const roomLights = apt.rooms.filter((r) => (isMobile() ? ['living', 'bedroom', 'office'] : ['living', 'bedroom', 'office', 'kitchen', 'hall', 'bath', 'wc']).includes(r.type));
  return (
    <>
      <Sky distance={4500} sunPosition={[dir.x, dir.y, dir.z]} turbidity={6} rayleigh={alt > 0 ? 1.2 : 0.4} mieCoefficient={0.006} mieDirectionalG={0.8} />
      <fog attach="fog" args={[alt > 0 ? '#dfe8f0' : '#1b2233', 45, 170]} />
      {/* wenig Grundlicht, damit Sonnenflecken und Schatten im Raum richtig wirken */}
      <hemisphereLight args={[alt > 0 ? '#dbe8ff' : '#26304a', alt > 0 ? '#bfa98a' : '#1a1a22', 0.3 + 0.5 * day]} />
      <ambientLight intensity={0.08 + 0.08 * day} />
      <directionalLight
        ref={light}
        position={[target.x + dir.x * 30, target.y + dir.y * 30, target.z + dir.z * 30]}
        intensity={alt > 0 ? 1.6 + 4.4 * day : 0}
        color={sunColor}
        castShadow={alt > 0}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={shadowSize > 2048 ? 3 : 2}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={80}
      />
      {alt < 4 &&
        roomLights.map((r) => {
          const p = labelPoint(r.polygon);
          return <pointLight key={r.id} position={[p.x * M, 2.05, p.y * M]} intensity={(1 - day) * 1.6} distance={5} decay={1.6} color="#ffd9a8" />;
        })}
      {alt < 4 && lamps.map((l) => <pointLight key={l.id} position={[l.x * M, (l.height - 15) * M, l.y * M]} intensity={(1 - day) * 2.2} distance={4} decay={1.5} color="#ffc98a" />)}
    </>
  );
}

function Items3D({ onItemDown, shadows }: { onItemDown: (it: FurnitureItem, e: ThreeEvent<PointerEvent>) => void; shadows: boolean }) {
  const items = useStore(activeItems);
  const fixtures = useStore((s) => s.project.apartment.fixtures);
  const sel = useStore((s) => (s.selection?.kind === 'item' ? s.selection.id : null));
  const showChecks = useStore((s) => s.prefs.showChecks);
  const v = useValidation();
  return (
    <group name="sun-items">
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
export const walkState = { active: false, mx: 0, my: 0, lookX: 0, lookY: 0, keys: new Set<string>(), invalidate: (() => {}) as () => void };
/** Raum/Deckenhöhe für die Anzeige – eigener kleiner Store, damit die 3D-Szene nicht neu gerendert wird. */
const useWalkHud = create<{ room: string; ceil: number }>(() => ({ room: '', ceil: 232 }));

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

function WalkControls({ start }: { start: { pos: Vec2; yaw: number } }) {
  const { camera, invalidate } = useThree();
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const obs = useMemo(() => buildObstacles(apt, items), [apt, items]);
  const st = useRef({ pos: { ...start.pos }, yaw: start.yaw, pitch: -0.05, eye: EYE, hudT: 0 });
  useEffect(() => {
    walkState.invalidate = invalidate;
    return () => {
      walkState.invalidate = () => {};
    };
  }, [invalidate]);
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
    if (s.hudT > 0.2) {
      s.hudT = 0;
      const h = useWalkHud.getState();
      const name = room?.name ?? '';
      const c = Math.round(ceil);
      if (h.room !== name || h.ceil !== c) useWalkHud.setState({ room: name, ceil: c });
    }
    // Nur weiterzeichnen, solange sich etwas bewegt (spart Akku, Bild bleibt flüssig)
    if (len > 0.05 || k.size > 0 || Math.abs(targetEye - s.eye) > 0.3) invalidate();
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
        walkState.invalidate();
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
export type Quality = 'ultra' | 'schön' | 'schnell';
export const QUALITY_LABEL: Record<Quality, string> = { ultra: 'Ultra', schön: 'Schön', schnell: 'Schnell' };

/** Bewegt sich die Kamera gerade? Teure Effekte nur im Stand. */
const useMotion = create<{ moving: boolean }>(() => ({ moving: false }));

/**
 * Flüssigkeit: erkennt Kamerabewegung (Laufen/Drehen), schaltet währenddessen die Umgebungsverdeckung ab,
 * senkt bei Bedarf dauerhaft die Auflösung, wenn das Gerät nicht hinterherkommt, und kompiliert alle Shader vorab.
 */
function Smoothness({ quality, maxDpr }: { quality: Quality; maxDpr: number }) {
  const { gl, scene, camera, invalidate, setDpr } = useThree();
  const last = useRef(new THREE.Matrix4());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const perf = useRef({ n: 0, sum: 0, dpr: maxDpr, lastDrop: 0 });
  useEffect(() => {
    perf.current.dpr = maxDpr;
  }, [maxDpr]);
  // Shader vorab übersetzen (sonst Hänger beim ersten Umdrehen, wenn neue Objekte ins Bild kommen)
  useEffect(() => {
    const t = setTimeout(() => {
      const r = gl as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
      if (r.compileAsync) r.compileAsync(scene, camera).then(() => invalidate()).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [gl, scene, camera, invalidate, quality]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  useFrame((_, dt) => {
    if (last.current.equals(camera.matrixWorld)) return;
    last.current.copy(camera.matrixWorld);
    if (!useMotion.getState().moving) useMotion.setState({ moving: true });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      useMotion.setState({ moving: false });
      invalidate();
    }, 220);
    // Bildrate messen (nur echte Folgebilder), bei < ~40 fps Auflösung stufenweise senken
    const p = perf.current;
    if (dt > 0.1) return;
    p.n++;
    p.sum += dt;
    if (p.n >= 45) {
      const avg = p.sum / p.n;
      p.n = 0;
      p.sum = 0;
      const now = performance.now();
      if (avg > 1 / 40 && p.dpr > 0.75 && now - p.lastDrop > 1500) {
        p.dpr = Math.max(0.75, Math.round((p.dpr - 0.25) * 100) / 100);
        p.lastDrop = now;
        setDpr(p.dpr);
      }
    }
  });
  return null;
}

/** Videospiel-Look: Umgebungsverdeckung (Ecken/Kontaktschatten), Glühen heller Flächen, Filmkurve, Vignette. */
function PostFX({ quality, walk }: { quality: Quality; walk: boolean }) {
  const moving = useMotion((s) => s.moving);
  if (quality === 'schnell') return null;
  const ultra = quality === 'ultra';
  const mobile = isMobile();
  const fx = [
    ultra ? <N8AO key="ao" enabled={!moving} aoRadius={0.7} distanceFalloff={0.8} intensity={mobile ? 1.8 : 2.4} quality={mobile || walk ? 'medium' : 'high'} halfRes={mobile} color="#1a1410" /> : null,
    <Bloom key="bloom" mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.25} intensity={0.55} radius={0.7} />,
    <ToneMapping key="tm" mode={ToneMappingMode.ACES_FILMIC} />,
    <Vignette key="vig" offset={0.32} darkness={0.42} />,
    !mobile ? <SMAA key="smaa" /> : null,
  ].filter(Boolean) as React.ReactElement[];
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {fx}
    </EffectComposer>
  );
}

const SceneContent = memo(function SceneContent({ goal, cut, showCeiling, pastel, controls, walk, walkStart, sun, quality, maxDpr }: { maxDpr: number; quality: Quality; goal: CamGoal; cut: boolean; showCeiling: boolean; pastel: boolean; controls: React.RefObject<OrbitControlsImpl | null>; walk: boolean; walkStart: { pos: Vec2; yaw: number } | null; sun: { azimuth: number; altitude: number } }) {
  const apt = useStore((s) => s.project.apartment);
  const c = useMemo(() => apartmentCenter(apt), [apt]);
  const { onItemDown, onMove, onUp } = useFloorDrag(controls);
  const { gl } = useThree();
  const shadows = !isMobile() || walk;
  const items = useStore(activeItems);
  const invalidate = useThree((st) => st.invalidate);
  const camera = useThree((st) => st.camera);
  useEffect(() => {
    // Test-/Screenshot-Zugriff
    (window as unknown as { __scene3d?: unknown }).__scene3d = { camera, controls, invalidate };
  }, [camera, controls, invalidate]);
  useEffect(() => {
    gl.localClippingEnabled = true;
    gl.toneMappingExposure = 1.05;
    // Schatten sind statisch (Sonne/Möbel bewegen sich nicht beim Umschauen) → nur bei Änderungen neu berechnen
    gl.shadowMap.autoUpdate = false;
  }, [gl]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
    const t = setTimeout(() => {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    }, 120);
    return () => clearTimeout(t);
  }, [gl, invalidate, sun.azimuth, sun.altitude, items, apt, walk, showCeiling, cut]);
  return (
    <>
      <SunLights az={sun.azimuth} alt={sun.altitude} center={c} shadowSize={quality === 'ultra' ? (isMobile() ? 2048 : 4096) : quality === 'schön' ? 2048 : 1024} />
      <Surroundings />
      <Sunbeams az={sun.azimuth} alt={sun.altitude} version={items} beams={quality !== 'schnell' || !isMobile()} maxBounce={quality === 'schnell' ? 0 : isMobile() ? 1 : 2} />
      <PostFX quality={quality} walk={walk} />
      <Smoothness quality={quality} maxDpr={maxDpr} />
      <Apartment3D cut={cut && !walk} showCeiling={showCeiling || walk} pastel={pastel} />
      <Items3D onItemDown={onItemDown} shadows={shadows} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x * M, -0.001, c.y * M]} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} visible={false}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial />
      </mesh>
      {walk && walkStart ? (
        <WalkControls start={walkStart} />
      ) : (
        <>
          <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.495} minDistance={0.3} maxDistance={40} target={[c.x * M, 0.6, c.y * M]} />
          <CameraRig goal={goal} controls={controls} />
        </>
      )}
    </>
  );
});

/** Eigene Komponente: Höhenanzeige ändert sich beim Laufen oft – darf nicht die ganze Szene neu rendern. */
function WalkBubble({ pastel }: { pastel: boolean }) {
  const hud = useWalkHud();
  const duck = hud.ceil < EYE + 14;
  return (
    <div
      className={cx(
        'pointer-events-none absolute left-1/2 top-[104px] z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-semibold shadow',
        duck ? 'hint-bubble shake bg-[#ffe3ea] text-[#b8204a]' : pastel ? 'bg-white/90 text-[#5b5470]' : 'bg-white/90 font-mono text-neutral-700',
      )}
      key={duck ? 'duck' : 'ok'}
    >
      {duck ? `🏠 Kopf einziehen! Hier nur ${(hud.ceil / 100).toFixed(2).replace('.', ',')} m hoch` : hud.room === 'Balkon' ? 'Balkon · draußen 🌳' : `${hud.room || 'Wohnung'} · Decke ${(hud.ceil / 100).toFixed(2).replace('.', ',')} m`}
    </div>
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
  const hudRoom = useWalkHud((s) => s.room);
  const [when, setWhen] = useState(() => {
    const p = berlinParts(new Date());
    return fromBerlin(p.y, p.m, p.d, p.h, Math.round(p.mi / 15) * 15);
  });
  const [play, setPlay] = useState(false);
  const [sunOpen, setSunOpen] = useState(false);
  // Auflösung begrenzen: Retina-Vollauflösung kostet 4× so viel – sichtbar kaum Unterschied mit Kantenglättung
  const maxDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, isMobile() ? 1.25 : 1.5);
  const [quality, setQualityState] = useState<Quality>(() => {
    try {
      const q = localStorage.getItem('wohnplaner.quality3d') as Quality | null;
      if (q && q in QUALITY_LABEL) return q;
    } catch {
      /* ohne Speicher */
    }
    return 'schnell';
  });
  const setQuality = (q: Quality) => {
    setQualityState(q);
    try {
      localStorage.setItem('wohnplaner.quality3d', q);
    } catch {
      /* egal */
    }
  };
  const sun = useMemo(() => sunPosition(when), [when]);
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => setWhen((w) => {
      const n = new Date(w.getTime() + 15 * 60000);
      const p = berlinParts(n);
      return p.h >= 22 ? fromBerlin(p.y, p.m, p.d, 5, 0) : n;
    }), 140);
    return () => clearInterval(t);
  }, [play]);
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
    const down = (e: KeyboardEvent) => {
      if (!walkState.active) return;
      walkState.keys.add(e.key.toLowerCase());
      walkState.invalidate();
    };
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
        walkState.invalidate();
        l.x = e.clientX;
        l.y = e.clientY;
      }}
      onPointerUp={() => (lookDrag.current = null)}
      onPointerCancel={() => (lookDrag.current = null)}
    >
      <Canvas
        shadows
        dpr={[Math.min(1, maxDpr), maxDpr]}
        frameloop="demand"
        camera={{ fov: walk ? 70 : 58, near: 0.05, far: 200, position: [c.x * M + 5.5, 9.5, c.y * M + 7.5] }}
        onPointerMissed={() => !walk && !sel?.locked && useStore.getState().select(null)}
        gl={{ antialias: !isMobile(), powerPreference: 'high-performance' }}
      >
        <SceneContent goal={goal} cut={cut} showCeiling={showCeiling} pastel={pastel} controls={controls} walk={walk} walkStart={walkStart} sun={sun} quality={quality} maxDpr={maxDpr} />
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
          <button key={r.id} type="button" className={chip(walk && hudRoom === r.name)} onClick={() => startWalk(r.id)}>
            {pastel ? '👁️ ' : ''}
            {r.name}
          </button>
        ))}
        {!walk && (
          <button type="button" className={cx(chip(false), '!border-red-500/60 !text-red-600 dark:!text-red-300')} onClick={() => useGameMode.getState().set(true)}>
            {pastel ? '🧟 ' : ''}Zombie-Modus
          </button>
        )}
        <button type="button" className={chip(quality === 'ultra')} title="Grafikqualität (Ultra = Umgebungsverdeckung, feinste Schatten)" onClick={() => setQuality(quality === 'ultra' ? 'schön' : quality === 'schön' ? 'schnell' : 'ultra')}>
          {pastel ? '✨ ' : ''}Grafik: {QUALITY_LABEL[quality]}
        </button>
      </div>
      <SunPanel when={when} setWhen={setWhen} play={play} setPlay={setPlay} open={sunOpen} setOpen={setSunOpen} pastel={pastel} sun={sun} />
      {walk && (
        <>
          <WalkBubble pastel={pastel} />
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

const DATES: [string, number, number][] = [
  ['21. März', 2, 21],
  ['21. Juni', 5, 21],
  ['21. Sept.', 8, 21],
  ['21. Dez.', 11, 21],
];

/** Uhrzeit-/Datumsregler für den Sonnenverlauf. */
function SunPanel({ when, setWhen, play, setPlay, open, setOpen, pastel, sun }: { when: Date; setWhen: (d: Date) => void; play: boolean; setPlay: (b: boolean) => void; open: boolean; setOpen: (b: boolean) => void; pastel: boolean; sun: { azimuth: number; altitude: number } }) {
  const apt = useStore((s) => s.project.apartment);
  const bp = berlinParts(when);
  const times = useMemo(() => sunTimes(when), [bp.y, bp.m, bp.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const fallback = sunnyOpenings(apt, sun.azimuth, sun.altitude);
  const sunHits = useSunLight((s) => s.hits);
  const ready = useSunLight((s) => s.ready);
  // pro Raum: stärkster Lichteinfall (genau berechnet inkl. Bäume, Nachbarhäuser, Dachüberstand, Laibung)
  const byRoom = new Map<string, { frac: number; blocker: string | null }>();
  for (const h of Object.values(sunHits)) {
    if (!h.room) continue;
    const prev = byRoom.get(h.room);
    if (!prev || h.frac > prev.frac) byRoom.set(h.room, { frac: h.frac, blocker: h.blocker });
  }
  const lit = ready ? [...byRoom].filter(([, v]) => v.frac >= 0.1).sort((a, b) => b[1].frac - a[1].frac) : fallback.map((f) => [f.room, { frac: 1, blocker: null }] as const);
  const shaded = ready ? [...byRoom].filter(([, v]) => v.frac < 0.1 && v.blocker) : [];
  const rooms = [...new Set(lit.map(([r]) => r))];
  const hhmm = berlinTime;
  const minutes = bp.h * 60 + bp.mi;
  const setMinutes = (m: number) => setWhen(fromBerlin(bp.y, bp.m, bp.d, Math.floor(m / 60), m % 60));
  const card = pastel ? 'rounded-[22px] bg-white/95 shadow-[0_8px_26px_rgba(80,60,140,0.18)] dark:bg-[#2a2738]/95' : 'rounded-lg border border-black/10 bg-white/95 shadow dark:border-white/10 dark:bg-neutral-800/95';
  const icon = sun.altitude > 0 ? '☀️' : '🌙';
  return (
    <div className="absolute left-2 top-12 z-20 max-w-[calc(100%-16px)]" style={{ width: open ? 330 : undefined }}>
      <button type="button" onClick={() => setOpen(!open)} className={cx('spring flex items-center gap-2 px-3 py-1.5 text-[13px] font-semibold', card, !pastel && 'font-mono text-[12px]')}>
        <span>{icon}</span>
        {berlinDate(when)} · {hhmm(when)}
        <span className="text-neutral-400">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className={cx('fade-up mt-1.5 p-3', card)}>
          <div className="mb-2 flex items-center gap-2">
            <button type="button" onClick={() => setPlay(!play)} className="spring flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white" aria-label={play ? 'Anhalten' : 'Tagesverlauf abspielen'}>
              {play ? '❚❚' : '▶'}
            </button>
            <input type="range" min={300} max={1320} step={15} value={Math.min(1320, Math.max(300, minutes))} onChange={(e) => setMinutes(Number(e.target.value))} className="w-full accent-[rgb(var(--accent))]" aria-label="Uhrzeit" />
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            <button type="button" className="spring rounded-full bg-black/5 px-2.5 py-1 text-[12px] font-semibold dark:bg-white/10" onClick={() => { const n = berlinParts(new Date()); setWhen(fromBerlin(n.y, n.m, n.d, bp.h, bp.mi)); }}>
              Heute
            </button>
            {DATES.map(([l, mo, d]) => (
              <button key={l} type="button" className={cx('spring rounded-full px-2.5 py-1 text-[12px] font-semibold', bp.m === mo && bp.d === d ? 'bg-accent text-white' : 'bg-black/5 dark:bg-white/10')} onClick={() => setWhen(fromBerlin(bp.y, mo, d, bp.h, bp.mi))}>
                {l}
              </button>
            ))}
          </div>
          <div className="text-[12.5px] leading-snug text-neutral-600 dark:text-neutral-300">
            {sun.altitude > 0 ? (
              <>
                Sonne aus <b>{compassName(sun.azimuth)}</b> ({Math.round(sun.azimuth)}°), <b>{Math.round(sun.altitude)}°</b> hoch.
                <br />
                {rooms.length ? (
                  <>
                    ☀️ Scheint herein:{' '}
                    {lit.map(([r, v], i) => (
                      <span key={r}>
                        {i > 0 && ', '}
                        <b>{r}</b> {Math.round(v.frac * 100)} %{v.blocker && v.frac < 0.9 ? ` (teils ${v.blocker})` : ''}
                      </span>
                    ))}
                  </>
                ) : (
                  'Keine direkte Sonne in der Wohnung.'
                )}
                {shaded.length > 0 && (
                  <>
                    <br />
                    🌳 Verschattet: {shaded.map(([r, v]) => `${r} (${v.blocker})`).join(', ')}
                  </>
                )}
              </>
            ) : (
              'Die Sonne ist untergegangen – Licht an. 🌙'
            )}
            <div className="mt-1 text-[11.5px] text-neutral-500">
              Aufgang {hhmm(times.rise)} · Untergang {hhmm(times.set)} · {LOCATION.label}, Norden laut Originalplan
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
