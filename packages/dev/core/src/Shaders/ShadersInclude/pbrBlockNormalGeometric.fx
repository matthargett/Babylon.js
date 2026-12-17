#ifdef MULTIVIEW
    // the direction to the eye of the view rendered
    vec3 viewDirectionW = normalize((vEyeLayer == 0u ? vEyePositionL.xyz : vEyePositionR.xyz) - vPositionW);
#else
    vec3 viewDirectionW = normalize(vEyePosition.xyz - vPositionW);
#endif

#ifdef NORMAL
    vec3 normalW = normalize(vNormalW);
#else
    vec3 normalW = normalize(cross(dFdx(vPositionW), dFdy(vPositionW))) * vEyePosition.w;
#endif

vec3 geometricNormalW = normalW;

#if defined(TWOSIDEDLIGHTING) && defined(NORMAL)
    geometricNormalW = gl_FrontFacing ? geometricNormalW : -geometricNormalW;
#endif
