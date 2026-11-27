import * as THREE from 'three'
import Experience from '../Experience.js'
import SceneExploration from '../Shared/SceneExploration.js'
import disposeGroup from '../Shared/disposeGroup.js'
import Railway from './Railway.js'
import Tram from './Tram.js'
import Station from './Station.js'
import Landscape from './Landscape.js'
import createMapleHud from './Hud.js'

export default class MapleStation
{
    constructor()
    {
        this.experience = new Experience()
        this.destroyed = false
        this.lampsOn = true
        this.boardOpen = false
        this.restoreTramFocus = false
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.root = new THREE.Group()
        this.root.name = 'maple-valley-station'
        this.experience.scene.background = new THREE.Color('#263c40')
        this.experience.scene.add(this.root)
        this.landscape = new Landscape()
        this.railway = new Railway()
        this.station = new Station()
        this.tram = new Tram(this.railway)
        this.root.add(this.landscape.group, this.railway.group, this.station.group, this.tram.group)
        this.setLighting()
        this.setInterface()
        this.refreshActions()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.root.add(new THREE.HemisphereLight('#efe5cd', '#45564c', 0.85))
        const sunset = new THREE.DirectionalLight('#ffe0ad', 1.35)
        sunset.position.set(-9, 15, 9)
        sunset.castShadow = true
        sunset.shadow.mapSize.set(1024, 1024)
        Object.assign(sunset.shadow.camera, { left: -12, right: 12, top: 11, bottom: -11, near: 1, far: 48 })
        sunset.shadow.normalBias = 0.04
        this.root.add(sunset)
        const rim = new THREE.DirectionalLight('#adcad2', 0.52)
        rim.position.set(8, 7, -10)
        this.root.add(rim)
        this.lampLighting = new THREE.Group()
        for(const position of this.station.lightPositions)
        {
            const light = new THREE.PointLight('#ffc27f', 2, 7, 2)
            light.position.copy(position)
            this.lampLighting.add(light)
        }
        this.root.add(this.lampLighting)
    }

    setInterface()
    {
        this.hud = createMapleHud()
        this.experience.targetElement.appendChild(this.hud)
        this.summary = this.hud.querySelector('[data-maple-summary]')
        this.exploration = new SceneExploration({
            experience: this.experience, hud: this.hud, prefix: 'maple',
            items: [
                {
                    id: 'tram', title: '下一班，绕过整片秋天。', category: '01 / THE SLOW WAY HOME',
                    description: '关上车门，让这辆薄荷绿电车沿着枫林环行一圈。它会停回原处，再为你打开车门。',
                    anchor: this.tram.anchor, meshes: this.tram.hitTarget,
                    view: { target: new THREE.Vector3(0, 1.2, 0.2), radius: 29, phi: 1.12, theta: -0.68 }
                },
                {
                    id: 'lamp', title: '暮色到了，灯还等着。', category: '02 / A LIGHT AT THE PLATFORM',
                    description: '两盏站台灯把长椅染成蜂蜜色。熄灭它们，售票亭和电车里的光仍然亮着。',
                    anchor: this.station.anchors.lamp, meshes: this.station.hitTargets.lamp,
                    view: { radius: 12, phi: 1.22, theta: -0.68 }
                },
                {
                    id: 'board', title: '翻到背面，是回家的路线。', category: '03 / FOLLOW THE LITTLE LINE',
                    description: '把旧站牌轻轻翻过来。时刻表背后，藏着一条绕过枫林的小小环线。',
                    anchor: this.station.anchors.board, meshes: this.station.hitTargets.board,
                    view: { radius: 9, phi: 1.16, theta: -0.65 }
                }
            ],
            onAction: (id) => this.act(id),
            onSelect: () => { this.restoreTramFocus = false; this.refreshActions() }
        })
        this.exploration.listen(document, 'focusin', () => { this.restoreTramFocus = false })
    }

    act(id)
    {
        if(this.destroyed) return
        const reduced = this.motionQuery.matches
        if(id === 'tram')
        {
            if(!this.tram.depart()) return
            this.restoreTramFocus = document.activeElement === this.exploration.actionButton
            this.tram.update(0, reduced)
            this.exploration.status.textContent = this.tram.running
                ? '车门合上了。电车会沿着枫林绕站一圈，再回到这里。'
                : '电车已回站，旅程记在这次停留里。'
        }
        else if(id === 'lamp')
        {
            this.lampsOn = !this.lampsOn
            this.station.setLamps(this.lampsOn)
            this.lampLighting.visible = this.lampsOn
            this.hud.classList.toggle('is-lamps-off', !this.lampsOn)
            this.exploration.status.textContent = this.lampsOn ? '站台灯亮了，电车里的暖光一直都在。' : '站台灯熄灭了，车窗和售票亭仍然亮着。'
        }
        else if(id === 'board')
        {
            this.boardOpen = !this.boardOpen
            this.station.setBoard(this.boardOpen)
            if(reduced) this.station.update(0, true)
            this.exploration.status.textContent = this.boardOpen ? '翻到背面，是枫谷的环行路线。' : '站牌回到时刻表这一面。'
        }
        else return
        this.refreshActions()
    }

    resize()
    {
        if(!this.destroyed) this.exploration.resize()
    }

    update()
    {
        if(this.destroyed || document.hidden) return
        const elapsed = this.experience.time.delta / 1000
        const delta = Number.isFinite(elapsed) ? THREE.MathUtils.clamp(elapsed, 0, 0.06) : 0
        const wasRunning = this.tram.running
        this.tram.update(delta, this.motionQuery.matches)
        this.station.update(delta, this.motionQuery.matches)
        if(wasRunning && !this.tram.running)
        {
            this.refreshActions()
            if(this.restoreTramFocus && this.exploration.active?.id === 'tram' && document.activeElement === document.body)
                this.exploration.actionButton.focus({ preventScroll: true })
            this.restoreTramFocus = false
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

    refreshActions()
    {
        const text = (this.tram.running ? '电车环行中' : '电车已靠站') + ' · ' + (this.lampsOn ? '站台灯亮' : '站台灯灭')
        if(this.summary.textContent !== text) this.summary.textContent = text
        const { active, actionButton, status } = this.exploration
        if(!active) return
        const running = active.id === 'tram' && this.tram.running
        actionButton.disabled = running
        if(active.id === 'tram')
        {
            actionButton.removeAttribute('aria-pressed')
            actionButton.textContent = running ? '正在绕站环行…' : this.tram.tripCount ? '再出发一圈' : '关门，出发'
            if(!running && this.tram.tripCount) status.textContent = '已完成 ' + this.tram.tripCount + ' 次环行。下一班仍为你留着。'
        }
        else
        {
            const pressed = active.id === 'lamp' ? this.lampsOn : this.boardOpen
            actionButton.setAttribute('aria-pressed', String(pressed))
            actionButton.textContent = active.id === 'lamp'
                ? this.lampsOn ? '熄灭站台灯' : '点亮站台灯'
                : this.boardOpen ? '翻回时刻表' : '看看环行路线'
        }
    }
}
