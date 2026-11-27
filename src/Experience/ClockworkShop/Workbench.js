import * as THREE from 'three'
import { optimizeStaticParts } from './Craft.js'

const STATIC_DETAILS = new Set([
    'case-edge-reeding', 'mainplate-perlage', 'binding-stitch', 'optics-pad-stitch',
    'crown-knurl', 'balance-timing-screw', 'balance-spoke', 'lid-engine-engraving',
    'jewel-setting', 'ruby-pivot', 'pull-rosette', 'label-mark-0', 'label-mark-1', 'label-mark-2',
    'lower-enamel-link', 'upper-enamel-link', 'pivot-enamel-cap', 'pivot-brass-screw',
    'pivot-screw-slot', 'loose-brass-wheel'
])

const TAU = Math.PI * 2
const v = (p) => new THREE.Vector3(...p)

function group(parent, name, position = [0, 0, 0]) {
    const object = new THREE.Group()
    object.name = name
    object.position.set(...position)
    parent.add(object)
    return object
}

function mesh(parent, name, geometry, material, position = [0, 0, 0]) {
    const object = new THREE.Mesh(geometry, material)
    object.name = name
    object.position.set(...position)
    object.castShadow = true
    object.receiveShadow = true
    parent.add(object)
    return object
}

function rounded(w, h, r) {
    const x = -w / 2, y = -h / 2
    r = Math.min(r, w / 2, h / 2)
    const s = new THREE.Shape()
    s.moveTo(x + r, y)
    s.lineTo(x + w - r, y)
    s.quadraticCurveTo(x + w, y, x + w, y + r)
    s.lineTo(x + w, y + h - r)
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    s.lineTo(x + r, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - r)
    s.lineTo(x, y + r)
    s.quadraticCurveTo(x, y, x + r, y)
    return s
}

function bevel(parent, name, size, position, material, b = 0.012) {
    const [w, h, d] = size
    b = Math.min(b, w / 4, h / 4, d / 4)
    const geometry = new THREE.ExtrudeGeometry(rounded(w - 2 * b, h - 2 * b, b * 2), {
        depth: d - 2 * b, bevelEnabled: true, bevelSegments: 2,
        steps: 1, bevelSize: b, bevelThickness: b, curveSegments: 5
    })
    geometry.translate(0, 0, -d / 2 + b)
    return mesh(parent, name, geometry, material, position)
}

// A slab is extruded through its thickness, giving a genuinely chamfered outline.
function slab(parent, name, w, d, h, position, material, b = 0.012, corner = 0.04) {
    b = Math.min(b, h / 3)
    const geometry = new THREE.ExtrudeGeometry(rounded(w - 2 * b, d - 2 * b, corner), {
        depth: h - 2 * b, bevelEnabled: true, bevelSegments: 3,
        steps: 1, bevelSize: b, bevelThickness: b, curveSegments: 8
    })
    geometry.translate(0, 0, -h / 2 + b)
    geometry.rotateX(-Math.PI / 2)
    return mesh(parent, name, geometry, material, position)
}

function line(parent, name, points, radius, material, closed = false) {
    return mesh(parent, name, new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map(v), closed), Math.max(12, points.length * 5), radius, 6, closed
    ), material)
}

function rod(parent, name, a, b, radius, material, endRadius = radius) {
    const start = v(a), end = v(b), vector = end.clone().sub(start)
    const object = mesh(parent, name, new THREE.CylinderGeometry(endRadius, radius, vector.length(), 12), material,
        start.add(end).multiplyScalar(0.5).toArray())
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize())
    return object
}

function turned(parent, name, profile, position, material, segments = 40) {
    return mesh(parent, name, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), material, position)
}

// Rings and gears use the watchmaker's axis (+Z), then their parent sets the pose.
function ring(parent, name, radius, tube, position, material) {
    return mesh(parent, name, new THREE.TorusGeometry(radius, tube, 8, 64), material, position)
}

export default class Workbench {
    constructor(materials) {
        this.materials = materials
        this.group = new THREE.Group()
        this.group.name = 'watchmakers-workbench'
        this.winding = false
        this.repairs = 0
        this.lampOn = true
        this.watchGears = []
        this.anchors = {
            watch: new THREE.Vector3(0.6, 1.4, 0),
            lamp: new THREE.Vector3(-0.85, 2.15, -0.1)
        }
        this.hitTargets = { watch: [], lamp: [] }
        this._buildBench()
        this._buildWatch()
        this._buildLamp()
        this._buildAccessories()
        optimizeStaticParts(this.group, (part) => STATIC_DETAILS.has(part.name))
    }

    _buildLamp() {
        const m = this.materials
        const root = this.lampRoot = group(this.group, 'articulated-watchmakers-lamp')
        turned(root, 'enamel-base', [[0, 0], [0.17, 0], [0.217, 0.014], [0.221, 0.032],
            [0.207, 0.057], [0.15, 0.073], [0.075, 0.084], [0, 0.084]], [-1.27, 1.201, -0.33], m.green)
        const footTrim = ring(root, 'base-brass-rim', 0.214, 0.005, [-1.27, 1.221, -0.33], m.brassDark)
        footTrim.rotation.x = Math.PI / 2
        turned(root, 'base-switch-socket', [[0, 0], [0.022, 0], [0.024, 0.011], [0.016, 0.017], [0, 0.017]],
            [-1.17, 1.275, -0.22], m.brass)
        rod(root, 'bakelite-toggle', [-1.17, 1.29, -0.22], [-1.159, 1.316, -0.218], 0.006, m.ink)
        rod(root, 'lamp-upright-socket', [-1.27, 1.26, -0.33], [-1.27, 1.4, -0.33], 0.033, m.brassDark)
        const lower = group(root, 'lower-double-arm')
        const upper = group(root, 'upper-double-arm')
        const joints = [[-1.27, 1.365, -0.33], [-1.52, 1.91, -0.33], [-0.99, 2.24, -0.16]]
        for(const offset of [-0.035, 0.035]) {
            const a = [...joints[0]], b = [...joints[1]], c = [...joints[2]]
            a[2] += offset; b[2] += offset; c[2] += offset
            rod(lower, 'lower-enamel-link', a, b, 0.017, m.green)
            rod(upper, 'upper-enamel-link', b, c, 0.015, m.green)
        }
        joints.forEach(([x, y, z], index) => {
            rod(root, ['base-pivot', 'elbow-pivot', 'head-pivot'][index], [x, y, z - 0.063], [x, y, z + 0.063], 0.046, m.brassDark)
            rod(root, 'pivot-enamel-cap', [x, y, z + 0.064], [x, y, z + 0.078], 0.034, m.green)
            rod(root, 'pivot-brass-screw', [x, y, z + 0.079], [x, y, z + 0.085], 0.013, m.brass)
            bevel(root, 'pivot-screw-slot', [0.019, 0.003, 0.0015], [x, y, z + 0.089], m.ink, 0.0003)
        })
        const springStart = v([-1.31, 1.42, -0.274]), springEnd = v([-1.48, 1.79, -0.274])
        const springAxis = springEnd.clone().sub(springStart)
        const tangent = new THREE.Vector3(0, 0, 1)
        const across = springAxis.clone().normalize().cross(tangent)
        line(root, 'exposed-tension-spring', Array.from({ length: 140 }, (_, i) => {
            const t = i / 139, a = t * TAU * 19
            return springStart.clone().addScaledVector(springAxis, t)
                .addScaledVector(tangent, Math.cos(a) * 0.014).addScaledVector(across, Math.sin(a) * 0.014).toArray()
        }), 0.0022, m.steel)
        line(root, 'brass-head-gooseneck', [[-0.99, 2.24, -0.16], [-0.99, 2.33, -0.15],
            [-0.91, 2.35, -0.12], [-0.85, 2.29, -0.1]], 0.017, m.brassDark)
        const head = group(root, 'lamp-head', [-0.85, 2.25, -0.1])
        const aim = new THREE.Vector3(0.6, 1.425, 0).sub(head.position).normalize()
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim)
        turned(head, 'bent-enamel-shade', [[0.211, -0.105], [0.218, -0.096], [0.21, -0.044],
            [0.189, 0.011], [0.15, 0.06], [0.098, 0.099], [0.045, 0.116], [0, 0.118]], [0, 0, 0], m.green, 64)
        // The shared light palette is MeshBasicMaterial in ClockworkShop, not an emissive material.
        const liner = new THREE.MeshStandardMaterial({
            color: 0xffe4ad, emissive: 0xffbd64, emissiveIntensity: 0.75,
            roughness: 0.55, metalness: 0, side: THREE.DoubleSide
        })
        this.lampGlow = turned(head, 'warm-luminous-shade-liner', [[0.204, -0.106], [0.196, -0.045],
            [0.17, 0.008], [0.13, 0.05], [0.075, 0.079], [0, 0.087]], [0, 0, 0], liner, 56)
        this.lampGlow.castShadow = false
        const lip = ring(head, 'rolled-shade-rim', 0.212, 0.006, [0, -0.105, 0], m.brass)
        lip.rotation.x = Math.PI / 2
        turned(head, 'porcelain-bulb-socket', [[0.025, 0], [0.032, 0], [0.032, 0.045], [0.02, 0.055], [0, 0.055]],
            [0, -0.008, 0], m.ivory)
        const bulb = mesh(head, 'warm-frosted-bulb', new THREE.SphereGeometry(0.033, 20, 12), liner, [0, -0.048, 0])
        bulb.castShadow = false
        this._lampBulb = bulb
        // The source sits just outside the shade mouth and follows the shade's axis.
        this.lightSource = new THREE.SpotLight(0xffd49a, 1.85, 5, Math.PI / 5, 0.7, 1.2)
        this.lightSource.name = 'watch-task-spotlight'
        this.lightSource.castShadow = false
        // Head and spotlight are siblings: place the source in their shared local space.
        this.lightSource.position.set(0, -0.12, 0).applyQuaternion(head.quaternion).add(head.position)
        root.add(this.lightSource)
        const target = group(root, 'task-light-target', [0.6, 1.425, 0])
        this.lightSource.target = target
        line(root, 'cloth-braided-cable', [[-0.87, 2.36, -0.12], [-1.03, 2.33, -0.21],
            [-1.29, 2.15, -0.37], [-1.54, 1.93, -0.4], [-1.44, 1.61, -0.41],
            [-1.28, 1.32, -0.42], [-1.48, 1.215, -0.5], [-1.65, 1.206, -0.72],
            [-1.71, 1.11, -0.76], [-1.71, 0.61, -0.75], [-1.67, 0.31, -0.72]], 0.007, m.ink)
        this.hitTargets.lamp = [root]
    }

    setLamp(on) {
        this.lampOn = Boolean(on)
        this.lightSource.visible = this.lampOn
        this.lampGlow.visible = this.lampOn
        this._lampBulb.visible = this.lampOn
        this.lampGlow.material.emissiveIntensity = this.lampOn ? 0.75 : 0
        return this.lampOn
    }

    _buildWatch() {
        const m = this.materials
        this.workPad = group(this.group, 'inclined-work-pad', [0.57, 1.239, 0.015])
        this.workPad.rotation.x = 0.075
        slab(this.workPad, 'leather-pad-binding', 1.29, 1.02, 0.038, [0, 0, 0], m.leather, 0.009, 0.065)
        slab(this.workPad, 'green-bench-mat', 1.23, 0.96, 0.016, [0, 0.024, 0], m.felt, 0.003, 0.055)
        for(const x of [-0.605, 0.605]) for(let i = 0; i < 18; i++) {
            rod(this.workPad, 'binding-stitch', [x, 0.029, -0.43 + i * 0.05], [x, 0.029, -0.414 + i * 0.05], 0.0013, m.ivory)
        }
        this.watchRoot = group(this.group, 'open-pocket-watch', [0.6, 1.425, 0])
        this.watchRoot.rotation.x = -1.12
        const root = this.watchRoot
        ring(root, 'case-bezel', 0.351, 0.018, [0, 0, 0.006], m.brass)
        ring(root, 'case-back-rolled-edge', 0.349, 0.014, [0, 0, -0.032], m.brassDark)
        ring(root, 'inner-steel-gasket', 0.329, 0.006, [0, 0, 0.017], m.steel)
        const caseWall = turned(root, 'engine-turned-case-wall', [[0.334, 0], [0.357, 0], [0.36, 0.013],
            [0.357, 0.041], [0.334, 0.041], [0.334, 0]], [0, 0, -0.034], m.brassDark, 64)
        caseWall.rotation.x = Math.PI / 2
        for(let i = 0; i < 72; i++) {
            const a = i * TAU / 72
            rod(root, 'case-edge-reeding', [Math.cos(a) * 0.359, Math.sin(a) * 0.359, -0.028],
                [Math.cos(a) * 0.359, Math.sin(a) * 0.359, -0.004], 0.0015, m.brass)
        }
        const plate = new THREE.Shape()
        plate.absarc(0, 0, 0.322, 0, TAU, false)
        for(const [x, y, r] of [[-0.19, 0.169, 0.08], [0.2, -0.17, 0.026], [-0.18, -0.21, 0.023]]) {
            const hole = new THREE.Path()
            hole.absarc(x, y, r, 0, TAU, true)
            plate.holes.push(hole)
        }
        mesh(root, 'pierced-mainplate', new THREE.ExtrudeGeometry(plate, {
            depth: 0.012, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1, curveSegments: 48
        }), m.brassDark, [0, 0, -0.022])
        // Overlapping circular graining is geometry, so no downloaded textures are needed.
        for(let y = -3; y <= 3; y++) for(let x = -3; x <= 3; x++) {
            const px = x * 0.073 + (y % 2) * 0.032, py = y * 0.073
            if(Math.hypot(px, py) < 0.285 && Math.hypot(px + 0.19, py - 0.169) > 0.105)
                ring(root, 'mainplate-perlage', 0.032, 0.0008, [px, py, -0.008], m.brass)
        }
        const specs = [
            [-0.113, -0.07, 0.131, 40, 0.009],
            [0.105, -0.071, 0.105, 32, 0.011],
            [0.132, 0.106, 0.085, 26, 0.014],
            [0.003, 0.175, 0.071, 22, 0.016]
        ]
        specs.forEach(([x, y, r, teeth, z], i) => {
            const wheel = this._gear(root, `movement-wheel-${i}`, r, 0.012, teeth, [x, y, z], m.brass)
            wheel.rotation.z = i * 0.19
            this.watchGears.push(wheel)
            rod(root, `wheel-arbor-${i}`, [x, y, -0.018], [x, y, 0.042], 0.007, m.steel)
            ring(root, `wheel-bearing-${i}`, 0.014, 0.003, [x, y, 0.032], m.brassDark)
        })
        const blueSteel = new THREE.MeshStandardMaterial({ color: 0x23587d, metalness: 0.68, roughness: 0.31 })
        const ruby = new THREE.MeshStandardMaterial({ color: 0x861d37, metalness: 0.2, roughness: 0.18 })
        const bridge = bevel(root, 'train-wheel-bridge', [0.235, 0.041, 0.014], [0.12, -0.169, 0.041], m.brass, 0.004)
        bridge.rotation.z = 0.22
        const cock = bevel(root, 'balance-cock', [0.062, 0.131, 0.016], [-0.235, 0.093, 0.044], m.brass, 0.006)
        cock.rotation.z = 0.4
        for(const [i, x, y] of [[0, -0.248, 0.041], [1, 0.023, -0.19], [2, 0.218, -0.146], [3, 0.191, 0.245], [4, -0.079, 0.279]]) {
            const screw = rod(root, `blued-screw-${i}`, [x, y, 0.047], [x, y, 0.056], 0.012, blueSteel)
            bevel(root, `screw-slot-${i}`, [0.018, 0.0027, 0.0014], [x, y, 0.061], m.ink, 0.0003).rotation.z = i * 0.53
            screw.userData.watchFastener = true
        }
        for(const [x, y] of [[-0.113, -0.07], [0.105, -0.071], [0.132, 0.106], [0.003, 0.175]]) {
            ring(root, 'jewel-setting', 0.01, 0.003, [x, y, 0.044], m.brass)
            rod(root, 'ruby-pivot', [x, y, 0.039], [x, y, 0.047], 0.006, ruby)
        }
        this.balance = group(root, 'balance-wheel', [-0.19, 0.169, 0.025])
        ring(this.balance, 'balance-rim', 0.072, 0.005, [0, 0, 0], m.brass)
        for(let i = 0; i < 3; i++) {
            const a = i * TAU / 3
            rod(this.balance, 'balance-spoke', [0, 0, 0], [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], 0.0025, m.steel)
        }
        for(let i = 0; i < 12; i++) {
            const a = i * TAU / 12
            rod(this.balance, 'balance-timing-screw', [Math.cos(a) * 0.071, Math.sin(a) * 0.071, -0.004],
                [Math.cos(a) * 0.071, Math.sin(a) * 0.071, 0.005], 0.003, m.brassDark)
        }
        line(root, 'blued-hairspring', Array.from({ length: 160 }, (_, i) => {
            const a = i / 159 * TAU * 4.3, r = 0.008 + i / 159 * 0.051
            return [-0.19 + Math.cos(a) * r, 0.169 + Math.sin(a) * r, 0.033]
        }), 0.0009, blueSteel)
        // Hinge opens 131 degrees; the inside of the cover faces up toward the viewer.
        const hinge = group(root, 'lid-hinge', [-0.352, 0, -0.02])
        rod(hinge, 'hinge-pin', [0, -0.075, 0], [0, 0.075, 0], 0.013, m.steel)
        const lid = group(hinge, 'open-hunter-lid')
        lid.rotation.y = -2.28
        const lidCenter = group(lid, 'lid-center', [0.35, 0, 0])
        const lidShell = turned(lidCenter, 'domed-hunter-cover', [[0, -0.012], [0.23, -0.011], [0.31, -0.004],
            [0.34, 0.003], [0.349, 0.016], [0.335, 0.027], [0.26, 0.037], [0, 0.043]], [0, 0, 0], m.brassDark, 64)
        lidShell.rotation.x = Math.PI / 2
        ring(lidCenter, 'lid-rolled-lip', 0.343, 0.009, [0, 0, -0.014], m.brass)
        for(const r of [0.27, 0.283, 0.296]) ring(lidCenter, 'lid-engraved-ring', r, 0.0012, [0, 0, -0.017], m.brass)
        for(let i = 0; i < 12; i++) {
            const a = i * TAU / 12
            rod(lidCenter, 'lid-engine-engraving', [Math.cos(a) * 0.08, Math.sin(a) * 0.08, -0.018],
                [Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.018], 0.0015, m.brass)
        }
        const stem = group(root, 'crown-stem', [0, 0.347, -0.01])
        rod(stem, 'winding-stem', [0, 0, 0], [0, 0.052, 0], 0.018, m.steel)
        this.windingKnob = group(root, 'knurled-winding-crown', [0, 0.404, -0.01])
        turned(this.windingKnob, 'crown-body', [[0, -0.025], [0.027, -0.025], [0.037, -0.015],
            [0.038, 0.015], [0.027, 0.027], [0, 0.027]], [0, 0, 0], m.brass)
        for(let i = 0; i < 28; i++) {
            const a = i * TAU / 28
            rod(this.windingKnob, 'crown-knurl', [Math.cos(a) * 0.038, -0.014, Math.sin(a) * 0.038],
                [Math.cos(a) * 0.038, 0.015, Math.sin(a) * 0.038], 0.0016, m.brassDark)
        }
        ring(root, 'pocket-watch-bow', 0.069, 0.008, [0, 0.421, -0.026], m.brass)
        this.hitTargets.watch = [root]
        this._windElapsed = 0
    }

    _gear(parent, name, radius, depth, teeth, position, material) {
        const shape = new THREE.Shape()
        const fractions = [-0.5, -0.33, -0.20, 0.20, 0.33, 0.5]
        const radii = [0.88, 0.9, 1, 1, 0.9, 0.88]
        for(let t = 0; t < teeth; t++) for(let f = 0; f < fractions.length; f++) {
            const angle = (t + fractions[f]) / teeth * TAU
            const x = Math.cos(angle) * radius * radii[f], y = Math.sin(angle) * radius * radii[f]
            if(t === 0 && f === 0) shape.moveTo(x, y)
            else shape.lineTo(x, y)
        }
        shape.closePath()
        const hub = new THREE.Path()
        hub.absarc(0, 0, radius * 0.11, 0, TAU, true)
        shape.holes.push(hub)
        for(let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2
            const hole = new THREE.Path()
            hole.absarc(Math.cos(a) * radius * 0.47, Math.sin(a) * radius * 0.47, radius * 0.235, 0, TAU, true)
            shape.holes.push(hole)
        }
        return mesh(parent, name, new THREE.ExtrudeGeometry(shape, {
            depth, bevelEnabled: true, bevelSegments: 1, bevelSize: radius * 0.008,
            bevelThickness: Math.min(0.001, depth / 5), steps: 1, curveSegments: 10
        }), material, position)
    }

    windWatch() {
        if(this.winding) return false
        this.winding = true
        this._windElapsed = 0
        return true
    }

    update(delta, reduced = false) {
        if(!Number.isFinite(delta) || delta < 0 || !this.winding) return
        const dt = reduced ? 2 - this._windElapsed : Math.min(delta, 0.06, 2 - this._windElapsed)
        this._windElapsed += dt
        this.watchGears.forEach((wheel, index) => {
            const ratio = 0.131 / [0.131, 0.105, 0.085, 0.071][index]
            wheel.rotation.z += dt * 1.8 * ratio * (index % 2 ? -1 : 1)
        })
        this.windingKnob.rotation.y += dt * 7
        this.balance.rotation.z = reduced ? 0 : Math.sin(this._windElapsed * 27) * 0.65
        if(this._windElapsed >= 2 - 1e-9) {
            this.winding = false
            this._windElapsed = 2
            this.balance.rotation.z = 0
            this.repairs++
        }
    }

    _buildAccessories() {
        const m = this.materials
        // The optics live on their own stitched leather pad, clear of the movement.
        slab(this.group, 'small-leather-pad', 0.66, 0.64, 0.026, [1.65, 1.214, 0.35], m.leather, 0.006, 0.045)
        for(const x of [1.344, 1.956]) for(let i = 0; i < 12; i++) {
            rod(this.group, 'optics-pad-stitch', [x, 1.228, 0.075 + i * 0.048],
                [x, 1.228, 0.093 + i * 0.048], 0.0011, m.ivory)
        }
        const magnifier = group(this.group, 'handled-magnifier', [1.69, 1.243, 0.19])
        magnifier.rotation.set(-Math.PI / 2, 0, -0.14)
        ring(magnifier, 'magnifier-brass-bezel', 0.128, 0.009, [0, 0, 0], m.brass)
        ring(magnifier, 'magnifier-retaining-ring', 0.125, 0.004, [0, 0, -0.007], m.brassDark)
        const lens = turned(magnifier, 'optical-lens', [[0, -0.008], [0.05, -0.007],
            [0.1, -0.004], [0.12, 0], [0.1, 0.004], [0.05, 0.007], [0, 0.008]], [0, 0, 0], m.glass, 56)
        lens.rotation.x = Math.PI / 2
        lens.castShadow = false
        rod(magnifier, 'magnifier-neck', [0, -0.12, 0], [0, -0.205, 0], 0.009, m.brass)
        const handle = turned(magnifier, 'turned-walnut-handle', [[0, 0], [0.01, 0], [0.013, 0.01],
            [0.016, 0.04], [0.016, 0.17], [0.01, 0.19], [0, 0.192]], [0, -0.181, 0], m.woodDark)
        handle.rotation.z = Math.PI
        rod(magnifier, 'magnifier-handle-ferrule', [0, -0.18, 0], [0, -0.208, 0], 0.014, m.brassDark)

        // A drilled steel rack keeps the three actual screwdriver profiles in their own zone.
        const rackShape = new THREE.Shape()
        rackShape.moveTo(-0.36, -0.15); rackShape.lineTo(0.36, -0.15)
        rackShape.lineTo(0.36, 0.15); rackShape.lineTo(-0.36, 0.15); rackShape.closePath()
        for(const x of [-0.27, -0.135, 0, 0.135, 0.27]) {
            const hole = new THREE.Path()
            hole.absarc(x, 0, 0.036, 0, TAU, true)
            rackShape.holes.push(hole)
        }
        const rackGeometry = new THREE.ExtrudeGeometry(rackShape, {
            depth: 0.05, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.008,
            bevelThickness: 0.006, curveSegments: 10
        })
        rackGeometry.translate(0, 0, -0.025); rackGeometry.rotateX(-Math.PI / 2)
        const rack = mesh(this.group, 'drilled-screwdriver-rack', rackGeometry, m.steel, [-1.58, 1.245, -0.46])
        const rackTools = group(this.group, 'precision-screwdrivers', [-1.58, 1.285, -0.46])
        const driverProfiles = [
            ['flat', -0.27, m.steel, 0.12], ['cross', -0.135, m.brass, 0.1],
            ['needle', 0, m.steel, 0.08]
        ]
        driverProfiles.forEach(([profile, x, material, tipLength], index) => {
            const shaft = rod(rackTools, `screwdriver-shaft-${index}`, [x, 0, -0.04], [x, 0.16, -0.04], 0.009, material)
            shaft.userData.driverTip = profile
            if(profile === 'cross') {
                const cross = group(rackTools, 'cross-driver-tip', [x, 0.17, -0.04])
                rod(cross, 'cross-tip-a', [-tipLength, 0, 0], [tipLength, 0, 0], 0.003, m.ink)
                rod(cross, 'cross-tip-b', [0, -tipLength, 0], [0, tipLength, 0], 0.003, m.ink)
            } else {
                const tip = bevel(rackTools, `${profile}-driver-tip`, [profile === 'flat' ? 0.035 : 0.012, tipLength, 0.006],
                    [x, 0.16 + tipLength / 2, -0.04], m.ink, 0.001)
                tip.userData.driverTip = profile
            }
        })
        rack.userData.zone = 'precision-tools'

        // The parts tray is a shallow felt-lined compartment, not a proxy box.
        const tray = group(this.group, 'gear-parts-tray', [-1.57, 1.245, 0.405])
        bevel(tray, 'parts-tray-walnut-base', [0.82, 0.035, 0.48], [0, 0, 0], m.woodDark, 0.025)
        bevel(tray, 'parts-tray-felt-inlay', [0.72, 0.012, 0.38], [0, 0.025, 0], m.felt, 0.018)
        for(const [x, z] of [[-0.24, -0.08], [0.02, 0.1], [0.22, -0.11]])
            ring(tray, 'loose-brass-wheel', 0.075, 0.009, [x, 0.036, z], m.brass)
        const parts = group(tray, 'disassembled-parts')
        this._gear(parts, 'loose-toothed-wheel', 0.058, 0.009, 18, [-0.17, 0.045, 0.11], m.brass)
        ring(parts, 'loose-jewel-setting', 0.027, 0.006, [0.12, 0.05, 0.12], m.brassDark)
        rod(parts, 'loose-blue-screw', [0.2, 0.04, -0.08], [0.2, 0.075, -0.08], 0.008, m.blue ?? m.steel)

        const oil = group(this.group, 'oils-and-glass', [0.2, 1.235, -0.61])
        turned(oil, 'brass-oil-cup', [[0, 0], [0.055, 0], [0.064, 0.012], [0.06, 0.07],
            [0.046, 0.085], [0, 0.09]], [0, 0, 0], m.brassDark, 40)
        ring(oil, 'oil-cup-lip', 0.055, 0.006, [0, 0.086, 0], m.brass)
        const bottle = group(oil, 'glass-medicine-bottle', [0.17, 0.03, 0])
        turned(bottle, 'medicine-bottle-glass', [[0, 0], [0.047, 0], [0.055, 0.014], [0.052, 0.105],
            [0.038, 0.13], [0, 0.13]], [0, 0, 0], m.glass, 40)
        turned(bottle, 'medicine-bottle-cork', [[0, 0], [0.027, 0], [0.027, 0.035], [0, 0.035]],
            [0, 0.13, 0], m.woodDark, 24)

        // A plan sheet carries the scale marks as geometry while reusing Materials.paper's canvas map.
        const drawing = group(this.group, 'repair-drawing', [-0.65, 1.228, -0.46])
        slab(drawing, 'repair-drawing-board', 0.78, 0.42, 0.012, [0, 0, 0], m.woodLight, 0.004, 0.02)
        const sheet = mesh(drawing, 'repair-drawing-sheet', new THREE.PlaneGeometry(0.72, 0.36), m.paper, [0, 0.009, 0])
        sheet.rotation.x = -Math.PI / 2
        for(let i = 0; i < 24; i++) {
            const x = -0.3 + i * 0.026
            bevel(drawing, `ruler-tick-${i}`, [0.002, 0.018 + (i % 5 === 0 ? 0.012 : 0), 0.002],
                [x, 0.022, -0.177], m.ink, 0.0004)
        }
        for(const [x, z, r] of [[-0.16, -0.03, 0.08], [0.1, 0.06, 0.045]]) ring(drawing, 'plan-circle', r, 0.0012, [x, 0.023, z], m.ink)

        const cloth = group(this.group, 'folded-cloth-corner', [1.26, 1.225, -0.55])
        for(let layer = 0; layer < 3; layer++)
            slab(cloth, `folded-cloth-layer-${layer}`, 0.42 - layer * 0.025, 0.28 - layer * 0.015, 0.018,
                [layer * 0.012, layer * 0.017, layer * 0.008], m.linen ?? m.ivory, 0.006, 0.025)
        const loupe = group(this.group, 'watchmakers-eye-loupe', [1.84, 1.245, 0.64])
        ring(loupe, 'loupe-brass-rim', 0.08, 0.008, [0, 0.02, 0], m.brass)
        turned(loupe, 'loupe-lens', [[0, -0.006], [0.058, -0.004], [0.075, 0], [0.058, 0.004], [0, 0.006]],
            [0, 0.02, 0], m.glass, 40).rotation.x = Math.PI / 2
        rod(loupe, 'loupe-loop', [0.08, 0.02, 0], [0.14, 0.02, -0.02], 0.006, m.brass)
        const tweezers = group(this.group, 'steel-tweezers', [1.45, 1.245, 0.06])
        line(tweezers, 'tweezer-left', [[0, 0, 0], [0.07, 0.01, 0.02], [0.24, 0.015, 0.01]], 0.006, m.steel)
        line(tweezers, 'tweezer-right', [[0, 0, 0.035], [0.07, 0.01, 0.015], [0.24, 0.015, 0.01]], 0.006, m.steel)
    }

    _buildBench() {
        const m = this.materials
        const carcass = group(this.group, 'walnut-carcass')
        slab(carcass, 'walnut-worktop', 4.1, 1.56, 0.16, [0, 1.12, 0], m.wood, 0.025, 0.12)
        slab(carcass, 'lower-rolled-walnut-edge', 4.04, 1.5, 0.055, [0, 1.054, 0], m.woodDark, 0.012, 0.1)
        bevel(carcass, 'front-edge-inlay', [3.83, 0.014, 0.009], [0, 1.127, 0.779], m.woodLight, 0.003)
        bevel(carcass, 'rear-apron', [3.7, 0.18, 0.08], [0, 0.95, -0.63], m.woodDark)
        bevel(carcass, 'rear-stretcher', [3.65, 0.115, 0.1], [0, 0.23, -0.59], m.wood)
        // Hand-turned legs with collars, brass ferrules and real floor contact.
        for(const x of [-1.84, 1.84]) for(const z of [-0.59, 0.59]) {
            const leg = group(carcass, `turned-leg-${x}-${z}`, [x, 0, z])
            turned(leg, 'walnut-leg', [[0, 0.024], [0.055, 0.024], [0.06, 0.09], [0.052, 0.16],
                [0.058, 0.28], [0.067, 0.31], [0.067, 0.36], [0.052, 0.39],
                [0.071, 0.78], [0.085, 0.82], [0.085, 1.06], [0, 1.06]], [0, 0, 0], m.woodDark)
            turned(leg, 'brass-foot', [[0, 0], [0.059, 0], [0.06, 0.065], [0.055, 0.073], [0, 0.073]], [0, 0, 0], m.brassDark)
        }
        for(const [side, sign] of [['left', -1], ['right', 1]]) {
            const x = sign * 1.54
            bevel(carcass, `${side}-foot-rail`, [0.14, 0.105, 1.21], [sign * 1.84, 0.23, 0], m.wood)
            bevel(carcass, `${side}-cabinet-bottom`, [0.87, 0.065, 1.3], [x, 0.405, 0], m.woodDark)
            for(const edge of [-0.415, 0.415]) {
                bevel(carcass, `${side}-cabinet-cheek-${edge}`, [0.06, 0.62, 1.28], [x + edge, 0.72, 0], m.wood)
            }
            bevel(carcass, `${side}-outer-inset-panel`, [0.02, 0.42, 0.97], [sign * 1.991, 0.73, 0], m.woodLight, 0.005)
            for(let row = 0; row < 3; row++) {
                const drawer = group(carcass, `${side}-drawer-${row}`, [x, 0.516 + row * 0.208, 0.661])
                bevel(drawer, 'drawer-front', [0.775, 0.196, 0.06], [0, 0, 0], m.wood, 0.014)
                bevel(drawer, 'raised-panel', [0.7, 0.145, 0.025], [0, 0, 0.036], m.woodLight, 0.01)
                bevel(drawer, 'panel-inset', [0.66, 0.113, 0.014], [0, 0, 0.05], m.wood, 0.005)
                bevel(drawer, 'brass-label-frame', [0.18, 0.056, 0.012], [0, 0.032, 0.063], m.brass, 0.003)
                bevel(drawer, 'ivory-label', [0.151, 0.033, 0.006], [0, 0.032, 0.071], m.ivory, 0.001)
                // Tiny engraved inventory lines instead of a large illegible label texture.
                for(let mark = 0; mark < 3; mark++) bevel(drawer, `label-mark-${mark}`, [0.025, 0.003, 0.002],
                    [-0.043 + mark * 0.04, 0.032, 0.075], m.ink, 0.0004)
                for(const px of [-0.15, 0.15]) rod(drawer, 'pull-rosette', [px, -0.025, 0.057], [px, -0.025, 0.078], 0.023, m.brassDark)
                line(drawer, 'bow-pull', [[-0.15, -0.025, 0.076], [-0.13, -0.059, 0.099],
                    [0, -0.075, 0.108], [0.13, -0.059, 0.099], [0.15, -0.025, 0.076]], 0.011, m.brass)
            }
            const hooks = group(carcass, `${side}-tool-hooks`, [sign * 1.99, 0.91, -0.16])
            bevel(hooks, 'hook-mount', [0.023, 0.075, 0.43], [0, 0, 0], m.woodDark, 0.005)
            for(const z of [-0.15, 0, 0.15]) line(hooks, 'curled-brass-hook', [[0, 0, z],
                [sign * 0.046, -0.01, z], [sign * 0.047, -0.09, z], [sign * 0.026, -0.108, z],
                [sign * 0.015, -0.075, z]], 0.007, m.brass)
        }
        // Quiet, deterministic grain following the long direction of the walnut boards.
        const grain = m.woodLight.clone()
        grain.transparent = true
        grain.opacity = 0.21
        for(let i = 0; i < 27; i++) {
            const z = -0.69 + i * 0.053
            line(carcass, `walnut-grain-${i}`, Array.from({ length: 9 }, (_, j) =>
                [-1.88 + j * 0.47, 1.2006, z + 0.008 * Math.sin(j * 1.4 + i * 0.65)]), 0.0008, grain)
        }
    }
}
