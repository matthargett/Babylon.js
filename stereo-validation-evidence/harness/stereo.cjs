// Runs every scenario: reference (each eye rendered alone, base layer) with both builds, and multiview with the build before and after the fix.
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = __dirname + "/out";
fs.mkdirSync(OUT, { recursive: true });
const scenarios = (process.env.SCENARIOS || "pbr-specular,standard-specular,openpbr-specular,pbr-reflection,standard-parallax,custom-head").split(",");
const runs = [["reference-before", "before", false], ["reference-after", "after", false], ["before", "before", true], ["after", "after", true]];
(async () => {
  const browser = await chromium.launch();
  const results = {};
  for (const scenario of scenarios) {
    results[scenario] = {};
    const raw = {};
    for (const [name, build, multiview] of runs) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
      await page.goto(`http://localhost:8765/page.html?build=${build}`);
      await page.waitForFunction(() => window.BABYLON && window.IWER && window.runStereo);
      const r = await page.evaluate(([s, mv]) => window.runStereo(s, mv), [scenario, multiview]);
      raw[name] = await page.evaluate(() => window.__raw.map((a) => Array.from(a)));
      for (const e of r.eyes) { fs.writeFileSync(`${OUT}/${scenario}-${name}-${e.eye === "left" ? "L" : "R"}.png`, Buffer.from(e.url.split(",")[1], "base64")); delete e.url; }
      r.errors = errors;
      results[scenario][name] = r;
      await page.close();
    }
    // pixel differences against the reference of the same build
    const diff = (a, b) => { let sum = 0, over = 0; for (let i = 0; i < a.length; i += 4) { const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; sum += d; if (d > 8) over++; } return { meanAbs: +(sum / (a.length / 4)).toFixed(3), pixelsOver8: over }; };
    for (const [name, ref] of [["before", "reference-before"], ["after", "reference-after"], ["reference-after", "reference-before"]]) {
      results[scenario][name].vsReference = [0, 1].map((i) => diff(raw[name][i], raw[ref][i]));
    }
    results[scenario].afterVsBeforeMultiview = [0, 1].map((i) => diff(raw.after[i], raw.before[i]));
    for (const name of ["before", "after"]) results[scenario][name].leftVsRight = diff(raw[name][0], raw[name][1]);
    if (results[scenario].after.eyes[0].highlight) {
      // where the highlight moved from before to after, against where per-eye shading moves it from head-center shading
      results[scenario].highlightShift = [0, 1].map((i) => {
        const a = results[scenario].after.eyes[i], b = results[scenario].before.eyes[i], ref = results[scenario]["reference-after"].eyes[i];
        return { eye: a.eye, measuredBeforeToAfterPx: +(a.highlight[0] - b.highlight[0]).toFixed(2), predictedHeadToPerEyePx: +(a.expectedPerEye[0] - a.expectedHeadCenter[0]).toFixed(2), afterVsReferencePx: +Math.hypot(a.highlight[0] - ref.highlight[0], a.highlight[1] - ref.highlight[1]).toFixed(2), beforeVsReferencePx: +Math.hypot(b.highlight[0] - ref.highlight[0], b.highlight[1] - ref.highlight[1]).toFixed(2) };
      });
    }
    console.log("=== " + scenario);
    for (const [k, v] of Object.entries(results[scenario])) if (v && v.eyes) console.log("  " + k.padEnd(17), "multiview:", v.renderingMultiview, "vsRef:", JSON.stringify(v.vsReference ?? null), "L-vs-R:", JSON.stringify(v.leftVsRight ?? null), v.depth ? "highlight depth " + v.depth.measuredHighlight.toFixed(4) + " (surface " + v.depth.sphereSurfaceAtHighlight.toFixed(4) + ")" : "", "errors:", v.errors.length);
    console.log("  after vs before (multiview):", JSON.stringify(results[scenario].afterVsBeforeMultiview));
    if (results[scenario].highlightShift) console.log("  shift", JSON.stringify(results[scenario].highlightShift));
  }
  fs.writeFileSync(OUT + "/results.json", JSON.stringify(results, null, 2));
  await browser.close();
})();
