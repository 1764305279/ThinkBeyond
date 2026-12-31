in vec3 world;
in vec3 n;
in vec3 rgb;
in float depth;
uniform sampler2D shadowMap, mirrorTex, bedTex;
out vec4 hdr;
float visibility(){
  vec3 p=lightSpace(world+n*.018)*.5+.5;
  float a=0.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++)
    a+=step(p.z-.00055,texture(shadowMap,p.xy+vec2(x,y)*.00063).r);
  return a/9.;
}
void main(){
  if(pass==1){hdr=vec4(0.);return;}
  if(pass==2 && world.y<poolY+.002) discard;
  vec3 view=normalize(eye-world);
  float direct=max(dot(sun,n),0.)*visibility();
  vec3 day=vec3(.46,.47,.66)*(.79+.35*n.y)+vec3(1.35,1.14,.84)*direct;
  vec3 moon=vec3(.071,.103,.225)*(.97+.32*n.y)+vec3(.22,.29,.52)*direct;
  float grain=hash(floor(world.xz*10.-n.xz*.45)+floor(world.y*10.-n.y*.45)*27.);
  vec3 lit=rgb*mix(day,moon,night)*(.94+grain*.1);
  float lantern=0.;
  const vec2 lamps[12]=vec2[](vec2(-5.4,4.4),vec2(-.2,4.4),vec2(-5.7,6.9),vec2(.1,6.9),
    vec2(2.7,1.1),vec2(9.8,2.8),vec2(6.2,-2.1),vec2(-9.5,-.4),vec2(-9.1,5.),vec2(2.2,8.8),
    vec2(-4.2,1.8),vec2(-1.4,1.8));
  for(int i=0;i<12;i++) {
    vec3 l=vec3(lamps[i].x,1.64,lamps[i].y)-world;
    lantern+=max(dot(n,l),0.)/(.45+dot(l,l)*dot(l,l));
  }
  lit+=rgb*vec3(2.4,1.04,.28)*lantern*(.12+night);
  if (kind==1) lit=vec3(9.,3.6,.62)*(.42+.6*night+.03*sin(time*3.+world.x));
  if (kind==4) lit=rgb*mix(vec3(1.7),vec3(1.1,.65,1.3),night);
  if (kind==2) {
    float lane=floor(world.x*10.);
    float t=fract(world.y*.24+time*(.75+.45*hash(vec2(lane,0.)))+hash(vec2(lane,1.)));
    float foam=smoothstep(.65,.98,t)+smoothstep(-1.,-.15,world.y)*.55;
    lit=mix(vec3(.035,.54,.95),vec3(1.4,2.,2.2),.22+.66*foam)*mix(vec3(1.),vec3(.24,.42,.68),night);
    lit=mix(lit,mix(vec3(1.4,1.22,1.3),vec3(.12,.14,.35),night),smoothstep(6.,13.,-world.y));
  }
  if (kind==3) {
    vec2 st=gl_FragCoord.xy/res;
    float w=sin(12.*world.z+1.4*time+2.*sin(3.*world.x))+.55*sin(28.*world.z-time*2.);
    vec2 ripple=vec2(.0012*w,.0019*w);
    vec3 reflection=texture(mirrorTex,st+ripple).rgb;
    vec3 bed=texture(bedTex,st+ripple*.7).rgb;
    float fresnel=.39+.54*pow(1.-abs(view.y),3.);
    float gleam=smoothstep(1.35,1.55,w)*smoothstep(.61,.8,noise(4.*world.xz));
    lit=mix(bed*vec3(.36,.85,.95)+vec3(.008,.105,.165)*(1.-night*.8),reflection,fresnel)+gleam*(1.8-night);
  }
  float fog=smoothstep(1.5,12.,-world.y);
  if(kind!=2) lit=mix(lit,mix(vec3(.63,.52,.7),vec3(.18,.085,.32),night),fog*.86);
  hdr=vec4(lit,depth);
}
