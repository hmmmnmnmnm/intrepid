// Expand a built-in material exactly as Three.js does and hand both stages to
// glslangValidator. This needs no display, GPU or browser. Returns null when
// the validator isn't installed, so callers can skip.
import { spawnSync } from 'node:child_process'

export const validator = spawnSync('glslangValidator',['--version']).status===0

const vertexHead = `#version 300 es
#define attribute in
#define varying out
#define texture2D texture
precision highp float; precision highp int;
uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix;
uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
#ifdef USE_INSTANCING
in mat4 instanceMatrix;
#endif
in vec3 position, normal; in vec2 uv;
#ifdef USE_UV1
in vec2 uv1;
#endif
#if defined(USE_COLOR_ALPHA)
in vec4 color;
#elif defined(USE_COLOR)
in vec3 color;
#endif
#ifdef USE_SKINNING
in vec4 skinIndex, skinWeight;
#endif
`
const fragmentHead = `#version 300 es
#define varying in
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;
precision highp sampler2DShadow; precision highp samplerCubeShadow; precision highp sampler2DArray; precision highp sampler2DArrayShadow; precision highp sampler3D;
layout(location=0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define texture2D texture
#define textureCube texture
#define texture2DLodEXT textureLod
uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
`

export function compile(T,mesh) {
  const m = mesh.material, id = { MeshStandardMaterial:'physical',MeshLambertMaterial:'lambert',MeshBasicMaterial:'basic' }[m.type]
  const base = id ? T.ShaderLib[id] : m
  const shader = { uniforms:T.UniformsUtils.clone(base.uniforms),vertexShader:base.vertexShader,fragmentShader:base.fragmentShader }
  if (id) m.onBeforeCompile(shader)
  const lit = id!=='basic'
  const alpha = mesh.geometry.attributes.color?.itemSize===4
  const defines = [
    m.type==='MeshStandardMaterial' && 'STANDARD',m.vertexColors && (alpha ? 'USE_COLOR_ALPHA' : 'USE_COLOR'),
    m.vertexColors && alpha && 'USE_COLOR',
    ...['map','bumpMap','roughnessMap','emissiveMap','alphaMap'].filter(k => m[k]).flatMap(k =>
      [`USE_${k.toUpperCase()}`,`${k.toUpperCase()}_UV uv${m[k].channel || ''}`]),
    (m.map || m.bumpMap || m.roughnessMap || m.emissiveMap || m.alphaMap) && 'USE_UV',
    m.map?.channel===1 && 'USE_UV1',m.alphaTest>0 && 'USE_ALPHATEST',
    m.side===T.DoubleSide && 'DOUBLE_SIDED',mesh.isInstancedMesh && 'USE_INSTANCING',mesh.isSkinnedMesh && 'USE_SKINNING',
    'USE_SHADOWMAP','SHADOWMAP_TYPE_PCF','TONE_MAPPING',
    ...Object.entries(m.defines ?? {}).map(([k,v]) => k+' '+v),
  ].filter(Boolean).map(d => '#define '+d+'\n').join('')
  const counts = { DIR:2,SPOT:2,HEMI:1,POINT:1,SUN:0,RECT_AREA:0 }
  const lights = Object.fromEntries([...Object.entries(counts).map(([k,v]) => [`NUM_${k}_LIGHTS`,v]),
    ['NUM_DIR_LIGHT_SHADOWS',1],['NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS',0],['NUM_SPOT_LIGHT_SHADOWS',0],
    ['NUM_SPOT_LIGHT_MAPS',0],['NUM_SPOT_LIGHT_COORDS',0],['NUM_POINT_LIGHT_SHADOWS',0],['NUM_SUN_LIGHT_SHADOWS',0],['NUM_CLIPPING_PLANES',0],['UNION_CLIPPING_PLANES',0],['NUM_LIGHT_PROBE_GRIDS',0],['NUM_LIGHT_PROBES',0]])
  function expand(source) {
    const include = s => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm,(_,name) => {
      if (T.ShaderChunk[name]===undefined) throw Error('Missing chunk '+name)
      return include(T.ShaderChunk[name])
    })
    let s = include(source)
    for (const [k,v] of Object.entries(lights).sort((a,b) => b[0].length-a[0].length)) s = s.replaceAll(new RegExp('\\b'+k+'\\b','g'),v)
    // glslang reserves this name in ES 3; browsers accept Three's own helper.
    s = s.replace(/\baverage\b/g,'averageOf')
    return s.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g,
      (_,a,b,body) => Array.from({length:b-a},(_,i) => body.replace(/\[\s*i\s*\]/g,`[ ${i+Number(a)} ]`)
        .replace(/UNROLLED_LOOP_INDEX/g,i+Number(a))).join(''))
  }
  const tone = lit || id ? T.ShaderChunk.tonemapping_pars_fragment+T.ShaderChunk.colorspace_pars_fragment : T.ShaderChunk.tonemapping_pars_fragment+T.ShaderChunk.colorspace_pars_fragment
  const output = tone+'vec3 toneMapping(vec3 c) { return AgXToneMapping(c); }\nvec4 linearToOutputTexel(vec4 v) { return sRGBTransferOETF(v); }\n'
  const errors = []
  for (const [stage,head,body] of [['vert',vertexHead,shader.vertexShader],['frag',fragmentHead,shader.fragmentShader]]) {
    const text = head.replace('#version 300 es\n','#version 300 es\n'+defines)+(stage==='frag' ? output : '')+expand(body)
    const result = spawnSync('glslangValidator',['--stdin','-S',stage],{ input:text,encoding:'utf8' })
    if (result.status!==0) {
      const lines = text.split('\n')
      errors.push(stage+'\n'+result.stdout.split('\n').filter(l => /ERROR/.test(l)).slice(0,6).map(l => {
        const n = Number(l.match(/0:(\d+)/)?.[1])
        return l+'\n    > '+(lines[n-1] ?? '')
      }).join('\n'))
    }
  }
  return errors
}
