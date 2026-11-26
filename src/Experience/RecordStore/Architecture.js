import * as THREE from 'three'
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2
const linear = (color) => new THREE.Color(color).convertSRGBToLinear()
const ease = (value) => value * value * (3 - 2 * value)

/**
 * AFTER RAIN: asset-free corner record store, Y-up and front facing +Z.
 * The caller supplies lighting, time, events and traversal-based disposal.
 * The origin remains (0, 0, 0); all interaction anchors are world-space.
 */
export default class Architecture
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'after-rain-record-store'
        this.anchors = { record: new THREE.Vector3(), sign: new THREE.Vector3() }
        this.hitTargets = { record: null, sign: null }
        this.playing = false
        this.signOn = true
        this._armProgress = 0
        this._signEmissions = []
        this._signHalos = []
        this._seed = 7319
        this._setMaterials()
        this._setGeometries()
        this._setBuilding()
        this._setStorefront()
        this._setAwning()
        this._setListeningCounter()
        this._setSigns()
        this._setRoofDetails()
        this._batch(this.group)
        this.setSign(true)
        this.update(0, true)
    }

    _random()
    {
        this._seed = (Math.imul(this._seed, 1664525) + 1013904223) >>> 0
        return this._seed / 4294967296
    }

    _setMaterials()
    {
        const standard = (name, color, roughness = 0.8, metalness = 0) =>
        {
            const material = new THREE.MeshStandardMaterial({ color: linear(color), roughness, metalness })
            material.name = 'record-store-' + name
            return material
        }
        const emission = (name, color, glow, strength) =>
        {
            const material = standard(name, color, 0.62)
            material.emissive.copy(linear(glow))
            material.emissiveIntensity = strength
            return material
        }
        const m = this.materials = {
            clay: standard('terracotta-mortar', 0x98634d),
            brick: standard('individual-brick-tints', 0xffffff, 0.94),
            ochre: standard('ochre-plaster', 0xbb8760),
            sandstone: standard('sandstone-cornice', 0xd6b78a),
            cream: standard('warm-cream', 0xe8d9b5),
            teal: standard('petrol-teal-joinery', 0x20494b, 0.65),
            deepTeal: standard('deep-teal-recesses', 0x132e32),
            stripe: standard('awning-teal-canvas', 0x326465, 0.99),
            canvas: standard('awning-cream-canvas', 0xd8ccb1, 0.99),
            wood: standard('oiled-walnut', 0x795039),
            woodLight: standard('counter-oak', 0xb58355, 0.75),
            brass: standard('aged-brass', 0xbc985e, 0.43, 0.65),
            steel: standard('brushed-metal', 0x91a6a0, 0.38, 0.72),
            charcoal: standard('matte-charcoal', 0x171e22),
            vinyl: standard('black-vinyl', 0x10151b, 0.32, 0.22),
            groove: standard('vinyl-grooves', 0x34434b, 0.36, 0.23),
            coral: standard('label-coral', 0xd88369),
            window: emission('warm-window-backing', 0xc49a64, 0xffb665, 0.52),
            warmLamp: emission('warm-window-strip', 0xf2cf94, 0xffbc72, 1.05),
            mintNeon: emission('mint-neon', 0x92d5bc, 0x92edc4, 1.7),
            coralNeon: emission('coral-neon', 0xde8d79, 0xff997b, 1.6)
        }
        m.glass = new THREE.MeshBasicMaterial({ color: linear(0xa8d9cf), transparent: true,
            opacity: 0.075, depthWrite: false, side: THREE.DoubleSide })
        m.glass.name = 'record-store-clear-window-reflections'
        m.mintHalo = new THREE.MeshBasicMaterial({ color: linear(0x8be5c0), transparent: true,
            opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending,
            toneMapped: false, side: THREE.DoubleSide })
        m.mintHalo.name = 'record-store-mint-sign-halo'
        m.coralHalo = m.mintHalo.clone()
        m.coralHalo.color.copy(linear(0xff957a))
        m.coralHalo.name = 'record-store-coral-sign-halo'
        this._signEmissions.push({ material: m.mintNeon, strength: 1.7 }, { material: m.coralNeon, strength: 1.6 })
        this._sleeveMaterial = standard('printed-sleeve-art', 0xffffff, 0.86)
        this._sleeveMaterial.map = this._createSleeveAtlas()
    }

    _setGeometries()
    {
        this.geometries = {
            box: new THREE.BoxGeometry(1, 1, 1),
            plane: new THREE.PlaneGeometry(1, 1),
            cylinder: new THREE.CylinderGeometry(1, 1, 1, 48),
            rod: new THREE.CylinderGeometry(1, 1, 1, 10),
            sphere: new THREE.SphereGeometry(1, 10, 8),
            disc: new THREE.CircleGeometry(1, 48),
            ring: new THREE.TorusGeometry(1, 0.012, 5, 64)
        }
        Object.entries(this.geometries).forEach(([name, geometry]) => { geometry.name = name })
        this._sleeveGeometries = []
        for(let index = 0; index < 16; index++)
        {
            const geometry = new THREE.PlaneGeometry(1, 1)
            const uv = geometry.attributes.uv
            const column = index % 4
            const row = Math.floor(index / 4)
            for(let vertex = 0; vertex < uv.count; vertex++)
                uv.setXY(vertex, (column + 0.015 + uv.getX(vertex) * 0.97) / 4,
                    1 - (row + 0.985 - uv.getY(vertex) * 0.97) / 4)
            geometry.name = 'sleeve-art-' + index
            this._sleeveGeometries.push(geometry)
        }
    }

    _group(name, parent = this.group, position = [0, 0, 0])
    {
        const group = new THREE.Group()
        group.name = name
        group.position.fromArray(position)
        parent.add(group)
        return group
    }

    _mesh(parent, name, geometry, material, position, scale = [1, 1, 1], rotation = [0, 0, 0])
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

    _box(parent, name, position, scale, material = this.materials.teal, rotation)
    {
        return this._mesh(parent, name, this.geometries.box, material, position, scale, rotation)
    }

    _rod(parent, name, start, end, radius, material = this.materials.brass)
    {
        const from = new THREE.Vector3(...start)
        const to = new THREE.Vector3(...end)
        const direction = to.clone().sub(from)
        const mesh = this._mesh(parent, name, this.geometries.rod, material,
            from.clone().add(to).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
        return mesh
    }

    _canvas(width, height, paint, name)
    {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        paint(canvas.getContext('2d'), width, height)
        const texture = new THREE.CanvasTexture(canvas)
        texture.name = 'record-store-' + name
        texture.encoding = THREE.sRGBEncoding
        texture.minFilter = THREE.LinearMipmapLinearFilter
        texture.magFilter = THREE.LinearFilter
        texture.anisotropy = 4
        return texture
    }

    _texturedLabel(parent, name, position, size, paint, options = {})
    {
        const texture = this._canvas(options.width || 1024, options.height || 256, paint, name)
        const material = new THREE.MeshStandardMaterial({ color: linear(0xffffff), map: texture,
            roughness: 0.78, transparent: Boolean(options.transparent),
            alphaTest: options.transparent ? 0.02 : 0,
            side: options.doubleSide ? THREE.DoubleSide : THREE.FrontSide })
        material.name = 'record-store-' + name
        if(options.neon)
        {
            material.emissive.copy(linear(0xffffff))
            material.emissiveMap = texture
            material.emissiveIntensity = options.neon
            this._signEmissions.push({ material, strength: options.neon })
        }
        return this._mesh(parent, name, this.geometries.plane, material, position,
            [size[0], size[1], 1], options.rotation)
    }

    _createSleeveAtlas()
    {
        return this._canvas(1024, 1024, (context) =>
        {
            const palette = ['#d68e6a', '#a9b8a1', '#dbbe7f', '#597d7a', '#a9685c', '#d9ceab', '#7a92a1', '#c8967f']
            for(let index = 0; index < 16; index++)
            {
                const x = (index % 4) * 256
                const y = Math.floor(index / 4) * 256
                context.save()
                context.translate(x, y)
                context.fillStyle = palette[index % palette.length]
                context.fillRect(0, 0, 256, 256)
                context.fillStyle = index % 2 ? '#213f42' : '#eadfc0'
                if(index % 3 === 0)
                {
                    context.beginPath()
                    context.arc(128, 116, 78, 0, TAU)
                    context.fill()
                    context.fillStyle = '#ce826c'
                    context.beginPath()
                    context.arc(145, 102, 43, 0, TAU)
                    context.fill()
                }
                else if(index % 3 === 1)
                {
                    for(let line = 0; line < 7; line++)
                        context.fillRect(32 + line * 27, 45, 12, 135 - Math.abs(line - 3) * 19)
                }
                else
                {
                    context.beginPath()
                    context.moveTo(22, 177)
                    context.lineTo(110, 43)
                    context.lineTo(232, 177)
                    context.closePath()
                    context.fill()
                    context.fillStyle = '#c78766'
                    context.fillRect(22, 156, 210, 21)
                }
                context.fillStyle = '#f6edd8'
                context.textAlign = 'left'
                context.font = 'bold 17px sans-serif'
                context.fillText(['AFTER HOURS', 'SLOW RAIN', 'SOFT SIGNAL', 'BLUE MONDAY'][index % 4], 19, 224)
                context.font = '10px sans-serif'
                context.fillText('SIDE A  /  VOL. ' + String(index + 1).padStart(2, '0'), 20, 241)
                context.restore()
            }
        }, 'sleeve-art-atlas')
    }

    _brickwork(parent, name, axis, start, end, bottom, top, surface)
    {
        const instances = []
        let row = 0
        for(let y = bottom + 0.105; y < top - 0.04; y += 0.232, row++)
        {
            const offset = row % 2 ? 0.255 : 0
            for(let along = start - offset; along < end; along += 0.51)
            {
                const low = Math.max(start, along)
                const high = Math.min(end, along + 0.48)
                if(high - low < 0.055) continue
                instances.push({ along: (low + high) / 2, y, width: high - low,
                    color: [0xb17b5b, 0xbb8461, 0xa36c52, 0xc18a66, 0xa96f55][Math.floor(this._random() * 5)] })
            }
        }
        const mesh = new THREE.InstancedMesh(this.geometries.box, this.materials.brick, instances.length)
        mesh.name = name
        const dummy = new THREE.Object3D()
        instances.forEach((instance, index) =>
        {
            if(axis === 'front')
            {
                dummy.position.set(instance.along, instance.y, surface)
                dummy.scale.set(instance.width, 0.202, 0.035)
            }
            else
            {
                dummy.position.set(surface, instance.y, instance.along)
                dummy.scale.set(0.035, 0.202, instance.width)
            }
            dummy.updateMatrix()
            mesh.setMatrixAt(index, dummy.matrix)
            mesh.setColorAt(index, linear(instance.color))
        })
        mesh.instanceMatrix.needsUpdate = true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
    }

    _setBuilding()
    {
        const group = this._group('masonry-shell-and-inset-porch')
        const m = this.materials
        this._box(group, 'shop-foundation', [-0.05, 0.23, -0.05], [7.62, 0.2, 4.44], m.sandstone)
        this._box(group, 'interior-floor', [-0.05, 0.37, -0.05], [7.36, 0.12, 4.18], m.wood)
        this._box(group, 'back-masonry-wall', [-0.05, 2.91, -2.08], [7.5, 5.22, 0.25], m.clay)
        this._box(group, 'right-masonry-wall', [3.57, 2.91, -0.05], [0.26, 5.22, 4.3], m.clay)
        this._box(group, 'left-wall-low', [-3.67, 0.73, -0.42], [0.26, 0.86, 3.56], m.ochre)
        this._box(group, 'left-wall-upper', [-3.67, 4.16, -0.05], [0.26, 2.72, 4.3], m.clay)
        this._box(group, 'left-rear-pier', [-3.67, 1.98, -1.92], [0.26, 1.64, 0.56], m.clay)
        this._box(group, 'left-window-front-pier', [-3.67, 1.98, 0.87], [0.26, 1.64, 0.54], m.clay)
        this._box(group, 'porch-left-cheek', [-3.67, 1.84, 1.64], [0.26, 3.08, 1.04], m.ochre)
        this._box(group, 'alcove-back-wall', [-2.87, 1.84, 0.98], [1.37, 3.08, 0.16], m.ochre)
        this._box(group, 'alcove-right-cheek', [-2.14, 1.84, 1.56], [0.18, 3.08, 1.32], m.deepTeal)
        this._box(group, 'front-display-plinth', [-0.67, 0.71, 2], [2.87, 0.82, 0.28], m.clay)
        this._box(group, 'display-door-masonry-pier', [0.89, 1.86, 2], [0.3, 3.12, 0.28], m.ochre)
        this._box(group, 'right-front-pier', [2.99, 1.86, 2], [1.42, 3.12, 0.28], m.clay)
        this._box(group, 'front-upper-masonry', [-0.05, 4.45, 2], [7.5, 2.14, 0.28], m.clay)
        this._box(group, 'front-porch-threshold', [-2.64, 0.34, 2.43], [2.45, 0.16, 1.7], m.sandstone)
        this._box(group, 'entry-threshold', [1.66, 0.34, 2.3], [1.66, 0.16, 0.68], m.sandstone)
        this._box(group, 'porch-step-nosing', [-2.64, 0.205, 3.22], [2.56, 0.15, 0.27], m.cream)
        this._box(group, 'entrance-step', [1.66, 0.205, 2.62], [1.79, 0.15, 0.33], m.cream)
        this._brickwork(group, 'front-upper-running-bond', 'front', -3.78, 3.68, 3.48, 5.47, 2.157)
        this._brickwork(group, 'left-upper-running-bond', 'side', -2.17, 2.10, 3.14, 5.47, -3.817)
        this._brickwork(group, 'front-corner-running-bond', 'front', 2.43, 3.67, 0.83, 3.38, 2.157)
        this._brickwork(group, 'window-sill-running-bond', 'front', -2.06, 0.72, 0.36, 1.04, 2.157)
        this._brickwork(group, 'left-lower-running-bond', 'side', -2.13, 1.09, 0.34, 1.08, -3.817)
        this._box(group, 'display-stone-plinth', [-0.67, 0.44, 2.19], [2.88, 0.2, 0.18], m.sandstone)
        this._box(group, 'right-stone-plinth', [3.0, 0.44, 2.19], [1.4, 0.2, 0.18], m.sandstone)
        this._box(group, 'left-stone-plinth', [-3.83, 0.45, -0.07], [0.14, 0.2, 4.4], m.sandstone)
        this._box(group, 'front-cornice-shadow', [-0.05, 5.34, 2.24], [7.85, 0.16, 0.34], m.deepTeal)
        this._box(group, 'left-cornice-shadow', [-3.83, 5.34, -0.05], [0.34, 0.16, 4.63], m.deepTeal)
        this._box(group, 'roof-lower-cornice', [-0.05, 5.48, -0.05], [7.93, 0.19, 4.68], m.sandstone)
        this._box(group, 'flat-roof-surface', [-0.05, 5.61, -0.05], [7.63, 0.13, 4.38], m.ochre)
        this._box(group, 'front-raised-parapet', [-0.05, 5.81, 2.12], [7.78, 0.38, 0.25], m.clay)
        this._box(group, 'left-raised-parapet', [-3.8, 5.81, -0.05], [0.26, 0.38, 4.44], m.clay)
        this._box(group, 'right-raised-parapet', [3.69, 5.81, -0.05], [0.22, 0.38, 4.44], m.clay)
        this._box(group, 'back-raised-parapet', [-0.05, 5.81, -2.19], [7.78, 0.38, 0.22], m.clay)
        this._box(group, 'parapet-front-cream-coping', [-0.05, 6.04, 2.13], [8.03, 0.12, 0.36], m.sandstone)
        this._box(group, 'parapet-left-cream-coping', [-3.83, 6.04, -0.05], [0.36, 0.12, 4.67], m.sandstone)
        this._box(group, 'parapet-right-coping', [3.71, 6.04, -0.05], [0.3, 0.12, 4.67], m.sandstone)
        this._box(group, 'parapet-back-coping', [-0.05, 6.04, -2.21], [8.03, 0.12, 0.3], m.sandstone)
        for(let index = 0; index < 17; index++)
            this._box(group, 'front-cornice-dentil-' + index, [-3.57 + index * 0.44, 5.20, 2.22], [0.2, 0.15, 0.21], m.sandstone)
        for(let index = 0; index < 10; index++)
            this._box(group, 'left-cornice-dentil-' + index, [-3.82, 5.20, -2.02 + index * 0.43], [0.21, 0.15, 0.2], m.sandstone)
    }

    _sleeve(parent, name, position, width, index, rotation = [0, 0, 0])
    {
        const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...position),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(1, 1, 1))
        this._box(parent, name + '-cardboard', [0, 0, -0.018], [width, width, 0.04], this.materials.cream).applyMatrix4(matrix)
        this._mesh(parent, name + '-printed-cover', this._sleeveGeometries[index % 16], this._sleeveMaterial,
            [0, 0, 0.004], [width, width, 1]).applyMatrix4(matrix)
    }

    _mergeSleeveArt(parent)
    {
        const covers = parent.children.filter((child) => child.isMesh && child.material === this._sleeveMaterial)
        if(covers.length < 2) return
        const parts = covers.map((cover) =>
        {
            cover.updateMatrix()
            return cover.geometry.clone().applyMatrix4(cover.matrix)
        })
        const geometry = BufferGeometryUtils.mergeBufferGeometries(parts, false)
        geometry.name = parent.name + '-combined-album-art'
        this._mesh(parent, geometry.name, geometry, this._sleeveMaterial, [0, 0, 0])
        covers.forEach((cover) => parent.remove(cover))
        parts.forEach((part) => part.dispose())
    }

    _display(parent, name, width, height, position, yaw = 0)
    {
        const group = this._group(name, parent, position)
        group.rotation.y = yaw
        const m = this.materials
        this._box(group, name + '-warm-recess', [0, 0, -0.47], [width, height, 0.08], m.window)
        this._box(group, name + '-recess-ceiling', [0, height / 2, -0.2], [width, 0.1, 0.64], m.wood)
        for(const side of [-1, 1])
            this._box(group, name + '-deep-side-' + side, [side * width / 2, 0, -0.2], [0.12, height, 0.64], m.teal)
        for(let row = 0; row < 3; row++)
        {
            const y = -height / 2 + 0.12 + row * (height - 0.23) / 3
            this._box(group, name + '-walnut-shelf-' + row, [0, y, -0.17], [width - 0.1, 0.065, 0.57], m.woodLight)
            const count = Math.max(3, Math.floor(width / 0.47))
            const size = Math.min(0.43, (width - 0.27) / count - 0.045)
            for(let index = 0; index < count; index++)
            {
                const x = (index - (count - 1) / 2) * (width - 0.25) / count
                this._sleeve(group, name + '-sleeve-' + row + '-' + index,
                    [x, y + size / 2 + 0.045, -0.08 - 0.03 * (index % 2)], size, row * 5 + index,
                    [0, 0, (index % 3 - 1) * 0.035])
            }
            this._box(group, name + '-shelf-brass-lip-' + row, [0, y + 0.035, 0.115], [width - 0.1, 0.035, 0.025], m.brass)
        }
        this._box(group, name + '-top-warm-strip', [0, height / 2 - 0.09, -0.12], [width - 0.2, 0.033, 0.09], m.warmLamp)
        for(const side of [-1, 1])
        {
            this._box(group, name + '-vertical-frame-' + side, [side * (width / 2 + 0.035), 0, 0.15], [0.15, height + 0.26, 0.19], m.teal)
            this._box(group, name + '-horizontal-frame-' + side, [0, side * (height / 2 + 0.035), 0.15], [width + 0.22, 0.15, 0.19], m.teal)
        }
        this._box(group, name + '-central-mullion', [width * 0.16, 0, 0.18], [0.055, height, 0.1], m.teal)
        this._box(group, name + '-stone-sill', [0, -height / 2 - 0.16, 0.13], [width + 0.44, 0.12, 0.43], m.sandstone)
        this._mesh(group, name + '-clear-glazing', this.geometries.plane, m.glass, [0, 0, 0.22], [width, height, 1]).castShadow = false
        this._box(group, name + '-glass-reflection-long', [-width * 0.32, 0.18, 0.225], [0.035, height * 0.62, 0.004], m.glass, [0, 0, -0.23])
        this._box(group, name + '-glass-reflection-short', [-width * 0.27, -0.14, 0.227], [0.016, height * 0.34, 0.004], m.glass, [0, 0, -0.23])
        this._mergeSleeveArt(group)
        return group
    }

    _setStorefront()
    {
        const group = this._group('warm-shopfront-and-side-display')
        const m = this.materials
        this._display(group, 'front-record-display', 2.66, 1.94, [-0.68, 2.08, 2.12])
        this._display(group, 'left-record-display', 2.22, 1.62, [-3.69, 1.99, -0.48], -Math.PI / 2)
        const door = this._group('central-framed-entry-door', group, [1.67, 0, 2.15])
        this._box(door, 'entry-warm-interior', [0, 1.88, -0.23], [1.21, 2.97, 0.08], m.window)
        this._box(door, 'door-walnut-lower-panel', [0, 0.83, 0.04], [1.15, 0.83, 0.14], m.teal)
        this._box(door, 'door-lower-raised-panel', [0, 0.83, 0.12], [0.83, 0.53, 0.055], m.deepTeal)
        for(const side of [-1, 1])
            this._box(door, 'door-vertical-jamb-' + side, [side * 0.65, 1.9, 0.08], [0.15, 3.13, 0.26], m.teal)
        for(const y of [1.29, 3.05, 3.43])
            this._box(door, 'door-crossbar-' + y, [0, y, 0.08], [1.32, 0.11, 0.2], m.teal)
        this._box(door, 'door-glass-mullion', [0, 2.16, 0.08], [0.04, 1.69, 0.12], m.teal)
        this._mesh(door, 'door-clear-glazing', this.geometries.plane, m.glass, [0, 2.16, 0.16], [1.15, 1.69, 1])
        this._rod(door, 'door-brass-pull', [0.42, 1.44, 0.25], [0.42, 1.86, 0.25], 0.028)
        this._rod(door, 'door-pull-mount-low', [0.42, 1.44, 0.1], [0.42, 1.44, 0.25], 0.018)
        this._rod(door, 'door-pull-mount-high', [0.42, 1.86, 0.1], [0.42, 1.86, 0.25], 0.018)
        this._texturedLabel(door, 'door-open-hours', [-0.13, 2.39, 0.175], [0.66, 0.47], (context, width, height) =>
        {
            context.fillStyle = '#eadbb9'
            context.fillRect(0, 0, width, height)
            context.strokeStyle = '#315351'
            context.lineWidth = 8
            context.strokeRect(17, 17, width - 34, height - 34)
            context.textAlign = 'center'
            context.fillStyle = '#234746'
            context.font = 'bold 104px sans-serif'
            context.fillText('OPEN', width / 2, 264)
            context.font = '43px sans-serif'
            context.fillText('12:00 - LATE', width / 2, 366)
        }, { width: 512, height: 512 })
        this._texturedLabel(group, 'alcove-listening-poster', [-2.92, 2.36, 1.08], [0.89, 1.24], (context, width, height) =>
        {
            context.fillStyle = '#e7cfa3'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#335d5c'
            context.beginPath()
            context.arc(width / 2, height * 0.45, height * 0.22, 0, TAU)
            context.fill()
            context.fillStyle = '#ce8067'
            context.beginPath()
            context.arc(width / 2, height * 0.45, height * 0.075, 0, TAU)
            context.fill()
            context.fillStyle = '#274b4b'
            context.textAlign = 'center'
            context.font = 'bold 78px sans-serif'
            context.fillText('SLOW', width / 2, height * 0.83)
            context.font = '35px sans-serif'
            context.fillText('SIDE A / SIDE B', width / 2, height * 0.94)
        }, { width: 512, height: 1024 })
        this._texturedLabel(group, 'corner-address-plaque', [3.02, 2.53, 2.17], [0.64, 0.31], (context, width, height) =>
        {
            context.fillStyle = '#1b4245'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#e9dab8'
            context.textAlign = 'center'
            context.font = 'bold 139px sans-serif'
            context.fillText('033', width / 2, height * 0.73)
        })
        this._rod(group, 'left-corner-rainwater-downpipe', [-3.95, 0.46, 0.97], [-3.95, 5.31, 0.97], 0.065, m.teal)
        for(const y of [0.86, 2.7, 4.63])
            this._box(group, 'downpipe-bracket-' + y, [-3.88, y, 0.97], [0.22, 0.07, 0.24], m.brass)
        this._rod(group, 'downpipe-outlet', [-3.95, 0.46, 0.97], [-4.12, 0.31, 1.12], 0.065, m.teal)
    }

    _setAwning()
    {
        const group = this._group('striped-sloping-fabric-awning')
        const m = this.materials
        const count = 24
        const width = 7.92
        const stripWidth = width / count
        const shape = new THREE.Shape()
        shape.moveTo(-0.5, 0)
        shape.lineTo(0.5, 0)
        shape.lineTo(0.5, -0.11)
        shape.bezierCurveTo(0.5, -0.23, -0.5, -0.23, -0.5, -0.11)
        shape.closePath()
        const scallop = new THREE.ShapeGeometry(shape, 12)
        scallop.name = 'scalloped-awning-valance'
        for(let index = 0; index < count; index++)
        {
            const x = -0.05 - width / 2 + (index + 0.5) * stripWidth
            const material = index % 2 ? m.canvas : m.stripe
            material.side = THREE.DoubleSide
            this._box(group, 'sloping-canvas-stripe-' + index, [x, 3.43, 2.77], [stripWidth + 0.002, 0.035, 1.34], material, [0.31, 0, 0])
            this._mesh(group, 'hanging-scallop-' + index, scallop, material, [x, 3.225, 3.411], [stripWidth, 1, 1])
        }
        this._rod(group, 'awning-front-seam-rail', [-4.01, 3.225, 3.405], [3.91, 3.225, 3.405], 0.025, m.teal)
        this._box(group, 'awning-wall-fixing-rail', [-0.05, 3.65, 2.13], [7.87, 0.09, 0.15], m.teal)
        for(const x of [-3.56, 0.82, 3.42])
        {
            this._rod(group, 'awning-diagonal-support-' + x, [x, 2.59, 2.16], [x, 3.18, 3.33], 0.024, m.teal)
            this._rod(group, 'awning-under-rib-' + x, [x, 3.6, 2.15], [x, 3.18, 3.35], 0.021, m.brass)
        }
    }

    _setListeningCounter()
    {
        const furniture = this._group('open-alcove-listening-counter')
        const m = this.materials
        this._box(furniture, 'counter-timber-carcass', [-2.68, 0.80, 2.63], [1.78, 0.8, 0.79], m.wood)
        for(let index = 0; index < 9; index++)
            this._box(furniture, 'counter-front-fluted-board-' + index, [-3.44 + index * 0.19, 0.79, 3.045], [0.135, 0.72, 0.034], m.woodLight)
        this._box(furniture, 'counter-dark-plinth', [-2.68, 0.42, 2.63], [1.65, 0.13, 0.7], m.deepTeal)
        this._box(furniture, 'counter-oak-top', [-2.68, 1.23, 2.63], [1.99, 0.12, 1.03], m.woodLight)
        this._box(furniture, 'counter-brass-front-edge', [-2.68, 1.24, 3.154], [1.99, 0.045, 0.023], m.brass)
        this._texturedLabel(furniture, 'counter-listening-label', [-2.68, 0.90, 3.073], [1.37, 0.21], (context, width, height) =>
        {
            context.fillStyle = '#26494a'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#eadbb9'
            context.textAlign = 'center'
            context.font = 'bold 76px sans-serif'
            context.fillText('DROP THE NEEDLE', width / 2, 118)
            context.font = '40px sans-serif'
            context.fillText('TAKE YOUR TIME  /  33 RPM', width / 2, 196)
        })
        const record = this._group('record-listening-interaction', this.group, [-2.68, 1.37, 2.63])
        this.hitTargets.record = record
        this._box(record, 'turntable-walnut-plinth', [0, 0, 0], [1.72, 0.16, 0.88], m.wood)
        this._box(record, 'turntable-petrol-top-plate', [0, 0.089, 0], [1.64, 0.025, 0.8], m.deepTeal)
        for(const x of [-0.68, 0.68])
            for(const z of [-0.3, 0.3])
                this._mesh(record, 'turntable-isolation-foot', this.geometries.cylinder, m.charcoal, [x, -0.11, z], [0.07, 0.07, 0.07])
        this._mesh(record, 'turntable-brushed-platter', this.geometries.cylinder, m.steel, [-0.28, 0.118, 0.035], [0.345, 0.045, 0.345])
        const vinyl = this._group('actual-rotating-vinyl-disc', record, [-0.28, 0.154, 0.035])
        vinyl.userData.dynamic = true
        this._vinyl = vinyl
        this._mesh(vinyl, 'physical-vinyl-disc', this.geometries.cylinder, m.vinyl, [0, 0, 0], [0.326, 0.018, 0.326])
        for(const radius of [0.15, 0.175, 0.20, 0.225, 0.25, 0.275, 0.298, 0.315])
            this._mesh(vinyl, 'etched-record-groove-' + radius, this.geometries.ring, m.groove,
                [0, 0.011, 0], [radius, radius, 0.045], [-Math.PI / 2, 0, 0])
        this._mesh(vinyl, 'coral-record-center-label', this.geometries.cylinder, m.coral, [0, 0.013, 0], [0.106, 0.01, 0.106])
        this._texturedLabel(vinyl, 'rotating-side-a-print', [0, 0.020, 0], [0.193, 0.193], (context, width, height) =>
        {
            context.clearRect(0, 0, width, height)
            context.fillStyle = '#f5dfbd'
            context.textAlign = 'center'
            context.font = 'bold 63px sans-serif'
            context.fillText('AFTER', width / 2, height * 0.32)
            context.fillText('RAIN', width / 2, height * 0.53)
            context.font = '43px sans-serif'
            context.fillText('SIDE A', width / 2, height * 0.8)
        }, { width: 256, height: 256, transparent: true, rotation: [-Math.PI / 2, 0, 0] })
        this._mesh(record, 'fixed-polished-center-spindle', this.geometries.cylinder, m.steel,
            [-0.28, 0.191, 0.035], [0.014, 0.065, 0.014])
        this._mesh(record, 'tonearm-base-bearing', this.geometries.cylinder, m.brass,
            [0.53, 0.14, -0.29], [0.085, 0.095, 0.085])
        const arm = this._group('lifting-and-swinging-tonearm', record, [0.53, 0.268, -0.29])
        arm.userData.dynamic = true
        this._tonearm = arm
        this._rod(arm, 'tonearm-main-polished-tube', [0, 0.055, 0], [0, 0.055, 0.52], 0.013, m.steel)
        this._rod(arm, 'tonearm-bent-head-tube', [0, 0.055, 0.52], [-0.055, 0.04, 0.69], 0.013, m.steel)
        this._mesh(arm, 'tonearm-counterweight', this.geometries.cylinder, m.steel,
            [0, 0.055, -0.09], [0.044, 0.1, 0.044], [Math.PI / 2, 0, 0])
        this._box(arm, 'tonearm-petrol-cartridge', [-0.055, 0.027, 0.71], [0.07, 0.043, 0.1], m.teal)
        this._rod(arm, 'physical-stylus-needle', [-0.055, 0.009, 0.733], [-0.055, -0.017, 0.738], 0.004, m.brass)
        this._rod(record, 'tonearm-parked-rest', [0.49, 0.105, 0.18], [0.49, 0.225, 0.18], 0.014, m.brass)
        this._box(record, 'turntable-start-stop-button', [0.57, 0.123, 0.30], [0.16, 0.036, 0.09], m.coral)
        this._mesh(record, 'turntable-speed-selector', this.geometries.cylinder, m.brass,
            [-0.69, 0.13, 0.28], [0.04, 0.045, 0.04])
        this._box(record, 'turntable-power-indicator', [0.34, 0.12, 0.30], [0.027, 0.017, 0.027], m.warmLamp)
        this._recordAnchor = this._group('record-world-anchor', record, [-0.28, 0.34, 0.035])
        for(const x of [-3.43, -2.37])
        {
            this._box(furniture, 'alcove-speaker-cabinet-' + x, [x, 1.60, 1.45], [0.43, 0.63, 0.27], m.wood)
            this._box(furniture, 'alcove-speaker-baffle-' + x, [x, 1.60, 1.60], [0.37, 0.56, 0.025], m.charcoal)
            this._mesh(furniture, 'alcove-speaker-woofer-' + x, this.geometries.disc, m.deepTeal,
                [x, 1.50, 1.62], [0.132, 0.132, 1])
            this._mesh(furniture, 'alcove-speaker-woofer-cap-' + x, this.geometries.disc, m.brass,
                [x, 1.50, 1.625], [0.035, 0.035, 1])
            this._mesh(furniture, 'alcove-speaker-tweeter-' + x, this.geometries.disc, m.steel,
                [x, 1.79, 1.62], [0.047, 0.047, 1])
        }
    }

    _roundedOutline(parent, name, width, height, radius, thickness, material, position)
    {
        const x = width / 2
        const y = height / 2
        const path = new THREE.CurvePath()
        const point = (a, b) => new THREE.Vector3(a, b, 0)
        const line = (a, b, c, d) => path.add(new THREE.LineCurve3(point(a, b), point(c, d)))
        const corner = (a, b, c, d, e, f) => path.add(new THREE.QuadraticBezierCurve3(point(a, b), point(c, d), point(e, f)))
        line(-x + radius, -y, x - radius, -y)
        corner(x - radius, -y, x, -y, x, -y + radius)
        line(x, -y + radius, x, y - radius)
        corner(x, y - radius, x, y, x - radius, y)
        line(x - radius, y, -x + radius, y)
        corner(-x + radius, y, -x, y, -x, y - radius)
        line(-x, y - radius, -x, -y + radius)
        corner(-x, -y + radius, -x, -y, -x + radius, -y)
        const geometry = new THREE.TubeGeometry(path, 96, thickness, 6, true)
        geometry.name = name
        return this._mesh(parent, name, geometry, material, position)
    }

    _setSigns()
    {
        const group = this._group('neon-shop-sign-interaction')
        this.hitTargets.sign = group
        const m = this.materials
        this._box(group, 'after-rain-sign-dark-backing', [-0.05, 4.43, 2.245], [6.69, 1.15, 0.15], m.deepTeal)
        this._roundedOutline(group, 'main-mint-neon-frame', 6.44, 0.95, 0.12, 0.018, m.mintNeon, [-0.05, 4.43, 2.347])
        const halo = this._roundedOutline(group, 'main-sign-soft-mint-halo', 6.44, 0.95, 0.12, 0.065, m.mintHalo, [-0.05, 4.43, 2.333])
        halo.castShadow = false
        this._signHalos.push(halo)
        this._texturedLabel(group, 'integrated-after-rain-neon-lettering', [-0.05, 4.43, 2.356], [6.16, 0.85], (context, width, height) =>
        {
            context.clearRect(0, 0, width, height)
            context.textAlign = 'center'
            context.fillStyle = '#f0b294'
            context.font = '700 267px sans-serif'
            context.fillText('AFTER RAIN', width / 2, 323)
            context.fillStyle = '#e6ddbb'
            context.font = '54px sans-serif'
            context.fillText('R E C O R D S   /   L I S T E N I N G  R O O M', width / 2, 438)
        }, { width: 2048, height: 512, transparent: true, neon: 1.05 })
        for(const x of [-2.95, 2.85])
            for(const y of [4.01, 4.85])
                this._mesh(group, 'main-sign-brass-fixing', this.geometries.sphere, m.brass, [x, y, 2.351], [0.022, 0.022, 0.015])
        this._rod(group, 'round-sign-wall-arm', [3.51, 4.37, 2.17], [4.10, 4.37, 2.71], 0.032)
        this._rod(group, 'round-sign-bracket-diagonal', [3.53, 4.03, 2.17], [4.02, 4.37, 2.64], 0.02)
        this._rod(group, 'round-sign-left-hanger', [3.91, 4.37, 2.70], [3.91, 4.12, 2.70], 0.014)
        this._rod(group, 'round-sign-right-hanger', [4.23, 4.37, 2.70], [4.23, 4.12, 2.70], 0.014)
        const hanging = this._group('hanging-round-record-sign', group, [4.07, 3.72, 2.70])
        this._mesh(hanging, 'round-sign-thick-brass-edge', this.geometries.cylinder, m.brass, [0, 0, 0], [0.48, 0.1, 0.48], [Math.PI / 2, 0, 0])
        this._mesh(hanging, 'round-sign-petrol-enamel-face', this.geometries.disc, m.deepTeal, [0, 0, 0.057], [0.451, 0.451, 1])
        this._mesh(hanging, 'round-sign-neon-ring', this.geometries.ring, m.coralNeon, [0, 0, 0.065], [0.414, 0.414, 1.4])
        const roundHalo = this._mesh(hanging, 'round-sign-soft-coral-halo', this.geometries.ring, m.coralHalo, [0, 0, 0.063], [0.414, 0.414, 5.5])
        roundHalo.castShadow = false
        this._signHalos.push(roundHalo)
        this._texturedLabel(hanging, 'round-sign-record-print', [0, 0, 0.075], [0.7, 0.7], (context, width, height) =>
        {
            context.clearRect(0, 0, width, height)
            context.strokeStyle = '#e7d4ac'
            context.lineWidth = 5
            for(const radius of [83, 98, 113])
            {
                context.beginPath()
                context.arc(width / 2, height * 0.44, radius, 0, TAU)
                context.stroke()
            }
            context.fillStyle = '#d68c76'
            context.beginPath()
            context.arc(width / 2, height * 0.44, 51, 0, TAU)
            context.fill()
            context.fillStyle = '#e7d4ac'
            context.textAlign = 'center'
            context.font = 'bold 33px sans-serif'
            context.fillText('33  /  45', width / 2, height * 0.84)
        }, { width: 512, height: 512, transparent: true, neon: 0.6 })
        this._signAnchor = this._group('sign-world-anchor', group, [-0.05, 4.47, 2.4])
    }

    _setRoofDetails()
    {
        const group = this._group('roof-drainage-and-small-plumbing')
        const m = this.materials
        for(let index = 0; index < 11; index++)
            this._box(group, 'roof-standing-seam-' + index, [-3.22 + index * 0.63, 5.695, -0.1], [0.025, 0.025, 3.77], m.clay)
        this._box(group, 'small-rooftop-service-hatch', [0.72, 5.78, -1.03], [1.26, 0.2, 0.88], m.teal)
        this._box(group, 'service-hatch-metal-cap', [0.72, 5.9, -1.03], [1.36, 0.055, 0.97], m.steel)
        this._rod(group, 'small-rooftop-vent-pipe', [2.49, 5.68, -1.17], [2.49, 6.15, -1.17], 0.075, m.teal)
        this._mesh(group, 'vent-pipe-rain-cap', this.geometries.cylinder, m.brass, [2.49, 6.19, -1.17], [0.14, 0.055, 0.14])
        this._box(group, 'roof-front-gutter', [-0.05, 5.39, 2.42], [8.03, 0.12, 0.12], m.teal)
        this._rod(group, 'gutter-left-return', [-4.0, 5.39, 2.42], [-4.0, 5.39, 0.97], 0.056, m.teal)
        this._rod(group, 'gutter-to-downpipe', [-4.0, 5.39, 0.97], [-3.95, 5.24, 0.97], 0.06, m.teal)
    }

    _batch(parent)
    {
        // Sibling batching preserves animation and recursive interaction groups.
        for(const child of parent.children.slice())
            if(child.isGroup) this._batch(child)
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
            if(meshes.length < 3) continue
            const first = meshes[0]
            const batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
            batch.name = parent.name + '-' + first.material.name + '-instances'
            batch.castShadow = first.castShadow
            batch.receiveShadow = first.receiveShadow
            meshes.forEach((mesh, index) =>
            {
                mesh.updateMatrix()
                batch.setMatrixAt(index, mesh.matrix)
                parent.remove(mesh)
            })
            batch.instanceMatrix.needsUpdate = true
            parent.add(batch)
        }
    }

    setPlaying(playing)
    {
        this.playing = Boolean(playing)
    }

    setSign(enabled)
    {
        this.signOn = Boolean(enabled)
        for(const entry of this._signEmissions)
            entry.material.emissiveIntensity = this.signOn ? entry.strength : 0
        for(const halo of this._signHalos) halo.visible = this.signOn
    }

    update(deltaSeconds = 0, reducedMotion = false)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.1)) : 0
        const target = this.playing ? 1 : 0
        if(reducedMotion) this._armProgress = target
        else this._armProgress += (target - this._armProgress) * (1 - Math.exp(-6.5 * delta))
        const progress = ease(this._armProgress)
        this._tonearm.rotation.y = THREE.MathUtils.lerp(-0.08, -0.865, progress)
        this._tonearm.position.y = 0.184 + (1 - progress) * 0.084 + Math.sin(progress * Math.PI) * 0.055
        if(this.playing && !reducedMotion)
            this._vinyl.rotation.y = (this._vinyl.rotation.y + delta * TAU * 33.333 / 60) % TAU
        this.group.updateWorldMatrix(true, true)
        this._recordAnchor.getWorldPosition(this.anchors.record)
        this._signAnchor.getWorldPosition(this.anchors.sign)
    }
}
