layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
out vec3 world;
out vec3 rgb;
out vec3 n;
out float depth;
void main(){
  vec3 p=position;
  n=normal; rgb=color;
  if(kind==4) {
    float i=float(gl_InstanceID);
    float t=time*.083+hash(vec2(i,33.));
    vec3 center=vec3(hash(vec2(2.,i))*31.-15.+sin(t*13.+i)*1.7,
      9.-fract(t)*(12.+6.*sin(i)),hash(vec2(i,17.))*25.-11.+sin(i+6.*t));
    p=(position-vec3(8.25,6.75,6.15))*vec3(.74,.19,.47);
    float a=t*34.+i;
    p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
    p+=center;
  }
  world=p;
  if(pass==1){gl_Position=vec4(lightSpace(p),1.); depth=0.;return;}
  if(pass==2) p.y=2.*poolY-p.y;
  vec3 delta=p-eye;
  depth=dot(axisZ,delta);
  vec2 sensor=vec2(dot(axisX,delta),dot(axisY,delta))/tanF+shift*depth;
  const float a=.05,b=240.;
  gl_Position=vec4(sensor,((b+a)*depth-2.*b*a)/(b-a),depth);
}
