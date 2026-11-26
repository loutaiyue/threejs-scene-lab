uniform float uTime;
uniform float uPuff;
uniform float uTimeFrequency;
uniform vec2 uUvFrequency;
uniform vec3 uColor;

varying vec2 vUv;

#pragma glslify: perlin2d = require('../partials/perlin2d.glsl')

void main()
{
    vec2 uv = vUv * uUvFrequency;
    uv.y -= uTime * uTimeFrequency;

    float borderAlpha = min(vUv.x * 4.0, (1.0 - vUv.x) * 4.0);
    borderAlpha = borderAlpha * (1.0 - vUv.y);

    float perlin = perlin2d(uv);
    perlin *= borderAlpha;
    perlin *= 0.6;
    perlin = clamp(perlin * (1.0 + uPuff * 1.6), 0.0, 1.0);

    vec3 color = mix(uColor, vec3(1.0, 0.91, 0.8), uPuff * 0.35);
    gl_FragColor = vec4(color, perlin);
}
