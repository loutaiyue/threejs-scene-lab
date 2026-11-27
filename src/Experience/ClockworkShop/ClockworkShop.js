import * as THREE from 'three'
import Experience from '../Experience.js'
import SceneExploration from '../Shared/SceneExploration.js'
import disposeGroup from '../Shared/disposeGroup.js'
import createMaterials from './Materials.js'
import Interior from './Interior.js'
import Clock from './Clock.js'
import Workbench from './Workbench.js'
import createHud from './Hud.js'

export default class ClockworkShop
{
    constructor()
    {
        this.experience = new Experience()
        this.destroyed = false
        this.restoreWindFocus = false
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.root = new THREE.Group(); this.root.name = 'rainy-clockwork-shop'
        this.experience.scene.add(this.root)
        this.materials = createMaterials()
        this.interior = new Interior(this.materials); this.root.add(this.interior.group)
        this.clock = new Clock(this.materials); this.clock.group.position.set(-2.92, 0, -2.67); this.root.add(this.clock.group)
        this.bench = new Workbench(this.materials); this.bench.group.position.set(0.05, 0, 0.05); this.root.add(this.bench.group)
        this.setLighting(); this.setInterface()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance, scene = this.experience.scene
        this.previousRender = { background: scene.background, fog: scene.fog, environment: scene.environment,
            toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
            shadowEnabled: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type }
        scene.background = new THREE.Color(0x1c2b30)
        scene.fog = new THREE.Fog(0x1c2b30, 42, 100)
        renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85
        const ambient = new THREE.HemisphereLight(0xc5d5d9, 0x66503b, 0.35)
        const key = new THREE.DirectionalLight(0xffdeaa, 1.5)
        key.position.set(2.6, 7.2, 4.7); key.castShadow = true
        key.shadow.mapSize.set(2048, 2048)
        Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 25 })
        key.shadow.bias = -0.00035; key.shadow.normalBias = 0.025; key.shadow.radius = 3
        const moon = new THREE.DirectionalLight(0x9ac7e1, 0.75); moon.position.set(0, 4, -5)
        const ceiling = new THREE.PointLight(0xffc777, 0.45, 11, 1.2); ceiling.position.set(0.7, 4.3, 1)
        this.root.add(ambient, key, moon, ceiling)
        // Local light-card environment: brass reflects a room, not an empty black world.
        if(renderer instanceof THREE.WebGLRenderer && typeof document.createElement === 'function')
        {
            const faces = Array.from({ length: 6 }, (_, index) =>
            {
                const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128
                const c = canvas.getContext('2d'), gradient = c.createLinearGradient(0, 0, 0, 128)
                gradient.addColorStop(0, '#c5b795'); gradient.addColorStop(0.45, '#5e665f'); gradient.addColorStop(1, '#262622')
                c.fillStyle = gradient; c.fillRect(0, 0, 128, 128)
                c.fillStyle = index % 2 ? '#d1e6e9' : '#f3d7a5'; c.fillRect(25, 14, 26, 69)
                c.fillStyle = '#8b7754'; c.fillRect(83, 34, 13, 53)
                return canvas
            })
            const source = new THREE.CubeTexture(faces); source.encoding = THREE.sRGBEncoding; source.needsUpdate = true
            const generator = new THREE.PMREMGenerator(renderer)
            this.environmentTarget = generator.fromCubemap(source)
            scene.environment = this.environmentTarget.texture
            source.dispose(); generator.dispose()
        }
    }

    setInterface()
    {
        this.hud = createHud(); this.experience.targetElement.appendChild(this.hud)
        this.summary = this.hud.querySelector('[data-clockwork-summary]')
        const anchor = (model, point) => point.clone().add(model.group.position)
        this.exploration = new SceneExploration({ experience: this.experience, hud: this.hud, prefix: 'clockwork',
            onAction: (id) => this.act(id), onSelect: () => this.refreshActions(), items: [
                { id: 'clock', title: '让时间重新走起来。', category: '01 / THE PENDULUM',
                    description: '胡桃木钟柜里，黄铜摆锤与齿轮联动。停下来，再拨动时间。',
                    anchor: anchor(this.clock, this.clock.anchor), meshes: this.clock.hitTargets,
                    view: { target: new THREE.Vector3(-2.85, 1.95, -2.4), radius: 8.5, phi: 1.19, theta: 0.42 } },
                { id: 'watch', title: '一枚怀表，一次耐心的修理。', category: '02 / AT THE BENCH',
                    description: '转动表冠，为打开的怀表上弦。看摆轮、传动轮与发条重新运转。',
                    anchor: anchor(this.bench, this.bench.anchors.watch), meshes: this.bench.hitTargets.watch,
                    view: { target: new THREE.Vector3(0.4, 1.26, 0.1), radius: 6.1, phi: 0.72, theta: 0.42 } },
                { id: 'lamp', title: '留一盏灯，照亮细小的零件。', category: '03 / A WARM POOL OF LIGHT',
                    description: '深绿珐琅灯罩，把暖光收在工作垫上。灯可以独立开关，窗外的雨还在下。',
                    anchor: anchor(this.bench, this.bench.anchors.lamp), meshes: this.bench.hitTargets.lamp,
                    view: { target: new THREE.Vector3(-0.72, 1.55, -0.05), radius: 7, phi: 1.06, theta: 0.76 } }
            ] })
        this.exploration.listen(document, 'focusin', (event) =>
        {
            if(this.bench.winding && event.target !== this.exploration.actionButton && event.target !== document.body) this.restoreWindFocus = false
        })
        this.refreshActions()
    }

    act(id)
    {
        const status = this.exploration.status
        if(id === 'clock')
        {
            const running = this.clock.toggleRunning()
            status.textContent = running ? '摆锤重新摆动，时间继续。' : '摆锤停在这一刻。'
        }
        else if(id === 'lamp')
        {
            this.bench.setLamp(!this.bench.lampOn)
            status.textContent = this.bench.lampOn ? '工作灯亮了，零件上的黄铜泛起暖光。' : '工作灯已关，窗边留下冷蓝色的雨光。'
        }
        else if(id === 'watch')
        {
            if(this.bench.winding) return
            this.restoreWindFocus = document.activeElement === this.exploration.actionButton
            this.bench.windWatch()
            if(this.motionQuery.matches) this.bench.update(0, true)
            status.textContent = this.bench.winding ? '正在上弦，摆轮开始转动…' : `已完成 ${this.bench.repairs} 次上弦。`
        }
        this.refreshActions()
    }

    refreshActions()
    {
        this.summary.textContent = `${this.clock.running ? '机芯运转中' : '时间暂歇'} · ${this.bench.lampOn ? '工作灯亮着' : '工作灯已关'}`
        const { active, actionButton, status } = this.exploration
        if(!active) return
        actionButton.disabled = false
        if(active.id === 'watch')
        {
            actionButton.removeAttribute('aria-pressed')
            actionButton.disabled = this.bench.winding
            actionButton.textContent = this.bench.winding ? '正在小心上弦…' : this.bench.repairs ? '再上一次弦' : '为怀表上弦'
            if(!this.bench.winding && this.bench.repairs) status.textContent = `已完成 ${this.bench.repairs} 次上弦。`
        }
        else
        {
            const on = active.id === 'clock' ? this.clock.running : this.bench.lampOn
            actionButton.setAttribute('aria-pressed', String(on))
            actionButton.textContent = active.id === 'clock' ? on ? '暂停钟摆' : '启动钟摆' : on ? '关掉工作灯' : '打开工作灯'
        }
    }

    update()
    {
        if(this.destroyed) return
        const finishing = this.bench.winding
        if(!document.hidden)
        {
            const delta = Number.isFinite(this.experience.time.delta) ? Math.min(0.06, Math.max(0, this.experience.time.delta / 1000)) : 0
            const reduced = this.motionQuery.matches
            this.clock.update(delta, reduced); this.bench.update(delta, reduced); this.interior.update(delta, reduced)
        }
        if(finishing && !this.bench.winding)
        {
            this.refreshActions()
            if(this.restoreWindFocus && this.exploration.active?.id === 'watch' && document.activeElement === document.body) this.exploration.actionButton.focus({ preventScroll: true })
            this.restoreWindFocus = false
        }
        this.exploration.update()
    }

    resize() { this.exploration.resize() }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true; this.exploration.destroy(); disposeGroup(this.root)
        if(this.previousRender)
        {
            const p = this.previousRender, scene = this.experience.scene, renderer = this.experience.renderer.instance
            scene.background = p.background; scene.fog = p.fog; scene.environment = p.environment
            renderer.toneMapping = p.toneMapping; renderer.toneMappingExposure = p.exposure
            renderer.shadowMap.enabled = p.shadowEnabled; renderer.shadowMap.type = p.shadowType
        }
        if(this.environmentTarget) this.environmentTarget.dispose()
    }
}
