import * as THREE from 'three'

const HALF_WIDTH = 3.6
const HALF_LENGTH = 2.8
const FLOOR_Y = 0.35
const EAVES_Y = 3.15
const RIDGE_Y = 4.6
const ROOF_RISE = RIDGE_Y - EAVES_Y
const ROOF_RUN = Math.hypot(HALF_WIDTH, ROOF_RISE)
const ROOF_PITCH = Math.atan2(ROOF_RISE, HALF_WIDTH)
const BAYS = [-HALF_LENGTH, -1.4, 0, 1.4, HALF_LENGTH]
const COURSES = [0, 1.24, 2.56, ROOF_RUN]
const ROOF_BAR = 0.054
const SILL_Y = 0.41
const TRANSOM_Y = 2.59
const DOOR_HALF_WIDTH = 0.67
const VENT_OPEN_ANGLE = THREE.MathUtils.degToRad(-56)

const linear = (color) => new THREE.Color(color).convertSRGBToLinear()

function seededRandom(seed)
{
    return () =>
    {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 0x100000000
    }
}

function paintSlate(context, width, height)
{
    const random = seededRandom(155)
    const palette = ['#334246', '#384349', '#3b484a', '#3f474b', '#374044']
    // A wider set of center flags marks the aisle at floor level.
    const tiles = [0, 68, 138, 200, 312, 374, 444, 512].map((x) => x * width / 512)
    context.fillStyle = '#212c31'
    context.fillRect(0, 0, width, height)
    for(let row = 0; row < 8; row++)
    {
        const y = row * height / 8
        const tileHeight = height / 8 - 2
        for(let column = 0; column < tiles.length - 1; column++)
        {
            const x = tiles[column]
            const tileWidth = tiles[column + 1] - x - 2
            context.fillStyle = palette[Math.floor(random() * palette.length)]
            context.fillRect(x, y, tileWidth, tileHeight)
            context.fillStyle = 'rgba(166, 184, 179, 0.16)'
            context.fillRect(x, y, tileWidth, 1)
            context.fillRect(x, y, 1, tileHeight)
            for(let grain = 0; grain < 9; grain++)
            {
                context.fillStyle = grain % 2 ? 'rgba(155, 171, 166, 0.05)' : 'rgba(12, 23, 29, 0.10)'
                context.fillRect(x + random() * tileWidth * 0.72, y + 3 + random() * (tileHeight - 6), 4 + random() * 12, 1)
            }
        }
    }
}

function paintPlaque(context, width, height)
{
    context.fillStyle = '#1f4143'
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#b79965'
    context.lineWidth = 2
    context.strokeRect(14, 13, width - 28, height - 26)
    context.strokeStyle = '#7c785a'
    context.lineWidth = 1
    context.strokeRect(20, 19, width - 40, height - 38)
    context.fillStyle = '#f1d7aa'
    context.font = 'bold 52px Georgia, serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('WINTER GARDEN', width / 2, height / 2 + 3, width - 124)

    // Paired engraved sprigs frame the lettering.
    for(const side of [-1, 1])
    {
        const x = width / 2 + side * (width / 2 - 43)
        const y = height / 2
        context.strokeStyle = '#d7b982'
        context.lineWidth = 2
        context.beginPath()
        context.moveTo(x - side * 9, y + 12)
        context.quadraticCurveTo(x + side * 4, y + 2, x + side * 7, y - 13)
        context.moveTo(x + side * 2, y + 2)
        context.quadraticCurveTo(x - side * 8, y - 2, x - side * 7, y - 9)
        context.moveTo(x + side * 4, y - 3)
        context.quadraticCurveTo(x + side * 12, y - 2, x + side * 14, y - 9)
        context.stroke()
    }
}

function paintFrost(context, width, height)
{
    const random = seededRandom(92)
    const edge = context.createLinearGradient(0, 0, width, 0)
    edge.addColorStop(0, 'rgba(180, 214, 229, 0)')
    edge.addColorStop(0.5, 'rgba(180, 214, 229, 0.02)')
    edge.addColorStop(0.82, 'rgba(196, 222, 235, 0.2)')
    edge.addColorStop(1, 'rgba(213, 233, 246, 0.77)')
    context.fillStyle = edge
    context.fillRect(0, 0, width, height)
    for(let index = 0; index < 620; index++)
    {
        // Concentrate the crystals at the bottom of the slope.
        const x = (1 - random() ** 2) * width
        const y = random() * height
        context.fillStyle = `rgba(219, 238, 248, ${0.08 + random() * 0.24})`
        context.fillRect(x, y, 0.5 + random() * 1.5, 1 + random() * 3)
    }
}

/** Shell at the scene origin, with the entrance on +Z and the ridge along Z. */
export default class Architecture
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'winter-garden-architecture'
        this.anchors = { vent: new THREE.Vector3() }
        this.hitTargets = { vent: [] }
        this._ventTarget = 0
        this._geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            plane: new THREE.PlaneGeometry(1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
            sphere: new THREE.SphereGeometry(1, 12, 8)
        }
        this._makeMaterials()
        this._buildBase()
        this._buildWalls()
        this._buildRoof()
        this.group.updateMatrixWorld(true)
    }

    setVent(open)
    {
        this._ventTarget = open ? VENT_OPEN_ANGLE : 0
    }

    update(seconds = 0, reducedMotion = false)
    {
        const pivot = this._ventPivot
        if(pivot.rotation.z === this._ventTarget || (!reducedMotion && !(seconds > 0))) return

        const blend = reducedMotion ? 1 : 1 - Math.exp(-8 * seconds)
        const next = THREE.MathUtils.lerp(pivot.rotation.z, this._ventTarget, blend)
        pivot.rotation.z = Math.abs(next - this._ventTarget) < 0.0005 ? this._ventTarget : next
        pivot.updateWorldMatrix(true, true)
    }

    _texture(name, width, height, paint)
    {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        paint(canvas.getContext('2d'), width, height)
        const texture = new THREE.CanvasTexture(canvas)
        texture.name = name
        texture.encoding = THREE.sRGBEncoding
        texture.anisotropy = 4
        return texture
    }

    _makeMaterials()
    {
        const standard = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({
            color: linear(color), roughness, metalness, ...extra
        })
        const glass = (color, opacity) => new THREE.MeshBasicMaterial({
            color: linear(color), opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide
        })
        const plaqueMap = this._texture('winter-garden-lettering', 512, 128, paintPlaque)
        this._materials = {
            frame: standard(0x2b575b, 0.59, 0.38, { emissive: linear(0x264c50), emissiveIntensity: 0.13 }),
            patina: standard(0x50817b, 0.66, 0.31, { emissive: linear(0x315754), emissiveIntensity: 0.14 }),
            brass: standard(0xc5a16b, 0.42, 0.51, { emissive: linear(0x825125), emissiveIntensity: 0.2 }),
            grip: standard(0xf0bc71, 0.39, 0.39, { emissive: linear(0xf1a951), emissiveIntensity: 0.34 }),
            basalt: standard(0x29363e, 0.91),
            stoneTrim: standard(0x435158, 0.87),
            ashlar: [0x34434a, 0x3c4950, 0x404c51].map((color) => standard(color, 0.95)),
            slate: standard(0xffffff, 0.94, 0, { map: this._texture('winter-garden-slate', 512, 512, paintSlate) }),
            nearGlass: glass(0xb6d3e3, 0.066),
            farGlass: glass(0x9ebcca, 0.115),
            snow: standard(0xe1edf4, 0.96, 0, { emissive: linear(0x99b6ce), emissiveIntensity: 0.13 }),
            frost: new THREE.MeshBasicMaterial({
                map: this._texture('winter-garden-eaves-frost', 128, 512, paintFrost),
                opacity: 0.62, transparent: true, depthWrite: false, side: THREE.DoubleSide
            }),
            plaque: standard(0xffffff, 0.72, 0.1, {
                map: plaqueMap, emissiveMap: plaqueMap, emissive: linear(0xffe7be), emissiveIntensity: 0.26
            })
        }
    }

    _group(parent, name, x = 0, y = 0, z = 0)
    {
        const group = new THREE.Group()
        group.name = name
        group.position.set(x, y, z)
        parent.add(group)
        return group
    }

    _mesh(parent, name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1])
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.name = name
        mesh.position.fromArray(position)
        mesh.scale.fromArray(scale)
        mesh.receiveShadow = Array.isArray(material) || material.isMeshStandardMaterial
        parent.add(mesh)
        return mesh
    }

    _box(parent, name, material, position, scale)
    {
        return this._mesh(parent, name, this._geometries.box, material, position, scale)
    }

    _cylinder(parent, name, material, position, radius, length, alongZ = false)
    {
        const mesh = this._mesh(parent, name, this._geometries.cylinder, material, position, [radius, length, radius])
        if(alongZ) mesh.rotation.x = Math.PI * 0.5
        return mesh
    }

    _pane(parent, name, material, x0, x1, y0, y1, z = 0)
    {
        return this._mesh(parent, name, this._geometries.plane, material,
            [(x0 + x1) / 2, (y0 + y1) / 2, z], [x1 - x0, y1 - y0, 1])
    }

    _roofPane(parent, name, material, x0, x1, z0, z1, y = 0)
    {
        const pane = this._mesh(parent, name, this._geometries.plane, material,
            [(x0 + x1) / 2, y, (z0 + z1) / 2], [x1 - x0, z1 - z0, 1])
        pane.rotation.x = -Math.PI * 0.5
        return pane
    }

    _buildBase()
    {
        const base = this._group(this.group, 'basalt-plinth')
        const { basalt, stoneTrim, ashlar, slate } = this._materials
        this._box(base, 'footing', basalt, [0, 0.035, 0], [7.34, 0.08, 5.74])
        this._box(base, 'mortar-core', basalt, [0, 0.176, 0], [7.19, 0.214, 5.59])
        const capDepth = 0.075
        this._box(base, 'slate-floor', [stoneTrim, stoneTrim, slate, stoneTrim, stoneTrim, stoneTrim],
            [0, FLOOR_Y - capDepth / 2, 0], [7.32, capDepth, 5.72])

        const lengths = [1.02, 0.84, 1.12, 0.94, 0.79, 1.03, 1.06]
        const totalLength = lengths.reduce((sum, length) => sum + length, 0)
        for(const side of [-1, 1])
        {
            const end = this._group(base, 'end-stone-course', 0, 0, side * HALF_LENGTH)
            const flank = this._group(base, 'side-stone-course', side * HALF_WIDTH, 0, 0)
            if(side < 0) end.rotation.y = Math.PI
            flank.rotation.y = side * Math.PI / 2
            for(const [course, span] of [[end, 7.17], [flank, 5.54]])
            {
                const ratio = span / totalLength
                let left = -span / 2
                lengths.forEach((length, index) =>
                {
                    const width = length * ratio
                    this._box(course, 'cut-basalt-block', ashlar[(index + (side > 0 ? 1 : 0)) % ashlar.length],
                        [left + width / 2, 0.176, 0.014], [width - 0.019, 0.198, 0.029])
                    left += width
                })
            }
        }

        const stepBack = 2.76
        for(const {front, height, width} of [
            { front: 3.30, height: 0.12, width: 1.72 },
            { front: 3.08, height: 0.235, width: 1.56 }
        ])
        {
            const depth = front - stepBack
            this._box(base, 'step-riser', basalt, [0, (height - 0.024) / 2, stepBack + (depth - 0.018) / 2],
                [width, height - 0.024, depth - 0.018])
            this._box(base, 'step-nosing', stoneTrim, [0, height - 0.015, stepBack + depth / 2],
                [width + 0.038, 0.03, depth])
        }
    }

    _buildWalls()
    {
        for(const side of [-1, 1])
        {
            const wall = this._group(this.group, side < 0 ? 'west-glazed-wall' : 'east-glazed-wall', side * HALF_WIDTH)
            wall.rotation.y = side * Math.PI / 2
            this._wallGrid(wall, BAYS, side < 0 ? this._materials.nearGlass : this._materials.farGlass, true)
        }

        const gable = new THREE.BufferGeometry()
        gable.setAttribute('position', new THREE.Float32BufferAttribute([
            -HALF_WIDTH, EAVES_Y, 0, HALF_WIDTH, EAVES_Y, 0, 0, RIDGE_Y, 0
        ], 3))
        gable.computeVertexNormals()
        const { frame, patina, brass, nearGlass, farGlass } = this._materials
        for(const end of [-1, 1])
        {
            const front = end === 1
            const glass = front ? nearGlass : farGlass
            const wall = this._group(this.group, front ? 'entrance-gable' : 'rear-gable', 0, 0, end * HALF_LENGTH)
            if(!front) wall.rotation.y = Math.PI
            const divisions = front
                ? [-HALF_WIDTH, -2.14, -DOOR_HALF_WIDTH, DOOR_HALF_WIDTH, 2.14, HALF_WIDTH]
                : [-HALF_WIDTH, -1.8, 0, 1.8, HALF_WIDTH]
            this._wallGrid(wall, divisions, glass, false, front)
            this._mesh(wall, 'gable-glass', gable, glass)
            this._box(wall, 'king-mullion', frame, [0, (EAVES_Y + RIDGE_Y) / 2, 0], [0.069, ROOF_RISE, 0.078])
            for(const side of [-1, 1])
            {
                const x = side * 1.84
                const dy = RIDGE_Y - Math.abs(x) * ROOF_RISE / HALF_WIDTH - EAVES_Y
                const mullion = this._box(wall, 'fan-mullion', patina, [x / 2, EAVES_Y + dy / 2, 0],
                    [Math.hypot(x, dy), 0.039, 0.05])
                mullion.rotation.z = Math.atan2(dy, x)
            }
            if(front)
            {
                this._cylinder(wall, 'gable-rosette', brass, [0, EAVES_Y + 0.018, 0.053], 0.064, 0.026, true)
                this._buildDoor(wall)
            }
        }
    }

    _wallGrid(wall, divisions, glass, hasCornerPosts, hasDoor = false)
    {
        const { frame, patina } = this._materials
        const left = divisions[0]
        const right = divisions[divisions.length - 1]
        const postY = (FLOOR_Y + EAVES_Y) / 2
        divisions.forEach((x, index) =>
        {
            const corner = index === 0 || index === divisions.length - 1
            if(corner && !hasCornerPosts) return
            const jamb = hasDoor && Math.abs(x) === DOOR_HALF_WIDTH
            this._box(wall, corner ? 'corner-post' : jamb ? 'door-jamb' : 'wall-mullion', frame,
                [x, postY, 0], [corner ? 0.105 : jamb ? 0.085 : 0.054, EAVES_Y - FLOOR_Y, corner ? 0.105 : 0.068])
        })
        this._box(wall, 'wall-plate', frame, [0, EAVES_Y, 0], [right - left, 0.09, 0.093])
        this._box(wall, 'transom-rail', patina, [0, TRANSOM_Y, 0], [right - left, 0.045, 0.066])
        this._pane(wall, 'transom-glass', glass, left, right, TRANSOM_Y, EAVES_Y)

        // The opaque mullions divide the glazing visually on each flat wall.
        const lowerSections = hasDoor ? [[left, -DOOR_HALF_WIDTH], [DOOR_HALF_WIDTH, right]] : [[left, right]]
        for(const [from, to] of lowerSections)
        {
            this._box(wall, 'base-sill', frame, [(from + to) / 2, SILL_Y, 0], [to - from, 0.12, 0.096])
            this._pane(wall, 'wall-glass', glass, from, to, SILL_Y, TRANSOM_Y)
        }
    }

    _buildDoor(wall)
    {
        const { frame, patina, brass, basalt, nearGlass, plaque } = this._materials
        const door = this._group(wall, 'front-entry-door')
        const edge = DOOR_HALF_WIDTH - 0.04
        const bottom = FLOOR_Y + 0.016
        const top = TRANSOM_Y - 0.025
        const kickY = 0.74
        for(const side of [-1, 1])
        {
            this._box(door, 'door-stile', frame, [side * (edge - 0.035), (bottom + top) / 2, 0],
                [0.07, top - bottom, 0.077])
        }
        for(const y of [bottom + 0.032, kickY, top - 0.033])
            this._box(door, 'door-rail', frame, [0, y, 0], [edge * 2, 0.064, 0.074])
        this._box(door, 'recessed-kick-panel', frame, [0, (bottom + kickY) / 2, 0], [1.17, kickY - bottom, 0.042])
        this._box(door, 'kick-panel-inset', patina, [0, (bottom + kickY) / 2, 0.023], [1.06, 0.197, 0.013])
        this._box(door, 'door-glazing-bar', patina, [0, (kickY + top) / 2, 0], [0.038, top - kickY, 0.046])
        this._pane(door, 'door-glass', nearGlass, -edge, edge, kickY, top - 0.024)
        this._box(door, 'threshold', brass, [0, FLOOR_Y + 0.009, 0.018], [1.26, 0.018, 0.116])
        for(const y of [0.87, 2.23])
        {
            this._box(door, 'door-hinge-leaf', brass, [-0.568, y, 0.044], [0.15, 0.063, 0.014])
            this._cylinder(door, 'door-hinge-barrel', brass, [-0.639, y, 0.053], 0.022, 0.108)
        }

        const handleX = 0.556
        this._box(door, 'handle-escutcheon', brass, [handleX, 1.43, 0.048], [0.096, 0.196, 0.022])
        this._cylinder(door, 'handle-spindle', brass, [handleX, 1.461, 0.08], 0.023, 0.055, true)
        this._mesh(door, 'turned-brass-handle', this._geometries.sphere, brass, [handleX, 1.461, 0.112], [0.049, 0.036, 0.027])
        this._cylinder(door, 'keyhole', basalt, [handleX, 1.384, 0.061], 0.012, 0.006, true)
        this._box(door, 'keyhole-stem', basalt, [handleX, 1.373, 0.061], [0.01, 0.021, 0.006])

        const sign = this._group(wall, 'winter-garden-plaque', 0, 2.826, 0.049)
        this._box(sign, 'plaque-rim', brass, [0, 0, 0], [1.45, 0.274, 0.032])
        this._pane(sign, 'engraved-plaque-face', plaque, -0.711, 0.711, -0.126, 0.126, 0.017)
        for(const side of [-1, 1])
        {
            for(const y of [-0.098, 0.098])
                this._cylinder(sign, 'plaque-rivet', brass, [side * 0.684, y, 0.02], 0.013, 0.009, true)
        }
    }

    _buildRoof()
    {
        const { frame, patina, farGlass, nearGlass, frost } = this._materials
        this._box(this.group, 'ridge-beam', frame, [0, RIDGE_Y - 0.015, 0], [0.108, 0.084, HALF_LENGTH * 2 + 0.06])
        this._cylinder(this.group, 'rolled-copper-ridge', patina, [0, RIDGE_Y + 0.027, 0], 0.042, HALF_LENGTH * 2 + 0.12, true)
        for(const side of [-1, 1])
        {
            const near = side < 0
            const roof = this._group(this.group, near ? 'west-roof-slope' : 'east-roof-slope', 0, RIDGE_Y, 0)
            // Local X follows the roof pitch, Y faces out, and Z stays parallel to the ridge.
            roof.rotation.z = -side * ROOF_PITCH
            for(const z of BAYS)
                this._box(roof, 'roof-rafter', frame, [side * ROOF_RUN / 2, 0, z], [ROOF_RUN, 0.076, ROOF_BAR])
            for(const run of COURSES.slice(1))
            {
                const eave = run === ROOF_RUN
                this._box(roof, eave ? 'eaves-gutter' : 'roof-glazing-bar', eave ? frame : patina,
                    [side * run, 0, 0], [eave ? 0.095 : ROOF_BAR, 0.076, HALF_LENGTH * 2 + 0.07])
            }
            if(near)
            {
                const hingeCourse = -COURSES[1]
                const lowerCourse = -COURSES[2]
                const z0 = BAYS[2]
                const z1 = BAYS[3]
                this._roofPane(roof, 'ridge-side-glass', nearGlass, hingeCourse, 0, -HALF_LENGTH, HALF_LENGTH)
                this._roofPane(roof, 'eave-side-glass', nearGlass, -ROOF_RUN, lowerCourse, -HALF_LENGTH, HALF_LENGTH)
                this._roofPane(roof, 'glass-behind-vent', nearGlass, lowerCourse, hingeCourse, -HALF_LENGTH, z0)
                this._roofPane(roof, 'glass-ahead-of-vent', nearGlass, lowerCourse, hingeCourse, z1, HALF_LENGTH)
                this._buildVent(roof, lowerCourse, hingeCourse, z0, z1)
                this._snowDrift(roof, -ROOF_RUN, 1, -2.79, -0.63, 0.16, 0.057)
                this._snowDrift(roof, -ROOF_RUN, 1, 1.61, 2.79, 0.14, 0.044)
            }
            else
            {
                this._roofPane(roof, 'leeward-roof-glass', farGlass, 0, ROOF_RUN, -HALF_LENGTH, HALF_LENGTH)
                this._roofPane(roof, 'frost-at-eave', frost, ROOF_RUN - 0.59, ROOF_RUN, -HALF_LENGTH, HALF_LENGTH, 0.014)
                this._snowDrift(roof, ROOF_RUN, -1, -2.80, 2.80, 0.31, 0.092)
                this._snowDrift(roof, 0.03, 1, -2.79, -1.18, 0.26, 0.058)
            }
        }
    }

    _buildVent(roof, lowerCourse, hingeCourse, z0, z1)
    {
        const { frame, patina, brass, grip, nearGlass } = this._materials
        const clearance = 0.012
        const margin = ROOF_BAR / 2 + clearance
        const width = hingeCourse - lowerCourse - 2 * margin
        const depth = z1 - z0 - 2 * margin
        const hingeX = hingeCourse - margin
        const hingeY = 0.044
        const centerZ = (z0 + z1) / 2
        const pivot = this._group(roof, 'vent-hinge-axis', hingeX, hingeY, centerZ)
        this._ventPivot = pivot
        // With the pivot on the outside corner, a negative Z rotation lifts the
        // downhill edge. In the closed pose the sash shares the fixed glass plane.
        const sash = this._group(pivot, 'movable-vent-sash', 0, -hingeY, 0)
        const rail = 0.052
        const hits = this.hitTargets.vent
        for(const side of [-1, 1])
        {
            const x = side < 0 ? -width + rail / 2 : -rail / 2
            hits.push(this._box(sash, 'vent-end-rail', side < 0 ? patina : frame,
                [x, 0, 0], [rail, 0.056, depth]))
            hits.push(this._box(sash, 'vent-side-rail', frame,
                [-width / 2, 0, side * (depth - rail) / 2], [width - 2 * rail, 0.056, rail]))

            const hingeOffset = side * 0.42
            this._box(roof, 'fixed-hinge-leaf', brass, [hingeCourse + 0.014, 0.039, centerZ + hingeOffset], [0.092, 0.013, 0.073])
            this._cylinder(roof, 'vent-brass-hinge-pin', brass, [hingeX, hingeY, centerZ + hingeOffset], 0.028, 0.119, true)
            this._box(sash, 'moving-hinge-leaf', brass, [-0.065, 0.034, hingeOffset], [0.13, 0.012, 0.07])
        }
        hits.push(this._roofPane(sash, 'vent-glass', nearGlass, -width + rail / 2, -rail / 2,
            -(depth - rail) / 2, (depth - rail) / 2))

        const handleX = -width + rail / 2
        for(const z of [-0.123, 0.123])
            hits.push(this._cylinder(sash, 'vent-pull-post', brass, [handleX, 0.061, z], 0.027, 0.078))
        hits.push(this._cylinder(sash, 'vent-amber-brass-pull', grip, [handleX, 0.105, 0], 0.026, 0.303, true))

        // Fixed world-space HUD point above the closed sash, independent of its rotation.
        roof.updateWorldMatrix(true, false)
        this.anchors.vent.set(hingeX - width * 0.65, 0.43, centerZ + 0.055)
        roof.localToWorld(this.anchors.vent)
    }

    _snowDrift(roof, edge, inward, startZ, endZ, width, height)
    {
        const positions = []
        const indices = []
        const profile = [[0, 0.028, 0], [0.29, 0.042, 1], [0.65, 0.020, 0.62], [1, 0.003, 0]]
        const sections = Math.ceil((endZ - startZ) / 0.13)
        for(let section = 0; section <= sections; section++)
        {
            const t = section / sections
            const z = THREE.MathUtils.lerp(startZ, endZ, t)
            const taper = 0.33 + 0.67 * Math.sin(Math.PI * t) ** 0.48
            const wave = 0.83 + 0.15 * Math.sin(4.1 * z + edge) + 0.10 * Math.cos(10.3 * z - edge)
            for(const [across, base, lift] of profile)
                positions.push(edge + inward * (0.011 * Math.sin(6.9 * z) + across * width * taper * wave), base + lift * height * taper, z)
            if(section === sections) continue
            for(let strip = 0; strip < profile.length - 1; strip++)
            {
                const a = section * profile.length + strip
                const b = a + 1
                const c = a + profile.length
                const d = c + 1
                if(inward > 0) indices.push(a, c, b, b, c, d)
                else indices.push(a, b, c, b, d, c)
            }
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setIndex(indices)
        geometry.computeVertexNormals()
        this._mesh(roof, 'snow-at-roof-edge', geometry, this._materials.snow)
    }
}
