// Runner centrelines, in the local XZ plane. Leave room for a round
// perimeter and for the small number flags on the leading edge of each row.
export const span = 0.646, depth = 0.336;
const gap = 0.021, rowGap = 0.034, maxThickness = 0.064;
export const tabWidth = code => code.length === 3 ? 0.0228 : 0.0185;

// Pack deep parts first so shallow strips can share the same narrow row.
// Keep the assembly order for parts of the same size (wheel sets, blades).
function rowsFor(parts, width) {
  const rows = [];
  let height = 0;
  for (const part of parts.toSorted((a, b) => b.d - a.d)) {
    if (part.w > width) return;
    let row = rows.find(r => r.w + part.w <= width);
    if (!row) {
      height += part.d;
      if (height > depth) return;
      row = { w: 0, d: part.d, parts: [] };
      rows.push(row);
    }
    row.w += part.w;
    row.parts.push(part);
  }
  // Don't strand one small detail on a runner spanning the entire frame.
  const last = rows.at(-1), previous = rows.at(-2);
  while (previous?.parts.length > 2 && last.w < previous.w * 0.65) {
    const part = previous.parts.at(-1);
    const extra = Math.max(0, part.d - last.d);
    if (last.w + part.w > width || height + extra > depth) break;
    previous.w -= part.w;
    last.parts.unshift(previous.parts.pop());
    last.w += part.w;
    last.d += extra;
    height += extra;
  }
  return { rows, width, height };
}

// Try a separate bank for a few long shells or wings. This lets the
// short cross runners beside them land at entirely different heights.
function pack(pieces, scale, paired) {
  const parts = pieces.map(p => {
    const length = Math.min(Math.max(0.029, scale * p.weight), maxThickness / p.thickness);
    return { ...p, length, w: length + gap, d: Math.max(0.018, length * p.breadth) + rowGap };
  });
  if (paired) {
    const half = parts.length / 2;
    const a = rowsFor(parts.slice(0, half), span / 2);
    const b = rowsFor(parts.slice(half), span / 2);
    if (a && b) return [a, b];
    return;
  }
  parts.sort((a, b) => b.length - a.length);
  const width = parts[0].w;
  if (width > span) return;
  for (let i = 1; i < Math.min(6, parts.length); i++) {
    const left = rowsFor(parts.slice(0, i), width);
    if (!left) break;
    if (parts[i].length > parts[i - 1].length * 0.97) continue;
    if (left.height < depth * 0.65) continue;
    const right = rowsFor(parts.slice(i), span - width);
    if (right) return [left, right];
  }
  const full = rowsFor(parts, span);
  if (full) return [full];
}

export function layoutSprue(tray, codes, model) {
  // Retain the kit's proportions, easing the size difference for very
  // small details so even the smallest window has a usable cut target.
  const pieces = tray.ids.map(id => {
    const [l, b, t] = model.dimensions?.[id] ?? [100, 65, 20];
    return { id, weight: l ** 0.74, breadth: b / l, thickness: t / l };
  });
  // Port and starboard sets (or front and rear wheel sets) belong in
  // corresponding banks, even if the mesh extents differ a little.
  const half = pieces.length / 2;
  const paired = half >= 4 && Number.isInteger(half) && tray.ids.slice(0, half).every((id, i) =>
    id.replace(/-l\b/, '-r').replace(/-f([lr])$/, '-r$1') === tray.ids[half + i]);
  let low = 0, high = span / Math.max(...pieces.map(p => p.weight)), banks;
  for (let i = 0; i < 12; i++) {
    const scale = (low + high) / 2;
    const fit = pack(pieces, scale, paired);
    if (fit) { low = scale; banks = fit; }
    else high = scale;
  }

  const slots = new Map(), bars = [];
  let left = -span / 2;
  let height = 0.012;
  for (const bank of banks) {
    if (left > -span / 2) bars.push([left, -depth / 2, left, depth / 2]);
    let top = -depth / 2;
    for (const row of bank.rows) {
      if (top > -depth / 2) bars.push([left, top, left + bank.width, top]);
      const d = row.d * depth / bank.height;
      let start = left;
      for (const part of row.parts) {
        const w = part.w * bank.width / row.w;
        const x = start + w / 2, z = top + d / 2 + 0.006;
        const length = Math.min(w - gap, (d - rowGap) / part.breadth,
          maxThickness / part.thickness, part.length * 1.1);
        const size = [length, length * part.thickness, length * part.breadth];
        height = Math.max(height, size[1] + 0.003);
        // Give the thin plate its own stretch of runner beside the gate.
        const code = codes[part.id], halfTab = tabWidth(code) / 2;
        const label = Math.max(start + halfTab + 0.006, x - Math.max(halfTab + 0.004, (w / 2 - 0.022) * 0.66));
        const eye = model.parts?.[part.id]?.thumbnailEye;
        slots.set(part.id, { id: part.id, code, x, z, w, d, top, size, label, eye });
        start += w;
      }
      top += d;
    }
    left += bank.width;
  }
  for (const slot of slots.values()) {
    const x = Math.max(slot.x, slot.label + tabWidth(slot.code) / 2 + 0.004);
    slot.gate = { x, y: height / 2, z: slot.top + 0.016 };
  }
  return { ...tray, bars, height, slots: tray.ids.map(id => slots.get(id)) };
}
