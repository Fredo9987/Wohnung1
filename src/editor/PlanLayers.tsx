import { memo, useMemo, type ComponentProps } from "react";
import { Circle, Group, Line, Rect, Text, Shape } from "react-konva";
import type { Apartment, Fixture, FurnitureItem, Vec2 } from "../model/types";
import type { PlanTheme } from "../render/theme";
import { symbolPrims, type Prim } from "../render/symbols";
import {
  add,
  numDE,
  doorSwingPolygon,
  formatM,
  mul,
  openingGeometry,
  perp,
  round,
  slopeInward,
  wallDir,
  wallSegmentPolygon,
  wallSolidIntervals,
  rotate,
  v,
  slopeDistanceForHeight,
  slopeBand,
  DEG,
} from "../geometry/geom";
import {
  dimensionChains,
  planBounds,
  roomMetrics,
  slopeBands,
  slopeContours,
} from "../render/planData";
import { footprintParts } from "../checks/footprint";

const flat = (pts: Vec2[]) => pts.flatMap((p) => [p.x, p.y]);
const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif';

/**
 * Text mit konstanter Bildschirm-Schriftgröße: Größen werden in Weltkoordinaten (cm) übergeben,
 * intern aber in Pixeln gesetzt und per scale zurückskaliert. So muss Konva beim Zoomen
 * nichts neu vermessen (measureText war der größte Zoom-Bremser).
 */
const r2 = (n: number) => Math.round(n * 100) / 100;
function ZText({
  k,
  fontSize = 10,
  width,
  offsetX = 0,
  offsetY = 0,
  ...rest
}: ComponentProps<typeof Text> & { k: number }) {
  return (
    <Text
      {...rest}
      fontSize={r2(fontSize * k)}
      width={width === undefined ? undefined : Math.round((width * k) / 4) * 4}
      offsetX={offsetX * k}
      offsetY={offsetY * k}
      scaleX={1 / k}
      scaleY={1 / k}
      perfectDrawEnabled={false}
      listening={false}
    />
  );
}

export function PrimNode({ p }: { p: Prim }) {
  const common = {
    strokeScaleEnabled: false,
    perfectDrawEnabled: false,
    listening: false,
  } as const;
  if (p.t === "rect")
    return (
      <Rect
        {...common}
        x={p.x}
        y={p.y}
        width={p.w}
        height={p.h}
        cornerRadius={p.r ?? 0}
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.sw ?? 1}
        dash={p.dash}
        opacity={p.op ?? 1}
      />
    );
  if (p.t === "circle")
    return (
      <Circle
        {...common}
        x={p.x}
        y={p.y}
        radius={p.r}
        fill={p.fill}
        stroke={p.stroke}
        strokeWidth={p.sw ?? 1}
        dash={p.dash}
        opacity={p.op ?? 1}
      />
    );
  return (
    <Line
      {...common}
      points={p.pts}
      stroke={p.stroke}
      strokeWidth={p.sw ?? 1}
      dash={p.dash}
      closed={p.closed}
      fill={p.fill}
      opacity={p.op ?? 1}
      lineJoin="round"
      lineCap="round"
    />
  );
}

// ---------------------------------------------------------------- Raster
export const GridLayer = memo(function GridLayer({
  apt,
  spacing,
  scale,
  theme,
}: {
  apt: Apartment;
  spacing: number;
  scale: number;
  theme: PlanTheme;
}) {
  const lines = useMemo(() => {
    if (!spacing) return [];
    const bb = planBounds(apt);
    const pad = 150;
    const x0 = Math.floor((bb.minX - pad) / 100) * 100;
    const x1 = Math.ceil((bb.maxX + pad) / 100) * 100;
    const y0 = Math.floor((bb.minY - pad) / 100) * 100;
    const y1 = Math.ceil((bb.maxY + pad) / 100) * 100;
    const minorVisible = spacing * scale >= 4;
    const out: { pts: number[]; major: boolean }[] = [];
    const step = minorVisible ? spacing : 50;
    for (let x = x0; x <= x1; x += step)
      out.push({ pts: [x, y0, x, y1], major: x % 100 === 0 });
    for (let y = y0; y <= y1; y += step)
      out.push({ pts: [x0, y, x1, y], major: y % 100 === 0 });
    return out;
  }, [apt, spacing, scale]);
  // ein einziges Shape statt hunderter Linien → viel weniger Zeichenaufwand beim Zoomen/Verschieben
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx, shape) => {
        const k = shape.getAbsoluteScale().x || 1;
        const c = ctx._context;
        c.lineWidth = 1 / k;
        for (const major of [false, true]) {
          c.beginPath();
          for (const l of lines) {
            if (l.major !== major) continue;
            c.moveTo(l.pts[0], l.pts[1]);
            c.lineTo(l.pts[2], l.pts[3]);
          }
          c.strokeStyle = major ? theme.gridMajor : theme.grid;
          c.stroke();
        }
      }}
    />
  );
});

// ---------------------------------------------------------------- Räume
export const RoomsLayer = memo(function RoomsLayer({
  apt,
  theme,
  selectedRoom,
}: {
  apt: Apartment;
  theme: PlanTheme;
  selectedRoom?: string;
}) {
  return (
    <Group listening={false}>
      {apt.rooms.map((r) => (
        <Group key={r.id}>
          <Line
            points={flat(r.polygon)}
            closed
            fill={theme.roomFill[r.type] ?? theme.roomFill.living}
            stroke={r.id === selectedRoom ? theme.select : theme.roomStroke}
            strokeWidth={r.id === selectedRoom ? 2.5 : 1}
            strokeScaleEnabled={false}
            perfectDrawEnabled={false}
          />
          {(r.type === "bath" ||
            r.type === "wc" ||
            r.type === "kitchen" ||
            r.type === "balcony" ||
            r.type === "stairwell") && (
            <FloorPattern poly={r.polygon} type={r.type} theme={theme} />
          )}
        </Group>
      ))}
    </Group>
  );
});

function FloorPattern({
  poly,
  type,
  theme,
}: {
  poly: Vec2[];
  type: string;
  theme: PlanTheme;
}) {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const step = type === "balcony" ? 14 : 30;
  const color = theme.dark ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.05)";
  const lines: number[][] = [];
  if (type === "balcony")
    for (let x = minX + step; x < maxX; x += step)
      lines.push([x, minY, x, maxY]);
  else if (type !== "stairwell") {
    for (let x = minX + step; x < maxX; x += step)
      lines.push([x, minY, x, maxY]);
    for (let y = minY + step; y < maxY; y += step)
      lines.push([minX, y, maxX, y]);
  }
  return (
    <Group
      clipFunc={(ctx) => {
        ctx.beginPath();
        poly.forEach((p, i) =>
          i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
        );
        ctx.closePath();
      }}
    >
      {lines.map((l, i) => (
        <Line
          key={i}
          points={l}
          stroke={color}
          strokeWidth={1}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  );
}

// ---------------------------------------------------------------- Dachschrägen
export const SlopesLayer = memo(function SlopesLayer({
  apt,
  theme,
  scale,
  showLabels,
}: {
  apt: Apartment;
  theme: PlanTheme;
  scale: number;
  showLabels: boolean;
}) {
  return (
    <Group listening={false}>
      {apt.slopes.map((s) => {
        const rooms = apt.rooms.filter((r) => s.roomIds.includes(r.id));
        const clip = (ctx: {
          beginPath: () => void;
          moveTo: (x: number, y: number) => void;
          lineTo: (x: number, y: number) => void;
          closePath: () => void;
        }) => {
          ctx.beginPath();
          for (const r of rooms) {
            r.polygon.forEach((p, i) =>
              i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
            );
            ctx.closePath();
          }
        };
        const bands = slopeBands(s);
        const fills = [theme.slopeA, theme.slopeB, theme.slopeC];
        const n = slopeInward(s);
        const d150 = slopeDistanceForHeight(s, 150);
        // Schraffur im Bereich < 1,50 m
        const hatch: number[][] = [];
        const L = Math.hypot(s.line.b.x - s.line.a.x, s.line.b.y - s.line.a.y);
        const dirAB = mul(
          v(s.line.b.x - s.line.a.x, s.line.b.y - s.line.a.y),
          1 / (L || 1),
        );
        for (let k = -d150; k < L; k += 14) {
          const p0 = add(s.line.a, mul(dirAB, k));
          const p1 = add(add(p0, mul(n, d150)), mul(dirAB, d150));
          hatch.push([p0.x, p0.y, p1.x, p1.y]);
        }
        const contours = slopeContours(s);
        return (
          <Group key={s.id} clipFunc={clip}>
            {bands.map((b, i) => (
              <Line
                key={i}
                points={flat(b.poly)}
                closed
                fill={fills[b.level]}
                perfectDrawEnabled={false}
              />
            ))}
            <Group
              clipFunc={(ctx) => {
                const band = slopeBand(s, -1, s.extent);
                ctx.beginPath();
                band.forEach((p, i) =>
                  i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
                );
                ctx.closePath();
              }}
            >
              {hatch.map((h, i) => (
                <Line
                  key={`h${i}`}
                  points={h}
                  stroke={theme.hatch}
                  strokeWidth={1}
                  strokeScaleEnabled={false}
                  perfectDrawEnabled={false}
                />
              ))}
            </Group>
            {contours.map((c) => (
              <Line
                key={`c${c.h}`}
                points={flat([c.poly[0], c.poly[1]])}
                stroke={theme.slopeLine}
                strokeWidth={c.h === 200 ? 1.4 : 1}
                dash={[6, 4]}
                strokeScaleEnabled={false}
              />
            ))}
            <Line
              points={flat([
                slopeBandEdge(s, s.extent)[0],
                slopeBandEdge(s, s.extent)[1],
              ])}
              stroke={theme.slopeLine}
              strokeWidth={1}
              dash={[2, 4]}
              strokeScaleEnabled={false}
            />
            {showLabels &&
              rooms.flatMap((r) =>
                contours
                  .filter((c) => c.h === 150 || c.h === 200)
                  .map((c) => {
                    const ys = r.polygon.map((p) => dot2(p, dirAB));
                    const startT = Math.max(
                      0,
                      Math.min(...ys) - dot2(s.line.a, dirAB),
                    );
                    const pos = add(
                      add(s.line.a, mul(dirAB, startT + 12 / scale)),
                      mul(n, c.d),
                    );
                    const vertical = Math.abs(dirAB.y) > Math.abs(dirAB.x);
                    return (
                      <ZText
                        k={scale}
                        key={`${r.id}-${c.h}`}
                        x={pos.x}
                        y={pos.y}
                        text={`${numDE(c.h / 100, 2, 2)} m`}
                        fontSize={10 / scale}
                        fontFamily={FONT}
                        fill={theme.slopeLine}
                        rotation={vertical ? 90 : 0}
                        offsetY={
                          vertical
                            ? s.inwardSide === 1
                              ? 12 / scale
                              : -2 / scale
                            : 12 / scale
                        }
                        offsetX={0}
                        listening={false}
                      />
                    );
                  }),
              )}
          </Group>
        );
      })}
    </Group>
  );
});

const dot2 = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
function slopeBandEdge(s: Apartment["slopes"][number], d: number) {
  const n = slopeInward(s);
  return [add(s.line.a, mul(n, d)), add(s.line.b, mul(n, d))];
}

// ---------------------------------------------------------------- Wände & Öffnungen
export const WallsLayer = memo(function WallsLayer({
  apt,
  theme,
  scale,
  selected,
}: {
  apt: Apartment;
  theme: PlanTheme;
  scale: number;
  selected?: { kind: string; id: string } | null;
}) {
  const wallById = new Map(apt.walls.map((w) => [w.id, w]));
  return (
    <Group listening={false}>
      {apt.walls.map((w) =>
        wallSolidIntervals(w, apt.openings, true).map(([t0, t1], i) => (
          <Line
            key={`${w.id}-${i}`}
            points={flat(wallSegmentPolygon(w, t0, t1))}
            closed
            fill={
              w.kind === "railing"
                ? theme.railing
                : w.kind === "interior"
                  ? theme.wallInterior
                  : theme.wall
            }
            stroke={
              selected?.kind === "wall" && selected.id === w.id
                ? theme.select
                : undefined
            }
            strokeWidth={3}
            strokeScaleEnabled={false}
            perfectDrawEnabled={false}
          />
        )),
      )}
      {apt.openings.map((o) => {
        const w = wallById.get(o.wallId);
        if (!w) return null;
        const g = openingGeometry(o, w);
        const isSel = selected?.kind === "opening" && selected.id === o.id;
        const stroke = isSel ? theme.select : undefined;
        if (o.kind === "window") {
          const d = wallDir(w);
          const n = perp(d);
          const inner = (k: number) => [
            add(g.start, mul(n, k)),
            add(g.end, mul(n, k)),
          ];
          const [a1, b1] = inner(-w.thickness / 6);
          const [a2, b2] = inner(w.thickness / 6);
          return (
            <Group key={o.id}>
              <Line
                points={flat(g.polygon)}
                closed
                fill={theme.window}
                stroke={stroke ?? theme.windowLine}
                strokeWidth={isSel ? 2.5 : 1}
                strokeScaleEnabled={false}
              />
              <Line
                points={flat([a1, b1])}
                stroke={theme.windowLine}
                strokeWidth={1}
                strokeScaleEnabled={false}
              />
              <Line
                points={flat([a2, b2])}
                stroke={theme.windowLine}
                strokeWidth={1}
                strokeScaleEnabled={false}
              />
            </Group>
          );
        }
        if (o.kind === "roofWindow") {
          // Projektion des Dachfensters in die Draufsicht
          const slope = apt.slopes.find((s) =>
            (o.rooms ?? []).some((r) => s.roomIds.includes(r)),
          );
          const d0 = slope ? slopeDistanceForHeight(slope, o.sill) : 0;
          const d1 = slope
            ? d0 + o.height * Math.cos(slope.pitchDeg * DEG)
            : 80;
          const face = w.thickness / 2;
          const nn = g.swingN;
          const poly = [
            add(g.start, mul(nn, face + d0)),
            add(g.end, mul(nn, face + d0)),
            add(g.end, mul(nn, face + d1)),
            add(g.start, mul(nn, face + d1)),
          ];
          const c = add(g.center, mul(nn, face + (d0 + d1) / 2));
          return (
            <Group key={o.id}>
              <Line
                points={flat(poly)}
                closed
                fill={theme.window}
                opacity={0.75}
                stroke={stroke ?? theme.windowLine}
                strokeWidth={isSel ? 2.5 : 1.2}
                dash={[5, 3]}
                strokeScaleEnabled={false}
              />
              <Line
                points={flat([poly[0], poly[2]])}
                stroke={theme.windowLine}
                strokeWidth={0.8}
                strokeScaleEnabled={false}
              />
              <Line
                points={flat([poly[1], poly[3]])}
                stroke={theme.windowLine}
                strokeWidth={0.8}
                strokeScaleEnabled={false}
              />
              {scale > 0.35 && (
                <ZText
                  k={scale}
                  x={c.x}
                  y={c.y}
                  text="DF"
                  fontSize={9 / scale}
                  fontStyle="600"
                  fontFamily={FONT}
                  fill={theme.windowLine}
                  offsetX={6 / scale}
                  offsetY={5 / scale}
                />
              )}
            </Group>
          );
        }
        // Türen
        const swing = o.kind === "passage" ? null : doorSwingPolygon(o, w, 16);
        const face = mul(g.swingN, w.thickness / 2);
        const hinge = add(g.hingePt, face);
        const leafEnd = add(hinge, mul(g.swingN, o.width));
        return (
          <Group key={o.id}>
            <Line
              points={flat(g.polygon)}
              closed
              fill={theme.roomFill.hall}
              stroke={stroke}
              strokeWidth={2.5}
              strokeScaleEnabled={false}
            />
            {swing && (
              <>
                <Line
                  points={flat(swing.slice(1))}
                  stroke={theme.doorArc}
                  strokeWidth={1}
                  dash={[4, 3]}
                  strokeScaleEnabled={false}
                />
                <Line
                  points={flat([hinge, leafEnd])}
                  stroke={stroke ?? theme.door}
                  strokeWidth={o.kind === "entranceDoor" ? 2.6 : 2}
                  strokeScaleEnabled={false}
                />
              </>
            )}
            {o.kind === "balconyDoor" && (
              <Line
                points={flat([g.start, g.end])}
                stroke={theme.windowLine}
                strokeWidth={1.5}
                strokeScaleEnabled={false}
              />
            )}
          </Group>
        );
      })}
    </Group>
  );
});

// ---------------------------------------------------------------- Einbauten
export const FixturesLayer = memo(function FixturesLayer({
  fixtures,
  theme,
  selectedId,
}: {
  fixtures: Fixture[];
  theme: PlanTheme;
  selectedId?: string;
}) {
  return (
    <Group listening={false}>
      {fixtures.map((f) => (
        <Group key={f.id} x={f.x} y={f.y} rotation={f.rotation}>
          {symbolPrims(f.symbol, f.width, f.depth, {
            color: theme.dark && f.color === "#ffffff" ? "#8c9096" : f.color,
            dark: theme.dark,
          }).map((p, i) => (
            <PrimNode key={i} p={p} />
          ))}
          {selectedId === f.id && (
            <Rect
              x={-f.width / 2}
              y={-f.depth / 2}
              width={f.width}
              height={f.depth}
              stroke={theme.select}
              strokeWidth={2.5}
              strokeScaleEnabled={false}
            />
          )}
        </Group>
      ))}
    </Group>
  );
});

// ---------------------------------------------------------------- Bemaßung & Beschriftung
export const DimsLayer = memo(function DimsLayer({
  apt,
  theme,
  scale,
  showDims,
  editable,
}: {
  apt: Apartment;
  theme: PlanTheme;
  scale: number;
  showDims: boolean;
  editable: boolean;
}) {
  const chains = useMemo(() => dimensionChains(apt), [apt]);
  const fs = 11 / scale;
  const tick = 5 / scale;
  return (
    <Group listening={false}>
      {showDims &&
        chains.map((c, ci) => (
          <Group key={ci}>
            {c.segments.map((s, si) => {
              const horiz = c.axis === "x";
              const p0 = horiz ? v(s.a, c.pos) : v(c.pos, s.a);
              const p1 = horiz ? v(s.b, c.pos) : v(c.pos, s.b);
              const mid = v((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
              const len = s.b - s.a;
              const label = numDE(round(len, 1), 0, 1);
              const color = s.editable && editable ? theme.select : theme.dim;
              return (
                <Group key={si}>
                  <Line
                    points={[p0.x, p0.y, p1.x, p1.y]}
                    stroke={color}
                    strokeWidth={1}
                    strokeScaleEnabled={false}
                  />
                  {[p0, p1].map((p, k) => (
                    <Line
                      key={k}
                      points={
                        horiz
                          ? [p.x - tick, p.y + tick, p.x + tick, p.y - tick]
                          : [p.x - tick, p.y + tick, p.x + tick, p.y - tick]
                      }
                      stroke={color}
                      strokeWidth={1.3}
                      strokeScaleEnabled={false}
                    />
                  ))}
                  {len * scale > 22 && (
                    <ZText
                      k={scale}
                      x={mid.x}
                      y={mid.y}
                      text={label}
                      fontSize={fs}
                      fontFamily={FONT}
                      fill={color}
                      align="center"
                      rotation={horiz ? 0 : -90}
                      offsetX={(label.length * fs * 0.55) / 2}
                      offsetY={c.level === 2 ? -fs * 0.35 : fs * 1.25}
                    />
                  )}
                </Group>
              );
            })}
          </Group>
        ))}
    </Group>
  );
});

export const RoomLabels = memo(function RoomLabels({
  apt,
  theme,
  scale,
  showDims,
}: {
  apt: Apartment;
  theme: PlanTheme;
  scale: number;
  showDims: boolean;
}) {
  const metrics = useMemo(() => roomMetrics(apt), [apt]);
  return (
    <Group listening={false}>
      {metrics.map((m) => {
        const r = m.room;
        const showLiving =
          Math.abs(m.livingArea - m.area) > 0.05 && r.type !== "balcony";
        const title = r.name;
        const sub = `${numDE(m.area, 1, 1)} m²${showLiving ? ` · WF ${numDE(m.livingArea, 1, 1)} m²` : ""}`;
        const dims = showDims
          ? `${formatM(m.width)} × ${formatM(m.depth)}`
          : "";
        const big = 12 / scale;
        const small = 9.5 / scale;
        const minPx = Math.min(m.width, m.depth) * scale;
        if (minPx < 36) return null;
        const avail = m.width * 0.92;
        const area = `${numDE(m.area, 1, 1)} m²`;
        const widthOf = (t: string, l: string[]) =>
          Math.max(
            t.length * big * 0.58,
            ...l.map((x) => x.length * small * 0.55),
          ) +
          12 / scale;
        let lines = [sub, dims].filter(Boolean);
        if (widthOf(title, lines) > avail) lines = [area, dims].filter(Boolean);
        if (widthOf(title, lines) > avail) lines = [area];
        if (widthOf(title, lines) > avail * 1.1) return null;
        const h = big * 1.25 + lines.length * small * 1.3 + 6 / scale;
        const w = widthOf(title, lines);
        return (
          <Group key={r.id} x={m.label.x} y={m.label.y - h / 2}>
            <Rect
              x={-w / 2}
              y={-3 / scale}
              width={w}
              height={h}
              cornerRadius={6 / scale}
              fill={
                theme.dark ? "rgba(24,25,28,0.78)" : "rgba(255,255,255,0.8)"
              }
            />
            <ZText
              k={scale}
              text={title}
              fontSize={big}
              fontStyle="600"
              fontFamily={FONT}
              fill={theme.text}
              width={w}
              offsetX={w / 2}
              align="center"
            />
            {lines.map((t, i) => (
              <ZText
                k={scale}
                key={i}
                y={big * 1.25 + i * small * 1.3}
                text={t}
                fontSize={small}
                fontFamily={FONT}
                fill={theme.textMuted}
                width={w}
                offsetX={w / 2}
                align="center"
              />
            ))}
          </Group>
        );
      })}
    </Group>
  );
});

// ---------------------------------------------------------------- Möbel
export const ItemNode = memo(function ItemNode({
  it,
  theme,
  scale,
  severity,
  selected,
  showLabel,
  lifted,
}: {
  it: FurnitureItem;
  theme: PlanTheme;
  scale: number;
  severity?: "error" | "warning" | "info";
  selected: boolean;
  showLabel: boolean;
  lifted?: boolean;
}) {
  const prims = useMemo(
    () =>
      symbolPrims(it.symbol, it.width, it.depth, {
        color: it.color,
        dark: theme.dark,
        params: it.params,
      }),
    [it.symbol, it.width, it.depth, it.color, theme.dark, it.params],
  );
  const outline = useMemo(
    () =>
      footprintParts(it).map((p) =>
        p.map((q) => rotate(v(q.x - it.x, q.y - it.y), -it.rotation)),
      ),
    [it],
  );
  const flag =
    severity === "error"
      ? theme.error
      : severity === "warning"
        ? theme.warning
        : null;
  const fs = 10 / scale;
  const sideways = Math.abs(Math.sin(it.rotation * DEG)) > 0.7;
  const lw = Math.max((sideways ? it.depth : it.width) - 8, 30);
  const labelFits =
    showLabel &&
    !(it.symbol === "rug" || it.symbol === "roundRug") &&
    Math.min(it.width, it.depth) * scale > 30 &&
    lw * scale > 52;
  return (
    <Group
      x={it.x}
      y={it.y}
      rotation={it.rotation}
      opacity={lifted ? 0.88 : it.z > 100 ? 0.8 : 1}
    >
      {lifted &&
        outline.map((poly, i) => (
          <Line
            key={`sh${i}`}
            points={flat(poly)}
            closed
            fill="rgba(40,30,80,0.28)"
            x={6 / scale}
            y={10 / scale}
            shadowColor="#2a1f5c"
            shadowBlur={18}
            shadowOpacity={0.35}
            listening={false}
          />
        ))}
      {prims.map((p, i) => (
        <PrimNode key={i} p={p} />
      ))}
      {flag &&
        outline.map((poly, i) => (
          <Line
            key={`f${i}`}
            points={flat(poly)}
            closed
            stroke={flag}
            strokeWidth={selected ? 3 : 2.5}
            dash={severity === "warning" ? [6, 4] : undefined}
            strokeScaleEnabled={false}
          />
        ))}
      {labelFits && (
        <ZText
          k={scale}
          text={it.name}
          fontSize={fs}
          fontFamily={FONT}
          fill={theme.dark ? "#f1f1f1" : "#26282b"}
          width={lw}
          offsetX={lw / 2}
          offsetY={fs / 2}
          align="center"
          rotation={-it.rotation}
          wrap="none"
          ellipsis
          opacity={0.75}
          listening={false}
        />
      )}
    </Group>
  );
});

export function SelectionOverlay({
  it,
  theme,
  scale,
  showHandles,
}: {
  it: FurnitureItem;
  theme: PlanTheme;
  scale: number;
  showHandles: boolean;
}) {
  const parts = footprintParts(it);
  const uy = rotate(v(0, 1), it.rotation);
  const c = v(it.x, it.y);
  const rh = add(c, mul(uy, -(it.depth / 2 + 30 / scale)));
  const edgeTop = add(c, mul(uy, -it.depth / 2));
  const handles = resizeHandles(it, scale);
  return (
    <Group listening={false}>
      {parts.map((p, i) => (
        <Line
          key={i}
          points={flat(p)}
          closed
          stroke={theme.select}
          strokeWidth={2}
          strokeScaleEnabled={false}
        />
      ))}
      {showHandles && (
        <>
          <Line
            points={[edgeTop.x, edgeTop.y, rh.x, rh.y]}
            stroke={theme.select}
            strokeWidth={1.5}
            strokeScaleEnabled={false}
          />
          <Circle
            x={rh.x}
            y={rh.y}
            radius={11 / scale}
            fill={theme.dark ? "#1c1d20" : "#fff"}
            stroke={theme.select}
            strokeWidth={2}
            strokeScaleEnabled={false}
          />
          <Shape
            x={rh.x}
            y={rh.y}
            rotation={it.rotation}
            sceneFunc={(ctx, shape) => {
              const r = 5.5 / scale;
              ctx.beginPath();
              ctx.arc(0, 0, r, -Math.PI * 0.9, Math.PI * 0.4);
              ctx.strokeShape(shape);
            }}
            stroke={theme.select}
            strokeWidth={1.6}
            strokeScaleEnabled={false}
          />
          {handles.map((h) => (
            <Rect
              key={h.edge}
              x={h.p.x}
              y={h.p.y}
              width={10 / scale}
              height={10 / scale}
              offsetX={5 / scale}
              offsetY={5 / scale}
              rotation={it.rotation}
              fill={theme.select}
              cornerRadius={2 / scale}
            />
          ))}
        </>
      )}
    </Group>
  );
}

export type ResizeEdge = "r" | "l" | "b" | "t";
export function resizeHandles(
  it: FurnitureItem,
  scale: number,
): { edge: ResizeEdge; p: Vec2; n: Vec2 }[] {
  if (Math.min(it.width, it.depth) * scale < 46) return [];
  const ux = rotate(v(1, 0), it.rotation);
  const uy = rotate(v(0, 1), it.rotation);
  const c = v(it.x, it.y);
  return [
    { edge: "r", p: add(c, mul(ux, it.width / 2)), n: ux },
    { edge: "l", p: add(c, mul(ux, -it.width / 2)), n: mul(ux, -1) },
    { edge: "b", p: add(c, mul(uy, it.depth / 2)), n: uy },
  ];
}

export function rotationHandlePos(it: FurnitureItem, scale: number): Vec2 {
  const uy = rotate(v(0, 1), it.rotation);
  return add(v(it.x, it.y), mul(uy, -(it.depth / 2 + 30 / scale)));
}

export function DistanceLines({
  rays,
  theme,
  scale,
}: {
  rays: { from: Vec2; to: Vec2; d: number }[];
  theme: PlanTheme;
  scale: number;
}) {
  const fs = 10.5 / scale;
  return (
    <Group listening={false}>
      {rays.map((r, i) => {
        const mid = v((r.from.x + r.to.x) / 2, (r.from.y + r.to.y) / 2);
        const label = `${Math.round(r.d)}`;
        const w = (label.length * 6.4 + 8) / scale;
        return (
          <Group key={i}>
            <Line
              points={[r.from.x, r.from.y, r.to.x, r.to.y]}
              stroke={theme.distance}
              strokeWidth={1}
              dash={[3, 3]}
              strokeScaleEnabled={false}
            />
            <Circle
              x={r.to.x}
              y={r.to.y}
              radius={2.2 / scale}
              fill={theme.distance}
            />
            {r.d * scale > 18 && (
              <>
                <Rect
                  x={mid.x - w / 2}
                  y={mid.y - fs * 0.75}
                  width={w}
                  height={fs * 1.5}
                  cornerRadius={fs * 0.4}
                  fill={theme.distance}
                />
                <ZText
                  k={scale}
                  x={mid.x - w / 2}
                  y={mid.y - fs * 0.55}
                  width={w}
                  align="center"
                  text={label}
                  fontSize={fs}
                  fontStyle="600"
                  fontFamily={FONT}
                  fill="#fff"
                />
              </>
            )}
          </Group>
        );
      })}
    </Group>
  );
}

export function MeasureLines({
  list,
  pending,
  cursor,
  theme,
  scale,
}: {
  list: { a: Vec2; b: Vec2; id: string }[];
  pending: Vec2 | null;
  cursor: Vec2 | null;
  theme: PlanTheme;
  scale: number;
}) {
  const fs = 11.5 / scale;
  const all = [
    ...list,
    ...(pending && cursor ? [{ a: pending, b: cursor, id: "live" }] : []),
  ];
  return (
    <Group listening={false}>
      {all.map((m) => {
        const d = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
        const mid = v((m.a.x + m.b.x) / 2, (m.a.y + m.b.y) / 2);
        const label = `${numDE(round(d, 1), 0, 1)} cm`;
        const w = (label.length * 6.6 + 10) / scale;
        return (
          <Group key={m.id}>
            <Line
              points={[m.a.x, m.a.y, m.b.x, m.b.y]}
              stroke={theme.measure}
              strokeWidth={2}
              strokeScaleEnabled={false}
            />
            <Circle
              x={m.a.x}
              y={m.a.y}
              radius={4 / scale}
              fill={theme.measure}
            />
            <Circle
              x={m.b.x}
              y={m.b.y}
              radius={4 / scale}
              fill={theme.measure}
            />
            <Rect
              x={mid.x - w / 2}
              y={mid.y - fs * 0.8}
              width={w}
              height={fs * 1.6}
              cornerRadius={fs * 0.4}
              fill={theme.measure}
            />
            <ZText
              k={scale}
              x={mid.x - w / 2}
              y={mid.y - fs * 0.58}
              width={w}
              align="center"
              text={label}
              fontSize={fs}
              fontStyle="600"
              fontFamily={FONT}
              fill="#fff"
            />
          </Group>
        );
      })}
      {pending && !cursor && (
        <Circle
          x={pending.x}
          y={pending.y}
          radius={5 / scale}
          fill={theme.measure}
        />
      )}
    </Group>
  );
}
