#ifdef MULTIVIEW
    // the direction to the eye of the view rendered
    var viewDirectionW: vec3f = normalize(select(scene.vEyePositionL.xyz, scene.vEyePositionR.xyz, fragmentInputs.vEyeLayer != 0u) - input.vPositionW);
#else
    var viewDirectionW: vec3f = normalize(scene.vEyePosition.xyz - input.vPositionW);
#endif

#ifdef NORMAL
    var normalW: vec3f = normalize(input.vNormalW);
#else
    var normalW: vec3f = normalize(cross(dpdx(input.vPositionW), dpdy(input.vPositionW))) * scene.vEyePosition.w;
#endif

var geometricNormalW: vec3f = normalW;

#if defined(TWOSIDEDLIGHTING) && defined(NORMAL)
    geometricNormalW = select(-geometricNormalW, geometricNormalW, fragmentInputs.frontFacing);
#endif
