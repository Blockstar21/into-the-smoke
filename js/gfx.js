// Shared shader upgrades:
// - fresnel rim light on people, gear and vehicles, so edges catch the light and read through smoke
// - a light subsurface scattering pass on skin (light bleeding warm past the shadow edge and through ears and fingers)
// - patchy volumetric fog: the fog thickens and thins in drifting pockets through 3D noise in world space
// - puddles with a planar reflection of the scene, soft edges, ripples where water lands and caustic light patterns
// Every patch is cheap to turn off. If a device fails to compile any of them, they are all removed and the game
// carries on with plain materials.
import * as THREE from 'three';

const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
// phones, tablets and the Quest get the lighter versions: fog noise worked out per vertex instead of per pixel,
// and no reflection pass
export const MOBILE = /Android|iPhone|iPad|iPod|OculusBrowser|Quest|Mobile/i.test(UA)
  || (typeof matchMedia === 'function' && !!matchMedia('(pointer: coarse)').matches);

export const GFX = {
  rim: { value: 0.14 }, rimColor: { value: new THREE.Color('#fff1dc') }, sss: { value: 1 },
  time: { value: 0 },
  reflTex: { value: null }, reflMat: { value: new THREE.Matrix4() }, reflOn: { value: 0 },
  caustic: { value: new THREE.Color('#cfe8ff') },
  broken: false,
};

// ---------------------------------------------------------------- noise shared by the shaders
const NOISE = /* glsl */`
float gfxH3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gfxN3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gfxH3(i), gfxH3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(gfxH3(i + vec3(0.0, 1.0, 0.0)), gfxH3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(gfxH3(i + vec3(0.0, 0.0, 1.0)), gfxH3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(gfxH3(i + vec3(0.0, 1.0, 1.0)), gfxH3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
float gfxFogN(vec3 w){ return gfxN3(w * 0.18) * 0.65 + gfxN3(w * 0.52 + 11.0) * 0.35; }
`;

// ---------------------------------------------------------------- volumetric fog (global, patched once before anything compiles)
const FOG_ORIG = {};
function installFog() {
  const C = THREE.ShaderChunk;
  const line = 'float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );';
  if (!C.fog_fragment || C.fog_fragment.indexOf(line) < 0 || C.fog_vertex.indexOf('vFogDepth = - mvPosition.z;') < 0) return false;
  for (const k of ['fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment']) FOG_ORIG[k] = C[k];
  // world position from the view-space position: the view matrix's rotation is orthonormal, so its inverse is its transpose
  const world = 'vec3 gfxFv = mvPosition.xyz - viewMatrix[3].xyz; vec3 gfxFw = vec3(dot(viewMatrix[0].xyz, gfxFv), dot(viewMatrix[1].xyz, gfxFv), dot(viewMatrix[2].xyz, gfxFv));';
  if (MOBILE) {
    C.fog_pars_vertex = FOG_ORIG.fog_pars_vertex + '\n#ifdef USE_FOG\nvarying float vFogNoise;\n' + NOISE + '\n#endif\n';
    C.fog_vertex = FOG_ORIG.fog_vertex + '\n#ifdef USE_FOG\n{ ' + world + ' vFogNoise = gfxFogN(gfxFw); }\n#endif\n';
    C.fog_pars_fragment = FOG_ORIG.fog_pars_fragment + '\n#ifdef USE_FOG\nvarying float vFogNoise;\n#endif\n';
    C.fog_fragment = FOG_ORIG.fog_fragment.replace(line, 'float gfxFd = fogDensity * (0.74 + 0.52 * vFogNoise); float fogFactor = 1.0 - exp( - gfxFd * gfxFd * vFogDepth * vFogDepth );');
  } else {
    C.fog_pars_vertex = FOG_ORIG.fog_pars_vertex + '\n#ifdef USE_FOG\nvarying vec3 vFogWorld;\n#endif\n';
    C.fog_vertex = FOG_ORIG.fog_vertex + '\n#ifdef USE_FOG\n{ ' + world + ' vFogWorld = gfxFw; }\n#endif\n';
    C.fog_pars_fragment = FOG_ORIG.fog_pars_fragment + '\n#ifdef USE_FOG\nvarying vec3 vFogWorld;\n' + NOISE + '\n#endif\n';
    C.fog_fragment = FOG_ORIG.fog_fragment.replace(line, 'float gfxFd = fogDensity * (0.74 + 0.52 * gfxFogN(vFogWorld)); float fogFactor = 1.0 - exp( - gfxFd * gfxFd * vFogDepth * vFogDepth );');
  }
  return true;
}
const FOG_ON = installFog();

// ---------------------------------------------------------------- rim light and skin scattering
const RIM = /* glsl */`
{
  vec3 gfxV = normalize( vViewPosition );
  float gfxF = pow( 1.0 - clamp( dot( normal, gfxV ), 0.0, 1.0 ), 3.0 );
  outgoingLight += gfxRimColor * gfxF * gfxRim * ( 0.35 + 0.65 * diffuseColor.rgb );
#if !defined( GFX_MOBILE ) && NUM_POINT_LIGHTS > 0
  // back light from flames: when a fire is behind someone, their outline catches its glow, so people stand out against the blaze
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    vec3 lv = pointLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    float back = clamp( dot( l, - gfxV ) * 0.5 + 0.5, 0.0, 1.0 );
    outgoingLight += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * gfxF * back * back * 0.22 * ( 0.4 + 0.6 * diffuseColor.rgb );
  }
#endif
#ifdef GFX_SKIN
  // light wraps a little past the shadow edge and comes through thin parts lit from behind, tinted warm by the blood under the skin
  vec3 gfxS = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    float nl = dot( normal, directionalLights[ i ].direction );
    gfxS += directionalLights[ i ].color * max( clamp( ( nl + 0.5 ) / 1.5, 0.0, 1.0 ) - clamp( nl, 0.0, 1.0 ), 0.0 );
  }
  #endif
  #if NUM_POINT_LIGHTS > 0
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    vec3 lv = pointLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    float att = getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay );
    float nl = dot( normal, l );
    gfxS += pointLights[ i ].color * att * ( max( clamp( ( nl + 0.5 ) / 1.5, 0.0, 1.0 ) - clamp( nl, 0.0, 1.0 ), 0.0 ) + pow( clamp( dot( gfxV, - l ), 0.0, 1.0 ), 4.0 ) * gfxF * 0.6 );
  }
  #endif
  outgoingLight += gfxS * diffuseColor.rgb * vec3( 1.0, 0.42, 0.28 ) * 0.38 * gfxSss;
#endif
#ifdef GFX_RETRO
  // retroreflective trim sends light straight back where it came from: it blazes when your helmet light or a
  // headlight shines along your line of sight, and stays dull from other angles
  vec3 gfxR = vec3( 0.0 );
  #if NUM_SPOT_LIGHTS > 0
  for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { vec3 lv = spotLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    gfxR += spotLights[ i ].color * getSpotAttenuation( spotLights[ i ].coneCos, spotLights[ i ].penumbraCos, dot( l, spotLights[ i ].direction ) )
      * getDistanceAttenuation( d, spotLights[ i ].distance, spotLights[ i ].decay ) * pow( clamp( dot( l, gfxV ), 0.0, 1.0 ), 12.0 ) * clamp( dot( normal, l ) * 2.0, 0.0, 1.0 ); }
  #endif
  #if NUM_POINT_LIGHTS > 0
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 lv = pointLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    gfxR += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * pow( clamp( dot( l, gfxV ), 0.0, 1.0 ), 12.0 ) * 0.5; }
  #endif
  outgoingLight += min( gfxR, vec3( 4.0 ) ) * diffuseColor.rgb * 3.0;
#endif
}
`;
const HEAD = 'uniform float gfxRim; uniform vec3 gfxRimColor; uniform float gfxSss;\n';
const patched = new Set();
// Adds rim light (and skin scattering) to a standard or physical material. Safe to call more than once.
export function gfxPatch(m, skin = false, retro = false) {
  if (GFX.broken || !m || !(m.isMeshStandardMaterial) || m.userData.gfx) return m;
  const pre = m.userData.prePatch;
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') && !pre) return m;
  m.userData.gfx = skin ? 2 : retro ? 4 : 1;
  m.onBeforeCompile = (sh) => {
    if (pre) pre(sh);
    if (sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0) return;
    sh.uniforms.gfxRim = GFX.rim; sh.uniforms.gfxRimColor = GFX.rimColor; sh.uniforms.gfxSss = GFX.sss;
    sh.fragmentShader = (MOBILE ? '#define GFX_MOBILE\n' : '') + (skin ? '#define GFX_SKIN\n' : '') + (retro ? '#define GFX_RETRO\n' : '') + HEAD + sh.fragmentShader.replace('#include <opaque_fragment>', RIM + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => (skin ? 'gfxS' : retro ? 'gfxT' : 'gfxR') + (m.userData.preKey || '');
  patched.add(m);
  return m;
}

// ---------------------------------------------------------------- leaves
// Leaves are thin: when the sun or a fire is behind them, light comes through and they glow a warmer, yellower green.
const LEAF = /* glsl */`
{
  vec3 gfxV = normalize( vViewPosition ); vec3 gfxT = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) gfxT += directionalLights[ i ].color * ( pow( clamp( dot( gfxV, - directionalLights[ i ].direction ), 0.0, 1.0 ), 3.0 ) * 0.8 + max( - dot( normal, directionalLights[ i ].direction ), 0.0 ) * 0.25 );
  #endif
  #if NUM_POINT_LIGHTS > 0
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 lv = pointLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    gfxT += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * pow( clamp( dot( gfxV, - l ), 0.0, 1.0 ), 3.0 ) * 0.8; }
  #endif
  outgoingLight += gfxT * diffuseColor.rgb * vec3( 1.1, 1.15, 0.55 ) * 0.45 * gfxSss;
}
`;
export function foliageFrag(sh) {
  if (GFX.broken || sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0) return;
  sh.uniforms.gfxSss = GFX.sss;
  sh.fragmentShader = 'uniform float gfxSss;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', LEAF + '\n#include <opaque_fragment>');
}

// ---------------------------------------------------------------- wet walls
// Water running down a wall you've hit with the hose: thin rivulets slide down through the wet patch at their own speeds.
const DRIP = /* glsl */`
{
  vec2 u = vAlphaMapUv; float col = floor( u.x * 18.0 );
  float sp = 0.18 + gfxDh( vec2( col, 3.1 ) ) * 0.45;
  float y = fract( u.y * 1.4 + gfxTime * sp + gfxDh( vec2( col, 7.7 ) ) );
  float drip = smoothstep( 0.0, 0.05, y ) * smoothstep( 0.4, 0.05, y ) * step( 0.5, gfxDh( vec2( col, 1.3 ) ) );
  float w = smoothstep( 0.5, 0.12, abs( fract( u.x * 18.0 ) - 0.5 ) );
  diffuseColor.a = clamp( diffuseColor.a + drip * w * opacity * 0.9, 0.0, 1.0 );
}
`;
export function wetWallMaterial(m) {
  if (GFX.broken || !m.alphaMap) return m;
  m.onBeforeCompile = (sh) => {
    if (sh.fragmentShader.indexOf('#include <alphamap_fragment>') < 0) return;
    sh.uniforms.gfxTime = GFX.time;
    sh.fragmentShader = 'uniform float gfxTime;\nfloat gfxDh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n' + DRIP);
  };
  m.customProgramCacheKey = () => 'gfxW';
  patched.add(m);
  return m;
}

// ---------------------------------------------------------------- puddles
const PUDDLE_V_HEAD = 'varying vec3 vGfxWorld; varying vec2 vGfxLocal; varying vec3 vGfxCenter;\n';
const PUDDLE_F_HEAD = /* glsl */`
uniform float gfxTime; uniform float gfxFresh; uniform vec3 gfxCaustic;
#ifdef GFX_REFLECT
uniform sampler2D gfxReflTex; uniform mat4 gfxReflMat; uniform float gfxReflOn;
#endif
varying vec3 vGfxWorld; varying vec2 vGfxLocal; varying vec3 vGfxCenter;
float gfxH2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gfxN2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gfxH2(i), gfxH2(i + vec2(1.0, 0.0)), u.x), mix(gfxH2(i + vec2(0.0, 1.0)), gfxH2(i + vec2(1.0, 1.0)), u.x), u.y); }
// a drifting network of bright lines, like light focused through moving water
float gfxCau(vec2 p, float t){
  vec2 q = p + vec2(sin(p.y * 1.7 + t), cos(p.x * 1.3 - t * 0.8)) * 0.6;
  float a = sin(q.x * 2.1 + t * 0.9) + sin(q.y * 2.4 - t * 1.1) + sin((q.x + q.y) * 1.6 + t * 0.6);
  return pow(clamp(1.0 - abs(a) * 0.55, 0.0, 1.0), 6.0);
}
`;
const PUDDLE_F = /* glsl */`
{
  vec2 wp = vGfxWorld.xz;
  float edge = smoothstep( 1.0, 0.55, length( vGfxLocal ) );
  vec3 gfxV = normalize( vViewPosition );
  float fr = 0.04 + 0.96 * pow( 1.0 - clamp( dot( normal, gfxV ), 0.0, 1.0 ), 5.0 );
  // the light reaching the puddle, so the caustics only show where something lights it
  vec3 irr = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) irr += directionalLights[ i ].color * max( dot( normal, directionalLights[ i ].direction ), 0.0 );
  #endif
  #if NUM_POINT_LIGHTS > 0
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 lv = pointLights[ i ].position + vViewPosition; float d = length( lv );
    irr += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * max( dot( normal, lv / max( d, 0.0001 ) ), 0.0 ); }
  #endif
  #if NUM_SPOT_LIGHTS > 0
  for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { vec3 lv = spotLights[ i ].position + vViewPosition; float d = length( lv ); vec3 l = lv / max( d, 0.0001 );
    irr += spotLights[ i ].color * getSpotAttenuation( spotLights[ i ].coneCos, spotLights[ i ].penumbraCos, dot( l, spotLights[ i ].direction ) )
      * getDistanceAttenuation( d, spotLights[ i ].distance, spotLights[ i ].decay ) * max( dot( normal, l ), 0.0 ); }
  #endif
  float speed = 0.6 + gfxFresh * 1.4;
  float c = gfxCau( wp * 3.0, gfxTime * speed ) * 0.6 + gfxCau( wp * 4.7 + 1.3, gfxTime * speed * 1.3 ) * 0.4;
  outgoingLight += gfxCaustic * c * irr * ( 0.05 + 0.12 * gfxFresh ) * edge;
#ifdef GFX_REFLECT
  vec4 rc = gfxReflMat * vec4( vGfxWorld, 1.0 );
  vec2 rip = vec2( gfxN2( wp * 6.0 + gfxTime * 1.3 ), gfxN2( wp * 6.0 - gfxTime * 1.1 + 7.0 ) ) - 0.5;
  vec2 ruv = rc.xy / max( rc.w, 0.0001 ) + rip * ( 0.006 + 0.02 * gfxFresh );
  vec3 refl = texture2D( gfxReflTex, ruv ).rgb;
  float k = clamp( fr * 1.5 + 0.12, 0.0, 0.85 ) * gfxReflOn * edge;
  outgoingLight = mix( outgoingLight, refl, k );
  diffuseColor.a = max( diffuseColor.a, k * 0.85 );
#endif
  diffuseColor.a *= edge;
}
`;
// Turns a clone of the base puddle material into a reflective, rippling puddle.
// ripples bend the puddle's surface normal before lighting: rings spreading from where the water landed while it is fresh,
// and a fine wind-blown chop all the time, so highlights and reflections wobble across the water
const PUDDLE_N = /* glsl */`
{
  vec2 wp = vGfxWorld.xz;
  vec2 rd = wp - vGfxCenter.xz; float r = length( rd ); rd /= max( r, 0.0001 );
  float ring = cos( r * 26.0 - gfxTime * 8.0 ) * gfxFresh * exp( - r * 1.2 ) * 0.35;
  float e = 0.05;
  float n0 = gfxN2( wp * 9.0 + gfxTime * 0.9 ), nx = gfxN2( ( wp + vec2( e, 0.0 ) ) * 9.0 + gfxTime * 0.9 ), nz = gfxN2( ( wp + vec2( 0.0, e ) ) * 9.0 + gfxTime * 0.9 );
  vec2 g = rd * ring + vec2( nx - n0, nz - n0 ) * ( 0.25 + 0.35 * gfxFresh );
  vec3 nW = normalize( vec3( - g.x, 1.0, - g.y ) );
  normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
}
`;
export function puddleMaterial(base) {
  const m = base.clone();
  if (GFX.broken) return m;
  const fresh = { value: 1 };
  m.userData.gfx = 3; m.userData.fresh = fresh;
  if (!MOBILE) m.defines = Object.assign({}, m.defines, { GFX_REFLECT: '' });
  m.onBeforeCompile = (sh) => {
    if (sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0 || sh.vertexShader.indexOf('#include <project_vertex>') < 0) return;
    sh.uniforms.gfxTime = GFX.time; sh.uniforms.gfxFresh = fresh; sh.uniforms.gfxCaustic = GFX.caustic;
    sh.uniforms.gfxReflTex = GFX.reflTex; sh.uniforms.gfxReflMat = GFX.reflMat; sh.uniforms.gfxReflOn = GFX.reflOn;
    sh.vertexShader = PUDDLE_V_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGfxWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vGfxLocal = position.xy; vGfxCenter = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;');
    sh.fragmentShader = PUDDLE_F_HEAD + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PUDDLE_N).replace('#include <opaque_fragment>', PUDDLE_F + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'gfxP2' + (MOBILE ? 'm' : 'r');
  patched.add(m);
  return m;
}

// ---------------------------------------------------------------- the straight stream
// A rope of water focuses light like a lens: bright streaks race along the jet, and its edges read brighter and denser
// than its middle (fresnel), so it looks like moving glassy water rather than a pale tube.
const STREAM_F = /* glsl */`
{
  vec3 gfxV = normalize( vViewPosition );
  float fr = pow( 1.0 - clamp( abs( dot( normal, gfxV ) ), 0.0, 1.0 ), 2.5 );
  float s1 = gfxSn( vec2( vGfxU.x * 46.0 - gfxTime * 32.0, vGfxU.y * 5.0 ) ), s2 = gfxSn( vec2( vGfxU.x * 19.0 - gfxTime * 21.0, vGfxU.y * 3.0 + 4.0 ) );
  float streak = pow( s1 * s2, 3.0 ) * 6.0 * ( 1.0 - vGfxU.x * 0.6 );
  outgoingLight += vec3( 0.85, 0.93, 1.0 ) * ( streak + fr * 0.35 );
  diffuseColor.a = clamp( diffuseColor.a * ( 0.8 + fr * 1.2 ) + streak * 0.1, 0.0, 1.0 );
}
`;
export function streamMaterial(m) {
  if (GFX.broken) return m;
  m.onBeforeCompile = (sh) => {
    if (sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0 || sh.vertexShader.indexOf('#include <project_vertex>') < 0) return;
    sh.uniforms.gfxTime = GFX.time;
    sh.vertexShader = 'varying vec2 vGfxU;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGfxU = uv;');
    sh.fragmentShader = 'uniform float gfxTime; varying vec2 vGfxU;\nfloat gfxSh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat gfxSn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(gfxSh(i), gfxSh(i + vec2(1.0, 0.0)), u.x), mix(gfxSh(i + vec2(0.0, 1.0)), gfxSh(i + vec2(1.0, 1.0)), u.x), u.y); }\n'
      + sh.fragmentShader.replace('#include <opaque_fragment>', STREAM_F + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'gfxStream';
  patched.add(m);
  return m;
}

// ---------------------------------------------------------------- wet street
// The damp, smoother patches of the road (from its roughness map) pick up the same mirror image as the puddles:
// lights, the engine and people reflect in them at a low angle, fading out where the road is rough and dry.
const STREET_F_HEAD = /* glsl */`
#ifdef GFX_REFLECT
uniform sampler2D gfxReflTex; uniform mat4 gfxReflMat; uniform float gfxReflOn; uniform float gfxReflK;
varying vec3 vGfxWorld;
#endif
`;
const STREET_F = /* glsl */`
#ifdef GFX_REFLECT
{
  vec3 gfxV = normalize( vViewPosition );
  float fr = 0.04 + 0.96 * pow( 1.0 - clamp( dot( normal, gfxV ), 0.0, 1.0 ), 5.0 );
  float wet = clamp( ( 0.55 - roughnessFactor ) / 0.35, 0.0, 1.0 );
  vec4 rc = gfxReflMat * vec4( vGfxWorld, 1.0 );
  vec2 ruv = rc.xy / max( rc.w, 0.0001 ) + ( normal.xy ) * 0.02;
  vec3 refl = texture2D( gfxReflTex, ruv ).rgb;
  outgoingLight = mix( outgoingLight, refl, clamp( fr * 1.2, 0.0, 0.7 ) * wet * gfxReflOn * gfxReflK );
}
#endif
`;
// k: how strongly the surface mirrors (wet road 1, varnished wood floor less)
export function streetMaterial(m, k = 1, kind = 5) {
  if (GFX.broken || MOBILE || !m.roughnessMap) return m;
  m.userData.gfx = kind; const K = { value: k }; m.defines = Object.assign({}, m.defines, { GFX_REFLECT: '' });
  m.onBeforeCompile = (sh) => {
    if (sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0 || sh.vertexShader.indexOf('#include <project_vertex>') < 0) return;
    sh.uniforms.gfxReflTex = GFX.reflTex; sh.uniforms.gfxReflMat = GFX.reflMat; sh.uniforms.gfxReflOn = GFX.reflOn; sh.uniforms.gfxReflK = K;
    sh.vertexShader = 'varying vec3 vGfxWorld;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGfxWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = STREET_F_HEAD + sh.fragmentShader.replace('#include <opaque_fragment>', STREET_F + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'gfxStreet';
  patched.add(m);
  return m;
}

// ---------------------------------------------------------------- planar reflection for the puddles
// One low-resolution mirror image of the scene about the floor plane, shared by every puddle (same idea as three.js's Reflector).
export class PlanarReflection {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera();
    this.y = 0.022; this.n = 0;
    GFX.reflTex.value = this.rt.texture;
    this._v = new THREE.Vector3(); this._c = new THREE.Vector3(); this._l = new THREE.Vector3(); this._t = new THREE.Vector3();
    this._r = new THREE.Matrix4(); this._p = new THREE.Plane(); this._q = new THREE.Vector4(); this._cp = new THREE.Vector4();
    this._N = new THREE.Vector3(0, 1, 0);
  }
  update(renderer, scene, camera, hide) {
    this.n++;
    const N = this._N, R = this._v.set(0, this.y, 0), C = this._c.setFromMatrixPosition(camera.matrixWorld);
    if (C.y <= this.y + 0.05) { GFX.reflOn.value = 0; return; }
    if (this.n % 2) return; // every other frame is plenty for a ripply puddle
    const size = renderer.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2()));
    const w = Math.max(64, Math.min(640, Math.round(size.x * 0.4))), h = Math.max(36, Math.round(w * size.y / Math.max(1, size.x)));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const cam = this.cam;
    // mirrored eye: reflect (camera - plane point) in the plane
    const view = this._l.subVectors(R, C).reflect(N).negate().add(R);
    this._r.extractRotation(camera.matrixWorld);
    // mirrored look-at point
    const look = this._t.set(0, 0, -1).applyMatrix4(this._r).add(C);
    const target = new THREE.Vector3().subVectors(R, look).reflect(N).negate().add(R);
    cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(this._r).reflect(N);
    cam.lookAt(target);
    cam.far = camera.far; cam.near = camera.near;
    cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    const tm = GFX.reflMat.value;
    tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    tm.multiply(cam.projectionMatrix); tm.multiply(cam.matrixWorldInverse);
    // oblique near plane so nothing under the floor shows in the mirror
    const pl = this._p.setFromNormalAndCoplanarPoint(N, R).applyMatrix4(cam.matrixWorldInverse);
    const cp = this._cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = cam.projectionMatrix.elements, q = this._q;
    q.x = (Math.sign(cp.x) + pm[8]) / pm[0]; q.y = (Math.sign(cp.y) + pm[9]) / pm[5]; q.z = -1; q.w = (1 + pm[10]) / pm[14];
    cp.multiplyScalar(2 / cp.dot(q));
    pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1 - 0.003; pm[14] = cp.w;
    const vis = hide.map(o => o && o.visible); hide.forEach(o => { if (o) o.visible = false; });
    const rtPrev = renderer.getRenderTarget(), xrPrev = renderer.xr.enabled, shPrev = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(rtPrev); renderer.xr.enabled = xrPrev; renderer.shadowMap.autoUpdate = shPrev;
    hide.forEach((o, i) => { if (o) o.visible = vis[i]; });
    GFX.reflOn.value = 1;
  }
  off() { GFX.reflOn.value = 0; }
}

// ---------------------------------------------------------------- safety net
// If any patched program fails to compile on a device, remove every patch and rebuild with plain materials.
export function revertAll(scene) {
  if (GFX.broken && !scene) return;
  GFX.broken = true;
  if (FOG_ON) for (const k in FOG_ORIG) THREE.ShaderChunk[k] = FOG_ORIG[k];
  for (const m of patched) { delete m.onBeforeCompile; delete m.customProgramCacheKey; if (m.userData.prePatch) { m.onBeforeCompile = m.userData.prePatch; m.customProgramCacheKey = () => m.userData.preKey; } if (m.defines) delete m.defines.GFX_REFLECT; m.needsUpdate = true; }
  patched.clear();
  GFX.reflOn.value = 0;
  if (scene) scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) m.needsUpdate = true; });
}
export const GFX_INFO = { fog: FOG_ON, mobile: MOBILE };
