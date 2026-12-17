// Builds a labeled comparison per scenario from the captured eye images: rows reference / before / after, columns L / R / |before-ref| / |after-ref|.
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = __dirname + "/out";
const results = JSON.parse(fs.readFileSync(OUT + "/results.json", "utf8"));
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  for (const scenario of Object.keys(results)) {
    const img = (name, eye) => "data:image/png;base64," + fs.readFileSync(`${OUT}/${scenario}-${name}-${eye}.png`).toString("base64");
    const r = results[scenario];
    const crop = scenario.includes("parallax") ? null : r["reference-after"].eyes.map((e) => e.sphereCenterProjected);
    const shift = r.highlightShift;
    const depth = r.before.depth ? [r["reference-after"].depth.measuredHighlight, r.before.depth.measuredHighlight, r.after.depth.measuredHighlight, r.after.depth.sphereSurfaceAtHighlight] : null;
    const url = await page.evaluate(async ({ scenario, srcs, crop, vs, depth, shift }) => {
      const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = s; });
      const imgs = {}; for (const k in srcs) imgs[k] = await load(srcs[k]);
      const S = 300, pad = 6, top = 74, left = 150;
      const cols = ["L", "R", "|before − ref| ×8", "|after − ref| ×8"], rows = ["reference\n(eyes rendered\none at a time)", "BEFORE\nmultiview\n(upstream master)", "AFTER\nmultiview\n(this PR)"];
      const c = document.createElement("canvas"); c.width = left + cols.length * (S + pad); c.height = top + rows.length * (S + pad) + 70;
      const g = c.getContext("2d"); g.fillStyle = "#1b1b1b"; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#fff"; g.font = "bold 20px sans-serif"; g.fillText(scenario + " — IWER Quest 1 (IPD 63 mm), WebGL2 OVR_multiview2", 10, 28);
      g.font = "15px sans-serif"; cols.forEach((t, i) => g.fillText(t, left + i * (S + pad) + 6, top - 10));
      rows.forEach((t, i) => t.split("\n").forEach((l, j) => g.fillText(l, 8, top + i * (S + pad) + 24 + j * 19)));
      const src = (eye, i) => { const im = imgs[eye]; if (!crop) return [0, (im.height - im.width) / 2, im.width, im.width]; const half = 110; return [crop[i][0] - half, crop[i][1] - half, half * 2, half * 2]; };
      const names = ["reference-after", "before", "after"];
      names.forEach((n, row) => ["L", "R"].forEach((eye, col) => { const [sx, sy, sw, sh] = src(n + eye, col); g.drawImage(imgs[n + eye], sx, sy, sw, sh, left + col * (S + pad), top + row * (S + pad), S, S); }));
      // amplified difference maps, per eye, in the diff columns of the before and after rows
      const pixels = (im) => { const t = document.createElement("canvas"); t.width = im.width; t.height = im.height; const tg = t.getContext("2d"); tg.drawImage(im, 0, 0); return tg.getImageData(0, 0, im.width, im.height); };
      ["before", "after"].forEach((n, k) => ["L", "R"].forEach((eye, e) => {
        const a = pixels(imgs[n + eye]), b = pixels(imgs["reference-after" + eye]), d = new ImageData(a.width, a.height);
        for (let p = 0; p < a.data.length; p += 4) { const v = Math.min(255, 8 * (Math.abs(a.data[p] - b.data[p]) + Math.abs(a.data[p + 1] - b.data[p + 1]) + Math.abs(a.data[p + 2] - b.data[p + 2])) / 3); d.data[p] = v; d.data[p + 1] = v * 0.35; d.data[p + 2] = 0; d.data[p + 3] = 255; }
        const t = document.createElement("canvas"); t.width = a.width; t.height = a.height; t.getContext("2d").putImageData(d, 0, 0);
        const [sx, sy, sw, sh] = src("after" + eye, e);
        // the L diff of a row in column 3 would hide R: draw both eyes' diffs side by side within the cell
        g.drawImage(t, sx, sy, sw, sh, left + (2 + k) * (S + pad) + e * (S / 2), top + (k + 1) * (S + pad), S / 2, S);
      }));
      g.font = "13px sans-serif"; g.fillStyle = "#ccc";
      const line1 = "pixels differing from the per-eye reference (L/R): before " + vs.before.map((v) => v.pixelsOver8).join("/") + ", after " + vs.after.map((v) => v.pixelsOver8).join("/") + "   (diff cells: left half = L, right half = R)";
      g.fillText(line1, 10, c.height - 44);
      if (depth) g.fillText(`triangulated highlight depth: reference ${depth[0].toFixed(4)} m, before ${depth[1].toFixed(4)} m (≈ surface ${depth[3].toFixed(4)} m: painted on), after ${depth[2].toFixed(4)} m;  highlight shift before→after L ${shift[0].measuredBeforeToAfterPx} px / R ${shift[1].measuredBeforeToAfterPx} px (predicted ${shift[0].predictedHeadToPerEyePx} / ${shift[1].predictedHeadToPerEyePx})`, 10, c.height - 22);
      return c.toDataURL("image/png");
    }, { scenario, srcs: Object.fromEntries(["reference-after", "before", "after"].flatMap((n) => ["L", "R"].map((e) => [n + e, img(n, e)]))), crop, vs: { before: r.before.vsReference, after: r.after.vsReference }, depth, shift });
    fs.writeFileSync(`${OUT}/${scenario}-comparison.png`, Buffer.from(url.split(",")[1], "base64"));
    console.log("wrote", scenario);
  }
  await browser.close();
})();
