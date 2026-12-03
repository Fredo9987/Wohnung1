import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { grass, roofTiles } from './textures';

/**
 * Stilisierte Umgebung (Annahmen, nicht vermessen): Wohnungsboden ≈ 6 m über Gelände (Dachgeschoss über zwei
 * Etagen), Park mit Bäumen vor dem Südbalkon, Nachbarhaus mit rotem Ziegeldach östlich (wie auf den Balkonfotos),
 * eigene Dachflächen vor den Gauben. Einheiten: Meter, x = Plan-x, z = Plan-y.
 */
export const GROUND = -6;

function quad(p: number[][], uvScale = 1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(p.flat());
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const a = new THREE.Vector3(...(p[0] as [number, number, number]));
  const b = new THREE.Vector3(...(p[1] as [number, number, number]));
  const d = new THREE.Vector3(...(p[p.length - 1] as [number, number, number]));
  const u = b.clone().sub(a);
  const v = d.clone().sub(a);
  const uv: number[] = [];
  for (const q of p) {
    const w = new THREE.Vector3(...(q as [number, number, number])).sub(a);
    uv.push((w.dot(u.clone().normalize()) / uvScale), (w.dot(v.clone().normalize()) / uvScale));
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  g.computeVertexNormals();
  return g;
}

/** Satteldach-Haus: Körper + zwei Dachflächen + Giebeldreiecke. */
function House({ x0, z0, x1, z1, eave, ridge, alongZ, color = '#efe9df' }: { x0: number; z0: number; x1: number; z1: number; eave: number; ridge: number; alongZ: boolean; color?: string }) {
  const roof = useMemo(() => {
    const o = 0.4; // Dachüberstand
    if (alongZ) {
      const xm = (x0 + x1) / 2;
      return [
        quad([[x0 - o, eave - 0.2, z0 - o], [xm, ridge, z0 - o], [xm, ridge, z1 + o], [x0 - o, eave - 0.2, z1 + o]]),
        quad([[x1 + o, eave - 0.2, z1 + o], [xm, ridge, z1 + o], [xm, ridge, z0 - o], [x1 + o, eave - 0.2, z0 - o]]),
      ];
    }
    const zm = (z0 + z1) / 2;
    return [
      quad([[x1 + o, eave - 0.2, z0 - o], [x1 + o, ridge, zm], [x0 - o, ridge, zm], [x0 - o, eave - 0.2, z0 - o]]),
      quad([[x0 - o, eave - 0.2, z1 + o], [x0 - o, ridge, zm], [x1 + o, ridge, zm], [x1 + o, eave - 0.2, z1 + o]]),
    ];
  }, [x0, z0, x1, z1, eave, ridge, alongZ]);
  const gables = useMemo(() => {
    if (alongZ) {
      const xm = (x0 + x1) / 2;
      return [quad([[x0, eave, z0], [x1, eave, z0], [xm, ridge, z0]]), quad([[x1, eave, z1], [x0, eave, z1], [xm, ridge, z1]])];
    }
    const zm = (z0 + z1) / 2;
    return [quad([[x0, eave, z1], [x0, eave, z0], [x0, ridge, zm]]), quad([[x1, eave, z0], [x1, eave, z1], [x1, ridge, zm]])];
  }, [x0, z0, x1, z1, eave, ridge, alongZ]);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ map: roofTiles(), roughness: 0.9, side: THREE.DoubleSide }), []);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }), [color]);
  const h = eave - GROUND;
  // Fensterreihen als dunkle Flächen
  const wins = useMemo(() => {
    const out: { p: [number, number, number]; s: [number, number, number] }[] = [];
    for (let fl = 0; fl < 2; fl++) {
      const y = GROUND + 1.2 + fl * 2.8 + 0.7;
      for (let k = 0; k < 3; k++) {
        const fx = x0 + ((k + 0.5) / 3) * (x1 - x0);
        out.push({ p: [fx, y, z0 - 0.02], s: [1.1, 1.3, 0.05] }, { p: [fx, y, z1 + 0.02], s: [1.1, 1.3, 0.05] });
      }
    }
    return out;
  }, [x0, x1, z0, z1]);
  return (
    <group>
      <mesh name="house" position={[(x0 + x1) / 2, GROUND + h / 2, (z0 + z1) / 2]} castShadow receiveShadow material={wallMat}>
        <boxGeometry args={[x1 - x0, h, z1 - z0]} />
      </mesh>
      {gables.map((g, i) => (
        <mesh key={`g${i}`} name="house" geometry={g} material={wallMat} castShadow />
      ))}
      {roof.map((g, i) => (
        <mesh key={`r${i}`} name="house" geometry={g} material={roofMat} castShadow receiveShadow />
      ))}
      {wins.map((w, i) => (
        <mesh key={`w${i}`} position={w.p}>
          <boxGeometry args={w.s} />
          <meshStandardMaterial color="#3b4a58" roughness={0.3} metalness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Bäume als Instanzen (wenige Draw-Calls). */
function Trees() {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const trees = useMemo(() => {
    const r = rng(42);
    const out: { x: number; z: number; h: number; c: number }[] = [];
    // Park vor dem Südbalkon (Plan „oben“ = −z)
    // Parkbäume erst ab ca. 14 m Abstand und 5,5–10 m hoch: Kronen reichen etwa bis zur Höhe des Dachgeschosses
    while (out.length < 40) {
      const x = -26 + r() * 60;
      const z = -64 + r() * 50;
      if (z > -14 && x > -16 && x < 24) continue;
      if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 4.8)) continue;
      out.push({ x, z, h: 5.5 + r() * 4.5, c: r() });
    }
    // einzelne Bäume rundum
    for (const [x, z] of [[-17, 15], [27, 8], [25, 22], [-20, 32], [6, 42], [31, -3], [-29, 4]]) out.push({ x, z, h: 5 + r() * 4, c: r() });
    return out;
  }, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    trees.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, GROUND + t.h * 0.22, t.z), new THREE.Quaternion(), new THREE.Vector3(0.22, t.h * 0.44, 0.22));
      trunks.current?.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(t.x, GROUND + t.h * 0.62, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.c * 6, 0)), new THREE.Vector3(t.h * 0.3, t.h * 0.36, t.h * 0.3));
      crowns.current?.setMatrixAt(i, m);
      crowns.current?.setColorAt(i, col.setHSL(0.25 + t.c * 0.07, 0.42, 0.28 + t.c * 0.1));
    });
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
    if (crowns.current) {
      crowns.current.instanceMatrix.needsUpdate = true;
      if (crowns.current.instanceColor) crowns.current.instanceColor.needsUpdate = true;
    }
  }, [trees]);
  return (
    <group>
      <instancedMesh name="tree-trunks" ref={trunks} args={[undefined, undefined, trees.length]} castShadow>
        <cylinderGeometry args={[1, 1.2, 1, 7]} />
        <meshStandardMaterial color="#6b4f36" roughness={1} />
      </instancedMesh>
      <instancedMesh name="tree-crowns" ref={crowns} args={[undefined, undefined, trees.length]} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.95} flatShading />
      </instancedMesh>
    </group>
  );
}

/** Eigenes Haus unterhalb der Wohnung und Dachflächen vor den Gauben (aus dem Grundriss abgeleitet). */
function OwnHouse() {
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ map: roofTiles(), roughness: 0.9, side: THREE.DoubleSide }), []);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3efe8', roughness: 0.95 }), []);
  const t61 = Math.tan((61 * Math.PI) / 180);
  const t55 = Math.tan((55 * Math.PI) / 180);
  const hAt = (x: number) => 0.75 - Math.abs(x) * t61; // Dachhöhe ab Kniestock-Außenkante
  const roofs = useMemo(
    () => [
      // links (Ost): Abseite vor Bad, Küche/Schlafen (Gaube) und Giebelteil
      quad([[-0.25, hAt(1.55), 6.0], [1.3, 0.75, 6.0], [1.3, 0.75, 7.36], [-0.25, hAt(1.55), 7.36]], 0.6),
      quad([[-0.25, hAt(1.55), 7.36], [0.76, hAt(0.54), 7.36], [0.76, hAt(0.54), 12.27], [-0.25, hAt(1.55), 12.27]], 0.6),
      quad([[-0.25, hAt(1.55), 12.27], [1.3, 0.75, 12.27], [1.3, 0.75, 14.25], [-0.25, hAt(1.55), 14.25]], 0.6),
      // rechts (West): Gaube Treppe/WC/Büro, dann Giebelteil
      quad([[8.25, hAt(1.55), 6.0], [7.54, hAt(0.84), 6.0], [7.54, hAt(0.84), 11.7], [8.25, hAt(1.55), 11.7]], 0.6),
      quad([[8.25, hAt(1.55), 11.7], [6.7, 0.75, 11.7], [6.7, 0.75, 14.25], [8.25, hAt(1.55), 14.25]], 0.6),
      // Dachfläche links neben dem Wohnzimmer (3,61 m laut Plan)
      quad([[-1.81, 1.75 - 3.61 * t55, 0.75], [1.8, 1.75, 0.75], [1.8, 1.75, 6.0], [-1.81, 1.75 - 3.61 * t55, 6.0]], 0.6),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const body: [number, number, number, number, number][] = [
    [0, 6, 8, 14, -0.03],
    [1.8, 2, 6.04, 6, -0.03],
    [-1.6, 0.9, 1.8, 6, 1.75 - 3.61 * t55 - 0.05],
  ];
  return (
    <group>
      {body.map(([x0, z0, x1, z1, top], i) => (
        <mesh key={i} position={[(x0 + x1) / 2, (GROUND + top) / 2, (z0 + z1) / 2]} material={wallMat} castShadow receiveShadow>
          <boxGeometry args={[x1 - x0, top - GROUND, z1 - z0]} />
        </mesh>
      ))}
      {/* Balkonplatte */}
      <mesh position={[4.3, -0.15, 1.0]} material={wallMat} castShadow receiveShadow>
        <boxGeometry args={[3.1, 0.28, 2.0]} />
      </mesh>
      {roofs.map((g, i) => (
        <mesh key={`r${i}`} geometry={g} material={roofMat} castShadow receiveShadow />
      ))}
    </group>
  );
}

export default function Surroundings() {
  const grassMat = useMemo(() => {
    const t = grass().clone();
    t.repeat.set(30, 30);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  }, []);
  return (
    <group name="sun-outside">
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, GROUND, 4]} receiveShadow material={grassMat}>
        <planeGeometry args={[160, 160]} />
      </mesh>
      {/* Weg durch den Park */}
      <mesh rotation={[-Math.PI / 2, 0, 0.35]} position={[4, GROUND + 0.02, -30]} receiveShadow>
        <planeGeometry args={[3, 70]} />
        <meshStandardMaterial color="#d8cdb6" roughness={1} />
      </mesh>
      {/* Straße hinter dem Haus */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, GROUND + 0.01, 18]} receiveShadow>
        <planeGeometry args={[120, 6]} />
        <meshStandardMaterial color="#8d8f92" roughness={1} />
      </mesh>
      <OwnHouse />
      <House x0={-13} z0={-2} x1={-3} z1={9} eave={0.4} ridge={4.6} alongZ />
      <House x0={13} z0={1} x1={23} z1={12} eave={-0.3} ridge={3.8} alongZ color="#f2ece0" />
      <House x0={-1} z0={23} x1={10} z1={32} eave={0.2} ridge={4.2} alongZ={false} color="#ebe5da" />
      <House x0={-24} z0={18} x1={-13} z1={27} eave={-1} ridge={3} alongZ={false} />
      <House x0={0} z0={-74} x1={14} z1={-64} eave={1} ridge={5.5} alongZ={false} color="#f4f0e8" />
      <Trees />
    </group>
  );
}
