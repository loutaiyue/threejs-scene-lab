import * as THREE from 'three'

export default class Snowfall
{
    constructor(pixelRatio)
    {
        const count = 460
        const positions = new Float32Array(count * 3)
        const phases = new Float32Array(count)
        let seed = 205
        const random = () =>
        {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
            return seed / 4294967296
        }
        for(let i = 0; i < count; i++)
        {
            const angle = random() * Math.PI * 2
            const radius = Math.sqrt(random())
            positions.set([Math.cos(angle) * 7.65 * radius, random() * 9, Math.sin(angle) * 6.3 * radius + 0.35], i * 3)
            phases[i] = random()
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1))
        this.material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false,
            uniforms: {
                uTime: { value: 0 }, uPixelRatio: { value: pixelRatio }, uOpacity: { value: 1 }
            },
            vertexShader: `
                uniform float uTime;
                uniform float uPixelRatio;
                uniform float uOpacity;
                attribute float phase;
                varying float vAlpha;
                void main() {
                    vec3 p = position;
                    p.y = mod(p.y - uTime * mix(0.34, 0.92, phase), 9.0);
                    p.x += 0.43 * sin(p.y * 0.79 + phase * 12.0);
                    p.z += 0.38 * cos(p.y * 0.55 + phase * 9.0);
                    // Snow fades above the sloping glass instead of falling inside.
                    float ground = 0.12;
                    if (abs(p.x) < 3.67 && abs(p.z) < 2.91) {
                        ground = mix(4.6, 3.15, abs(p.x) / 3.6);
                    }
                    vAlpha = smoothstep(ground, ground + 0.5, p.y) * (1.0 - smoothstep(7.5, 9.0, p.y));
                    vec4 view = modelViewMatrix * vec4(p, 1.0);
                    gl_Position = projectionMatrix * view;
                    gl_PointSize = clamp(mix(0.95, 2.75, phase) * 29.0 / max(1.0, -view.z), 0.8, 4.3) * uPixelRatio;
                    vAlpha *= mix(0.18, 0.83, phase) * uOpacity;
                }
            `,
            fragmentShader: `
                varying float vAlpha;
                void main() {
                    float edge = 1.0 - smoothstep(0.13, 0.5, length(gl_PointCoord - 0.5));
                    if (edge * vAlpha < 0.012) discard;
                    gl_FragColor = vec4(0.71, 0.85, 0.94, edge * vAlpha);
                    #include <encodings_fragment>
                }
            `
        })
        this.group = new THREE.Points(geometry, this.material)
        this.group.name = 'falling-snow'
        this.group.frustumCulled = false
        this.group.renderOrder = 7
    }

    resize(pixelRatio)
    {
        this.material.uniforms.uPixelRatio.value = pixelRatio
    }

    update(delta, reducedMotion)
    {
        this.material.uniforms.uOpacity.value = reducedMotion ? 0.42 : 1
        if(!reducedMotion) this.material.uniforms.uTime.value += delta
    }
}
