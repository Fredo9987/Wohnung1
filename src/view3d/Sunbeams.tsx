import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { create } from 'zustand';
import type { Apartment, Opening } from '../model/types';
import { add, mul, openingGeometry, wallDir } from '../geometry/geom';
import { roofWindowQuad, wallTopAt } from './build';
import { sunDirection } from './sun';
import { useStore } from '../store/useStore';

const M = 0.01;

export type Aperture = { id: string; kind: Opening['kind']; room: string; corners: THREE.Vector3[]; out: THREE.Vector3 };

/** Lichtöffnungen (Glasfläche innerhalb des Rahmens) in Weltkoordinaten (Meter). */
export function apertures(apt: Apartment): Aperture[] {
  const out: Aperture[] = [];
  for (const o of apt.openings) {
    if (!(o.kind === 'window' || o.kind === 'balconyDoor' || o.kind === 'roofWindow')) continue;
    const w = apt.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const roomId = (o.rooms ?? []).find((r) => r !== 'balkon') ?? o.rooms?.[0];
    const room = apt.rooms.find((r) => r.id === roomId)?.name ?? '';
    if (o.kind === 'roofWindow') {
      const q = roofWindowQuad(apt, o);
      if (!q) continue;
      const corners = q.map(({ p, h }) => new THREE.Vector3(p.x * M, h * M, p.y * M));
      const n = new THREE.Vector3().subVectors(corners[1], corners[0]).cross(new THREE.Vector3().subVectors(corners[3], corners[0])).normalize();
      if (n.y < 0) n.negate();
      out.push({ id: o.id, kind: o.kind, room, corners, out: n });
      continue;
    }
    const g = openingGeometry(o, w);
    const d = wallDir(w);
    const top = wallTopAt(apt, w, g.center);
    const lo = o.sill + 7;
    const hi = Math.min(o.sill + o.height, top) - 7;
    if (hi <= lo) continue;
    const a = add(g.start, mul(d, 7));
    const b = add(g.end, mul(d, -7));
    const corners = [
      new THREE.Vector3(a.x * M, lo * M, a.y * M),
      new THREE.Vector3(b.x * M, lo * M, b.y * M),
      new THREE.Vector3(b.x * M, hi * M, b.y * M),
      new THREE.Vector3(a.x * M, hi * M, a.y * M),
    ];
    out.push({ id: o.id, kind: o.kind, room, corners, out: new THREE.Vector3(-g.swingN.x, 0, -g.swingN.y) });
  }
  return out;
}

export type SunHit = { room: string; kind: Opening['kind']; frac: number; blocker: 'Bäume' | 'Nachbarhaus' | 'Dach/Gaube' | 'Balkongeländer' | 'Balkondach' | 'Laibung' | null };
/** Ergebnis der Sonnenstrahl-Berechnung (für das Sonnen-Panel). */
export const useSunLight = create<{ hits: Record<string, SunHit>; ready: boolean }>(() => ({ hits: {}, ready: false }));

type Beam = { id: string; geo: THREE.BufferGeometry; strength: number; patch: THREE.Vector3; area: number };

const beamMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#fff1d6') }, uStrength: { value: 0.1 } },
    vertexShader: /* glsl */ `
      attribute vec2 beam;
      varying vec2 vBeam;
      void main() {
        vBeam = beam;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vBeam;
      void main() {
        float across = vBeam.x, along = vBeam.y;
        float edge = smoothstep(0.0, 0.22, across) * smoothstep(1.0, 0.78, across);
        float a = uStrength * edge * smoothstep(0.0, 0.05, along) * (1.0 - 0.6 * along) * smoothstep(1.0, 0.86, along);
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });

function prism(c: THREE.Vector3[], e: THREE.Vector3[]) {
  const pos: number[] = [];
  const bm: number[] = [];
  for (let k = 0; k < 4; k++) {
    const k1 = (k + 1) % 4;
    const v = [
      [c[k], 0, 0],
      [c[k1], 1, 0],
      [e[k1], 1, 1],
      [c[k], 0, 0],
      [e[k1], 1, 1],
      [e[k], 0, 1],
    ] as const;
    for (const [p, x, y] of v) {
      pos.push(p.x, p.y, p.z);
      bm.push(x, y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('beam', new THREE.Float32BufferAttribute(bm, 2));
  return g;
}

function meshesUnder(scene: THREE.Scene, name: string, skip: (m: THREE.Mesh) => boolean) {
  const out: THREE.Object3D[] = [];
  scene.getObjectByName(name)?.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !skip(o as THREE.Mesh)) out.push(o);
  });
  return out;
}

/**
 * Exakte Sonnenstrahlen: für jedes Fenster wird per Raycast geprüft, ob Bäume, Nachbarhäuser, eigenes Dach,
 * Balkondecke oder Laibung die Sonne verdecken (Anteil 0–1). Hereinfallendes Licht wird als Lichtkegel bis zum
 * ersten Hindernis im Raum (Boden, Wand, Möbel) gezeichnet, und es gibt eine warme Aufhellung (indirektes Licht).
 */
export function Sunbeams({ az, alt, version, beams = true, maxBounce = 4 }: { az: number; alt: number; version: unknown; beams?: boolean; maxBounce?: number }) {
  const { scene, invalidate } = useThree();
  const apt = useStore((st) => st.project.apartment);
  const [list, setList] = useState<Beam[]>([]);
  const mats = useMemo(() => new Map<string, THREE.ShaderMaterial>(), []);
  const aps = useMemo(() => (apt ? apertures(apt) : []), [apt]);

  useEffect(() => {
    if (!apt) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      scene.updateMatrixWorld();
      const dirV = sunDirection(az, alt, apt.northDeg ?? 0);
      const toSun = new THREE.Vector3(dirV.x, dirV.y, dirV.z).normalize();
      const light = toSun.clone().negate();
      const isGlass = (m: THREE.Mesh) => m.name === 'glass' || m.name === 'frames';
      const outside = [...meshesUnder(scene, 'sun-outside', () => false), ...meshesUnder(scene, 'sun-apartment', isGlass)];
      const inside = [...meshesUnder(scene, 'sun-apartment', isGlass), ...meshesUnder(scene, 'sun-items', () => false)];
      const rc = new THREE.Raycaster();
      const hits: Record<string, SunHit> = {};
      const next: Beam[] = [];
      for (const ap of aps) {
        const facing = ap.out.dot(toSun);
        if (alt <= 0.5 || facing <= 0.02) {
          hits[ap.id] = { room: ap.room, kind: ap.kind, frac: 0, blocker: null };
          continue;
        }
        const center = ap.corners.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(0.25);
        const samples = [center, ...ap.corners.map((p) => p.clone().lerp(center, 0.2))];
        let lit = 0;
        const blockers: Record<string, number> = {};
        for (const s of samples) {
          rc.set(s.clone().addScaledVector(toSun, 0.03), toSun);
          rc.far = 250;
          const h = rc.intersectObjects(outside, false)[0];
          if (!h) {
            lit += 1;
            continue;
          }
          const n = h.object.name;
          const kind = n === 'tree-crowns' || n === 'tree-trunks' ? 'Bäume' : n === 'house' ? 'Nachbarhaus' : n === 'railing' ? 'Balkongeländer' : n === 'soffit' ? 'Balkondach' : h.distance < 0.5 ? 'Laibung' : 'Dach/Gaube';
          blockers[kind] = (blockers[kind] ?? 0) + 1;
          if (n === 'tree-crowns') lit += 0.25; // Blätterdach lässt etwas Licht durch
        }
        const frac = lit / samples.length;
        const blocker = (Object.entries(blockers).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null) as SunHit['blocker'];
        hits[ap.id] = { room: ap.room, kind: ap.kind, frac, blocker: frac < 0.98 ? blocker : null };
        if (frac < 0.05) continue;
        // Strahlende: erstes Hindernis im Raum je Ecke
        const ends = ap.corners.map((c) => {
          rc.set(c.clone().addScaledVector(light, 0.04), light);
          rc.far = 12;
          const h = rc.intersectObjects(inside, false)[0];
          const t = h ? h.distance + 0.04 : Math.min(12, c.y / Math.max(0.05, -light.y));
          return c.clone().addScaledVector(light, t);
        });
        const patch = ends.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(0.25);
        const area = ap.corners[0].distanceTo(ap.corners[1]) * ap.corners[1].distanceTo(ap.corners[2]) * facing;
        next.push({ id: ap.id, geo: prism(ap.corners, ends), strength: frac * Math.min(1, alt / 12), patch, area: area * frac });
      }
      useSunLight.setState({ hits, ready: true });
      setList((old) => {
        old.forEach((b) => b.geo.dispose());
        return next;
      });
      invalidate();
    };
    // eine Frame warten, damit alle Meshes/Matrizen aktuell sind; nach dem Laden (Texturen, Möbel) noch einmal
    const raf = requestAnimationFrame(run);
    const late = setTimeout(run, 900);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(late);
    };
  }, [scene, apt, aps, az, alt, version, invalidate]);

  useEffect(() => () => list.forEach((b) => b.geo.dispose()), [list]);

  const mat = (id: string, strength: number) => {
    let m = mats.get(id);
    if (!m) {
      m = beamMaterial();
      mats.set(id, m);
    }
    m.uniforms.uStrength.value = 0.32 * strength;
    const low = Math.max(0, Math.min(1, alt / 25));
    m.uniforms.uColor.value.set('#ffc98a').lerp(new THREE.Color('#fff4df'), low);
    return m;
  };
  // Indirektes Licht: feste Anzahl Lampen (keine Shader-Neukompilierung beim Abspielen)
  const bounce = [...list].sort((a, b) => b.area - a.area).slice(0, maxBounce);
  return (
    <group>
      {beams && list.map((b) => <mesh key={b.id} geometry={b.geo} material={mat(b.id, b.strength)} renderOrder={10} frustumCulled={false} />)}
      {Array.from({ length: maxBounce }, (_, i) => {
        const b = bounce[i];
        return (
          <pointLight
            key={i}
            position={b ? [b.patch.x, Math.max(0.25, b.patch.y + 0.35), b.patch.z] : [0, -50, 0]}
            intensity={b ? Math.min(2.2, 0.9 * b.area) * b.strength : 0}
            distance={5.5}
            decay={1.4}
            color="#ffdcae"
          />
        );
      })}
    </group>
  );
}
