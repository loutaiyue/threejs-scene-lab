import * as THREE from 'three'

const FLOOR = 0.24
const TAU = Math.PI * 2
const linear = (color) => new THREE.Color(color).convertSRGBToLinear()
const at = (values) => new THREE.Vector3().fromArray(values)

function instances(parent, name, geometry, material, placements)
{
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length)
    mesh.name = name
    const object = new THREE.Object3D()
    placements.forEach(({ position, scale = [1, 1, 1], rotation = [0, 0, 0] }, index) =>
    {
        object.position.fromArray(position)
        object.scale.fromArray(scale)
        object.rotation.set(...rotation)
        object.updateMatrix()
        mesh.setMatrixAt(index, object.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
}

function paintName(context, width, height)
{
    context.fillStyle = '#194b4b'
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#c9a66a'
    context.lineWidth = 4
    context.strokeRect(11, 11, width - 22, height - 22)
    context.fillStyle = '#f5e4bd'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = 'bold 58px Georgia, serif'
    context.fillText('MAPLE VALLEY', width * 0.5, height * 0.43)
    context.font = '27px Georgia, "Microsoft YaHei", serif'
    context.fillText('枫 谷 站   ·   06', width * 0.5, height * 0.76)
}

function paintTimetable(context, width, height)
{
    context.fillStyle = '#ead9b5'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#1e4c4b'
    context.fillRect(0, 0, width, 156)
    context.fillStyle = '#f4e4c0'
    context.textBaseline = 'middle'
    context.textAlign = 'left'
    context.font = 'bold 38px Georgia, serif'
    context.fillText('MAPLE VALLEY', 28, 49)
    context.font = '24px "Microsoft YaHei", serif'
    context.fillText('枫谷站  /  山谷环线', 29, 103)
    context.fillStyle = '#c6a16a'
    context.fillRect(width - 99, 23, 72, 104)
    context.fillStyle = '#204747'
    context.font = 'bold 50px Georgia, serif'
    context.textAlign = 'center'
    context.fillText('06', width - 62, 76)
    context.textAlign = 'left'
    context.fillStyle = '#365451'
    context.font = 'bold 26px Georgia, serif'
    context.fillText('DEPARTURES', 29, 204)
    context.font = '18px Georgia, serif'
    context.fillText('AUTUMN SERVICE  ·  LOCAL', 30, 238)
    const rows = [['09:10', 'River Bend'], ['09:40', 'Ginkgo Hill'], ['10:10', 'Old Town'], ['10:40', 'Maple Valley']]
    rows.forEach(([time, destination], index) =>
    {
        const y = 294 + index * 57
        context.strokeStyle = '#bbaa86'
        context.lineWidth = 1
        context.beginPath()
        context.moveTo(28, y + 25)
        context.lineTo(width - 28, y + 25)
        context.stroke()
        context.font = 'bold 29px Georgia, serif'
        context.fillText(time, 30, y)
        context.font = '22px Georgia, serif'
        context.fillText(destination, 158, y)
    })
    context.fillStyle = '#ab613f'
    context.fillRect(28, height - 103, width - 56, 2)
    context.font = 'italic 23px Georgia, serif'
    context.fillText('A slower way through the valley.', 30, height - 62)
    context.font = '17px Georgia, serif'
    context.fillText('TURN FOR ROUTE MAP  →', 30, height - 28)
}

function paintMap(context, width, height)
{
    context.fillStyle = '#ead9b5'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#204c4a'
    context.fillRect(0, 0, width, 128)
    context.fillStyle = '#f2e1b9'
    context.textAlign = 'left'
    context.textBaseline = 'middle'
    context.font = 'bold 37px Georgia, serif'
    context.fillText('THE VALLEY LOOP', 28, 48)
    context.font = '23px "Microsoft YaHei", serif'
    context.fillText('枫谷环线  /  ROUTE 06', 29, 94)
    // Locally painted contours, river and a complete four-stop route.
    context.strokeStyle = '#ccc6a2'
    context.lineWidth = 2
    for(let line = 0; line < 6; line++)
    {
        const y = 172 + line * 58
        context.beginPath()
        context.moveTo(12, y)
        context.bezierCurveTo(128, y - 83, 266, y + 70, width - 12, y - 3)
        context.stroke()
    }
    context.strokeStyle = '#a1b7ac'
    context.lineWidth = 22
    context.beginPath()
    context.moveTo(96, 137)
    context.bezierCurveTo(309, 254, 103, 361, 344, 551)
    context.stroke()
    const stops = [[100, 333], [237, 217], [381, 326], [249, 475]]
    context.strokeStyle = '#b66b42'
    context.lineWidth = 9
    context.beginPath()
    context.moveTo(...stops[0])
    context.bezierCurveTo(76, 230, 145, 190, ...stops[1])
    context.bezierCurveTo(352, 202, 413, 241, ...stops[2])
    context.bezierCurveTo(410, 441, 354, 497, ...stops[3])
    context.bezierCurveTo(145, 490, 86, 423, ...stops[0])
    context.stroke()
    const names = ['MAPLE VALLEY', 'GINKGO HILL', 'OLD TOWN', 'RIVER BEND']
    stops.forEach(([x, y], index) =>
    {
        context.fillStyle = index ? '#ead9b5' : '#204c4a'
        context.strokeStyle = '#204c4a'
        context.lineWidth = 4
        context.beginPath()
        context.arc(x, y, index ? 8 : 12, 0, TAU)
        context.fill()
        context.stroke()
        context.textAlign = 'center'
        context.fillStyle = '#234b46'
        context.font = `${index ? '' : 'bold '}18px Georgia, serif`
        context.fillText(names[index], x, y + (index === 1 ? -25 : 29))
    })
    context.textAlign = 'left'
    context.fillStyle = '#31514b'
    context.font = '22px Georgia, serif'
    context.fillText('06    One valley. Four little stops.', 28, height - 67)
    context.font = '17px Georgia, serif'
    context.fillText('TURN FOR DEPARTURES  →', 28, height - 28)
}

/** Identity world root: all positions and interaction anchors are scene-local. */
export default class Station
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'maple-valley-station'
        this.anchors = { lamp: new THREE.Vector3(-1.91, 2.93, 1.69), board: new THREE.Vector3(2.58, 1.92, 1.54) }
        this.hitTargets = { lamp: [], board: [] }
        this.lightPositions = []
        this.boardAngle = 0
        this.boardOpen = false
        this.lampsOn = true
        this._lampGlows = []
        this._geometry = {
            box: new THREE.BoxGeometry(1, 1, 1),
            plane: new THREE.PlaneGeometry(1, 1),
            rod: new THREE.CylinderGeometry(1, 1, 1, 10),
            ball: new THREE.SphereGeometry(1, 10, 6)
        }
        const standard = (color, roughness = 0.83, metalness = 0, extra = {}) =>
            new THREE.MeshStandardMaterial({ color: linear(color), roughness, metalness, ...extra })
        this._materials = {
            cream: standard('#e9d5ae'), wood: standard('#af8058'), darkWood: standard('#775942'),
            petrol: standard('#214d4b', 0.61, 0.17), roof: standard('#315e57', 0.7, 0.12),
            brass: standard('#bc9761', 0.44, 0.5), iron: standard('#354b49', 0.65, 0.33),
            mortar: standard('#827d6c'), trim: standard('#c1b69a'),
            bricks: standard('#b5ab90'), case: standard('#986749'),
            window: standard('#e8b876', 0.5, 0, { emissive: linear('#ffc984'), emissiveIntensity: 0.72 })
        }
        this._lampMaterials = []
        this._lampShadeMaterials = []
        this._buildPlatform()
        this._buildShelter()
        this._buildBooth()
        this._buildBench()
        this._buildBoard()
        this._buildLamps()
        this._buildDetails()
        this.group.userData.layout = {
            center: { x: 0.7, z: 0.4 }, roof: { width: 5.15, depth: 2.1, ridgeY: 3.4 },
            platform: { frontEdgeZ: 2.78 }, corridor: { a: 6.8, b: 4.6, safeInner: 0.65 }
        }
        this.group.updateMatrixWorld(true)
    }

    setBoard(open)
    {
        this.boardOpen = Boolean(open)
    }

    update(seconds = 0, reducedMotion = false)
    {
        if(!Number.isFinite(seconds) || seconds < 0) return
        const target = this.boardOpen ? Math.PI : 0
        if(this.boardAngle === target || (!reducedMotion && seconds === 0)) return
        const blend = reducedMotion ? 1 : 1 - Math.exp(-7.5 * seconds)
        const next = THREE.MathUtils.lerp(this.boardAngle, target, blend)
        this.boardAngle = Math.abs(next - target) < 0.0001 ? target : THREE.MathUtils.clamp(next, 0, Math.PI)
        this.boardPivot.rotation.y = this.boardAngle
        this.boardPivot.updateWorldMatrix(true, true)
    }

    setLamps(on)
    {
        this.lampsOn = Boolean(on)
        this._lampMaterials.forEach((material) =>
        {
            material.emissiveIntensity = this.lampsOn ? material.userData.mapleLitIntensity : 0
        })
        this._lampGlows.forEach((glow) => { glow.visible = this.lampsOn })
    }

    _group(parent, name, position = [0, 0, 0])
    {
        const group = new THREE.Group()
        group.name = name
        group.position.fromArray(position)
        parent.add(group)
        return group
    }

    _mesh(parent, name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1])
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.name = name
        mesh.position.fromArray(position)
        mesh.scale.fromArray(scale)
        mesh.castShadow = !material.transparent
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
    }

    _box(parent, name, material, position, scale)
    {
        return this._mesh(parent, name, this._geometry.box, material, position, scale)
    }

    _rod(parent, name, material, from, to, radius)
    {
        const start = at(from), end = at(to), delta = end.sub(start)
        const mesh = this._mesh(parent, name, this._geometry.rod, material,
            start.addScaledVector(delta, 0.5).toArray(), [radius, delta.length(), radius])
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
        return mesh
    }

    _texture(name, width, height, paint)
    {
        const fallbackContext = new Proxy({
            createLinearGradient: () => ({ addColorStop() {} }),
            createRadialGradient: () => ({ addColorStop() {} }),
            measureText: () => ({ width: 12 })
        }, { get: (target, key) => target[key] || (() => {}) })
        const canvas = typeof document !== 'undefined' && document.createElement
            ? document.createElement('canvas')
            : { width, height, getContext: () => fallbackContext }
        canvas.width = width
        canvas.height = height
        paint(canvas.getContext('2d'), width, height)
        const map = new THREE.CanvasTexture(canvas)
        map.name = name
        map.encoding = THREE.sRGBEncoding
        map.anisotropy = 4
        return map
    }

    _lettering(name, width, height, paint)
    {
        return new THREE.MeshStandardMaterial({
            color: linear('#ffffff'), roughness: 0.78,
            map: this._texture(name, width, height, paint)
        })
    }

    _buildPlatform()
    {
        const { mortar, trim, bricks } = this._materials
        // Clipped, chamfered corners leave the entire loop's swept tram band clear.
        const outline = [[-2.5, -1.03], [3.65, -1.03], [3.65, 1.05], [3.36, 1.68],
            [2.42, 2.37], [1.35, 2.66], [-1.3, 2.66], [-2.5, 2.23]]
        const shape = new THREE.Shape()
        outline.forEach(([x, z], index) => index ? shape.lineTo(x, -z) : shape.moveTo(x, -z))
        shape.closePath()
        const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.29, bevelEnabled: false })
        slab.rotateX(-Math.PI / 2)
        this._mesh(this.group, 'dressed-stone-platform', slab, mortar, [0, -0.1, 0])
        const tiles = []
        const within = (x, z) => Math.hypot(x / 6.8, z / 4.6) <= 0.637 &&
            outline.every(([ax, az], index) =>
            {
                const [bx, bz] = outline[(index + 1) % outline.length]
                return (bx - ax) * (z - az) - (bz - az) * (x - ax) >= 0.001
            })
        for(let row = 0; row < 11; row++)
        {
            const z = -0.84 + row * 0.327
            for(let col = 0; col < 17; col++)
            {
                const x = -2.25 + col * 0.348 + (row % 2) * 0.174
                if(![[-0.17, -0.158], [0.17, -0.158], [-0.17, 0.158], [0.17, 0.158]]
                    .every(([dx, dz]) => within(x + dx, z + dz))) continue
                tiles.push({ position: [x, 0.216, z], scale: [0.336, 0.048, 0.315] })
            }
        }
        const pavers = instances(this.group, 'platform-brick-pavers', this._geometry.box, bricks, tiles)
        const colors = ['#b6ad93', '#c2b69b', '#ada58e', '#b9aa8e'].map(linear)
        tiles.forEach((_, index) => pavers.setColorAt(index, colors[(index * 7 + Math.floor(index / 13)) % colors.length]))
        outline.forEach((point, index) =>
        {
            const next = outline[(index + 1) % outline.length]
            const center = [(point[0] + next[0]) / 2, 0.218, (point[1] + next[1]) / 2]
            const length = Math.hypot(next[0] - point[0], next[1] - point[1])
            const edge = this._box(this.group, 'cut-stone-edge-course', trim, center, [length, 0.07, 0.095])
            edge.rotation.y = -Math.atan2(next[1] - point[1], next[0] - point[0])
        })
        for(const [z, y, depth, width] of [[2.66, 0.09, 0.25, 1.38], [2.49, 0.16, 0.24, 1.31]])
        {
            this._box(this.group, 'forecourt-step-riser', mortar, [-0.25, y - 0.055, z], [width, 0.11, depth])
            this._box(this.group, 'forecourt-step-nosing', trim, [-0.25, y + 0.004, z + 0.015], [width + 0.024, 0.025, depth])
        }
    }

    _buildShelter()
    {
        const { cream, wood, darkWood, brass, petrol, roof } = this._materials
        const posts = [], shoes = [], joints = [], rafters = []
        for(const x of [-1.61, 2.98]) for(const z of [-0.47, 1.27])
        {
            posts.push({ position: [x, (FLOOR + 2.85) / 2, z], scale: [0.145, 2.85 - FLOOR, 0.145] })
            shoes.push({ position: [x, 0.34, z], scale: [0.175, 0.2, 0.175] })
            joints.push({ position: [x, 2.65, z], scale: [0.185, 0.09, 0.185] })
            for(const side of [-1, 1])
                this._rod(this.group, 'chamfered-knee-brace', wood, [x, 2.27, z], [x + side * 0.41, 2.82, z], 0.046)
        }
        instances(this.group, 'cream-timber-columns', this._geometry.box, cream, posts)
        instances(this.group, 'bronze-column-shoes', this._geometry.box, petrol, shoes)
        instances(this.group, 'brass-timber-collars', this._geometry.box, brass, joints)
        for(const z of [-0.47, 1.27])
        {
            this._box(this.group, 'long-wooden-wall-plate', cream, [0.7, 2.87, z], [4.92, 0.17, 0.16])
            this._box(this.group, 'wall-plate-shadow-bead', darkWood, [0.7, 2.76, z], [4.95, 0.035, 0.17])
        }
        const run = 1.05, rise = 0.43, slope = Math.hypot(run, rise), pitch = Math.atan2(rise, run)
        const panels = [], seams = []
        for(const side of [-1, 1])
        {
            const angle = side * pitch
            const centerZ = 0.4 + side * run / 2
            const centerY = 3.4 - rise / 2
            for(let panel = 0; panel < 22; panel++)
            {
                const x = 0.7 - 5.15 / 2 + (panel + 0.5) * 5.15 / 22
                panels.push({ position: [x, centerY, centerZ], scale: [5.15 / 22 - 0.012, 0.057, slope], rotation: [angle, 0, 0] })
                seams.push({ position: [x - 0.107, centerY + 0.037, centerZ], scale: [0.024, 0.03, slope + 0.015], rotation: [angle, 0, 0] })
            }
            for(let bay = 0; bay < 7; bay++)
                rafters.push({ position: [-1.7 + bay * 0.8, centerY - 0.10, centerZ], scale: [0.074, 0.095, slope], rotation: [angle, 0, 0] })
            this._box(this.group, 'rolled-eaves-fascia', petrol, [0.7, 2.967, 0.4 + side * 1.057], [5.25, 0.12, 0.09])
            this._rod(this.group, 'bronze-rain-gutter', brass, [-1.95, 2.947, 0.4 + side * 1.1], [3.35, 2.947, 0.4 + side * 1.1], 0.034)
        }
        instances(this.group, 'standing-seam-roof-panels', this._geometry.box, roof, panels)
        instances(this.group, 'raised-petrol-roof-seams', this._geometry.box, petrol, seams)
        instances(this.group, 'exposed-wood-roof-rafters', this._geometry.box, darkWood, rafters)
        this._rod(this.group, 'rounded-roof-ridge', petrol, [-1.96, 3.426, 0.4], [3.36, 3.426, 0.4], 0.071)
        for(const x of [-1.88, 3.28])
        {
            this._rod(this.group, 'gable-kingpost', cream, [x, 2.88, 0.4], [x, 3.33, 0.4], 0.033)
            for(const side of [-1, 1])
                this._rod(this.group, 'gable-wooden-strut', cream, [x, 2.9, 0.4], [x, 3.12, 0.4 + side * 0.58], 0.027)
        }
        this._rod(this.group, 'rain-downpipe', petrol, [3.12, 2.95, -0.66], [3.12, 0.28, -0.66], 0.029)
        const sign = this._group(this.group, 'hanging-maple-nameplate', [0.15, 2.52, 1.38])
        for(const x of [-0.95, 0.95])
            this._rod(sign, 'nameplate-brass-hanger', brass, [x, 0.2, 0], [x, 0.37, 0], 0.014)
        this._box(sign, 'nameplate-wood-backing', darkWood, [0, 0, 0], [2.39, 0.48, 0.068])
        this._mesh(sign, 'maple-nameplate-lettering', this._geometry.plane,
            this._lettering('maple-nameplate', 768, 192, paintName), [0, 0, 0.037], [2.33, 0.44, 1])
    }

    _buildBooth()
    {
        const { darkWood, wood, cream, brass, petrol, window } = this._materials
        const booth = this._group(this.group, 'tea-brown-ticket-booth', [2.03, FLOOR, -0.07])
        this._box(booth, 'ticket-booth-body', darkWood, [0, 0.89, 0], [1.13, 1.78, 1.05])
        const boards = []
        for(let i = 0; i < 9; i++)
        {
            boards.push({ position: [-0.5 + i * 0.125, 0.38, 0.536], scale: [0.111, 0.69, 0.027] })
            boards.push({ position: [-0.581, 0.84, -0.46 + i * 0.115], scale: [0.027, 1.63, 0.103] })
        }
        instances(booth, 'ticket-booth-tongue-groove-boards', this._geometry.box, wood, boards)
        this._box(booth, 'ticket-booth-window', window, [0, 1.15, 0.54], [0.83, 0.66, 0.027])
        this._box(booth, 'ticket-booth-side-window', window, [-0.586, 1.14, -0.05], [0.016, 0.62, 0.53])
        for(const x of [-0.469, 0.469])
            this._box(booth, 'ticket-window-jamb', cream, [x, 1.14, 0.566], [0.07, 0.84, 0.081])
        for(const y of [0.744, 1.54])
            this._box(booth, 'ticket-window-crosspiece', cream, [0, y, 0.566], [0.99, 0.068, 0.081])
        this._box(booth, 'ticket-window-mullion', darkWood, [0, 1.24, 0.578], [0.035, 0.58, 0.049])
        this._box(booth, 'ticket-counter', wood, [0, 0.86, 0.678], [1.11, 0.077, 0.34])
        this._box(booth, 'counter-brass-edge', brass, [0, 0.87, 0.844], [1.11, 0.036, 0.018])
        this._box(booth, 'ticket-pass-slot', darkWood, [-0.24, 0.915, 0.568], [0.26, 0.044, 0.031])
        this._box(booth, 'booth-overhanging-cap', petrol, [0, 1.87, 0], [1.34, 0.12, 1.26])
        this._box(booth, 'booth-cream-cornice', cream, [0, 1.774, 0], [1.23, 0.09, 1.15])
        const plaque = this._lettering('maple-ticket-window-label', 512, 100, (c, w, h) =>
        {
            c.fillStyle = '#ecd6a9'; c.fillRect(0, 0, w, h)
            c.fillStyle = '#36544d'; c.font = 'bold 41px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
            c.fillText('T I C K E T S  /  售票', w / 2, h / 2)
        })
        this._mesh(booth, 'ticket-window-enamel-sign', this._geometry.plane, plaque, [0, 1.666, 0.586], [0.93, 0.18, 1])
        this._box(booth, 'tiny-ticket-stack', cream, [0.27, 0.913, 0.691], [0.139, 0.026, 0.104])
        this._mesh(booth, 'counter-service-bell', this._geometry.ball, brass, [-0.27, 0.949, 0.697], [0.067, 0.046, 0.067])
    }

    _buildBench()
    {
        const { wood, iron, brass } = this._materials
        const bench = this._group(this.group, 'slatted-waiting-bench', [-0.57, FLOOR, 0.05])
        const slats = [], feet = []
        for(let i = 0; i < 6; i++)
            slats.push({ position: [0, 0.48, -0.19 + i * 0.079], scale: [2.18, 0.064, 0.063] })
        for(let i = 0; i < 4; i++)
            slats.push({ position: [0, 0.68 + i * 0.099, -0.205 - i * 0.018], scale: [2.18, 0.074, 0.058], rotation: [-0.15, 0, 0] })
        instances(bench, 'bench-wood-slats', this._geometry.box, wood, slats)
        for(const x of [-0.83, 0.83])
        {
            for(const z of [-0.16, 0.17])
                feet.push({ position: [x, 0.23, z], scale: [0.06, 0.45, 0.059], rotation: [z * -0.4, 0, 0] })
            this._box(bench, 'bench-iron-underseat', iron, [x, 0.42, 0], [0.074, 0.079, 0.53])
            this._rod(bench, 'bench-iron-back-upright', iron, [x, 0.12, -0.17], [x, 1.04, -0.29], 0.025)
            this._rod(bench, 'bench-armrest', iron, [x * 1.17, 0.72, -0.20], [x * 1.17, 0.72, 0.27], 0.026)
            this._rod(bench, 'bench-front-arm-support', iron, [x * 1.17, 0.47, 0.23], [x * 1.17, 0.72, 0.23], 0.021)
            this._mesh(bench, 'bench-brass-arm-knob', this._geometry.ball, brass, [x * 1.17, 0.72, 0.265], [0.037, 0.037, 0.037])
        }
        instances(bench, 'bench-cast-iron-feet', this._geometry.box, iron, feet)
    }

    _buildBoard()
    {
        const { petrol, brass, cream } = this._materials
        const stand = this._group(this.group, 'turning-timetable-stand', [2.64, FLOOR, 1.62])
        this._box(stand, 'board-stone-foot', this._materials.trim, [0, 0.06, 0], [1.12, 0.12, 0.42])
        for(const x of [-0.53, 0.53])
            this._box(stand, 'board-fixed-upright', petrol, [x, 1.12, 0], [0.066, 2.11, 0.082])
        this.boardPivot = this._group(stand, 'board-y-axis-pivot', [0, 1.31, 0])
        this._box(this.boardPivot, 'board-brass-rim', brass, [0, 0, 0], [0.982, 1.38, 0.073])
        this._box(this.boardPivot, 'board-cream-inset', cream, [0, 0, 0], [0.93, 1.326, 0.083])
        this.boardMesh = this._mesh(this.boardPivot, 'board-timetable-front', this._geometry.plane,
            this._lettering('maple-timetable-front', 512, 672, paintTimetable), [0, 0, 0.043], [0.897, 1.287, 1])
        this.boardBackMesh = this._mesh(this.boardPivot, 'board-route-map-back', this._geometry.plane,
            this._lettering('maple-route-map-back', 512, 672, paintMap), [0, 0, -0.043], [0.897, 1.287, 1])
        this.boardBackMesh.rotation.y = Math.PI
        for(const y of [-0.78, 0.78])
            this._rod(this.boardPivot, 'board-turning-spindle', brass, [0, y - 0.09, 0], [0, y + 0.09, 0], 0.034)
        this._rod(stand, 'board-top-crossbar', petrol, [-0.57, 2.26, 0], [0.57, 2.26, 0], 0.038)
        this._mesh(stand, 'board-brass-finial', this._geometry.ball, brass, [0, 2.30, 0], [0.064, 0.064, 0.064])
        this.hitTargets.board.push(this.boardPivot, ...stand.children.filter((child) => child !== this.boardPivot))
        this.anchors.board.set(2.64, 2.12, 1.70)
    }

    _buildLamps()
    {
        const { iron, brass } = this._materials
        const shade = new THREE.LatheGeometry([[0.25, 0], [0.276, 0.023], [0.254, 0.055], [0.17, 0.125],
            [0.075, 0.17], [0.06, 0.205]].map(([x, y]) => new THREE.Vector2(x, y)), 24)
        for(const [index, [x, z]] of [[-2.03, 1.54], [3.18, 0.88]].entries())
        {
            const lamp = this._group(this.group, `warm-station-lamp-${index + 1}`, [x, FLOOR, z])
            this._box(lamp, 'lamp-square-stone-foot', this._materials.trim, [0, 0.065, 0], [0.29, 0.13, 0.29])
            this._rod(lamp, 'fluted-lamp-column', iron, [0, 0.13, 0], [0, 2.31, 0], 0.046)
            for(const y of [0.17, 0.29, 2.1])
                this._rod(lamp, 'lamp-brass-collar', brass, [0, y - 0.032, 0], [0, y + 0.032, 0], 0.07)
            this._rod(lamp, 'lamp-curved-arm-upright', iron, [0, 2.3, 0], [0, 2.43, 0], 0.035)
            this._rod(lamp, 'lamp-short-bracket', iron, [0, 2.43, 0], [0, 2.43, 0.24], 0.034)
            this._rod(lamp, 'lamp-hanging-brass-socket', brass, [0, 2.25, 0.24], [0, 2.43, 0.24], 0.052)
            const shadeMaterial = new THREE.MeshStandardMaterial({
                color: linear('#315e57'), roughness: 0.7, metalness: 0.12,
                emissive: linear('#d99455'), emissiveIntensity: 0.14
            })
            shadeMaterial.userData.mapleLitIntensity = 0.14
            const linerMaterial = new THREE.MeshStandardMaterial({
                color: linear('#e9bf83'), roughness: 0.55, metalness: 0.1,
                emissive: linear('#ffcb80'), emissiveIntensity: 0.57
            })
            linerMaterial.userData.mapleLitIntensity = 0.57
            const bulbMaterial = new THREE.MeshStandardMaterial({
                color: linear('#f7dba6'), roughness: 0.38,
                emissive: linear('#ffd18b'), emissiveIntensity: 1.12
            })
            bulbMaterial.userData.mapleLitIntensity = 1.12
            this._lampShadeMaterials.push(shadeMaterial)
            this._lampMaterials.push(shadeMaterial, linerMaterial, bulbMaterial)
            this._mesh(lamp, 'deep-green-enamel-lampshade', shade, shadeMaterial, [0, 2.11, 0.24])
            this._mesh(lamp, 'warm-lampshade-liner', this._geometry.ball, linerMaterial, [0, 2.119, 0.24], [0.225, 0.029, 0.225])
            this._mesh(lamp, 'station-opal-bulb', this._geometry.ball, bulbMaterial, [0, 2.08, 0.24], [0.071, 0.083, 0.071])
            this.lightPositions.push(new THREE.Vector3(x, FLOOR + 2.08, z + 0.24))
            this.hitTargets.lamp.push(lamp)
            const map = this._texture(`maple-lamp-soft-pool-${index + 1}`, 128, 128, (c, w, h) =>
            {
                const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
                gradient.addColorStop(0, 'rgba(255, 208, 128, 0.55)')
                gradient.addColorStop(0.46, 'rgba(255, 208, 128, 0.18)')
                gradient.addColorStop(1, 'rgba(255, 208, 128, 0)')
                c.fillStyle = gradient; c.fillRect(0, 0, w, h)
            })
            const material = new THREE.MeshBasicMaterial({ color: linear('#fff0c2'), map, transparent: true, opacity: 0.46, depthWrite: false })
            const pool = this._mesh(this.group, 'switchable-lamp-ground-pool', this._geometry.plane, material,
                [x, FLOOR + 0.008, z + 0.24], [0.92, 0.94, 1])
            pool.rotation.x = -Math.PI / 2
            pool.castShadow = false
            this._lampGlows.push(pool)
        }
    }

    _buildDetails()
    {
        const { brass, darkWood, petrol, cream, case: leather } = this._materials
        const clock = this._group(this.group, 'hanging-station-clock', [-1.30, 2.39, 1.43])
        this._rod(clock, 'clock-hanger', brass, [0, 0.21, 0], [0, 0.43, 0], 0.019)
        const rim = this._mesh(clock, 'clock-brass-bezel', this._geometry.rod, brass, [0, 0, 0], [0.226, 0.076, 0.226])
        rim.rotation.x = Math.PI / 2
        const dial = this._lettering('maple-clock-dial', 256, 256, (c, w, h) =>
        {
            c.fillStyle = '#eadbb8'; c.fillRect(0, 0, w, h)
            c.translate(w / 2, h / 2)
            c.strokeStyle = '#3e4f44'; c.lineWidth = 3
            for(let i = 0; i < 60; i++)
            {
                const a = i * TAU / 60, r = i % 5 ? 99 : 87
                c.beginPath(); c.moveTo(Math.sin(a) * r, -Math.cos(a) * r)
                c.lineTo(Math.sin(a) * 109, -Math.cos(a) * 109); c.stroke()
            }
            c.lineWidth = 9; c.beginPath(); c.moveTo(0, 0); c.lineTo(-53, -24); c.stroke()
            c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(20, -77); c.stroke()
            c.fillStyle = '#af6b42'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill()
        })
        const face = this._mesh(clock, 'clock-ivory-face', new THREE.CircleGeometry(0.202, 40), dial, [0, 0, 0.041])
        face.castShadow = false
        const luggage = this._group(this.group, 'old-leather-luggage', [-1.05, FLOOR + 0.19, 0.93])
        luggage.rotation.y = -0.17
        this._box(luggage, 'leather-suitcase', leather, [0, 0, 0], [0.65, 0.37, 0.32])
        for(const x of [-0.195, 0.195])
        {
            this._box(luggage, 'suitcase-strap', darkWood, [x, 0, 0.166], [0.038, 0.37, 0.013])
            this._box(luggage, 'suitcase-brass-clasp', brass, [x, 0.082, 0.176], [0.073, 0.056, 0.018])
        }
        this._rod(luggage, 'suitcase-top-handle', darkWood, [-0.1, 0.238, 0], [0.1, 0.238, 0], 0.022)
        for(const x of [-0.1, 0.1]) this._rod(luggage, 'suitcase-handle-mount', brass, [x, 0.185, 0], [x, 0.238, 0], 0.014)
        const finger = this._group(this.group, 'little-valley-wayfinder', [-2.32, FLOOR, -0.55])
        this._rod(finger, 'wayfinder-post', darkWood, [0, 0, 0], [0, 1.53, 0], 0.035)
        this._box(finger, 'small-wayfinder-arrow', petrol, [0.17, 1.29, 0], [0.82, 0.19, 0.058])
        const sign = this._lettering('maple-valley-wayfinder', 512, 112, (c, w, h) =>
        {
            c.fillStyle = '#264f49'; c.fillRect(0, 0, w, h)
            c.fillStyle = '#eadbb5'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 46px Georgia, serif'
            c.fillText('VALLEY WALK  →', w / 2, h / 2)
        })
        this._mesh(finger, 'wayfinder-lettering', this._geometry.plane, sign, [0.17, 1.29, 0.032], [0.77, 0.15, 1])
        this._mesh(finger, 'wayfinder-brass-cap', this._geometry.ball, brass, [0, 1.57, 0], [0.053, 0.053, 0.053])
        this._box(this.group, 'folded-cream-newspaper', cream, [-0.15, 0.766, 0.12], [0.26, 0.014, 0.18])
    }
}
