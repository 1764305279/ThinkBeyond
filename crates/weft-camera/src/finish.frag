in vec2 uv;
uniform sampler2D sceneTex, nearTex, farTex;
out vec4 display;
void main(){
  vec4 center=texture(sceneTex,uv), bg=texture(farTex,uv), fg=texture(nearTex,uv);
  float k=coc(uv,center.a);
  vec3 color=mix(center.rgb,bg.rgb,smoothstep(.55,2.8,k));
  color=mix(color,fg.rgb,smoothstep(.025,.92,fg.a));
  vec3 halo=vec3(0.);
  float ao=0.;
  vec2 dir=vec2(1.,0.);
  for(int i=0;i<12;i++){
    dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    vec4 t=texture(sceneTex,uv+dir*(1.6+float(i)*1.56)/res);
    halo+=max(t.rgb-2.,0.)/(6.+float(i));
    float diff=center.a-t.a;
    ao+=smoothstep(.07,.38,diff)*(1.-smoothstep(.4,1.4,diff));
  }
  color=(color*(1.-.045*ao)+halo*.35)*exp2(u[6].y);
  color*=1.-.36*dot(uv-.5,uv-.5);
  // Luminance-preserving shoulder before sRGB display conversion.
  vec3 x=max(color-.012,0.);
  vec3 mapped=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
  mapped=pow(clamp(mapped,0.,1.),vec3(1./2.2));
  if(u[6].z>.5) {
    float denom=dot(localRay(uv),plane);
    float z=focus/max(.0001,denom);
    vec3 p=localRay(uv)*z;
    vec2 m=p.xy;
    vec2 line=abs(fract(m-.5)-.5)/max(fwidth(m),vec2(.001));
    float grid=1.-smoothstep(.25,1.2,min(line.x,line.y));
    float sep=separation(uv,center.a);
    float onPlane=1.-smoothstep(.025,.14,abs(sep)/length(plane));
    if(denom>0. && z<center.a && z<230.) mapped=mix(mapped,vec3(.08,.81,1.),.105+.36*grid);
    if(center.a<220.) mapped=mix(mapped,vec3(.36,1.,.54),onPlane*.86);
  }
  display=vec4(mapped+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}
