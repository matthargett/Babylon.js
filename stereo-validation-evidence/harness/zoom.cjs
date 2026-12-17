// Before/after zoom-ins: per eye, crops to the pixels that differ between the multiview render before and after the change,
// scales them up without filtering, and outlines the differing pixels in red on both.
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = __dirname + "/out";
const results = JSON.parse(fs.readFileSync(OUT + "/results.json", "utf8"));
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  const summary = {};
  for (const scenario of Object.keys(results)) {
    const img = (name, eye) => "data:image/png;base64," + fs.readFileSync(`${OUT}/${scenario}-${name}-${eye}.png`).toString("base64");
    const r = await page.evaluate(async ({ scenario, srcs }) => {
      const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = s; });
      const pixels = async (s) => { const im = await load(s); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
      const eyes = [];
      for (const eye of ["L", "R"]) {
        const a = await pixels(srcs["before" + eye]), b = await pixels(srcs["after" + eye]);
        const w = a.width, h = a.height, mask = new Uint8Array(w * h);
        let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
        for (let p = 0; p < w * h; p++) {
          const i = p * 4, d = (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2])) / 3;
          if (d > 8) { mask[p] = 1; count++; const x = p % w, y = (p / w) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        }
        eyes.push({ eye, a, b, w, h, mask, count, box: count ? [x0, y0, x1, y1] : null });
      }
      if (!eyes.some((e) => e.count)) return { url: null, counts: eyes.map((e) => e.count) };
      // one crop size for both eyes, around each eye's differing pixels, padded
      const pad = 8, maxPanel = 560, window = 112;
      let size = Math.max(...eyes.filter((e) => e.box).map((e) => Math.max(e.box[2] - e.box[0], e.box[3] - e.box[1]))) + 1 + 2 * pad;
      // differences spread over the whole object: zoom into the window where most of them are
      const dense = size > 128;
      if (dense) {
        size = window;
        for (const e of eyes) {
          if (!e.count) continue;
          const I = new Int32Array((e.w + 1) * (e.h + 1));
          for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) I[(y + 1) * (e.w + 1) + x + 1] = e.mask[y * e.w + x] + I[y * (e.w + 1) + x + 1] + I[(y + 1) * (e.w + 1) + x] - I[y * (e.w + 1) + x];
          let best = -1;
          for (let y = 0; y + window <= e.h; y += 4) for (let x = 0; x + window <= e.w; x += 4) {
            const n = I[(y + window) * (e.w + 1) + x + window] - I[y * (e.w + 1) + x + window] - I[(y + window) * (e.w + 1) + x] + I[y * (e.w + 1) + x];
            if (n > best) { best = n; e.box = [x, y, x + window - 1, y + window - 1]; }
          }
        }
      }
      const zoom = Math.max(2, Math.min(10, Math.floor(maxPanel / size)));
      const P = size * zoom, gap = 10, top = 66, left = 40, bottom = 46;
      const c = document.createElement("canvas"); c.width = left + 2 * P + 3 * gap; c.height = top + 2 * (P + gap + 22) + bottom;
      const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.fillStyle = "#1b1b1b"; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#fff"; g.font = "bold 18px sans-serif"; g.fillText(`${scenario}: multiview, before vs after, ×${zoom} (red: pixels that differ)${dense ? ", densest " + size + "×" + size + " window" : ""}`, 10, 26);
      g.font = "14px sans-serif"; g.fillText("BEFORE (upstream master)", left + gap, top - 10); g.fillText("AFTER (this PR)", left + P + 2 * gap, top - 10);
      eyes.forEach((e, row) => {
        const y = top + row * (P + gap + 22);
        g.fillStyle = "#fff"; g.font = "bold 16px sans-serif"; g.fillText(e.eye, 12, y + P / 2);
        let cx, cy;
        if (e.box) { cx = Math.round((e.box[0] + e.box[2]) / 2); cy = Math.round((e.box[1] + e.box[3]) / 2); } else { const o = eyes.find((x) => x.box); cx = Math.round((o.box[0] + o.box[2]) / 2); cy = Math.round((o.box[1] + o.box[3]) / 2); }
        const sx = Math.max(0, Math.min(e.w - size, cx - (size >> 1))), sy = Math.max(0, Math.min(e.h - size, cy - (size >> 1)));
        [e.a, e.b].forEach((data, col) => {
          const t = document.createElement("canvas"); t.width = e.w; t.height = e.h; t.getContext("2d").putImageData(data, 0, 0);
          const ox = left + gap + col * (P + gap);
          g.drawImage(t, sx, sy, size, size, ox, y, P, P);
          // red outline around the differing pixels: the edges of each differing pixel that border a pixel that doesn't differ
          g.strokeStyle = "#ff2020"; g.lineWidth = Math.max(1, Math.floor(zoom / 4)); g.beginPath();
          for (let yy = sy; yy < sy + size; yy++) for (let xx = sx; xx < sx + size; xx++) {
            if (!e.mask[yy * e.w + xx]) continue;
            const px = ox + (xx - sx) * zoom, py = y + (yy - sy) * zoom, on = (x, y2) => x >= 0 && y2 >= 0 && x < e.w && y2 < e.h && e.mask[y2 * e.w + x];
            if (!on(xx, yy - 1)) { g.moveTo(px, py); g.lineTo(px + zoom, py); }
            if (!on(xx, yy + 1)) { g.moveTo(px, py + zoom); g.lineTo(px + zoom, py + zoom); }
            if (!on(xx - 1, yy)) { g.moveTo(px, py); g.lineTo(px, py + zoom); }
            if (!on(xx + 1, yy)) { g.moveTo(px + zoom, py); g.lineTo(px + zoom, py + zoom); }
          }
          g.stroke();
        });
        g.fillStyle = "#ccc"; g.font = "13px sans-serif"; g.fillText(`${e.eye}: ${e.count} pixels differ; crop ${size}×${size} px at (${sx}, ${sy}) of ${e.w}×${e.h}`, left + gap, y + P + 16);
      });
      g.fillStyle = "#ccc"; g.font = "13px sans-serif";
      g.fillText("A pixel differs when its mean channel difference exceeds 8/255. After matches rendering each eye alone, bit for bit.", 10, c.height - 18);
      return { url: c.toDataURL("image/png"), counts: eyes.map((e) => e.count), zoom, size };
    }, { scenario, srcs: Object.fromEntries(["before", "after"].flatMap((n) => ["L", "R"].map((e) => [n + e, img(n, e)]))) });
    summary[scenario] = { counts: r.counts, zoom: r.zoom, crop: r.size };
    if (r.url) fs.writeFileSync(`${OUT}/${scenario}-zoom.png`, Buffer.from(r.url.split(",")[1], "base64"));
    console.log(scenario, JSON.stringify(summary[scenario]));
  }
  fs.writeFileSync(OUT + "/zoom-summary.json", JSON.stringify(summary, null, 2));
  await browser.close();
})();
