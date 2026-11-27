import * as THREE from 'three'
import { box, rod, tube, lathe, gear, optimizeStaticParts } from './Craft.js'

const TAU = Math.PI * 2
const DIAL_Y = 2.865
const START_SECONDS = 10 * 3600 + 8 * 60 + 20

// All finish materials belong to the shop. Geometry is local to this clock;
// the owning scene's root traversal disposes both geometry and materials.
function mesh(parent, name, geometry, material, position = [0, 0, 0]) {
    const object = new THREE.Mesh(geometry, material)
    object.name = name
    object.position.fromArray(position)
    object.castShadow = !material.transparent
    object.receiveShadow = true
    parent.add(object)
    return object
}

function relief(parent, name, shape, depth, material, position = [0, 0, 0], bevel = 0.004) {
    return mesh(parent, name, new THREE.ExtrudeGeometry(shape, {
        depth, steps: 1, curveSegments: 24, bevelEnabled: bevel > 0,
        bevelSegments: 3, bevelSize: bevel, bevelThickness: bevel
    }), material, position)
}

function circle(radius, clockwise = false) {
    const path = clockwise ? new THREE.Path() : new THREE.Shape()
    path.absarc(0, 0, radius, 0, TAU, clockwise)
    return path
}

function annulus(parent, name, outer, inner, depth, material, position, bevel = 0.002) {
    const shape = circle(outer)
    shape.holes.push(circle(inner, true))
    return relief(parent, name, shape, depth, material, position, bevel)
}

function arch(width, height, rise = width * 0.5) {
    const shape = new THREE.Shape(), x = width * 0.5, shoulder = height - rise
    shape.moveTo(-x, 0)
    shape.lineTo(x, 0)
    shape.lineTo(x, shoulder)
    shape.bezierCurveTo(x, shoulder + rise * 0.56, x * 0.54, height, 0, height)
    shape.bezierCurveTo(-x * 0.54, height, -x, shoulder + rise * 0.56, -x, shoulder)
    shape.closePath()
    return shape
}

function insetArch(parent, name, width, height, innerWidth, innerHeight, bottom, y, z, material, depth = 0.025) {
    const shape = arch(width, height, width * 0.35)
    const inner = arch(innerWidth, innerHeight, innerWidth * 0.35)
    shape.holes.push(new THREE.Path(inner.getPoints(48).reverse().map(p => new THREE.Vector2(p.x, p.y + bottom))))
    return relief(parent, name, shape, depth, material, [0, y, z])
}

function footprint(width, depth, cut = 0.045) {
    const x = width * 0.5, z = depth * 0.5
    const shape = new THREE.Shape()
    shape.moveTo(-x + cut, -z)
    shape.lineTo(x - cut, -z)
    shape.lineTo(x, -z + cut)
    shape.lineTo(x, z - cut)
    shape.lineTo(x - cut, z)
    shape.lineTo(-x + cut, z)
    shape.lineTo(-x, z - cut)
    shape.lineTo(-x, -z + cut)
    shape.closePath()
    return shape
}

function molding(parent, name, width, depth, y, height, material, bevel = 0.006) {
    const result = relief(parent, name, footprint(width, depth), height, material, [0, y, 0], bevel)
    result.geometry.rotateX(-Math.PI * 0.5)
    return result
}

function turned(parent, name, profile, position, material, segments = 40) {
    const result = lathe(parent, name, profile, position, material, segments)
    result.castShadow = true
    result.receiveShadow = true
    return result
}

// A real twelve-flute section with entasis, not cylinders stuck on a cylinder.
function flutedShaft(parent, name, x, y, z, height, radius, material) {
    const positions = [], indices = [], rings = 16, sides = 96
    for(let j = 0; j <= rings; j++) {
        const t = j / rings, swell = 0.9 + 0.12 * Math.sin(Math.PI * t)
        for(let i = 0; i <= sides; i++) {
            const a = i / sides * TAU
            const r = radius * swell * (0.94 + 0.06 * Math.cos(a * 12))
            positions.push(Math.cos(a) * r, height * t, Math.sin(a) * r)
            if(j < rings && i < sides) {
                const k = j * (sides + 1) + i
                indices.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2)
            }
        }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return mesh(parent, name, geometry, material, [x, y, z])
}

function column(parent, name, x, y, z, height, radius, materials) {
    const { wood, woodDark, brassDark } = materials
    turned(parent, `${name}-foot`, [[0, 0], [radius * 1.37, 0], [radius * 1.4, 0.022],
        [radius * 1.07, 0.04], [radius * 0.96, 0.066], [radius, 0.09]], [x, y, z], woodDark)
    flutedShaft(parent, `${name}-fluted-shaft`, x, y + 0.087, z, height - 0.21, radius, wood)
    turned(parent, `${name}-capital`, [[radius, 0], [radius * 0.96, 0.025], [radius * 1.2, 0.052],
        [radius * 1.43, 0.066], [radius * 1.43, 0.085], [radius * 1.25, 0.1], [0, 0.1]],
    [x, y + height - 0.123, z], woodDark)
    for(const band of [0.056, height - 0.05]) {
        turned(parent, `${name}-brass-collar-${band}`, [[radius * 1.25, 0], [radius * 1.28, 0.003],
            [radius * 1.28, 0.011], [radius * 1.25, 0.014]], [x, y + band, z], brassDark, 32)
    }
}

function scroll(parent, name, points, material, radius = 0.005) {
    return tube(parent, name, points, radius, material)
}

function leaf(parent, name, x, y, z, scale, material, angle = 0) {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.bezierCurveTo(-0.43, 0.43, -0.38, 0.78, 0, 1)
    shape.bezierCurveTo(0.32, 0.64, 0.4, 0.28, 0, 0)
    const result = relief(parent, name, shape, 0.018, material, [x, y, z], 0.008)
    result.scale.setScalar(scale)
    result.rotation.z = angle
    return result
}

function screw(parent, name, x, y, z, material, slotMaterial) {
    const result = turned(parent, name, [[0, 0], [0.012, 0], [0.014, 0.003], [0.01, 0.007], [0, 0.008]], [x, y, z], material, 16)
    result.rotation.x = Math.PI * 0.5
    // A dark machined slot is readable at close range, without a sphere head.
    const slot = box(parent, `${name}-slot`, [0.017, 0.0025, 0.001], [x, y, z + 0.0085], slotMaterial, 0)
    slot.rotation.z = Math.PI * 0.22
}

function strokeShape(ax, ay, bx, by, width) {
    const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy)
    const nx = -dy / length * width * 0.5, ny = dx / length * width * 0.5
    const shape = new THREE.Shape()
    shape.moveTo(ax + nx, ay + ny)
    shape.lineTo(bx + nx, by + ny)
    shape.lineTo(bx - nx, by - ny)
    shape.lineTo(ax - nx, ay - ny)
    shape.closePath()
    return shape
}

// Raised, serifed Roman lettering survives headless rendering. No font request,
// canvas, texture atlas or document global is needed by this model.
function roman(parent, label, x, y, z, angle, material) {
    const group = new THREE.Group()
    group.name = `roman-${label}`
    group.position.set(x, y, z)
    group.rotation.z = -angle
    parent.add(group)
    const spacing = 0.027, width = 0.02, height = 0.065, shapes = []
    const line = (ax, ay, bx, by, w = 0.0042) => shapes.push(strokeShape(ax, ay, bx, by, w))
    Array.from(label).forEach((letter, index) => {
        const offset = (index - (label.length - 1) * 0.5) * spacing
        const left = offset - width * 0.5, right = offset + width * 0.5
        if(letter === 'I') {
            line(offset, -height * 0.5, offset, height * 0.5)
            line(offset - 0.008, height * 0.5, offset + 0.008, height * 0.5, 0.0028)
            line(offset - 0.008, -height * 0.5, offset + 0.008, -height * 0.5, 0.0028)
        }
        else if(letter === 'V') {
            line(left, height * 0.5, offset, -height * 0.5, 0.005)
            line(offset, -height * 0.5, right, height * 0.5, 0.003)
        }
        else {
            line(left, -height * 0.5, right, height * 0.5)
            line(left, height * 0.5, right, -height * 0.5)
        }
    })
    relief(group, 'raised-roman-lettering', shapes, 0.0017, material, [0, 0, 0], 0)
    return group
}

function piercedWheel(parent, name, radius, depth, teeth, x, y, z, material) {
    const shape = new THREE.Shape()
    for(let i = 0; i < teeth * 4; i++) {
        const angle = TAU * i / (teeth * 4)
        const r = radius * (i % 4 === 1 || i % 4 === 2 ? 1 : 0.885)
        if(i === 0) shape.moveTo(Math.cos(angle) * r, Math.sin(angle) * r)
        else shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
    }
    shape.closePath()
    shape.holes.push(circle(radius * 0.115, true))
    for(let i = 0; i < 5; i++) {
        const a = TAU * i / 5, b = a + TAU / 5 - 0.22
        const hole = new THREE.Path()
        hole.moveTo(Math.cos(a) * radius * 0.28, Math.sin(a) * radius * 0.28)
        hole.absarc(0, 0, radius * 0.72, a, b, false)
        hole.lineTo(Math.cos(b) * radius * 0.28, Math.sin(b) * radius * 0.28)
        hole.absarc(0, 0, radius * 0.28, b, a, true)
        hole.closePath()
        shape.holes.push(hole)
    }
    return relief(parent, name, shape, depth, material, [x, y, z], 0.0012)
}

function chain(parent, name, x, y, z, length, material) {
    const shape = new THREE.Shape()
    shape.absellipse(0, 0, 0.009, 0.015, 0, TAU, false)
    const hole = new THREE.Path()
    hole.absellipse(0, 0, 0.005, 0.011, 0, TAU, true)
    shape.holes.push(hole)
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.0028, bevelEnabled: false, curveSegments: 8 })
    geometry.translate(0, 0, -0.0014)
    const count = Math.ceil(length / 0.022)
    const links = new THREE.InstancedMesh(geometry, material, count)
    links.name = name
    links.position.set(x, y, z)
    links.castShadow = true
    // Three r130 culling only knows the base geometry bounds, not all links.
    links.frustumCulled = false
    const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(1, 1, 1)
    for(let i = 0; i < count; i++) {
        quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? Math.PI * 0.5 : 0)
        matrix.compose(new THREE.Vector3(0, -i * 0.022, 0), quaternion, scale)
        links.setMatrixAt(i, matrix)
    }
    links.instanceMatrix.needsUpdate = true
    parent.add(links)
    return links
}

export default class Clock {
    constructor(materials) {
        this.group = new THREE.Group()
        this.group.name = 'heritage-pendulum-clock'
        this.running = true
        this.elapsed = 0
        this.anchor = new THREE.Vector3(0, 2.6, 0.43)
        this.gears = []
        this.hitTargets = []
        this.buildCase(materials)
        this.buildCrown(materials)
        this.buildMovement(materials)
        this.buildDial(materials)
        optimizeStaticParts(this.group, (part) => /^(minute-tick-|carved-cornice-dentil-|bob-etched-rosette-)/.test(part.name))
    }

    buildCase(m) {
        const root = this.group
        // Four carved bun feet and a canted, six-course ogee plinth.
        for(const x of [-0.53, 0.53]) for(const z of [-0.2, 0.2]) {
            turned(root, `turned-bun-foot-${x}-${z}`, [[0, 0], [0.062, 0], [0.079, 0.012],
                [0.084, 0.035], [0.08, 0.067], [0.057, 0.086], [0.057, 0.116], [0, 0.116]], [x, 0, z], m.woodDark)
        }
        const courses = [
            [1.4, 0.62, 0.115, 0.034, m.woodDark],
            [1.37, 0.602, 0.155, 0.03, m.wood],
            [1.30, 0.56, 0.191, 0.045, m.woodLight],
            [1.265, 0.545, 0.242, 0.062, m.wood],
            [1.31, 0.57, 0.31, 0.027, m.woodDark],
            [1.22, 0.55, 0.343, 0.025, m.wood]
        ]
        courses.forEach(([w, d, y, h, material], i) => {
            const element = molding(root, `plinth-molding-${i}`, w, d, y, h, material)
            if(i === 2) this.hitTargets.push(element)
        })
        molding(root, 'plinth-brass-stringing', 1.373, 0.605, 0.15, 0.005, m.brassDark, 0.001)
        // Backboard and actual sides: there is no opaque box behind the glass.
        const back = relief(root, 'arched-walnut-backboard', arch(1.005, 2.09, 0.2), 0.045, m.woodDark, [0, 0.36, -0.282])
        this.hitTargets.push(back)
        for(const sign of [-1, 1]) {
            const side = new THREE.Group(), sideName = sign > 0 ? 'right' : 'left'
            side.name = `${sideName}-furniture-side`
            side.position.x = sign * 0.477
            side.rotation.y = sign * Math.PI * 0.5
            root.add(side)
            const field = relief(side, `${sideName}-trunk-recessed-panel`, arch(0.43, 1.89, 0.17), 0.012, m.woodLight, [0, 0.435, 0])
            this.hitTargets.push(field)
            insetArch(side, `${sideName}-raised-panel-surround`, 0.485, 1.99, 0.375, 1.76, 0.085, 0.385, 0.008, m.wood, 0.025)
            insetArch(side, `${sideName}-side-ebony-inlay`, 0.389, 1.785, 0.374, 1.768, 0.008, 0.464, 0.012, m.woodDark, 0.002)
            for(const flip of [-1, 1]) {
                scroll(side, `${sideName}-bookmatched-veneer-${flip}`, [[0, 0.62, 0.016], [flip * 0.08, 0.94, 0.016],
                    [flip * 0.11, 1.42, 0.016], [flip * 0.055, 1.93, 0.016], [0, 2.15, 0.016]], m.wood, 0.006)
                leaf(side, `${sideName}-side-marquetry-${flip}`, 0, 1.43, 0.018, 0.17, m.woodDark, flip * 0.47)
            }
            column(root, `${sideName}-trunk-column`, sign * 0.45, 0.39, 0.277, 1.98, 0.041, m)
        }
        const door = insetArch(root, 'arched-opening-door-frame', 0.809, 1.925, 0.665, 1.69, 0.115, 0.475, 0.285, m.wood, 0.043)
        this.hitTargets.push(door)
        insetArch(root, 'door-rebate-shadow', 0.689, 1.716, 0.659, 1.683, 0.014, 0.578, 0.306, m.woodDark, 0.008)
        insetArch(root, 'door-brass-hairline-inlay', 0.726, 1.795, 0.712, 1.78, 0.007, 0.546, 0.329, m.brassDark, 0.002)
        relief(root, 'pendulum-window-glass', arch(0.658, 1.686, 0.23), 0.002, m.glass, [0, 0.593, 0.322], 0)
        // Visible joinery, pierced escutcheon, and side-opening hinge knuckles.
        for(const y of [0.89, 1.91]) {
            const hinge = turned(root, `door-hinge-${y}`, [[0.011, 0], [0.016, 0.005], [0.016, 0.068], [0.011, 0.074]], [-0.388, y, 0.335], m.brassDark, 20)
            hinge.receiveShadow = true
            for(const dy of [0.01, 0.065]) screw(root, `hinge-screw-${y}-${dy}`, -0.36, y + dy, 0.331, m.brass, m.ink)
        }
        const escutcheon = arch(0.043, 0.107, 0.023)
        const key = new THREE.Path()
        key.absarc(0, 0.06, 0.006, 0, TAU, true)
        escutcheon.holes.push(key)
        relief(root, 'pierced-door-escutcheon', escutcheon, 0.006, m.brass, [0.365, 1.385, 0.333], 0.001)
        screw(root, 'escutcheon-screw', 0.365, 1.403, 0.34, m.brassDark, m.ink)
        // Raised fan carving on the lower rail, made of pointed leaves.
        for(let i = -2; i <= 2; i++) leaf(root, `apron-fan-carving-${i}`, i * 0.014, 0.468, 0.337, 0.072, m.woodLight, -i * 0.27)
        molding(root, 'trunk-shoulder-lower-cove', 1.08, 0.565, 2.353, 0.037, m.woodDark)
        molding(root, 'trunk-shoulder-ogee', 1.175, 0.585, 2.396, 0.039, m.wood)
        molding(root, 'hood-sill', 1.265, 0.61, 2.44, 0.026, m.woodDark)
        molding(root, 'hood-sill-stringing', 1.267, 0.612, 2.471, 0.005, m.brassDark, 0.001)
        const hoodBack = relief(root, 'hood-arched-backboard', arch(1.17, 0.93, 0.17), 0.032, m.woodDark, [0, 2.397, -0.275])
        this.hitTargets.push(hoodBack)
        const hoodShape = arch(1.19, 0.96, 0.17)
        const dialHole = new THREE.Path()
        dialHole.absarc(0, DIAL_Y - 2.397, 0.499, 0, TAU, true)
        hoodShape.holes.push(dialHole)
        relief(root, 'arched-dial-surround-with-opening', hoodShape, 0.045, m.wood, [0, 2.397, 0.267], 0.006)
        for(const sign of [-1, 1]) {
            const sideName = sign > 0 ? 'right' : 'left', side = new THREE.Group()
            side.name = `${sideName}-hood-side`
            side.position.set(sign * 0.559, 2.473, 0)
            side.rotation.y = sign * Math.PI * 0.5
            root.add(side)
            relief(side, `${sideName}-hood-access-panel`, arch(0.455, 0.746, 0.11), 0.018, m.woodDark, [0, 0, 0])
            insetArch(side, `${sideName}-hood-panel-cove`, 0.458, 0.745, 0.373, 0.652, 0.038, 0, 0.016, m.wood, 0.018)
            relief(side, `${sideName}-hood-figured-veneer`, arch(0.352, 0.632, 0.105), 0.004, m.woodLight, [0, 0.049, 0.018])
            scroll(side, `${sideName}-hood-inlaid-curl`, [[-0.07, 0.18, 0.026], [0.04, 0.26, 0.026],
                [0.07, 0.42, 0.026], [-0.03, 0.49, 0.026], [-0.075, 0.4, 0.026], [-0.02, 0.36, 0.026]], m.brassDark, 0.003)
            column(root, `${sideName}-hood-column`, sign * 0.558, 2.477, 0.293, 0.784, 0.038, m)
            for(const y of [2.59, 2.99]) {
                const pin = turned(side, `${sideName}-side-hinge-${y}`, [[0.01, 0], [0.012, 0.007], [0.012, 0.045], [0.01, 0.052]], [-0.205, y - 2.473, 0.033], m.brassDark, 16)
                pin.castShadow = true
            }
        }
    }

    buildCrown(m) {
        const root = this.group
        molding(root, 'hood-entablature-shadow', 1.225, 0.605, 3.255, 0.025, m.woodDark)
        molding(root, 'hood-entablature-ogee', 1.30, 0.632, 3.286, 0.027, m.wood)
        molding(root, 'hood-entablature-crown', 1.348, 0.65, 3.319, 0.023, m.woodDark)
        molding(root, 'crown-thin-brass-string', 1.348, 0.65, 3.345, 0.004, m.brassDark, 0.001)
        const swan = new THREE.Shape()
        swan.moveTo(-0.662, 3.34)
        swan.lineTo(-0.662, 3.398)
        swan.bezierCurveTo(-0.532, 3.408, -0.442, 3.646, -0.27, 3.646)
        swan.bezierCurveTo(-0.084, 3.646, -0.079, 3.424, -0.235, 3.433)
        swan.bezierCurveTo(-0.351, 3.438, -0.34, 3.575, -0.245, 3.56)
        swan.bezierCurveTo(-0.304, 3.539, -0.283, 3.482, -0.235, 3.493)
        swan.bezierCurveTo(-0.171, 3.506, -0.206, 3.584, -0.269, 3.58)
        swan.bezierCurveTo(-0.4, 3.574, -0.483, 3.345, -0.61, 3.34)
        swan.closePath()
        for(const sign of [1, -1]) {
            const sideName = sign > 0 ? 'left' : 'right'
            const pediment = relief(root, `swan-neck-pediment-${sideName}`, swan, 0.568, m.wood, [0, 0, -0.278], 0.007)
            pediment.scale.x = sign
            const points = [[-0.637, 3.388, 0.3], [-0.515, 3.445, 0.3], [-0.391, 3.586, 0.3],
                [-0.271, 3.614, 0.3], [-0.176, 3.563, 0.3], [-0.19, 3.48, 0.3], [-0.255, 3.475, 0.3]]
                .map(([x, y, z]) => [x * sign, y, z])
            scroll(root, `${sideName}-pediment-ogee-bead`, points, m.woodLight, 0.009)
            scroll(root, `${sideName}-pediment-brass-line`, points.map(([x, y, z]) => [x, y + 0.016, z - 0.003]), m.brassDark, 0.003)
            for(let i = 0; i < 3; i++) leaf(root, `${sideName}-pediment-acanthus-${i}`, sign * (-0.49 + i * 0.065),
                3.373 + i * 0.072, 0.303, 0.074, m.woodDark, sign * -0.8)
        }
        // Central turned flame urn deliberately replaces the old spherical top.
        const urn = [[0, 0], [0.062, 0], [0.064, 0.018], [0.038, 0.031], [0.03, 0.065],
            [0.052, 0.089], [0.058, 0.116], [0.045, 0.143], [0.023, 0.164], [0.019, 0.181],
            [0.031, 0.191], [0.025, 0.206], [0.008, 0.231], [0, 0.25]]
        turned(root, 'central-flame-urn-finial', urn, [0, 3.45, 0.002], m.woodDark, 48)
        turned(root, 'urn-brass-neck', [[0.024, 0], [0.026, 0.004], [0.026, 0.014], [0.024, 0.018]], [0, 3.604, 0.002], m.brassDark, 32)
        for(const x of [-0.596, 0.596]) {
            turned(root, `side-acorn-finial-${x}`, [[0, 0], [0.036, 0], [0.038, 0.012], [0.023, 0.03],
                [0.029, 0.052], [0.024, 0.075], [0.012, 0.091], [0, 0.112]], [x, 3.38, 0.012], m.woodDark)
        }
        // A repeating dentil frieze is joinery, not the defining silhouette.
        for(let i = 0; i < 15; i++) {
            const tooth = footprint(0.037, 0.052, 0.007)
            const dentil = relief(root, `carved-cornice-dentil-${i}`, tooth, 0.035, m.woodLight, [-0.56 + i * 0.08, 3.251, 0.281], 0.002)
            dentil.geometry.rotateX(-Math.PI * 0.5)
        }
    }

    buildMovement(m) {
        const root = this.group
        // Open movement on a pierced lyre-shaped bridge, visible through glass.
        const bridge = new THREE.Shape()
        bridge.moveTo(-0.24, 0)
        bridge.bezierCurveTo(-0.27, 0.13, -0.18, 0.32, -0.14, 0.4)
        bridge.lineTo(0.14, 0.4)
        bridge.bezierCurveTo(0.18, 0.32, 0.27, 0.13, 0.24, 0)
        bridge.closePath()
        const opening = arch(0.337, 0.30, 0.13)
        bridge.holes.push(new THREE.Path(opening.getPoints(32).reverse().map(v => new THREE.Vector2(v.x, v.y + 0.035))))
        relief(root, 'pierced-lyre-movement-bridge', bridge, 0.024, m.brassDark, [0, 1.968, -0.065], 0.003)
        const specifications = [
            ['great-wheel', 0.132, 44, -0.115, 2.16, 0.03, 0.24],
            ['centre-wheel', 0.097, 32, 0.087, 2.17, 0.065, -0.33],
            ['third-wheel', 0.073, 24, 0.19, 2.29, 0.092, 0.44],
            ['escape-wheel', 0.056, 20, 0.062, 2.335, 0.12, -0.53]
        ]
        for(const [name, radius, teeth, x, y, z, speed] of specifications) {
            const wheel = piercedWheel(root, `movement-${name}`, radius, 0.014, teeth, x, y, z, m.brass)
            wheel.userData.angularSpeed = speed
            this.gears.push(wheel)
            rod(root, `${name}-steel-arbor`, [x, y, -0.07], [x, y, z + 0.029], 0.008, m.steel)
            annulus(wheel, `${name}-hub`, radius * 0.19, radius * 0.10, 0.008, m.brassDark, [0, 0, 0.016], 0.001)
        }
        const pinion = gear(root, 'movement-winding-pinion', 0.037, 0.015, 12, m.brassDark, [-0.115, 2.16, 0.052])
        pinion.userData.angularSpeed = -0.88
        this.gears.push(pinion)
        scroll(root, 'escapement-anchor-pallet', [[-0.008, 2.37, 0.147], [0.021, 2.395, 0.147],
            [0.065, 2.402, 0.147], [0.109, 2.371, 0.147]], m.steel, 0.009)
        for(const sign of [-1, 1]) {
            const sideName = sign < 0 ? 'left' : 'right', x = sign * 0.242
            chain(root, `${sideName}-weight-chain`, x, 2.298, 0.055, sign < 0 ? 0.85 : 1.01, m.brassDark)
            chain(root, `${sideName}-return-chain`, x + sign * 0.036, 2.298, -0.023, 0.71, m.brassDark)
            const bottom = sign < 0 ? 1.085 : 0.935
            turned(root, `${sideName}-weight`, [[0, 0], [0.049, 0], [0.056, 0.018], [0.056, 0.325],
                [0.05, 0.348], [0.021, 0.363], [0.014, 0.38], [0, 0.38]], [x, bottom, 0.055], m.brass)
            for(const y of [bottom + 0.027, bottom + 0.326]) {
                turned(root, `${sideName}-weight-turned-band-${y}`, [[0.056, 0], [0.058, 0.003], [0.058, 0.008], [0.056, 0.011]], [x, y, 0.055], m.brassDark, 32)
            }
        }
        this.pendulum = new THREE.Group()
        this.pendulum.name = 'pendulum-pivot'
        this.pendulum.position.set(0, 2.205, 0.156)
        root.add(this.pendulum)
        rod(this.pendulum, 'solid-brass-pendulum-rod', [0, -0.012, 0], [0, -1.45, 0], 0.0105, m.brass)
        const bob = turned(this.pendulum, 'pendulum-bob', [[0, -0.025], [0.072, -0.025], [0.159, -0.02],
            [0.181, -0.006], [0.183, 0.004], [0.172, 0.022], [0.112, 0.036], [0, 0.039]], [0, -1.28, 0], m.brass, 64)
        bob.rotation.x = Math.PI * 0.5
        annulus(this.pendulum, 'bob-engraved-chapter-ring', 0.151, 0.147, 0.0015, m.brassDark, [0, -1.28, 0.03], 0)
        annulus(this.pendulum, 'bob-inner-engraved-ring', 0.118, 0.116, 0.001, m.brassDark, [0, -1.28, 0.037], 0)
        for(let i = 0; i < 8; i++) {
            const angle = i * TAU / 8
            leaf(this.pendulum, `bob-etched-rosette-${i}`, Math.sin(angle) * 0.027, -1.28 + Math.cos(angle) * 0.027,
                0.039, 0.068, m.brassDark, -angle)
        }
        turned(this.pendulum, 'pendulum-rating-nut', [[0.015, 0], [0.023, 0.005], [0.023, 0.026], [0.015, 0.031]], [0, -1.477, 0], m.brassDark, 20)
        annulus(root, 'suspension-bearing', 0.027, 0.011, 0.018, m.steel, [0, 2.205, 0.148], 0.001)
    }

    buildDial(m) {
        const root = this.group
        annulus(root, 'dial-bezel-rebate', 0.506, 0.449, 0.027, m.woodDark, [0, DIAL_Y, 0.294], 0.003)
        annulus(root, 'dial-bezel-outer', 0.491, 0.446, 0.033, m.brass, [0, DIAL_Y, 0.322], 0.004)
        annulus(root, 'dial-bezel-turned-shadow', 0.480, 0.472, 0.004, m.brassDark, [0, DIAL_Y, 0.361], 0.001)
        annulus(root, 'dial-bezel-inner-bead', 0.450, 0.437, 0.012, m.brassDark, [0, DIAL_Y, 0.343], 0.002)
        annulus(root, 'ivory-annular-chapter-dial', 0.436, 0.247, 0.013, m.ivory, [0, DIAL_Y, 0.327], 0.001)
        relief(root, 'dial-engine-turned-centre', circle(0.245), 0.015, m.brassDark, [0, DIAL_Y, 0.325], 0.001)
        for(const r of [0.244, 0.253, 0.298, 0.426]) annulus(root, `engraved-dial-ring-${r}`, r, r - 0.002,
            0.001, m.ink, [0, DIAL_Y, 0.343], 0)
        // Separate raised minute indexes, including every individual minute.
        const major = strokeShape(0, -0.013, 0, 0.013, 0.007)
        const minor = strokeShape(0, -0.007, 0, 0.007, 0.0033)
        const majorGeometry = new THREE.ExtrudeGeometry(major, { depth: 0.002, bevelEnabled: false })
        const minorGeometry = new THREE.ExtrudeGeometry(minor, { depth: 0.0018, bevelEnabled: false })
        for(let i = 0; i < 60; i++) {
            const angle = TAU * i / 60
            const tick = mesh(root, `minute-tick-${i}`, i % 5 ? minorGeometry : majorGeometry, m.ink,
                [Math.sin(angle) * 0.407, DIAL_Y + Math.cos(angle) * 0.407, 0.345])
            tick.rotation.z = -angle
        }
        const labels = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
        labels.forEach((label, i) => {
            const angle = TAU * i / 12
            roman(root, label, Math.sin(angle) * 0.350, DIAL_Y + Math.cos(angle) * 0.350, 0.345, angle, m.ink)
        })
        // Concentric guilloche: hairline ellipses are shaped bronze, not a map.
        for(let i = 0; i < 12; i++) {
            const angle = i * TAU / 12, points = []
            for(let j = 0; j <= 16; j++) {
                const a = j / 16 * TAU
                const x = Math.cos(a) * 0.032, y = 0.177 + Math.sin(a) * 0.052
                points.push([x * Math.cos(angle) - y * Math.sin(angle), DIAL_Y + x * Math.sin(angle) + y * Math.cos(angle), 0.344])
            }
            scroll(root, `engine-turned-guilloche-${i}`, points, m.brass, 0.0015)
        }
        for(const sign of [-1, 1]) {
            annulus(root, `winding-key-rim-${sign}`, 0.023, 0.012, 0.003, m.brass, [sign * 0.13, DIAL_Y - 0.12, 0.347], 0.001)
            relief(root, `winding-key-dark-recess-${sign}`, circle(0.012), 0.001, m.ink, [sign * 0.13, DIAL_Y - 0.12, 0.347], 0)
            for(const up of [-1, 1]) {
                const cx = sign * 0.46, cy = DIAL_Y + up * 0.35
                scroll(root, `cast-brass-spandrel-vine-${sign}-${up}`, [[cx - sign * 0.055, cy + up * 0.055, 0.322],
                    [cx + sign * 0.048, cy + up * 0.05, 0.322], [cx + sign * 0.053, cy - up * 0.035, 0.322],
                    [cx, cy - up * 0.04, 0.322], [cx - sign * 0.009, cy, 0.322]], m.brass, 0.006)
                leaf(root, `spandrel-acanthus-${sign}-${up}`, cx + sign * 0.006, cy, 0.327, 0.065, m.brassDark, -sign * up * 0.7)
            }
        }
        this.hourHand = this.makeHand('hour', 0.226, 0.033, m)
        this.minuteHand = this.makeHand('minute', 0.323, 0.023, m)
        this.secondHand = this.makeHand('second', 0.371, 0.006, m)
        this.hands = { hour: this.hourHand, minute: this.minuteHand, second: this.secondHand }
        this.setHandAngles(START_SECONDS)
        const cap = turned(root, 'turned-hand-arbor-cap', [[0, 0], [0.024, 0], [0.026, 0.006], [0.017, 0.015], [0, 0.018]], [0, DIAL_Y, 0.397], m.brass)
        cap.rotation.x = Math.PI * 0.5
        mesh(root, 'dial-crystal', new THREE.CircleGeometry(0.441, 80), m.glass, [0, DIAL_Y, 0.422])
    }

    makeHand(name, length, width, m) {
        const hand = new THREE.Group()
        hand.name = `${name}-hand`
        hand.position.set(0, DIAL_Y, name === 'hour' ? 0.361 : name === 'minute' ? 0.376 : 0.39)
        this.group.add(hand)
        const shape = new THREE.Shape()
        if(name === 'second') {
            shape.moveTo(-width * 0.5, -0.09)
            shape.lineTo(width * 0.5, -0.09)
            shape.lineTo(width * 0.42, length * 0.87)
            shape.lineTo(0, length)
            shape.lineTo(-width * 0.42, length * 0.87)
            shape.closePath()
            relief(hand, 'seconds-blued-steel-sweep', shape, 0.003, m.steel, [0, 0, 0], 0.0005)
            annulus(hand, 'seconds-open-counterweight', 0.023, 0.017, 0.003, m.steel, [0, -0.071, 0], 0.0007)
        }
        else {
            shape.moveTo(0, -0.048)
            shape.bezierCurveTo(-width * 1.1, -0.028, -width, -0.002, -width * 0.38, 0.042)
            shape.lineTo(-width * 0.22, length * 0.43)
            shape.bezierCurveTo(-width * 1.25, length * 0.54, -width * 1.12, length * 0.73, 0, length * 0.86)
            shape.lineTo(0, length)
            shape.bezierCurveTo(width * 0.18, length * 0.95, width * 0.23, length * 0.9, 0, length * 0.86)
            shape.bezierCurveTo(width * 1.12, length * 0.73, width * 1.25, length * 0.54, width * 0.22, length * 0.43)
            shape.lineTo(width * 0.38, 0.042)
            shape.bezierCurveTo(width, -0.002, width * 1.1, -0.028, 0, -0.048)
            shape.closePath()
            const piercing = new THREE.Path()
            piercing.moveTo(0, length * 0.55)
            piercing.bezierCurveTo(-width * 0.6, length * 0.62, -width * 0.44, length * 0.72, 0, length * 0.77)
            piercing.bezierCurveTo(width * 0.44, length * 0.72, width * 0.6, length * 0.62, 0, length * 0.55)
            piercing.closePath()
            shape.holes.push(piercing)
            relief(hand, `${name}-pierced-spade-blade`, shape, 0.005, m.ink, [0, 0, 0], 0.001)
            for(const sign of [-1, 1]) scroll(hand, `${name}-hand-gilt-scroll-${sign}`, [[sign * 0.003, 0.031, 0.007],
                [sign * width * 0.65, 0.045, 0.007], [sign * width * 0.9, 0.019, 0.007],
                [sign * width * 0.52, 0.011, 0.007], [sign * width * 0.25, 0.022, 0.007]], m.brass, 0.0017)
        }
        return hand
    }

    setHandAngles(seconds) {
        this.hourHand.rotation.z = -TAU * (seconds % 43200) / 43200
        this.minuteHand.rotation.z = -TAU * (seconds % 3600) / 3600
        this.secondHand.rotation.z = -TAU * (seconds % 60) / 60
    }

    toggleRunning() {
        this.running = !this.running
        return this.running
    }

    update(delta, reduced = false) {
        if(!this.running || reduced || !Number.isFinite(delta) || delta <= 0) return
        const step = Math.min(delta, 0.06)
        this.elapsed = (this.elapsed + step) % 43200
        this.pendulum.rotation.z = Math.sin(this.elapsed * Math.PI) * 0.075
        for(const wheel of this.gears)
            wheel.rotation.z = (wheel.rotation.z + wheel.userData.angularSpeed * step) % TAU
        this.setHandAngles(START_SECONDS + this.elapsed)
    }
}
