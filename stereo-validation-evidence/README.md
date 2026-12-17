# Stereo validation under IWER (multiview, Quest 1 profile)

This is the evidence for the PR "Stereo-correct specular and parallax", as of the redesign in which `vEyePosition` keeps the head's position and the eyes' positions are `vEyePositionL` and `vEyePositionR`. It lives in one commit, and the next commit removes it from the branch.

Each scenario renders in an immersive-vr session emulated by [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) 2.9.2 (`oculusQuest1`, IPD 63 mm), in headless Chromium: WebGL2 on ANGLE/SwiftShader with `OVR_multiview2`, 640×720 per eye, no MSAA.

- **reference:** no layers, just the base layer. Babylon renders each eye with its own rig camera, which was already correct before this change. It was rendered with both builds, and the two are bit-identical.
- **before:** a WebXR Layers projection layer with a `texture-array` and `preferMultiviewOnInit: true`, so both eyes render in one draw with `OVR_multiview2`. Built from upstream master (95a5a730).
- **after:** the same, built from this branch (vEyePositionL / vEyePositionR, with `vEyePosition` kept as the head's).

Each eye is read straight from its sub-image, right after Babylon renders the frame. That is the image a compositor receives: the eye's texture-array layer, or the base layer's viewport.

## Results

| scenario | pixels ≠ reference, before (L / R) | pixels ≠ reference, after (L / R) | pixels ≠ between before and after (L / R) | reference: before vs after build | triangulated highlight depth (m): reference / before / after |
|---|---|---|---|---|---|
| pbr-specular | 434 / 439 | 0 / 0 | 434 / 439 | 0 / 0 | 0.401 / 0.341 / 0.401 (surface 0.341) |
| standard-specular | 687 / 710 | 0 / 0 | 687 / 710 | 0 / 0 | 0.395 / 0.340 / 0.395 (surface 0.341) |
| openpbr-specular | 434 / 439 | 0 / 0 | 434 / 439 | 0 / 0 | 0.401 / 0.341 / 0.401 (surface 0.341) |
| pbr-reflection | 14849 / 14811 | 0 / 0 | 14849 / 14811 | 0 / 0 | — |
| standard-parallax | 8522 / 8510 | 0 / 0 | 8522 / 8510 | 0 / 0 | — |
| custom-head | 31197 / 31195 | 31197 / 31195 | 0 / 0 | 0 / 0 | — |

A pixel counts as different when its mean channel difference exceeds 8/255. Depth is measured along the head's forward axis.

- **PBR, Standard and OpenPBR specular, PBR cube reflection, StandardMaterial parallax occlusion:**
  - After the change, multiview is bit-identical to rendering each eye alone, in both eyes.
  - Before, the specular highlight of both eyes was computed for the head's position. Triangulated from L and R, it sits on the sphere's surface (0.341 m), painted on.
  - After, it sits behind the surface (0.401 m), as a convex mirror's virtual image of the light does, exactly where the per-eye reference puts it.
- **custom-head:** a `ShaderMaterial` whose fragment shader reads the scene UBO's `vEyePosition` directly, with no eye selection.
  - Under multiview it is bit-identical before and after the change. Shaders that read a single position keep the head's position, as they did on upstream master.
  - It differs from the per-eye reference only because the shader doesn't select an eye. It can opt in by selecting `vEyePositionL` / `vEyePositionR` by `vEyeLayer`.

### Highlight positions against prediction

The specular peak, for each eye, is where the normal bisects the directions to the eye and to the light. It was computed for each eye and for the head, then projected with each eye's view-projection.

| scenario | measured shift before→after, px (L / R) | predicted shift head→per-eye, px (L / R) | after vs reference, px (L / R) |
|---|---|---|---|
| pbr-specular | -4.83 / 5.07 | -4.45 / 4.62 | 0 / 0 |
| standard-specular | -4.65 / 4.72 | -4.45 / 4.62 | 0 / 0 |
| openpbr-specular | -4.83 / 5.07 | -4.45 / 4.62 | 0 / 0 |

## Images

### Before/after zoom-ins

The differences between the old and the new L and R images are a few pixels wide: highlights move about 5 px, and edges move by a pixel or two. Each zoom-in crops each eye to the pixels that differ between before and after, scales the crop up without filtering, and outlines the differing pixels in red on both sides. Where the differences cover the whole object (the reflection and the parallax), it crops to the 112×112 window that holds the most of them.

| scenario | pixels ≠ between before and after (L / R) | zoom-in |
|---|---|---|
| pbr-specular | 434 / 439 | [pbr-specular-zoom.png](images/pbr-specular-zoom.png) (×7, 74×74 px crop) |
| standard-specular | 687 / 710 | [standard-specular-zoom.png](images/standard-specular-zoom.png) (×10, 50×50 px crop) |
| openpbr-specular | 434 / 439 | [openpbr-specular-zoom.png](images/openpbr-specular-zoom.png) (×7, 74×74 px crop) |
| pbr-reflection | 14849 / 14811 | [pbr-reflection-zoom.png](images/pbr-reflection-zoom.png) (×5, 112×112 px crop, densest window) |
| standard-parallax | 8522 / 8510 | [standard-parallax-zoom.png](images/standard-parallax-zoom.png) (×5, 112×112 px crop, densest window) |
| custom-head | 0 / 0 | none: no pixel differs |

### Side by side

`images/<scenario>-comparison.png` shows reference / before / after × L / R, cropped around the object, with ×8 difference maps against the reference. `images/<scenario>-{reference,before,after}-{L,R}.png` holds each eye at full size.

## Reproducing

`harness/` holds the page (`page.html`, `capture.js`, `scene.js`) and the Playwright drivers (`stereo.cjs`, `composite.cjs`, `zoom.cjs`).

1. Serve the folder over http on localhost, with these in it:
   - `iwer.min.js`, from the `iwer` npm package;
   - two IIFE bundles of `core/index` built with esbuild, exposing `window.BABYLON`: `before.js` from upstream master, and `after.js` from this branch.
2. Run `node stereo.cjs && node composite.cjs && node zoom.cjs`.

`scene.js` applies three shims so that Babylon can use IWER's layers polyfill in Chromium:
- **`XRMediaBinding` cleared:** Chromium's own `XRMediaBinding` would make the polyfill decide layers are native and not install.
- **Layers binding kept:** the polyfill's `XRWebGLBinding` is kept over IWER's emulated one.
- **`layers` listed:** the session lists `layers` among its enabled features. The polyfill serves layers, but removes the feature from the runtime's request.
