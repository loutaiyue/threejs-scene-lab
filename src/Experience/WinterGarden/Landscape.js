import * as THREE from 'three'

function randomSource(seed)
{
    return () =>
    {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 4294967296
    }
}

function painted(color, props = {})
{
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: 0.9, ...props })
}

function roundedRect(width, depth, radius)
{
    const x = width / 2, y = depth / 2
    const shape = new THREE.Shape()
    shape.moveTo(-x + radius, -y)
    shape.lineTo(x - radius, -y)
    shape.quadraticCurveTo(x, -y, x, -y + radius)
    shape.lineTo(x, y - radius)
    shape.quadraticCurveTo(x, y, x - radius, y)
    shape.lineTo(-x + radius, y)
    shape.quadraticCurveTo(-x, y, -x, y - radius)
    shape.lineTo(-x, -y + radius)
    shape.quadraticCurveTo(-x, -y, -x + radius, -y)
    return shape
}

function instance(group, geometry, material, transforms, name, shadows = true)
{
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
    mesh.name = name
    const dummy = new THREE.Object3D()
    transforms.forEach(({ position, scale, rotation = [0, 0, 0] }, index) =>
    {
        dummy.position.set(...position)
        dummy.scale.set(...scale)
        dummy.rotation.set(...rotation)
        dummy.updateMatrix()
        mesh.setMatrixAt(index, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
}

function glow(group, x, y, z, width, depth, color, opacity)
{
    const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { tint: { value: new THREE.Color(color).convertSRGBToLinear() }, opacity: { value: opacity } },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 tint;
            uniform float opacity;
            varying vec2 vUv;
            void main() {
                float fade = 1.0 - smoothstep(0.02, 0.5, length(vUv - 0.5));
                gl_FragColor = vec4(tint, fade * fade * opacity);
                #include <encodings_fragment>
            }
        `
    })
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material)
    patch.position.set(x, y, z)
    patch.rotation.x = -Math.PI / 2
    group.add(patch)
    return patch
}

export default class Landscape
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'snowy-grove'
        this.random = randomSource(510052)
        this.snow = painted('#adcadb')
        this.softSnow = painted('#c1d9e4')
        this.stone = painted('#617580')
        this.setBase()
        this.setTrees()
        this.setPath()
    }

    setBase()
    {
        const shape = roundedRect(13.15, 10.35, 1.13)
        const layer = (name, y, depth, bevel, material) =>
        {
            const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
                depth, bevelEnabled: true, bevelSegments: 3,
                bevelSize: bevel, bevelThickness: bevel, curveSegments: 8
            }), material)
            mesh.name = name
            mesh.rotation.x = -Math.PI / 2
            mesh.position.set(0, y, 0.36)
            mesh.receiveShadow = true
            this.group.add(mesh)
        }
        layer('slate-footing', -0.94, 0.12, 0.07, painted('#1b3143'))
        layer('frozen-earth', -0.83, 0.54, 0.12, painted('#465f72'))
        layer('snow-blanket', -0.22, 0.094, 0.126, this.snow)
        glow(this.group, 0, -1.05, 0.36, 24, 19, '#080f1c', 0.64)

        const drifts = [
            [-5.75, 2.7, 0.74, 0.13, 1.17], [-4.68, 4.58, 1.22, 0.12, 0.45],
            [4.73, 3.02, 1.26, 0.15, 0.68], [5.62, 0.76, 0.67, 0.19, 1.32],
            [-4.48, -2.77, 1.01, 0.16, 0.82], [3.25, -3.68, 1.42, 0.13, 0.58],
            [-1.37, 5.07, 0.59, 0.07, 0.29], [2.02, 5.07, 1.27, 0.09, 0.29],
            [4.4, -0.81, 0.72, 0.14, 1.03], [-4.78, 0.23, 0.53, 0.08, 0.92]
        ]
        instance(this.group, new THREE.SphereGeometry(1, 16, 8), this.softSnow, drifts.map(([x, z, w, h, d]) => ({
            position: [x, -0.04, z], scale: [w, h, d], rotation: [0, this.random() - 0.5, 0]
        })), 'wind-shaped-drifts', false)
    }

    setTrees()
    {
        const sites = [
            [-5.03, -2.89, 3.21], [-3.93, -3.96, 2.39], [-5.58, -1.94, 1.44],
            [4.73, -2.7, 4.11], [5.67, -1.31, 2.68], [4.96, -3.83, 2.54],
            [5.47, 2.43, 1.7], [-5.24, 3.23, 1.13], [2.92, -4.27, 2.07]
        ]
        const trunks = [], boughs = [], snow = []
        for(const [x, z, h] of sites)
        {
            trunks.push({ position: [x, h * 0.24, z], scale: [h * 0.043, h * 0.51, h * 0.043] })
            for(let tier = 0; tier < 4; tier++)
            {
                const width = h * (0.251 - tier * 0.043)
                const height = h * (0.43 - tier * 0.036)
                const y = h * (0.38 + tier * 0.148)
                const rotation = [0, this.random() * Math.PI * 2, (this.random() - 0.5) * 0.12]
                boughs.push({ position: [x, y, z], scale: [width, height, width * 0.94], rotation })
                snow.push({ position: [x - 0.01, y + height * 0.083, z], scale: [width * 0.88, height * 0.93, width * 0.85], rotation })
            }
        }
        instance(this.group, new THREE.CylinderGeometry(0.68, 1, 1, 7), painted('#645554'), trunks, 'pine-trunks')
        const needles = new THREE.CylinderGeometry(0.04, 1, 1, 9, 1)
        const bough = instance(this.group, needles, painted('#ffffff'), boughs, 'pine-boughs')
        const color = new THREE.Color()
        boughs.forEach((_, index) => bough.setColorAt(index, color.set(['#264443', '#365b55', '#427367', '#5d8278'][index % 4]).convertSRGBToLinear()))
        instance(this.group, needles, this.softSnow, snow, 'snow-on-pines')
    }

    setPath()
    {
        const pavers = [], rims = [], pebbles = [], snow = []
        const path = [[0, 3.45, 1.64], [0.06, 3.94, 1.5], [0.18, 4.45, 1.44], [0.38, 4.98, 1.34]]
        for(const [x, z, width] of path)
        {
            const rotation = [0, (this.random() - 0.5) * 0.2, 0]
            pavers.push({ position: [x, 0.025, z], scale: [width, 0.13, 0.42], rotation })
            rims.push({ position: [x - width * 0.33, 0.09, z + 0.05], scale: [width * 0.15, 0.043, 0.155], rotation })
        }
        for(let index = 0; index < 32; index++)
        {
            const side = index % 2 === 0 ? -1 : 1
            const x = side * (0.94 + this.random() * 0.74) + 0.16
            const z = 3.47 + this.random() * 1.62
            const size = 0.038 + this.random() * 0.105
            pebbles.push({ position: [x, 0.015, z], scale: [size, size * 0.62, size * 0.86] })
            snow.push({ position: [x, size * 0.33, z], scale: [size * 0.91, size * 0.4, size * 0.81] })
        }
        const rock = new THREE.DodecahedronGeometry(1)
        instance(this.group, new THREE.BoxGeometry(1, 1, 1), this.stone, pavers, 'stone-walkway')
        instance(this.group, rock, this.stone, pebbles, 'path-gravel', false)
        instance(this.group, rock, this.softSnow, [...rims, ...snow], 'snow-on-walkway', false)
        this.setLanterns([[-1.53, 3.94], [1.64, 4.36]])
    }

    setLanterns(sites)
    {
        const iron = painted('#384c52', { metalness: 0.25 })
        const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffce86').convertSRGBToLinear() })
        const jar = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ecb067').convertSRGBToLinear(), transparent: true, opacity: 0.34, depthWrite: false })
        const box = new THREE.BoxGeometry(1, 1, 1)
        const lid = new THREE.CylinderGeometry(0.07, 0.18, 0.13, 4)
        for(const [x, z] of sites)
        {
            const add = (geometry, material, y, sx = 1, sy = 1, sz = 1) =>
            {
                const mesh = new THREE.Mesh(geometry, material)
                mesh.position.set(x, y, z)
                mesh.scale.set(sx, sy, sz)
                this.group.add(mesh)
                return mesh
            }
            add(box, this.stone, 0.1, 0.39, 0.23, 0.39)
            add(box, iron, 0.24, 0.27, 0.08, 0.27)
            add(box, jar, 0.38, 0.21, 0.28, 0.21)
            add(box, flame, 0.38, 0.09, 0.2, 0.09)
            add(lid, iron, 0.56).rotation.y = Math.PI / 4
            add(box, this.softSnow, 0.63, 0.105, 0.035, 0.1)
            for(const dx of [-0.1, 0.1])
                for(const dz of [-0.1, 0.1])
                {
                    const post = add(box, iron, 0.38, 0.023, 0.24, 0.023)
                    post.position.x += dx
                    post.position.z += dz
                }
            glow(this.group, x, 0.01, z, 1.9, 1.7, '#ffd08a', 0.36)
        }
    }
}
