import * as THREE from 'three'

export const TIDE_LEVELS = { low: -0.25, high: 0.2 }

export default class Ocean
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'tide-post-shallow-sea'
        this.elapsed = 0
        this.highTide = false
        this.level = TIDE_LEVELS.low
        this.anchor = new THREE.Vector3(0, -0.1, 5)
        const shape = new THREE.Shape()
        const outline = [[-9.7, -5.5], [-7.9, -7], [5.9, -7], [8.4, -5.8], [9.5, -3.6], [9.5, 4.5], [7.4, 6.8], [-6.7, 6.8], [-9.7, 4.7]]
        outline.forEach(([x, z], index) => index === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z))
        shape.closePath()
        const floorGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.65, bevelEnabled: true, bevelSize: 0.11, bevelThickness: 0.08, bevelSegments: 1, steps: 1, curveSegments: 1 })
        floorGeometry.rotateX(-Math.PI / 2)
        floorGeometry.translate(0, -1.6, 0)
        const seabed = new THREE.Mesh(floorGeometry, new THREE.MeshStandardMaterial({ color: new THREE.Color('#6a9e99').convertSRGBToLinear(), roughness: 0.95, flatShading: true }))
        seabed.receiveShadow = true
        this.group.add(seabed)
        const volumeGeometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1, curveSegments: 1 })
        volumeGeometry.rotateX(-Math.PI / 2)
        this.volume = new THREE.Mesh(volumeGeometry, [
            new THREE.MeshBasicMaterial({ visible: false }),
            new THREE.MeshBasicMaterial({ color: new THREE.Color('#5e9d9d').convertSRGBToLinear(), transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide })
        ])
        this.volume.position.y = -0.94
        this.volume.scale.y = this.level + 0.94
        this.volume.renderOrder = 1
        this.group.add(this.volume)
        // A tessellated, shaped surface keeps waves inside the diorama's cut edge.
        const surfaceGeometry = new THREE.PlaneGeometry(20, 14.5, 100, 72)
        surfaceGeometry.rotateX(-Math.PI / 2)
        this.material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false,
            uniforms: { uTime: { value: 0 }, uLevel: { value: this.level } },
            vertexShader: "uniform float uTime; uniform float uLevel; varying vec3 vWorld; void main() { vec3 p = position; p.y = uLevel + sin(p.x * 1.5 + uTime * 0.6) * cos(p.z * 1.1 - uTime * 0.4) * 0.035; vWorld = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
            fragmentShader: "uniform float uTime; varying vec3 vWorld; void main() { vec2 p = vWorld.xz; if(p.x < -9.6 || p.x > 9.4 || p.y < -6.9 || p.y > 6.7) discard; if(p.x - p.y > 12.7 || p.x + p.y > 13.8 || -p.x + p.y > 14.2 || -p.x - p.y > 15.2) discard; float wave = sin(p.x * 1.8 + p.y * 2.6 + uTime * 0.75); float crossWave = sin(p.x * 3.7 - p.y * 2.4 - uTime * 0.6); float glint = pow(max(0.0, wave * crossWave), 10.0); float ripple = pow(1.0 - abs(sin(p.x * 2.0 + p.y * 1.1 + sin(p.y * 2.0 + uTime * 0.4) * 0.35 - uTime * 0.65)), 14.0); float depth = smoothstep(-6.0, 5.0, p.y); vec3 color = mix(vec3(0.13,0.43,0.44), vec3(0.26,0.6,0.55), depth); color += vec3(0.22,0.3,0.2) * ripple * 0.12 + vec3(0.5,0.49,0.29) * glint * 0.22; gl_FragColor = vec4(color, 0.76); }"
        })
        this.surface = new THREE.Mesh(surfaceGeometry, this.material)
        this.surface.name = 'animated-shallow-water'
        this.surface.renderOrder = 2
        this.group.add(this.surface)
        this.hitTarget = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.6), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }))
        this.hitTarget.rotation.x = -Math.PI / 2
        this.hitTarget.position.set(0, 0, 5.3)
        this.hitTarget.name = 'tide-selection-water-patch'
        this.group.add(this.hitTarget)
        this.setDetails()
    }

    setDetails()
    {
        let seed = 8304
        const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
        const stone = new THREE.DodecahedronGeometry(1, 0)
        const material = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a4c4ae').convertSRGBToLinear(), roughness: 1, flatShading: true })
        for(let index = 0; index < 16; index++)
        {
            const rock = new THREE.Mesh(stone, material)
            const angle = index / 16 * Math.PI * 2
            rock.position.set(Math.cos(angle) * (8.1 + random() * 0.4), -0.86, Math.sin(angle) * 5.8)
            rock.scale.set(0.18 + random() * 0.5, 0.15 + random() * 0.32, 0.22 + random() * 0.35)
            rock.rotation.set(random(), random() * 3, random())
            this.group.add(rock)
        }
        const gulls = new THREE.Group()
        gulls.name = 'distant-paper-gulls'
        const gullMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color('#e8efdb').convertSRGBToLinear(), transparent: true, opacity: 0.75 })
        for(const [x, y, z, size] of [[-5, 7.8, -5.2, 0.7], [-4, 8.1, -6.5, 0.5], [4.2, 8.5, -6.7, 0.45]])
        {
            const geometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(-size, 0, 0), new THREE.Vector3(-size * 0.45, size * 0.24, 0),
                new THREE.Vector3(0, 0, 0), new THREE.Vector3(size * 0.45, size * 0.24, 0), new THREE.Vector3(size, 0, 0)
            ])
            const gull = new THREE.Line(geometry, gullMaterial)
            gull.position.set(x, y, z)
            gulls.add(gull)
        }
        this.group.add(gulls)
    }

    setHighTide(value, immediate = false)
    {
        this.highTide = Boolean(value)
        if(immediate)
        {
            this.level = this.highTide ? TIDE_LEVELS.high : TIDE_LEVELS.low
            this.material.uniforms.uLevel.value = this.level
            this.volume.scale.y = this.level + 0.94
            this.hitTarget.position.y = this.level + 0.06
            this.anchor.y = this.level + 0.16
        }
    }

    update(deltaSeconds, reducedMotion = false)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.06)) : 0
        if(!reducedMotion) this.elapsed += delta
        const target = this.highTide ? TIDE_LEVELS.high : TIDE_LEVELS.low
        const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 1.2)
        this.level += (target - this.level) * blend
        if(Math.abs(this.level - target) < 0.0001) this.level = target
        this.material.uniforms.uTime.value = this.elapsed
        this.material.uniforms.uLevel.value = this.level
        this.volume.scale.y = this.level + 0.94
        this.hitTarget.position.y = this.level + 0.06
        this.anchor.y = this.level + 0.16
    }
}
