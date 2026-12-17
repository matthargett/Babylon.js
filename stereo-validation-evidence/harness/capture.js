// Page-side: reads each eye's image from the projection layer (or the base layer) right after Babylon renders an XR frame.
window.captureEyes = function (xr, engine) {
  return new Promise((resolve) => {
    const scene = xr.baseExperience.camera.getScene();
    const observer = scene.onAfterRenderObservable.add(() => {
      const sm = xr.baseExperience.sessionManager;
      const frame = sm.currentFrame;
      if (!frame) return;
      scene.onAfterRenderObservable.remove(observer);
      const gl = engine._gl;
      const pose = frame.getViewerPose(sm.referenceSpace);
      const session = sm.session;
      const layer = (session.renderState.layers || [])[0];
      const eyes = [];
      const prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const fb = gl.createFramebuffer();
      for (const view of pose.views) {
        let w, h, pixels, source;
        if (layer) {
          const binding = sm._getGraphicsBinding().binding;
          const sub = binding.getViewSubImage(layer, view);
          const vp = sub.viewport;
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
          if (layer.textureArrayLength > 1 || sub.imageIndex > 0 || gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY) === undefined) {}
          let arrayed = false;
          try { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, sub.colorTexture, 0, sub.imageIndex ?? 0); arrayed = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; } catch (e) {}
          if (!arrayed) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sub.colorTexture, 0);
          w = vp.width; h = vp.height; pixels = new Uint8Array(w * h * 4);
          gl.readPixels(vp.x, vp.y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          source = (arrayed ? "texture-array layer " + sub.imageIndex : "texture") + " viewport " + [vp.x, vp.y, vp.width, vp.height].join(",");
        } else {
          const base = session.renderState.baseLayer;
          const vp = base.getViewport(view);
          gl.bindFramebuffer(gl.FRAMEBUFFER, base.framebuffer);
          w = vp.width; h = vp.height; pixels = new Uint8Array(w * h * 4);
          gl.readPixels(vp.x, vp.y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          source = "base layer viewport " + [vp.x, vp.y, vp.width, vp.height].join(",");
        }
        // flip rows (GL is bottom-up) into an RGBA top-down buffer
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) rgba.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
        eyes.push({ eye: view.eye, w, h, rgba, source });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb);
      gl.deleteFramebuffer(fb);
      resolve(eyes);
    });
  });
};
// RGBA buffer to PNG data URL
window.eyeToDataURL = function (eye) {
  const c = document.createElement("canvas"); c.width = eye.w; c.height = eye.h;
  c.getContext("2d").putImageData(new ImageData(eye.rgba, eye.w, eye.h), 0, 0);
  return c.toDataURL("image/png");
};
