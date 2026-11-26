import * as THREE from 'three'
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const FLOOR = 0.35
const BENCH_TOP = 0.99
const TRAY = [-2.48, BENCH_TOP, 0.49]
const SOIL_Y = BENCH_TOP + 0.109
const CAN_REST = new THREE.Vector3(-1.86, BENCH_TOP, 1.19)
const CAN_LIFT = new THREE.Vector3(-0.08, 0.65, -0.035)
const CAN_YAW = 2.18
const CAN_TILT = -0.67
const SPOUT = new THREE.Vector3(0.586, 0.435, 0)
const POUR_START = 0.64
const POUR_END = 1.35
const WATER_DURATION = 2.05
const DRY_SOIL = 0x675244
const WET_SOIL = 0x403c32
const TAU = Math.PI * 2
const linear = (hex) => new THREE.Color(hex).convertSRGBToLinear()
const smooth = THREE.MathUtils.smoothstep
const vector = (point) => new THREE.Vector3().fromArray(point)

function seededRandom(seed)
{
    return () =>
    {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 0x100000000
    }
}

function lathe(profile, segments = 24)
{
    return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments)
}

// Each blade has folded panels and a thin midrib. The longer blades also have
// diagonal veins; deep notches in the edge give the split-leaf plant its silhouette.
function bladeGeometry(kind)
{
    const broad = kind === 'heart' || kind === 'split'
    const rows = broad ? [0, 0.1, 0.19, 0.208, 0.34, 0.358, 0.51, 0.528, 0.68, 0.698, 0.83, 0.92, 1] : [0, 0.16, 0.4, 0.66, 0.85, 1]
    const cross = [-1, -0.027, 0.027, 1]
    const positions = []
    const colors = []
    const vertex = (row, side) =>
    {
        const t = rows[row]
        const s = cross[side]
        const edge = Math.abs(s)
        let width = Math.pow(Math.sin(Math.PI * t), kind === 'petal' ? 0.58 : 0.85)
        if(broad) width *= 1.32 - 0.54 * t
        if(kind === 'split' && [2, 4, 6, 8].includes(row)) width *= s > 0 ? 0.35 : 0.48
        if(kind === 'split' && [3, 5, 7, 9].includes(row)) width *= 0.91
        width = Math.max(width, 0.012)
        const x = t + (broad ? 0.115 * edge * Math.sin(t * Math.PI) : 0)
        const arch = Math.sin(Math.PI * t) * (kind === 'petal' ? 0.17 : 0.12)
        const y = arch - (kind === 'petal' ? -0.16 : 0.17) * edge * width - (kind === 'petal' ? 0 : 0.155 * t * t)
        positions.push(x, y, s * width / 2)
    }
    for(let row = 0; row < rows.length - 1; row++)
    {
        for(let side = 0; side < cross.length - 1; side++)
        {
            const midrib = side === 1 && kind !== 'petal'
            const branch = broad && [2, 4, 6, 8].includes(row)
            const tone = midrib ? 1.84 : branch ? 1.44 : (side === 0 ? 0.8 : 1.08) + (row % 3) * 0.065
            for(const [r, s] of [[row, side], [row, side + 1], [row + 1, side], [row, side + 1], [row + 1, side + 1], [row + 1, side]])
            {
                vertex(r, s)
                const fade = midrib || branch ? 1 - rows[r] * 0.12 : 1
                colors.push(tone * fade, tone * fade, tone * fade * (midrib || branch ? 0.76 : 1))
            }
        }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, index) => index))
    geometry.computeVertexNormals()
    return geometry
}

// Bake static parts by material. The resulting Mesh geometries are owned by the
// scene graph, so the world's traversal-based disposal handles the whole interior.
class Batch
{
    constructor(geometry, materials)
    {
        this.geometry = geometry
        this.materials = materials
        this.parts = new Map()
        this.transform = new THREE.Object3D()
    }

    add(shape, surface, hex, position, scale, rotation = [0, 0, 0])
    {
        const object = this.transform
        object.position.fromArray(position)
        object.scale.fromArray(scale)
        object.rotation.set(...rotation, 'YXZ')
        object.updateMatrix()
        this._bake(shape, surface, hex)
    }

    stem(surface, hex, from, to, radius)
    {
        const object = this.transform
        const direction = vector(to).sub(vector(from))
        object.position.fromArray(from).addScaledVector(direction, 0.5)
        object.scale.set(radius, direction.length(), radius)
        object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
        object.updateMatrix()
        this._bake('rod', surface, hex)
    }

    _bake(shape, surface, hex)
    {
        const geometry = this.geometry[shape].clone().applyMatrix4(this.transform.matrix)
        geometry.deleteAttribute('uv')
        const color = linear(hex)
        const shade = geometry.getAttribute('color')
        const count = geometry.getAttribute('position').count
        const colors = new Float32Array(count * 3)
        for(let i = 0; i < count; i++)
        {
            colors[3 * i] = color.r * (shade ? shade.getX(i) : 1)
            colors[3 * i + 1] = color.g * (shade ? shade.getY(i) : 1)
            colors[3 * i + 2] = color.b * (shade ? shade.getZ(i) : 1)
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        if(!this.parts.has(surface)) this.parts.set(surface, [])
        this.parts.get(surface).push(geometry)
    }

    build(parent)
    {
        const meshes = []
        for(const [surface, geometries] of this.parts)
        {
            const geometry = BufferGeometryUtils.mergeBufferGeometries(geometries)
            const mesh = new THREE.Mesh(geometry, this.materials[surface])
            mesh.name = `${parent.name}-${surface}`
            mesh.castShadow = !['leaf', 'liner', 'bulb'].includes(surface)
            mesh.receiveShadow = true
            parent.add(mesh)
            meshes.push(mesh)
        }
        this.parts.clear()
        return meshes
    }
}

function planter(batch, [x, y, z], radius, height, clay, trim)
{
    batch.add('pot', 'clay', clay, [x, y, z], [radius, height, radius])
    batch.add('ring', 'clay', trim, [x, y + height * 0.945, z], [radius * 0.985, radius * 0.985, radius * 0.79], [Math.PI / 2, 0, 0])
    batch.add('ring', 'clay', trim, [x, y + height * 0.79, z], [radius * 0.928, radius * 0.928, radius * 0.3], [Math.PI / 2, 0, 0])
    batch.add('round', 'earth', 0x594b3b, [x, y + height * 0.845, z], [radius * 0.877, height * 0.083, radius * 0.877])
    return [x, y + height * 0.883, z]
}

function trestle(batch, x, z, width, depth, top)
{
    const box = (hex, at, size) => batch.add('box', 'wood', hex, at, size)
    const plank = width / 5
    for(let i = 0; i < 5; i++)
    {
        const px = x - width / 2 + plank * (i + 0.5)
        box([0xa56c48, 0x996042, 0xb1764e, 0xa76b46, 0x9f6748][i], [px, top - 0.033, z], [plank - 0.012, 0.066, depth])
    }
    const legHeight = top - FLOOR - 0.063
    for(const dx of [-width / 2 + 0.104, width / 2 - 0.104])
    {
        for(const dz of [-depth / 2 + 0.109, depth / 2 - 0.109])
        {
            box(0x76523c, [x + dx, FLOOR + legHeight / 2, z + dz], [0.103, legHeight, 0.103])
            batch.add('box', 'metal', 0x5d5f50, [x + dx, FLOOR + 0.037, z + dz], [0.109, 0.074, 0.109])
        }
        box(0x845c41, [x + dx, top - 0.115, z], [0.10, 0.13, depth - 0.14])
    }
    for(const dz of [-depth / 2 + 0.109, depth / 2 - 0.109])
    {
        box(0x986445, [x, top - 0.123, z + dz], [width - 0.16, 0.135, 0.075])
        for(const dx of [-width / 2 + 0.104, width / 2 - 0.104])
            batch.add('ball', 'metal', 0xbd9665, [x + dx, top - 0.123, z + dz + Math.sign(dz) * 0.043], [0.021, 0.021, 0.01])
    }
    const slat = (depth - 0.22) / 7
    for(let i = 0; i < 7; i++)
        box(i % 2 ? 0x835d45 : 0x956644, [x, FLOOR + 0.20, z + (i - 3) * slat], [width - 0.23, 0.043, slat - 0.015])
    for(const dx of [-width / 2 + 0.17, width / 2 - 0.17])
        box(0x785841, [x + dx, FLOOR + 0.156, z], [0.09, 0.067, depth - 0.15])
}

function fern(batch, origin, size, random)
{
    const palette = [0x5b9852, 0x79ae57, 0x8bab58, 0x4b8f59]
    for(let frond = 0; frond < 8; frond++)
    {
        const yaw = frond * 2.39996 + random() * 0.33
        const reach = size * (0.69 + random() * 0.25)
        const height = size * (0.55 + random() * 0.47)
        const point = (t) => [
            origin[0] + Math.cos(yaw) * reach * t,
            origin[1] + height * (0.77 * Math.sin(t * Math.PI * 0.91) + 0.22 * t),
            origin[2] - Math.sin(yaw) * reach * t
        ]
        let previous = origin
        for(let i = 1; i <= 7; i++)
        {
            const t = i / 7
            const at = point(t)
            batch.stem('leaf', 0x82a761, previous, at, size * (0.019 - 0.011 * t))
            if(i < 7)
            {
                const length = size * (0.09 + 0.29 * Math.sin(t * Math.PI)) * (1 - 0.36 * t)
                for(const side of [-1, 1])
                {
                    const base = side > 0 ? at : point(t - 0.034)
                    batch.add('leaflet', 'leaf', palette[(frond + i + (side > 0 ? 1 : 0)) % palette.length], base,
                        [length, length, length * 0.31], [0, yaw + side * (1.27 - 0.45 * t), 0.15 - t * 0.27])
                }
            }
            previous = at
        }
        batch.add('leaflet', 'leaf', palette[frond % palette.length], previous, [size * 0.18, size * 0.18, size * 0.066], [0, yaw, -0.35])
    }
}

function aroid(batch, origin, size, kind, random)
{
    const palette = kind === 'heart' ? [0x509b70, 0x357c64, 0x70a879, 0x459169] : [0x33816b, 0x4a9672, 0x639e78, 0x3e8b68]
    for(let index = 0; index < 9; index++)
    {
        const yaw = index * 2.39996 + 0.48 + random() * 0.42
        const tall = index >= 5
        const rise = size * (tall ? 1.14 + random() * 0.30 : 0.38 + random() * 0.49)
        const reach = size * (tall ? 0.23 + random() * 0.24 : 0.46 + random() * 0.20)
        const dx = Math.cos(yaw) * reach
        const dz = -Math.sin(yaw) * reach
        const foot = [origin[0] + dx * 0.13, origin[1], origin[2] + dz * 0.13]
        const knee = [origin[0] + dx * 0.57, origin[1] + rise * 0.52, origin[2] + dz * 0.57]
        const base = [origin[0] + dx, origin[1] + rise, origin[2] + dz]
        batch.stem('leaf', 0x637f45, foot, knee, size * 0.027)
        batch.stem('leaf', 0x82a258, knee, base, size * 0.019)
        const length = size * (0.72 + random() * 0.43)
        batch.add(kind, 'leaf', palette[index % palette.length], base, [length, length, length * (kind === 'heart' ? 0.69 : 0.59)],
            [0, yaw, tall ? 0.28 - random() * 0.31 : -0.22 + random() * 0.41])
    }
}

function flowers(batch, [x, y, z], size, palette, random)
{
    for(let i = 0; i < 9; i++)
    {
        const yaw = i * 2.39996
        const height = size * (0.07 + random() * 0.46)
        const length = size * (0.44 + random() * 0.39)
        batch.add('leaflet', 'leaf', [0x6b9161, 0x8bb376, 0x526f59][i % 3], [x, y + height, z],
            [length, length, length * 0.61], [0, yaw, 0.20 + random() * 0.51])
    }
    for(let i = 0; i < 5; i++)
    {
        const angle = i * 2.39996 + 0.8
        const spread = i === 4 ? 0.06 : 0.37
        const base = [x + Math.cos(angle) * size * spread, y + size * (0.83 + random() * 0.38), z - Math.sin(angle) * size * spread]
        batch.stem('leaf', 0x688555, [x, y, z], base, size * 0.024)
        const length = size * (0.31 + random() * 0.105)
        for(let petal = 0; petal < 5; petal++)
            batch.add('petal', 'leaf', palette[(i + petal % 2) % palette.length], base, [length, length, length * 0.81],
                [0, angle + petal * TAU / 5, 0.08 + 0.28 * Math.sin(angle + petal * TAU / 5)])
        batch.add('ball', 'leaf', 0xffcf84, [base[0], base[1] + size * 0.038, base[2]], [size * 0.104, size * 0.062, size * 0.104])
    }
}

export default class Plants
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'winter-garden-interior'
        // WinterGarden mounts the interior on its identity world root.
        this.anchors = { water: new THREE.Vector3(-2.16, 1.43, 0.89), lamp: new THREE.Vector3(-1.56, 3.23, 0.10) }
        this.hitTargets = { water: [], lamp: [] }
        this.lightPositions = []
        this.watering = false
        this._elapsed = 0
        this._seedlings = []
        this._dropTransform = new THREE.Object3D()
        this._dropDirection = new THREE.Vector3()
        this._up = new THREE.Vector3(0, 1, 0)

        const surface = (roughness, options = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...options })
        const materials = {
            wood: surface(0.82), clay: surface(0.68), earth: surface(0.97),
            leaf: surface(0.73, { side: THREE.DoubleSide }), metal: surface(0.35, { metalness: 0.52 }),
            enamel: surface(0.42, { metalness: 0.19 }),
            liner: surface(0.45, { emissive: linear(0xffa85e) }),
            bulb: surface(0.34, { emissive: linear(0xffcc89) })
        }
        const geometry = {
            box: new THREE.BoxGeometry(1, 1, 1), rod: new THREE.CylinderGeometry(1, 1, 1, 8),
            round: new THREE.CylinderGeometry(1, 1, 1, 24), ball: new THREE.SphereGeometry(1, 10, 6),
            ring: new THREE.TorusGeometry(1, 0.027, 6, 28),
            pot: lathe([[0, 0.012], [0.67, 0.012], [0.74, 0.08], [0.76, 0.20], [0.92, 0.79],
                [0.965, 0.83], [1, 0.9], [1, 0.973], [0.979, 1], [0.891, 1], [0.874, 0.944], [0.87, 0.76]]),
            shade: lathe([[0.286, 0.02], [0.328, 0.003], [0.352, 0.018], [0.357, 0.045], [0.315, 0.08],
                [0.287, 0.13], [0.241, 0.19], [0.164, 0.244], [0.09, 0.27], [0.08, 0.312], [0.063, 0.312]], 36),
            can: lathe([[0, 0.0], [0.137, 0], [0.161, 0.024], [0.174, 0.105], [0.176, 0.208], [0.159, 0.282],
                [0.117, 0.323], [0.098, 0.324], [0.084, 0.309], [0.086, 0.265], [0, 0.257]]),
            handle: new THREE.TorusGeometry(0.134, 0.017, 7, 20, Math.PI * 1.25),
            rose: lathe([[0, -0.055], [0.034, -0.055], [0.038, -0.029], [0.066, 0.029], [0.067, 0.052], [0, 0.052]], 20)
        }
        for(const kind of ['leaflet', 'heart', 'split', 'petal']) geometry[kind] = bladeGeometry(kind)
        const batch = () => new Batch(geometry, materials)
        const random = seededRandom(1442)
        this._lampMaterials = [materials.liner, materials.bulb]
        this._buildPlants(batch(), random)
        this._buildWaterStation(batch, random)
        this._buildLamps(batch)
        this._buildWater(random)
        this.setLamp(true)
        this.group.updateMatrixWorld(true)
    }

    _buildPlants(batch, random)
    {
        trestle(batch, -2.20, 0.70, 1.81, 1.66, BENCH_TOP)
        trestle(batch, 2.39, 0.61, 1.35, 1.85, 1.12)
        const terra = [0xb66b4f, 0xe49a73]
        const celadon = [0x7d9e88, 0xb1c2a0]
        const buff = [0xab8c6e, 0xdfb78a]
        fern(batch, planter(batch, [-2.73, FLOOR, 1.95], 0.34, 0.34, ...terra), 0.63, random)
        fern(batch, planter(batch, [-1.41, FLOOR, 2.12], 0.18, 0.21, ...celadon), 0.37, random)
        aroid(batch, planter(batch, [-2.26, FLOOR, -1.48], 0.49, 0.49, ...terra), 0.91, 'heart', random)
        fern(batch, planter(batch, [-1.36, FLOOR, -2.02], 0.24, 0.27, ...buff), 0.41, random)
        aroid(batch, planter(batch, [2.12, FLOOR, -1.55], 0.46, 0.51, ...celadon), 0.87, 'split', random)
        fern(batch, planter(batch, [2.54, 1.12, -0.06], 0.26, 0.26, ...buff), 0.52, random)
        flowers(batch, planter(batch, [2.29, 1.12, 0.88], 0.27, 0.26, ...terra), 0.36, [0xe18d96, 0xffab9a, 0xd47781], random)
        flowers(batch, planter(batch, [2.49, FLOOR, 1.99], 0.26, 0.29, ...buff), 0.30, [0xe39459, 0xffbc81, 0xef906c], random)
        planter(batch, [2.60, FLOOR + 0.222, 0.75], 0.135, 0.15, ...terra)
        planter(batch, [2.27, FLOOR + 0.222, 0.92], 0.105, 0.122, ...terra)
        batch.build(this.group)
    }

    _buildWaterStation(batch, random)
    {
        const [x, y, z] = TRAY
        const base = batch()
        base.add('box', 'enamel', 0x5a8074, [x, y + 0.033, z], [1.01, 0.066, 0.69])
        for(const side of [-1, 1])
        {
            base.add('box', 'enamel', 0x809a89, [x + side * 0.488, y + 0.091, z], [0.045, 0.115, 0.71])
            base.add('box', 'enamel', 0x729180, [x, y + 0.091, z + side * 0.329], [0.96, 0.115, 0.044])
            base.add('box', 'metal', 0xb19870, [x + side * 0.519, y + 0.102, z], [0.084, 0.029, 0.23])
        }
        base.add('box', 'wood', 0xd9bd8e, [x - 0.26, SOIL_Y + 0.145, z - 0.24], [0.108, 0.30, 0.02], [-0.23, -0.21, -0.12])
        for(let i = 0; i < 2; i++)
            base.add('box', 'wood', 0x80694c, [x - 0.26 - i * 0.004, SOIL_Y + 0.245 - i * 0.035, z - 0.253 + i * 0.008], [0.046 - 0.014 * i, 0.011, 0.008], [-0.23, -0.21, -0.12])
        this.hitTargets.water.push(...base.build(this.group))

        this._wetSoil = new THREE.MeshStandardMaterial({ color: linear(DRY_SOIL), roughness: 0.96 })
        this._dryColor = linear(DRY_SOIL)
        this._wetColor = linear(WET_SOIL)
        const soil = new THREE.Mesh(new THREE.BoxGeometry(0.926, 0.043, 0.611), this._wetSoil)
        soil.name = 'seedling-tray-soil'
        soil.position.set(x, SOIL_Y - 0.0215, z)
        soil.receiveShadow = true
        this.group.add(soil)
        this.hitTargets.water.push(soil)

        for(const [index, [dx, dz]] of [[-0.28, 0.15], [-0.09, -0.14], [0.25, -0.15], [0.29, 0.18]].entries())
        {
            const clump = new THREE.Group()
            clump.name = `seedling-clump-${index + 1}`
            clump.position.set(x + dx, SOIL_Y, z + dz)
            const leaves = batch()
            for(let leaf = 0; leaf < 5; leaf++)
            {
                const yaw = leaf * 2.39996 + random() * 0.52
                const length = 0.108 + random() * 0.081
                const stem = [Math.cos(yaw) * 0.035, 0.08 + random() * 0.10, -Math.sin(yaw) * 0.035]
                leaves.stem('leaf', 0x78955a, [0, 0, 0], stem, 0.008)
                leaves.add('leaflet', 'leaf', [0x87b762, 0x73aa62, 0x61a270][(leaf + index) % 3], stem,
                    [length, length, length * 0.54], [0, yaw, 0.2 + random() * 0.48])
            }
            this.hitTargets.water.push(...leaves.build(clump))
            this.group.add(clump)
            this._seedlings.push(clump)
        }

        this._can = new THREE.Group()
        this._can.name = 'brass-watering-can'
        this._can.position.copy(CAN_REST)
        this._can.rotation.set(0, CAN_YAW, 0, 'YXZ')
        const can = batch()
        can.add('can', 'metal', 0xc29258, [0, 0, 0], [1, 1, 1])
        can.add('ring', 'metal', 0xe1b47c, [0, 0.049, 0], [0.171, 0.171, 0.219], [Math.PI / 2, 0, 0])
        can.add('ring', 'metal', 0xd7ad70, [0, 0.266, 0], [0.168, 0.168, 0.185], [Math.PI / 2, 0, 0])
        can.add('handle', 'metal', 0xc89a61, [-0.142, 0.191, 0], [1, 1, 1], [0, 0, Math.PI * 0.40])
        can.stem('metal', 0xd1a164, [0.124, 0.121, 0], [0.290, 0.242, 0], 0.043)
        can.stem('metal', 0xdab482, [0.277, 0.231, 0], [0.55, 0.406, 0], 0.028)
        can.add('rose', 'metal', 0xe3b678, [0.543, 0.41, 0], [1, 1, 1], [0, 0, -0.99])
        const tangent = [-0.55, 0.835]
        for(let hole = 0; hole < 7; hole++)
        {
            const offset = hole ? 0.037 : 0
            const angle = hole * TAU / 6
            can.add('ball', 'metal', 0x705940, [SPOUT.x + tangent[0] * offset * Math.cos(angle), SPOUT.y + tangent[1] * offset * Math.cos(angle), offset * Math.sin(angle)],
                [0.004, 0.007, 0.007], [0, 0, 0.58])
        }
        this.hitTargets.water.push(...can.build(this._can))
        this.group.add(this._can)
    }

    _buildLamps(batch)
    {
        for(const [index, [x, z]] of [[-1.65, 0], [1.65, -1.4]].entries())
        {
            const lamp = new THREE.Group()
            lamp.name = `warm-pendant-${index + 1}`
            const y = 2.88
            lamp.position.set(x, y, z)
            const mount = 4.6 - (4.6 - 3.15) * Math.abs(x) / 3.6 - 0.06 - y
            const parts = batch()
            parts.add('round', 'metal', 0xa47b51, [0, mount, 0], [0.083, 0.058, 0.083])
            parts.add('rod', 'metal', 0x5e584e, [0, (mount + 0.32) / 2, 0], [0.018, mount - 0.32, 0.018])
            parts.add('round', 'metal', 0xba915e, [0, 0.309, 0], [0.081, 0.101, 0.081])
            parts.add('shade', 'enamel', 0x83a294, [0, 0, 0], [1, 1, 1])
            parts.add('ring', 'metal', 0xc2945f, [0, 0.052, 0], [0.347, 0.347, 0.47], [Math.PI / 2, 0, 0])
            parts.add('ring', 'liner', 0xeeb277, [0, 0.023, 0], [0.346, 0.346, 0.44], [Math.PI / 2, 0, 0])
            parts.add('round', 'liner', 0xf8ca8d, [0, 0.016, 0], [0.287, 0.027, 0.287])
            parts.add('ball', 'bulb', 0xffdfaa, [0, -0.03, 0], [0.098, 0.105, 0.098])
            this.hitTargets.lamp.push(...parts.build(lamp))
            this.group.add(lamp)
            this.lightPositions.push(new THREE.Vector3(x, y - 0.22, z))
        }
    }

    _buildWater(random)
    {
        const geometry = new THREE.SphereGeometry(1, 6, 4)
        const material = new THREE.MeshStandardMaterial({ color: linear(0xbbe9ef), roughness: 0.22,
            emissive: linear(0x87c9dc), emissiveIntensity: 0.65 })
        const count = 38
        this._drops = new THREE.InstancedMesh(geometry, material, count * 2)
        this._drops.name = 'watering-stream-and-splashes'
        this._drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this._drops.count = 0
        this._drops.visible = false
        this.group.add(this._drops)
        const orientation = new THREE.Euler(0, CAN_YAW, CAN_TILT, 'YXZ')
        const nozzle = SPOUT.clone().applyEuler(orientation).add(CAN_REST).add(CAN_LIFT)
        this._dropsTimeline = Array.from({ length: count }, (_, i) => ({
            emission: THREE.MathUtils.lerp(POUR_START, POUR_END, i / (count - 1)),
            flight: 0.225 + random() * 0.11,
            size: 0.013 + random() * 0.009,
            source: nozzle.clone().add(new THREE.Vector3((random() - 0.5) * 0.055, (random() - 0.5) * 0.042, (random() - 0.5) * 0.054)),
            target: new THREE.Vector3(TRAY[0] - 0.05 + (random() - 0.5) * 0.43, SOIL_Y, TRAY[2] - 0.07 + (random() - 0.5) * 0.37),
            splash: (random() - 0.5) * 0.17
        }))
    }

    setLamp(on)
    {
        const [liner, bulb] = this._lampMaterials
        liner.emissiveIntensity = on ? 0.61 : 0
        bulb.emissiveIntensity = on ? 1.28 : 0
    }

    startWatering()
    {
        if(this.watering) return false
        this._elapsed = 0
        this.watering = true
        return true
    }

    _animateDrops(time)
    {
        const object = this._dropTransform
        let active = 0
        this._dropsTimeline.forEach(({ emission, flight, size, source, target, splash }, index) =>
        {
            const t = (time - emission) / flight
            if(t < 0) return
            if(t < 1)
            {
                // A short, shallow arc begins at the rose; gravity steepens the descent.
                const arc = 0.72
                object.position.lerpVectors(source, target, t)
                object.position.y += arc * t * (1 - t)
                this._dropDirection.subVectors(target, source)
                this._dropDirection.y += arc * (1 - 2 * t)
                object.quaternion.setFromUnitVectors(this._up, this._dropDirection.normalize())
                object.scale.set(size, size * (1.44 + t * 0.42), size)
            }
            else
            {
                const bounce = (time - emission - flight) / 0.15
                if(index % 2 || bounce >= 1) return
                object.position.copy(target)
                object.position.x += splash * bounce
                object.position.z += Math.abs(splash) * bounce * 0.47
                object.position.y += 0.22 * bounce * (1 - bounce)
                object.quaternion.identity()
                object.scale.setScalar(size * (0.75 - 0.47 * bounce))
            }
            object.updateMatrix()
            this._drops.setMatrixAt(active++, object.matrix)
        })
        this._drops.count = active
        this._drops.visible = active > 0
        if(active) this._drops.instanceMatrix.needsUpdate = true
    }

    _finishWatering()
    {
        this._can.position.copy(CAN_REST)
        this._can.rotation.z = 0
        this._can.updateMatrixWorld(true)
        this._drops.count = 0
        this._drops.visible = false
        for(const clump of this._seedlings) clump.rotation.set(0, 0, 0)
        this._wetSoil.color.copy(this._wetColor)
        this._wetSoil.roughness = 0.68
        this.watering = false
    }

    update(seconds = 0, reducedMotion = false)
    {
        if(!this.watering) return
        if(Number.isFinite(seconds) && seconds > 0) this._elapsed += seconds
        if(reducedMotion || this._elapsed + 1e-9 >= WATER_DURATION)
        {
            this._finishWatering()
            return
        }

        const t = this._elapsed
        const rise = smooth(t, 0, 0.47) * (1 - smooth(t, 1.49, WATER_DURATION))
        const tilt = smooth(t, 0.23, POUR_START) * (1 - smooth(t, POUR_END, 1.81))
        this._can.position.copy(CAN_REST).addScaledVector(CAN_LIFT, rise)
        this._can.rotation.z = CAN_TILT * tilt
        this._can.updateMatrixWorld(true)
        this._animateDrops(t)

        const wet = smooth(t, 0.89, 1.58)
        // Soil stays damp between passes; a new pour only adds moisture.
        this._wetSoil.roughness = Math.min(this._wetSoil.roughness, THREE.MathUtils.lerp(0.96, 0.68, wet))
        this._wetSoil.color.lerpColors(this._dryColor, this._wetColor, (0.96 - this._wetSoil.roughness) / 0.28)
        this._seedlings.forEach((clump, index) =>
        {
            const impact = t - 0.87 - index * 0.068
            const response = smooth(impact, 0, 0.09) * (1 - smooth(impact, 0.35, 0.91))
            clump.rotation.x = 0.10 * response * Math.sin(impact * 24 + index)
            clump.rotation.z = 0.12 * response * Math.cos(impact * 22 + index)
        })
    }
}
