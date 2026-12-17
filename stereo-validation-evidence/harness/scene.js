// Page-side: the scenarios, the XR session under IWER, and the per-eye measurements.
window.runStereo = async function (scenario, multiview) {
  const B = window.BABYLON, I = window.IWER;
  // Chromium exposes its own XRMediaBinding: the layers polyfill would take layers for native and not install
  window.XRMediaBinding = undefined;
  // IWER assigns its emulated XRWebGLBinding (no layers) after the layers polyfill assigns its own: keep the one with layers
  let binding;
  const native = window.XRWebGLBinding;
  Object.defineProperty(window, "XRWebGLBinding", { configurable: true, get: () => binding, set: (v) => { if (!binding || binding === native || !binding.prototype.createProjectionLayer || (v && v.prototype.createProjectionLayer)) binding = v; } });
  const device = new I.XRDevice(I.oculusQuest1);
  device.installRuntime({ polyfillLayers: true, forceInstall: true });
  device.stereoEnabled = true;
  // the layers polyfill serves 'layers' but removes it from the runtime's request, so the session doesn't list it
  const enabled = Object.getOwnPropertyDescriptor(XRSession.prototype, "enabledFeatures");
  Object.defineProperty(XRSession.prototype, "enabledFeatures", { configurable: true, get() { const f = enabled.get.call(this) || []; return f.includes("layers") ? f : [...f, "layers"]; } });

  const canvas = document.getElementById("c");
  // no MSAA: the layer of the multiview path has none, the canvas of the reference would
  const engine = new B.Engine(canvas, false, { preserveDrawingBuffer: true, xrCompatible: true, antialias: false });
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0, 0, 0, 1);
  scene.ambientColor = new B.Color3(0, 0, 0);
  new B.FreeCamera("c", new B.Vector3(0, 1.6, 0), scene);

  // A sphere close to the eyes (stereo is strongest up close), a point light up and to the right
  const sphereCenter = new B.Vector3(0, 1.6, 0.45), radius = 0.12;
  const lightPos = new B.Vector3(0.35, 1.95, 0.05);
  const light = new B.PointLight("p", lightPos, scene);
  light.diffuse = new B.Color3(0.35, 0.35, 0.35);
  light.specular = new B.Color3(1, 1, 1);
  const fill = new B.HemisphericLight("h", new B.Vector3(0, 1, -0.5), scene);
  fill.intensity = 0.25; fill.specular = new B.Color3(0, 0, 0); fill.groundColor = new B.Color3(0.05, 0.05, 0.05);
  const sphere = () => { const s = B.MeshBuilder.CreateSphere("s", { diameter: radius * 2, segments: 96 }, scene); s.position.copyFrom(sphereCenter); return s; };
  const cube = () => {
    // a cube of 6 distinct faces, each with a grid, so that reflections show where each eye looks
    const size = 64, colors = [[230, 60, 60], [60, 200, 70], [70, 90, 230], [230, 210, 60], [60, 210, 210], [210, 70, 210]];
    const faces = colors.map((c) => { const d = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const g = x % 16 < 2 || y % 16 < 2; const i = (y * size + x) * 4; d[i] = g ? 255 : c[0]; d[i + 1] = g ? 255 : c[1]; d[i + 2] = g ? 255 : c[2]; d[i + 3] = 255; } return d; });
    return new B.RawCubeTexture(scene, faces, size, B.Constants.TEXTUREFORMAT_RGBA, B.Constants.TEXTURETYPE_UNSIGNED_BYTE, false);
  };
  let specular = true;
  if (scenario === "pbr-specular") {
    const m = new B.PBRMaterial("m", scene); m.albedoColor = new B.Color3(0.04, 0.04, 0.06); m.metallic = 0; m.roughness = 0.12; m.environmentIntensity = 0; sphere().material = m;
  } else if (scenario === "standard-specular") {
    const m = new B.StandardMaterial("m", scene); m.diffuseColor = new B.Color3(0.08, 0.08, 0.12); m.specularColor = new B.Color3(1, 1, 1); m.specularPower = 256; sphere().material = m;
  } else if (scenario === "openpbr-specular") {
    const m = new B.OpenPBRMaterial("m", scene); m.baseColor = new B.Color3(0.04, 0.04, 0.06); m.specularRoughness = 0.12; m.baseMetalness = 0; sphere().material = m;
  } else if (scenario === "pbr-reflection") {
    specular = false;
    const m = new B.PBRMaterial("m", scene); m.albedoColor = new B.Color3(1, 1, 1); m.metallic = 1; m.roughness = 0.02; m.reflectionTexture = cube(); sphere().material = m;
  } else if (scenario === "custom-head") {
    // a custom shader that reads the single position of the scene UBO: in multiview it must keep the head's, as before the change
    specular = false;
    B.Effect.ShadersStore["eyeHeadVertexShader"] = `precision highp float;
attribute vec3 position;
uniform mat4 world;
#include<sceneUboDeclaration>
varying vec3 vPositionW;
void main(void) {
    vec4 p = world * vec4(position, 1.0);
    vPositionW = p.xyz;
#ifdef MULTIVIEW
    if (gl_ViewID_OVR == 0u) { gl_Position = viewProjection * p; } else { gl_Position = viewProjectionR * p; }
#else
    gl_Position = viewProjection * p;
#endif
}`;
    B.Effect.ShadersStore["eyeHeadFragmentShader"] = `precision highp float;
#include<sceneUboDeclaration>
varying vec3 vPositionW;
void main(void) {
    vec3 v = normalize(vEyePosition.xyz - vPositionW);
    gl_FragColor = vec4(fract(v * 40.0), 1.0);
}`;
    const m = new B.ShaderMaterial("eyeHead", scene, "eyeHead", { attributes: ["position"], uniforms: ["world"], uniformBuffers: ["Scene"] });
    sphere().material = m;
  } else if (scenario === "standard-parallax") {
    specular = false;
    const n = 256, diffuse = new Uint8Array(n * n * 4), bump = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, c = ((x >> 5) + (y >> 5)) % 2 ? 220 : 60;
      diffuse[i] = c; diffuse[i + 1] = c * 0.8; diffuse[i + 2] = 255 - c; diffuse[i + 3] = 255;
      // bumps of height in alpha (a grid of studs), flat normals
      const dx = (x % 32) - 16, dy = (y % 32) - 16, h = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 12);
      bump[i] = 128; bump[i + 1] = 128; bump[i + 2] = 255; bump[i + 3] = Math.round(255 * (0.2 + 0.8 * h));
    }
    const tex = (d) => { const t = B.RawTexture.CreateRGBATexture(d, n, n, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; return t; };
    const m = new B.StandardMaterial("m", scene); m.diffuseTexture = tex(diffuse); m.bumpTexture = tex(bump); m.useParallax = true; m.useParallaxOcclusion = true; m.parallaxScaleBias = 0.12; m.specularColor = new B.Color3(0, 0, 0);
    const plane = B.MeshBuilder.CreatePlane("p", { size: 0.5 }, scene); plane.position.set(0, 1.45, 0.55); plane.rotation.x = 0.9; plane.material = m;
  }

  const xr = await B.WebXRDefaultExperience.CreateAsync(scene, { disableDefaultUI: true, disableTeleportation: true, disablePointerSelection: true, disableNearInteraction: true, disableHandTracking: true, inputOptions: { doNotLoadControllerMeshes: true } });
  if (multiview) xr.baseExperience.featuresManager.enableFeature(B.WebXRFeatureName.LAYERS, "latest", { preferMultiviewOnInit: true }, true, false);
  engine.runRenderLoop(() => scene.render());
  await xr.baseExperience.enterXRAsync("immersive-vr", "local-floor");
  for (let i = 0; i < 400 && !(xr.baseExperience.state === 2 && scene.isReady()); i++) await new Promise((r) => setTimeout(r, 25));
  await new Promise((r) => setTimeout(r, 600));
  const cam = xr.baseExperience.camera;
  const eyes = await window.captureEyes(xr, engine);
  const rig = cam.rigCameras;

  // Per-eye measurements
  const project = (p, m, w, h) => { const v = B.Vector4.TransformCoordinates ? null : null; const x = p.x * m.m[0] + p.y * m.m[4] + p.z * m.m[8] + m.m[12], y = p.x * m.m[1] + p.y * m.m[5] + p.z * m.m[9] + m.m[13], ww = p.x * m.m[3] + p.y * m.m[7] + p.z * m.m[11] + m.m[15]; return [((x / ww) * 0.5 + 0.5) * w, (1 - ((y / ww) * 0.5 + 0.5)) * h]; };
  // The specular peak on the sphere seen from an eye: where the normal bisects the directions to the eye and to the light
  const mirrorPoint = (eye) => { let n = eye.subtract(sphereCenter).normalize().add(lightPos.subtract(sphereCenter).normalize()).normalize(); for (let k = 0; k < 50; k++) { const p = sphereCenter.add(n.scale(radius)); n = eye.subtract(p).normalize().add(lightPos.subtract(p).normalize()).normalize(); } return sphereCenter.add(n.scale(radius)); };
  const unproject = (px, m, w, h) => { const inv = m.clone().invert(); const ndc = [(px[0] / w) * 2 - 1, (1 - px[1] / h) * 2 - 1]; const pt = (z) => B.Vector3.TransformCoordinates(new B.Vector3(ndc[0], ndc[1], z), inv); return [pt(0), pt(0.99)]; };
  // closest point of two rays
  const triangulate = (a, b) => { const d1 = a[1].subtract(a[0]).normalize(), d2 = b[1].subtract(b[0]).normalize(), r = a[0].subtract(b[0]); const aa = 1, bb = B.Vector3.Dot(d1, d2), cc = 1, dd = B.Vector3.Dot(d1, r), ee = B.Vector3.Dot(d2, r), den = aa * cc - bb * bb; const s = (bb * ee - cc * dd) / den, t = (aa * ee - bb * dd) / den; return a[0].add(d1.scale(s)).add(b[0].add(d2.scale(t))).scale(0.5); };
  const head = cam.globalPosition.clone();
  const forward = cam.getDirection(B.Axis.Z);
  const depth = (p) => B.Vector3.Dot(p.subtract(head), forward);
  const out = { scenario, multiview, renderingMultiview: !!cam._renderingMultiview, eyes: [], head: head.asArray(), eyePositions: rig.map((c) => c.globalPosition.asArray()) };
  const measured = [], expected = [], expectedHead = [], rays = [], raysExpected = [], raysHead = [], silhouettes = [];
  eyes.forEach((e, i) => {
    const m = rig[i].getTransformationMatrix();
    const info = { eye: e.eye, source: e.source, w: e.w, h: e.h, url: window.eyeToDataURL(e) };
    // sphere silhouette centroid (any lit pixel), for the mapping sanity check
    let sx = 0, sy = 0, sn = 0, maxL = 0;
    const lum = new Float32Array(e.w * e.h);
    for (let p = 0; p < e.w * e.h; p++) { const l = 0.2126 * e.rgba[p * 4] + 0.7152 * e.rgba[p * 4 + 1] + 0.0722 * e.rgba[p * 4 + 2]; lum[p] = l; if (l > 3) { sx += p % e.w; sy += Math.floor(p / e.w); sn++; } if (l > maxL) maxL = l; }
    info.silhouette = sn ? [sx / sn, sy / sn] : null;
    info.sphereCenterProjected = project(sphereCenter, m, e.w, e.h);
    if (specular) {
      // the highlight: luminance-weighted centroid of the pixels within 15% of the brightest
      let hx = 0, hy = 0, hw = 0;
      for (let p = 0; p < e.w * e.h; p++) if (lum[p] >= maxL * 0.85) { const wgt = lum[p]; hx += (p % e.w) * wgt; hy += Math.floor(p / e.w) * wgt; hw += wgt; }
      const hl = [hx / hw, hy / hw];
      const eyePos = rig[i].globalPosition;
      const exp = project(mirrorPoint(eyePos), m, e.w, e.h), expHead = project(mirrorPoint(head), m, e.w, e.h);
      info.highlight = hl; info.expectedPerEye = exp; info.expectedHeadCenter = expHead;
      info.errorPerEyePx = Math.hypot(hl[0] - exp[0], hl[1] - exp[1]);
      info.errorHeadCenterPx = Math.hypot(hl[0] - expHead[0], hl[1] - expHead[1]);
      info.highlightMinusSphereCenterPx = [hl[0] - info.sphereCenterProjected[0], hl[1] - info.sphereCenterProjected[1]];
      rays.push(unproject(hl, m, e.w, e.h)); raysExpected.push(unproject(exp, m, e.w, e.h)); raysHead.push(unproject(expHead, m, e.w, e.h));
    }
    out.eyes.push(info);
  });
  if (specular) {
    const surface = mirrorPoint(head);
    out.depth = {
      measuredHighlight: depth(triangulate(rays[0], rays[1])),
      physicallyExpected: depth(triangulate(raysExpected[0], raysExpected[1])),
      headCenterShading: depth(triangulate(raysHead[0], raysHead[1])),
      sphereSurfaceAtHighlight: depth(surface),
      sphereFront: depth(sphereCenter) - radius,
    };
  }
  // keep the raw pixels for the diff against the reference
  window.__raw = eyes.map((e) => e.rgba);
  return out;
};
