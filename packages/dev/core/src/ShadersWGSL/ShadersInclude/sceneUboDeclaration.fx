// In multiview, vEyePosition is the position of the left eye and vEyePositionR the one of the right eye (see Scene.finalizeSceneUbo)
struct Scene {
    viewProjection : mat4x4<f32>,
#ifdef MULTIVIEW
	viewProjectionR : mat4x4<f32>,
#endif 
    view : mat4x4<f32>,
    projection : mat4x4<f32>,
    vEyePosition : vec4<f32>,
#ifdef MULTIVIEW
    vEyePositionR : vec4<f32>,
#endif
    inverseProjection : mat4x4<f32>,
    previousViewProjection : mat4x4<f32>,
    taaJitter : vec2<f32>,
};

#define SCENE_UBO

var<uniform> scene : Scene;
