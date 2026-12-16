layout(std140, column_major) uniform;

// In multiview, vEyePosition is the position of the left eye and vEyePositionR the one of the right eye (see Scene.finalizeSceneUbo)

uniform Scene {
    mat4 viewProjection;
#ifdef MULTIVIEW
	mat4 viewProjectionR;
#endif 
	mat4 view;
	mat4 projection;
    vec4 vEyePosition;
#ifdef MULTIVIEW
    vec4 vEyePositionR;
#endif
	mat4 inverseProjection;
};

