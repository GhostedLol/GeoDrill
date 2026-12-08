'use strict';
// Interactive SVG map: pan/zoom, tap to pick, highlights, labels.

const GEO = (() => {
  const all = topojson.feature(WORLD, WORLD.objects.countries).features
    .filter(f => f.properties.n !== 'Antarctica');
  const byCode = {};
  for (const f of all) if (f.id) (byCode[f.id] ||= []).push(f);

  // "Core" geometry per country: polygons near its main point (drops far overseas bits).
  const core = {};
  for (const c of COUNTRIES) {
    const fs = byCode[c.c];
    const pt = [c.ll[1], c.ll[0]];
    if (!fs) { core[c.c] = { type: 'Point', coordinates: pt }; continue; }
    const polys = [];
    for (const f of fs) {
      const g = f.geometry;
      if (g.type === 'Polygon') polys.push(g.coordinates);
      else if (g.type === 'MultiPolygon') polys.push(...g.coordinates);
    }
    let best = null, bestA = -1;
    const keep = polys.filter(p => {
      const poly = { type: 'Polygon', coordinates: p };
      const a = d3.geoArea(poly);
      if (a > bestA) { bestA = a; best = p; }
      return d3.geoDistance(d3.geoCentroid(poly), pt) < 0.3;
    });
    if (!keep.includes(best)) keep.push(best);
    core[c.c] = { type: 'MultiPolygon', coordinates: keep };
  }
  return { all, byCode, core };
})();

const SMALL_AREA = 2600; // km² – below this a tap-circle is drawn

class GeoMap {
  constructor(el, { codes, fitGroups = [], world = false, onPick }) {
    this.el = el;
    this.codes = new Set(codes);
    this.onPick = onPick;
    this.W = Math.max(el.clientWidth, 200);
    this.H = Math.max(el.clientHeight, 160);
    const { W, H } = this;

    // Projection
    // longitudes that matter for framing: fit boxes of groups that have one, else country points
    const boxed = new Set(), lonDeg = [];
    for (const gr of fitGroups) if (gr?.fit) { gr.codes.forEach(c => boxed.add(c)); lonDeg.push(gr.fit[0], gr.fit[2]); }
    for (const c of codes) if (!boxed.has(c)) lonDeg.push(BY[c].ll[1]);
    const lngs = lonDeg.map(d => d * Math.PI / 180);
    const lon0 = Math.atan2(d3.mean(lngs, Math.sin), d3.mean(lngs, Math.cos)) * 180 / Math.PI;
    const spread = d3.max(lonDeg, d => Math.abs(((d - lon0 + 540) % 360) - 180)) || 0;
    const wide = world || spread > 75;
    const pad = Math.min(W, H) * 0.06;
    if (wide) {
      this.proj = d3.geoNaturalEarth1().rotate([world ? -10 : -lon0, 0]);
      this.proj.fitExtent([[pad, pad], [W - pad, H - pad]],
        world ? { type: 'Sphere' } : this.fitTarget(codes, fitGroups));
    } else {
      this.proj = d3.geoMercator().rotate([-lon0, 0]);
      this.proj.fitExtent([[pad, pad], [W - pad, H - pad]], this.fitTarget(codes, fitGroups));
    }
    this.path = d3.geoPath(this.proj);

    const svg = this.svg = d3.select(el).append('svg')
      .attr('class', 'map').attr('viewBox', `0 0 ${W} ${H}`);
    svg.append('rect').attr('class', 'sea').attr('x', -W).attr('y', -H).attr('width', 3 * W).attr('height', 3 * H);
    const g = this.g = svg.append('g');
    if (wide) g.append('path').attr('class', 'sphere').attr('d', this.path({ type: 'Sphere' }));

    this.paths = g.append('g').selectAll('path').data(GEO.all).join('path')
      .attr('d', this.path)
      .attr('class', f => !f.id ? 'land' : this.codes.has(f.id) ? 'c sel' : 'c')
      .on('click', (e, f) => { if (f.id) this.pick(f.id); });

    const small = COUNTRIES.filter(c => !c.g || c.a < SMALL_AREA);
    this.markers = g.append('g').selectAll('circle').data(small).join('circle')
      .attr('class', c => this.codes.has(c.c) ? 'mk sel' : 'mk')
      .attr('cx', c => this.pt(c.c)[0]).attr('cy', c => this.pt(c.c)[1])
      .on('click', (e, c) => this.pick(c.c));
    this.fx = g.append('g');
    this.labels = g.append('g').attr('class', 'labels');

    this.k = 1;
    this.zoom = d3.zoom().scaleExtent([1, 120])
      .translateExtent([[-W, -H], [2 * W, 2 * H]])
      .on('zoom', e => this.onZoom(e.transform));
    svg.call(this.zoom).on('dblclick.zoom', null);
    this.onZoom(d3.zoomIdentity);
  }

  fitTarget(codes, fitGroups) {
    const pts = [], geoms = [];
    const covered = new Set();
    for (const gr of fitGroups) {
      if (!gr.fit) continue;
      const [x0, y0, x1, y1] = gr.fit;
      for (let i = 0; i <= 4; i++) {
        const x = x0 + (x1 - x0) * i / 4, y = y0 + (y1 - y0) * i / 4;
        pts.push([x, y0], [x, y1], [x0, y], [x1, y]);
      }
      gr.codes.forEach(c => covered.add(c));
    }
    for (const c of codes) {
      if (covered.has(c)) continue;
      const g = GEO.core[c];
      if (g.type === 'Point') pts.push(g.coordinates); else geoms.push(g);
    }
    if (pts.length) geoms.push({ type: 'MultiPoint', coordinates: pts });
    return { type: 'GeometryCollection', geometries: geoms };
  }

  pt(cc) { const c = BY[cc]; return this.proj([c.ll[1], c.ll[0]]) || [0, 0]; }

  pick(cc) { if (this.onPick) this.onPick(cc); }

  onZoom(t) {
    this.t = t; this.k = t.k;
    this.g.attr('transform', t);
    const k = t.k;
    this.markers.attr('r', 7 / k * Math.min(1.6, Math.max(1, k / 4)));
    this.labels.selectAll('text').attr('font-size', 13 / k).attr('stroke-width', 3 / k);
    this.fx.selectAll('circle.ring').attr('stroke-width', 2 / k);
    this.fx.selectAll('circle.dot').attr('r', 11 / k).attr('stroke-width', 2.5 / k);
  }

  sel(cc) {
    return [this.paths.filter(f => f.id === cc), this.markers.filter(c => c.c === cc)];
  }
  mark(cc, cls, on = true) {
    for (const s of this.sel(cc)) s.classed(cls, on).raise();
    if (on && (!BY[cc].g || BY[cc].a < SMALL_AREA)) {
      const [x, y] = this.pt(cc);
      this.fx.append('circle').attr('class', 'dot ' + cls).attr('cx', x).attr('cy', y)
        .attr('r', 11 / this.k).attr('stroke-width', 2.5 / this.k);
    }
  }
  label(cc, text, cls = '') {
    const [x, y] = this.pt(cc);
    this.labels.append('text').attr('class', cls).attr('x', x).attr('y', y)
      .attr('font-size', 13 / this.k).attr('stroke-width', 3 / this.k).text(text);
  }
  labelAll(on) {
    this.labels.selectAll('text.all').remove();
    if (!on) return;
    for (const cc of this.codes) this.label(cc, BY[cc].n, 'all');
  }
  clear() {
    this.paths.classed('hl ok bad', false);
    this.markers.classed('hl ok bad', false);
    this.labels.selectAll('text:not(.all)').remove();
    this.fx.selectAll('*').remove();
  }

  bounds(cc) {
    const b = this.path.bounds(GEO.core[cc]);
    let [[x0, y0], [x1, y1]] = b;
    if (!isFinite(x0) || x1 - x0 < 4 || y1 - y0 < 4 || x1 - x0 > this.W * 1.5) {
      const [x, y] = this.pt(cc);
      const r = Math.max(4, Math.min(x1 - x0 || 0, y1 - y0 || 0) / 2);
      return [[x - r, y - r], [x + r, y + r]];
    }
    return b;
  }

  // Zoom so the country fills ~`frac` of the view, never zooming past maxK, centered on it.
  focus(cc, { frac = 0.35, maxK = 12, minK = 1, center = null, dur = 600 } = {}) {
    const [[x0, y0], [x1, y1]] = this.bounds(cc);
    const dx = x1 - x0, dy = y1 - y0;
    let k = Math.min(maxK, frac * Math.min(this.W / dx, this.H / dy));
    k = Math.max(minK, Math.min(k, 120));
    const [cx, cy] = center || [(x0 + x1) / 2, (y0 + y1) / 2];
    // Keep zoom no smaller than current when country already visible? simple: just go.
    const t = d3.zoomIdentity.translate(this.W / 2, this.H / 2).scale(k).translate(-cx, -cy);
    this.svg.transition().duration(dur).call(this.zoom.transform, t);
  }

  // Zoom so a set of countries is visible.
  focusMany(ccs, dur = 600) {
    let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
    for (const cc of ccs) {
      const [[x0, y0], [x1, y1]] = this.bounds(cc);
      X0 = Math.min(X0, x0); Y0 = Math.min(Y0, y0); X1 = Math.max(X1, x1); Y1 = Math.max(Y1, y1);
    }
    const k = Math.max(1, Math.min(10, 0.75 * Math.min(this.W / (X1 - X0), this.H / (Y1 - Y0))));
    const t = d3.zoomIdentity.translate(this.W / 2, this.H / 2).scale(k).translate(-(X0 + X1) / 2, -(Y0 + Y1) / 2);
    this.svg.transition().duration(dur).call(this.zoom.transform, t);
  }

  hint(cc) {
    const [[x0, y0], [x1, y1]] = this.bounds(cc);
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const r = Math.max(x1 - x0, y1 - y0) * 1.4 + 18 / this.k;
    const a = Math.random() * Math.PI * 2, off = r * 0.35;
    const hx = cx + Math.cos(a) * off, hy = cy + Math.sin(a) * off;
    this.fx.append('circle').attr('class', 'ring').attr('cx', hx).attr('cy', hy).attr('r', r)
      .attr('stroke-width', 2 / this.k);
    const k = Math.max(1, Math.min(40, 0.4 * Math.min(this.W, this.H) / r));
    const t = d3.zoomIdentity.translate(this.W / 2, this.H / 2).scale(k).translate(-hx, -hy);
    this.svg.transition().duration(600).call(this.zoom.transform, t);
  }

  reset(dur = 500) { this.svg.transition().duration(dur).call(this.zoom.transform, d3.zoomIdentity); }
  zoomBy(f) { this.svg.transition().duration(250).call(this.zoom.scaleBy, f); }
  destroy() { this.svg.remove(); }
}
