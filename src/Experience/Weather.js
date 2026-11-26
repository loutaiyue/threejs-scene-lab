import * as THREE from 'three'

const vertexShader = `
    uniform float uTime;
    uniform float uSnow;
    uniform float uPixelRatio;
    attribute vec2 aSeed;
    varying float vFade;
    void main() {
        vec3 p = position;
        float speed = mix(8.0 + aSeed.y * 4.0, 0.65 + aSeed.y * 0.65, uSnow);
        float height = mod(aSeed.x * 14.0 - uTime * speed, 14.0);
        p.y += height - 0.8;
        p.x += mix(-height * 0.09, sin(uTime * 0.35 + aSeed.x * 24.0) * 0.5, uSnow);
        p.z += sin(uTime * 0.2 + aSeed.y * 18.0) * 0.2 * uSnow;
        vFade = smoothstep(-0.8, 0.8, p.y) * (1.0 - smoothstep(10.0, 13.2, p.y));
        vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        gl_PointSize = clamp((2.0 + aSeed.y * 2.0) * uPixelRatio * 35.0 / max(1.0, -viewPosition.z), 1.0, 7.0 * uPixelRatio);
    }
`

export default class Weather
{
    constructor(experience)
    {
        this.experience = experience
        this.group = new THREE.Group()
        this.group.name = 'Weather outside the room'
        this.experience.scene.add(this.group)
        this.weather = 'clear'
        this.elapsed = 0
        this.layers = {}
        this.createLayer('rain', 420, false)
        this.createLayer('snow', 200, true)
    }

    createLayer(id, count, snow)
    {
        const vertices = snow ? 1 : 2
        const positions = new Float32Array(count * vertices * 3)
        const seeds = new Float32Array(count * vertices * 2)
        for(let i = 0; i < count; i++)
        {
            // Keep precipitation beyond the room's corners, even when orbiting.
            const angle = Math.random() * Math.PI * 2
            const radius = 8.5 + Math.random() * 5.5
            const phase = Math.random()
            const speed = Math.random()
            for(let end = 0; end < vertices; end++)
            {
                const index = i * vertices + end
                positions.set([Math.cos(angle) * radius, -end * 0.38, Math.sin(angle) * radius], index * 3)
                seeds.set([phase, speed], index * 2)
            }
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2))
        const material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 }, uSnow: { value: snow ? 1 : 0 },
                uPixelRatio: { value: this.experience.config.pixelRatio },
                uOpacity: { value: 0 }
            },
            vertexShader,
            fragmentShader: snow ? `
                uniform float uOpacity;
                varying float vFade;
                void main() {
                    float d = length(gl_PointCoord - 0.5) * 2.0;
                    float alpha = (1.0 - smoothstep(0.25, 1.0, d)) * uOpacity * vFade;
                    gl_FragColor = vec4(0.84, 0.91, 1.0, alpha * 0.85);
                }
            ` : `
                uniform float uOpacity;
                varying float vFade;
                void main() { gl_FragColor = vec4(0.56, 0.71, 0.86, uOpacity * vFade * 0.4); }
            `,
            transparent: true,
            depthWrite: false
        })
        const mesh = snow ? new THREE.Points(geometry, material) : new THREE.LineSegments(geometry, material)
        // The shader moves particles beyond their original geometry bounds.
        mesh.frustumCulled = false
        mesh.visible = false
        this.group.add(mesh)
        this.layers[id] = { mesh, opacity: 0 }
    }

    setWeather(weather)
    {
        if(['clear', 'rain', 'snow'].includes(weather)) this.weather = weather
    }

    update(delta, reducedMotion, hidden)
    {
        this.group.visible = !hidden
        if(hidden) return
        if(!reducedMotion) this.elapsed += delta
        for(const [id, layer] of Object.entries(this.layers))
        {
            const target = this.weather === id ? 1 : 0
            layer.opacity = reducedMotion ? target : THREE.MathUtils.lerp(layer.opacity, target, 1 - Math.exp(-delta * 3.5))
            layer.mesh.visible = layer.opacity > 0.005
            layer.mesh.material.uniforms.uOpacity.value = layer.opacity
            layer.mesh.material.uniforms.uTime.value = this.elapsed
            layer.mesh.material.uniforms.uPixelRatio.value = this.experience.config.pixelRatio
        }
    }

    destroy()
    {
        for(const { mesh } of Object.values(this.layers))
        {
            mesh.geometry.dispose()
            mesh.material.dispose()
        }
        this.experience.scene.remove(this.group)
    }
}
