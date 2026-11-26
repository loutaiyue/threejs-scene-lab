import * as THREE from 'three'

export default class StarChart
{
    constructor()
    {
        this.group = new THREE.Group()
        this.group.name = 'star-chart-stand'
        this.group.position.set(-4.7, 0, -2.6)
        this.group.rotation.y = -0.65
        this.anchor = new THREE.Vector3(-4.7, 1.65, -2.6)
        const metal = new THREE.MeshStandardMaterial({ color: new THREE.Color('#c1ac7d').convertSRGBToLinear(), metalness: 0.65, roughness: 0.45 })
        const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color('#20393b').convertSRGBToLinear(), metalness: 0.35, roughness: 0.65 })
        const add = (geometry, material, position, rotation) =>
        {
            const mesh = new THREE.Mesh(geometry, material)
            mesh.position.set(...position)
            if(rotation) mesh.rotation.set(...rotation)
            mesh.castShadow = mesh.receiveShadow = true
            this.group.add(mesh)
            return mesh
        }
        add(new THREE.CylinderGeometry(0.4, 0.48, 0.16, 12), dark, [0, 0.08, 0])
        add(new THREE.CylinderGeometry(0.065, 0.1, 1.05, 8), metal, [0, 0.68, 0])
        const face = new THREE.Group()
        face.position.set(0, 1.3, 0)
        face.rotation.x = -Math.PI * 0.3
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.91, 0.08), metal)
        frame.castShadow = true
        face.add(frame)
        this.texture = this.makeTexture()
        const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.17, 0.78), new THREE.MeshBasicMaterial({ map: this.texture, color: new THREE.Color('#dae9d9').convertSRGBToLinear(), toneMapped: false }))
        chart.position.z = 0.045
        face.add(chart)
        this.group.add(face)
        add(new THREE.TorusGeometry(0.54, 0.018, 5, 40), metal, [0, 1.15, 0.05], [Math.PI / 2, 0, 0])
    }

    makeTexture()
    {
        const canvas = document.createElement('canvas')
        canvas.width = 768
        canvas.height = 512
        const context = canvas.getContext('2d')
        context.fillStyle = '#102d32'
        context.fillRect(0, 0, 768, 512)
        context.strokeStyle = '#33545a'
        context.lineWidth = 2
        for(let radius = 60; radius <= 240; radius += 60)
        {
            context.beginPath()
            context.arc(384, 256, radius, 0, Math.PI * 2)
            context.stroke()
        }
        for(let index = 0; index < 12; index++)
        {
            const angle = index / 12 * Math.PI * 2
            context.beginPath()
            context.moveTo(384, 256)
            context.lineTo(384 + Math.cos(angle) * 240, 256 + Math.sin(angle) * 240)
            context.stroke()
        }
        const stars = [[170, 168], [298, 103], [440, 154], [513, 289], [394, 379], [245, 333], [170, 168]]
        context.beginPath()
        context.strokeStyle = '#d9bd83'
        context.lineWidth = 3
        for(const [index, point] of stars.entries())
        {
            if(index === 0) context.moveTo(...point)
            else context.lineTo(...point)
        }
        context.stroke()
        for(const [x, y] of stars)
        {
            context.beginPath()
            context.arc(x, y, 5, 0, Math.PI * 2)
            context.fillStyle = '#f4e9bc'
            context.fill()
        }
        context.fillStyle = '#b8d7cc'
        context.font = '18px monospace'
        context.fillText('RIDGE / FIELD ATLAS', 25, 36)
        context.font = '14px monospace'
        context.fillText('IMAGINARY ASTERISM', 25, 484)
        context.fillText('N', 378, 44)
        const texture = new THREE.CanvasTexture(canvas)
        texture.encoding = THREE.sRGBEncoding
        return texture
    }
}
