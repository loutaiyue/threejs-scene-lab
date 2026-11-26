import * as THREE from 'three'

const TAU = Math.PI * 2
const UP = new THREE.Vector3(0, 1, 0)
const srgb = (hex) => new THREE.Color(hex).convertSRGBToLinear()
const LOW_TIDE = -0.25
const HIGH_TIDE = 0.2

/**
 * Procedural harbor furniture, in Y-up meters. Deck top is exactly Y = 0.9.
 * The host owns the ocean, lights, render loop, interaction and disposal.
 * Dispose unique geometries/materials by traversing group; there are no assets,
 * timers, listeners, textures or resources shared between Harbor instances.
 */
export default class Harbor
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'tide-post-harbor'
        this.anchors = { beacon: new THREE.Vector3() }
        this.hitTargets = { beacon: null }
        this.beaconOn = true
        this.tideHeight = LOW_TIDE
        this._clock = 0
        this._reducedMotion = false
        this._moorings = []
        this._v = new THREE.Vector3()
        this._tangent = new THREE.Vector3()
        this._normal = new THREE.Vector3()
        this._binormal = new THREE.Vector3()
        this._resources()
        this._pier()
        this._railings()
        this._boat()
        this._beacon()
        this._cargo()
        this._mooring()
        this._batch(this.group)
        this.setBeacon(true)
        this.update(0, true)
    }

    _resources()
    {
        const standard = (name, color, roughness = 0.8, metalness = 0.03) =>
        {
            const material = new THREE.MeshStandardMaterial({ color: srgb(color), roughness, metalness })
            material.name = 'tide-harbor-' + name
            return material
        }
        this.materials = {
            timber: standard('weathered-board-variation', 0xffffff, 0.94),
            grain: standard('wood-grain-variation', 0xffffff, 0.96),
            beam: standard('endgrain-and-beams', 0x88745a, 0.95),
            pile: standard('salt-darkened-piles', 0x655e4c, 0.98),
            wetPile: standard('tide-darkened-timber', 0x485d52, 0.97),
            ivory: standard('chalk-ivory-paint', 0xf1e4c8, 0.77),
            coral: standard('faded-coral-paint', 0xc77d66, 0.8),
            teal: standard('muted-teal-enamel', 0x6d9991, 0.62, 0.12),
            darkTeal: standard('old-petrol-metal', 0x455d5b, 0.57, 0.42),
            iron: standard('galvanized-iron', 0x687675, 0.52, 0.54),
            brass: standard('aged-brass', 0xb49c62, 0.43, 0.6),
            rope: standard('sun-bleached-hemp', 0xc8b993, 0.99),
            net: standard('sage-fishing-net', 0x84927a, 0.98),
            boatHull: standard('boat-cream-planking', 0xeee0bf, 0.88),
            boatLower: standard('boat-ochre-waterline', 0xc1a26a, 0.9),
            boatInside: standard('boat-inner-timber', 0xbca079, 0.91),
            paper: standard('parcel-kraft-paper', 0xcbb28a, 0.97),
            paperLight: standard('parcel-sunlit-paper', 0xe7d5b3, 0.95),
            lens: standard('amber-fresnel-glass', 0xe6b46c, 0.23, 0.18),
            optic: standard('warm-lantern-optic', 0xffdb98, 0.25)
        }
        this.materials.boatHull.side = THREE.DoubleSide
        this.materials.boatLower.side = THREE.DoubleSide
        this.materials.boatInside.side = THREE.DoubleSide
        this.materials.lens.transparent = true
        this.materials.lens.opacity = 0.65
        this.materials.lens.depthWrite = false
        this.materials.lens.emissive.copy(srgb(0xffb65d))
        this.materials.optic.emissive.copy(srgb(0xffb759))
        const glow = (name, opacity) => new THREE.MeshBasicMaterial({
            name: 'tide-harbor-' + name, color: srgb(0xffcb7f),
            transparent: true, opacity, depthWrite: false,
            side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
            toneMapped: false
        })
        this.materials.beamGlow = glow('soft-amber-cone', 0.055)
        this.materials.coreGlow = glow('small-amber-halo', 0.13)
        this.geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
            sphere: new THREE.SphereGeometry(1, 10, 8),
            ring: new THREE.TorusGeometry(1, 0.055, 6, 36),
            ropeRing: new THREE.TorusGeometry(1, 0.1, 6, 24),
            lifeRing: new THREE.TorusGeometry(0.31, 0.075, 8, 40),
            lifeBand: new THREE.TorusGeometry(0.31, 0.078, 8, 8, Math.PI / 5),
            cone: new THREE.ConeGeometry(1, 1, 24, 1, true)
        }
    }

    _mesh(parent, name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0])
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.name = name
        mesh.position.fromArray(position)
        mesh.scale.fromArray(scale)
        mesh.rotation.set(...rotation)
        mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial
        mesh.receiveShadow = !material.isMeshBasicMaterial
        parent.add(mesh)
        return mesh
    }

    _box(parent, name, material, position, scale, yaw = 0, tint)
    {
        const mesh = this._mesh(parent, name, this.geometries.box, material, position, scale, [0, yaw, 0])
        if(tint !== undefined) mesh.userData.tint = tint
        return mesh
    }

    _rod(parent, name, material, start, end, radius = 0.025)
    {
        const a = new THREE.Vector3(...start)
        const b = new THREE.Vector3(...end)
        const direction = b.clone().sub(a)
        const mesh = this._mesh(parent, name, this.geometries.cylinder, material,
            a.add(b).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        mesh.quaternion.setFromUnitVectors(UP, direction.normalize())
        return mesh
    }

    _curve(parent, name, points, radius, material, closed = false, segments = 24)
    {
        const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), closed)
        return this._mesh(parent, name, new THREE.TubeGeometry(path, segments, radius, 5, closed), material)
    }

    _pier()
    {
        const m = this.materials
        const deck = new THREE.Group()
        deck.name = 'weathered-timber-pier-deck'
        this.group.add(deck)
        const palette = [0xbda782, 0xc6b28e, 0xb6a17e, 0xcdb995, 0xb9a88b, 0xc0af92, 0xb3a48a]
        const pitch = 8 / 28
        for(let row = 0; row < 28; row++)
        {
            const z = -3.5 + pitch * (row + 0.5)
            const joints = row % 2 ? [-6, -4.42, -1.48, 1.47, 4.42, 5.8] : [-6, -3.05, -0.1, 2.85, 5.8]
            for(let index = 0; index < joints.length - 1; index++)
            {
                const left = joints[index]
                const right = joints[index + 1]
                const x = (left + right) / 2
                const width = right - left - 0.022
                this._box(deck, 'individual-salt-worn-deck-board', m.timber,
                    [x, 0.82, z], [width, 0.16, pitch - 0.016], 0,
                    palette[(row * 3 + index) % palette.length])
                // Uneven, broken fibers are geometry rather than a repeating texture.
                for(let fiber = 0; fiber < 2; fiber++)
                {
                    const length = width * (0.32 + ((row + index + fiber) % 4) * 0.12)
                    const offset = Math.sin(row * 7.1 + index * 3 + fiber) * (width - length) * 0.28
                    this._box(deck, 'irregular-deck-grain', m.grain,
                        [x + offset, 0.9008, z + (fiber ? 0.07 : -0.065)],
                        [length, 0.0015, fiber ? 0.008 : 0.012], 0,
                        fiber ? 0xd3c2a4 : 0x9f9378)
                }
                for(const nailX of [left + 0.09, right - 0.09])
                    this._mesh(deck, 'recessed-deck-nail', this.geometries.cylinder, m.iron,
                        [nailX, 0.9007, z - 0.068], [0.014, 0.002, 0.014])
            }
        }
        const structure = new THREE.Group()
        structure.name = 'pier-joists-and-tidal-piles'
        this.group.add(structure)
        for(const z of [-3.25, -1.45, 0.4, 2.25, 4.25])
            this._box(structure, 'deep-crosswise-joist', m.beam, [-0.1, 0.585, z], [11.8, 0.30, 0.19])
        for(const x of [-5.86, -2.86, 0.14, 3.14, 5.66])
            this._box(structure, 'longitudinal-timber-beam', m.beam, [x, 0.51, 0.5], [0.19, 0.22, 8])
        for(const z of [-3.42, 4.42])
        {
            this._box(structure, 'pier-end-fascia', m.beam, [-0.1, 0.70, z], [11.8, 0.25, 0.14])
            this._box(structure, 'faded-ivory-edge-stripe', m.ivory, [-0.1, 0.765, z + (z > 0 ? 0.073 : -0.073)], [11.7, 0.055, 0.012])
        }
        for(const x of [-5.92, 5.72])
            this._box(structure, 'pier-side-fascia', m.beam, [x, 0.70, 0.5], [0.14, 0.25, 7.72])
        const piles = []
        for(const x of [-5.65, -2.8, 0.1, 3.0, 5.45])
            for(const z of [-3.15, 4.1]) piles.push([x, z])
        piles.push([-5.7, -1.75], [-5.7, 1.65], [5.45, -1.0], [5.45, 1.5])
        for(const [x, z] of piles)
        {
            this._mesh(structure, 'submerged-timber-pile', this.geometries.cylinder, m.pile,
                [x, -0.15, z], [0.16, 2.05, 0.16])
            this._mesh(structure, 'old-tidal-stain', this.geometries.cylinder, m.wetPile,
                [x, -0.20, z], [0.163, 0.50, 0.163])
        }
        for(const [x, z] of [[-5.7, 1.65], [5.45, 1.5]])
        {
            for(let mark = 0; mark < 5; mark++)
            {
                this._box(structure, 'painted-tide-gauge-tick', m.ivory,
                    [x - 0.015, -0.2 + mark * 0.18, z + 0.158],
                    [mark % 2 ? 0.085 : 0.145, 0.026, 0.016])
            }
            this._box(structure, 'coral-high-water-datum', m.coral,
                [x, 0.2, z + 0.164], [0.21, 0.026, 0.014])
        }
        for(const [x, z] of [[-5.6, 1.72], [-5.6, -1.9], [4.8, 3.72]]) this._cleat(structure, x, z)
        // Short worn loading marks lead toward the door without filling its path.
        for(let index = 0; index < 4; index++)
            this._box(deck, 'faded-cargo-lane-dash', m.ivory,
                [2.9, 0.903, 1.9 + index * 0.51], [0.085, 0.002, 0.29])
    }

    _cleat(parent, x, z)
    {
        const m = this.materials
        this._box(parent, 'mooring-cleat-footplate', m.iron, [x, 0.928, z], [0.40, 0.055, 0.20])
        for(const side of [-1, 1])
            this._rod(parent, 'cleat-upright', m.darkTeal,
                [x + side * 0.09, 0.94, z], [x + side * 0.12, 1.035, z], 0.034)
        this._rod(parent, 'curved-horn-cleat-bar', m.darkTeal,
            [x - 0.25, 1.055, z], [x + 0.25, 1.055, z], 0.039)
    }

    _railings()
    {
        const rail = new THREE.Group()
        rail.name = 'rear-and-side-hemp-balustrade'
        this.group.add(rail)
        const m = this.materials
        const routes = [
            [[-5.65, -3.15], [-3.8, -3.15], [-1.95, -3.15], [-0.1, -3.15], [1.75, -3.15], [3.6, -3.15], [5.45, -3.15]],
            [[5.45, -3.15], [5.45, -1.4], [5.45, 1.45], [5.45, 3.0], [5.45, 4.1]],
            [[-5.65, -3.15], [-5.65, -2.15]],
            [[-5.65, 3.0], [-5.65, 4.1], [-4.55, 4.1]]
        ]
        const seen = new Set()
        for(const route of routes)
        {
            for(const [x, z] of route)
            {
                const key = x + ':' + z
                if(seen.has(key)) continue
                seen.add(key)
                this._mesh(rail, 'hemp-rail-timber-post', this.geometries.cylinder, m.beam,
                    [x, 1.27, z], [0.105, 1.10, 0.105])
                this._mesh(rail, 'post-ivory-painted-cap', this.geometries.cylinder, m.ivory,
                    [x, 1.77, z], [0.111, 0.12, 0.111])
                this._mesh(rail, 'post-rope-binding', this.geometries.ropeRing, m.rope,
                    [x, 1.565, z], [0.113, 0.113, 0.6], [Math.PI / 2, 0, 0])
            }
            for(let index = 1; index < route.length; index++)
            {
                const a = route[index - 1]
                const b = route[index]
                for(const y of [1.53, 1.19])
                    this._curve(rail, 'naturally-sagging-hemp-railing', [
                        [a[0], y, a[1]],
                        [a[0] * 0.7 + b[0] * 0.3, y - 0.10, a[1] * 0.7 + b[1] * 0.3],
                        [a[0] * 0.3 + b[0] * 0.7, y - 0.10, a[1] * 0.3 + b[1] * 0.7],
                        [b[0], y, b[1]]
                    ], 0.021, m.rope, false, 14)
            }
        }
    }

    _boat()
    {
        const m = this.materials
        this._boatGroup = new THREE.Group()
        this._boatGroup.name = 'floating-hollow-wooden-rowboat'
        this._boatGroup.position.set(-6.6, LOW_TIDE, -0.2)
        this._boatGroup.scale.x = 0.82
        this._boatGroup.rotation.y = -0.04
        this.group.add(this._boatGroup)
        const boat = this._boatGroup
        const outline = new THREE.CatmullRomCurve3([
            [0, 0, 1.73], [0.22, 0, 1.49], [0.40, 0, 1.12], [0.56, 0, 0.60],
            [0.62, 0, 0.05], [0.60, 0, -0.65], [0.48, 0, -1.19], [0.32, 0, -1.52],
            [-0.32, 0, -1.52], [-0.48, 0, -1.19], [-0.60, 0, -0.65],
            [-0.62, 0, 0.05], [-0.56, 0, 0.60], [-0.40, 0, 1.12], [-0.22, 0, 1.49]
        ].map((point) => new THREE.Vector3(...point)), true, 'centripetal')
        const samples = 48
        const ring = (beam, y, length) => Array.from({ length: samples }, (_, index) =>
        {
            const point = outline.getPoint(index / samples)
            return [point.x * beam, y + 0.045 * Math.pow(Math.abs(point.z) / 1.73, 3), point.z * length]
        })
        const keel = ring(0.25, -0.15, 0.83)
        const chine = ring(0.83, 0.09, 0.94)
        const outer = ring(1, 0.55, 1)
        const inner = ring(0.90, 0.55, 0.97)
        const innerChine = ring(0.70, 0.16, 0.87)
        const floor = ring(0.20, -0.06, 0.75)
        this._mesh(boat, 'sealed-ochre-lower-hull', this._strip(keel, chine), m.boatLower)
        this._mesh(boat, 'cream-clinker-hull-sides', this._strip(chine, outer), m.boatHull)
        this._mesh(boat, 'solid-open-gunwale-rim', this._strip(outer, inner), m.teal)
        this._mesh(boat, 'visible-inner-hull-walls', this._strip(inner, innerChine), m.boatInside)
        this._mesh(boat, 'open-bilge-walls', this._strip(innerChine, floor), m.boatInside)
        this._mesh(boat, 'sealed-keel-bottom', this._cap(keel, true), m.boatLower)
        this._mesh(boat, 'inner-bilge-bottom', this._cap(floor, false), m.boatInside)
        this._curve(boat, 'continuous-teal-gunwale', outer.map(([x, y, z]) => [x, y + 0.01, z]), 0.033, m.teal, true, 64)
        for(const level of [0.26, 0.40])
        {
            const progress = (level - 0.09) / (0.55 - 0.09)
            this._curve(boat, 'raised-clinker-plank-seam', ring(0.83 + progress * 0.17, level, 0.94 + progress * 0.06),
                0.009, m.boatLower, true, 64)
        }
        for(const x of [-0.22, -0.073, 0.073, 0.22])
            this._box(boat, 'separate-open-cockpit-floorboard', m.boatInside,
                [x, 0.135, -0.04], [0.132, 0.045, 2.24])
        for(const z of [-0.72, 0.50])
        {
            const width = z < 0 ? 0.96 : 0.98
            this._box(boat, 'interior-rowing-bench', m.boatHull, [0, 0.365, z], [width, 0.075, 0.25])
            for(const x of [-0.37, 0.37])
                this._box(boat, 'bench-support-knee', m.boatInside, [x, 0.26, z], [0.07, 0.20, 0.13])
        }
        for(const z of [-1.03, -0.16, 0.96])
        {
            const width = z > 0.8 ? 0.33 : z < -0.8 ? 0.40 : 0.48
            this._curve(boat, 'exposed-curved-cockpit-rib', [
                [-width, 0.48, z], [-width * 0.86, 0.24, z], [0, 0.115, z],
                [width * 0.86, 0.24, z], [width, 0.48, z]
            ], 0.018, m.boatHull, false, 18)
        }
        for(const side of [-1, 1])
        {
            // Both oars are stowed aboard, clear of the pier and basin boundary.
            const oar = new THREE.Group()
            oar.name = side < 0 ? 'port-wooden-oar' : 'starboard-wooden-oar'
            oar.position.set(side * 0.21, 0.445, 0.02)
            oar.rotation.y = side * 0.12
            boat.add(oar)
            this._rod(oar, 'long-oiled-oar-shaft', m.boatInside, [0, 0, -1.16], [0, 0, 1.08], 0.021)
            this._rod(oar, 'oar-hand-grip', m.boatHull, [0, 0, -1.18], [0, 0, -0.96], 0.029)
            this._box(oar, 'ochre-oar-blade', m.boatLower, [0, 0, 1.22], [0.13, 0.026, 0.40])
            this._box(oar, 'teal-oar-tip', m.teal, [0, 0.002, 1.37], [0.132, 0.028, 0.11])
            this._mesh(boat, 'brass-oarlock', this.geometries.ropeRing, m.brass,
                [side * 0.598, 0.585, -0.16], [0.048, 0.048, 0.5], [0, Math.PI / 2, 0])
        }
        this._box(boat, 'bow-inner-breast-hook', m.teal, [0, 0.525, 1.38], [0.27, 0.06, 0.15])
        this._rod(boat, 'bow-rope-eye', m.brass, [-0.045, 0.59, 1.51], [0.045, 0.59, 1.51], 0.023)
    }

    _strip(first, second)
    {
        const positions = []
        const indices = []
        const length = first.length
        for(const ring of [first, second]) for(const point of ring) positions.push(...point)
        for(let index = 0; index < length; index++)
        {
            const next = (index + 1) % length
            indices.push(index, next, index + length, next, next + length, index + length)
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setIndex(indices)
        geometry.computeVertexNormals()
        return geometry
    }

    _cap(ring, downward)
    {
        const positions = [0, ring[0][1] - 0.015, 0]
        const indices = []
        for(const point of ring) positions.push(...point)
        for(let index = 0; index < ring.length; index++)
        {
            const a = index + 1
            const b = (index + 1) % ring.length + 1
            indices.push(...(downward ? [0, b, a] : [0, a, b]))
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setIndex(indices)
        geometry.computeVertexNormals()
        return geometry
    }

    _beacon()
    {
        const m = this.materials
        const g = this.geometries
        const tower = new THREE.Group()
        tower.name = 'miniature-harbor-beacon-hit-target'
        tower.position.set(4.4, 0.9, 2.6)
        tower.userData.explorationTarget = 'beacon'
        this.group.add(tower)
        this.hitTargets.beacon = tower
        this._box(tower, 'beacon-square-footing', m.ivory, [0, 0.075, 0], [1.1, 0.15, 1.1])
        for(const x of [-0.40, 0.40])
            for(const z of [-0.40, 0.40])
                this._mesh(tower, 'beacon-footing-bolt', g.cylinder, m.iron, [x, 0.165, z], [0.035, 0.035, 0.035])
        this._mesh(tower, 'tower-stone-plinth', g.cylinder, m.coral, [0, 0.25, 0], [0.435, 0.20, 0.435])
        const sections = [
            [0.35, 0.83, 0.405, 0.378, m.ivory],
            [0.83, 1.14, 0.378, 0.360, m.coral],
            [1.14, 1.90, 0.360, 0.320, m.ivory],
            [1.90, 2.16, 0.320, 0.305, m.coral]
        ]
        for(const [bottom, top, bottomRadius, topRadius, material] of sections)
            this._mesh(tower, 'tapered-painted-lighthouse-section',
                new THREE.CylinderGeometry(topRadius, bottomRadius, top - bottom, 24), material,
                [0, (top + bottom) / 2, 0])
        this._box(tower, 'small-tower-service-hatch', m.teal, [0, 0.72, 0.393], [0.24, 0.39, 0.027])
        this._mesh(tower, 'hatch-brass-handle', g.sphere, m.brass, [0.068, 0.72, 0.417], [0.018, 0.018, 0.014])
        this._mesh(tower, 'lantern-support-collar', g.cylinder, m.darkTeal, [0, 2.20, 0], [0.38, 0.10, 0.38])
        this._mesh(tower, 'circular-lantern-catwalk', g.cylinder, m.ivory, [0, 2.315, 0], [0.545, 0.13, 0.545])
        this._mesh(tower, 'lantern-metal-sill', g.cylinder, m.darkTeal, [0, 2.43, 0], [0.45, 0.10, 0.45])
        for(let index = 0; index < 8; index++)
        {
            const angle = TAU * index / 8
            const x = Math.cos(angle) * 0.455
            const z = Math.sin(angle) * 0.455
            this._rod(tower, 'protective-lantern-cage-bar', m.darkTeal, [x, 2.40, z], [x, 3.14, z], 0.018)
        }
        for(const y of [2.43, 2.66, 3.13])
            this._mesh(tower, 'metal-lantern-guard-ring', g.ring, m.darkTeal,
                [0, y, 0], [0.455, 0.455, 0.65], [Math.PI / 2, 0, 0])
        this._mesh(tower, 'lantern-weather-roof',
            new THREE.CylinderGeometry(0.07, 0.525, 0.24, 24), m.teal, [0, 3.255, 0])
        this._mesh(tower, 'roof-finial-stem', g.cylinder, m.brass, [0, 3.405, 0], [0.027, 0.065, 0.027])
        this._mesh(tower, 'roof-finial-ball', g.sphere, m.brass, [0, 3.465, 0], [0.035, 0.035, 0.035])
        this._optic = new THREE.Group()
        this._optic.name = 'slowly-turning-fresnel-optics'
        this._optic.position.y = 2.79
        tower.add(this._optic)
        this._mesh(this._optic, 'warm-steady-beacon-lamp', g.sphere, m.optic, [0, 0, 0], [0.112, 0.19, 0.112])
        for(const y of [-0.18, -0.09, 0, 0.09, 0.18])
            this._mesh(this._optic, 'amber-fresnel-lens-ridge', g.ring, m.lens,
                [0, y, 0], [0.185, 0.185, 0.7], [Math.PI / 2, 0, 0])
        this._mesh(this._optic, 'fresnel-directional-lens', g.cylinder, m.lens,
            [0, 0, 0.19], [0.16, 0.055, 0.16], [Math.PI / 2, 0, 0])
        this._mesh(this._optic, 'brass-optic-retaining-ring', g.ring, m.brass,
            [0, 0, 0.225], [0.172, 0.172, 0.7])
        this._glowGroup = new THREE.Group()
        this._glowGroup.name = 'beacon-visible-warm-light'
        this._optic.add(this._glowGroup)
        const halo = this._mesh(this._glowGroup, 'small-warm-optic-halo', g.sphere, m.coreGlow,
            [0, 0, 0], [0.24, 0.28, 0.24])
        halo.raycast = () => {}
        for(const direction of [-1, 1])
        {
            const beam = this._mesh(this._glowGroup, 'short-soft-harbor-light-cone', g.cone, m.beamGlow,
                [0, 0, direction * 0.70], [0.31, 0.95, 0.31], [-direction * Math.PI / 2, 0, 0])
            beam.raycast = () => {}
        }
        this._beaconAnchor = new THREE.Object3D()
        this._beaconAnchor.name = 'beacon-lantern-world-anchor'
        this._beaconAnchor.position.set(0, 2.79, 0)
        tower.add(this._beaconAnchor)
    }

    _cargo()
    {
        const m = this.materials
        const cargo = new THREE.Group()
        cargo.name = 'small-working-harbor-props'
        this.group.add(cargo)
        const crate = new THREE.Group()
        crate.name = 'open-slatted-fish-crate'
        crate.position.set(4.6, 0.9, 0.85)
        crate.rotation.y = -0.13
        cargo.add(crate)
        this._box(crate, 'fish-crate-bottom', m.beam, [0, 0.045, 0], [0.97, 0.09, 0.69])
        for(const x of [-0.44, 0.44])
            for(const z of [-0.30, 0.30])
                this._box(crate, 'crate-upright', m.teal, [x, 0.24, z], [0.075, 0.46, 0.075])
        for(const y of [0.14, 0.29, 0.43])
        {
            for(const z of [-0.32, 0.32])
                this._box(crate, 'separated-crate-long-slat', m.teal, [0, y, z], [1.0, 0.09, 0.055])
            for(const x of [-0.47, 0.47])
                this._box(crate, 'separated-crate-end-slat', m.teal, [x, y, 0], [0.055, 0.09, 0.61])
        }
        for(const [position, scale, yaw, material] of [
            [[3.38, 1.12, 3.32], [0.67, 0.44, 0.52], 0.08, m.paper],
            [[3.34, 1.49, 3.30], [0.50, 0.30, 0.43], -0.09, m.paperLight]
        ])
        {
            const parcel = new THREE.Group()
            parcel.name = 'twine-bound-outgoing-parcel'
            parcel.position.fromArray(position)
            parcel.rotation.y = yaw
            cargo.add(parcel)
            this._box(parcel, 'wrapped-kraft-parcel', material, [0, 0, 0], scale)
            this._box(parcel, 'parcel-long-twine', m.rope, [0, scale[1] / 2 + 0.002, 0], [0.012, 0.007, scale[2] + 0.007])
            this._box(parcel, 'parcel-cross-twine', m.rope, [0, scale[1] / 2 + 0.004, 0], [scale[0] + 0.007, 0.007, 0.012])
            for(const side of [-1, 1])
                this._box(parcel, 'parcel-vertical-twine', m.rope, [0, 0, side * (scale[2] / 2 + 0.002)], [0.012, scale[1], 0.007])
            this._box(parcel, 'small-ivory-address-label', m.ivory,
                [0.10, scale[1] / 2 + 0.005, 0.06], [0.16, 0.003, 0.10], 0.10)
        }
        const life = new THREE.Group()
        life.name = 'ivory-and-coral-rescue-ring'
        life.position.set(5.34, 1.31, 3.7)
        life.rotation.y = -0.42
        cargo.add(life)
        this._mesh(life, 'rescue-ring-ivory-body', this.geometries.lifeRing, m.ivory)
        for(let index = 0; index < 4; index++)
            this._mesh(life, 'rescue-ring-coral-band', this.geometries.lifeBand, m.coral,
                [0, 0, 0], [1, 1, 1], [0, 0, index * Math.PI / 2 - Math.PI / 10])
        this._curve(life, 'rescue-ring-grab-line', [
            [-0.25, 0.30, 0.02], [-0.43, 0.08, 0.02], [-0.29, -0.29, 0.02],
            [0, -0.41, 0.02], [0.29, -0.29, 0.02], [0.43, 0.08, 0.02], [0.25, 0.30, 0.02]
        ], 0.014, m.rope)
        const net = new THREE.Group()
        net.name = 'rolled-sage-fishing-net'
        net.position.set(-4.55, 1.13, -2.52)
        net.rotation.y = 0.16
        cargo.add(net)
        this._mesh(net, 'rolled-net-soft-body', this.geometries.cylinder, m.net,
            [0, 0, 0], [0.20, 1.12, 0.20], [0, 0, Math.PI / 2])
        for(let index = 0; index < 9; index++)
            this._mesh(net, 'rolled-net-woven-cross-ring', this.geometries.ropeRing, m.rope,
                [-0.50 + index * 0.125, 0, 0], [0.201, 0.201, 0.45], [0, Math.PI / 2, 0])
        for(let index = 0; index < 6; index++)
        {
            const angle = TAU * index / 6
            this._rod(net, 'net-longitudinal-woven-cord', m.rope,
                [-0.55, Math.cos(angle) * 0.20, Math.sin(angle) * 0.20],
                [0.55, Math.cos(angle + 0.4) * 0.20, Math.sin(angle + 0.4) * 0.20], 0.009)
        }
        for(const x of [-4.94, -4.77, -4.60])
            this._mesh(cargo, 'small-cork-fishing-float', this.geometries.sphere, m.boatLower,
                [x, 1.01, -2.12], [0.066, 0.082, 0.066])
        // A loose coil beside the landing cleat, clear of the mailbox approach.
        for(let index = 0; index < 4; index++)
            this._mesh(cargo, 'flat-coiled-mooring-rope', this.geometries.ropeRing, m.rope,
                [-5.1, 0.923 + index * 0.007, 2.48],
                [0.15 + index * 0.048, 0.12 + index * 0.042, 0.65], [Math.PI / 2, 0, 0])
    }

    _mooring()
    {
        for(const [name, fixed, aboard, bend] of [
            ['bow', [-5.6, 1.055, 1.72], [0.02, 0.59, 1.51], 0.18],
            ['stern', [-5.6, 1.055, -1.9], [0.27, 0.57, -1.39], -0.17]
        ])
        {
            const curve = new THREE.CubicBezierCurve3(
                new THREE.Vector3(...fixed), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3())
            const segments = 24
            const sides = 6
            const geometry = new THREE.BufferGeometry()
            const positions = new Float32Array((segments + 1) * (sides + 1) * 3)
            const normals = new Float32Array(positions.length)
            const indices = []
            for(let index = 0; index < segments; index++)
                for(let side = 0; side < sides; side++)
                {
                    const a = index * (sides + 1) + side
                    const b = a + sides + 1
                    indices.push(a, a + 1, b, b, a + 1, b + 1)
                }
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
            geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage))
            geometry.setIndex(indices)
            const mesh = this._mesh(this.group, name + '-curved-moving-mooring-line', geometry, this.materials.rope)
            mesh.userData.dynamic = true
            mesh.frustumCulled = false
            this._moorings.push({ mesh, curve, aboard: new THREE.Vector3(...aboard), bend, segments, sides })
        }
    }

    _updateMoorings()
    {
        this._boatGroup.updateMatrix()
        for(const line of this._moorings)
        {
            const { curve, mesh, segments, sides } = line
            curve.v3.copy(line.aboard).applyMatrix4(this._boatGroup.matrix)
            curve.v1.copy(curve.v0).lerp(curve.v3, 0.32)
            curve.v2.copy(curve.v0).lerp(curve.v3, 0.72)
            curve.v1.y -= 0.16
            curve.v2.y -= 0.12
            curve.v1.z += line.bend
            curve.v2.z += line.bend * 0.6
            const positions = mesh.geometry.attributes.position
            const normals = mesh.geometry.attributes.normal
            for(let index = 0; index <= segments; index++)
            {
                const progress = index / segments
                curve.getPoint(progress, this._v)
                curve.getTangent(progress, this._tangent)
                this._normal.crossVectors(this._tangent, UP).normalize()
                this._binormal.crossVectors(this._tangent, this._normal).normalize()
                for(let side = 0; side <= sides; side++)
                {
                    const angle = TAU * side / sides
                    const cos = Math.cos(angle)
                    const sin = Math.sin(angle)
                    const x = this._normal.x * cos + this._binormal.x * sin
                    const y = this._normal.y * cos + this._binormal.y * sin
                    const z = this._normal.z * cos + this._binormal.z * sin
                    const vertex = index * (sides + 1) + side
                    positions.setXYZ(vertex, this._v.x + x * 0.019, this._v.y + y * 0.019, this._v.z + z * 0.019)
                    normals.setXYZ(vertex, x, y, z)
                }
            }
            positions.needsUpdate = true
            normals.needsUpdate = true
            mesh.geometry.computeBoundingSphere()
        }
    }

    _batch(parent)
    {
        // Batch siblings only: the boat and rotating optics keep their own transforms,
        // and every beacon mesh stays below its recursive interaction target.
        for(const child of parent.children.slice()) if(child.isGroup) this._batch(child)
        const batches = new Map()
        for(const child of parent.children)
        {
            if(!child.isMesh || child.isInstancedMesh || child.material.transparent || child.userData.dynamic) continue
            const key = child.geometry.uuid + ':' + child.material.uuid + ':' + child.castShadow + ':' + child.receiveShadow
            if(!batches.has(key)) batches.set(key, [])
            batches.get(key).push(child)
        }
        for(const meshes of batches.values())
        {
            if(meshes.length < 2 && meshes[0].userData.tint === undefined) continue
            const first = meshes[0]
            const batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
            batch.name = parent.name + '-' + first.material.name + '-instances'
            batch.castShadow = first.castShadow
            batch.receiveShadow = first.receiveShadow
            batch.frustumCulled = false
            const hasTint = meshes.some((mesh) => mesh.userData.tint !== undefined)
            meshes.forEach((mesh, index) =>
            {
                mesh.updateMatrix()
                batch.setMatrixAt(index, mesh.matrix)
                if(hasTint) batch.setColorAt(index, srgb(mesh.userData.tint === undefined ? 0xffffff : mesh.userData.tint))
                parent.remove(mesh)
            })
            batch.instanceMatrix.needsUpdate = true
            if(batch.instanceColor) batch.instanceColor.needsUpdate = true
            parent.add(batch)
        }
    }

    setBeacon(enabled)
    {
        this.beaconOn = Boolean(enabled)
        this.materials.optic.emissiveIntensity = this.beaconOn ? 1.8 : 0
        this.materials.lens.emissiveIntensity = this.beaconOn ? 0.55 : 0
        this._glowGroup.visible = this.beaconOn
    }

    setTide(height)
    {
        if(!Number.isFinite(height)) return
        const level = THREE.MathUtils.clamp(height, LOW_TIDE, HIGH_TIDE)
        if(level === this.tideHeight) return
        this.tideHeight = level
        this._floatBoat()
        this._updateMoorings()
    }

    _floatBoat()
    {
        const time = this._clock
        const bob = this._reducedMotion ? 0 : Math.sin(time * 1.12) * 0.02
        this._boatGroup.position.y = this.tideHeight + bob
        this._boatGroup.rotation.x = this._reducedMotion ? 0 : Math.sin(time * 0.73) * 0.006
        this._boatGroup.rotation.z = this._reducedMotion ? 0 : Math.sin(time * 0.91 + 0.4) * 0.008
    }

    update(deltaSeconds = 0, reducedMotion = false)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.1)) : 0
        this._reducedMotion = Boolean(reducedMotion)
        if(!this._reducedMotion)
        {
            this._clock = (this._clock + delta) % (TAU * 10000)
            if(this.beaconOn) this._optic.rotation.y = (this._optic.rotation.y + delta * 0.20) % TAU
        }
        this._floatBoat()
        this._updateMoorings()
        this.group.updateWorldMatrix(true, true)
        this._beaconAnchor.getWorldPosition(this.anchors.beacon)
    }
}
