in vec2 uv;
uniform sampler2D sceneTex;
layout(location=0) out vec4 farField;
layout(location=1) out vec4 nearField;
void main(){
  vec4 center=texture(sceneTex,uv);
  float c=coc(uv,center.a);
  float radius=max(abs(c),1.);
  // Estimate foreground coverage outside geometry silhouettes before gathering.
  vec2 v=vec2(1.,0.);
  const mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);
  for(int i=0;i<16;i++) {
    v=spin*v;
    float r=radiusLimit*(float(i)+.5)/16.;
    vec2 p=uv+v*r/res;
    float k=-coc(p,texture(sceneTex,p).a);
    if(k>r) radius=max(radius,k);
  }
  vec4 farSum=vec4(center.rgb,1.)*max(.03,1.-smoothstep(0.,3.,abs(c)));
  vec4 nearSum=vec4(0.);
  float cover=0.;
  if(radius>1.) {
    for(int i=0;i<48;i++) {
      v=spin*v;
      float r=radius*sqrt((float(i)+.5)/48.);
      vec2 p=uv+v*r/res;
      vec4 tap=texture(sceneTex,p);
      float k=coc(p,tap.a);
      float wa=smoothstep(r-.8,r+.8,min(k,max(c,0.)))*step(center.a*.94,tap.a);
      float wb=smoothstep(r-.8,r+.8,-k)*smoothstep(.6,2.,-k);
      farSum+=vec4(tap.rgb,1.)*wa;
      nearSum+=vec4(tap.rgb,1.)*wb;
      cover+=wb*radius*radius/max(1.,k*k);
    }
  }
  farField=vec4(farSum.rgb/farSum.w,max(c,0.));
  nearField=vec4(nearSum.rgb/max(nearSum.w,.0001),min(1.,cover/48.));
}
