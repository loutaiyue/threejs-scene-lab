import * as THREE from 'three'

export default class Rain
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'rain-outside-the-awning'
        this.elapsed = 0
        this.enabled = true
        this.amount = 1
        const positions = []
        const phases = []
        const bases = []
        let seed = 73021
        const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
        // Static buffers; the shader moves the drops without reallocating per frame.
        for(let index = 0; index < 460; index++)
        {
            let x, z
            do { x = (random() - 0.5) * 16; z = (random() - 0.5) * 13 }
            while(x > -4.2 && x < 4.2 && z > -2.6 && z < 3.7)
            const y = random() * 11
            const length = 0.13 + random() * 0.17
            positions.push(x, y, z, x + 0.035, y + length, z)
            const phase = random()
            phases.push(phase, phase)
            bases.push(y, y)
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1))
        geometry.setAttribute('aBaseY', new THREE.Float32BufferAttribute(bases, 1))
        this.material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false,
            uniforms: { uTime: { value: 0 }, uAmount: { value: 1 } },
            vertexShader: "attribute float aPhase; attribute float aBaseY; uniform float uTime; varying float vFade; void main() { vec3 p = position; p.y = mod(aBaseY - uTime * (4.0 + aPhase * 1.6) + 1100.0, 11.0) + position.y - aBaseY; p.x += sin(aPhase * 13.0 + uTime * 0.3) * 0.055; vFade = smoothstep(0.0, 0.5, p.y) * (0.1 + aPhase * 0.15); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
            fragmentShader: "uniform float uAmount; varying float vFade; void main() { gl_FragColor = vec4(0.66, 0.78, 0.8, vFade * uAmount); }"
        })
        const drops = new THREE.LineSegments(geometry, this.material)
        drops.frustumCulled = false
        this.group.add(drops)
        const ringGeometry = new THREE.RingGeometry(0.92, 1, 24)
        const puddles = [[-5.8, 3.4], [-3, 4.8], [2.4, 4.6], [5.6, 3.5], [-5.5, -2.8], [5.2, -1]]
        this.ripples = []
        for(let index = 0; index < 22; index++)
        {
            const center = puddles[index % puddles.length]
            const material = new THREE.MeshBasicMaterial({ color: new THREE.Color('#a8c2c2').convertSRGBToLinear(), transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
            const ring = new THREE.Mesh(ringGeometry, material)
            ring.rotation.x = -Math.PI / 2
            ring.position.set(center[0] + (random() - 0.5) * 1.4, center[1] > 4 ? 0.035 : 0.13, center[1] + (random() - 0.5) * 0.5)
            ring.userData.phase = random()
            this.ripples.push(ring)
            this.group.add(ring)
        }
        this.update(0, true)
    }

    setEnabled(value, immediate = false)
    {
        this.enabled = Boolean(value)
        if(immediate)
        {
            this.amount = this.enabled ? 1 : 0
            this.material.uniforms.uAmount.value = this.amount
            this.group.visible = this.amount > 0
            for(const ripple of this.ripples) ripple.material.opacity = this.enabled ? 0.1 : 0
        }
    }

    update(deltaSeconds, reducedMotion)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.06)) : 0
        if(!reducedMotion) this.elapsed += delta
        const target = this.enabled ? 1 : 0
        const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 3)
        this.amount += (target - this.amount) * blend
        if(Math.abs(this.amount - target) < 0.001) this.amount = target
        this.material.uniforms.uTime.value = this.elapsed
        this.material.uniforms.uAmount.value = this.amount
        this.group.visible = this.amount > 0
        for(const ripple of this.ripples)
        {
            const phase = (this.elapsed * 0.5 + ripple.userData.phase) % 1
            ripple.scale.setScalar(0.08 + phase * 0.52)
            ripple.material.opacity = Math.sin(phase * Math.PI) * 0.16 * this.amount
        }
    }
}
