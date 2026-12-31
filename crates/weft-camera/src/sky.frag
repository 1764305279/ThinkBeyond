in vec2 uv;
out vec4 hdr;
void main() {
  vec3 d=normalize(worldRay(uv));
  if(pass==2) d.y=-d.y;
  float elevation=smoothstep(-.89,.31,d.y);
  vec3 sky=mix(vec3(1.28,.78,.67),vec3(.19,.64,1.24),elevation);
  vec3 nocturne=mix(vec3(.21,.105,.29),vec3(.012,.026,.104),elevation);
  vec2 q=d.xz/(.15+abs(d.y+.13))*2.2;
  q.x+=time*.009;
  float a=noise(q)*.53+noise(2.1*q)*.26+noise(5.2*q)*.15+noise(12.*q)*.06;
  float clouds=smoothstep(.42,.72,a)*(.85-.24*elevation);
  sky=mix(sky,mix(vec3(1.55,1.4,1.32),vec3(1.9,1.86,1.85),elevation),clouds);
  nocturne+=vec3(.13,.106,.23)*clouds;
  vec2 s=d.xy/(.5+abs(d.z))*350.;
  float k=hash(floor(s));
  float star=smoothstep(.982,1.,k)*(1.-smoothstep(.04,.32,length(fract(s)-.5)));
  nocturne+=star*(1.3+.5*sin(time+52.*k));
  float disk=distance(d,normalize(vec3(-.8,-.145,-.37)));
  vec3 radiance=mix(sky,nocturne,night)+mix(vec3(2.6,1.9,1.),vec3(1.3,1.6,2.),night)*
    ((1.-smoothstep(.041,.042,disk))+.26*exp(-disk*10.));
  hdr=vec4(radiance,230.);
}
