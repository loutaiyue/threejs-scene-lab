import * as THREE from 'three'

export default class Fireflies
{
    constructor(experience)
    {
        this.experience = experience
        this.unlocked = false
        this.enabled = false
        this.elapsed = 0
        this.opacity = 0
        this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.button = document.querySelector('[data-reward]')
        this.announcement = document.querySelector('[data-reward-status]')
        this.onClick = () => this.toggle()
        this.button.addEventListener('click', this.onClick)

        const positions = new Float32Array(42 * 3)
        const phases = new Float32Array(42)
        for(let i = 0; i < phases.length; i++)
        {
            const angle = Math.random() * Math.PI * 2
            const radius = 3.5 + Math.random() * 4.5
            positions.set([Math.cos(angle) * radius, 0.6 + Math.random() * 5.5, Math.sin(angle) * radius], i * 3)
            phases[i] = Math.random() * Math.PI * 2
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
        const material = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: experience.config.pixelRatio } },
            vertexShader: `
                uniform float uTime;
                uniform float uPixelRatio;
                attribute float aPhase;
                varying float vGlow;
                void main() {
                    vec3 p = position;
                    p.x += sin(uTime * 0.2 + aPhase) * 0.6;
                    p.y += sin(uTime * 0.35 + aPhase * 2.0) * 0.4;
                    p.z += cos(uTime * 0.25 + aPhase) * 0.6;
                    vGlow = 0.55 + 0.45 * sin(uTime * 0.9 + aPhase);
                    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
                    gl_Position = projectionMatrix * viewPosition;
                    gl_PointSize = clamp(160.0 * uPixelRatio / max(1.0, -viewPosition.z), 2.0, 16.0 * uPixelRatio);
                }
            `,
            fragmentShader: `
                uniform float uOpacity;
                varying float vGlow;
                void main() {
                    float d = length(gl_PointCoord - 0.5) * 2.0;
                    float glow = pow(max(0.0, 1.0 - d), 2.5);
                    gl_FragColor = vec4(1.0, 0.8, 0.35, glow * vGlow * uOpacity);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
        this.mesh = new THREE.Points(geometry, material)
        this.mesh.name = 'A little reward for exploring'
        this.mesh.frustumCulled = false
        this.mesh.visible = false
        experience.scene.add(this.mesh)
    }

    unlock()
    {
        if(this.unlocked) return
        this.unlocked = true
        this.button.hidden = false
        this.button.disabled = false
        this.announcement.textContent = '三个小惊喜都找到了！点亮萤火虫，给房间加一点魔法。'
    }

    toggle()
    {
        if(!this.unlocked) return
        this.enabled = !this.enabled
        this.button.setAttribute('aria-pressed', String(this.enabled))
        this.button.textContent = this.enabled ? '收起萤火虫 ✦' : '点亮萤火虫 ✦'
        this.announcement.textContent = this.enabled ? '萤火虫亮起来了。谢谢你认真逛过这个小房间。' : '萤火虫收起来了，随时可以再点亮。'
    }

    update()
    {
        if(document.hidden) return
        const delta = this.experience.time.delta / 1000
        const reduced = this.motionPreference.matches
        if(this.enabled && !reduced) this.elapsed += delta
        const target = this.enabled ? 1 : 0
        this.opacity = reduced ? target : THREE.MathUtils.lerp(this.opacity, target, 1 - Math.exp(-delta * 3))
        this.mesh.visible = this.opacity > 0.005
        this.mesh.material.uniforms.uOpacity.value = this.opacity
        this.mesh.material.uniforms.uTime.value = this.elapsed
        this.mesh.material.uniforms.uPixelRatio.value = this.experience.config.pixelRatio
    }

    destroy()
    {
        this.button.removeEventListener('click', this.onClick)
        this.button.hidden = true
        this.mesh.geometry.dispose()
        this.mesh.material.dispose()
        this.experience.scene.remove(this.mesh)
    }
}
