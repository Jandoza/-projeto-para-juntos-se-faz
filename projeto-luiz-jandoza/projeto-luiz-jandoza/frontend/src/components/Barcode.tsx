function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function Barcode({ value, height = 48 }: { value: string; height?: number }) {
  let seed = hash(value);
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  while (x < 200) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const w = 1 + (seed % 4);
    const gap = 1 + ((seed >> 8) % 3);
    bars.push({ x, w });
    x += w + gap;
  }

  return (
    <svg
      className="barcode"
      viewBox={`0 0 ${x} ${height}`}
      preserveAspectRatio="none"
      height={height}
      role="img"
      aria-label={`Código ${value}`}
    >
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y={0} width={b.w} height={height} fill="currentColor" />
      ))}
    </svg>
  );
}
