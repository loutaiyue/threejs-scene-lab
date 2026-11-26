import * as THREE from 'three'
import Experience from '../Experience.js'
import disposeGroup from '../Shared/disposeGroup.js'
import Architecture from './Architecture.js'
import Terrain from './Terrain.js'
import Sky from './Sky.js'
import StarChart from './StarChart.js'
import createObservatoryHud from './Hud.js'

export default class Observatory
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.navigation = this.experience.navigation
        this.listeners = []
        this.active = null
        this.isMoonTarget = false
        this.lightsOn = true
        this.chartVisible = false
        this.pointer = new THREE.Vector2()
        this.projected = new THREE.Vector3()
        this.raycaster = new THREE.Raycaster()
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.scene.background = new THREE.Color('#0c2029')
        this.root = new THREE.Group()
        this.root.name = 'ridge-observatory'
        this.scene.add(this.root)
        this.setLighting()
        this.terrain = new Terrain()
        this.sky = new Sky(this.experience.config.pixelRatio, this.experience.config.width / Math.max(1, this.experience.config.height))
        this.architecture = new Architecture()
        this.chart = new StarChart()
        this.root.add(this.sky.group, this.terrain.group, this.architecture.group, this.chart.group)
        this.setInterface()
        this.setEvents()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.root.add(new THREE.HemisphereLight('#b6dfdd', '#23303d', 0.65))
        const moonlight = new THREE.DirectionalLight('#b6dded', 0.95)
        moonlight.position.set(-12, 18, 9)
        moonlight.castShadow = true
        moonlight.shadow.mapSize.set(1024, 1024)
        Object.assign(moonlight.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 55 })
        moonlight.shadow.normalBias = 0.035
        moonlight.shadow.bias = -0.00015
        this.root.add(moonlight)
        const rim = new THREE.DirectionalLight('#71b7b7', 0.4)
        rim.position.set(10, 8, -9)
        this.root.add(rim)
        const warm = new THREE.PointLight('#ffc787', 0.65, 11, 2)
        warm.position.set(-2, 3.2, 4)
        this.warmLight = warm
        this.root.add(warm)
    }

    setInterface()
    {
        this.hud = createObservatoryHud()
        this.experience.targetElement.appendChild(this.hud)
        const find = (name) => this.hud.querySelector('[data-observatory-' + name + ']')
        this.panel = find('panel')
        this.title = find('title')
        this.category = find('category')
        this.description = find('description')
        this.actionButton = find('action')
        this.status = find('status')
        this.items = [
            {
                id: 'telescope', name: '望远镜', category: '01 / LOOK A LITTLE CLOSER',
                title: '今晚，把目光放远一点。',
                description: '打开的穹顶下，望远镜正等待下一次观测。切换观测方向，看镜筒缓缓抬起。',
                anchor: this.architecture.anchors.telescope,
                view: { target: new THREE.Vector3(0.7, 3.1, -0.8), radius: 16, phi: 1.12, theta: -0.75 }
            },
            {
                id: 'stars', name: '寻星图', category: '02 / CONNECT THE DISTANT LIGHTS',
                title: '给远方的光，连一条线。',
                description: '黄铜星图上藏着一组想象中的星群。展开连线，看看它们怎样在夜空里相遇。',
                anchor: this.chart.anchor,
                // A wide composition keeps both the physical atlas and its sky drawing in view.
                view: { target: new THREE.Vector3(-0.8, 3.8, -2.2), radius: 29, phi: 1.38, theta: -0.65 }
            },
            {
                id: 'lantern', name: '引路灯', category: '03 / A LITTLE WARMTH',
                title: '山路很远，留一盏灯。',
                description: '松林之间，暖光把石阶一块块点亮。关掉引路灯，感受月色下更安静的山脊。',
                anchor: this.architecture.anchors.lantern,
                view: { target: new THREE.Vector3(-3.2, 1.2, 1.5), radius: 18, phi: 1.15, theta: -0.8 }
            }
        ]
        for(const item of this.items)
        {
            item.marker = this.hud.querySelector('[data-observatory-marker="' + item.id + '"]')
            item.nav = this.hud.querySelector('[data-observatory-focus="' + item.id + '"]')
            this.listen(item.marker, 'click', () => this.select(item.id))
            this.listen(item.nav, 'click', () => this.select(item.id))
        }
        for(const button of this.hud.querySelectorAll('[data-observatory-reset]'))
            this.listen(button, 'click', () => this.reset())
        this.listen(this.actionButton, 'click', () => this.act())
        this.hitTargets = []
        for(const item of this.items)
        {
            const group = item.id === 'stars' ? this.chart.group : this.architecture.hitTargets[item.id]
            if(!group) continue
            group.userData.observatoryItem = item.id
            this.hitTargets.push(group)
        }
    }

    listen(element, type, callback)
    {
        element.addEventListener(type, callback)
        this.listeners.push(() => element.removeEventListener(type, callback))
    }

    setEvents()
    {
        const element = this.experience.targetElement
        const pointers = new Set()
        let gesture = null
        this.listen(element, 'pointerdown', (event) =>
        {
            if(event.target !== this.experience.renderer.instance.domElement) return
            pointers.add(event.pointerId)
            if(pointers.size > 1)
            {
                if(gesture) gesture.cancelled = true
                return
            }
            gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, cancelled: event.button !== 0 || event.shiftKey || event.ctrlKey }
        })
        this.listen(element, 'pointermove', (event) =>
        {
            if(gesture && gesture.id === event.pointerId && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6)
                gesture.cancelled = true
        })
        this.listen(element, 'pointerup', (event) =>
        {
            pointers.delete(event.pointerId)
            if(!gesture || gesture.id !== event.pointerId) return
            const tap = gesture
            gesture = null
            if(tap.cancelled || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) return
            const bounds = element.getBoundingClientRect()
            this.pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1)
            this.raycaster.setFromCamera(this.pointer, this.experience.camera.instance)
            const hit = this.raycaster.intersectObjects(this.hitTargets, true)[0]
            if(!hit) return
            let object = hit.object
            while(object && !object.userData.observatoryItem) object = object.parent
            if(object) this.select(object.userData.observatoryItem)
        })
        const cancel = (event) =>
        {
            pointers.delete(event.pointerId)
            gesture = null
        }
        this.listen(element, 'pointercancel', cancel)
        this.listen(element, 'lostpointercapture', cancel)
        this.listen(window, 'blur', () => { pointers.clear(); gesture = null })
        this.listen(window, 'keydown', (event) =>
        {
            if(event.key !== 'Escape') return
            const switcher = this.hud.querySelector('.scene-switcher')
            if(switcher.open) { switcher.open = false; switcher.querySelector('summary').focus(); return }
            if(this.active) this.reset()
        })
    }

    select(id)
    {
        const item = this.items.find((item) => item.id === id)
        if(!item) return
        this.active = item
        this.panel.hidden = false
        this.title.textContent = item.title
        this.category.textContent = item.category
        this.description.textContent = item.description
        this.status.textContent = ''
        const view = { ...item.view }
        const aspect = this.experience.config.width / Math.max(1, this.experience.config.height)
        view.radius *= Math.max(1, 0.85 / aspect)
        this.navigation.focusOn(view)
        this.refreshActions()
        for(const target of this.items)
        {
            target.nav.setAttribute('aria-pressed', String(target === item))
            target.marker.setAttribute('aria-pressed', String(target === item))
        }
        this.hud.classList.add('is-focused')
        this.actionButton.focus({ preventScroll: true })
    }

    reset()
    {
        const previous = this.active
        this.active = null
        this.panel.hidden = true
        this.hud.classList.remove('is-focused')
        this.navigation.resetView()
        for(const item of this.items)
        {
            item.nav.setAttribute('aria-pressed', 'false')
            item.marker.setAttribute('aria-pressed', 'false')
        }
        if(previous) previous.nav.focus({ preventScroll: true })
    }

    refreshActions()
    {
        if(!this.active) return
        const { id } = this.active
        const states = {
            telescope: [this.isMoonTarget, this.isMoonTarget ? '返回巡天角度' : '抬高观测角度'],
            stars: [this.chartVisible, this.chartVisible ? '收起星座连线' : '展开星座连线'],
            lantern: [this.lightsOn, this.lightsOn ? '关掉引路灯' : '点亮引路灯']
        }
        const [pressed, label] = states[id]
        this.actionButton.textContent = label
        this.actionButton.setAttribute('aria-pressed', String(pressed))
    }

    act()
    {
        if(!this.active) return
        switch(this.active.id)
        {
            case 'telescope':
                this.isMoonTarget = !this.isMoonTarget
                this.architecture.setTarget(this.isMoonTarget ? 'moon' : 'guide')
                if(this.motionQuery.matches) this.architecture.update(0, true)
                this.status.textContent = this.isMoonTarget ? '镜筒抬向更高的夜空。' : '镜筒回到巡天角度。'
                break
            case 'stars':
                this.chartVisible = !this.chartVisible
                this.sky.setConstellationsVisible(this.chartVisible, this.motionQuery.matches)
                this.status.textContent = this.chartVisible ? '这组想象的星群，已经连成了线。' : '收起连线，让星光自由一点。'
                break
            case 'lantern':
                this.lightsOn = !this.lightsOn
                this.architecture.setLights(this.lightsOn)
                this.warmLight.intensity = this.lightsOn ? 0.65 : 0
                this.status.textContent = this.lightsOn ? '引路灯已亮，归途多了一点温度。' : '引路灯已熄灭，窗内仍有暖光。'
                break
        }
        this.refreshActions()
    }

    resize()
    {
        this.sky.resize(this.experience.config.pixelRatio, this.experience.config.width / Math.max(1, this.experience.config.height))
        // Reframe close-ups on orientation changes without changing the selected item.
        if(this.active)
        {
            const aspect = this.experience.config.width / Math.max(1, this.experience.config.height)
            this.navigation.focusOn({ ...this.active.view, radius: this.active.view.radius * Math.max(1, 0.85 / aspect) })
        }
    }

    update()
    {
        const delta = document.hidden ? 0 : Math.min(this.experience.time.delta, 60) / 1000
        const reduced = this.motionQuery.matches || document.hidden
        this.architecture.update(delta, reduced)
        this.sky.update(delta, reduced)
        const { width, height } = this.experience.config
        for(const item of this.items)
        {
            this.projected.copy(item.anchor).project(this.experience.camera.instance)
            const outside = this.projected.z < -1 || this.projected.z > 1 || Math.abs(this.projected.x) > 0.92 || Math.abs(this.projected.y) > 0.85
            item.marker.hidden = outside || Boolean(this.active)
            if(!item.marker.hidden)
            {
                item.marker.style.left = (this.projected.x * 0.5 + 0.5) * width + 'px'
                item.marker.style.top = (-this.projected.y * 0.5 + 0.5) * height + 'px'
            }
        }
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.listeners.forEach((remove) => remove())
        this.hud.remove()
        disposeGroup(this.root)
    }
}
