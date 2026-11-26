import * as THREE from 'three'
import Experience from '../Experience.js'
import SceneExploration from '../Shared/SceneExploration.js'
import disposeGroup from '../Shared/disposeGroup.js'
import Architecture from './Architecture.js'
import Harbor from './Harbor.js'
import Ocean from './Ocean.js'
import createTideHud from './Hud.js'

export default class TidePost
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.root = new THREE.Group()
        this.root.name = 'tide-post-diorama'
        this.scene.add(this.root)
        this.scene.background = new THREE.Color('#a9c6c6')
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.beaconOn = true
        this.highTide = false
        this.mailCount = 0
        this.mailCooldown = 0
        this.destroyed = false
        this.setLighting()
        this.ocean = new Ocean()
        this.harbor = new Harbor()
        this.architecture = new Architecture()
        this.root.add(this.ocean.group, this.harbor.group, this.architecture.group)
        this.harbor.setTide(this.ocean.level)
        this.beaconLight.position.copy(this.harbor.anchors.beacon)
        this.setInterface()
        this.refreshActions()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.root.add(new THREE.HemisphereLight('#f0f1da', '#55858a', 0.95))
        const sun = new THREE.DirectionalLight('#ffe3bc', 1.35)
        sun.position.set(-12, 16, 9)
        sun.castShadow = true
        sun.shadow.mapSize.set(1024, 1024)
        Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 })
        sun.shadow.normalBias = 0.035
        this.root.add(sun)
        const fill = new THREE.DirectionalLight('#c0e7e3', 0.3)
        fill.position.set(10, 8, -8)
        this.root.add(fill)
        this.beaconLight = new THREE.PointLight('#ffce88', 0.75, 7, 2)
        this.beaconLight.position.set(4.5, 3.9, -0.1)
        this.root.add(this.beaconLight)
        const halo = new THREE.Mesh(new THREE.CircleGeometry(13, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#95b9b6').convertSRGBToLinear(), transparent: true, opacity: 0.18, depthWrite: false }))
        halo.rotation.x = -Math.PI / 2
        halo.position.y = -1.65
        halo.scale.y = 0.76
        this.root.add(halo)
    }

    setInterface()
    {
        const hud = createTideHud()
        this.experience.targetElement.appendChild(hud)
        this.summary = hud.querySelector('[data-tide-summary]')
        this.exploration = new SceneExploration({
            experience: this.experience, hud, prefix: 'tide',
            items: [
                {
                    id: 'mail', title: '把想念，交给海风。', category: '01 / A LETTER FOR THE SEA',
                    description: '邮局门口的小红信箱，收着写给远方的心事。投进一封信，看信封轻轻滑入，旗标为它升起。',
                    anchor: this.architecture.anchors.mail, meshes: this.architecture.hitTargets.mail,
                    view: { radius: 10, phi: 1.1, theta: -0.6 }
                },
                {
                    id: 'beacon', title: '为归航，留一点光。', category: '02 / FIND YOUR WAY HOME',
                    description: '栈桥尽头的航标灯，给小船留一个方向。开关它，看看琥珀色灯光怎样落在海边。',
                    anchor: this.harbor.anchors.beacon, meshes: this.harbor.hitTargets.beacon,
                    view: { radius: 14, phi: 1.12, theta: -0.6 }
                },
                {
                    id: 'tide', title: '潮水来过，船也知道。', category: '03 / THE SEA TAKES ITS TIME',
                    description: '切换涨潮和退潮，海水会沿着栈桥木桩慢慢升降。系在岸边的小船，也跟着潮位轻轻浮起。',
                    anchor: this.ocean.anchor, meshes: this.ocean.hitTarget,
                    view: { target: new THREE.Vector3(-2.4, 0.8, 1.6), radius: 25, phi: 1.13, theta: -0.85 }
                }
            ],
            onAction: (id) => this.act(id),
            onSelect: () => this.refreshActions()
        })
    }

    refreshActions()
    {
        this.summary.textContent = (this.highTide ? '涨潮' : '退潮') + ' · ' + (this.beaconOn ? '航标灯已亮' : '航标灯已熄') + (this.mailCooldown > 0 ? ' · 信件投递中' : this.mailCount ? ' · 已投递 ' + this.mailCount + ' 封' : '')
        const explorer = this.exploration
        if(!explorer || !explorer.active) return
        const button = explorer.actionButton
        const id = explorer.active.id
        button.disabled = id === 'mail' && this.mailCooldown > 0
        if(id === 'mail')
        {
            button.removeAttribute('aria-pressed')
            button.textContent = this.mailCooldown > 0 ? '信正在投递…' : this.mailCount ? '再投一封信' : '投递这封信'
        }
        else
        {
            const states = {
                beacon: [this.beaconOn, this.beaconOn ? '熄灭航标灯' : '点亮航标灯'],
                tide: [this.highTide, this.highTide ? '等一次退潮' : '迎接涨潮']
            }
            const [pressed, label] = states[id]
            button.setAttribute('aria-pressed', String(pressed))
            button.textContent = label
        }
    }

    act(id)
    {
        if(this.destroyed) return
        const status = this.exploration.status
        if(id === 'mail')
        {
            if(this.mailCooldown > 0) return
            this.architecture.sendMail()
            this.mailCount++
            this.mailCooldown = this.motionQuery.matches ? 0 : 2.7
            if(this.motionQuery.matches) this.architecture.update(0, true)
            status.textContent = this.mailCooldown > 0 ? '信封正滑入信箱，稍等海风捎来回执。' : '第 ' + this.mailCount + ' 封信已投进信箱，等海风来取。'
        }
        if(id === 'beacon')
        {
            this.beaconOn = !this.beaconOn
            this.harbor.setBeacon(this.beaconOn)
            this.beaconLight.intensity = this.beaconOn ? 0.75 : 0
            status.textContent = this.beaconOn ? '航标灯已亮，归航有了方向。' : '航标灯已熄灭，海面仍然平静。'
        }
        if(id === 'tide')
        {
            this.highTide = !this.highTide
            this.ocean.setHighTide(this.highTide, this.motionQuery.matches)
            if(this.motionQuery.matches)
            {
                this.harbor.setTide(this.ocean.level)
                this.harbor.update(0, true)
            }
            status.textContent = this.highTide ? '潮水正缓缓升起，小船也随之浮起。' : '潮水慢慢退去，木桩又露出了一截。'
        }
        this.refreshActions()
    }

    resize()
    {
        this.exploration.resize()
    }

    update()
    {
        if(this.destroyed) return
        const hidden = document.hidden
        const delta = hidden ? 0 : Math.max(0, Math.min(this.experience.time.delta, 60)) / 1000
        const reduced = this.motionQuery.matches
        if(!hidden)
        {
            this.architecture.update(delta, reduced)
            this.ocean.update(delta, reduced)
            this.harbor.setTide(this.ocean.level)
            this.harbor.update(delta, reduced)
            if(this.mailCooldown > 0)
            {
                this.mailCooldown = reduced ? 0 : Math.max(0, this.mailCooldown - delta)
                if(this.mailCooldown === 0)
                {
                    if(this.exploration.active?.id === 'mail') this.exploration.status.textContent = '第 ' + this.mailCount + ' 封信已投进信箱，等海风来取。'
                    this.refreshActions()
                }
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
