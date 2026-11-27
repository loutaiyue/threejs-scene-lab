import * as THREE from 'three'

const TOP_Y = -0.1
const TAU = Math.PI * 2
const TRACK_A = 6.8
const TRACK_B = 4.6
const linear = (color) => new THREE.Color(color).convertSRGBToLinear()

function seededRandom(seed)
{
    return () =>
    {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 0x100000000
    }
}

function painted(color, options = {})
{
    return new THREE.MeshStandardMaterial({ color: linear(color), roughness: 0.9, ...options })
}

function roundedRect(width, depth, radius)
{
    const x = width / 2, z = depth / 2
    const shape = new THREE.Shape()
    shape.moveTo(-x + radius, -z)
    shape.lineTo(x - radius, -z)
    shape.quadraticCurveTo(x, -z, x, -z + radius)
    shape.lineTo(x, z - radius)
    shape.quadraticCurveTo(x, z, x - radius, z)
    shape.lineTo(-x + radius, z)
    shape.quadraticCurveTo(-x, z, -x, z - radius)
    shape.lineTo(-x, -z + radius)
    shape.quadraticCurveTo(-x, -z, -x + radius, -z)
    return shape
}

function instance(parent, name, geometry, material, transforms, colors = [])
{
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
    mesh.name = name
    const object = new THREE.Object3D()
    transforms.forEach(({ position, scale = [1, 1, 1], rotation = [0, 0, 0] }, index) =>
    {
        object.position.fromArray(position)
        object.scale.fromArray(scale)
        object.rotation.set(...rotation)
        object.updateMatrix()
        // Fit the complete crown/rock silhouette, not merely its planting center.
        const positions = geometry.getAttribute('position')
        const point = new THREE.Vector3()
        for(let pass = 0; pass < 80; pass++)
        {
            let extent = 0
            for(let vertex = 0; vertex < positions.count; vertex++)
            {
                point.fromBufferAttribute(positions, vertex).applyMatrix4(object.matrix)
                extent = Math.max(extent, Math.hypot(point.x / TRACK_A, point.z / TRACK_B))
            }
            if(extent <= 0.644) break
            object.scale.x *= 0.94
            object.scale.z *= 0.94
            object.updateMatrix()
        }
        mesh.setMatrixAt(index, object.matrix)
        if(colors.length) mesh.setColorAt(index, linear(colors[index % colors.length]))
    })
    mesh.instanceMatrix.needsUpdate = true
    if(colors.length && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
}

function rod(parent, name, geometry, material, from, to, radius)
{
    const contained = (values) =>
    {
        const point = new THREE.Vector3().fromArray(values)
        const worldX = point.x + parent.position.x, worldZ = point.z + parent.position.z
        const radius = Math.hypot(worldX / TRACK_A, worldZ / TRACK_B)
        if(radius > 0.63)
        {
            point.x = worldX * 0.63 / radius - parent.position.x
            point.z = worldZ * 0.63 / radius - parent.position.z
        }
        return point
    }
    const start = contained(from)
    const end = contained(to)
    const direction = end.sub(start)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.position.copy(start).addScaledVector(direction, 0.5)
    mesh.scale.set(radius, direction.length(), radius)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
}

function fanGeometry()
{
    const positions = [
        0, 0, 0, 0.23, 0.06, -0.48, 0.94, 0.02, -0.37,
        0, 0, 0, 0.94, 0.02, -0.37, 1.11, 0.04, 0,
        0, 0, 0, 1.11, 0.04, 0, 0.94, 0.02, 0.37,
        0, 0, 0, 0.94, 0.02, 0.37, 0.23, 0.06, 0.48
    ]
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    return geometry
}

function mapleLeafGeometry()
{
    // Five pointed lobes, alternating notches, and a raised fold instead of a flat decal.
    const outline = [[0, -0.13], [-0.15, 0.01], [-0.36, -0.08], [-0.27, 0.13],
        [-0.53, 0.24], [-0.30, 0.28], [-0.35, 0.52], [-0.14, 0.42], [0, 0.82],
        [0.14, 0.42], [0.35, 0.52], [0.30, 0.28], [0.53, 0.24], [0.27, 0.13], [0.36, -0.08], [0.15, 0.01]]
    const vertices = []
    outline.forEach((point, index) =>
    {
        const next = outline[(index + 1) % outline.length]
        vertices.push(0, 0.075, 0.27, point[0], 0, point[1], next[0], 0, next[1])
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    return geometry
}

/** Autumn island and its identity-world tree layout for Scene006. */
export default class Landscape
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'maple-valley-landscape'
        this.random = seededRandom(606006)
        this._geometry = {
            box: new THREE.BoxGeometry(1, 1, 1),
            trunk: new THREE.CylinderGeometry(1, 1, 1, 8),
            crown: new THREE.DodecahedronGeometry(1, 0),
            rock: new THREE.DodecahedronGeometry(1, 0),
            grass: new THREE.CylinderGeometry(0.55, 0.75, 1, 5),
            fan: fanGeometry(), mapleLeaf: mapleLeafGeometry()
        }
        this._materials = {
            moss: painted('#879274', { roughness: 0.98 }),
            earth: painted('#81796b', { roughness: 1 }),
            darkPetrol: painted('#203638', { roughness: 0.94 }),
            softShadow: new THREE.ShaderMaterial({
                transparent: true, depthWrite: false,
                uniforms: { tint: { value: linear('#172224') }, opacity: { value: 0.32 } },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    varying vec2 vUv;
                    uniform vec3 tint;
                    uniform float opacity;
                    void main() {
                        vec2 p = abs(vUv - 0.5) * 2.0;
                        float d = length(max(p - vec2(0.69, 0.64), 0.0));
                        float fade = 1.0 - smoothstep(0.0, 0.35, d);
                        gl_FragColor = vec4(tint, fade * fade * opacity);
                        #include <encodings_fragment>
                    }
                `
            }),
            slope: painted('#756b5b', { roughness: 1 }),
            trunk: painted('#60483d', { roughness: 0.96 }),
            branch: painted('#4e3b35', { roughness: 0.98 }),
            crown: new THREE.MeshStandardMaterial({ color: linear('#ffffff'), roughness: 0.88, side: THREE.DoubleSide }),
            fan: new THREE.MeshStandardMaterial({ color: linear('#ffffff'), roughness: 0.84, side: THREE.DoubleSide }),
            rock: painted('#756f62', { roughness: 0.96 }),
            leaf: new THREE.MeshStandardMaterial({ color: linear('#ffffff'), roughness: 0.93, side: THREE.DoubleSide }),
            grass: new THREE.MeshStandardMaterial({ color: linear('#ffffff'), roughness: 0.96, side: THREE.DoubleSide }),
            path: painted('#9b9582', { roughness: 0.96 }),
            pathEdge: painted('#6e705f', { roughness: 0.99 })
        }
        this.group.userData.layout = {
            seed: 606006,
            island: { width: 19, depth: 14, topY: TOP_Y, bottomY: -1.1, radius: 2.25 },
            track: { centerline: { x: TRACK_A, z: TRACK_B }, trackPlaneY: 0.14, tramWidth: 1.35, tramLength: 3.4 },
            safety: { innerEllipse: 0.65, outerEllipse: 1.45 },
            treeSites: [
                { name: 'maple-tree-1', kind: 'maple', x: -3.6, z: -1.6, height: 5.2 },
                { name: 'maple-tree-2', kind: 'maple', x: 3.6, z: -1.6, height: 4.45 },
                { name: 'ginkgo-tree-3', kind: 'ginkgo', x: -0.34, z: -2.45, height: 3.55 }
            ],
            staticSites: [
                { name: 'stone-slope-west', x: -1.92, z: -2.06 },
                { name: 'stone-slope-east', x: 1.68, z: -2.31 },
                { name: 'grass-patch-south', x: 0.75, z: -2.62 },
                { name: 'path-terminus', x: 0.20, z: 2.67 }
            ],
            path: [
                { x: -3.00, z: 0.76 }, { x: -3.00, z: 1.11 }, { x: -2.84, z: 1.48 },
                { x: -2.56, z: 1.82 }, { x: -2.17, z: 2.12 }, { x: -1.72, z: 2.33 },
                { x: -1.23, z: 2.50 }, { x: -0.73, z: 2.64 }, { x: -0.25, z: 2.73 }
            ],
            platform: { centerX: 0.7, frontEdgeZ: 2.78 }
        }
        this._buildBase()
        this._buildSoilDetails()
        this._buildTrees()
        this._buildPath()
        this._buildGroundCover()
        this.group.updateMatrixWorld(true)
    }

    _buildBase()
    {
        const layer = (name, bottom, top, bevel, material) =>
        {
            // Extrude bevels extend at both ends: include them in the locked footprint and heights.
            const shape = roundedRect(19 - bevel * 2, 14 - bevel * 2, 2.25 - bevel)
            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth: top - bottom - bevel * 2, bevelEnabled: true, bevelSegments: 3,
                bevelSize: bevel, bevelThickness: bevel, curveSegments: 10
            })
            geometry.rotateX(-Math.PI / 2)
            const mesh = new THREE.Mesh(geometry, material)
            mesh.name = name
            mesh.position.y = bottom + bevel
            mesh.receiveShadow = true
            this.group.add(mesh)
            return mesh
        }
        layer('dark-petrol-island-footing', -1.1, -0.94, 0.06, this._materials.darkPetrol)
        layer('warm-gray-earth-island', -0.98, -0.24, 0.09, this._materials.earth)
        layer('muted-sage-moss-island', -0.29, TOP_Y, 0.045, this._materials.moss)
        const patch = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 15.1), this._materials.softShadow)
        patch.name = 'groundpatch-soft-shadow'
        patch.rotation.x = -Math.PI / 2
        patch.position.set(0, -1.106, 0)
        patch.castShadow = false
        patch.receiveShadow = false
        this.group.add(patch)
    }

    _buildSoilDetails()
    {
        const slopes = [
            { position: [-1.92, -0.015, -2.06], scale: [0.96, 0.12, 0.48], rotation: [0.04, -0.29, -0.10] },
            { position: [1.68, -0.017, -2.31], scale: [0.82, 0.16, 0.42], rotation: [-0.03, 0.42, 0.08] },
            { position: [-1.06, -0.021, -1.18], scale: [0.65, 0.10, 0.36], rotation: [0.03, -0.2, 0.05] },
            { position: [2.18, -0.016, -1.02], scale: [0.48, 0.09, 0.28], rotation: [0.02, 0.61, -0.05] }
        ]
        instance(this.group, 'irregular-soil-slopes', this._geometry.rock, this._materials.slope, slopes)
        const rocks = [
            { position: [-2.18, 0.028, -2.20], scale: [0.25, 0.15, 0.19], rotation: [0.1, 0.2, 0.08] },
            { position: [-1.73, 0.035, -2.54], scale: [0.17, 0.12, 0.13], rotation: [0.05, -0.5, 0.13] },
            { position: [1.44, 0.032, -2.46], scale: [0.22, 0.13, 0.16], rotation: [0.06, 0.7, -0.1] },
            { position: [2.02, 0.026, -2.55], scale: [0.13, 0.10, 0.11], rotation: [0.12, -0.18, 0.2] },
            { position: [0.96, 0.029, -1.95], scale: [0.16, 0.10, 0.12], rotation: [0.07, 0.3, -0.12] }
        ]
        instance(this.group, 'scattered-valley-stones', this._geometry.rock, this._materials.rock, rocks)
    }

    _buildTrees()
    {
        const sites = this.group.userData.layout.treeSites
        const crowns = []
        const crownColors = ['#b9683f', '#d08143', '#dc9c4d', '#e1b65e', '#9f553d']
        const fans = [], fringe = []
        const fanColors = ['#d39248', '#e5b65d', '#c6763f', '#ebb967']
        sites.forEach((site) =>
        {
            const tree = new THREE.Group()
            tree.name = site.name
            tree.userData = {
                layout: { kind: site.kind, x: site.x, z: site.z, height: site.height },
                trackSafety: 'inner-ellipse-0.65'
            }
            tree.position.set(site.x, TOP_Y, site.z)
            this.group.add(tree)
            const h = site.height
            const inwardX = -site.x * 0.20
            const inwardZ = -site.z * 0.20 + 0.30
            const trunkRadius = Math.max(0.065, h * 0.017)
            rod(tree, 'gnarled-trunk', this._geometry.trunk, this._materials.trunk,
                [0, 0, 0], [inwardX * 0.55, h * 0.49, inwardZ * 0.55], trunkRadius)
            const branchY = h * 0.35
            const crownBase = h * 0.50
            for(let branchIndex = 0; branchIndex < 5; branchIndex++)
            {
                const angle = branchIndex * TAU / 5 + this.random() * 0.25
                const reach = h * (0.15 + this.random() * 0.075)
                const end = [
                    inwardX * 0.64 + Math.cos(angle) * reach,
                    h * (0.49 + this.random() * 0.065),
                    inwardZ * 0.64 + Math.sin(angle) * reach * 0.72
                ]
                rod(tree, 'forked-maple-bough', this._geometry.trunk, this._materials.branch,
                    [0, branchY, 0], end, Math.max(0.025, h * 0.014))
                const twigStart = end
                const twigEnd = [end[0] + Math.cos(angle + 0.5) * reach * 0.49, end[1] + h * 0.095,
                    end[2] + Math.sin(angle + 0.5) * reach * 0.35]
                rod(tree, 'fine-maple-twig', this._geometry.trunk, this._materials.branch, twigStart, twigEnd, h * 0.008)
            }
            const tierCount = site.kind === 'ginkgo' ? 3 : 4
            for(let tier = 0; tier < tierCount; tier++)
            {
                const t = tier / (tierCount - 1)
                const width = h * (site.kind === 'ginkgo' ? 0.29 - t * 0.053 : 0.255 - t * 0.042)
                const height = h * (site.kind === 'ginkgo' ? 0.105 : 0.128 - t * 0.008)
                const span = site.kind === 'ginkgo' ? 0.37 : 0.385
                const y = crownBase + h * t * span
                crowns.push({
                    position: [site.x + inwardX + (this.random() - 0.5) * 0.08, TOP_Y + y, site.z + inwardZ + (this.random() - 0.5) * 0.07],
                    scale: [width, height, width * (site.kind === 'ginkgo' ? 0.72 : 0.84)],
                    rotation: [0, this.random() * TAU, (this.random() - 0.5) * 0.12]
                })
                if(site.kind === 'maple')
                {
                    for(let leaf = 0; leaf < 10; leaf++)
                    {
                        const yaw = leaf * TAU / 10 + this.random() * 0.25
                        const size = 0.22 + this.random() * 0.16
                        fringe.push({
                            position: [site.x + inwardX + Math.cos(yaw) * width * 0.70,
                                TOP_Y + y + height * (0.12 + this.random() * 0.38),
                                site.z + inwardZ + Math.sin(yaw) * width * 0.54],
                            scale: [size, size, size],
                            rotation: [-0.22 - this.random() * 0.55, -yaw, (this.random() - 0.5) * 0.5]
                        })
                    }
                }
                if(site.kind === 'ginkgo')
                {
                    for(let fan = 0; fan < 3; fan++)
                    {
                        const yaw = fan * TAU / 3 + this.random() * 0.25
                        fans.push({
                            position: [site.x + inwardX + Math.cos(yaw) * width * 0.38, TOP_Y + y + height * 0.55,
                                site.z + inwardZ + Math.sin(yaw) * width * 0.27],
                            scale: [width * 0.9, width * 0.9, width * 0.9],
                            rotation: [(this.random() - 0.5) * 0.34, yaw, (this.random() - 0.5) * 0.45]
                        })
                    }
                }
            }
            // Low, detached leaf clusters break the crown silhouette without becoming a row of balls.
            for(let spray = 0; spray < 4; spray++)
            {
                const yaw = spray * TAU / 4 + this.random() * 0.4
                const length = h * (0.10 + this.random() * 0.07)
                const base = [site.x + inwardX + Math.cos(yaw) * h * 0.16, TOP_Y + crownBase + h * 0.06,
                    site.z + inwardZ + Math.sin(yaw) * h * 0.12]
                fans.push({ position: base, scale: [length, length, length], rotation: [0.18, yaw, -0.18] })
            }
        })
        const crown = instance(this.group, 'autumn-crown-layers', this._geometry.crown, this._materials.crown, crowns, crownColors)
        crown.castShadow = true
        const fanMesh = instance(this.group, 'ginkgo-fan-and-detached-leaves', this._geometry.fan, this._materials.fan, fans, fanColors)
        fanMesh.castShadow = true
        instance(this.group, 'maple-leaf-fringe', this._geometry.mapleLeaf, this._materials.fan, fringe,
            ['#b85d3c', '#d88b48', '#e3a95a', '#d46f3e', '#a64e38'])
    }

    _buildPath()
    {
        const pathPoints = this.group.userData.layout.path
        const pavers = [], edge = [], pebbles = []
        pathPoints.forEach((point, index) =>
        {
            const next = pathPoints[Math.min(index + 1, pathPoints.length - 1)]
            const angle = Math.atan2(next.x - point.x, next.z - point.z) * 0.11 + (this.random() - 0.5) * 0.08
            const width = 0.64 - index * 0.024
            pavers.push({ position: [point.x, -0.03, point.z], scale: [width, 0.14, 0.29], rotation: [0, angle, 0] })
            edge.push({ position: [point.x - width * 0.46, 0.052, point.z], scale: [0.10, 0.065, 0.34], rotation: [0, angle, 0] })
            edge.push({ position: [point.x + width * 0.46, 0.052, point.z], scale: [0.10, 0.065, 0.34], rotation: [0, angle, 0] })
        })
        for(let index = 0; index < 25; index++)
        {
            const point = pathPoints[Math.floor(this.random() * (pathPoints.length - 1))]
            const side = index % 2 ? 1 : -1
            const x = point.x + side * (0.43 + this.random() * 0.18)
            const z = point.z + (this.random() - 0.5) * 0.22
            pebbles.push({ position: [x, 0.028, z], scale: [0.03 + this.random() * 0.06, 0.032, 0.035 + this.random() * 0.05], rotation: [0, this.random() * TAU, 0] })
        }
        instance(this.group, 'station-stone-path', this._geometry.box, this._materials.path, pavers)
        instance(this.group, 'station-path-edge-stones', this._geometry.box, this._materials.pathEdge, edge)
        instance(this.group, 'path-scattered-pebbles', this._geometry.rock, this._materials.rock, pebbles, ['#756f62', '#8a806c', '#6c6b60'])
    }

    _buildGroundCover()
    {
        const leaves = [], grasses = []
        const leafColors = ['#b85f3d', '#d38242', '#dca34d', '#e4bc61', '#9f563c']
        const grassColors = ['#65724f', '#7b8054', '#8a8758', '#596c50']
        for(let index = 0; index < 92; index++)
        {
            const angle = this.random() * TAU
            const radius = 0.17 + this.random() * 0.37
            const x = Math.cos(angle) * TRACK_A * radius
            const z = Math.sin(angle) * TRACK_B * radius
            const size = 0.025 + this.random() * 0.045
            leaves.push({ position: [x, TOP_Y + 0.022, z], scale: [size * 1.55, size * 0.18, size], rotation: [0.03, angle, (this.random() - 0.5) * 0.18] })
        }
        for(let index = 0; index < 29; index++)
        {
            const angle = this.random() * TAU
            const radius = 0.19 + this.random() * 0.33
            const x = Math.cos(angle) * TRACK_A * radius + 0.08
            const z = Math.sin(angle) * TRACK_B * radius - 0.12
            const height = 0.13 + this.random() * 0.21
            grasses.push({ position: [x, TOP_Y + height / 2, z], scale: [0.028 + this.random() * 0.025, height, 0.028 + this.random() * 0.025], rotation: [0, angle, (this.random() - 0.5) * 0.25] })
        }
        const stems = [], heads = [], reedLeaves = []
        for(const [x, z] of [[-2.38, -1.82], [0.98, -2.32], [2.15, -1.78]])
        {
            for(let reed = 0; reed < 5; reed++)
            {
                const yaw = reed * 2.39996 + this.random() * 0.25
                const px = x + Math.cos(yaw) * 0.09, pz = z + Math.sin(yaw) * 0.07
                const height = 0.35 + this.random() * 0.29
                const lean = (this.random() - 0.5) * 0.18
                stems.push({ position: [px, TOP_Y + height / 2, pz], scale: [0.009, height, 0.009], rotation: [0, yaw, lean] })
                heads.push({ position: [px - Math.sin(lean) * height / 2, TOP_Y + height + 0.035, pz],
                    scale: [0.026, 0.105 + this.random() * 0.035, 0.034], rotation: [0.12, yaw, lean - 0.08] })
                reedLeaves.push({ position: [px, TOP_Y + height * 0.42, pz], scale: [0.27, 0.07, 0.065],
                    rotation: [0.30, yaw, -0.46] })
            }
        }
        instance(this.group, 'ground-leaf-dots', this._geometry.box, this._materials.leaf, leaves, leafColors)
        instance(this.group, 'sparse-autumn-meadow-grass', this._geometry.grass, this._materials.grass, grasses, grassColors)
        instance(this.group, 'miscanthus-fine-stems', this._geometry.trunk, this._materials.grass, stems, grassColors)
        instance(this.group, 'miscanthus-feather-heads', this._geometry.rock, this._materials.leaf, heads, ['#bcaa7b', '#c7b486', '#a89d72'])
        instance(this.group, 'miscanthus-arched-blades', this._geometry.fan, this._materials.grass, reedLeaves, grassColors)
    }
}
