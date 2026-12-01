import { memo } from 'react';
import type { SymbolKind } from '../model/types';
import { symbolPrims } from '../render/symbols';
import { primToSvg } from '../render/svgPrims';

export const SymbolThumb = memo(function SymbolThumb({ symbol, width, depth, color, dark, params, size = 56 }: { symbol: SymbolKind; width: number; depth: number; color: string; dark: boolean; params?: Record<string, number | string | boolean>; size?: number }) {
  const pad = Math.max(width, depth) * 0.08;
  const vb = `${-width / 2 - pad} ${-depth / 2 - pad} ${width + pad * 2} ${depth + pad * 2}`;
  const inner = symbolPrims(symbol, width, depth, { color, dark, params }).map(primToSvg).join('');
  return <svg width={size} height={size} viewBox={vb} preserveAspectRatio="xMidYMid meet" dangerouslySetInnerHTML={{ __html: inner }} aria-hidden="true" />;
});
