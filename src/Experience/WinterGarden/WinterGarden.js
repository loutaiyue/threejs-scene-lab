import * as THREE from 'three'
import Experience from '../Experience.js'
import SceneExploration from '../Shared/SceneExploration.js'
import disposeGroup from '../Shared/disposeGroup.js'
import Architecture from './Architecture.js'
import Landscape from './Landscape.js'
import Plants from './Plants.js'
import Snowfall from './Snowfall.js'
import createWinterHud from './Hud.js'

export default class WinterGarden
{
    constructor()
    {
        this.experience = new Experience()
        this.root = new THREE.Group()
        this.root.name = 'winter-garden-diorama'
        this.experience.scene.background = new THREE.Color('#162436')
        this.experience.scene.add(this.root)
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.lampOn = true
        this.ventOpen = false
        this.wateredCount = 0
        this.destroyed = false
        this.architecture = new Architecture()
        this.landscape = new Landscape()
        this.plants = new Plants()
        this.snowfall = new Snowfall(this.experience.config.pixelRatio)
        this.root.add(this.landscape.group, this.architecture.group, this.plants.group, this.snowfall.group)
        this.setLighting()
        this.setInterface()
        this.refreshActions()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.root.add(new THREE.HemisphereLight('#c1d1ee', '#56667c', 0.72))
        const moon = new THREE.DirectionalLight('#a5c9ef', 0.76)
        moon.position.set(-8, 12, -5)
        moon.castShadow = true
        moon.shadow.mapSize.set(1024, 1024)
        Object.assign(moon.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 32 })
        moon.shadow.normalBias = 0.037
        this.root.add(moon)
        const fill = new THREE.DirectionalLight('#a6c6de', 0.32)
        fill.position.set(2, 5, 9)
        this.root.add(fill)
        const glowCanvas = document.createElement('canvas')
        glowCanvas.width = glowCanvas.height = 64
        const context = glowCanvas.getContext('2d')
        const falloff = context.createRadialGradient(32, 32, 0, 32, 32, 32)
        falloff.addColorStop(0, 'rgba(255,255,255,0.9)')
        falloff.addColorStop(0.26, 'rgba(255,255,255,0.48)')
        falloff.addColorStop(0.6, 'rgba(255,255,255,0.13)')
        falloff.addColorStop(1, 'rgba(255,255,255,0)')
        context.fillStyle = falloff
        context.fillRect(0, 0, 64, 64)
        const glowMaterial = new THREE.SpriteMaterial({
            map: new THREE.CanvasTexture(glowCanvas),
            color: new THREE.Color('#ffb97d').convertSRGBToLinear(),
            blending: THREE.AdditiveBlending, opacity: 0.6, depthWrite: false
        })
        this.interiorLighting = new THREE.Group()
        for(const position of this.plants.lightPositions)
        {
            const light = new THREE.PointLight('#ff9c55', 4.5, 5.2, 2)
            light.position.copy(position)
            const glow = new THREE.Sprite(glowMaterial)
            glow.position.copy(position).y += 0.18
            glow.scale.setScalar(1.4)
            glow.renderOrder = 4
            this.interiorLighting.add(light, glow)
        }
        this.root.add(this.interiorLighting)
    }

    setInterface()
    {
        this.hud = createWinterHud()
        this.experience.targetElement.appendChild(this.hud)
        this.summary = this.hud.querySelector('[data-winter-summary]')
        this.exploration = new SceneExploration({
            experience: this.experience, hud: this.hud, prefix: 'winter',
            items: [
                {
                    id: 'water', title: '给幼苗浇水', category: '育苗台',
                    description: '抬起洒水壶，让水落进幼苗的种植盘。',
                    anchor: this.plants.anchors.water, meshes: this.plants.hitTargets.water,
                    view: { radius: 6.5, phi: 1.18, theta: -0.35 }
                },
                {
                    id: 'lamp', title: '温室暖灯', category: '照明',
                    description: '两盏吊灯一起亮起，玻璃下的叶片会染上一层琥珀色。',
                    anchor: this.plants.lightPositions[1].clone().add(new THREE.Vector3(0.43, 0.9, 0.36)),
                    meshes: this.plants.hitTargets.lamp,
                    view: { target: this.plants.anchors.lamp, radius: 7.6, phi: 1.42, theta: -0.56 }
                },
                {
                    id: 'vent', title: '屋顶通风窗', category: '通风',
                    description: '扳动把手，看看黄铜铰链怎样撑起玻璃天窗。',
                    anchor: this.architecture.anchors.vent, meshes: this.architecture.hitTargets.vent,
                    view: { radius: 6.8, phi: 0.96, theta: -0.96 }
                }
            ],
            onAction: (id) => this.act(id),
            onSelect: () => this.refreshActions()
        })
    }

    act(id)
    {
        if(this.destroyed) return
        const reducedMotion = this.motionQuery.matches
        switch(id)
        {
            case 'water':
                if(!this.plants.startWatering()) return
                if(reducedMotion) this.plants.update(0, true)
                if(!this.plants.watering) this.wateredCount++
                break
            case 'lamp':
                this.lampOn = !this.lampOn
                this.plants.setLamp(this.lampOn)
                this.interiorLighting.visible = this.lampOn
                this.hud.classList.toggle('is-lamp-off', !this.lampOn)
                break
            case 'vent':
                this.ventOpen = !this.ventOpen
                this.architecture.setVent(this.ventOpen)
                if(reducedMotion) this.architecture.update(0, true)
                break
            default:
                return
        }
        this.refreshActions()
    }

    refreshActions()
    {
        const lamp = this.lampOn ? '暖灯已亮' : '暖灯已熄'
        const vent = this.ventOpen ? '天窗开启' : '天窗关闭'
        const summary = lamp + ' · ' + vent
        if(this.summary.textContent !== summary) this.summary.textContent = summary
        const { active, actionButton, status } = this.exploration
        if(!active) return
        const watering = active.id === 'water' && this.plants.watering
        actionButton.disabled = watering
        if(active.id === 'water')
        {
            actionButton.textContent = watering ? '正在浇水…' : this.wateredCount ? '再浇一次' : '拿起洒水壶'
            status.textContent = watering ? '水正落进种植盘。' : this.wateredCount ? `已浇水 ${this.wateredCount} 次` : '幼苗等着浇水。'
        }
        else if(active.id === 'lamp')
        {
            actionButton.textContent = this.lampOn ? '熄灭暖灯' : '点亮暖灯'
            status.textContent = lamp
        }
        else
        {
            actionButton.textContent = this.ventOpen ? '关上天窗' : '打开天窗'
            status.textContent = vent
        }
    }

    resize()
    {
        if(this.destroyed) return
        this.snowfall.resize(this.experience.config.pixelRatio)
        this.exploration.resize()
    }

    update()
    {
        if(this.destroyed || document.hidden) return
        const delta = THREE.MathUtils.clamp(this.experience.time.delta / 1000, 0, 0.06)
        const reducedMotion = this.motionQuery.matches
        const wasWatering = this.plants.watering
        this.plants.update(delta, reducedMotion)
        this.architecture.update(delta, reducedMotion)
        this.snowfall.update(delta, reducedMotion)
        if(wasWatering && !this.plants.watering)
        {
            this.wateredCount++
            if(this.exploration.active?.id === 'water')
            {
                this.refreshActions()
                // Disabling the focused action during playback can drop keyboard focus.
                if(document.activeElement === document.body) this.exploration.actionButton.focus({ preventScroll: true })
            }
        }
        this.exploration.update()
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.exploration.destroy()
        disposeGroup(this.root)
    }
}
