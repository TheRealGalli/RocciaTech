import { weaves, optics, compile, composite, fragment, screen, tones, type Pulse } from './material'
import profiles from './vision.json'
import { camera, overscan, shotAt, type Sources, type Pose, type Form } from './flight'
import { lensRelease, makeResonance, resolution } from './resonance'

// Store the original XYZ and material rows once. Both endpoints are
// projected in the same shader, with no CPU readback during a transfer.
const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D first,second,signals;
uniform vec4 rot[2], lens[2], layers[2];
uniform vec3 pigment;
uniform vec4 weave;
uniform vec2 counts;
uniform int stage;
uniform float time, music, shift, dotScale, arrival, mode;
uniform vec2 beat, platter;
uniform vec3 glasses;
mat2 spin(float a){float c=cos(a), s=sin(a);return mat2(c,s,-s,c);}
vec4 energyAt(float d){
 int i=int(clamp(d,0.,1.)*float(textureSize(signals,0).x-1)+.5);
 return texelFetch(signals,ivec2(i,1),0);
}
${optics}
uniform bool depthOnly;
out vec3 light;
const float pi=3.14159265;
vec4 readRow(highp sampler2D tex,int n){
 return texelFetch(tex,ivec2(n%1024,n/1024),0);
}
float loose=0.;
struct Point {vec3 p; vec3 rgb;};
Point pose(highp sampler2D tex,int which,int n){
 int shape=stage+which;
 int i=gl_VertexID,j=2*int(floor(float(i)*(float(n)/max(counts.x,counts.y))));
 vec4 v=readRow(tex,j), props=readRow(tex,j+1);
 vec3 a=v.xyz;
 if(shape==4){
   float turn=smoothstep(.0,1.3,1.-cos(glasses.x)), tilt=smoothstep(.0,1.,abs(glasses.y));
   vec3 tint=deformLens(a,v.w,props.x,glasses.xy,glasses.z,turn,tilt);
   a.xy*=.5;
   return Point(a,tint*1.28);
 }
 int part=int(v.w);
 float path=props.y, layer=props.z;
 vec4 e=texelFetch(signals,ivec2(int(props.w)/4,which),0);
 // A continuous pressure field displaces the matter. Individual strata
 // modulate its reflected light, never spray disconnected points.
 vec4 cfg=layers[which], cam=lens[which],ang=rot[which];
 float d=layer<0.?cfg.x*e.y:layer>0.?cfg.z*e.z:cfg.y*e.x;
 float u=cam.z, az=path;
 if(shape==0) path=.46+.19*sin(az)+.28*a.y+.04*cos(3.*az);
 float at=clamp(path*.5,0.,.999)*float(textureSize(signals,0).x-1);
 int ix=int(at);
 vec4 sound=mix(texelFetch(signals,ivec2(ix,which),0),texelFetch(signals,ivec2(ix+1,which),0),fract(at));
 float bass=cfg.x*sound.y, hit=cfg.y*sound.x, air=cfg.z*sound.z;
 float pulse=.57*bass+hit+.22*air;
 float strength=abs(pulse), L=props.x*(.88+.34*abs(d)+.21*e.w+.91*strength);
 vec3 tint=pigment+vec3(.08,.065,.045);
 if(shape==0){
   // Continuous compression in the gold. Keep the stones seated.
   bool jewel=part==2||part==4;
   float crest=smoothstep(-.43,.5,a.y);
   float wave=sin(3.*az+time*5.+a.y*2.);
   float pressure=.095*pulse+.035*bass;
   a.xz*=1.+pressure+u*(.038*wave+.034*crest);
   a.y+=.083*pulse+.037*crest*air+.048*u*wave;
   float twist=cfg.w*(.14*u*(crest-.36)+.12*pulse);
   twist+=.065*air*sin(weave.x*az-music*weave.y);
   // Carry only the delayed surface grains along two winding paths.
   // Source indices are invariant even when the next shape has more rows.
   float drift=0.;
   if(layer>0. && !jewel){
     float seed=fract(float(j/2)*.618034);
     float lane=seed<.5?-1.:1.;
     float phase=fract(seed*2.);
     float lift=u+(1.-u)*min(.32,.33*abs(d)+.28*strength);
     drift=lift*(.18+.82*smoothstep(.03,.46,phase));
     loose=drift;
     twist+=drift*lane*(.52+.22*phase);
     // Evaluate each orbit at its final longitude. Even at peak release
     // the grain spacing stays continuous through the back of the crown.
     float theta=2.*(az-twist)+lane*1.52+time*4.2+.14*weave.y*music;
     float radius=1.032+.046*cos(theta)+.031*(phase-.5);
     a.xz=mix(a.xz,normalize(a.xz)*radius,drift);
     a.y=mix(a.y,.32*sin(theta)+.112*lane+.047*a.y+.045*(phase-.5),drift);
   }
   a.xz=spin(twist)*a.xz;
   float rim=max(0.,cos(5.*az+2.*a.y+time*8.));
   L*=.78+.68*pow(rim,8.);
   if(jewel){tint=part==4?vec3(1.,.51,.64):vec3(1.,.001,.018);L*=1.53+.67*abs(air);}
   else if(part==1||part==5){tint=mix(vec3(.64,.13,.012),pigment,.13+.09*u);L*=.57;}
   else{
     tint=part==3?vec3(1.,.56,.145):vec3(1.,.31,.036);
     tint=mix(tint,pigment,(part==3?.055:.115)*(.54+u+strength));
   }
   tint=mix(tint,vec3(1.,.51,.115),drift*.76);
   L+=drift*.16;
 }else if(shape==1){
   if(part==2){
     float edge=smoothstep(.259,.35,path)*(1.-smoothstep(.825,.915,path));
     float ring=sin(31.*path-7.*time);
     float flex=edge*(.21*pulse+.07*bass+.021*sound.w*sin(148.*path)+u*(.092*ring+.028*cfg.w));
     a.z+=flex;
     a.xy*=1.+.11*flex;
     L*=1.04+1.5*abs(flex);
   }else tint=mix(vec3(1.,.69,.34),pigment,.29);
   L*=1.33;
 }else if(shape==2){
   // Feet remain attached to the same plaza while the skyline rebounds.
   float floorY=-.22, top=max(0.,a.y-floorY);
   float lift=.062*pulse+.054*u*sin(path*10.-time*6.);
   float level=.19*bass+.18*hit+.12*air;
   a.y+=lift+top*(level+.16*u*(1.-path));
   float split=u*smoothstep(.1,.67,path);
   a.xz*=1.+.18*split;
   a.xz+=cfg.w*(.08*split+.086*pulse*top)*vec2(a.z,-a.x);
   if(part==0)tint=mix(vec3(.27,.44,.74),pigment,.22);
   if(part>=5)tint=mix(vec3(1.,.65,.24),pigment,.31);
   L*=1.18+.8*max(0.,cos((a.y+.22)*13.-music*6.))*strength;
 }else if(shape==3){
   // Pulse through latitudes, lift the route arches but keep both tips
   // coupled to the same radius as their hubs.
   float route=part==3?smoothstep(.72,.96,length(a)):0.;
   float lat=a.y;
   float surge=.146*pulse+.051*bass+.035*air;
   float spacing=u*(.071+.05*cos(lat*10.+time*4.));
   a*=1.+surge+spacing+route*(.111*u+.062*air);
   float twist=cfg.w*(.43*u*lat+.13*pulse);
   a.xz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*a.xz;
   a.y+=.063*u*lat;
   if(part>=2){
     tint=mix(vec3(1.,.47,.085),pigment,.42);
     L*=1.03+2.*pow(max(0.,sin(path*17.+a.x*4.+a.z*2.-time*15.-music*4.)),12.);
   }else{
     tint=mix(vec3(.035,.53,1.),pigment,(part==0?.09:.26)*(.82+strength));
     L*=(part==0?2.45:1.55)*(1.+.4*abs(air));
   }
 }
 if(shape==1) a.xy=mat2(platter.x,platter.y,-platter.y,platter.x)*a.xy;
 a.xz=mat2(ang.x,ang.y,-ang.y,ang.x)*a.xz;
 a.yz=mat2(ang.z,ang.w,-ang.w,ang.z)*a.yz;
 a.xy=mat2(cam.x,cam.y,-cam.y,cam.x)*a.xy*cam.w/(1.-.164*a.z);

 return Point(a,tint*L*(1.+.46*a.z)*(layer>0.?1.+abs(d)*1.2:1.));
}
// A travelling fold between two ordered strips. Every strip retains
// its neighbourhood instead of blending two unordered point samples.
vec3 spine(float f,float v){
 float a=2.*pi*f;
 float phase=5.*shift+.85*music;
 float flute=sin(a*3.+phase), h=v-.5;
 if(stage==0){
   return vec3(.84*(f-.5),
      (.105+.025*beat.x)*sin(a*1.14-1.6*shift)+.046*flute+.135*h*cos(a*1.65+phase),h*sin(a*1.65+phase));
 }
 if(stage==1){
   float radius=.145+.245*v;
   float z=radius*cos(a+1.6*shift);
   return vec3(radius*sin(a+1.6*shift),.39*h+.14*z+(.043+.016*beat.x)*flute,1.8*z);
 }
 if(stage==2){
   float latitude=h*2.85, radius=.346*cos(latitude);
   return vec3(radius*sin(a+2.*shift),.323*sin(latitude)+(.025+.017*beat.x)*flute,radius*cos(a+2.*shift)*2.);
 }
 // The sphere rolls down to the curved horizontal rim of the visor.
 float radius=.39+.052*h;
 return vec3(radius*cos(a),(.115+.126*h)*sin(a)+.082*cos(2.*a)+.022*flute,.62*sin(a));
}
void main(){
 int i=gl_VertexID;
 float n=max(counts.x,counts.y);
 float f=(float(i)+.5)/n;
 float r=fract(float(i)*.618034);
 float coverage=1.;
 Point a;
 if(shift>=1.) a=pose(second,1,int(counts.y));
 else if(shift<=0.) a=pose(first,0,int(counts.x));
 if(shift>0.&&shift<1.){
   float u=smoothstep(.19*f,.81+.19*f,shift);
   float lift=smoothstep(0.,.31,u)*(1.-smoothstep(.69,1.,u));
   float v=1.-abs(mod(f*256.+1.06*r,2.)-1.);
   a.p=spine(f,v);
   float gold=.5+.5*cos(pi*v);
   vec3 amber=vec3(1.,.35,.043), blue=vec3(.042,.52,1.);
   vec3 lo=stage==0?amber:stage==1?pigment:blue;
   vec3 hi=stage==0?pigment:stage==3?vec3(.51,.81,1.):amber;
   float gain=stage==0?.23:stage==3?.26:.64;
   vec3 pathTint=mix(lo,hi,gold)*gain*(.66+.23*gold+.18*beat.y);
   pathTint*=.52+.48*abs(cos(3.14159*v*3.));
   a.rgb=pathTint;
   // The middle of a transfer belongs entirely to the connecting surface.
   if(lift<1.){
     Point start=pose(first,0,int(counts.x));
     Point end=pose(second,1,int(counts.y));
     a.p=mix(mix(start.p,end.p,u),a.p,lift);
     loose*=(1.-lift)*(1.-u);
     a.rgb=mix(mix(start.rgb,end.rgb,u),pathTint,lift);
   }
   // Suppress duplicate samples only at the two ends of the flight.
   vec2 stepSize=counts/n;
   vec2 extra=1.-min(vec2(1.),floor(float(i)*stepSize)-floor(float(i-1)*stepSize));
   coverage=1.-extra.x*(1.-smoothstep(.0,.4,u))-extra.y*smoothstep(.6,1.,u);
 }
 if(arrival>0.){
   float u=smoothstep(0.,1.,arrival);
   float angle=(f-.5)*2.*pi+.15+u*2.;
   float h=a.p.y;
   float radius=.31+.16*h;
   vec3 ring=vec3(radius*sin(angle),.08+.085*sin(angle*2.)+.54*h+.14*cos(angle),radius*2.*cos(angle));
   a.p=mix(a.p,ring,u);
   a.rgb=mix(a.rgb,mix(vec3(.95,.39,.07),pigment,.73)*.44,u);
   coverage*=1.-smoothstep(.42,.995,u);
 }
 gl_Position=vec4(a.p.xy*${2 / overscan},-.36*a.p.z+(depthOnly?.013:0.),1.);
 if(coverage<.012||(depthOnly&&coverage<.55))gl_Position.z=2.;
 float visor=stage==3?smoothstep(.45,1.,shift):0.;
 gl_PointSize=(depthOnly?mix(3.7,4.7,visor):mix(1.45+r*1.05,1.7+r*1.15,visor))*dotScale;
 // Airborne grains cannot punch large occlusion holes into the metal.
 if(depthOnly)gl_PointSize*=1.-.86*smoothstep(.025,.25,loose);
 light=a.rgb*coverage*.76;
}`
export function createFlightGL(gl: WebGL2RenderingContext) {
  const mobile = innerWidth < 761
  const w = (gl.canvas.width = gl.canvas.height = mobile ? 720 : 1100)
  const cleanup: (() => void)[] = []
  const model = compile(gl, cleanup, vertex, fragment)
  const bloom = compile(gl, cleanup, screen, composite)
  const motion = gl.getUniformLocation(bloom, 'motion')
  const uniform = (name: string) => gl.getUniformLocation(model, name)
  const u = Object.fromEntries(
    [
      'first',
      'second',
      'signals',
      'rot',
      'lens',
      'layers',
      'counts',
      'stage',
      'mode',
      'music',
      'time',
      'shift',
      'dotScale',
      'pigment',
      'weave',
      'depthOnly',
      'arrival',
      'beat',
      'platter',
      'glasses',
    ].map((k) => [k, uniform(k)]),
  )
  const texture = (wrap: boolean) => {
    const tex = gl.createTexture()!
    cleanup.push(() => gl.deleteTexture(tex))
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, wrap ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, wrap ? gl.LINEAR : gl.NEAREST)
    return tex
  }
  const color = texture(true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, w, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  const buffer = gl.createFramebuffer(),
    depth = gl.createRenderbuffer()
  cleanup.push(
    () => gl.deleteFramebuffer(buffer),
    () => gl.deleteRenderbuffer(depth),
  )
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, w)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  const fields = texture(false)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, resolution, 2)
  const cache = new Map<Form, WebGLTexture>()
  const resonance = makeResonance()
  const rot = new Float32Array(8),
    lens = new Float32Array(8),
    layers = new Float32Array(8)
  const draw = (sources: Sources, pose: Pose, s: Pulse, mode: number) => {
    const { current, target, p, t, stage } = shotAt(sources, pose)
    if (!current) return false
    const pair = [current, t && target ? target : current]

    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.viewport(0, 0, w, w)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(model)
    for (const [which, source] of pair.entries()) {
      gl.activeTexture(gl.TEXTURE0 + which)
      const { name, rows } = source
      let tex = cache.get(name)
      if (!tex) {
        tex = texture(false)
        const height = Math.ceil(rows.length / 4096)
        const values = rows.length === height * 4096 ? rows : new Float32Array(height * 4096)
        if (values !== rows) values.set(rows)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, height, 0, gl.RGBA, gl.FLOAT, values)
        cache.set(name, tex)
      } else gl.bindTexture(gl.TEXTURE_2D, tex)
      // During a hold only one row of signals and one camera are used.
      if ((t === 0 && which === 1) || (t === 1 && which === 0)) continue
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, fields)
      const strip = resonance(name, mode, s, name !== 'occhiali')
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, which, resolution, 1, gl.RGBA, gl.FLOAT, strip)
      const cam = camera(name, p, s.motion),
        cfg = profiles[name]
      const k = which * 4
      rot[k] = cam.cx
      rot[k + 1] = cam.sx
      rot[k + 2] = cam.cy
      rot[k + 3] = cam.sy
      lens[k] = cam.cr
      lens[k + 1] = cam.sr
      lens[k + 2] = cam.release
      lens[k + 3] = cam.f
      layers[k] = cfg.inner
      layers[k + 1] = cfg.surface
      layers[k + 2] = cfg.trail
      layers[k + 3] = cfg.curl
    }
    const lensPose = pose.optics
    gl.uniform3f(
      u.glasses,
      lensPose?.yaw ?? 0,
      lensPose?.pitch ?? 0,
      lensRelease(mode, s, lensPose?.scatter ?? 0),
    )
    gl.uniform1i(u.first, 0)
    gl.uniform1i(u.second, 1)
    gl.uniform1i(u.signals, 2)
    gl.uniform1i(u.stage, stage)
    gl.uniform4fv(u.rot, rot)
    gl.uniform4fv(u.lens, lens)
    gl.uniform4fv(u.layers, layers)
    gl.uniform2f(u.counts, pair[0].n, pair[1].n)
    gl.uniform4fv(u.weave, weaves[mode])
    gl.uniform3fv(u.pigment, tones[mode].core)
    gl.uniform1f(u.arrival, pose.arrival ?? 0)
    const spin = s.motion?.spin ?? 0
    gl.uniform2f(u.platter, Math.cos(spin), Math.sin(spin))
    gl.uniform2f(u.beat, s.bass, s.high)
    gl.uniform1f(u.shift, t)
    gl.uniform1f(u.time, p)
    gl.uniform1f(u.mode, mode)
    gl.uniform1f(u.music, s.clock)
    gl.uniform1f(u.dotScale, mobile ? 0.85 : 1.03)
    const n = Math.max(pair[0].n, pair[1].n)
    gl.enable(gl.DEPTH_TEST)
    gl.colorMask(false, false, false, false)
    gl.uniform1i(u.depthOnly, 1)
    gl.drawArrays(gl.POINTS, 0, n)
    gl.colorMask(true, true, true, true)
    gl.uniform1i(u.depthOnly, 0)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
    gl.drawArrays(gl.POINTS, 0, n)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, color)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.useProgram(bloom)
    gl.uniform1f(motion, pose.blur ?? 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }
  return {
    draw,
    dispose() {
      cleanup.forEach((fn) => fn())
    },
  }
}
