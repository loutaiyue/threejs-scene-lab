import * as THREE from 'three'

const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const WHEEL_RADIUS = 0.22
const CLOSE_TIME = 0.65
const TRAVEL_TIME = 10.7
const OPEN_TIME = 0.65
const linear = (color) => new THREE.Color(color).convertSRGBToLinear()
const clamp = (value) => Math.max(0, Math.min(1, value))
const ease = (value) => { const t = clamp(value); return t * t * t * (t * (t * 6 - 15) + 10) }

/** Asset-free, double-ended tram. +Z is forward; the host owns interaction and disposal. */
export default class Tram {
    constructor(railway) {
        this.railway = railway
        this.group = new THREE.Group()
        this.group.name = 'maple-station-tram'
        this.hitTarget = this.group
        this.anchor = new THREE.Vector3()
        this.running = false
        this.tripCount = 0
        this.duration = CLOSE_TIME + TRAVEL_TIME + OPEN_TIME
        this.doorOpenness = 1
        this.progress = 0
        this._elapsed = 0
        this._spinBase = 0
        this._doors = []
        this._wheels = []
        this._axles = []
        this.doors = this._doors
        this.wheels = this._wheels
        this._resources()
        this._static = new THREE.Group()
        this._static.name = 'maple-tram-coachwork'
        this.group.add(this._static)
        this._body()
        this._runningGear()
        this._interior()
        this._roof()
        this._doorways()
        this._batch(this._static)
        this._measureLoop()
        this._setDoors(1)
        this._pose(0)
    }

    depart() {
        if(this.running) return false
        this.running = true
        this._elapsed = 0
        this._spinBase = this._wheels[0].rotation.x
        return true
    }

    update(seconds = 0, reducedMotion = false) {
        if(!Number.isFinite(seconds) || seconds < 0) {
            this._updateAnchor()
            return
        }
        if(this.running) {
            this._elapsed = reducedMotion ? this.duration : Math.min(this.duration, this._elapsed + seconds)
            const travel = clamp((this._elapsed - CLOSE_TIME) / TRAVEL_TIME)
            this.progress = ease(travel)
            const open = this._elapsed < CLOSE_TIME ? 1 - ease(this._elapsed / CLOSE_TIME) :
                ease((this._elapsed - CLOSE_TIME - TRAVEL_TIME) / OPEN_TIME)
            this._setDoors(open)
            this._pose(this.progress)
            if(this._elapsed >= this.duration) {
                this.running = false
                this.tripCount += 1
                this._setDoors(1)
                this._pose(1)
            }
        } else this._updateAnchor()
    }

    _measureLoop() {
        this._lengths = new Float64Array(257)
        let previous = this.railway.sample(0).position
        for(let index = 1; index <= 256; index++) {
            const point = this.railway.sample(index / 256).position
            this._lengths[index] = this._lengths[index - 1] + point.distanceTo(previous)
            previous = point
        }
    }

    _pose(progress) {
        const sample = this.railway.sample(progress)
        this.group.position.copy(sample.position)
        this.group.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0)
        const scaled = clamp(progress) * 256
        const index = Math.min(255, Math.floor(scaled))
        const distance = THREE.MathUtils.lerp(this._lengths[index], this._lengths[index + 1], scaled - index)
        const inverse = this.group.quaternion.clone().invert()
        for(const axle of this._axles) {
            const point = this.railway.sample(this._progressAtDistance(distance + axle.userData.offset))
            axle.position.copy(point.position).sub(sample.position).applyQuaternion(inverse)
            axle.rotation.y = Math.atan2(point.tangent.x, point.tangent.z) - this.group.rotation.y
        }
        for(const wheel of this._wheels) wheel.rotation.x = this._spinBase + distance / WHEEL_RADIUS
        this._updateAnchor()
    }

    _progressAtDistance(distance) {
        const length = this._lengths[256]
        const wrapped = ((distance % length) + length) % length
        let low = 0, high = 256
        while(high - low > 1) {
            const middle = Math.floor((low + high) / 2)
            if(this._lengths[middle] <= wrapped) low = middle
            else high = middle
        }
        return (low + (wrapped - this._lengths[low]) / (this._lengths[high] - this._lengths[low])) / 256
    }

    _updateAnchor() {
        this.group.updateWorldMatrix(true, true)
        this.group.getWorldPosition(this.anchor)
        this.anchor.y += 1.8
    }

    _setDoors(openness) {
        this.doorOpenness = clamp(openness)
        for(const door of this._doors)
            door.position.z = door.userData.closedZ + door.userData.slide * this.doorOpenness
    }

    _resources() {
        const standard = (name, color, roughness = 0.6, metalness = 0) => {
            const material = new THREE.MeshStandardMaterial({ color: linear(color), roughness, metalness })
            material.name = 'maple-tram-' + name
            return material
        }
        this.materials = {
            sage: standard('sage-enamel', 0x7f9d83, 0.48, 0.15),
            teal: standard('deep-teal-enamel', 0x294f49, 0.5, 0.28),
            cream: standard('cream-window-surrounds', 0xe9dcbc, 0.65, 0.08),
            brass: standard('fine-brass-trim', 0xc9a66a, 0.36, 0.68),
            iron: standard('blackened-undercarriage', 0x303b39, 0.66, 0.58),
            steel: standard('separate-steel-wheel-tyres', 0x77827d, 0.3, 0.83),
            wood: standard('warm-oak-interior', 0x9f7147, 0.86),
            seat: standard('oxblood-seat-cushions', 0x955b48, 0.89),
            roof: standard('warm-ivory-roof', 0xcbd0b9, 0.75, 0.14),
            glass: new THREE.MeshStandardMaterial({
                name: 'maple-tram-subtle-window-glazing', color: linear(0xa5c8bd),
                roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.17,
                depthWrite: false, side: THREE.DoubleSide
            }),
            lamp: standard('warm-headlight-lenses', 0xffdf9c, 0.23, 0.05)
        }
        this.materials.lamp.emissive.copy(linear(0xffcc7d))
        this.materials.lamp.emissiveIntensity = 1.6
        this.geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            plane: new THREE.PlaneGeometry(1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
            torus: new THREE.TorusGeometry(1, 0.095, 6, 24),
            sphere: new THREE.SphereGeometry(1, 12, 8)
        }
        this._routeMaterial = this._routeSign()
    }

    _routeSign() {
        const material = new THREE.MeshBasicMaterial({ color: linear(0xffe1a4), toneMapped: false })
        material.name = 'maple-tram-06-local-route-sign'
        if(typeof document === 'undefined') return material
        const canvas = document.createElement('canvas')
        canvas.width = 512
        canvas.height = 96
        const context = canvas.getContext('2d')
        if(!context) return material
        context.fillStyle = '#193d37'
        context.fillRect(0, 0, 512, 96)
        context.strokeStyle = '#c8ac70'
        context.lineWidth = 3
        context.strokeRect(5, 5, 502, 86)
        context.fillStyle = '#f7dfaa'
        context.font = 'bold 60px Georgia, serif'
        context.textBaseline = 'middle'
        context.textAlign = 'left'
        context.fillText('06', 24, 52)
        context.font = 'bold 29px Georgia, serif'
        context.fillText('MAPLE VALLEY', 134, 53, 355)
        const texture = new THREE.CanvasTexture(canvas)
        texture.name = 'maple-tram-06-lettering'
        texture.encoding = THREE.sRGBEncoding
        material.map = texture
        material.color.set(0xffffff)
        return material
    }

    _part(parent, name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.name = 'maple-tram-' + name
        mesh.position.fromArray(position)
        mesh.scale.fromArray(scale)
        mesh.rotation.set(...rotation)
        mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial
        mesh.receiveShadow = !material.transparent
        parent.add(mesh)
        return mesh
    }

    _box(parent, name, material, position, scale, yaw = 0) {
        return this._part(parent, name, this.geometries.box, material, position, scale, [0, yaw, 0])
    }

    _rod(parent, name, material, start, end, radius = 0.018) {
        const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end)
        const direction = b.clone().sub(a)
        const rod = this._part(parent, name, this.geometries.cylinder, material,
            a.add(b).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        rod.quaternion.setFromUnitVectors(UP, direction.normalize())
        return rod
    }

    _roundedPlinth() {
        const shape = new THREE.Shape(), x = 0.63, z = 1.55, r = 0.24
        shape.moveTo(-x + r, -z)
        shape.lineTo(x - r, -z); shape.quadraticCurveTo(x, -z, x, -z + r)
        shape.lineTo(x, z - r); shape.quadraticCurveTo(x, z, x - r, z)
        shape.lineTo(-x + r, z); shape.quadraticCurveTo(-x, z, -x, z - r)
        shape.lineTo(-x, -z + r); shape.quadraticCurveTo(-x, -z, -x + r, -z)
        const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 6 })
        geometry.rotateX(-Math.PI / 2)
        return geometry
    }

    _body() {
        const p = this._static, m = this.materials
        this._part(p, 'rounded-cast-skirt', this._roundedPlinth(), m.teal, [0, 0.43, 0])
        this._box(p, 'oak-floor', m.wood, [0, 0.65, 0], [1.18, 0.09, 3])
        for(const side of [-1, 1]) {
            const x = side * 0.626
            for(const [z, length] of [[0.4, 1.75], [-1.31, 0.38]]) {
                this._box(p, 'side-enamel-panel', m.sage, [x, 0.96, z], [0.065, 0.56, length])
                this._box(p, 'brass-belt-line', m.brass, [x + side * 0.039, 1.21, z], [0.018, 0.023, length])
                this._box(p, 'lower-panel-beading', m.teal, [x + side * 0.037, 0.75, z], [0.022, 0.042, length - 0.02])
            }
            for(const z of [-1.31, -0.12, 0.49, 1.08]) {
                const width = z < -1 ? 0.32 : 0.52
                this._box(p, 'window-sill', m.cream, [x, 1.28, z], [0.085, 0.07, width])
                this._box(p, 'window-lintel', m.cream, [x, 1.96, z], [0.085, 0.08, width])
                for(const edge of [-1, 1])
                    this._box(p, 'window-mullion', m.cream, [x, 1.62, z + edge * width / 2], [0.083, 0.65, 0.044])
                this._part(p, 'side-glazing', this.geometries.plane, m.glass, [x, 1.62, z], [width - 0.04, 0.58, 1], [0, side * Math.PI / 2, 0])
            }
            this._box(p, 'eave-brass-pinstripe', m.brass, [side * 0.666, 2.01, 0], [0.014, 0.022, 2.82])
        }
        for(const end of [-1, 1]) {
            for(const [x, z, width, yaw] of [[0, 1.564, 0.86, 0], [-0.486, 1.445, 0.365, -0.64], [0.486, 1.445, 0.365, 0.64]]) {
                const angle = yaw * end
                this._box(p, 'faceted-rounded-nose', m.sage, [x, 0.965, end * z], [width, 0.59, 0.07], angle)
                for(const y of [1.28, 1.96])
                    this._box(p, 'windscreen-horizontal-frame', m.cream, [x, y, end * (z + 0.005)], [width + 0.035, 0.07, 0.084], angle)
                this._part(p, 'windscreen', this.geometries.plane, m.glass, [x, 1.62, end * (z + 0.012)], [width - 0.025, 0.61, 1], [0, angle + (end < 0 ? Math.PI : 0), 0])
            }
            for(const x of [-0.43, 0.43])
                this._box(p, 'cab-vertical-pillar', m.cream, [x, 1.62, end * 1.574], [0.05, 0.69, 0.085])
            this._box(p, 'destination-enclosure', m.teal, [0, 2.064, end * 1.567], [0.88, 0.17, 0.08])
            this._part(p, '06-destination-board', this.geometries.plane, this._routeMaterial, [0, 2.067, end * 1.611], [0.82, 0.135, 1], [0, end < 0 ? Math.PI : 0, 0])
            this._part(p, 'brass-headlamp-bezel', this.geometries.cylinder, m.brass, [0, 1.04, end * 1.624], [0.135, 0.08, 0.135], [Math.PI / 2, 0, 0])
            this._part(p, 'round-warm-headlight', this.geometries.sphere, m.lamp, [0, 1.04, end * 1.669], [0.105, 0.105, 0.025])
            this._box(p, 'rubber-buffer', m.iron, [0, 0.49, end * 1.655], [0.7, 0.1, 0.09])
            this._rod(p, 'windscreen-wiper', m.iron, [0.24, 1.36, end * 1.589], [-0.12, 1.76, end * 1.589], 0.009)
        }
    }

    _runningGear() {
        const p = this._static, m = this.materials
        this._box(p, 'separate-ladder-chassis', m.iron, [0, 0.39, 0], [0.95, 0.13, 2.65])
        for(const x of [-0.43, 0.43]) this._box(p, 'longitudinal-chassis-rail', m.teal, [x, 0.3, 0], [0.09, 0.13, 2.55])
        for(const z of [-0.99, 0.99]) {
            const axle = new THREE.Group()
            axle.name = 'maple-tram-steering-axle-' + (z > 0 ? 'front' : 'rear')
            axle.userData.offset = z
            this.group.add(axle)
            this._axles.push(axle)
            this._rod(axle, 'steel-axle', m.iron, [-0.51, WHEEL_RADIUS, 0], [0.51, WHEEL_RADIUS, 0], 0.045)
            for(const side of [-1, 1]) {
                const wheel = new THREE.Group()
                wheel.name = 'maple-tram-wheel-' + (z > 0 ? 'front-' : 'rear-') + (side < 0 ? 'left' : 'right')
                wheel.position.set(side * 0.46, WHEEL_RADIUS, 0)
                axle.add(wheel)
                this._wheels.push(wheel)
                this._part(wheel, 'steel-rolling-wheel', this.geometries.cylinder, m.steel, [0, 0, 0], [WHEEL_RADIUS, 0.095, WHEEL_RADIUS], [0, 0, Math.PI / 2])
                this._part(wheel, 'recessed-wheel-center', this.geometries.cylinder, m.iron, [side * 0.052, 0, 0], [0.168, 0.012, 0.168], [0, 0, Math.PI / 2])
                this._part(wheel, 'brass-axle-cap', this.geometries.cylinder, m.brass, [side * 0.064, 0, 0], [0.058, 0.02, 0.058], [0, 0, Math.PI / 2])
                for(let spoke = 0; spoke < 8; spoke++) {
                    const angle = spoke / 8 * TAU
                    this._rod(wheel, 'individual-wheel-spoke', m.steel, [side * 0.062, Math.sin(angle) * 0.055, Math.cos(angle) * 0.055],
                        [side * 0.062, Math.sin(angle) * 0.16, Math.cos(angle) * 0.16], 0.015)
                }
                this._batch(wheel)
                this._box(axle, 'leaf-spring', m.iron, [side * 0.48, 0.38, 0], [0.065, 0.045, 0.54])
                for(const bolt of [-1, 1]) this._box(axle, 'spring-shackle', m.steel, [side * 0.48, 0.355, bolt * 0.2], [0.08, 0.11, 0.045])
            }
            this._batch(axle)
        }
    }

    _interior() {
        const p = this._static, m = this.materials
        for(const side of [-1, 1]) {
            this._box(p, 'oak-bench-base', m.wood, [side * 0.43, 0.79, 0.39], [0.26, 0.2, 1.61])
            this._box(p, 'upholstered-longitudinal-seat', m.seat, [side * 0.42, 0.94, 0.39], [0.32, 0.13, 1.62])
            this._box(p, 'upholstered-seat-back', m.seat, [side * 0.55, 1.13, 0.39], [0.07, 0.35, 1.61])
            for(const z of [-0.39, 1.16]) this._rod(p, 'bench-brass-armrest', m.brass, [side * 0.27, 1.1, z], [side * 0.55, 1.1, z], 0.02)
            this._rod(p, 'ceiling-hand-rail', m.brass, [side * 0.31, 1.86, -1.1], [side * 0.31, 1.86, 1.1], 0.015)
            for(const z of [-0.1, 0.55]) {
                this._rod(p, 'hanging-leather-strap', m.wood, [side * 0.31, 1.85, z], [side * 0.31, 1.66, z], 0.01)
                this._part(p, 'hanging-passenger-grip', this.geometries.torus, m.brass, [side * 0.31, 1.62, z], [0.055, 0.065, 0.055], [0, Math.PI / 2, 0])
            }
        }
        for(const end of [-1, 1]) {
            this._box(p, 'driver-control-pedestal', m.teal, [0, 0.96, end * 1.27], [0.31, 0.55, 0.27])
            this._box(p, 'driver-oak-control-desk', m.wood, [0, 1.25, end * 1.28], [0.47, 0.055, 0.32])
            this._part(p, 'brass-controller-wheel', this.geometries.torus, m.brass, [0, 1.34, end * 1.21], [0.112, 0.112, 0.112], [-0.95, 0, 0])
            this._rod(p, 'controller-handle', m.iron, [0.13, 1.28, end * 1.31], [0.13, 1.4, end * 1.31], 0.014)
            const light = new THREE.PointLight(linear(0xffd29a), 0.38, 2.8, 2)
            light.name = 'maple-tram-independent-cabin-light'
            light.position.set(0, 1.82, end * 0.65)
            this.group.add(light)
            this._box(p, 'ceiling-warm-diffuser', m.lamp, [0, 1.99, end * 0.65], [0.22, 0.035, 0.36])
        }
    }

    _roof() {
        const p = this._static, m = this.materials, shape = new THREE.Shape()
        shape.moveTo(-0.668, 1.99)
        shape.quadraticCurveTo(-0.64, 2.2, 0, 2.24)
        shape.quadraticCurveTo(0.64, 2.2, 0.668, 1.99)
        shape.lineTo(0.61, 1.975)
        shape.quadraticCurveTo(0, 2.16, -0.61, 1.975)
        shape.closePath()
        const geometry = new THREE.ExtrudeGeometry(shape, { depth: 3.12, bevelEnabled: false, curveSegments: 12 })
        this._part(p, 'arched-ribbed-roof', geometry, m.roof, [0, 0, -1.56])
        for(const side of [-1, 1]) this._box(p, 'roof-rain-gutter', m.teal, [side * 0.66, 2.012, 0], [0.03, 0.06, 3.12])
        this._box(p, 'clerestory-ventilator', m.teal, [0, 2.275, 0.13], [0.44, 0.13, 1.46])
        this._box(p, 'ventilator-cap', m.roof, [0, 2.35, 0.13], [0.49, 0.045, 1.52])
        for(let index = 0; index < 10; index++) for(const side of [-1, 1])
            this._box(p, 'clerestory-louvre', m.brass, [side * 0.225, 2.285, -0.47 + index * 0.13], [0.012, 0.045, 0.064])
        for(const x of [-0.14, 0.14]) {
            for(const z of [-0.77, -0.2]) this._part(p, 'pantograph-ceramic-insulator', this.geometries.cylinder, m.cream, [x, 2.3, z], [0.045, 0.14, 0.045])
            const points = [[x, 2.35, -0.48], [x, 2.5, -0.78], [x, 2.655, -0.48], [x, 2.5, -0.18], [x, 2.35, -0.48]]
            for(let index = 1; index < points.length; index++) this._rod(p, 'diamond-pantograph-link', m.iron, points[index - 1], points[index], 0.017)
            this._part(p, 'pantograph-pivot', this.geometries.sphere, m.brass, [x, 2.5, -0.78], [0.025, 0.025, 0.025])
        }
        this._box(p, 'pantograph-contact-shoe', m.iron, [0, 2.675, -0.48], [0.67, 0.035, 0.075])
    }

    _doorways() {
        const m = this.materials, p = this._static
        for(const side of [-1, 1]) {
            const x = side * 0.63, center = -0.82
            this._box(p, 'recessed-entry-step', m.iron, [side * 0.55, 0.57, center], [0.25, 0.075, 0.74])
            this._box(p, 'door-overhead-track', m.brass, [x, 1.99, center], [0.06, 0.055, 0.81])
            for(const edge of [-1, 1]) {
                this._box(p, 'door-jamb', m.cream, [x, 1.32, center + edge * 0.39], [0.07, 1.32, 0.055])
                this._rod(p, 'door-grab-rail', m.brass, [side * 0.63, 0.88, center + edge * 0.35], [side * 0.63, 1.58, center + edge * 0.35], 0.014)
            }
            for(const leaf of [-1, 1]) {
                const door = new THREE.Group()
                door.name = side < 0 && leaf < 0 ? 'maple-tram-left-sliding-door' :
                    side > 0 && leaf > 0 ? 'maple-tram-right-sliding-door' : 'maple-tram-sliding-door-' + side + '-' + leaf
                door.position.set(x, 0, center + leaf * 0.18)
                door.userData.closedZ = door.position.z
                door.userData.slide = leaf * 0.29
                this.group.add(door)
                this._doors.push(door)
                this._box(door, 'door-lower-enamel', m.sage, [0, 0.97, 0], [0.045, 0.58, 0.353])
                for(const z of [-0.17, 0.17]) this._box(door, 'door-cream-stile', m.cream, [0, 1.34, z], [0.05, 1.32, 0.028])
                for(const y of [1.28, 1.96]) this._box(door, 'door-cream-transom', m.cream, [0, y, 0], [0.05, 0.045, 0.35])
                this._part(door, 'door-glazing', this.geometries.plane, m.glass, [0, 1.62, 0], [0.3, 0.61, 1], [0, side * Math.PI / 2, 0])
                this._rod(door, 'door-brass-pull', m.brass, [side * 0.03, 1.16, -leaf * 0.11], [side * 0.03, 1.41, -leaf * 0.11], 0.014)
                this._batch(door)
            }
        }
    }

    _batch(parent) {
        const batches = new Map()
        for(const mesh of parent.children) if(mesh.isMesh && !mesh.isInstancedMesh) {
            const key = mesh.geometry.uuid + ':' + mesh.material.uuid
            if(!batches.has(key)) batches.set(key, [])
            batches.get(key).push(mesh)
        }
        for(const meshes of batches.values()) {
            if(meshes.length < 2) continue
            const first = meshes[0], batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
            batch.name = first.name + '-instanced-details'
            batch.castShadow = first.castShadow
            batch.receiveShadow = first.receiveShadow
            meshes.forEach((mesh, index) => { mesh.updateMatrix(); batch.setMatrixAt(index, mesh.matrix); parent.remove(mesh) })
            batch.instanceMatrix.needsUpdate = true
            parent.add(batch)
        }
    }
}
