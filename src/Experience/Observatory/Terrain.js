import * as THREE from 'three'

// Keep the landscape reproducible across visits, screenshots and reduced motion.
function randomGenerator(seed)
{
    return () =>
    {
        seed = (seed * 1664525 + 1013904223) >>> 0
        return seed / 4294967296
    }
}

export default class Terrain
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'observatory-landscape'
        this.random = randomGenerator(1927)
        this.setIsland()
        this.setPath()
        this.setForest()
        this.setDetails()
    }

    mesh(geometry, material, position, scale, rotation = 0)
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(...position)
        if(scale) mesh.scale.set(...scale)
        mesh.rotation.y = rotation
        mesh.castShadow = true
        mesh.receiveShadow = true
        this.group.add(mesh)
        return mesh
    }

    setIsland()
    {
        const segments = 18
        const rings = [[], [], []]
        for(let index = 0; index < segments; index++)
        {
            const angle = index / segments * Math.PI * 2
            const radius = 0.92 + this.random() * 0.16
            const x = Math.cos(angle) * 8 * radius
            const z = Math.sin(angle) * 6.25 * radius
            rings[0].push(new THREE.Vector3(x, -0.12, z))
            rings[1].push(new THREE.Vector3(x * 1.015, -0.7 - this.random() * 0.5, z * 1.015))
            rings[2].push(new THREE.Vector3(x * 0.68, -2.7 - this.random() * 1.1, z * 0.68))
        }
        const positions = []
        const colors = []
        const triangle = (a, b, c, color) =>
        {
            for(const vertex of [a, b, c])
            {
                positions.push(vertex.x, vertex.y, vertex.z)
                colors.push(color.r, color.g, color.b)
            }
        }
        const moss = ['#344e4a', '#3a5450', '#314b47', '#3d5550']
        const stone = ['#253b46', '#304752', '#39515b', '#233946', '#41535a']
        for(let index = 0; index < segments; index++)
        {
            const next = (index + 1) % segments
            triangle(new THREE.Vector3(0, 0, 0), rings[0][next], rings[0][index], new THREE.Color(moss[index % moss.length]).convertSRGBToLinear())
            for(let ring = 0; ring < 2; ring++)
            {
                const color = new THREE.Color(stone[Math.floor(this.random() * stone.length)]).convertSRGBToLinear()
                triangle(rings[ring][index], rings[ring][next], rings[ring + 1][index], color)
                triangle(rings[ring][next], rings[ring + 1][next], rings[ring + 1][index], color.clone().multiplyScalar(0.85))
            }
            triangle(rings[2][index], rings[2][next], new THREE.Vector3(0, -3.4, 0), new THREE.Color('#243940').convertSRGBToLinear())
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
        geometry.computeVertexNormals()
        this.mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }), [0, 0, 0])
        // A low, soft halo makes the cut-away ridge read against the night sky.
        const halo = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#527e83').convertSRGBToLinear(), transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide }))
        halo.rotation.x = -Math.PI / 2
        halo.position.y = -3.85
        halo.scale.y = 0.68
        this.group.add(halo)
    }

    setPath()
    {
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-6.5, -0.015, 4.2),
            new THREE.Vector3(-5, 0.015, 3.3),
            new THREE.Vector3(-3.3, 0.02, 2.4),
            new THREE.Vector3(-1.4, 0.02, 1.4)
        ])
        const pathPositions = []
        const pathIndices = []
        for(let index = 0; index <= 32; index++)
        {
            const t = index / 32
            const point = curve.getPoint(t)
            const tangent = curve.getTangent(t)
            const side = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(0.54)
            for(const direction of [-1, 1]) pathPositions.push(point.x + side.x * direction, point.y, point.z + side.z * direction)
            if(index < 32)
            {
                const vertex = index * 2
                pathIndices.push(vertex, vertex + 2, vertex + 1, vertex + 1, vertex + 2, vertex + 3)
            }
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(pathPositions, 3))
        geometry.setIndex(pathIndices)
        geometry.computeVertexNormals()
        this.mesh(geometry, new THREE.MeshStandardMaterial({ color: new THREE.Color('#8c8c7a').convertSRGBToLinear(), roughness: 1, side: THREE.DoubleSide }), [0, 0, 0])
        const slab = new THREE.BoxGeometry(0.72, 0.065, 0.32)
        const material = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a9aa92').convertSRGBToLinear(), roughness: 0.95 })
        for(let index = 0; index < 11; index++)
        {
            const t = 0.07 + index * 0.083
            const point = curve.getPoint(t)
            const tangent = curve.getTangent(t)
            this.mesh(slab, material, [point.x, point.y + 0.025, point.z], null, -Math.atan2(tangent.z, tangent.x) + Math.PI / 2)
        }
        // The chart is reached by a quieter trail around the west side of the dome.
        const steppingStone = new THREE.CylinderGeometry(0.33, 0.38, 0.08, 6)
        for(let index = 0; index < 7; index++)
        {
            const t = index / 6
            this.mesh(steppingStone, material, [-3.9 - Math.sin(t * 1.8) * 0.9, 0.015, 1.4 - t * 3.1], [1.05, 1, 0.8], index * 0.7)
        }
    }

    setForest()
    {
        const trees = [
            [5.1, -3.2, 3.3], [3.9, -4.8, 3.9], [6.5, -1.2, 2.5],
            [5.7, 1.3, 1.8], [2.6, -5.2, 2.7], [-1.2, -5.3, 2.9],
            [-5.3, -3.6, 2.5], [-6.6, -1.7, 2.05], [6.1, 3.0, 1.35]
        ]
        const foliageGeometry = new THREE.ConeGeometry(1, 1, 7)
        const foliageMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color('#235550').convertSRGBToLinear(), roughness: 1, flatShading: true })
        const tipsMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color('#39746a').convertSRGBToLinear(), roughness: 1, flatShading: true })
        const trunkGeometry = new THREE.CylinderGeometry(0.055, 0.11, 1, 6)
        const trunkMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color('#575750').convertSRGBToLinear(), roughness: 1 })
        for(const [x, z, height] of trees)
        {
            this.mesh(trunkGeometry, trunkMaterial, [x, height * 0.2, z], [1, height * 0.45, 1])
            for(let tier = 0; tier < 3; tier++)
            {
                const width = height * (0.25 - tier * 0.05)
                this.mesh(foliageGeometry, tier === 2 ? tipsMaterial : foliageMaterial,
                    [x, height * (0.38 + tier * 0.235), z],
                    [width, height * 0.49, width], x + tier * 0.3)
            }
        }
    }

    setDetails()
    {
        const rock = new THREE.DodecahedronGeometry(1, 0)
        const stone = new THREE.MeshStandardMaterial({ color: new THREE.Color('#708380').convertSRGBToLinear(), flatShading: true, roughness: 1 })
        for(const [x, z, scale] of [[-6.6, 2, 0.6], [-6.1, 2.4, 0.3], [4.2, 4.7, 0.8], [5.15, 4.3, 0.36], [1.7, 5, 0.36], [-2.8, 4.85, 0.33], [-7, -0.1, 0.45], [5.9, -3.9, 0.55]])
            this.mesh(rock, stone, [x, scale * 0.18 - 0.05, z], [scale, scale * 0.62, scale * 0.83], x)

        const grass = new THREE.ConeGeometry(0.09, 0.46, 3)
        const material = new THREE.MeshStandardMaterial({ color: new THREE.Color('#619180').convertSRGBToLinear(), roughness: 1, flatShading: true })
        const instances = new THREE.InstancedMesh(grass, material, 110)
        const dummy = new THREE.Object3D()
        for(let index = 0; index < 110; index++)
        {
            const angle = this.random() * Math.PI * 2
            const radius = 0.77 + this.random() * 0.17
            dummy.position.set(Math.cos(angle) * 7.7 * radius, 0.06, Math.sin(angle) * 5.95 * radius)
            dummy.rotation.set((this.random() - 0.5) * 0.3, this.random() * Math.PI, (this.random() - 0.5) * 0.4)
            dummy.scale.setScalar(0.5 + this.random() * 0.9)
            dummy.updateMatrix()
            instances.setMatrixAt(index, dummy.matrix)
        }
        this.group.add(instances)
    }
}
