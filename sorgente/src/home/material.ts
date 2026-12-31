import type { Movement } from './movement'
import { makeResonance, resolution } from './resonance'
export const tones = [
  { accent: '#ff882f', core: [1, 0.105, 0.009], tint: '#ffb657' },
  { accent: '#4ce1fa', core: [0.018, 0.53, 1], tint: '#96fbff' },
  { accent: '#ff6265', core: [1, 0.035, 0.08], tint: '#ffa786' },
  { accent: '#bf93ff', core: [0.4, 0.09, 1], tint: '#fbcaff' },
]
export type Pulse = { bass: number; mid: number; high: number; attack: number; clock: number; motion?: Movement }
export const rest = (): Pulse => ({ bass: 0, mid: 0, high: 0, attack: 0, clock: 0 })
export type Model = 'cuffie' | 'occhiali'
export const modelUrl = (name: Model | 'corona' | 'citta' | 'vinile' | 'rete') =>
  import.meta.env.BASE_URL + 'vision/' + name + '.bin'

// Piega principale, velocità, inclinazione trasversale e torsione del tessuto.
// La frequenza intera chiude l'onda sulla cucitura dei cuscinetti.
export const weaves = [
  [3, 4.7, 0.54, 0.47],
  [4, 7.1, -0.38, 0.21],
  [5, -6.2, 0.72, 0.32],
  [2, 3.2, -0.81, 0.85],
]
// Shared by the standalone model and the complete 3D flight.
export const optics = `
vec3 deformLens(inout vec3 p,float part,float luminance,vec2 orbit,float scatter,float turn,float tilt){
  float lens=part==0.?1.:0., side=sign(p.x);
  vec3 light;
  // Follow the curved frame from bridge to tip. Smooth the delayed signal
  // along the frame so neighbouring points always bend together.
  float arc=.465*abs(p.x)+.31*(.91-p.z);
  vec4 e=.5*energyAt(arc)+.25*(energyAt(arc-.042)+energyAt(arc+.042));
  float across=smoothstep(.0,.97,abs(p.x));
  float wave=(7.+1.8*weave.x)*arc-1.3*weave.y*music;
  float drive=.68*e.x+.21*e.y;
  float bend=.077*drive+.073*e.y*sin(wave);
  float swell=.081*drive+.032*e.w*cos(wave);
  float energy=.18*e.y+.085*e.w;
  // Shape the lens in its own coordinates before projection. The same
  // moving crest drives displacement and colour, including during turns.
  float crest=0., phaseMix=weave.y*music;
  if(music>0. && lens>0.){
    float field;
    if(mode==0.)field=cos(17.*length(vec2(p.x,1.35*p.y))-phaseMix);
    else if(mode==1.)field=cos(21.*(abs(p.x)+.62*p.y)-1.42*phaseMix);
    else if(mode==2.)field=cos(30.*p.y+2.35*sin(12.*p.x-phaseMix)+.6*sin(27.*p.x+phaseMix));
    else field=cos(16.*p.y+2.65*sin(4.5*p.x-.68*phaseMix)+1.2*cos(3.*p.x+.41*phaseMix));
    float edge=(1.-smoothstep(.19,.32,abs(p.y)))*(1.-smoothstep(.8,.96,abs(p.x)));
    crest=edge*smoothstep(.42,1.,field)*(.18+.34*e.y+.19*e.w);
    swell+=edge*field*(.022+.05*e.y);
    bend+=.065*crest*field;
  }
  float thread=0., warm=0.;
  // A rest-position seed survives point sorting and changes in sampling density.
  // Leave the entire rim, bridge and hinge in place. Individual points lifted
  // from across each surface travel on reversible, gently diverging 3D arcs.
  if(scatter>0. && (part==0. || part==4. || part==5.)){
    uvec3 cell=uvec3(round((p+1.)*32767.5));
    uint h=(cell.x*73856093u)^(cell.y*19349663u)^(cell.z*83492791u);
    h^=h>>16u;
    if((h&255u)<(lens==1.?72u:54u)){
      float seed=float((h>>8u)&255u)/255.;
      float phase=float((h>>16u)&255u)/255.;
      float lane=float((h>>24u)&3u);
      float dir=lane<2.?-1.:1.;
      warm=mod(lane,2.);
      float u=lens==1.?min(1.,abs(p.x)/.927):clamp(.142-p.z,0.,1.);
      float span=lens==1.?sin(3.141593*(.11+.89*u)):sin(3.141593*u);
      float root=lens==1.?1.-smoothstep(.85,1.,u):smoothstep(.0,.16,u)*(1.-smoothstep(.79,1.,u));
      float delay=.21*u+.14*seed;
      float flow=root*smoothstep(delay,.9+.1*phase,scatter);
      float swirl=6.283185*phase+4.8*scatter+5.*u;
      float size=(.006+.021*seed*seed)*span;
      float rotor=5.8*u+1.4*lane-2.6*scatter+(.3+.23*weave.z)*sin(phaseMix+lane)*e.y;
      float height=span*(.073+.065*warm+.047*e.y+.058*sin(rotor));
      float radial=span*(.096+.064*cos(rotor)+.032*e.x)+size*cos(swirl);
      float tip=max(0.,(u-.605)/.395);
      float axis=lens==1.?.016:.095-.05*u-.19*tip*tip;
      float edge=lens==1.?.292-.12*u*u*u:.063-.025*u;
      float y=axis+dir*(edge+height)+size*sin(swirl);
      float x=lens==1.?abs(p.x):.919+.018*sin(3.141593*u)-.134*tip*tip;
      float z=lens==1.?sqrt(max(.01,1.18-x*x))-.227:p.z;
      vec3 goal=vec3(side*(x+across*radial),y,z+(1.-across)*radial);
      p=mix(p,goal,flow);
      thread=flow*(.12+.22*seed+.06*e.y);
    }
  }
  // One common deformation field, including both sides of each joint.
  float stiffness=1.-.61*smoothstep(.43,.75,arc);
  p.y+=bend*stiffness;
  p.x+=side*across*swell*stiffness;
  p.z+=(1.-across)*swell;
  p.xz=spin(.745+orbit.x)*p.xz;
  p.yz=spin(.393+orbit.y)*p.yz;
  p.xy=spin(.07)*p.xy;
  float k=6./(6.-p.z);
  vec2 xy=(p.xy*k+vec2(-.08,.13))*.79;
  float scale=(1.-.12*turn-.27*tilt)*(1.-.105*scatter);
  p.xy=xy*scale;
  float power=part==0.?.56:1.;
  light=(part==2.?vec3(1.,.32,.052):mix(vec3(.4,.55,.72),vec3(.96,.97,1.),luminance))*pow(luminance,1.3)*power;
  vec3 ice=vec3(.045,.65,1.), gold=vec3(1.,.29,.033);
  vec3 flare=music>0.?pigment:gold;
  light+=ice*(energy*(.47+.53*lens)+.035*scatter)+flare*(.052*e.y+crest)+mix(ice,flare,warm)*thread;
  return light;
}`
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec2 data;
uniform vec4 band, weave;
uniform vec3 pigment;
uniform vec2 orbit;
uniform float music, size, mode, scatter;
uniform highp sampler2D response;
vec4 energyAt(float d){
  int i=int(clamp(d,0.,1.)*float(textureSize(response,0).x-1)+.5);
  return texelFetch(response,ivec2(i,0),0);
}
uniform bool depthOnly;
out vec3 light;
mat2 spin(float a){float c=cos(a), s=sin(a);return mat2(c,s,-s,c);}
#ifndef CUFFIE
${optics}
#endif
void main(){
  float rnd=fract(float(gl_VertexID)*.618034);
  float luminance=data.x/255.;
  vec3 p;
  float diameter;
  float turn=smoothstep(.0,1.3,1.-cos(orbit.x));
  float tilt=smoothstep(.0,1.,abs(orbit.y));
#ifdef CUFFIE
  p=(position-32768.)/200.;
  float part=mod(data.y,16.), warm=floor(data.y/16.)/15.;
  float side=part<8.?1.:-1.;
  float intensity=-log(max(1.-luminance,.007));
  // RVP parts 2 and 8 are the two ear cushions. Both headband layers stay rigid.
  if((part==2. || part==8.) && music>0.) {
    vec2 local=spin(.22)*vec2(side*p.x-77.,p.y+52.);
    vec2 polar=vec2(local.y/1.1,p.z);
    float across=(local.x+9.)/13.;
    float flex=(1.-smoothstep(-10.,3.,local.x))*smoothstep(20.,31.,length(polar));
    float u=atan(polar.y,polar.x);
    float v=across*weave.z;
    vec2 n=polar/max(.01,length(polar));
    // Let each attack travel from the top of the cushion down both sides.
    // Three delayed samples soften the return without accumulating frame history.
    float d=.055+.26*(1.-n.x)+.035*across;
    float stepD=round(.08*float(textureSize(response,0).x-1))/float(textureSize(response,0).x-1);
    vec4 e=.4*energyAt(d)+.4*energyAt(d+stepD)+.2*energyAt(d+2.*stepD);
    float phase=music*weave.y+side*.26;
    float a=weave.x*u+v-phase+weave.w*sin(2.*u-v+.36*phase);
    float fold=sin(a);
    if(mode==1.)fold*=1.33-.33*fold*fold;
    float detail=sin(2.*a-v+(mode==2.?2.6*phase:.36*phase));
    float pressure=.42*band.x+.74*e.y+.19*e.w;
    float wave=fold*pressure+.24*detail*(e.w+.22*e.z);
    if(mode==0.)wave+=.19*e.y*sin(a-.68*phase);
    else if(mode==1.)wave+=.23*e.x*cos(2.*a);
    else if(mode==2.)wave+=.24*e.z*sin(3.*u+phase);
    else wave=.84*wave+.33*e.w*sin(u-.58*phase);
    float offset=flex*(7.8*wave+4.8*e.x);
    float twist=flex*(4.4*cos(a)*pressure+1.6*wave+2.1*e.x);
    p.xy+=spin(-.22)*vec2(-twist,1.1*n.x*offset)*vec2(side,1.);
    p.z+=n.y*offset;
    intensity*=1.+flex*(.64*max(0.,wave)+.57*e.y+.18*e.z);
  }
  p.y-=12.;
  p.xz=spin(.767945+orbit.x)*p.xz;
  p.yz=spin(-.20944+orbit.y)*p.yz;
  p.xy=spin(-.401426)*p.xy;
  float scale=490./(490.-p.z);
  vec2 xy=(p.xy*scale-vec2(-5.768,-14.503))*.00632;
  gl_Position=vec4(xy*(1.-.15*turn-.12*tilt),-p.z/260.+(depthOnly?.010:0.),1.);
  diameter=(1.65+1.16*rnd*rnd)*size*(.84+.16*scale);
  light=(1.-exp(-intensity*mix(pigment,vec3(1.,.88,.75),warm*.61)));
#else
  p=position/32767.5-1.;
  float part=data.y;
  light=deformLens(p,part,luminance,orbit,scatter,turn,tilt);
  gl_Position=vec4(p.xy*vec2(1.,1.52),-p.z*.37+(depthOnly?.010:0.),1.);
  diameter=(1.7+rnd*1.15)*size;
#endif
  gl_PointSize=depthOnly?max(3.,4.7*size):max(1.45,diameter);
}`
export function compile(gl: WebGL2RenderingContext, objects: (() => void)[], v: string, f: string) {
  const p = gl.createProgram()!
  objects.push(() => gl.deleteProgram(p))
  for (const [type, src] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ] as const) {
    const sh = gl.createShader(type)!
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh)!)
    gl.attachShader(p, sh)
    gl.deleteShader(sh)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)!)
  return p
}

export const fragment = `#version 300 es
precision highp float;
in vec3 light;
out vec4 outColor;
void main(){
 vec2 d=gl_PointCoord*2.-1.;
 float r=dot(d,d);
 if(r>1.)discard;
 outColor=vec4(light*min(1.,(1.-r)*1.25),1.);
}`
export const screen = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`
export const composite = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D field;
uniform float motion;
out vec4 outColor;
void main(){
 // Short shutter sweep using the existing bloom pyramid. At rest use
 // the original texels, with no history buffer or trailing ghost frame.
 float lod=motion*1.35;
 vec3 light=textureLod(field,uv,lod).rgb;
 if(motion>.015){
   vec2 sweep=vec2(.0007,.0028)*motion;
   light=.5*light+.25*(textureLod(field,uv+sweep,lod).rgb+textureLod(field,uv-sweep,lod).rgb);
 }
 vec3 glow=textureLod(field,uv,2.4).rgb*.42+textureLod(field,uv,4.).rgb*.35+textureLod(field,uv,5.8).rgb*.42;
 float mask=smoothstep(0.,.046,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 vec3 rgb=(light+glow)*mask; outColor=vec4(rgb,max(rgb.r,max(rgb.g,rgb.b)));
}`

export function createScene(gl: WebGL2RenderingContext, model: Model, bytes: ArrayBuffer, initial = bytes.byteLength) {
  const objects: (() => void)[] = []
  const program = (v: string, f: string) => compile(gl, objects, v, f)
  const phones = model === 'cuffie'
  const p = program(
    phones ? vertex.replace('precision highp float;', '#define CUFFIE\nprecision highp float;') : vertex,
    fragment,
  )
  const bloom = program(screen, composite)
  const motion = gl.getUniformLocation(bloom, 'motion')
  const points = gl.createBuffer(),
    vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, points)
  gl.bufferData(gl.ARRAY_BUFFER, bytes.byteLength, gl.STATIC_DRAW)
  let uploaded = 0
  function upload(end: number) {
    gl.bindBuffer(gl.ARRAY_BUFFER, points)
    gl.bufferSubData(gl.ARRAY_BUFFER, uploaded, new Uint8Array(bytes, uploaded, end - uploaded))
    uploaded = end
  }
  upload(initial)
  gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 8, 0)
  gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, 8, 6)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  gl.bindVertexArray(null)
  const buffer = gl.createFramebuffer(),
    color = gl.createTexture(),
    depth = gl.createRenderbuffer()
  gl.bindTexture(gl.TEXTURE_2D, color)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  for (const edge of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, edge, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  const u = Object.fromEntries(
    ['mode', 'response', 'orbit', 'size', 'band', 'music', 'pigment', 'depthOnly', 'weave', 'scatter'].map(
      (k) => [k, gl.getUniformLocation(p, k)],
    ),
  )
  const resonance = makeResonance()
  const response = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, response)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, resolution, 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  let width = 0
  function draw(yaw: number, pitch: number, mode: number, signal: Pulse, scatter = 0, blur = 0, count = uploaded / 8) {
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    gl.viewport(0, 0, w, h)
    gl.bindTexture(gl.TEXTURE_2D, color)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    if (width !== w) {
      width = w
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h)
    }
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(p)
    gl.bindVertexArray(vao)
    gl.bindTexture(gl.TEXTURE_2D, response)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, resolution, 1, gl.RGBA, gl.FLOAT, resonance(model, mode, signal))
    gl.uniform1i(u.response, 0)
    gl.uniform1f(u.mode, mode)
    gl.uniform1f(u.music, signal.clock)
    gl.uniform2f(u.orbit, yaw, pitch)
    gl.uniform1f(u.size, (w / 1050) * Math.pow(bytes.byteLength / (8 * count), 0.39))
    gl.uniform1f(u.scatter, scatter)
    gl.uniform4fv(u.weave, weaves[mode])
    gl.uniform3fv(u.pigment, tones[mode].core)
    gl.uniform4f(u.band, signal.bass, signal.mid, signal.high, signal.attack)
    gl.enable(gl.DEPTH_TEST)
    gl.uniform1i(u.depthOnly, 1)
    gl.colorMask(false, false, false, false)
    gl.drawArrays(gl.POINTS, 0, count)
    gl.depthMask(false)
    gl.colorMask(true, true, true, true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
    gl.uniform1i(u.depthOnly, 0)
    gl.drawArrays(gl.POINTS, 0, count)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, color)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.useProgram(bloom)
    gl.uniform1f(motion, blur)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return {
    draw,
    upload,
    dispose() {
      objects.forEach((f) => f())
      gl.deleteBuffer(points)
      gl.deleteTexture(color)
      gl.deleteTexture(response)
      gl.deleteRenderbuffer(depth)
      gl.deleteVertexArray(vao)
      gl.deleteFramebuffer(buffer)
    },
  }
}
