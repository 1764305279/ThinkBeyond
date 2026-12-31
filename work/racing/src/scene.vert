#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 color;
uniform vec4 eye, lens, pose;
uniform vec3 center;
out vec3 normal, albedo, ray;
out vec2 ndc;
mat2 rot(float a) {
    return mat2(cos(a),sin(a),-sin(a),cos(a));
}
void main() {
    vec3 pos = p;
    normal = n;
    albedo = color;
    if (pose.z < -0.5) {
        ndc = vec2(gl_VertexID==1 ? 3.0 : -1.0, gl_VertexID==2 ? 3.0 : -1.0);
        ray = vec3(ndc.x*lens.z, ndc.y, -lens.y);
        ray.yz = rot(lens.x)*ray.yz;
        ray.xz = rot(-eye.w)*ray.xz;
        gl_Position = vec4(ndc,0.999999,1.);
        return;
    }
    if (pose.z>0.5) {
        if (pose.z>1.5) {
            pos.x += pos.y*.22;
            pos.y = 0.044;
        } else {
            pos.xy = rot(-pose.w*0.044)*pos.xy;
            normal.xy = rot(-pose.w*0.044)*normal.xy;
        }
        pos.yz = rot(pose.y)*pos.yz;
        pos.xz = rot(-pose.x)*pos.xz;
        normal.yz = rot(pose.y)*normal.yz;
        normal.xz = rot(-pose.x)*normal.xz;
    }
    ray = pos + center - eye.xyz;
    vec3 q = ray;
    q.xz = rot(eye.w)*q.xz;
    q.yz = rot(-lens.x)*q.yz;
    gl_Position = vec4(q.xy * vec2(lens.y/lens.z,lens.y), -1.00072*q.z-.36013,-q.z);
    ndc = vec2(0.);
}
