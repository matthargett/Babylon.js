# Stereo validation under IWER (multiview, Quest 1 profile)

Evidence for the PR "Stereo-correct specular and parallax". It lives in one commit only and is removed from the branch by the next one.

Each scenario is rendered in an immersive-vr session emulated by [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) 2.9.2 (`oculusQuest1`, IPD 63 mm), in headless Chromium (WebGL2 on ANGLE/SwiftShader, `OVR_multiview2` available), 640×720 per eye, no MSAA:

- **reference**: no layers, the base layer: Babylon renders each eye with its own rig camera, as it did correctly before this change. Rendered with both builds: bit-identical.
- **before**: WebXR Layers projection layer, `texture-array`, `preferMultiviewOnInit: true` (both eyes in one draw, `OVR_multiview2`), built from upstream master (95a5a730).
- **after**: the same, built from this branch.

Each eye is read straight from its sub-image (the texture-array layer of the eye, or the base layer's viewport), right after Babylon renders the frame: what a compositor receives.

## Results

| scenario | pixels ≠ reference, before (L / R) | pixels ≠ reference, after (L / R) | reference: before vs after build | triangulated highlight depth (m): reference / before / after | highlight shift before→after (px) vs predicted head→per-eye |
|---|---|---|---|---|---|
| pbr-specular | 434 / 439 | **0 / 0** | 0 / 0 | 0.401 / 0.341 / 0.401 (surface 0.341) | L -4.83 (pred. -4.45), R 5.07 (pred. 4.62) |
| standard-specular | 687 / 710 | **0 / 0** | 0 / 0 | 0.395 / 0.340 / 0.395 (surface 0.341) | L -4.65 (pred. -4.45), R 4.72 (pred. 4.62) |
| openpbr-specular | 434 / 439 | **0 / 0** | 0 / 0 | 0.401 / 0.341 / 0.401 (surface 0.341) | L -4.83 (pred. -4.45), R 5.07 (pred. 4.62) |
| pbr-reflection | 14849 / 14811 | **0 / 0** | 0 / 0 | — | — |
| standard-parallax | 8522 / 8510 | **0 / 0** | 0 / 0 | — | — |

- After the fix, multiview is **bit-identical** to rendering each eye alone, in both eyes, for PBR, Standard and OpenPBR specular, a PBR mirror sphere's cube reflection, and StandardMaterial parallax occlusion.
- Before, the specular highlight of both eyes was computed for the head's position: triangulated from L and R, it sits **on the sphere's surface** (0.341 m), painted on. After, it sits **behind the surface** (0.401 m), as a convex mirror's virtual image of the light does, exactly where the per-eye reference puts it.
- The highlight moves between before and after by the amount and in the direction predicted analytically (the specular peak where the normal bisects the directions to the eye and to the light, for each eye vs for the head, projected with each eye's view-projection).

Pixels count as different above a mean channel difference of 8/255. "Depth" is along the head's forward axis.

## Images

`images/<scenario>-comparison.png`: reference / before / after × L / R, cropped around the object, with ×8 difference maps against the reference. `images/<scenario>-{reference,before,after}-{L,R}.png`: each eye, full size.

## Reproducing

`harness/` holds the page (`page.html`, `capture.js`, `scene.js`) and the drivers (`stereo.cjs`, `composite.cjs`, Playwright). Serve the folder over http on localhost with `iwer.min.js` (from the `iwer` npm package) and two IIFE bundles of `core/index` (esbuild, `window.BABYLON`): `before.js` from upstream master, `after.js` from this branch; then `node stereo.cjs && node composite.cjs`. In the page, three shims make IWER's layers polyfill usable by Babylon in Chromium (see `scene.js`): Chromium's own `XRMediaBinding` is cleared (the polyfill would take layers for native), the polyfill's `XRWebGLBinding` is kept over IWER's emulated one, and the session lists `layers` among its enabled features (the polyfill serves it but removes it from the runtime's request).
