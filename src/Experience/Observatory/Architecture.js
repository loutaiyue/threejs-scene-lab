import * as THREE from 'three'

const TAU = Math.PI * 2
const FRONT = -0.78
const DOME_RADIUS = 2.72
const DOME_RISE = 2.44
const DOME_SILL = 2.72
const SLIT_HALF_ANGLE = 0.40
const TARGETS = {
    guide: { yaw: -0.83, elevation: 0.35 },
    moon: { yaw: -0.35, elevation: 0.78 }
}

/**
 * A self-contained, asset-free ridge observatory. Coordinates are Y-up; the root
 * is positioned at the station's world center. The caller attaches this.group,
 * supplies environmental lighting and disposes resources by traversing it.
 * update() takes seconds, owns no clock/listeners, and also refreshes world anchors.
 */
export default class Architecture
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'ridge-observatory-architecture'
        this.group.position.set(1.1, 0.3, -1.3)

        this.anchors = {
            telescope: new THREE.Vector3(),
            lantern: new THREE.Vector3()
        }
        this.hitTargets = { telescope: null, lantern: null }
        this.target = 'guide'
        this.lightsOn = true
        this._yaw = TARGETS.guide.yaw
        this._elevation = TARGETS.guide.elevation
        this._trackingTime = 0
        this._glows = []
        this._rings = new Map()

        this._setMaterials()
        this._setGeometries()
        this._setStation()
        this._setDome()
        this._setTelescope()
        this._setPathLights()

        // Repeated boards, stonework, ribs and fixture parts share draw calls.
        // Resources are per Architecture, so disposing another instance is safe.
        this._batch(this.group)
        this.setLights(true)
        this.update(0, true)
    }

    _setMaterials()
    {
        const standard = (name, color, roughness = 0.72, metalness = 0.05) =>
        {
            const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).convertSRGBToLinear(), roughness, metalness })
            material.name = name
            return material
        }

        this.materials = {
            navy: standard('observatory-ink', 0x102b36),
            teal: standard('observatory-patinated-teal', 0x236169, 0.56, 0.28),
            deepTeal: standard('observatory-deep-teal', 0x17424b),
            timber: standard('observatory-timber-variation', 0xffffff, 0.93),
            stone: standard('observatory-masonry-variation', 0xffffff, 0.96),
            ivory: standard('observatory-ivory', 0xe5e5ce, 0.48, 0.16),
            mint: standard('observatory-moon-mint', 0x9acbc0, 0.48, 0.22),
            brass: standard('observatory-aged-brass', 0xbca574, 0.43, 0.55),
            coral: standard('observatory-coral-markings', 0xcb7869, 0.66),
            lens: standard('observatory-objective-glass', 0x1f5b73, 0.12, 0.72),
            glassHighlight: new THREE.MeshBasicMaterial({ color: 0xbfe8e2, toneMapped: false }),
            window: standard('observatory-amber-windows', 0xefb570, 0.43),
            lamp: standard('observatory-lantern-glass', 0xffd091, 0.36),
            glow: new THREE.MeshBasicMaterial({
                color: 0xffb760,
                transparent: true,
                opacity: 0.07,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
                toneMapped: false
            })
        }
        this.materials.ivory.side = THREE.DoubleSide
        this.materials.mint.side = THREE.DoubleSide
        this.materials.teal.side = THREE.DoubleSide
        this.materials.lens.emissive.setHex(0x164955).convertSRGBToLinear()
        this.materials.lens.emissiveIntensity = 0.27
        this._warmMaterials = [
            { material: this.materials.window, color: 0xefb570, emission: 0xffac56, intensity: 0.85 },
            { material: this.materials.lamp, color: 0xffd091, emission: 0xffb85e, intensity: 1.65 }
        ]
    }

    _setGeometries()
    {
        this.geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 48),
            post: new THREE.CylinderGeometry(1, 1, 1, 10),
            openCylinder: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true),
            disc: new THREE.CircleGeometry(1, 40),
            bolt: new THREE.SphereGeometry(1, 8, 6)
        }
    }

    _mesh(parent, geometry, material, position, scale = [1, 1, 1], rotation = [0, 0, 0], tint)
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.name = `${material.name || 'observatory'}-${geometry.type}`
        mesh.position.fromArray(position)
        mesh.scale.fromArray(scale)
        mesh.rotation.set(...rotation)
        mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial
        mesh.receiveShadow = !material.isMeshBasicMaterial
        if(tint !== undefined)
            mesh.userData.instanceTint = tint
        parent.add(mesh)
        return mesh
    }

    _box(parent, material, position, size, yaw = 0, tint)
    {
        return this._mesh(parent, this.geometries.box, material, position, size, [0, yaw, 0], tint)
    }

    _cylinder(parent, material, position, radius, height, rotation = [0, 0, 0], open = false)
    {
        return this._mesh(parent, open ? this.geometries.openCylinder : this.geometries.cylinder,
            material, position, [radius, height, radius], rotation)
    }

    _ring(parent, material, position, radius, thickness, rotation = [Math.PI / 2, 0, 0])
    {
        const key = `${radius}:${thickness}`
        if(!this._rings.has(key))
            this._rings.set(key, new THREE.TorusGeometry(radius, thickness, 6, 56))
        return this._mesh(parent, this._rings.get(key), material, position, [1, 1, 1], rotation)
    }

    _beam(parent, material, start, end, radius = 0.025)
    {
        const from = new THREE.Vector3(...start)
        const to = new THREE.Vector3(...end)
        const direction = to.clone().sub(from)
        const beam = this._mesh(parent, this.geometries.post, material,
            from.add(to).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
        return beam
    }

    _radialBox(parent, material, angle, radius, y, size, offset = 0, tint)
    {
        return this._box(parent, material, [
            Math.sin(angle) * radius + Math.cos(angle) * offset,
            y,
            Math.cos(angle) * radius - Math.sin(angle) * offset
        ], size, angle, tint)
    }

    _setStation()
    {
        const station = new THREE.Group()
        station.name = 'station-and-arrival-deck'
        station.rotation.y = FRONT
        this.group.add(station)
        const m = this.materials

        // A low battered plinth meets terrain y=0; the entrance floor is y=0.58.
        this._cylinder(station, m.navy, [0, -0.17, 0], 3.12, 0.26)
        this._cylinder(station, m.deepTeal, [0, -0.005, 0], 2.96, 0.30)
        const stoneColors = [0x485e62, 0x647774, 0x536967, 0x74817a, 0x3e575b]
        for(let course = 0; course < 2; course++)
        {
            for(let index = 0; index < 40; index++)
            {
                const angle = (index + course * 0.5) * TAU / 40
                this._radialBox(station, m.stone, angle, 2.96,
                    -0.09 + course * 0.145, [0.445, 0.125, 0.13], 0,
                    stoneColors[(index * 3 + course) % stoneColors.length])
            }
        }

        this._cylinder(station, m.navy, [0, 0.17, 0], 3.24, 0.17)
        const deckColors = [0x345153, 0x3e5c59, 0x48655e, 0x385755, 0x526c63]
        for(let index = 0; index < 40; index++)
        {
            const z = (index - 19.5) * 0.16
            const width = Math.sqrt(3.20 * 3.20 - z * z) * 2
            this._box(station, m.timber, [0, 0.265, z], [width, 0.055, 0.144], 0,
                deckColors[index % deckColors.length])
        }
        this._ring(station, m.teal, [0, 0.255, 0], 3.22, 0.045)

        this._cylinder(station, m.navy, [0, 1.44, 0], 2.51, 2.30)
        const timberColors = [0x21535a, 0x1b424a, 0x2a5960, 0x214b51, 0x30616a, 0x25484d]
        for(let index = 0; index < 144; index++)
        {
            const angle = index * TAU / 144
            // Leave the door frame clear rather than laying boards over it.
            if(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.235)
                continue
            this._radialBox(station, m.timber, angle, 2.525, 1.43,
                [0.096, 2.22, 0.095], 0, timberColors[(index * 5 + 2) % timberColors.length])
            if(index % 4 === 0)
            {
                // Recessed raised grain: dimensional texture, no texture assets.
                this._radialBox(station, m.deepTeal, angle, 2.58,
                    1.14 + (index % 3) * 0.20, [0.014, 0.90, 0.012], 0.022)
            }
        }
        this._cylinder(station, m.teal, [0, 0.40, 0], 2.615, 0.14)
        this._cylinder(station, m.deepTeal, [0, 2.49, 0], 2.635, 0.16)
        this._ring(station, m.brass, [0, 2.57, 0], 2.65, 0.028)
        this._cylinder(station, m.navy, [0, 2.66, 0], 2.755, 0.14)
        this._ring(station, m.mint, [0, 2.74, 0], 2.75, 0.045)

        for(let index = 0; index < 56; index++)
        {
            this._radialBox(station, m.brass, index * TAU / 56, 2.756, 2.66,
                [0.034, 0.055, 0.022])
        }
        for(const angle of [-1.86, -0.86, 0.86, 1.86, Math.PI])
            this._setWindow(station, angle)

        // Glazed timber entrance, warm transom and an embossed instrument number.
        this._box(station, m.navy, [0, 1.16, 2.535], [1.13, 1.84, 0.16])
        this._box(station, m.teal, [0, 1.13, 2.635], [0.91, 1.67, 0.07])
        for(const x of [-0.535, 0.535])
            this._box(station, m.ivory, [x, 1.18, 2.66], [0.065, 1.89, 0.095])
        this._box(station, m.ivory, [0, 2.115, 2.66], [1.135, 0.07, 0.10])
        this._box(station, m.window, [0, 1.92, 2.685], [0.87, 0.17, 0.022])
        this._box(station, m.navy, [0, 1.57, 2.68], [0.54, 0.48, 0.028])
        this._mesh(station, this.geometries.disc, m.window, [0, 1.57, 2.70], [0.19, 0.19, 1])
        this._ring(station, m.brass, [0, 1.57, 2.71], 0.205, 0.025, [0, 0, 0])
        this._box(station, m.brass, [0.31, 1.03, 2.72], [0.032, 0.19, 0.035])
        for(const x of [-0.25, 0, 0.25])
            this._box(station, m.deepTeal, [x, 0.74, 2.68], [0.018, 0.53, 0.024])
        this._box(station, m.navy, [0, 2.29, 2.64], [1.04, 0.24, 0.065])
        this._setEmblem(station)

        // The deck projects toward (-X,+Z), with three broad, grounded steps.
        this._box(station, m.navy, [0, 0.16, 3.02], [2.42, 0.20, 1.07])
        for(let index = 0; index < 11; index++)
        {
            this._box(station, m.timber, [0, 0.265, 2.52 + index * 0.098],
                [2.40, 0.055, 0.085], 0, deckColors[(index + 2) % deckColors.length])
        }
        for(const x of [-1.04, 1.04])
        {
            this._box(station, m.deepTeal, [x, -0.01, 3.36], [0.20, 0.57, 0.20])
            for(const z of [2.62, 3.50])
            {
                this._box(station, m.teal, [x, 0.65, z], [0.075, 0.79, 0.075])
                this._box(station, m.brass, [x, 1.055, z], [0.105, 0.04, 0.105])
            }
            this._beam(station, m.ivory, [x, 1.055, 2.60], [x, 1.055, 3.53], 0.035)
            this._beam(station, m.teal, [x, 0.64, 2.60], [x, 0.64, 3.53], 0.022)
        }
        for(let index = 0; index < 3; index++)
        {
            const top = 0.12 - index * 0.14
            const height = top + 0.30
            const width = 1.78 + index * 0.10
            const z = 3.64 + index * 0.22
            this._box(station, m.deepTeal, [0, -0.30 + height / 2, z], [width, height, 0.29])
            this._box(station, m.mint, [0, top + 0.015, z + 0.09], [width, 0.03, 0.065])
            this._box(station, m.lamp, [0, top - 0.05, z + 0.151], [width * 0.65, 0.022, 0.012])
        }
        for(const sign of [-1, 1])
            this._setBalustrade(station, sign)
    }

    _setWindow(parent, angle)
    {
        const m = this.materials
        this._radialBox(parent, m.navy, angle, 2.57, 1.49, [0.88, 1.20, 0.15])
        this._radialBox(parent, m.window, angle, 2.657, 1.49, [0.71, 1.02, 0.026])
        for(const offset of [-0.39, 0.39])
            this._radialBox(parent, m.mint, angle, 2.69, 1.49, [0.045, 1.17, 0.055], offset)
        for(const y of [0.925, 2.055])
            this._radialBox(parent, m.mint, angle, 2.69, y, [0.82, 0.045, 0.055])
        this._radialBox(parent, m.navy, angle, 2.69, 1.49, [0.032, 1.04, 0.045])
        this._radialBox(parent, m.navy, angle, 2.69, 1.54, [0.72, 0.032, 0.045])
        this._radialBox(parent, m.brass, angle, 2.73, 0.88, [0.96, 0.075, 0.25])
        this._radialBox(parent, m.deepTeal, angle, 2.70, 2.12, [0.98, 0.07, 0.22])
    }

    _setEmblem(parent)
    {
        const m = this.materials
        this._ring(parent, m.brass, [-0.29, 2.29, 2.683], 0.069, 0.009, [0, 0, 0])
        this._box(parent, m.mint, [-0.29, 2.29, 2.69], [0.015, 0.18, 0.015])
        this._box(parent, m.mint, [-0.29, 2.29, 2.69], [0.18, 0.015, 0.015])
        // Small seven-segment relief numerals read '07' without fonts or a canvas.
        const digits = [
            { x: 0.02, segments: [0, 1, 2, 3, 4, 5] },
            { x: 0.24, segments: [0, 1, 2] }
        ]
        const segments = [[0, 0.075, 0.115, 0.015], [0.057, 0.038, 0.015, 0.075],
            [0.057, -0.038, 0.015, 0.075], [0, -0.075, 0.115, 0.015],
            [-0.057, -0.038, 0.015, 0.075], [-0.057, 0.038, 0.015, 0.075]]
        for(const digit of digits)
        {
            for(const index of digit.segments)
            {
                const [x, y, width, height] = segments[index]
                this._box(parent, m.ivory, [digit.x + x, 2.29 + y, 2.685], [width, height, 0.015])
            }
        }
        this._box(parent, m.coral, [0.43, 2.29, 2.685], [0.025, 0.14, 0.018])
    }

    _setBalustrade(parent, sign)
    {
        const radius = 3.13
        const start = sign > 0 ? 0.52 : Math.PI + 0.45
        const end = sign > 0 ? Math.PI - 0.45 : TAU - 0.52
        for(let index = 0; index < 9; index++)
        {
            const angle = start + (end - start) * index / 8
            const x = Math.sin(angle) * radius
            const z = Math.cos(angle) * radius
            this._beam(parent, this.materials.teal, [x, 0.29, z], [x, 0.99, z], 0.028)
        }
        for(const [y, thickness, material] of [[0.99, 0.027, this.materials.brass], [0.62, 0.016, this.materials.teal]])
        {
            const points = []
            for(let index = 0; index <= 32; index++)
            {
                const angle = start + (end - start) * index / 32
                points.push(new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius))
            }
            const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, thickness, 5, false)
            this._mesh(parent, geometry, material, [0, 0, 0])
        }
    }

    _setDome()
    {
        this.dome = new THREE.Group()
        this.dome.name = 'rotating-open-slit-dome'
        this.dome.position.y = DOME_SILL
        this.group.add(this.dome)
        const m = this.materials
        const panelCount = 14
        const panelAngle = (TAU - SLIT_HALF_ANGLE * 2) / panelCount
        const panel = new THREE.SphereGeometry(DOME_RADIUS, 5, 22,
            Math.PI / 2, panelAngle - 0.012, 0.025, Math.PI / 2 - 0.025)
        const hem = new THREE.SphereGeometry(DOME_RADIUS + 0.012, 5, 3,
            Math.PI / 2, panelAngle - 0.012, 1.415, Math.PI / 2 - 1.415)
        const ribbon = new THREE.SphereGeometry(DOME_RADIUS + 0.009, 5, 2,
            Math.PI / 2, panelAngle - 0.012, 1.30, 0.025)
        for(let index = 0; index < panelCount; index++)
        {
            const angle = SLIT_HALF_ANGLE + index * panelAngle + 0.006
            const rotation = [0, angle, 0]
            const scale = [1, DOME_RISE / DOME_RADIUS, 1]
            this._mesh(this.dome, panel, index % 5 === 3 ? m.mint : m.ivory, [0, 0, 0], scale, rotation)
            this._mesh(this.dome, hem, m.teal, [0, 0, 0], scale, rotation)
            this._mesh(this.dome, ribbon, m.mint, [0, 0, 0], scale, rotation)
        }

        // Meridional ribs and proud slit rails give the dome its instrument silhouette.
        const points = []
        for(let index = 0; index <= 24; index++)
        {
            const angle = 0.025 + (Math.PI / 2 - 0.025) * index / 24
            points.push(new THREE.Vector3(0,
                Math.cos(angle) * (DOME_RISE + 0.022),
                Math.sin(angle) * (DOME_RADIUS + 0.026)))
        }
        const ribCurve = new THREE.CatmullRomCurve3(points)
        const rib = new THREE.TubeGeometry(ribCurve, 26, 0.026, 5, false)
        for(let index = 0; index <= panelCount; index++)
        {
            this._mesh(this.dome, rib, m.deepTeal, [0, 0, 0], [1, 1, 1],
                [0, SLIT_HALF_ANGLE + index * panelAngle, 0])
        }
        const slitRail = new THREE.TubeGeometry(ribCurve, 28, 0.061, 6, false)
        for(const sign of [-1, 1])
        {
            const angle = sign * SLIT_HALF_ANGLE
            this._mesh(this.dome, slitRail, m.mint, [0, 0, 0], [1, 1, 1], [0, angle, 0])
            for(let index = 0; index < 5; index++)
            {
                const arc = 0.36 + index * 0.26
                this._mesh(this.dome, this.geometries.bolt, m.brass, [
                    Math.sin(angle) * Math.sin(arc) * (DOME_RADIUS + 0.075),
                    Math.cos(arc) * (DOME_RISE + 0.065),
                    Math.cos(angle) * Math.sin(arc) * (DOME_RADIUS + 0.075)
                ], [0.037, 0.037, 0.037])
            }
            this._radialBox(this.dome, m.teal, angle, 2.73, 0.075, [0.24, 0.24, 0.20])
            this._radialBox(this.dome, m.coral, angle, 2.85, 0.075, [0.12, 0.11, 0.025])
        }
        // No full sphere, cap or crossbar spans the opening above the telescope.
    }

    _setTelescope()
    {
        const m = this.materials
        const pier = new THREE.Group()
        pier.name = 'telescope-stationary-pier'
        this.group.add(pier)
        this._cylinder(pier, m.navy, [0, 0.40, 0], 0.64, 0.20)
        this._cylinder(pier, m.teal, [0, 1.22, 0], 0.30, 1.56)
        this._ring(pier, m.brass, [0, 1.89, 0], 0.31, 0.035)
        this._cylinder(pier, m.ivory, [0, 2.10, 0], 0.47, 0.20)
        this._cylinder(pier, m.navy, [0, 2.25, 0], 0.53, 0.13)

        this.telescopeAzimuth = new THREE.Group()
        this.telescopeAzimuth.name = 'telescope-azimuth-yoke'
        this.telescopeAzimuth.position.y = 2.32
        this.group.add(this.telescopeAzimuth)
        this.hitTargets.telescope = this.telescopeAzimuth
        this._box(this.telescopeAzimuth, m.teal, [0, 0.05, 0], [1.47, 0.18, 0.56])
        for(const x of [-0.66, 0.66])
        {
            this._box(this.telescopeAzimuth, m.teal, [x, 0.34, 0], [0.14, 0.63, 0.36])
            this._cylinder(this.telescopeAzimuth, m.brass, [x, 0.60, 0], 0.23, 0.17, [0, 0, Math.PI / 2])
            this._cylinder(this.telescopeAzimuth, m.navy, [x * 1.13, 0.60, 0], 0.12, 0.035, [0, 0, Math.PI / 2])
        }

        this.telescopeElevation = new THREE.Group()
        this.telescopeElevation.name = 'telescope-elevation-cradle'
        this.telescopeElevation.position.y = 0.60
        this.telescopeAzimuth.add(this.telescopeElevation)
        const telescope = this.telescopeElevation
        const alongZ = [Math.PI / 2, 0, 0]
        this._box(telescope, m.navy, [0, -0.33, 0.42], [0.30, 0.17, 1.90])
        this._cylinder(telescope, m.ivory, [0, 0, 0.85], 0.40, 2.26, alongZ)
        this._cylinder(telescope, m.teal, [0, 0, -0.39], 0.43, 0.26, alongZ)
        this._cylinder(telescope, m.navy, [0, 0, -0.64], 0.14, 0.28, alongZ)
        this._cylinder(telescope, m.brass, [0, 0, -0.82], 0.10, 0.09, alongZ)
        for(const z of [-0.08, 1.25])
        {
            this._ring(telescope, m.teal, [0, 0, z], 0.407, 0.048, [0, 0, 0])
            this._box(telescope, m.brass, [0, -0.43, z], [0.22, 0.12, 0.12])
        }

        // An open dew hood surrounds a recessed, visibly glazed objective.
        this._cylinder(telescope, m.teal, [0, 0, 2.20], 0.485, 0.58, alongZ, true)
        this._cylinder(telescope, m.navy, [0, 0, 2.34], 0.450, 0.25, alongZ, true)
        this._ring(telescope, m.ivory, [0, 0, 2.505], 0.471, 0.035, [0, 0, 0])
        this._mesh(telescope, this.geometries.disc, m.lens, [0, 0, 2.455], [0.441, 0.441, 1])
        this._ring(telescope, m.brass, [0, 0, 2.463], 0.424, 0.013, [0, 0, 0])
        this._ring(telescope, m.teal, [0, 0, 2.467], 0.332, 0.010, [0, 0, 0])
        const glint = new THREE.TorusGeometry(0.30, 0.014, 4, 24, 1.05)
        this._mesh(telescope, glint, m.glassHighlight, [-0.035, 0.02, 2.475], [1, 1, 1], [0, 0, 0.38])
        this._mesh(telescope, this.geometries.bolt, m.glassHighlight,
            [-0.19, 0.20, 2.48], [0.035, 0.065, 0.008])

        // A parallel finder, focusing wheel, saddle, screws and a coral ID band.
        this._box(telescope, m.brass, [0.48, 0.27, 0.45], [0.28, 0.08, 0.08])
        this._box(telescope, m.brass, [0.48, 0.27, 1.15], [0.28, 0.08, 0.08])
        this._cylinder(telescope, m.mint, [0.55, 0.32, 0.86], 0.105, 1.35, alongZ)
        this._cylinder(telescope, m.navy, [0.55, 0.32, 1.57], 0.12, 0.14, alongZ, true)
        this._mesh(telescope, this.geometries.disc, m.lens, [0.55, 0.32, 1.64], [0.095, 0.095, 1])
        this._cylinder(telescope, m.coral, [0.47, -0.08, -0.32], 0.12, 0.10, [0, 0, Math.PI / 2])
        this._ring(telescope, m.brass, [0.53, -0.08, -0.32], 0.125, 0.019, [0, Math.PI / 2, 0])
        this._ring(telescope, m.coral, [0, 0, 1.83], 0.403, 0.023, [0, 0, 0])
        for(const x of [-0.28, 0.28])
        {
            this._mesh(telescope, this.geometries.bolt, m.brass,
                [x, 0.29, -0.47], [0.033, 0.033, 0.033])
        }

        // Keep an Object3D marker through batching; the anchor follows the glass.
        this._telescopeMarker = new THREE.Object3D()
        this._telescopeMarker.name = 'telescope-glass-focus'
        this._telescopeMarker.position.set(0, 0, 2.49)
        telescope.add(this._telescopeMarker)
    }

    _setPathLights()
    {
        const fixtures = new THREE.Group()
        fixtures.name = 'arrival-path-lanterns'
        this.group.add(fixtures)
        const bodies = new THREE.Group()
        bodies.name = 'selectable-path-lanterns'
        fixtures.add(bodies)
        this.hitTargets.lantern = bodies
        const m = this.materials
        // World-space siting follows the caller's path and leaves the west chart clear.
        const sites = [[-1.85, 2.48], [-3.35, 1.95], [-4.75, 3.48], [-6.24, 4.18]]
        const cap = new THREE.CylinderGeometry(0.08, 0.28, 0.11, 4)
        for(let index = 0; index < sites.length; index++)
        {
            const fixture = new THREE.Group()
            fixture.name = `arrival-lantern-${index + 1}`
            bodies.add(fixture)
            const [worldX, worldZ] = sites[index]
            const x = worldX - this.group.position.x
            const z = worldZ - this.group.position.z
            const ground = -this.group.position.y
            const yaw = FRONT + (index % 2 === 0 ? 0.10 : -0.10)
            this._box(fixture, m.navy, [x, ground + 0.045, z], [0.35, 0.09, 0.35], yaw)
            this._box(fixture, m.teal, [x, ground + 0.31, z], [0.14, 0.48, 0.14], yaw)
            this._box(fixture, m.brass, [x, ground + 0.52, z], [0.29, 0.055, 0.29], yaw)
            this._box(fixture, m.lamp, [x, ground + 0.675, z], [0.21, 0.26, 0.21], yaw)
            for(const sideX of [-0.13, 0.13])
            {
                for(const sideZ of [-0.13, 0.13])
                {
                    const dx = Math.cos(yaw) * sideX + Math.sin(yaw) * sideZ
                    const dz = -Math.sin(yaw) * sideX + Math.cos(yaw) * sideZ
                    this._box(fixture, m.navy, [x + dx, ground + 0.68, z + dz], [0.025, 0.32, 0.025], yaw)
                }
            }
            this._box(fixture, m.deepTeal, [x, ground + 0.835, z], [0.36, 0.055, 0.36], yaw)
            this._mesh(fixture, cap, m.mint, [x, ground + 0.915, z], [1, 1, 1], [0, yaw + Math.PI / 4, 0])
            this._mesh(fixture, this.geometries.bolt, m.brass, [x, ground + 0.99, z], [0.04, 0.04, 0.04])
            this._box(fixture, m.coral, [x, ground + 0.36, z + 0.077], [0.045, 0.10, 0.012])

            // Layered pools are geometry, not lights: the host owns scene lighting.
            const pool = new THREE.Group()
            pool.name = `lantern-${index + 1}-warm-pool`
            fixtures.add(pool)
            for(let layer = 0; layer < 3; layer++)
            {
                const radius = 0.78 - layer * 0.20
                this._mesh(pool, this.geometries.disc, m.glow,
                    [x, ground + 0.012 + layer * 0.002, z], [radius, radius, 1], [-Math.PI / 2, 0, 0])
            }
            this._glows.push(pool)

            if(index === 2)
            {
                this._lanternMarker = new THREE.Object3D()
                this._lanternMarker.name = 'path-lantern-focus'
                this._lanternMarker.position.set(x, ground + 0.69, z)
                fixtures.add(this._lanternMarker)
            }
        }
    }

    _batch(parent)
    {
        const batches = new Map()
        for(const child of [...parent.children])
        {
            if(child.isGroup)
                this._batch(child)
            if(!child.isMesh || child.isInstancedMesh)
                continue
            const key = `${child.geometry.uuid}:${child.material.uuid}`
            if(!batches.has(key))
                batches.set(key, [])
            batches.get(key).push(child)
        }
        for(const meshes of batches.values())
        {
            if(meshes.length < 2)
                continue
            const first = meshes[0]
            const batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
            batch.name = `${first.material.name || 'observatory'}-instances`
            batch.castShadow = first.castShadow
            batch.receiveShadow = first.receiveShadow
            const hasTint = meshes.some((mesh) => mesh.userData.instanceTint !== undefined)
            const tint = new THREE.Color()
            meshes.forEach((mesh, index) =>
            {
                mesh.updateMatrix()
                batch.setMatrixAt(index, mesh.matrix)
                if(hasTint)
                    batch.setColorAt(index, tint.setHex(mesh.userData.instanceTint === undefined ? 0xffffff : mesh.userData.instanceTint).convertSRGBToLinear())
                parent.remove(mesh)
            })
            batch.instanceMatrix.needsUpdate = true
            if(batch.instanceColor)
                batch.instanceColor.needsUpdate = true
            parent.add(batch)
        }
    }

    /** Select a composed front-facing pose; the dome slit follows the same yaw. */
    setTarget(target)
    {
        if(!Object.prototype.hasOwnProperty.call(TARGETS, target))
            return false
        this.target = target
        return true
    }

    /** Toggle the arrival path; the station windows remain a steady warm landmark. */
    setLights(enabled)
    {
        this.lightsOn = Boolean(enabled)
        for(const item of this._warmMaterials)
        {
            const lit = item.material === this.materials.window || this.lightsOn
            item.material.color.setHex(lit ? item.color : 0x293f43).convertSRGBToLinear()
            item.material.emissive.setHex(lit ? item.emission : 0x000000).convertSRGBToLinear()
            item.material.emissiveIntensity = lit ? item.intensity : 0
        }
        for(const glow of this._glows)
            glow.visible = this.lightsOn
    }

    update(deltaSeconds = 0, reducedMotion = false)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.min(Math.max(deltaSeconds, 0), 0.1) : 0
        const pose = TARGETS[this.target]
        if(!reducedMotion)
            this._trackingTime = (this._trackingTime + delta) % (TAU * 100)
        const tracking = !reducedMotion && this.target === 'moon' ? Math.sin(this._trackingTime * 0.25) * 0.004 : 0
        const yaw = pose.yaw + tracking
        const elevation = pose.elevation
        const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 3.8)
        const yawDifference = Math.atan2(Math.sin(yaw - this._yaw), Math.cos(yaw - this._yaw))
        this._yaw += yawDifference * blend
        this._elevation += (elevation - this._elevation) * blend
        this.dome.rotation.y = this._yaw
        this.telescopeAzimuth.rotation.y = this._yaw
        this.telescopeElevation.rotation.x = -this._elevation
        this._telescopeMarker.getWorldPosition(this.anchors.telescope)
        this._lanternMarker.getWorldPosition(this.anchors.lantern)
    }
}