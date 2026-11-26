import * as THREE from 'three'

export default class Sky
{
    constructor(pixelRatio, aspect)
    {
        this.group = new THREE.Group()
        this.group.name = 'observatory-night-sky'
        this.elapsed = 0
        this.constellationsVisible = false
        this.setBackground()
        this.setStars(pixelRatio)
        this.setMoon()
        this.setConstellations()
        this.resize(pixelRatio, aspect)
    }

    setBackground()
    {
        this.backgroundMaterial = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: { uTime: { value: 0 } },
            vertexShader: "varying vec3 vPosition; void main() { vPosition = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
            fragmentShader: "varying vec3 vPosition; uniform float uTime; void main() { vec3 direction = normalize(vPosition); float height = smoothstep(-0.12, 0.65, direction.y); vec3 color = mix(vec3(0.065, 0.15, 0.17), vec3(0.016, 0.035, 0.065), height); float band = exp(-pow((direction.y - 0.16 - sin(direction.x * 4.0 + uTime * 0.025) * 0.035) * 14.0, 2.0)); color += vec3(0.025, 0.065, 0.05) * band * 0.45; gl_FragColor = vec4(color, 1.0); }"
        })
        const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 36, 20), this.backgroundMaterial)
        sky.renderOrder = -3
        sky.frustumCulled = false
        this.group.add(sky)
    }

    setStars(pixelRatio)
    {
        const positions = []
        const sizes = []
        let seed = 17
        const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
        for(let index = 0; index < 1850; index++)
        {
            const angle = random() * Math.PI * 2
            const y = -0.38 + random() * 1.38
            const radius = Math.sqrt(1 - y * y)
            positions.push(Math.cos(angle) * radius * 106, y * 106, Math.sin(angle) * radius * 106)
            sizes.push(0.9 + Math.pow(random(), 3) * 2.4)
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
        this.starMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
            vertexShader: "attribute float aSize; varying float vBrightness; uniform float uTime; uniform float uPixelRatio; void main() { vBrightness = 0.78 + sin(uTime * 0.5 + position.x * 0.4) * 0.18; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPixelRatio; }",
            fragmentShader: "varying float vBrightness; void main() { float distanceToCenter = length(gl_PointCoord - vec2(0.5)); float alpha = (1.0 - smoothstep(0.05, 0.5, distanceToCenter)) * vBrightness; gl_FragColor = vec4(0.76, 0.9, 0.87, alpha); }"
        })
        this.group.add(new THREE.Points(geometry, this.starMaterial))
    }

    setMoon()
    {
        const moon = new THREE.Group()
        this.moon = moon
        moon.position.set(34, 2, -12)
        const geometry = new THREE.SphereGeometry(1.27, 32, 24)
        const positions = geometry.attributes.position
        const colors = []
        const center = new THREE.Vector3()
        for(let index = 0; index < positions.count; index++)
        {
            center.fromBufferAttribute(positions, index).normalize()
            const pattern = Math.sin(center.x * 21 + center.y * 13) * Math.sin(center.y * 27 + center.z * 12)
            const shade = 0.8 + pattern * 0.12
            colors.push(shade * 0.9, shade, shade * 0.91)
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
        const sphere = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: '#dfebd4', fog: false }))
        moon.add(sphere)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 128
        const context = canvas.getContext('2d')
        const gradient = context.createRadialGradient(64, 64, 10, 64, 64, 64)
        gradient.addColorStop(0, 'rgba(193,224,206,0.15)')
        gradient.addColorStop(0.3, 'rgba(164,222,202,0.08)')
        gradient.addColorStop(1, 'rgba(100,190,180,0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, 128, 128)
        const texture = new THREE.CanvasTexture(canvas)
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
        halo.scale.set(13, 13, 1)
        moon.add(halo)
        this.group.add(moon)
    }

    setConstellations()
    {
        this.constellations = new THREE.Group()
        // A fictional asterism: navigation lines are a quiet visual reward, not an astronomical map.
        const vertices = [
            [2, 4, -31], [5, 7, -33], [9, 6, -30],
            [12, 2, -29], [8, 0, -28], [3, 1, -29], [2, 4, -31]
        ].map((point) => new THREE.Vector3(...point))
        const geometry = new THREE.BufferGeometry().setFromPoints(vertices)
        this.constellationMaterial = new THREE.LineBasicMaterial({ color: '#9dcec4', transparent: true, opacity: 0, depthWrite: false, fog: false })
        this.constellations.add(new THREE.Line(geometry, this.constellationMaterial))
        this.constellationStarMaterial = new THREE.MeshBasicMaterial({ color: '#dbf5e6', transparent: true, opacity: 0, fog: false })
        const starGeometry = new THREE.SphereGeometry(0.11, 8, 6)
        for(const vertex of vertices.slice(0, -1))
        {
            const star = new THREE.Mesh(starGeometry, this.constellationStarMaterial)
            star.position.copy(vertex)
            this.constellations.add(star)
        }
        this.group.add(this.constellations)
    }

    setConstellationsVisible(value, immediate = false)
    {
        this.constellationsVisible = value
        if(immediate)
        {
            this.constellationMaterial.opacity = value ? 0.48 : 0
            this.constellationStarMaterial.opacity = value ? 1 : 0
        }
    }

    update(deltaSeconds, reducedMotion)
    {
        if(!reducedMotion) this.elapsed += deltaSeconds
        this.backgroundMaterial.uniforms.uTime.value = this.elapsed
        this.starMaterial.uniforms.uTime.value = this.elapsed
        const blend = reducedMotion ? 1 : 1 - Math.exp(-deltaSeconds * 4)
        this.constellationMaterial.opacity += ((this.constellationsVisible ? 0.48 : 0) - this.constellationMaterial.opacity) * blend
        this.constellationStarMaterial.opacity += ((this.constellationsVisible ? 1 : 0) - this.constellationStarMaterial.opacity) * blend
    }

    resize(pixelRatio, aspect = 1.6)
    {
        this.starMaterial.uniforms.uPixelRatio.value = pixelRatio
        // Keep the illustrative sky features clear of the building in narrow views.
        const portrait = THREE.MathUtils.clamp((1.3 - aspect) / 0.7, 0, 1)
        this.constellations.position.set(10 * portrait, 3 * portrait, 8 * portrait)
        this.moon.position.set(34 - 22 * portrait, 2 + 8 * portrait, -12 + 4 * portrait)
    }
}
