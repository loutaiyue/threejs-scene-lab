import * as THREE from 'three'
import { box, mesh, rod, tube, lathe, textPlane, canvasTexture, optimizeStaticParts } from './Craft.js'

const STATIC_DETAILS = new Set([
    'back-wainscot-panel', 'back-recessed-panel', 'left-wainscot-panel', 'left-recessed-panel',
    'shaped-fern-leaf', 'window-cross-bar', 'library-fluted-side', 'library-shelf',
    'lower-cupboard-door', 'cupboard-recess', 'cabinet-brass-pull', 'labelled-spare-parts-drawer',
    'brass-drawer-label-frame', 'ivory-drawer-label', 'drawer-cup-handle', 'bottle-paper-label',
    'turned-chair-leg', 'chair-stile', 'chair-back-spindle', 'chair-cross-stretcher', 'rug-fringe'
])

/** A roofless, inhabited room. The window is cut out of the wall, not painted on. */
export default class Interior
{
    constructor(materials)
    {
        this.m = materials
        this.group = new THREE.Group()
        this.group.name = 'rainy-watchmakers-interior'
        this.seed = 707
        this.floor(); this.walls(); this.window(); this.library(); this.sideboard(); this.chair(); this.rug()
        optimizeStaticParts(this.group, (part) => STATIC_DETAILS.has(part.name))
    }

    random()
    {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
        return this.seed / 4294967296
    }

    instances(parent, name, geometry, material, transforms)
    {
        const result = new THREE.InstancedMesh(geometry, material, transforms.length)
        result.name = name
        const dummy = new THREE.Object3D()
        transforms.forEach((part, index) =>
        {
            dummy.position.set(...part.p)
            dummy.rotation.set(...(part.r || [0, 0, 0]))
            dummy.scale.set(...(part.s || [1, 1, 1])); dummy.updateMatrix()
            result.setMatrixAt(index, dummy.matrix)
            if(part.color) result.setColorAt(index, new THREE.Color(part.color))
        })
        result.castShadow = true; result.receiveShadow = true
        parent.add(result)
        return result
    }

    floor()
    {
        const g = this.group, m = this.m
        box(g, 'cutaway-floor', [9.05, 0.43, 7.1], [0, -0.3, 0], m.woodDark, 0.09)
        box(g, 'plinth-front-inlay', [8.9, 0.026, 0.018], [0, -0.27, 3.551], m.brassDark, 0)
        const planks = [], nails = []
        for(let x = 0; x < 24; x++) for(let row = 0; row < 4; row++)
        {
            const px = -4.3 + x * 0.374, z = -2.62 + row * 1.75
            planks.push({ p: [px, -0.055, z], color: new THREE.Color().setHSL(0.085, 0.14, 0.77 + this.random() * 0.2) })
            for(const end of [-0.78, 0.78]) nails.push({ p: [px - 0.12, 0.005, z + end] })
        }
        this.instances(g, 'individual-oak-floorboards', new THREE.BoxGeometry(0.365, 0.1, 1.736), m.wood, planks)
        this.instances(g, 'floorboard-cut-nails', new THREE.CylinderGeometry(0.008, 0.008, 0.006, 5), m.ink, nails)
        box(g, 'oak-threshold-front', [9, 0.07, 0.12], [0, 0.015, 3.49], m.woodDark, 0.012)
        box(g, 'oak-threshold-right', [0.12, 0.07, 7.06], [4.46, 0.015, 0], m.woodDark, 0.012)
        box(g, 'makers-brass-plaque', [2.2, 0.2, 0.016], [0, -0.29, 3.562], m.brass, 0.015)
        textPlane(g, 'makers-engraved-name', "L’HEURE BLEUE  ·  08", 1.95, 0.13, [0, -0.29, 3.577], { color: '#302a20', fontSize: 29 })
    }

    arch(radius, base, spring)
    {
        const shape = new THREE.Shape()
        shape.moveTo(-radius, base); shape.lineTo(radius, base); shape.lineTo(radius, spring)
        shape.absarc(0, spring, radius, 0, Math.PI, false); shape.lineTo(-radius, base)
        return shape
    }

    walls()
    {
        const g = this.group, m = this.m
        const outer = new THREE.Shape()
        outer.moveTo(-4.45, -0.02); outer.lineTo(4.45, -0.02); outer.lineTo(4.45, 4.94); outer.lineTo(-4.45, 4.94); outer.closePath()
        const opening = new THREE.Path()
        opening.moveTo(-1.31, 1.65); opening.lineTo(-1.31, 3.4)
        opening.absarc(0, 3.4, 1.31, Math.PI, 0, true); opening.lineTo(1.31, 1.65); opening.closePath()
        outer.holes.push(opening)
        mesh(g, 'arched-window-wall', new THREE.ExtrudeGeometry(outer, { depth: 0.18, bevelEnabled: false, curveSegments: 48 }), m.wall, [0, 0, -3.52])
        box(g, 'left-plaster-wall', [0.2, 4.94, 5.25], [-4.46, 2.45, -0.9], m.wall, 0.02)
        for(const [y, h, depth] of [[0.11, 0.2, 0.15], [1.18, 0.13, 0.11], [4.76, 0.13, 0.16], [4.89, 0.13, 0.25]])
        {
            box(g, 'back-moulded-cornice', [8.88, h, depth], [0, y, -3.3], m.woodDark, 0.018)
            box(g, 'left-moulded-cornice', [depth, h, 5.37], [-4.3, y, -0.87], m.woodDark, 0.018)
        }
        for(let i = 0; i < 10; i++)
        {
            const x = -4 + i * 0.89
            box(g, 'back-wainscot-panel', [0.78, 0.86, 0.055], [x, 0.65, -3.32], m.wood, 0.018)
            box(g, 'back-recessed-panel', [0.62, 0.64, 0.025], [x, 0.65, -3.279], m.woodDark, 0.018)
        }
        for(let i = 0; i < 6; i++)
        {
            const z = -3.02 + i * 0.87
            box(g, 'left-wainscot-panel', [0.055, 0.86, 0.76], [-4.3, 0.65, z], m.wood, 0.014)
            box(g, 'left-recessed-panel', [0.025, 0.65, 0.6], [-4.259, 0.65, z], m.woodDark, 0.014)
        }
        // The open ends show the thickness of the joinery rather than an infinitely thin cut.
        box(g, 'left-cutaway-end-post', [0.29, 4.98, 0.2], [-4.4, 2.46, 1.8], m.woodDark, 0.03)
        box(g, 'right-cutaway-end-post', [0.24, 4.98, 0.28], [4.4, 2.46, -3.39], m.woodDark, 0.03)
    }

    window()
    {
        const g = this.group, m = this.m
        const frame = new THREE.Group(); frame.name = 'window-arch-moulding'; g.add(frame)
        for(const [outer, inner, z, material] of [[1.51, 1.34, -3.34, m.woodDark], [1.4, 1.31, -3.19, m.wood], [1.326, 1.296, -3.125, m.brassDark]])
        {
            const shape = this.arch(outer, 1.53, 3.4)
            const hole = new THREE.Path()
            hole.moveTo(-inner, 1.66); hole.lineTo(-inner, 3.4); hole.absarc(0, 3.4, inner, Math.PI, 0, true); hole.lineTo(inner, 1.66); hole.closePath()
            shape.holes.push(hole)
            mesh(frame, 'profiled-arched-sash', new THREE.ExtrudeGeometry(shape, { depth: 0.075, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 48 }), material, [0, 0, z])
        }
        const sky = canvasTexture(512, 1024, (c, w, h) =>
        {
            const gradient = c.createLinearGradient(0, 0, 0, h)
            gradient.addColorStop(0, '#17283c'); gradient.addColorStop(0.5, '#48677a'); gradient.addColorStop(1, '#9aaca5')
            c.fillStyle = gradient; c.fillRect(0, 0, w, h)
            for(let layer = 0; layer < 3; layer++)
            {
                c.fillStyle = ['#506575', '#334b5c', '#233b4b'][layer]
                for(let i = 0; i < 9; i++)
                {
                    const x = i * 72 - layer * 24, top = 540 + layer * 90 + Math.sin(i * 4.2 + layer) * 70
                    c.fillRect(x, top, 62, h - top)
                    c.beginPath(); c.moveTo(x - 4, top); c.lineTo(x + 31, top - 40); c.lineTo(x + 66, top); c.fill()
                    for(let y = top + 27; y < h; y += 55) for(let dx = 13; dx < 55; dx += 25)
                    { c.fillStyle = (i + Math.round(y)) % 3 ? '#a99d76' : '#304856'; c.fillRect(x + dx, y, 9, 18); c.fillStyle = ['#506575', '#334b5c', '#233b4b'][layer] }
                }
            }
            c.strokeStyle = 'rgba(183,212,218,.17)'; c.lineWidth = 1
            for(let i = 0; i < 100; i++) { const x = this.random() * w, y = this.random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 40); c.stroke() }
        })
        const skyMaterial = new THREE.MeshBasicMaterial({ map: sky, color: sky ? 0xffffff : 0x557482, side: THREE.DoubleSide })
        const skyline = new THREE.ShapeGeometry(this.arch(1.31, 1.65, 3.4), 48)
        const skyPositions = skyline.getAttribute('position'), uv = skyline.getAttribute('uv')
        for(let i = 0; i < skyPositions.count; i++)
            uv.setXY(i, (skyPositions.getX(i) + 1.31) / 2.62, (skyPositions.getY(i) - 1.65) / 3.06)
        mesh(g, 'distant-rooftops-through-glass', skyline, skyMaterial, [0, 0, -3.65])
        mesh(g, 'rain-glazed-window', new THREE.ShapeGeometry(this.arch(1.3, 1.65, 3.4), 48), m.glass, [0, 0, -3.17])
        box(g, 'window-centre-mullion', [0.07, 2.96, 0.07], [0, 3.16, -3.08], m.woodDark, 0.008)
        for(const y of [2.5, 3.4]) box(g, 'window-cross-bar', [2.61, 0.055, 0.07], [0, y, -3.08], m.woodDark, 0.006)
        box(g, 'deep-window-sill', [3.19, 0.12, 0.56], [0, 1.6, -3.14], m.wood, 0.025)
        rod(g, 'brass-sash-handle', [0.1, 2.58, -2.99], [0.1, 2.79, -2.99], 0.022, m.brass)
        const positions = []
        for(let i = 0; i < 92; i++)
        {
            const x = (this.random() - 0.5) * 2.45, y = 1.73 + this.random() * 1.6
            positions.push(x, y, -3.105, x + 0.008, y + 0.075, -3.105)
        }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc4e4e9, transparent: true, opacity: 0.41, depthWrite: false }))
        this.rain.name = 'rain-on-window'; g.add(this.rain)
        this.plant([-1.1, 1.67, -2.99], 0.48)
        lathe(g, 'sill-ink-bottle', [[0.08, 0], [0.085, 0.17], [0.045, 0.2], [0.04, 0.28]], [0.97, 1.67, -3.03], m.green)
        box(g, 'sill-letter-stack', [0.38, 0.06, 0.2], [0.6, 1.7, -3.03], m.paper, 0.004)
    }

    plant(position, scale)
    {
        const group = new THREE.Group(); group.position.set(...position); group.scale.setScalar(scale); this.group.add(group)
        lathe(group, 'glazed-plant-pot', [[0.22, 0], [0.26, 0.05], [0.31, 0.42], [0.33, 0.44], [0.33, 0.48], [0.29, 0.48]], [0, 0, 0], this.m.burgundy)
        const leafShape = new THREE.Shape(); leafShape.moveTo(0, 0); leafShape.bezierCurveTo(-0.2, 0.14, -0.24, 0.44, 0, 0.75); leafShape.bezierCurveTo(0.17, 0.45, 0.2, 0.2, 0, 0)
        for(let i = 0; i < 9; i++)
        {
            const a = i * 2.4, h = 0.68 + this.random() * 0.5
            const x = Math.cos(a) * 0.32, z = Math.sin(a) * 0.32
            tube(group, 'fern-stem', [[0, 0.39, 0], [x * 0.3, h * 0.8, z * 0.3], [x, h, z]], 0.013, this.m.green)
            const leaf = mesh(group, 'shaped-fern-leaf', new THREE.ShapeGeometry(leafShape, 12), this.m.green, [x, h - 0.07, z])
            leaf.rotation.set(-0.5, a, Math.cos(a) * 0.6); leaf.scale.setScalar(0.6 + this.random() * 0.4)
            const reverse = leaf.clone(); reverse.rotation.y += Math.PI; group.add(reverse)
        }
    }

    library()
    {
        const g = new THREE.Group(); g.name = 'watchmakers-library'; g.position.set(2.93, 0, -2.96); this.group.add(g)
        const m = this.m
        box(g, 'library-back-panel', [2.05, 3.75, 0.075], [0, 1.94, -0.28], m.woodDark)
        for(const x of [-1.05, 1.05]) box(g, 'library-fluted-side', [0.13, 3.95, 0.61], [x, 2.05, 0], m.wood, 0.025)
        for(const [y, w, d, h] of [[0.13, 2.32, 0.76, 0.2], [0.28, 2.22, 0.69, 0.1], [3.97, 2.28, 0.74, 0.13], [4.08, 2.42, 0.83, 0.1]])
            box(g, 'library-stepped-cornice', [w, h, d], [0, y, 0], m.woodDark, 0.02)
        for(const y of [0.94, 1.64, 2.34, 3.04, 3.75]) box(g, 'library-shelf', [2.02, 0.065, 0.56], [0, y, 0], m.wood, 0.009)
        for(const x of [-0.51, 0.51])
        {
            box(g, 'lower-cupboard-door', [0.94, 0.55, 0.07], [x, 0.62, 0.3], m.wood, 0.018)
            box(g, 'cupboard-recess', [0.78, 0.38, 0.018], [x, 0.62, 0.344], m.woodDark, 0.012)
            rod(g, 'cabinet-brass-pull', [x + (x < 0 ? 0.31 : -0.31), 0.59, 0.37], [x + (x < 0 ? 0.31 : -0.31), 0.69, 0.37], 0.015, m.brass)
        }
        const covers = [m.green, m.burgundy, m.blue, m.leather, m.woodDark]
        const parts = covers.map(() => []), pages = [], bands = []
        for(let row = 0; row < 4; row++)
        {
            let x = -0.92
            for(let i = 0; i < 11 && x < 0.87; i++)
            {
                const w = 0.09 + this.random() * 0.1, h = 0.39 + this.random() * 0.2, d = 0.31 + this.random() * 0.07
                const y = 1 + row * 0.7, color = Math.floor(this.random() * covers.length)
                pages.push({ p: [x + w * 0.5, y + h * 0.5, 0.05], s: [w * 0.83, h * 0.94, d * 0.93] })
                for(const sign of [-1, 1]) parts[color].push({ p: [x + w * 0.5 + sign * w * 0.47, y + h * 0.5, 0.05], s: [0.018, h, d] })
                parts[color].push({ p: [x + w * 0.5, y + h * 0.5, 0.05 + d * 0.5], s: [w, h, 0.025] })
                for(const fraction of [0.14, 0.84]) bands.push({ p: [x + w * 0.5, y + h * fraction, 0.07 + d * 0.5], s: [w * 0.82, 0.014, 0.006] })
                x += w + 0.024
            }
        }
        covers.forEach((mat, index) => this.instances(g, 'bound-watchmaking-volumes', new THREE.BoxGeometry(1, 1, 1), mat, parts[index]))
        this.instances(g, 'visible-book-page-blocks', new THREE.BoxGeometry(1, 1, 1), m.linen, pages)
        this.instances(g, 'gilt-book-spine-bands', new THREE.BoxGeometry(1, 1, 1), m.brassDark, bands)
        textPlane(g, 'library-engraved-catalogue', 'HORLOGERIE', 1.45, 0.16, [0, 3.91, 0.38], { color: '#cfb786', fontSize: 29 })
        // A few horizontal folios break the rhythm of upright book spines.
        for(let i = 0; i < 3; i++) box(g, 'oversize-bound-folio', [0.51, 0.065, 0.38], [0.66, 1.05 + i * 0.068, 0.02], covers[i], 0.006)
    }

    sideboard()
    {
        const g = new THREE.Group(); g.position.set(-3.93, 0, -0.35); g.rotation.y = Math.PI * 0.5; this.group.add(g)
        const m = this.m
        box(g, 'left-apothecary-drawer-cabinet', [4.05, 1.12, 0.66], [0, 0.64, 0], m.woodDark)
        box(g, 'sideboard-polished-top', [4.2, 0.1, 0.79], [0, 1.25, 0], m.wood, 0.025)
        for(let row = 0; row < 3; row++) for(let col = 0; col < 7; col++)
        {
            const x = -1.72 + col * 0.575, y = 0.34 + row * 0.31
            box(g, 'labelled-spare-parts-drawer', [0.54, 0.277, 0.06], [x, y, 0.36], m.wood, 0.012)
            box(g, 'brass-drawer-label-frame', [0.22, 0.087, 0.013], [x, y + 0.04, 0.397], m.brassDark, 0.005)
            box(g, 'ivory-drawer-label', [0.175, 0.051, 0.006], [x, y + 0.04, 0.406], m.ivory, 0)
            rod(g, 'drawer-cup-handle', [x - 0.06, y - 0.061, 0.415], [x + 0.06, y - 0.061, 0.415], 0.012, m.brass)
        }
        for(let i = 0; i < 5; i++)
        {
            const x = -1.5 + i * 0.69
            lathe(g, 'amber-oiler-bottle', [[0.06, 0], [0.075, 0.03], [0.075, 0.18 + i * 0.012], [0.035, 0.22 + i * 0.012], [0.035, 0.29 + i * 0.012]], [x, 1.31, -0.07], i % 2 ? m.green : m.burgundy)
            box(g, 'bottle-paper-label', [0.105, 0.085, 0.012], [x, 1.43, 0.01], m.ivory, 0.004)
        }
        const frame = new THREE.Group(); frame.position.set(0.35, 2.7, -0.39); g.add(frame)
        box(frame, 'framed-escapement-drawing', [1.65, 1.28, 0.075], [0, 0, 0], m.woodDark, 0.02)
        box(frame, 'drawing-gilt-mat', [1.51, 1.14, 0.015], [0, 0, 0.049], m.brassDark, 0.004)
        mesh(frame, 'engraved-calibre-plan', new THREE.PlaneGeometry(1.39, 1.02), m.paper, [0, 0, 0.06])
        textPlane(g, 'shop-wall-sign', 'L’HEURE BLEUE', 2.35, 0.32, [-0.15, 4.1, -0.39], { color: '#dac9a4', fontSize: 44 })
        textPlane(g, 'shop-wall-caption', 'RÉPARATIONS  ·  DEPUIS 1924', 2.4, 0.14, [-0.15, 3.8, -0.39], { color: '#d2b888', fontSize: 24 })
        this.plant([-3.78, 1.31, 1.3], 0.55)
    }

    chair()
    {
        const g = new THREE.Group(); g.position.set(1.68, 0, 1.64); g.rotation.y = -0.3; this.group.add(g)
        const m = this.m
        const profile = [[0.035, 0], [0.055, 0.06], [0.035, 0.13], [0.03, 0.44], [0.05, 0.52], [0.055, 0.57]]
        for(const x of [-0.27, 0.27]) for(const z of [-0.25, 0.25]) lathe(g, 'turned-chair-leg', profile, [x, 0.02, z], m.woodDark, 20)
        box(g, 'rounded-leather-seat', [0.78, 0.12, 0.72], [0, 0.65, 0], m.leather, 0.055)
        for(const x of [-0.32, 0.32]) rod(g, 'chair-stile', [x, 0.59, 0.29], [x * 1.08, 1.47, 0.34], 0.032, m.woodDark)
        tube(g, 'curved-bentwood-chair-back', [[-0.35, 1.37, 0.34], [-0.28, 1.51, 0.37], [0, 1.56, 0.39], [0.28, 1.51, 0.37], [0.35, 1.37, 0.34]], 0.057, m.wood)
        for(const x of [-0.19, 0, 0.19]) rod(g, 'chair-back-spindle', [x, 0.77, 0.3], [x, 1.45, 0.36], 0.018, m.wood)
        for(const z of [-0.25, 0.25]) rod(g, 'chair-cross-stretcher', [-0.26, 0.27, z], [0.26, 0.27, z], 0.02, m.woodDark)
    }

    rug()
    {
        const g = this.group, m = this.m
        const carpet = mesh(g, 'woven-persian-rug', new THREE.PlaneGeometry(4.15, 2.14), m.rug, [0.55, 0.012, 1.53])
        carpet.rotation.x = -Math.PI * 0.5
        for(let i = 0; i < 45; i++) for(const z of [0.41, 2.65])
            rod(g, 'rug-fringe', [-1.48 + i * 0.092, 0.016, z], [-1.48 + i * 0.092 + Math.sin(i) * 0.012, 0.016, z + (z > 1 ? 0.095 : -0.095)], 0.007, m.linen)
    }

    update(delta, reduced = false)
    {
        if(reduced || !Number.isFinite(delta) || delta <= 0) return
        const attribute = this.rain.geometry.getAttribute('position'), p = attribute.array
        const dy = Math.min(delta, 0.06) * 0.78
        for(let i = 0; i < p.length; i += 6)
        {
            p[i + 1] -= dy; p[i + 4] -= dy
            if(p[i + 1] < 1.72) { p[i + 1] = 3.31; p[i + 4] = 3.385 }
        }
        attribute.needsUpdate = true
    }
}
