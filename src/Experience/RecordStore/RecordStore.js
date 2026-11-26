import * as THREE from 'three'
import Experience from '../Experience.js'
import disposeGroup from '../Shared/disposeGroup.js'
import Architecture from './Architecture.js'
import Street from './Street.js'
import Rain from './Rain.js'
import VinylSound from './VinylSound.js'
import createRecordHud from './Hud.js'

export default class RecordStore
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.navigation = this.experience.navigation
        this.root = new THREE.Group()
        this.root.name = 'after-rain-record-store'
        this.scene.add(this.root)
        this.scene.background = new THREE.Color('#192b35')
        this.listeners = []
        this.active = null
        this.actionVersion = 0
        this.destroyed = false
        this.signOn = true
        this.raining = true
        this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.pointer = new THREE.Vector2()
        this.projected = new THREE.Vector3()
        this.raycaster = new THREE.Raycaster()
        this.setLighting()
        this.street = new Street()
        this.architecture = new Architecture()
        this.rain = new Rain()
        this.root.add(this.street.group, this.architecture.group, this.rain.group)
        this.setInterface()
        this.sound = new VinylSound({ onChange: () => this.syncPlayback() })
        this.setEvents()
        this.refreshActions()
    }

    setLighting()
    {
        const renderer = this.experience.renderer.instance
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.root.add(new THREE.HemisphereLight('#c8d9df', '#41444a', 0.82))
        const key = new THREE.DirectionalLight('#e6e2d6', 1.03)
        key.position.set(-8, 14, 12)
        key.castShadow = true
        key.shadow.mapSize.set(1024, 1024)
        Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 45 })
        key.shadow.normalBias = 0.035
        this.root.add(key)
        const fill = new THREE.DirectionalLight('#8db6bb', 0.35)
        fill.position.set(7, 6, -8)
        this.root.add(fill)
        const windowLight = new THREE.PointLight('#ffc18c', 0.9, 10, 2)
        windowLight.position.set(-1, 2.4, 3)
        this.root.add(windowLight)
        this.signLight = new THREE.PointLight('#ff927e', 0.65, 8, 2)
        this.signLight.position.set(1, 4.4, 3.2)
        this.root.add(this.signLight)
        const base = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#29404a').convertSRGBToLinear(), transparent: true, opacity: 0.12, depthWrite: false }))
        base.rotation.x = -Math.PI / 2
        base.position.y = -0.72
        base.scale.y = 0.85
        this.root.add(base)
    }

    setInterface()
    {
        this.hud = createRecordHud()
        this.experience.targetElement.appendChild(this.hud)
        const find = (name) => this.hud.querySelector('[data-record-' + name + ']')
        this.panel = find('panel')
        this.title = find('title')
        this.category = find('category')
        this.description = find('description')
        this.actionButton = find('action')
        this.status = find('status')
        this.weatherLabel = find('weather')
        this.items = [
            {
                id: 'record', title: '把雨声，放在 B 面。', category: '01 / TAKE A LISTEN',
                description: '雨棚下的黑胶唱机，留了一首慢拍子。落下唱针，听一段为这个街角生成的轻音乐。',
                anchor: this.architecture.anchors.record,
                radius: 8.5, phi: 0.88, theta: -0.62,
                meshes: this.architecture.hitTargets.record
            },
            {
                id: 'sign', title: '天暗了，店还亮着。', category: '02 / STILL OPEN',
                description: 'AFTER RAIN 的招牌，把一点珊瑚色留在雨里。熄灭它，橱窗的暖光仍会等你。',
                anchor: this.architecture.anchors.sign,
                radius: 15, phi: 1.26, theta: -0.45,
                meshes: this.architecture.hitTargets.sign
            },
            {
                id: 'rain', title: '再等一场雨的时间。', category: '03 / STAY A LITTLE LONGER',
                description: '路面收着灯光，伞沿挂着细雨。让雨停一会儿，水洼会慢慢恢复平静。',
                anchor: this.street.anchors.rain,
                radius: 15, phi: 1.13, theta: -0.5,
                meshes: this.street.hitTargets.rain
            }
        ]
        this.hitTargets = []
        for(const item of this.items)
        {
            item.marker = this.hud.querySelector('[data-record-marker="' + item.id + '"]')
            item.nav = this.hud.querySelector('[data-record-focus="' + item.id + '"]')
            for(const button of [item.marker, item.nav])
            {
                button.setAttribute('aria-controls', 'record-detail-panel')
                this.listen(button, 'click', () => this.select(item.id))
            }
            for(const group of Array.isArray(item.meshes) ? item.meshes : item.meshes ? [item.meshes] : [])
            {
                group.userData.recordItem = item.id
                this.hitTargets.push(group)
            }
        }
        this.panel.id = 'record-detail-panel'
        for(const button of this.hud.querySelectorAll('[data-record-reset]'))
            this.listen(button, 'click', () => this.reset())
        this.listen(this.actionButton, 'click', () => this.act())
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
            if(pointers.size > 1) { if(gesture) gesture.cancelled = true; return }
            gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, cancelled: event.button !== 0 || event.shiftKey || event.ctrlKey }
        })
        this.listen(element, 'pointermove', (event) =>
        {
            if(gesture && gesture.id === event.pointerId && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6) gesture.cancelled = true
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
            while(object && !object.userData.recordItem) object = object.parent
            if(object) this.select(object.userData.recordItem)
        })
        const cancel = (event) => { pointers.delete(event.pointerId); gesture = null }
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

    viewFor(item)
    {
        const aspect = this.experience.config.width / Math.max(1, this.experience.config.height)
        return { target: item.anchor.clone(), radius: item.radius * Math.max(1, 0.8 / aspect), phi: item.phi, theta: item.theta }
    }

    select(id)
    {
        const item = this.items.find((item) => item.id === id)
        if(!item) return
        this.actionVersion++
        this.active = item
        this.panel.hidden = false
        this.title.textContent = item.title
        this.category.textContent = item.category
        this.description.textContent = item.description
        this.status.textContent = ''
        this.navigation.focusOn(this.viewFor(item))
        this.refreshActions()
        for(const target of this.items)
        {
            target.nav.setAttribute('aria-pressed', String(target === item))
            target.marker.setAttribute('aria-pressed', String(target === item))
        }
        this.actionButton.focus({ preventScroll: true })
    }

    reset()
    {
        const previous = this.active
        this.actionVersion++
        this.active = null
        this.panel.hidden = true
        this.navigation.resetView()
        for(const item of this.items)
        {
            item.nav.setAttribute('aria-pressed', 'false')
            item.marker.setAttribute('aria-pressed', 'false')
        }
        if(previous) previous.nav.focus({ preventScroll: true })
    }

    syncPlayback()
    {
        if(this.destroyed || !this.sound) return
        this.architecture.setPlaying(this.sound.playing)
        this.refreshActions()
    }

    refreshActions()
    {
        const playing = Boolean(this.sound && this.sound.playing)
        this.weatherLabel.textContent = (this.raining ? '细雨' : '雨歇') + ' · ' + (playing ? '唱片播放中' : '唱片未播放')
        if(!this.active) return
        const states = {
            record: [playing, playing ? '暂停唱片' : '落下唱针，播放'],
            sign: [this.signOn, this.signOn ? '熄灭店铺招牌' : '点亮店铺招牌'],
            rain: [this.raining, this.raining ? '让雨停一会儿' : '再下一场雨']
        }
        const [pressed, label] = states[this.active.id]
        this.actionButton.textContent = label
        this.actionButton.setAttribute('aria-pressed', String(pressed))
    }

    async act()
    {
        if(!this.active) return
        const version = ++this.actionVersion
        if(this.active.id === 'record')
        {
            const playing = await this.sound.toggle()
            if(this.destroyed) return
            this.syncPlayback()
            if(this.actionVersion === version && this.active?.id === 'record')
                this.status.textContent = this.sound.error || (playing ? '唱针已落下。听一会儿，不着急。' : '唱片暂停了，街角还在等你。')
        }
        else if(this.active.id === 'sign')
        {
            this.signOn = !this.signOn
            this.architecture.setSign(this.signOn)
            this.signLight.intensity = this.signOn ? 0.65 : 0
            this.status.textContent = this.signOn ? '招牌亮起，雨里多了一点珊瑚色。' : '招牌已熄灭，橱窗仍然亮着。'
        }
        else if(this.active.id === 'rain')
        {
            this.raining = !this.raining
            this.rain.setEnabled(this.raining, this.motionQuery.matches)
            this.status.textContent = this.raining ? '细雨又落下了。' : '雨慢慢停了，水洼留住灯光。'
        }
        this.refreshActions()
    }

    resize()
    {
        if(this.active) this.navigation.focusOn(this.viewFor(this.active))
    }

    update()
    {
        const delta = document.hidden ? 0 : Math.min(this.experience.time.delta, 60) / 1000
        const reduced = this.motionQuery.matches || document.hidden
        this.architecture.update(delta, reduced)
        this.rain.update(delta, reduced)
        const { width, height } = this.experience.config
        for(const item of this.items)
        {
            this.projected.copy(item.anchor).project(this.experience.camera.instance)
            const outside = this.projected.z < -1 || this.projected.z > 1 || Math.abs(this.projected.x) > 0.9 || Math.abs(this.projected.y) > 0.84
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
        this.actionVersion++
        this.listeners.forEach((remove) => remove())
        this.sound.destroy()
        this.hud.remove()
        disposeGroup(this.root)
    }
}
