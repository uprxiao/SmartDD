// Diagram geometry is based on the SVG viewBox, not the browser's fallback
// intrinsic SVG size. Both the chat and its prototype use the same contract.
const MAX_SIDE = 524288;
const STEPS = [.025, .05, .075, .1, .125, .15, .2, .25, .33, .5, .67, .75, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

export function diagramSize(width, height) {
  return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0 ? { width, height } : undefined;
}
export function diagramViewBox(value) {
  const values = typeof value === 'string' ? value.trim().split(/[\s,]+/).map(Number) : [];
  return values.length === 4 && values.every(Number.isFinite) ? diagramSize(values[2], values[3]) : undefined;
}
const upperZoom = size => Math.min(5, MAX_SIDE / Math.max(size.width, size.height));
export function fitDiagramZoom(size, area, mode) {
  return Math.min(1, upperZoom(size), area.width > 0 ? area.width / size.width : 1,
    mode === 'window' && area.height > 0 ? area.height / size.height : 1);
}
export function diagramZoomBounds(size, fit) {
  const max = upperZoom(size);
  return { min: Math.min(.25, fit / 2, max), max };
}
export function clampDiagramZoom(value, size, fit) {
  const {min,max} = diagramZoomBounds(size, fit);
  return Math.max(min, Math.min(max, Number.isFinite(value) && value > 0 ? value : fit));
}
export function stepDiagramZoom(value, direction, size, fit) {
  const {min,max} = diagramZoomBounds(size, fit);
  const current = clampDiagramZoom(value, size, fit);
  // Extensively tall charts can fit below the usual 2.5% preset. Keep
  // increments proportional there rather than jumping several orders of magnitude.
  const dynamic = current < .05 ? [current / 1.25, current * 1.25] : [];
  const candidates = [min, max, fit, ...STEPS, ...dynamic].filter(n => n >= min && n <= max).sort((a,b) => a-b);
  const gap = current * .02;
  return direction > 0 ? candidates.find(n => n > current + gap) ?? max
    : [...candidates].reverse().find(n => n < current - gap) ?? min;
}
export function diagramZoomLabel(scale) {
  const percent = scale * 100;
  return percent < .1 ? '<0.1%' : (percent < 10 ? Number(percent.toFixed(1)) : Math.round(percent)) + '%';
}
export function scaledDiagramSize(size, zoom) {
  const round = n => Math.max(.001, Math.round(n * 1000) / 1000);
  return { width: round(size.width * zoom), height: round(size.height * zoom) };
}
