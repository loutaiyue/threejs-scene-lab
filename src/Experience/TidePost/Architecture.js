import * as THREE from 'three'

const TAU = Math.PI * 2
const linear = (color) => new THREE.Color(color).convertSRGBToLinear()
const smooth = (value) =>
{
    const t = THREE.MathUtils.clamp(value, 0, 1)
    return t * t * (3 - 2 * t)
}

/**
 * Scene 004 / TIDE POST. Front faces +Z; the pier's deck is at Y = 0.9.
 * The caller owns lighting, the clock, raycasting and traversal-based disposal.
 * Everything below belongs to this instance, including its canvas textures.
 */
export default class Architecture
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'tide-post-architecture'
        this.anchors = { mail: new THREE.Vector3() }
        this.hitTargets = { mail: new THREE.Group() }
        this.hitTargets.mail.name = 'tide-post-mail-interaction'
        this.hitTargets.mail.position.set(-3.1, 1.93, 2.2)
        this.group.add(this.hitTargets.mail)
        this.sending = false
        this.delivered = false
        this.sentCount = 0
        this._mailTime = 0
        this._idleTime = 0
        this._geometries = new Map()
        this._setMaterials()
        this._building = this._group('cream-clapboard-post-office')
        this._setShell()
        this._setRoof()
        this._setWindows()
        this._setPorch()
        this._setCounter()
        this._setSigns()
        this._setMailbox()
        this._batch(this._building)
        this._batch(this._mailStatic)
        this.update(0, true)
    }

    _setMaterials()
    {
        const standard = (name, color, roughness = 0.82, metalness = 0) =>
        {
            const material = new THREE.MeshStandardMaterial({ color: linear(color), roughness, metalness })
            material.name = 'tide-post-' + name
            return material
        }
        this.materials = {
            cream: standard('cream-painted-timber', 0xe9dfc5),
            creamShade: standard('clapboard-shadow', 0xd7cfb6),
            navy: standard('petrol-teal-joinery', 0x234a57, 0.64),
            mint: standard('muted-mint-panels', 0x8fae9f),
            coral: standard('soft-terracotta', 0xc87766),
            coralLight: standard('sunwashed-roof-tiles', 0xd48b78),
            coralDark: standard('roof-tile-shadow', 0xaf6558),
            brass: standard('salt-aged-brass', 0xb6a077, 0.5, 0.58),
            paper: standard('envelope-ivory', 0xf3e9cd),
            red: standard('pillarbox-and-airmail-red', 0xb95650, 0.63),
            blue: standard('airmail-blue', 0x527787),
            wood: standard('honey-oak-counter', 0xb18d66),
            recess: standard('deep-mail-slot', 0x152d34),
            warm: standard('warm-interior-backing', 0xc6a66e),
            glow: standard('warm-window-lamp', 0xf0d6a3, 0.6)
        }
        this.materials.paper.side = THREE.DoubleSide
        this.materials.warm.emissive.copy(linear(0xffc58b))
        this.materials.warm.emissiveIntensity = 0.32
        this.materials.glow.emissive.copy(linear(0xffd19b))
        this.materials.glow.emissiveIntensity = 0.7
    }

    _geometry(name)
    {
        if(!this._geometries.has(name))
        {
            let geometry
            if(name === 'box') geometry = new THREE.BoxGeometry(1, 1, 1)
            if(name === 'plane') geometry = new THREE.PlaneGeometry(1, 1)
            if(name === 'cylinder') geometry = new THREE.CylinderGeometry(1, 1, 1, 24)
            if(name === 'rod') geometry = new THREE.CylinderGeometry(1, 1, 1, 8)
            if(name === 'sphere') geometry = new THREE.SphereGeometry(1, 12, 8)
            if(name === 'ring') geometry = new THREE.TorusGeometry(1, 0.07, 5, 32)
            geometry.name = 'tide-post-shared-' + name
            this._geometries.set(name, geometry)
        }
        return this._geometries.get(name)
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
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
    }

    _box(parent, name, position, scale, material, rotation = [0, 0, 0])
    {
        return this._mesh(parent, name, this._geometry('box'), material, position, scale, rotation)
    }

    _rod(parent, name, start, end, radius, material = this.materials.brass)
    {
        const a = new THREE.Vector3(...start)
        const b = new THREE.Vector3(...end)
        const direction = b.clone().sub(a)
        const mesh = this._mesh(parent, name, this._geometry('rod'), material,
            a.clone().add(b).multiplyScalar(0.5).toArray(), [radius, direction.length(), radius])
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
        return mesh
    }

    _setShell()
    {
        const p = this._building
        const m = this.materials
        this._box(p, 'raised-painted-floor-edge', [0.1, 0.997, -0.48], [5.58, 0.094, 4.65], m.creamShade)
        this._box(p, 'front-threshold', [0.1, 1.06, 1.52], [5.55, 0.13, 0.34], m.cream)
        this._box(p, 'one-low-entry-step', [-1.58, 0.957, 1.88], [1.64, 0.114, 0.5], m.wood)
        this._box(p, 'back-wall-backing', [0.1, 2.6, -2.34], [5.4, 3.2, 0.15], m.creamShade)
        this._box(p, 'east-wall-backing', [2.74, 2.6, -0.76], [0.12, 3.2, 3.3], m.creamShade)
        for(let row = 0; row < 19; row++)
        {
            const y = 1.11 + row * 0.169
            this._box(p, 'back-lapped-timber-' + row, [0.1, y, -2.43], [5.4, 0.154, 0.065], row % 5 === 0 ? m.creamShade : m.cream)
            this._box(p, 'east-lapped-timber-' + row, [2.82, y, -0.76], [0.065, 0.154, 3.3], m.cream)
            if(y < 1.65 || y > 3.42)
                this._box(p, 'west-full-clapboard-' + row, [-2.63, y, -0.76], [0.13, 0.154, 3.3], m.cream)
            else
            {
                this._box(p, 'west-back-clapboard-' + row, [-2.63, y, -2.075], [0.13, 0.154, 0.67], m.cream)
                this._box(p, 'west-front-clapboard-' + row, [-2.63, y, 0.44], [0.13, 0.154, 0.92], m.cream)
            }
            if(y > 3.5)
                this._box(p, 'front-upper-clapboard-' + row, [0.1, y, 0.9], [5.4, 0.154, 0.15], m.cream)
            else if(y < 1.65)
                this._box(p, 'front-counter-apron-' + row, [1.06, y, 0.9], [3.45, 0.154, 0.15], m.cream)
        }
        for(const x of [-2.53, 2.73])
        {
            this._box(p, 'front-cream-corner-post', [x, 2.62, 0.98], [0.21, 3.25, 0.23], m.cream)
            this._box(p, 'back-cream-corner-post', [x, 2.62, -2.4], [0.21, 3.25, 0.2], m.cream)
        }
        this._box(p, 'door-hatch-separating-pier', [-0.66, 2.48, 0.91], [0.44, 2.95, 0.17], m.cream)
        this._box(p, 'front-painted-skirt', [0.1, 1.18, 1.005], [5.45, 0.18, 0.085], m.mint)
        this._box(p, 'west-painted-skirt', [-2.715, 1.18, -0.77], [0.085, 0.18, 3.38], m.mint)
        this._box(p, 'east-painted-skirt', [2.88, 1.18, -0.77], [0.085, 0.18, 3.38], m.mint)
        const triangle = new THREE.Shape()
        triangle.moveTo(-2.7, 0)
        triangle.lineTo(2.7, 0)
        triangle.lineTo(0, 1.8)
        triangle.closePath()
        const gable = new THREE.ShapeGeometry(triangle)
        gable.name = 'tide-post-gable-triangle'
        for(const z of [0.96, -2.44])
        {
            const mesh = this._mesh(p, 'cream-gable-wall', gable, m.creamShade, [0.1, 4.2, z])
            if(z < 0) mesh.rotation.y = Math.PI
        }
        for(let row = 0; row < 10; row++)
        {
            const height = row * 0.17 + 0.07
            const width = 5.4 * (1 - (height + 0.075) / 1.8)
            this._box(p, 'front-gable-clapboard', [0.1, 4.2 + height, 0.99], [width, 0.147, 0.07], m.cream)
        }
    }

    _setRoof()
    {
        const p = this._building
        const m = this.materials
        const angle = Math.atan2(1.88, 3.02)
        const length = Math.hypot(3.02, 1.88)
        for(const side of [-1, 1])
        {
            const centerX = 0.1 + side * 1.51
            this._box(p, 'terracotta-pitched-roof', [centerX, 5.06, -0.43], [length, 0.13, 4.52], m.coralDark, [0, 0, -side * angle])
            for(let row = 0; row < 6; row++)
                for(let column = 0; column < 10; column++)
                {
                    const along = (row + 0.5) / 6
                    const x = 0.1 + side * along * 3.02
                    const y = 6 - along * 1.88 + 0.085
                    const z = -2.43 + column * 0.448 + (row % 2 ? 0.025 : 0)
                    this._box(p, 'individual-overlapped-clay-tile', [x, y, z], [length / 6 + 0.024, 0.055, 0.43],
                        (row + column) % 4 === 0 ? m.coralLight : m.coral, [0, 0, -side * angle])
                }
            for(const z of [-2.725, 1.875])
                this._box(p, 'cream-gabled-bargeboard', [centerX, 5.035, z], [length + 0.12, 0.18, 0.105], m.cream, [0, 0, -side * angle])
            this._box(p, 'teal-eave-and-gutter', [0.1 + side * 3.055, 4.08, -0.43], [0.12, 0.17, 4.66], m.navy)
        }
        for(let index = 0; index < 13; index++)
            this._mesh(p, 'rounded-terracotta-ridge-cap', this._geometry('cylinder'), m.coralLight,
                [0.1, 6.085, -2.52 + index * 0.36], [0.115, 0.347, 0.115], [Math.PI / 2, 0, 0])
        this._rod(p, 'west-copper-downpipe', [-2.97, 4.02, -2.26], [-2.97, 1.15, -2.26], 0.048)
        this._rod(p, 'west-downpipe-shoe', [-2.97, 1.15, -2.26], [-3.1, 1.02, -2.26], 0.048)
        for(const y of [1.55, 3.4])
            this._box(p, 'downpipe-cream-saddle', [-2.91, y, -2.26], [0.17, 0.055, 0.16], m.cream)
        this._mesh(p, 'round-attic-teal-rim', this._geometry('cylinder'), m.navy, [0.1, 5.24, 1.074], [0.31, 0.095, 0.31], [Math.PI / 2, 0, 0])
        this._mesh(p, 'round-attic-warm-pane', this._geometry('cylinder'), m.warm, [0.1, 5.24, 1.13], [0.245, 0.025, 0.245], [Math.PI / 2, 0, 0])
        this._mesh(p, 'round-attic-brass-bead', this._geometry('ring'), m.brass, [0.1, 5.24, 1.152], [0.255, 0.255, 0.32])
        this._box(p, 'round-attic-vertical-mullion', [0.1, 5.24, 1.154], [0.03, 0.47, 0.035], m.cream)
        this._box(p, 'round-attic-horizontal-mullion', [0.1, 5.24, 1.154], [0.47, 0.03, 0.035], m.cream)
    }

    _window(parent, name, position, width, height, rotationY = 0)
    {
        const m = this.materials
        const p = this._group(name, parent, position)
        p.rotation.y = rotationY
        this._box(p, 'warm-window-pigeonhole-backing', [0, 0, -0.12], [width, height, 0.075], m.warm)
        for(const side of [-1, 1])
        {
            this._box(p, 'window-teal-upright', [side * (width / 2 + 0.045), 0, 0.025], [0.115, height + 0.2, 0.18], m.navy)
            this._box(p, 'window-teal-crosspiece', [0, side * (height / 2 + 0.045), 0.025], [width + 0.2, 0.115, 0.18], m.navy)
        }
        this._box(p, 'window-center-mullion', [0, 0, 0.045], [0.065, height, 0.15], m.navy)
        this._box(p, 'window-transom', [0, 0.15, 0.045], [width, 0.06, 0.15], m.navy)
        this._box(p, 'cream-window-sill', [0, -height / 2 - 0.11, 0.07], [width + 0.39, 0.12, 0.36], m.cream)
        for(let column = 0; column < 4; column++)
            for(let row = 0; row < 3; row++)
            {
                const x = (column - 1.5) * width / 4
                const y = (row - 1) * height / 3
                this._box(p, 'window-sorting-shelf', [x, y - height / 6 + 0.03, -0.035], [width / 4 - 0.025, 0.035, 0.12], m.wood)
                if((row + column) % 3 !== 0)
                {
                    const envelope = this._box(p, 'window-small-waiting-envelope', [x, y - 0.045, -0.025], [width / 5.4, height / 7.2, 0.018],
                        (column + row) % 2 ? m.paper : m.mint, [0, 0, (column % 2 ? 1 : -1) * 0.12])
                    envelope.castShadow = false
                }
            }
        this._box(p, 'window-soft-reflection', [-width * 0.29, height * 0.24, 0.131], [0.025, height * 0.36, 0.009], m.paper, [0, 0, -0.38])
        this._box(p, 'window-short-reflection', [-width * 0.2, height * 0.29, 0.131], [0.014, height * 0.23, 0.009], m.paper, [0, 0, -0.38])
        return p
    }

    _setWindows()
    {
        const p = this._building
        const m = this.materials
        this._window(p, 'west-facing-mail-sorting-window', [-2.73, 2.56, -0.94], 1.75, 1.61, -Math.PI / 2)
        this._window(p, 'small-east-facing-window', [3.0, 2.75, -0.8], 1.2, 1.31, Math.PI / 2)
        const door = this._group('sea-green-post-office-door', p, [-1.6, 2.24, 1.005])
        this._box(door, 'door-teal-frame', [0, 0, 0], [1.32, 2.5, 0.14], m.navy)
        this._box(door, 'door-mint-recessed-panel', [0, -0.72, 0.079], [1.05, 0.76, 0.025], m.mint)
        this._box(door, 'door-warm-upper-glass', [0, 0.47, 0.08], [1.04, 1.36, 0.03], m.warm)
        this._box(door, 'door-window-crosspiece', [0, 0.45, 0.11], [1.07, 0.05, 0.06], m.navy)
        this._box(door, 'door-window-center-bar', [0, 0.47, 0.11], [0.05, 1.38, 0.06], m.navy)
        this._box(door, 'door-lower-panel-bead', [0, -0.25, 0.1], [1.1, 0.085, 0.06], m.cream)
        this._box(door, 'door-letter-slot', [0, -0.52, 0.111], [0.41, 0.075, 0.025], m.brass)
        this._rod(door, 'door-brass-pull', [0.43, -0.15, 0.165], [0.43, 0.08, 0.165], 0.028)
        this._box(door, 'door-small-brass-kickplate', [0, -1.1, 0.11], [1.06, 0.11, 0.02], m.brass)
        for(const x of [-2.34, -0.86])
            this._box(p, 'cream-door-architrave', [x, 2.27, 1.04], [0.12, 2.65, 0.16], m.cream)
        this._box(p, 'cream-door-lintel', [-1.6, 3.59, 1.04], [1.61, 0.13, 0.17], m.cream)
    }

    _setPorch()
    {
        const p = this._building
        const m = this.materials
        for(const x of [-2.43, 2.63])
        {
            this._box(p, 'porch-petrol-teal-column', [x, 2.6, 1.55], [0.15, 3.16, 0.15], m.navy)
            this._box(p, 'porch-cream-column-foot', [x, 1.2, 1.55], [0.23, 0.3, 0.23], m.cream)
            this._box(p, 'porch-cream-column-capital', [x, 3.96, 1.55], [0.26, 0.23, 0.25], m.cream)
            const inward = x < 0 ? 0.46 : -0.46
            this._rod(p, 'porch-teal-knee-brace', [x, 3.51, 1.55], [x + inward, 4.0, 1.55], 0.048, m.navy)
        }
        this._box(p, 'porch-open-crossbeam', [0.1, 4.08, 1.55], [5.32, 0.2, 0.19], m.navy)
        this._box(p, 'porch-cream-front-fascia', [0.1, 4.2, 1.68], [5.42, 0.13, 0.14], m.cream)
        for(const x of [-2.05, 2.27])
        {
            this._rod(p, 'lantern-wall-arm', [x, 3.6, 1.05], [x, 3.6, 1.33], 0.026)
            this._mesh(p, 'brass-porch-lantern-canopy', this._geometry('cylinder'), m.brass, [x, 3.48, 1.32], [0.15, 0.065, 0.15])
            this._mesh(p, 'warm-porch-lantern-pane', this._geometry('cylinder'), m.glow, [x, 3.32, 1.32], [0.085, 0.25, 0.085])
            this._mesh(p, 'brass-porch-lantern-bottom', this._geometry('cylinder'), m.brass, [x, 3.18, 1.32], [0.11, 0.05, 0.11])
            for(const offset of [-0.075, 0.075])
                this._rod(p, 'lantern-thin-corner', [x + offset, 3.19, 1.37], [x + offset, 3.45, 1.37], 0.009)
        }
        for(const x of [-0.36, 2.46])
        {
            this._box(p, 'airmail-border-cream-backing', [x, 2.61, 1.01], [0.105, 1.72, 0.095], m.cream)
            for(let row = 0; row < 8; row++)
                this._box(p, 'airmail-diagonal-painted-stripe', [x, 1.88 + row * 0.207, 1.065], [0.11, 0.075, 0.014],
                    row % 2 ? m.blue : m.red, [0, 0, -0.5])
        }
    }

    _setCounter()
    {
        const p = this._building
        const m = this.materials
        this._box(p, 'open-hatch-warm-recess', [1.05, 2.61, 0.27], [2.68, 1.72, 0.1], m.warm)
        this._box(p, 'open-hatch-upper-frame', [1.05, 3.48, 0.97], [2.88, 0.12, 0.19], m.navy)
        this._box(p, 'counter-teal-front', [1.05, 1.53, 0.92], [2.69, 0.87, 0.58], m.navy)
        this._box(p, 'counter-mint-recessed-front-panel', [1.05, 1.54, 1.22], [2.32, 0.54, 0.025], m.mint)
        this._box(p, 'honey-oak-countertop', [1.05, 2.015, 0.96], [2.99, 0.13, 0.92], m.wood)
        this._box(p, 'counter-brass-front-edge', [1.05, 2.035, 1.428], [2.96, 0.035, 0.025], m.brass)
        for(let row = 0; row < 3; row++)
        {
            const y = 2.3 + row * 0.35
            this._box(p, 'pigeonhole-horizontal-sorting-shelf', [1.05, y - 0.145, 0.53], [2.56, 0.038, 0.41], m.wood)
            for(let column = 0; column < 7; column++)
            {
                const x = -0.22 + (column + 0.5) * 2.54 / 7
                this._box(p, 'pigeonhole-vertical-divider', [x - 0.175, y + 0.013, 0.5], [0.025, 0.33, 0.35], m.wood)
                if((row * 7 + column) % 5 !== 2)
                {
                    const tilt = ((row + column) % 3 - 1) * 0.1
                    this._box(p, 'individual-sorted-letter', [x, y - 0.023, 0.719], [0.255, 0.155, 0.017],
                        (row + column) % 4 === 0 ? m.mint : m.paper, [0, 0, tilt])
                    this._box(p, 'tiny-letter-postage-stamp', [x + 0.077, y + 0.014, 0.731], [0.043, 0.043, 0.01],
                        column % 2 ? m.blue : m.red, [0, 0, tilt])
                }
            }
        }
        for(let index = 0; index < 5; index++)
            this._box(p, 'bundle-of-unposted-envelopes', [0.27 + (index % 2) * 0.016, 2.101 + index * 0.025, 1.04], [0.57, 0.022, 0.35],
                index % 2 ? m.cream : m.paper, [0, 0.07, 0])
        this._box(p, 'bundled-letter-string', [0.27, 2.222, 1.04], [0.025, 0.008, 0.35], m.brass, [0, 0.07, 0])
        this._box(p, 'stamp-ink-pad-case', [1.88, 2.102, 1.04], [0.39, 0.043, 0.28], m.navy)
        this._box(p, 'coral-stamp-ink-pad', [1.88, 2.127, 1.04], [0.3, 0.012, 0.2], m.coralDark)
        this._mesh(p, 'round-stamp-brass-base', this._geometry('cylinder'), m.brass, [1.41, 2.117, 1.0], [0.12, 0.065, 0.12])
        this._mesh(p, 'round-stamp-oak-handle', this._geometry('cylinder'), m.wood, [1.41, 2.23, 1.0], [0.048, 0.18, 0.048])
        this._mesh(p, 'round-stamp-handle-knob', this._geometry('sphere'), m.navy, [1.41, 2.34, 1.0], [0.09, 0.065, 0.07])
        this._box(p, 'small-counter-note-backing', [0.94, 2.24, 1.17], [0.55, 0.3, 0.04], m.brass, [-0.14, 0, 0])
        this._label(p, 'next-tide-counter-notice', [0.94, 2.24, 1.197], [0.51, 0.265], (context, width, height) =>
        {
            context.fillStyle = '#e9dfc5'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#234a57'
            context.textAlign = 'center'
            context.font = '600 43px Georgia, serif'
            context.fillText('NEXT TIDE', width / 2, 102)
            context.font = '30px sans-serif'
            context.fillText('LETTERS GO A LITTLE FURTHER', width / 2, 166)
        }, 1024, 512, [-0.14, 0, 0])
    }

    _label(parent, name, position, size, paint, width = 1024, height = 256, rotation = [0, 0, 0])
    {
        const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
        const context = canvas && canvas.getContext('2d')
        if(!context) return null
        canvas.width = width
        canvas.height = height
        paint(context, width, height)
        const texture = new THREE.CanvasTexture(canvas)
        texture.name = 'tide-post-' + name + '-canvas'
        texture.encoding = THREE.sRGBEncoding
        texture.anisotropy = 4
        if(!THREE.MathUtils.isPowerOfTwo(width) || !THREE.MathUtils.isPowerOfTwo(height))
        {
            texture.generateMipmaps = false
            texture.minFilter = THREE.LinearFilter
        }
        const material = new THREE.MeshStandardMaterial({ map: texture, color: linear(0xffffff), roughness: 0.88, side: THREE.DoubleSide })
        material.name = 'tide-post-' + name + '-print'
        const mesh = this._mesh(parent, name, this._geometry('plane'), material, position, [size[0], size[1], 1], rotation)
        mesh.castShadow = false
        return mesh
    }

    _setSigns()
    {
        const p = this._building
        const m = this.materials
        this._box(p, 'brass-edged-tide-post-fascia', [0.1, 4.29, 1.925], [4.26, 0.74, 0.115], m.brass)
        this._box(p, 'cream-enamel-tide-post-fascia', [0.1, 4.29, 1.992], [4.14, 0.63, 0.025], m.cream)
        this._label(p, 'large-tide-post-lettering', [0.1, 4.29, 2.01], [4.04, 0.59], (context, width, height) =>
        {
            context.fillStyle = '#e9dfc5'
            context.fillRect(0, 0, width, height)
            context.strokeStyle = '#234a57'
            context.lineWidth = 4
            context.strokeRect(12, 12, width - 24, height - 24)
            context.fillStyle = '#234a57'
            context.textAlign = 'center'
            context.font = '700 141px Georgia, serif'
            context.fillText('TIDE POST', width / 2, 165)
            context.font = '22px sans-serif'
            context.fillText('C O A S T A L   L E T T E R   S E R V I C E   /   N o .  0 0 4', width / 2, 214)
            for(let side = 0; side < 2; side++)
                for(let index = 0; index < 4; index++)
                {
                    context.fillStyle = index % 2 ? '#527787' : '#b95650'
                    context.save()
                    context.translate(side ? width - 37 : 37, 55 + index * 43)
                    context.rotate(-0.4)
                    context.fillRect(-9, -12, 18, 24)
                    context.restore()
                }
        })
        for(const x of [-1.94, 2.14])
            this._mesh(p, 'fascia-aged-brass-screw', this._geometry('sphere'), m.brass, [x, 4.29, 2.017], [0.028, 0.028, 0.012])
        this._box(p, 'counter-envelope-emblem', [1.05, 1.54, 1.248], [0.44, 0.25, 0.018], m.paper)
        this._rod(p, 'counter-emblem-left-fold', [0.83, 1.665, 1.266], [1.05, 1.51, 1.266], 0.009, m.brass)
        this._rod(p, 'counter-emblem-right-fold', [1.05, 1.51, 1.266], [1.27, 1.665, 1.266], 0.009, m.brass)
    }

    _setMailbox()
    {
        const p = this.hitTargets.mail
        const m = this.materials
        this._mailStatic = this._group('vintage-pillarbox-stationary-parts', p)
        const base = this._mailStatic
        this._mesh(base, 'mailbox-foot', this._geometry('cylinder'), m.navy, [0, -0.92, 0], [0.37, 0.12, 0.3])
        this._mesh(base, 'mailbox-pedestal-post', this._geometry('cylinder'), m.red, [0, -0.66, 0], [0.12, 0.46, 0.12])
        this._mesh(base, 'mailbox-brass-pedestal-collar', this._geometry('cylinder'), m.brass, [0, -0.49, 0], [0.18, 0.065, 0.18])
        const outline = new THREE.Shape()
        outline.moveTo(-0.46, -0.52)
        outline.lineTo(0.46, -0.52)
        outline.lineTo(0.46, 0.39)
        outline.absarc(0, 0.39, 0.46, 0, Math.PI, false)
        outline.lineTo(-0.46, -0.52)
        outline.closePath()
        const shell = new THREE.ExtrudeGeometry(outline, { depth: 0.65, bevelEnabled: true, bevelThickness: 0.025,
            bevelSize: 0.025, bevelSegments: 2, steps: 1, curveSegments: 12 })
        shell.name = 'tide-post-rounded-pillarbox-shell'
        this._mesh(base, 'arched-red-vintage-mailbox', shell, m.red, [0, 0, -0.325])
        this._box(base, 'mailbox-dark-insertion-slot', [0, 0.19, 0.359], [0.74, 0.14, 0.018], m.recess)
        this._box(base, 'mailbox-slot-upper-brass-rim', [0, 0.281, 0.382], [0.83, 0.032, 0.035], m.brass)
        this._box(base, 'mailbox-slot-lower-brass-rim', [0, 0.1, 0.382], [0.83, 0.032, 0.035], m.brass)
        this._box(base, 'mailbox-collection-plate', [0, -0.19, 0.362], [0.59, 0.3, 0.025], m.brass)
        this._label(base, 'mailbox-collection-lettering', [0, -0.19, 0.378], [0.54, 0.253], (context, width, height) =>
        {
            context.fillStyle = '#e9dfc5'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#234a57'
            context.textAlign = 'center'
            context.font = '700 99px Georgia, serif'
            context.fillText('POST', width / 2, 120)
            context.font = '31px sans-serif'
            context.fillText('004  /  BY THE SEA', width / 2, 186)
        }, 512, 256)
        this._mesh(base, 'small-brass-collection-lock', this._geometry('cylinder'), m.brass, [0.29, -0.34, 0.372], [0.044, 0.025, 0.044], [Math.PI / 2, 0, 0])
        this._box(base, 'mailbox-lock-keyhole', [0.29, -0.344, 0.389], [0.012, 0.029, 0.009], m.recess)
        this._slotFlap = this._group('hinged-brass-mail-slot-flap', p, [0, 0.26, 0.384])
        this._box(this._slotFlap, 'inward-opening-mail-slot-flap', [0, -0.065, 0], [0.728, 0.13, 0.014], m.brass)
        this._mesh(base, 'mailbox-flag-pivot', this._geometry('cylinder'), m.brass, [-0.509, 0.17, -0.06], [0.06, 0.045, 0.06], [0, 0, Math.PI / 2])
        this._flag = this._group('mail-delivery-flag-pivot', p, [-0.545, 0.17, -0.06])
        this._rod(this._flag, 'brass-mail-delivery-flag-pole', [0, 0, 0], [0, 0.57, 0], 0.022)
        this._box(this._flag, 'mint-mail-delivery-flag', [0, 0.48, 0.13], [0.035, 0.2, 0.27], m.mint)
        this._box(this._flag, 'brass-mail-delivery-flag-tip', [0, 0.48, 0.265], [0.043, 0.205, 0.025], m.brass)
        this._receipt = this._group('local-delivery-receipt', p, [0, -0.405, 0.397])
        this._box(this._receipt, 'delivered-mint-receipt', [0, 0, 0], [0.34, 0.2, 0.014], m.mint)
        this._rod(this._receipt, 'receipt-check-short-stroke', [-0.086, 0.01, 0.014], [-0.026, -0.046, 0.014], 0.013, m.paper)
        this._rod(this._receipt, 'receipt-check-long-stroke', [-0.026, -0.046, 0.014], [0.099, 0.06, 0.014], 0.013, m.paper)
        this._receipt.visible = false
        this._letter = this._group('animated-airmail-envelope', p)
        this._box(this._letter, 'cream-envelope-paper', [0, 0, 0], [0.62, 0.37, 0.024], m.paper)
        this._label(this._letter, 'red-blue-airmail-envelope-print', [0, 0, 0.013], [0.613, 0.363], (context, width, height) =>
        {
            context.fillStyle = '#f3e9cd'
            context.fillRect(0, 0, width, height)
            for(let edge = 0; edge < 2; edge++)
                for(let index = 0; index < 18; index++)
                {
                    context.fillStyle = index % 2 ? '#527787' : '#b95650'
                    context.save()
                    context.translate(index * 31, edge ? height - 11 : 11)
                    context.rotate(-0.52)
                    context.fillRect(-8, -13, 16, 26)
                    context.restore()
                }
            context.fillStyle = '#527787'
            context.fillRect(width - 108, 36, 69, 82)
            context.strokeStyle = '#f3e9cd'
            context.lineWidth = 3
            context.strokeRect(width - 101, 43, 55, 68)
            context.beginPath()
            context.moveTo(width - 95, 88)
            context.quadraticCurveTo(width - 79, 66, width - 53, 88)
            context.stroke()
            context.fillStyle = '#b95650'
            context.fillRect(width - 128, 46, 13, 22)
            context.fillStyle = '#234a57'
            context.font = 'italic 33px Georgia, serif'
            context.fillText('to: the sea', 57, 174)
            context.fillRect(58, 201, 221, 2)
            context.fillRect(58, 225, 172, 2)
            context.strokeStyle = '#8e8270'
            context.lineWidth = 2
            context.beginPath()
            context.arc(width - 145, 101, 37, 0, TAU)
            context.stroke()
        }, 512, 320)
        this._envelopeFlap = this._group('hinged-envelope-flap', this._letter, [0, 0.18, -0.014])
        const flapShape = new THREE.Shape()
        flapShape.moveTo(-0.3, 0)
        flapShape.lineTo(0, -0.17)
        flapShape.lineTo(0.3, 0)
        flapShape.closePath()
        const flapGeometry = new THREE.ShapeGeometry(flapShape)
        flapGeometry.name = 'tide-post-envelope-flap-triangle'
        this._mesh(this._envelopeFlap, 'paper-envelope-flap', flapGeometry, m.paper, [0, 0, 0])
        this._mailAnchor = this._group('mail-slot-world-anchor', p, [0, 0.2, 0.43])
        this._restMail(false)
    }

    /** Merge stationary repetitions without taking moving parts out of their pivots. */
    _batch(root)
    {
        root.updateWorldMatrix(true, true)
        const inverse = root.matrixWorld.clone().invert()
        const buckets = new Map()
        root.traverse((object) =>
        {
            if(!object.isMesh || object.isInstancedMesh || Array.isArray(object.material)) return
            const key = object.geometry.uuid + '/' + object.material.uuid + '/' + Number(object.castShadow) + Number(object.receiveShadow)
            if(!buckets.has(key)) buckets.set(key, [])
            buckets.get(key).push(object)
        })
        const matrix = new THREE.Matrix4()
        for(const objects of buckets.values())
        {
            if(objects.length < 2) continue
            const first = objects[0]
            const instances = new THREE.InstancedMesh(first.geometry, first.material, objects.length)
            instances.name = 'tide-post-batched-' + first.material.name
            instances.castShadow = first.castShadow
            instances.receiveShadow = first.receiveShadow
            objects.forEach((object, index) =>
            {
                matrix.multiplyMatrices(inverse, object.matrixWorld)
                instances.setMatrixAt(index, matrix)
                object.parent.remove(object)
            })
            instances.instanceMatrix.needsUpdate = true
            root.add(instances)
        }
    }

    _restMail(reducedMotion)
    {
        this._letter.visible = true
        this._letter.position.set(-0.06, 0.17 + (reducedMotion ? 0 : Math.sin(this._idleTime * 1.3) * 0.022), 1.12)
        this._letter.rotation.set(-0.1, -0.08, reducedMotion ? -0.04 : -0.04 + Math.sin(this._idleTime) * 0.018)
        this._envelopeFlap.rotation.x = -0.55
        this._slotFlap.rotation.x = 0
        this._flag.rotation.x = this.delivered ? 0 : -1.08
        this._receipt.visible = this.delivered
        this._receipt.scale.y = 1
    }

    /** Local-only presentation; repeated calls restart an envelope at the slot. */
    sendMail()
    {
        this.sending = true
        this.delivered = false
        this._mailTime = 0
        this._idleTime = 0
        this._restMail(true)
        return true
    }

    _finishMail(reducedMotion)
    {
        this.sending = false
        this.delivered = true
        this.sentCount++
        this._idleTime = 0
        this._restMail(reducedMotion)
    }

    update(deltaSeconds = 0, reducedMotion = false)
    {
        const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0
        if(this.sending && reducedMotion)
        {
            this._finishMail(true)
        }
        else if(this.sending)
        {
            this._mailTime += delta
            const progress = this._mailTime / 2.55
            if(progress >= 1)
                this._finishMail(false)
            else
            {
                const turn = smooth(progress / 0.3)
                const enter = smooth((progress - 0.3) / 0.38)
                this._letter.visible = progress < 0.7
                this._letter.position.set(-0.06 * (1 - turn), 0.19 + Math.sin(turn * Math.PI) * 0.075,
                    THREE.MathUtils.lerp(1.12, 0.67, turn) - enter * 0.69)
                this._letter.rotation.set(THREE.MathUtils.lerp(-0.1, -Math.PI / 2, turn), -0.08 * (1 - turn), -0.04 * (1 - turn))
                this._envelopeFlap.rotation.x = -0.55 * (1 - smooth(progress / 0.16))
                this._slotFlap.rotation.x = 1.32 * smooth((progress - 0.14) / 0.18) * (1 - smooth((progress - 0.69) / 0.15))
                const acknowledge = smooth((progress - 0.76) / 0.14)
                this._flag.rotation.x = THREE.MathUtils.lerp(-1.08, 0, acknowledge)
                this._receipt.visible = progress > 0.76
                this._receipt.scale.y = Math.max(0.01, acknowledge)
            }
        }
        else
        {
            this._idleTime += delta
            this._restMail(reducedMotion)
        }
        this._mailAnchor.updateWorldMatrix(true, false)
        this._mailAnchor.getWorldPosition(this.anchors.mail)
    }
}
