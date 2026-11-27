import * as THREE from 'three'

const TAU = Math.PI * 2
const RAIL_X = 6.8
const RAIL_Z = 4.6
const RAIL_Y = 0.14
const GAUGE = 0.92
const HALF_GAUGE = GAUGE / 2
const SAMPLES = 96

const linear = (color) => new THREE.Color(color).convertSRGBToLinear()

function wrapProgress(progress) {
    const value = Number.isFinite(progress) ? progress : 0
    return ((value % 1) + 1) % 1
}

function ellipsePoint(progress, target = new THREE.Vector3()) {
    const angle = wrapProgress(progress) * TAU - 0.60
    target.set(RAIL_X * Math.sin(angle), RAIL_Y, RAIL_Z * Math.cos(angle))
    return target
}

function ellipseTangent(progress, target = new THREE.Vector3()) {
    const angle = wrapProgress(progress) * TAU - 0.60
    target.set(RAIL_X * Math.cos(angle), 0, -RAIL_Z * Math.sin(angle)).normalize()
    return target
}

function outwardNormal(tangent, target = new THREE.Vector3()) {
    return target.set(-tangent.z, 0, tangent.x).normalize()
}

class OffsetRailCurve extends THREE.Curve {
    constructor(side) {
        super()
        this.side = side
    }

    getPoint(progress, target = new THREE.Vector3()) {
        ellipsePoint(progress, target)
        const tangent = ellipseTangent(progress)
        return target.addScaledVector(outwardNormal(tangent), this.side * HALF_GAUGE)
    }

    getTangent(progress, target = new THREE.Vector3()) {
        const value = Number.isFinite(progress) ? progress : 0
        const before = this.getPoint(value - 0.00001)
        const after = this.getPoint(value + 0.00001)
        return target.copy(after).sub(before).normalize()
    }
}

/** Closed, procedural two-rail loop for the Maple Station island. */
export default class Railway {
    constructor() {
        this.group = new THREE.Group()
        this.group.name = 'maple-station-railway'
        this.gauge = GAUGE
        this.railY = RAIL_Y
        this._resources()
        this._buildRails()
        this._buildSleepers()
        this._buildFasteners()
        this._buildBallastBed()
        this._buildBallast()
        this.group.updateMatrixWorld(true)
    }

    sample(progress) {
        return {
            position: ellipsePoint(progress),
            tangent: ellipseTangent(progress)
        }
    }

    sampleRail(progress, side = 1) {
        const center = this.sample(progress)
        const normal = outwardNormal(center.tangent)
        return {
            position: center.position.addScaledVector(normal, (side < 0 ? -1 : 1) * HALF_GAUGE),
            tangent: center.tangent.clone(),
            normal
        }
    }

    _resources() {
        const standard = (name, color, roughness, metalness = 0) => {
            const material = new THREE.MeshStandardMaterial({
                color: linear(color), roughness, metalness,
                side: THREE.FrontSide
            })
            material.name = 'maple-railway-' + name
            return material
        }
        this.materials = {
            rail: standard('dark-steel-rail', 0x4b5550, 0.45, 0.72),
            railTop: standard('polished-rail-head', 0x89918a, 0.26, 0.82),
            sleeper: standard('creosote-sleepers', 0x624b39, 0.94),
            fastener: standard('iron-fasteners', 0x5d655f, 0.42, 0.75),
            ballast: standard('sage-grey-ballast', 0x6d7166, 0.97)
        }
        this.geometries = {
            sleeper: new THREE.BoxGeometry(1, 1, 1),
            fastener: new THREE.BoxGeometry(1, 1, 1),
            ballast: new THREE.IcosahedronGeometry(0.12, 0)
        }
    }

    _buildRails() {
        this.railCurves = {
            outer: new OffsetRailCurve(1),
            inner: new OffsetRailCurve(-1)
        }
        this.rails = []
        for(const [name, curve] of Object.entries(this.railCurves)) {
            const geometry = this._railGeometry(curve)
            geometry.name = 'maple-' + name + '-closed-rail-geometry'
            const rail = new THREE.Mesh(geometry, [this.materials.rail, this.materials.railTop])
            rail.name = 'maple-' + name + '-continuous-rail'
            rail.castShadow = true
            rail.receiveShadow = true
            this.group.add(rail)
            this.rails.push(rail)
        }
    }

    _railGeometry(curve) {
        // A proper I-section: broad foot on the sleeper, thin web, polished flat head.
        // Lateral offsets follow the path normal, never a scaled second ellipse.
        const section = [[-0.055, 0.05], [0.055, 0.05], [0.055, 0.068], [0.018, 0.076],
            [0.018, 0.104], [0.044, 0.107], [0.044, RAIL_Y], [-0.044, RAIL_Y],
            [-0.044, 0.107], [-0.018, 0.104], [-0.018, 0.076], [-0.055, 0.068]]
        const positions = [], sideIndices = [], headIndices = []
        const normal = new THREE.Vector3()
        for(let edge = 0; edge < section.length; edge++) {
            const base = positions.length / 3
            const a = section[edge], b = section[(edge + 1) % section.length]
            const indices = edge === 6 ? headIndices : sideIndices
            for(let index = 0; index <= SAMPLES; index++) {
                const progress = index / SAMPLES
                const point = curve.getPoint(progress)
                outwardNormal(ellipseTangent(progress), normal)
                for(const vertex of [a, b])
                    positions.push(point.x + normal.x * vertex[0], vertex[1], point.z + normal.z * vertex[0])
                if(index < SAMPLES) {
                    const offset = base + index * 2
                    // This winding presents the top upward and every web/foot outward.
                    indices.push(offset, offset + 2, offset + 1, offset + 2, offset + 3, offset + 1)
                }
            }
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setIndex(sideIndices.concat(headIndices))
        geometry.addGroup(0, sideIndices.length, 0)
        geometry.addGroup(sideIndices.length, headIndices.length, 1)
        geometry.computeVertexNormals()
        const normals = geometry.attributes.normal
        const ringStride = (SAMPLES + 1) * 2
        for(let edge = 0; edge < section.length; edge++) for(let vertex = 0; vertex < 2; vertex++) {
            const first = edge * ringStride + vertex, last = first + SAMPLES * 2
            normals.setXYZ(last, normals.getX(first), normals.getY(first), normals.getZ(first))
        }
        normals.needsUpdate = true
        geometry.computeBoundingSphere()
        return geometry
    }

    _buildSleepers() {
        const mesh = new THREE.InstancedMesh(this.geometries.sleeper, this.materials.sleeper, SAMPLES)
        mesh.name = 'maple-station-instanced-sleepers'
        mesh.castShadow = true
        mesh.receiveShadow = true
        const dummy = new THREE.Object3D()
        for(let index = 0; index < SAMPLES; index++) {
            const progress = index / SAMPLES
            const sample = this.sample(progress)
            dummy.position.set(sample.position.x, 0.015, sample.position.z)
            dummy.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0)
            dummy.scale.set(GAUGE + 0.72, 0.07, 0.22)
            dummy.updateMatrix()
            mesh.setMatrixAt(index, dummy.matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
        this.group.add(mesh)
        this.sleeperMesh = mesh
    }

    _buildFasteners() {
        const mesh = new THREE.InstancedMesh(this.geometries.fastener, this.materials.fastener, SAMPLES * 2)
        mesh.name = 'maple-station-instanced-rail-fixings'
        mesh.castShadow = true
        mesh.receiveShadow = true
        const dummy = new THREE.Object3D()
        const normal = new THREE.Vector3()
        for(let index = 0; index < SAMPLES; index++) {
            const sample = this.sample(index / SAMPLES)
            outwardNormal(sample.tangent, normal)
            for(const side of [-1, 1]) {
                const offset = sample.position.clone().addScaledVector(normal, side * HALF_GAUGE)
                dummy.position.set(offset.x, 0.078, offset.z)
                dummy.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0)
                dummy.scale.set(0.12, 0.055, 0.15)
                dummy.updateMatrix()
                mesh.setMatrixAt(index * 2 + (side > 0 ? 1 : 0), dummy.matrix)
            }
        }
        mesh.instanceMatrix.needsUpdate = true
        this.group.add(mesh)
        this.fastenerMesh = mesh
    }

    _buildBallastBed() {
        const width = 0.84, topY = -0.02, bottomY = -0.115
        const positions = [], indices = []
        const normal = new THREE.Vector3()
        for(let index = 0; index <= SAMPLES; index++) {
            const point = this.sample(index / SAMPLES)
            outwardNormal(point.tangent, normal)
            for(const y of [topY, bottomY]) for(const side of [-1, 1])
                positions.push(point.position.x + normal.x * side * width, y, point.position.z + normal.z * side * width)
            if(index === 0) continue
            const current = index * 4, previous = current - 4
            indices.push(previous, previous + 1, current + 1, previous, current + 1, current)
            indices.push(previous + 2, current + 2, current + 3, previous + 2, current + 3, previous + 3)
            indices.push(previous + 1, previous + 3, current + 3, previous + 1, current + 3, current + 1)
            indices.push(previous, current, current + 2, previous, current + 2, previous + 2)
        }
        const geometry = new THREE.BufferGeometry()
        geometry.name = 'maple-continuous-ballast-bed-geometry'
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setIndex(indices)
        geometry.computeVertexNormals()
        geometry.computeBoundingSphere()
        const bed = new THREE.Mesh(geometry, this.materials.ballast)
        bed.name = 'maple-station-continuous-ballast-bed'
        bed.receiveShadow = true
        bed.castShadow = true
        this.group.add(bed)
        this.ballastBed = bed
    }

    _buildBallast() {
        const count = SAMPLES * 2
        const mesh = new THREE.InstancedMesh(this.geometries.ballast, this.materials.ballast, count)
        mesh.name = 'maple-station-instanced-ballast'
        mesh.castShadow = true
        mesh.receiveShadow = true
        const dummy = new THREE.Object3D()
        const normal = new THREE.Vector3()
        for(let index = 0; index < count; index++) {
            const progress = (index % SAMPLES) / SAMPLES
            const sample = this.sample(progress)
            outwardNormal(sample.tangent, normal)
            const side = index < SAMPLES ? -1 : 1
            const jitter = 0.18 + ((index * 37) % 11) / 24
            const along = ((index * 19) % 13 - 6) / 28
            const point = sample.position.clone()
                .addScaledVector(normal, side * (0.66 + jitter))
                .addScaledVector(sample.tangent, along)
            dummy.position.set(point.x, 0.075 + (index % 3) * 0.012, point.z)
            dummy.rotation.set(index * 0.73, index * 1.17, index * 0.41)
            const scale = 0.72 + (index % 5) * 0.09
            dummy.scale.set(scale * 1.25, scale * 0.72, scale)
            dummy.updateMatrix()
            mesh.setMatrixAt(index, dummy.matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
        this.group.add(mesh)
        this.ballastMesh = mesh
    }
}
