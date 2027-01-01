#version 300 es
precision highp float;
precision highp int;

in vec3 world, n, pigment, local;
uniform vec4 camera[4], guide[4];
uniform vec2 points[16];
uniform int slot, id;
out vec4 fragment;

const float radius = 0.028575;
const vec3 ivory = vec3(1.0, 0.966, 0.86);
const vec3 honey = vec3(1.0, 0.656, 0.26);
const vec3 colors[8] = vec3[8](
    vec3(0.006, 0.007, 0.012), vec3(1.00, 0.55, 0.006),
    vec3(0.009, 0.083, 0.71), vec3(0.86, 0.013, 0.019),
    vec3(0.247, 0.026, 0.48), vec3(1.0, 0.159, 0.006),
    vec3(0.008, 0.34, 0.105), vec3(0.308, 0.012, 0.038)
);

float grain(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.11369, 0.13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z) - 0.5;
}

float segment(vec2 p, vec2 a, vec2 b) {
    vec2 d = b - a;
    return length(p - a - d * clamp(dot(p-a,d) / max(dot(d,d), 1e-8), 0.0, 1.0));
}

// Stroked numerals, in a local square with the baseline at -1.
float digit(vec2 p, int i) {
    if (i == 0) return abs(length(vec2(p.x, max(abs(p.y)-0.34, 0.0))) - 0.55);
    if (i == 1) return min(segment(p, vec2(0.09,-0.89), vec2(0.09,0.89)),
                           segment(p, vec2(-0.37,0.56), vec2(0.09,0.89)));
    if (i == 2) {
        float arc = abs(length(p-vec2(0.0,0.37))-0.52);
        return min(max(arc, max(-p.y,p.y < 0.37 ? -p.x : -1.0)),
                   min(segment(p,vec2(0.415,0.06),vec2(-0.55,-0.89)),
                       segment(p,vec2(-0.55,-0.89),vec2(0.55,-0.89))));
    }
    if (i == 3) return max(-0.32-p.x, abs(length(vec2(p.x,abs(p.y)-0.445))-0.445));
    if (i == 4) return min(segment(p,vec2(0.27,0.89),vec2(0.27,-0.89)),
                        min(segment(p,vec2(0.23,0.89),vec2(-0.62,-0.33)),
                            segment(p,vec2(-0.62,-0.33),vec2(0.6,-0.33))));
    if (i == 5) {
        float arc = abs(length(p-vec2(0.0,-0.36))-0.53);
        return min(max(arc,min(-p.x-0.32,p.y+0.55)),
                   min(segment(p,vec2(-0.42,0.89),vec2(-0.49,0.06)),
                       segment(p,vec2(-0.42,0.89),vec2(0.49,0.89))));
    }
    if (i == 7) return min(segment(p,vec2(-0.52,0.89),vec2(0.52,0.89)),
                           segment(p,vec2(-0.31,-0.89),vec2(0.52,0.89)));
    if (i == 8) return abs(length(vec2(p.x,abs(p.y)-0.445))-0.445);
    if (i == 9) p = -p;
    return min(abs(length(p-vec2(0.0,-0.36))-0.53),
               segment(p,vec2(-0.46,-0.096),vec2(0.19,0.89)));
}

vec3 enamel(vec2 face) {
    vec3 m = normalize(local);
    if (id == 0) {
        // Six small training dots make rotation visible on the cue ball.
        float dist = 1.0 - max(max(abs(m.x),abs(m.y)),abs(m.z));
        return mix(vec3(0.64,0.028,0.01), ivory, smoothstep(0.0007,0.0025,dist));
    }
    vec3 base = colors[id % 8];
    bool top = camera[3].w > 0.5 && guide[3].x > 0.5;
    float band = top ? face.y : m.y;
    float edge = max(fwidth(band)*0.5,0.002);
    if (id > 8) base = mix(base,ivory,smoothstep(0.53-edge,0.53+edge,abs(band)));

    // Roll the opposing badges with the ball. The tactical view keeps the
    // number facing the player so even a ball resting on its badge is legible.
    vec2 uv = top ? face / 0.515 : vec2(m.x * sign(m.z),m.y) / 0.397;
    float d = length(uv);
    float aa = clamp(0.5*max(fwidth(uv.x),fwidth(uv.y)),0.005,0.28);
    if (d > 1.0+aa) return base;
    vec2 p = uv * 1.52;
    float ink;
    if (id < 10) {
        ink = digit(p,id);
    } else {
        p.x *= 1.14;
        ink = min(digit(p+vec2(0.71,0.0),1),digit(p-vec2(0.44,0.0),id-10));
    }
    if (id == 6 || id == 9) ink = min(ink,length(p-vec2(0.71,-0.8)));
    vec3 badge = mix(vec3(0.003),ivory,smoothstep(0.16-aa*1.5,0.16+aa*1.5,ink));
    return mix(badge,base,smoothstep(1.0-aa,1.0+aa,d));
}

vec3 ball(vec3 normal, vec3 view) {
    vec3 light = normalize(vec3(-0.38,1.0,0.33)-world*vec3(0.35,0.0,0.14));
    vec3 reflected = reflect(-view,normal);
    float rim = pow(1.0-clamp(dot(normal,view),0.0,1.0),4.0);
    float t = normal.y;
    vec3 fill = mix(vec3(0.11,0.31,0.26),vec3(0.56,0.56,0.6),smoothstep(-0.48,0.4,t));
    vec3 right = normalize(cross(camera[2].xyz,view));
    vec2 face = vec2(dot(normal,right),dot(normal,cross(view,right)));
    vec3 c = enamel(face)*(fill + 0.6*ivory*max(dot(normal,light),0.0));
    c += mix(vec3(0.015,0.24,0.2),vec3(0.35,0.36,0.38),
             smoothstep(-0.3,0.2,reflected.y)) * (0.058 + 0.53*rim);
    // Reflected rectangular lights and a strip of warm light along the room.
    vec2 panel = reflected.xz + world.xz*vec2(0.34,0.2);
    vec2 delta = abs(vec2(abs(panel.x)-0.35,panel.y));
    float highlight = max(delta.x*7.6,delta.y*2.65);
    float gloss = (camera[3].w > 0.5 && guide[3].x > 0.5 && id != 0)
        ? smoothstep(0.4,0.72,length(face)) : 1.0;
    c += gloss*ivory*(1.0-smoothstep(0.75,1.28,highlight))*smoothstep(0.4,0.7,reflected.y);
    c += 0.17*honey*max(0.0,1.0-abs(reflected.y-0.19)*14.0);
    c += gloss*0.42*pow(max(0.0,dot(reflected,light)),34.0);
    return c*smoothstep(-1.1,-0.45,t);
}

float stroke(float distanceToLine, float halfWidth) {
    float aa = max(0.0001,0.59*fwidth(distanceToLine));
    float width = max(halfWidth,aa);
    return 1.0-smoothstep(width-aa,width+aa,distanceToLine);
}

vec3 paths(vec2 p, vec3 cloth) {
    vec2 a = guide[0].xy, b = guide[0].zw;
    vec3 mark = guide[3].y < 0.0 ? vec3(1.0,0.095,0.04) : honey;
    float circle = length(p-b);
    float mainLine = segment(p,a,b);
    float dotted = abs(fract(dot(p-a,guide[3].zw)/0.045)-0.5);
    float gap = smoothstep(0.31,0.42,dotted);
    float ray = stroke(mainLine,0.00115)*(1.0-0.48*gap);
    ray *= smoothstep(radius,radius*1.13,circle);
    cloth = mix(cloth,ivory,0.78*ray);
    float outgoing = segment(p,b,guide[1].zw);
    cloth = mix(cloth,vec3(0.42,1.0,0.94),
                0.78*stroke(outgoing,0.0014)*smoothstep(radius,radius*1.13,circle));
    if (guide[3].y != 0.0) {
        float path = segment(p,guide[2].xy,guide[2].zw);
        cloth = mix(cloth,mark,0.91*stroke(path,0.0017));
    }
    cloth = mix(cloth,ivory,0.12*(1.0-smoothstep(0.0,radius,circle)));
    return mix(cloth,mark,0.97*stroke(abs(circle-radius),0.0019));
}

vec3 felt() {
    vec2 p = world.xz;
    vec2 rail = vec2(0.635,1.27)-abs(p);
    float cushion = min(rail.x,rail.y);
    float field = 0.46 + 0.72*exp(-2.1*p.x*p.x-0.5*p.y*p.y);
    field *= 0.66 + 0.34*smoothstep(0.0,0.067,cushion);
    float closest = 1.0;
    for (int i=0; i<16; i++) {
        vec2 d = p-points[i];
        closest = min(dot(d,d),closest);
    }
    float shadow = 1.0-0.67*exp(-closest*1760.0)-0.28*exp(-closest*310.0);
    if (guide[3].x > 0.5) {
        vec2 delta = p-guide[0].xy;
        float back = -dot(delta,guide[3].zw);
        float side = dot(delta,vec2(guide[3].w,-guide[3].z));
        float blur = 0.013+0.048*max(0.0,back);
        shadow *= 1.0-0.28*smoothstep(0.06,0.11,back)*
            (1.0-smoothstep(0.0,blur,abs(side)))*(1.0-smoothstep(0.22,1.4,back));
    }
    float fiber = grain(gl_FragCoord.xy) * 0.095 + grain(floor(p*950.0)) * 0.055;
    vec3 c = pigment*field*(1.0+fiber)*shadow;
    if (guide[3].x > 0.5) c = paths(p,c);
    return c;
}

vec3 room(vec3 normal) {
    vec2 side = abs(world.xz);
    float dx = (side.x > 3.08 ? side.y : side.x)-1.35;
    float dy = max(abs(world.y-0.27)-0.26,0.0);
    float d = dx*dx+dy*dy;
    vec3 c = pigment*(0.46+0.17*normal.y);
    c += vec3(1.0,0.46,0.085)*(0.4*exp(-d*65.0)+0.087*exp(-d*6.0));
    if (pigment.r > 0.92) c += pigment*1.72;
    return c;
}

vec3 joinery(vec3 normal, vec3 view) {
    vec3 light = normalize(vec3(-0.18,1.24,0.0)-world*vec3(0.72,0.0,0.34));
    float diffuse = max(0.0,dot(normal,light));
    vec3 c = pigment*(0.49 + diffuse*0.70);
    float shine = max(0.0,dot(normal,normalize(light+view)));
    if (slot == 4) {
        c += vec3(0.36)*pow(shine,42.0);
    } else if (pigment.g > pigment.r) {
        c *= 1.0 + 0.1*grain(gl_FragCoord.xy);
    } else {
        float brass = smoothstep(0.34,0.52,pigment.r);
        c += mix(vec3(0.10),honey*0.69,brass)*pow(shine,22.0);
        c += 0.07*honey*brass;
    }
    return c;
}

void main() {
    vec3 normal = normalize(n);
    vec3 view = normalize(camera[0].xyz-world);
    vec3 rgb;
    if (slot == 5) rgb = ball(normal,view);
    else if (slot == 3) rgb = felt();
    else if (slot == 1) rgb = room(normal);
    else if (slot == 0) rgb = pigment*0.62;
    else rgb = joinery(normal,view);
    rgb = clamp(rgb,0.0,1.0);
    fragment = vec4(mix(12.92*rgb,1.055*pow(rgb,vec3(1.0/2.4))-0.055,
                        step(vec3(0.0031308),rgb)),1.0);
}
