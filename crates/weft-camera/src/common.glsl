#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec4 u[9];
#define eye u[0].xyz
#define axisX u[1].xyz
#define axisY u[2].xyz
#define axisZ u[3].xyz
#define tanF vec2(u[0].w,u[1].w)
#define shift vec2(u[2].w,u[3].w)
#define plane u[4].xyz
#define focus u[4].w
#define res u[5].xy
#define time u[5].z
#define night u[5].w
#define radiusLimit u[6].w
#define pass int(u[7].x)
#define kind int(u[7].y)
const float poolY=-.1;
const vec3 sun=vec3(-.5883484,.7844645,.1961161);
vec3 lightSpace(vec3 p) {
  vec3 r=normalize(cross(sun,vec3(0,1,0)));
  return vec3(dot(p,r),dot(p,cross(r,sun)),-dot(p,sun))/21.;
}
vec3 localRay(vec2 st){return vec3((st*2.-1.-shift)*tanF,1.);}
vec3 worldRay(vec2 st){vec3 r=localRay(st);return axisX*r.x+axisY*r.y+axisZ;}
float separation(vec2 st,float depth){return dot(localRay(st),plane)*depth-focus;}
float coc(vec2 st,float depth){
  return clamp(u[6].x*separation(st,depth)/max(depth,.05),-radiusLimit,radiusLimit);
}
float hash(vec2 p) {
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
