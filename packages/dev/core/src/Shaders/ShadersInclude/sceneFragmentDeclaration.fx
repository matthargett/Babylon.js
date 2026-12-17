uniform mat4 viewProjection;
#ifdef MULTIVIEW
    uniform mat4 viewProjectionR;
#endif
uniform mat4 view;
uniform mat4 projection;
uniform vec4 vEyePosition;
#ifdef MULTIVIEW
    uniform vec4 vEyePositionL;
    uniform vec4 vEyePositionR;
#endif
uniform mat4 inverseProjection;
