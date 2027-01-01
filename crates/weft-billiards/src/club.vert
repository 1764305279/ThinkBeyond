#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform vec4 camera[4];
uniform vec4 rotation;
uniform vec3 offset;
out vec3 world, n, pigment, local;
vec3 rotate(vec3 v) {
    return v + 2.0 * cross(rotation.xyz, cross(rotation.xyz, v) + rotation.w * v);
}
void main() {
    world = rotate(position) + offset;
    local = normal;
    n = rotate(normal);
    pigment = color;
    vec3 d = world - camera[0].xyz;
    float z = dot(d, camera[3].xyz);
    gl_Position = vec4(dot(d,camera[1].xyz)*camera[1].w,
                       dot(d,camera[2].xyz)*camera[2].w + camera[0].w * z,
                       1.001*z - 0.024, z);
}
