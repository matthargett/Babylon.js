// vEyePosition is the position of the camera (in multiview, the head's); in multiview, vEyePositionL and vEyePositionR are the positions of the eyes (see Scene.finalizeSceneUbo)
struct Scene {
    viewProjection : mat4x4<f32>,
#ifdef MULTIVIEW
	viewProjectionR : mat4x4<f32>,
#endif 
    view : mat4x4<f32>,
    projection : mat4x4<f32>,
    vEyePosition : vec4<f32>,
#ifdef MULTIVIEW
    vEyePositionL : vec4<f32>,
    vEyePositionR : vec4<f32>,
#endif
    inverseProjection : mat4x4<f32>,
    previousViewProjection : mat4x4<f32>,
    taaJitter : vec2<f32>,
};

#define SCENE_UBO

var<uniform> scene : Scene;
