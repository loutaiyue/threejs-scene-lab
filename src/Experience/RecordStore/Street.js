import * as THREE from 'three'

const TAU = Math.PI * 2
const UP = new THREE.Vector3(0, 1, 0)
const srgb = (hex) => new THREE.Color(hex).convertSRGBToLinear()

/**
 * Asset-free street furniture for the rain-alley record store, in Y-up meters.
 * The caller attaches group and disposes its geometries, materials and textures.
 * Lighting, rain, interaction listeners and the render loop belong to the host.
 */
export default class Street
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'record-store-street'
        // Match the host's rain ripple planes: sidewalk 0.13, asphalt 0.035.
        this.group.position.y = 0.13
        this.anchors = { rain: new THREE.Vector3(4.95, 3.21, 3.32) }
        this.hitTargets = { rain: null }
        this._resources()
        this._pavement()
        this._bicycle()
        this._bench()
        this._sandwichBoard()
        this._umbrella()
        this._plants()
        this._streetlamp()
        this._batch(this.group)
        this.group.updateMatrixWorld(true)
    }

    _resources()
    {
        const standard = (name, color, roughness = 0.65, metalness = 0.05) =>
        {
            const material = new THREE.MeshStandardMaterial({ color: srgb(color), roughness, metalness })
            material.name = 'record-street-' + name
            return material
        }
        const flat = (name, color, opacity) =>
        {
            const material = new THREE.MeshBasicMaterial({
                color: srgb(color), transparent: true, opacity, depthWrite: false,
                polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2
            })
            material.name = 'record-street-' + name
            return material
        }
        this.materials = {
            foundation: standard('cut-slate-base', 0x192c36, 0.82),
            mortar: standard('petrol-grout', 0x1d363d, 0.70),
            tile: standard('wet-paver-variation', 0xffffff, 0.33, 0.16),
            curb: standard('curbstone-variation', 0xffffff, 0.65),
            asphalt: standard('wet-asphalt', 0x1e2d35, 0.43, 0.08),
            metal: standard('blackened-metal', 0x25383e, 0.46, 0.55),
            grate: standard('drain-iron', 0x15252c, 0.53, 0.45),
            steel: standard('brushed-nickel', 0x8eaaa9, 0.32, 0.75),
            teal: standard('bicycle-enamel', 0x39958f, 0.34, 0.35),
            mustard: standard('ochre-enamel', 0xcca355, 0.42, 0.24),
            rubber: standard('tire-rubber', 0x202a2d, 0.91),
            leather: standard('saddle-leather', 0x805844, 0.82),
            wood: standard('oiled-timber-variation', 0xffffff, 0.67),
            woodDark: standard('wood-endgrain', 0x513b32, 0.81),
            brass: standard('aged-brass', 0xb38c58, 0.40, 0.62),
            chalkboard: standard('chalkboard', 0x192f33, 0.88),
            coral: standard('umbrella-coral', 0xb95a57, 0.77),
            coralDark: standard('umbrella-alternate-gore', 0x98484b, 0.79),
            coralEdge: standard('umbrella-piping', 0xdf8e7a, 0.72),
            terracotta: standard('unglazed-terracotta', 0xb9765d, 0.92),
            rosePot: standard('dusty-rose-pot', 0xa77877, 0.76),
            petrolPot: standard('petrol-planter', 0x376061, 0.53),
            soil: standard('potting-soil', 0x302b29, 1),
            leaf: standard('leaf-variation', 0xffffff, 0.86),
            vine: standard('vine-stems', 0x4b6552, 0.91),
            paint: flat('worn-road-ivory', 0xdfd2af, 0.67),
            water: flat('puddle-cool', 0x86adb2, 0.12),
            waterAmber: flat('puddle-warm', 0xd4a472, 0.13),
            sheen: flat('puddle-edge', 0xc4d3cd, 0.14),
            lampPool: flat('lamp-pool', 0xe3af6d, 0.055)
        }
        this.materials.coral.side = THREE.DoubleSide
        this.materials.coralDark.side = THREE.DoubleSide
        this.materials.bulb = standard('amber-bulb', 0xffda9c, 0.32)
        this.materials.bulb.emissive.copy(srgb(0xffb85e))
        this.materials.bulb.emissiveIntensity = 1.7
        this.materials.glass = new THREE.MeshStandardMaterial({
            name: 'record-street-lantern-glass', color: srgb(0xe3b976), roughness: 0.26,
            transparent: true, opacity: 0.20, depthWrite: false,
            emissive: srgb(0xe9ad58), emissiveIntensity: 0.25, side: THREE.DoubleSide
        })
        this.geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
            sphere: new THREE.SphereGeometry(1, 12, 8),
            disc: new THREE.CircleGeometry(1, 40),
            plane: new THREE.PlaneGeometry(1, 1),
            leaf: new THREE.SphereGeometry(1, 8, 5),
            tire: new THREE.TorusGeometry(0.445, 0.042, 8, 40),
            rim: new THREE.TorusGeometry(0.401, 0.013, 5, 40),
            hub: new THREE.CylinderGeometry(0.051, 0.051, 0.16, 12),
            pot: new THREE.CylinderGeometry(1, 0.76, 1, 18, 1, true),
            ring: new THREE.TorusGeometry(1, 0.07, 6, 24)
        }
    }

    _mesh(parent, geometry, material, position, scale, rotation)
    {
        const mesh = new THREE.Mesh(geometry, material)
        if(position) mesh.position.set(...position)
        if(scale) mesh.scale.set(...scale)
        if(rotation) mesh.rotation.set(...rotation)
        mesh.castShadow = !material.transparent
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
    }

    _box(parent, material, position, scale, yaw = 0, tint)
    {
        const mesh = this._mesh(parent, this.geometries.box, material, position, scale, [0, yaw, 0])
        if(tint !== undefined) mesh.userData.tint = tint
        return mesh
    }

    _rod(parent, material, start, end, radius = 0.025)
    {
        const a = new THREE.Vector3(...start)
        const b = new THREE.Vector3(...end)
        const direction = b.clone().sub(a)
        const mesh = this._mesh(parent, this.geometries.cylinder, material,
            a.add(b).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        mesh.quaternion.setFromUnitVectors(UP, direction.normalize())
        return mesh
    }

    _curve(parent, points, radius, material, segments = 20)
    {
        const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
        return this._mesh(parent, new THREE.TubeGeometry(curve, segments, radius, 5, false), material)
    }

    _footprint(points, depth)
    {
        const shape = new THREE.Shape()
        points.forEach(([x, z], index) => index === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z))
        shape.closePath()
        const geometry = depth
            ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 })
            : new THREE.ShapeGeometry(shape)
        geometry.rotateX(-Math.PI / 2)
        if(depth) geometry.translate(0, -depth, 0)
        return geometry
    }

    _pavement()
    {
        const group = new THREE.Group()
        group.name = 'chamfered-city-block-and-wet-pavement'
        this.group.add(group)
        const m = this.materials
        const outline = [[-7, -5.5], [6.2, -5.5], [7, -4.7], [7, 4.6], [6.1, 5.5], [-6.3, 5.5], [-7, 4.8]]
        this._mesh(group, this._footprint(outline, 0.34), m.foundation, [0, -0.10, 0])
        const sidewalk = [[-7, -5.5], [6.2, -5.5], [7, -4.7], [7, 3.90], [-7, 3.90]]
        this._mesh(group, this._footprint(sidewalk, 0.082), m.mortar, [0, -0.018, 0])
        const roadway = [[-7, 3.91], [7, 3.91], [7, 4.6], [6.1, 5.5], [-6.3, 5.5], [-7, 4.8]]
        this._mesh(group, this._footprint(roadway), m.asphalt, [0, -0.095, 0])

        // A running bond remains an architectural grid, with a clear shop floor.
        const tileTints = [0x45636a, 0x3e5a62, 0x4a656a, 0x536c70, 0x3c555e, 0x49626a, 0x425e65]
        const tileWidth = 0.74
        const tileDepth = 0.49
        for(let row = 0; row < 19; row++)
        {
            const z = -5.5 + tileDepth * (row + 0.5)
            const shift = row % 2 ? tileWidth / 2 : 0
            for(let column = -1; column < 20; column++)
            {
                const left = Math.max(-7, -7 + column * tileWidth + shift)
                const right = Math.min(7, -7 + (column + 1) * tileWidth + shift)
                if(right - left < 0.10) continue
                const x = (left + right) / 2
                if(x > 6.13 && z < -4.65 && right > 6.2 + (z - 0.245 + 5.5)) continue
                if(x > -3.82 && x < 3.74 && z > -2.24 && z < 2.14) continue
                this._box(group, m.tile, [x, -0.010, z], [right - left - 0.016, 0.016, tileDepth - 0.016], 0,
                    tileTints[(row * 3 + column * 5 + 70) % tileTints.length])
            }
        }

        for(let index = 0; index < 21; index++)
        {
            const x = -6.66 + index * 0.666
            this._box(group, m.curb, [x, -0.0525, 3.90], [0.648, 0.105, 0.19], 0,
                [0x7b8985, 0x687d7c, 0x8c9690, 0x718380][index % 4])
        }
        this._box(group, m.metal, [0, -0.379, 5.493], [12.55, 0.034, 0.006])
        for(const x of [-4.9, -1.75, 1.40, 4.55])
        {
            const dash = this._mesh(group, this.geometries.plane, m.paint,
                [x, -0.090, 4.92], [1.45, 0.095, 1], [-Math.PI / 2, 0, 0])
            dash.name = 'worn-cream-lane-marking'
        }
        // Fine breaks in the paint are geometry sharing the asphalt material.
        for(const [x, z] of [[-5.12, 4.93], [-1.40, 4.91], [1.20, 4.94], [4.74, 4.89]])
            this._box(group, m.asphalt, [x, -0.088, z], [0.016, 0.003, 0.10], 0.24)
        for(const x of [-4.10, 2.45]) this._drain(group, x, 3.70)
        this._drain(group, -3.99, -1.4, Math.PI / 2)

        const puddles = [
            [-5.58, 3.21, 0.81, 0.27, 0.16, true, false],
            [-3.15, 4.42, 1.18, 0.22, -0.10, false, true],
            [2.60, 4.60, 0.97, 0.25, 0.10, false, true],
            [5.45, 3.28, 0.71, 0.25, -0.44, false, false],
            [-4.76, 1.25, 0.45, 0.18, 0.33, false, false],
            [0.15, 3.35, 0.63, 0.15, -0.15, true, false],
            [5.83, 4.28, 0.54, 0.18, -0.22, true, true]
        ]
        for(const [x, z, width, depth, yaw, warm, road] of puddles)
        {
            const water = this._mesh(group, this.geometries.disc, warm ? m.waterAmber : m.water,
                [x, road ? -0.086 : 0.006, z], [width, depth, 1], [-Math.PI / 2, 0, yaw])
            water.name = 'quiet-shallow-puddle'
            water.receiveShadow = false
        }
        // Narrow, broken highlights suggest water without a reflection pass.
        for(const [x, y, z, width] of [[-5.60, 0.009, 3.27, 0.57], [-3.30, -0.082, 4.46, 0.78], [5.40, 0.009, 3.30, 0.43]])
            this._mesh(group, this.geometries.plane, m.sheen, [x, y, z], [width, 0.014, 1], [-Math.PI / 2, 0, 0.12])
    }

    _drain(parent, x, z, yaw = 0)
    {
        const drain = new THREE.Group()
        drain.name = 'cast-iron-rain-gutter-grate'
        drain.position.set(x, 0, z)
        drain.rotation.y = yaw
        parent.add(drain)
        this._box(drain, this.materials.metal, [0, -0.001, 0], [0.68, 0.024, 0.25])
        this._box(drain, this.materials.grate, [0, 0.012, 0], [0.59, 0.009, 0.18])
        for(let index = 0; index < 9; index++)
            this._box(drain, this.materials.steel, [-0.266 + index * 0.0665, 0.018, 0], [0.024, 0.012, 0.17])
        for(const boltX of [-0.305, 0.305])
            this._mesh(drain, this.geometries.cylinder, this.materials.brass, [boltX, 0.019, 0], [0.014, 0.008, 0.014])
    }

    _bicycle()
    {
        const bicycle = new THREE.Group()
        bicycle.name = 'vintage-teal-city-bicycle'
        bicycle.position.set(-4.43, 0.012, 0.26)
        bicycle.rotation.y = Math.PI / 2
        this.group.add(bicycle)
        const lean = new THREE.Group()
        lean.rotation.x = 0.105
        bicycle.add(lean)
        const m = this.materials
        const g = this.geometries
        const rear = [-0.77, 0.49, 0]
        const front = [0.83, 0.49, 0]
        for(const axle of [rear, front])
        {
            this._mesh(lean, g.tire, m.rubber, axle)
            this._mesh(lean, g.rim, m.steel, axle)
            this._mesh(lean, g.hub, m.brass, axle, null, [Math.PI / 2, 0, 0])
            for(let spoke = 0; spoke < 16; spoke++)
            {
                const angle = spoke / 16 * TAU
                this._rod(lean, m.steel, [axle[0], axle[1], 0.018 * (spoke % 2 ? 1 : -1)],
                    [axle[0] + Math.cos(angle) * 0.40, axle[1] + Math.sin(angle) * 0.40, 0], 0.0055)
            }
            // Partial fenders, rather than another complete ring, leave the tire readable.
            const fender = new THREE.TorusGeometry(0.498, 0.022, 5, 28, Math.PI * 1.07)
            const mesh = this._mesh(lean, fender, m.mustard, axle)
            mesh.rotation.z = -0.04
        }
        const crank = [-0.12, 0.43, 0]
        const seat = [-0.35, 1.12, 0]
        const headLow = [0.51, 0.98, 0]
        const headHigh = [0.43, 1.27, 0]
        for(const [a, b] of [[rear, seat], [rear, crank], [crank, seat], [seat, headHigh], [crank, headLow], [headLow, headHigh]])
            this._rod(lean, m.teal, a, b, 0.035)
        // Paired fork and seat stays give the frame real depth from both sides.
        for(const side of [-0.068, 0.068])
        {
            this._rod(lean, m.teal, [0.50, 1.03, side], [0.83, 0.49, side], 0.024)
            this._rod(lean, m.teal, [-0.35, 1.08, side], [-0.77, 0.49, side], 0.017)
            this._rod(lean, m.steel, [-0.77, 0.49, side], [-0.84, 1.02, side], 0.010)
        }
        this._rod(lean, m.steel, seat, [-0.39, 1.30, 0], 0.021)
        this._mesh(lean, g.sphere, m.leather, [-0.43, 1.32, 0], [0.19, 0.055, 0.13])
        this._rod(lean, m.steel, headHigh, [0.40, 1.47, 0], 0.025)
        this._curve(lean, [[0.40, 1.47, 0], [0.30, 1.48, -0.19], [0.20, 1.43, -0.27]], 0.021, m.steel, 10)
        this._curve(lean, [[0.40, 1.47, 0], [0.30, 1.48, 0.19], [0.20, 1.43, 0.27]], 0.021, m.steel, 10)
        for(const side of [-1, 1])
            this._rod(lean, m.leather, [0.20, 1.43, side * 0.27], [0.34, 1.45, side * 0.27], 0.033)
        this._mesh(lean, g.sphere, m.brass, [0.30, 1.51, 0.14], [0.046, 0.027, 0.046])
        // Brake cable, headlamp, chain guard, pedals and rear luggage rack.
        this._curve(lean, [[0.25, 1.43, -0.22], [0.60, 1.22, -0.13], [0.55, 0.99, -0.08]], 0.006, m.rubber, 16)
        this._mesh(lean, g.sphere, m.mustard, [0.63, 1.14, 0], [0.083, 0.073, 0.073])
        this._mesh(lean, g.sphere, m.bulb, [0.699, 1.14, 0], [0.016, 0.051, 0.051])
        this._mesh(lean, g.sphere, m.mustard, [-0.38, 0.47, -0.074], [0.49, 0.15, 0.029])
        this._rod(lean, m.steel, [-0.12, 0.43, -0.10], [0.02, 0.29, -0.10], 0.021)
        this._rod(lean, m.steel, [-0.12, 0.43, 0.10], [-0.26, 0.57, 0.10], 0.021)
        this._box(lean, m.rubber, [0.02, 0.29, -0.16], [0.13, 0.043, 0.12])
        this._box(lean, m.rubber, [-0.26, 0.57, 0.16], [0.13, 0.043, 0.12])
        for(const side of [-0.13, 0.13])
        {
            this._rod(lean, m.metal, [-0.78, 0.51, side], [-0.93, 1.10, side], 0.012)
            this._rod(lean, m.metal, [-0.35, 1.09, side], [-1.05, 1.09, side], 0.014)
        }
        for(let index = 0; index < 4; index++)
            this._rod(lean, m.metal, [-0.94 + index * 0.15, 1.09, -0.13], [-0.94 + index * 0.15, 1.09, 0.13], 0.012)
        this._box(lean, m.leather, [-0.82, 0.87, -0.18], [0.29, 0.32, 0.12])
        this._box(lean, m.mustard, [-0.82, 1.025, -0.19], [0.31, 0.035, 0.14])
        for(const x of [-0.9, -0.73])
            this._box(lean, m.brass, [x, 0.89, -0.247], [0.025, 0.055, 0.012])
        this._rod(lean, m.metal, [-0.27, 0.48, 0], [-0.47, 0.015, -0.20], 0.017)
    }

    _bench()
    {
        const bench = new THREE.Group()
        bench.name = 'oiled-timber-sidewalk-bench'
        bench.position.set(-5.63, 0, -2.05)
        bench.rotation.y = -Math.PI / 2
        this.group.add(bench)
        const m = this.materials
        const timber = [0x9b7451, 0xb08a60, 0x8c6549, 0xa47d55, 0xb18d63]
        for(let slat = 0; slat < 4; slat++)
        {
            this._box(bench, m.wood, [0, 0.54, -0.225 + slat * 0.15], [2.12, 0.075, 0.13], 0, timber[slat])
            const back = this._box(bench, m.wood, [0, 0.82 + slat * 0.14, -0.32 - slat * 0.026], [2.12, 0.115, 0.055], 0, timber[(slat + 2) % 5])
            back.rotation.x = -0.16
        }
        for(const x of [-0.77, 0.77])
        {
            this._rod(bench, m.metal, [x, 0.04, -0.31], [x, 0.61, -0.23], 0.040)
            this._rod(bench, m.metal, [x, 0.04, 0.33], [x, 0.61, 0.22], 0.040)
            this._rod(bench, m.metal, [x, 0.49, -0.28], [x, 0.49, 0.30], 0.035)
            this._rod(bench, m.metal, [x, 0.5, -0.27], [x, 1.36, -0.43], 0.030)
            this._curve(bench, [[x, 0.61, 0.24], [x, 0.83, 0.25], [x, 0.87, -0.20], [x, 0.99, -0.35]], 0.027, m.metal, 14)
            for(const z of [-0.31, 0.33]) this._box(bench, m.metal, [x, 0.025, z], [0.18, 0.045, 0.14])
            for(let slat = 0; slat < 4; slat++)
                this._mesh(bench, this.geometries.cylinder, m.brass, [x, 0.584, -0.225 + slat * 0.15], [0.012, 0.008, 0.012])
        }
        this._rod(bench, m.metal, [-0.77, 0.28, 0], [0.77, 0.28, 0], 0.026)
        // A slim sleeve on the seat hints at the shop without occupying its entrance.
        this._box(bench, m.rosePot, [0.52, 0.596, -0.03], [0.40, 0.028, 0.39], -0.18)
        this._mesh(bench, this.geometries.disc, m.chalkboard, [0.52, 0.613, -0.03], [0.14, 0.14, 1], [-Math.PI / 2, 0, 0])
        this._mesh(bench, this.geometries.disc, m.mustard, [0.52, 0.614, -0.03], [0.044, 0.044, 1], [-Math.PI / 2, 0, 0])
    }

    _boardTexture()
    {
        if(typeof document === 'undefined') return null
        const canvas = document.createElement('canvas')
        canvas.width = 512
        canvas.height = 768
        const context = canvas.getContext('2d')
        if(!context) return null
        context.fillStyle = '#1d3337'
        context.fillRect(0, 0, 512, 768)
        context.strokeStyle = '#d6c6a3'
        context.lineWidth = 3
        context.strokeRect(25, 25, 462, 718)
        context.strokeStyle = '#af8e63'
        context.lineWidth = 1
        context.strokeRect(33, 33, 446, 702)
        context.textAlign = 'center'
        context.fillStyle = '#d6c6a3'
        context.font = '22px sans-serif'
        context.fillText('33 1/3 RPM  ·  EVERYDAY RECORDS', 256, 87)
        context.strokeStyle = '#cca355'
        context.lineWidth = 3
        for(const radius of [49, 37, 27, 6])
        {
            context.beginPath()
            context.arc(256, 163, radius, 0, TAU)
            context.stroke()
        }
        context.fillStyle = '#e9debd'
        context.font = 'bold 94px Georgia, serif'
        context.fillText('SIDE A', 256, 316)
        context.fillStyle = '#d18f7c'
        context.font = 'bold 69px Georgia, serif'
        context.fillText('TAKE IT', 256, 423)
        context.fillText('SLOW', 256, 506)
        context.strokeStyle = '#ccb992'
        context.lineWidth = 2
        context.beginPath()
        context.moveTo(102, 551)
        context.bezierCurveTo(180, 540, 337, 560, 410, 548)
        context.stroke()
        context.fillStyle = '#d6c6a3'
        context.font = '23px sans-serif'
        context.fillText('A LITTLE MUSIC FOR THE RAIN', 256, 606)
        context.font = '19px sans-serif'
        context.fillText('OPEN  ·  UNTIL LATE', 256, 658)
        context.fillStyle = '#bda781'
        context.fillText('COME IN.  STAY A WHILE.', 256, 701)
        const texture = new THREE.CanvasTexture(canvas)
        texture.name = 'record-street-side-a-chalk-lettering'
        texture.encoding = THREE.sRGBEncoding
        texture.anisotropy = 4
        return texture
    }

    _sandwichBoard()
    {
        const board = new THREE.Group()
        board.name = 'side-a-take-it-slow-sidewalk-board'
        board.position.set(3.52, 0.015, 3.12)
        board.rotation.y = -0.31
        this.group.add(board)
        const m = this.materials
        for(const side of [-1, 1])
        {
            const face = new THREE.Group()
            face.position.set(0, 0.66, side * 0.20)
            face.rotation.x = side * 0.18
            board.add(face)
            this._box(face, m.wood, [0, 0, 0], [0.90, 1.16, 0.055], 0, 0xa77e55)
            this._box(face, m.chalkboard, [0, 0, side * 0.033], [0.75, 0.98, 0.018])
            for(const x of [-0.415, 0.415])
                this._box(face, m.wood, [x, -0.13, 0], [0.065, 1.42, 0.075], 0, 0x9a704e)
            if(side === 1)
            {
                const signMaterial = new THREE.MeshStandardMaterial({
                    name: 'record-street-lettered-sign', color: srgb(0xffffff), map: this._boardTexture(), roughness: 0.89
                })
                const lettering = this._mesh(face, this.geometries.plane, signMaterial, [0, 0, 0.044], [0.73, 0.96, 1])
                lettering.name = 'canvas-side-a-take-it-slow'
            }
        }
        this._rod(board, m.brass, [-0.46, 1.28, 0], [0.46, 1.28, 0], 0.035)
        for(const x of [-0.43, 0.43])
        {
            this._curve(board, [[x, 0.44, -0.27], [x, 0.39, 0], [x, 0.44, 0.27]], 0.010, m.brass, 8)
            this._mesh(board, this.geometries.sphere, m.brass, [x, 1.28, 0], [0.049, 0.049, 0.049])
        }
    }

    _umbrella()
    {
        const umbrella = new THREE.Group()
        umbrella.name = 'rain-toggle-coral-umbrella'
        umbrella.userData.explorationTarget = 'rain'
        umbrella.position.set(4.95, 0, 3.32)
        this.group.add(umbrella)
        this.hitTargets.rain = umbrella
        const m = this.materials
        const stand = this._mesh(umbrella, this.geometries.cylinder, m.metal, [0, 0.045, 0], [0.23, 0.09, 0.23])
        stand.name = 'umbrella-weighted-foot'
        this._mesh(umbrella, this.geometries.cylinder, m.brass, [0, 0.12, 0], [0.053, 0.12, 0.053])
        const tilted = new THREE.Group()
        tilted.name = 'tilted-eight-panel-canopy'
        tilted.position.y = 0.12
        tilted.rotation.set(0.08, 0.16, -0.09)
        umbrella.add(tilted)
        this._rod(tilted, m.woodDark, [0, 0, 0], [0, 2.78, 0], 0.021)
        this._mesh(tilted, this.geometries.cylinder, m.brass, [0, 2.24, 0], [0.042, 0.12, 0.042])
        this._mesh(tilted, this.geometries.sphere, m.brass, [0, 2.80, 0], [0.040, 0.065, 0.040])
        const rings = 7
        const across = 5
        for(let panel = 0; panel < 8; panel++)
        {
            const positions = []
            const uvs = []
            const indices = []
            const firstAngle = panel / 8 * TAU
            const panelAngle = TAU / 8
            for(let ring = 0; ring <= rings; ring++)
            {
                const t = ring / rings
                for(let segment = 0; segment <= across; segment++)
                {
                    const u = segment / across
                    const angle = firstAngle + u * panelAngle
                    // A peaked, gently bowed canopy and scalloped fabric edges.
                    const radius = t * (1.02 - Math.sin(u * Math.PI) * 0.035 * t)
                    const y = 2.76 - 0.19 * t - 0.20 * t * t + Math.sin(u * Math.PI) * 0.07 * t * t
                    positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
                    uvs.push(u, t)
                    if(ring < rings && segment < across)
                    {
                        const a = ring * (across + 1) + segment
                        const b = a + across + 1
                        indices.push(a, a + 1, b, a + 1, b + 1, b)
                    }
                }
            }
            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
            geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
            geometry.setIndex(indices)
            geometry.computeVertexNormals()
            const fabric = this._mesh(tilted, geometry, panel % 2 ? m.coralDark : m.coral)
            fabric.name = 'coral-umbrella-fabric-gore-' + (panel + 1)
            const radialPoint = (radius, y) => [Math.cos(firstAngle) * radius, y, Math.sin(firstAngle) * radius]
            this._curve(tilted, [radialPoint(0.025, 2.745), radialPoint(0.36, 2.66), radialPoint(0.74, 2.51), radialPoint(1.02, 2.37)], 0.009, m.coralEdge, 12)
            this._rod(tilted, m.brass, [0, 2.24, 0], radialPoint(0.59, 2.54), 0.009)
            this._mesh(tilted, this.geometries.sphere, m.coralEdge, radialPoint(1.02, 2.37), [0.022, 0.022, 0.022])
        }
        // Short stitched tie hangs from the ferrule rather than a moving particle.
        this._curve(tilted, [[0.035, 1.09, 0], [0.11, 0.98, 0.02], [0.08, 0.88, 0.04]], 0.013, m.coralDark, 8)
    }

    _pot(parent, x, z, radius, height, material)
    {
        const pot = new THREE.Group()
        pot.position.set(x, 0, z)
        pot.name = 'sidewalk-plant-pot'
        parent.add(pot)
        this._mesh(pot, this.geometries.pot, material, [0, height / 2, 0], [radius, height, radius])
        this._mesh(pot, this.geometries.ring, material, [0, height, 0], [radius, radius, radius], [Math.PI / 2, 0, 0])
        this._mesh(pot, this.geometries.disc, this.materials.soil, [0, height - 0.034, 0], [radius * 0.93, radius * 0.93, 1], [-Math.PI / 2, 0, 0])
        // A narrow heel makes the taper read against the wet paving.
        this._mesh(pot, this.geometries.cylinder, material, [0, 0.026, 0], [radius * 0.77, 0.052, radius * 0.77])
        return pot
    }

    _leaf(parent, position, size, angle, tint, tilt = 0.5)
    {
        const leaf = this._mesh(parent, this.geometries.leaf, this.materials.leaf, position,
            [size * 0.38, size, size * 0.12], [tilt, angle, 0.28])
        leaf.userData.tint = tint
        return leaf
    }

    _plants()
    {
        const greenery = new THREE.Group()
        greenery.name = 'wall-side-muted-green-planters'
        this.group.add(greenery)
        const m = this.materials
        const greens = [0x607c60, 0x779077, 0x466b59, 0x809578, 0x526f59]
        const large = this._pot(greenery, 6.05, 1.45, 0.35, 0.49, m.petrolPot)
        for(let stem = 0; stem < 9; stem++)
        {
            const angle = stem / 9 * TAU + 0.2
            const height = 0.88 + (stem % 3) * 0.23
            const x = Math.sin(angle) * 0.23
            const z = Math.cos(angle) * 0.23
            this._rod(large, m.vine, [0, 0.47, 0], [x, height + 0.20, z], 0.012)
            for(let level = 0; level < 3; level++)
            {
                const side = level % 2 ? -1 : 1
                this._leaf(large, [x + Math.cos(angle) * side * 0.11, 0.70 + level * 0.22 + (stem % 3) * 0.08, z + Math.sin(angle) * side * 0.11],
                    0.24 + (stem % 2) * 0.045, angle + side * 0.7, greens[(stem + level) % 5], side * 0.65)
            }
        }
        const small = this._pot(greenery, -4.18, -1.58, 0.22, 0.31, m.terracotta)
        for(let leaf = 0; leaf < 12; leaf++)
        {
            const angle = leaf / 12 * TAU
            this._leaf(small, [Math.cos(angle) * 0.12, 0.50 + (leaf % 3) * 0.06, Math.sin(angle) * 0.12],
                0.22, angle, greens[leaf % 5], 0.52 + leaf % 2 * 0.25)
        }
        const fern = this._pot(greenery, -5.76, -3.56, 0.27, 0.37, m.rosePot)
        for(let frond = 0; frond < 7; frond++)
        {
            const angle = frond / 7 * TAU
            this._curve(fern, [[0, 0.36, 0], [Math.cos(angle) * 0.18, 0.80, Math.sin(angle) * 0.18], [Math.cos(angle) * 0.39, 0.71, Math.sin(angle) * 0.39]], 0.009, m.vine, 10)
            for(let leaf = 0; leaf < 4; leaf++)
                this._leaf(fern, [Math.cos(angle) * (0.10 + leaf * 0.07), 0.59 + Math.sin(leaf / 4 * Math.PI) * 0.18, Math.sin(angle) * (0.10 + leaf * 0.07)],
                    0.11, angle + 0.6, greens[(frond + leaf) % 5], 0.88)
        }
        // Low wall-side pots avoid assumptions about another agent's facade.
        const ivy = this._pot(greenery, 4.12, -1.45, 0.24, 0.42, m.terracotta)
        for(let vine = 0; vine < 4; vine++)
        {
            const angle = vine / 4 * TAU + 0.3
            const dx = Math.cos(angle)
            const dz = Math.sin(angle)
            this._curve(ivy, [[0, 0.45, 0], [dx * 0.24, 0.50, dz * 0.24], [dx * 0.32, 0.15, dz * 0.32]], 0.008, m.vine, 12)
            for(let leaf = 0; leaf < 5; leaf++)
                this._leaf(ivy, [dx * (0.08 + leaf * 0.055), 0.46 - leaf * 0.055, dz * (0.08 + leaf * 0.055)],
                    0.09, angle + leaf * 0.8, greens[(vine + leaf) % 5], 1.0)
        }
    }

    _streetlamp()
    {
        const lamp = new THREE.Group()
        lamp.name = 'old-amber-alley-streetlamp'
        lamp.position.set(-6.14, 0, 2.30)
        this.group.add(lamp)
        const m = this.materials
        const g = this.geometries
        this._mesh(lamp, g.cylinder, m.metal, [0, 0.10, 0], [0.21, 0.20, 0.21])
        this._mesh(lamp, g.cylinder, m.metal, [0, 0.29, 0], [0.13, 0.27, 0.13])
        this._mesh(lamp, g.cylinder, m.metal, [0, 1.99, 0], [0.049, 3.28, 0.049])
        for(const y of [0.44, 3.29, 3.46])
            this._mesh(lamp, g.cylinder, m.brass, [0, y, 0], [0.075, 0.045, 0.075])
        this._box(lamp, m.metal, [0, 3.48, 0], [0.39, 0.065, 0.39], Math.PI / 4)
        this._mesh(lamp, g.sphere, m.bulb, [0, 3.77, 0], [0.092, 0.18, 0.092])
        for(const x of [-0.17, 0.17])
        {
            for(const z of [-0.17, 0.17])
                this._rod(lamp, m.metal, [x * 0.78, 3.51, z * 0.78], [x, 4.01, z], 0.018)
        }
        this._box(lamp, m.glass, [0, 3.76, 0], [0.295, 0.46, 0.295])
        this._box(lamp, m.metal, [0, 4.01, 0], [0.44, 0.052, 0.44])
        const cap = new THREE.ConeGeometry(0.33, 0.18, 4)
        this._mesh(lamp, cap, m.metal, [0, 4.11, 0], null, [0, Math.PI / 4, 0])
        this._mesh(lamp, g.sphere, m.brass, [0, 4.235, 0], [0.042, 0.06, 0.042])
        this._box(lamp, m.metal, [0, 2.76, 0.053], [0.13, 0.29, 0.026])
        this._box(lamp, m.brass, [0, 2.78, 0.071], [0.055, 0.11, 0.010])
        // These small pools are flat transparent meshes, never actual scene lights.
        for(let layer = 0; layer < 2; layer++)
        {
            const pool = this._mesh(lamp, g.disc, m.lampPool, [0, 0.003 + layer * 0.002, 0],
                [0.82 - layer * 0.24, 0.62 - layer * 0.15, 1], [-Math.PI / 2, 0, 0])
            pool.receiveShadow = false
        }
    }

    _batch(parent)
    {
        const batches = new Map()
        parent.updateMatrixWorld(true)
        const inverse = new THREE.Matrix4().copy(parent.matrixWorld).invert()
        const visit = (node) =>
        {
            for(const child of [...node.children])
            {
                // Keep all umbrella meshes inside its raycastable semantic root.
                if(child.isGroup && child.userData.explorationTarget)
                {
                    this._batch(child)
                    continue
                }
                if(child.isGroup) visit(child)
                if(!child.isMesh || child.isInstancedMesh || child.material.transparent) continue
                const key = child.geometry.uuid + ':' + child.material.uuid
                if(!batches.has(key)) batches.set(key, [])
                batches.get(key).push(child)
            }
        }
        visit(parent)
        for(const meshes of batches.values())
        {
            if(meshes.length < 2) continue
            const first = meshes[0]
            const batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
            batch.name = first.material.name + '-instances'
            batch.castShadow = first.castShadow
            batch.receiveShadow = first.receiveShadow
            const hasTint = meshes.some((mesh) => mesh.userData.tint !== undefined)
            const matrix = new THREE.Matrix4()
            meshes.forEach((mesh, index) =>
            {
                matrix.multiplyMatrices(inverse, mesh.matrixWorld)
                batch.setMatrixAt(index, matrix)
                if(hasTint) batch.setColorAt(index, srgb(mesh.userData.tint === undefined ? 0xffffff : mesh.userData.tint))
                mesh.parent.remove(mesh)
            })
            batch.instanceMatrix.needsUpdate = true
            if(batch.instanceColor) batch.instanceColor.needsUpdate = true
            parent.add(batch)
        }
    }
}
