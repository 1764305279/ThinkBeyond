#version 300 es
precision highp float;
in vec3 normal, albedo, ray;
in vec2 ndc;
uniform vec4 eye, lens, pose;
uniform vec2 effect;
out vec4 pixel;

float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
    vec2 a=floor(p), b=smoothstep(0.,1.,fract(p));
    return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),b.x),b.y);
}
void main() {
    vec3 dir=normalize(ray);
    bool night=lens.w>1.5;
    bool dusk=lens.w>.5 && !night;
    bool studio=lens.w<-.5;
    vec3 sun=normalize(vec3(-.65,dusk?.16:.52,-.78));
    vec3 horizon=night ? vec3(.48,.27,.66) : dusk ? vec3(1.,.76,.48) : vec3(.83,.963,1.);
    vec3 zenith=night ? vec3(.045,.056,.24) : dusk ? vec3(.45,.32,.69) : vec3(.045,.51,.975);
    if(pose.z<-.5) {
        float h=max(dir.y,0.);
        vec3 sky=mix(horizon,zenith,1.-exp(-h*4.3));
        float glint=max(dot(sun,dir),0.);
        vec2 cloud=dir.xz / (.13+h)*1.6 + vec2(effect.y*.016,0.);
        if(night) {
            sky+=smoothstep(.996,1.,hash(floor(cloud*70.)))*smoothstep(0.,.25,h);
        } else {
            float mist=noise(cloud)+.39*noise(cloud*2.3)+.135*noise(cloud*6.);
            sky=mix(sky,dusk?vec3(1.,.61,.48):vec3(.98,1.,1.),
                    smoothstep(.8,1.04,mist)*smoothstep(0.,.08,h)*.73);
            sky+=vec3(1.,.69,.38)*(pow(glint,22.)*.48+smoothstep(.996,.9967,glint));
        }
        pixel=vec4(sky,1.);
        return;
    }
    if (pose.z>1.5) {
        pixel=vec4(.07,.089,.155,1.);
        return;
    }
    vec3 N=normalize(normal);
    bool car=pose.z>.5;
    float diffuse=max(0.,dot(N,sun));
    vec3 ambient=vec3(.44,.50,.64)+.25*N.y;
    if (car) ambient+=vec3(.085);
    vec3 lit=albedo*(ambient+vec3(1.,.90,.74)*(.82*diffuse));
    if (car) {
        vec3 R=reflect(dir,N);
        float edge=pow(1.-abs(clamp(dot(N,dir),-1.,1.)),3.);
        float shine=pow(max(dot(sun,R),0.),40.);
        float paint=smoothstep(.04,.18,max(albedo.r,max(albedo.g,albedo.b)));
        float stripe=smoothstep(.18,.22,R.y)*(1.-smoothstep(.28,.34,R.y));
        lit+=vec3(.59,.75,1.)*((.04+.27*edge)*max(R.y,0.)+.11*stripe)*(.28+.72*paint);
        lit+=vec3(1.,.96,.83)*shine*(.08+.66*paint);
        lit+=vec3(.24,.49,.9)*edge*.28;
        lit*=1.13;
    } else if(night) {
        lit*=vec3(.56,.55,.85)+vec3(.83)*smoothstep(.21,.8,max(albedo.r,max(albedo.g,albedo.b)));
    } else if(dusk) {
        lit*=vec3(1.16,.90,.86);
    }
    vec3 rgb=pow(max(lit,vec3(0.)),vec3(.4545));
    if(!studio) {
        float d=length(ray);
        rgb=mix(rgb,horizon,smoothstep(26.,430.,d)*.91);
        if (!car) {
            float grain=hash(floor((ray.xz + eye.xz)*17.));
            rgb+=(grain-.5)*.032*(1.-smoothstep(4.,35.,d));
        }
    }
    pixel=vec4(rgb,1.);
}
