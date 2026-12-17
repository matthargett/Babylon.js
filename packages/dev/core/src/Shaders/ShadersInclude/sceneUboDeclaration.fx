layout(std140, column_major) uniform;

// vEyePosition is the position of the camera (in multiview, the head's); in multiview, vEyePositionL and vEyePositionR are the positions of the eyes (see Scene.finalizeSceneUbo)

uniform Scene {
    mat4 viewProjection;
#ifdef MULTIVIEW
	mat4 viewProjectionR;
#endif 
	mat4 view;
	mat4 projection;
    vec4 vEyePosition;
#ifdef MULTIVIEW
    vec4 vEyePositionL;
    vec4 vEyePositionR;
#endif
	mat4 inverseProjection;
};

