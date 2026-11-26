import * as THREE from 'three'
import Experience from './Experience.js'

export default class Exploration
{
    constructor()
    {
        this.experience = new Experience()
        this.world = this.experience.world
        this.navigation = this.experience.navigation
        this.element = this.experience.targetElement
        this.camera = this.experience.camera.instance
        this.raycaster = new THREE.Raycaster()
        this.pointer = new THREE.Vector2()
        this.projected = new THREE.Vector3()
        this.visited = new Set()
        this.active = null
        this.selectionVersion = 0
        this.gesture = null
        this.pointers = new Set()
        this.listeners = []

        // The cup is part of the baked room mesh, so give it a small hit volume.
        this.coffeeHit = new THREE.Mesh(
            new THREE.SphereGeometry(0.3, 12, 8),
            new THREE.MeshBasicMaterial()
        )
        this.coffeeHit.position.set(-1.4, 2.28, -3.42)
        this.coffeeHit.visible = false
        this.experience.scene.add(this.coffeeHit)

        this.items = [
            {
                id: 'screen', number: '01', name: '电脑', title: '屏幕里的另一个世界',
                category: '01 / DESK STORIES',
                description: '灵感正在循环播放。按下暂停，让这个忙碌的小角落也休息一下。',
                meshes: [this.world.pcScreen.model.mesh, this.world.macScreen.model.mesh],
                anchor: new THREE.Vector3(0.3, 3.6, -4.5),
                view: { target: new THREE.Vector3(0.3, 3.1, -4), radius: 12, phi: 1.08, theta: -0.5 }
            },
            {
                id: 'coffee', number: '02', name: '咖啡', title: '再来一点热气',
                category: '02 / A LITTLE BREAK',
                description: '事情可以慢慢做，咖啡要趁热喝。给这一杯加点温度，看热气轻轻升起来。',
                meshes: [this.coffeeHit],
                anchor: new THREE.Vector3(-1.4, 2.75, -3.42),
                view: { target: new THREE.Vector3(-1.4, 2.65, -3.2), radius: 8, phi: 1.15, theta: -0.6 }
            },
            {
                id: 'chair', number: '03', name: '转椅', title: '转一圈，换个思路',
                category: '03 / JUST FOR FUN',
                description: '每个房间都需要一点无用的快乐。比如，让椅子认真地转一个圈。',
                meshes: [this.world.topChair.model.group],
                anchor: new THREE.Vector3(0.8, 2.65, -1.5),
                view: { target: new THREE.Vector3(0.8, 1.8, -1.5), radius: 14, phi: 1.18, theta: -0.7 }
            }
        ]
        this.lamp = {
            meshes: [this.world.elgatoLight.model.mesh],
            anchor: new THREE.Vector3(-0.06, 4.59, -4.5),
            activate: () => this.world.ambience.toggleLight('desk')
        }
        this.targets = [...this.items, this.lamp]
        this.hitMeshes = this.targets.flatMap((item) => item.meshes)
        this.setInterface()
        this.setLampSwitch()
        this.setEvents()
    }

    listen(element, type, callback)
    {
        element.addEventListener(type, callback)
        this.listeners.push(() => element.removeEventListener(type, callback))
    }

    setInterface()
    {
        this.panel = document.querySelector('.detail-card')
        this.actionButton = document.querySelector('[data-action]')
        this.status = document.querySelector('[data-action-status]')
        this.discovery = document.querySelector('[data-discovery]')
        this.navButtons = [...document.querySelectorAll('[data-object]')]
        this.resetButtons = [...document.querySelectorAll('[data-reset]')]

        const hotspots = document.querySelector('.hotspots')
        for(const item of this.items)
        {
            item.button = document.createElement('button')
            item.button.className = 'hotspot'
            item.button.setAttribute('aria-label', `探索${item.name}`)
            item.button.setAttribute('aria-pressed', 'false')
            item.button.innerHTML = `<span class="hotspot-marker" aria-hidden="true">${item.number}</span><span class="hotspot-label">${item.name} · 靠近看看</span>`
            hotspots.appendChild(item.button)
            this.listen(item.button, 'click', () => this.select(item))
        }
        for(const button of this.navButtons)
        {
            button.disabled = false
            button.setAttribute('aria-pressed', 'false')
            this.listen(button, 'click', () => this.select(this.items.find((item) => item.id === button.dataset.object)))
        }
        for(const button of this.resetButtons)
        {
            button.disabled = false
            this.listen(button, 'click', () => this.reset())
        }
        this.listen(this.actionButton, 'click', () => this.act())
        this.updateDiscovery()
    }

    setEvents()
    {
        this.listen(this.element, 'pointerdown', (event) =>
        {
            this.pointers.add(event.pointerId)
            if(this.pointers.size > 1)
            {
                if(this.gesture) this.gesture.cancelled = true
                return
            }
            if(event.button !== 0 || event.ctrlKey || event.shiftKey) return
            this.gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, cancelled: false }
        })
        this.listen(this.element, 'pointermove', (event) =>
        {
            if(this.gesture && Math.hypot(event.clientX - this.gesture.x, event.clientY - this.gesture.y) > 6)
                this.gesture.cancelled = true
            const hovering = event.pointerType === 'mouse' && !this.pointers.size && Boolean(this.pick(event))
            this.element.classList.toggle('is-hovering', hovering)
        })
        this.listen(this.element, 'pointerup', (event) =>
        {
            const gesture = this.gesture
            this.pointers.delete(event.pointerId)
            if(gesture && gesture.id === event.pointerId)
            {
                this.gesture = null
                if(!gesture.cancelled && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) <= 6)
                {
                    const item = this.pick(event)
                    if(item) this.select(item)
                }
            }
        })
        this.listen(this.element, 'pointercancel', (event) =>
        {
            this.pointers.delete(event.pointerId)
            this.gesture = null
        })
        this.listen(this.element, 'lostpointercapture', (event) =>
        {
            this.pointers.delete(event.pointerId)
            if(this.gesture && this.gesture.id === event.pointerId) this.gesture = null
        })
        this.listen(this.element, 'pointerleave', () => this.element.classList.remove('is-hovering'))
        this.listen(window, 'blur', () =>
        {
            this.pointers.clear()
            this.gesture = null
        })
        this.listen(window, 'keydown', (event) =>
        {
            if(event.key === 'Escape' && this.active) this.reset()
        })
    }

    setLampSwitch()
    {
        this.lamp.button = document.createElement('button')
        this.lamp.button.className = 'hotspot lamp-hotspot'
        this.lamp.button.innerHTML = '<span class="hotspot-marker" aria-hidden="true">⏻</span><span class="hotspot-label"></span>'
        document.querySelector('.hotspots').appendChild(this.lamp.button)
        this.listen(this.lamp.button, 'click', this.lamp.activate)
        const refresh = () =>
        {
            const on = this.world.ambience.state.lights.desk
            const label = `${on ? '关闭' : '打开'}桌面灯`
            this.lamp.button.setAttribute('aria-label', label)
            this.lamp.button.setAttribute('aria-pressed', String(on))
            this.lamp.button.querySelector('.hotspot-label').textContent = label
        }
        refresh()
        this.listeners.push(this.world.ambience.onChange(refresh))
    }

    pick(event)
    {
        const bounds = this.element.getBoundingClientRect()
        this.pointer.set(
            (event.clientX - bounds.left) / bounds.width * 2 - 1,
            -(event.clientY - bounds.top) / bounds.height * 2 + 1
        )
        this.experience.scene.updateMatrixWorld(true)
        this.raycaster.setFromCamera(this.pointer, this.camera)
        const hit = this.raycaster.intersectObjects(this.hitMeshes, true)[0]
        if(!hit) return null
        return this.targets.find((item) => item.meshes.some((mesh) =>
        {
            let object = hit.object
            while(object)
            {
                if(object === mesh) return true
                object = object.parent
            }
            return false
        }))
    }

    frameItem(item)
    {
        const view = { ...item.view, target: item.view.target.clone() }
        const aspect = this.experience.config.width / this.experience.config.height
        if(aspect < 1)
        {
            view.radius *= Math.min(1.8, 1 / aspect)
            // Reserve the bottom of a portrait viewport for the detail card.
            view.target.y -= 0.7
        }
        this.navigation.focusOn(view)
    }

    select(item)
    {
        if(!item) return
        if(item.activate)
        {
            item.activate()
            return
        }
        if(!this.panel.contains(document.activeElement))
            this.returnFocus = document.activeElement
        this.active = item
        this.selectionVersion++
        this.visited.add(item.id)
        this.frameItem(item)
        this.panel.hidden = false
        document.body.classList.add('is-exploring')
        document.querySelector('#detail-title').textContent = item.title
        document.querySelector('[data-detail-category]').textContent = item.category
        document.querySelector('[data-detail-description]').textContent = item.description
        this.status.textContent = 'Esc 或「全景」回到房间'
        this.actionButton.disabled = false
        this.updateActionLabel()
        this.updateSelection()
        this.updateDiscovery()
        this.actionButton.focus({ preventScroll: true })
    }

    reset()
    {
        const focusWasInPanel = this.panel.contains(document.activeElement)
        this.active = null
        this.selectionVersion++
        this.panel.hidden = true
        document.body.classList.remove('is-exploring')
        this.navigation.resetView()
        this.updateSelection()
        if(focusWasInPanel)
        {
            // Hotspots are hidden during a close-up; use the corresponding persistent nav button.
            const previousItem = this.items.find((item) => item.button === this.returnFocus)
            const returnTo = previousItem
                ? this.navButtons.find((button) => button.dataset.object === previousItem.id)
                : this.returnFocus
            if(returnTo && returnTo.matches('button, a') && !returnTo.hidden)
                returnTo.focus({ preventScroll: true })
            else
                document.querySelector('.overview-button').focus({ preventScroll: true })
        }
    }

    updateSelection()
    {
        for(const item of this.items)
        {
            const selected = this.active === item
            item.button.classList.toggle('is-active', selected)
            item.button.setAttribute('aria-pressed', String(selected))
        }
        for(const button of this.navButtons)
            button.setAttribute('aria-pressed', String(Boolean(this.active && this.active.id === button.dataset.object)))
    }

    updateDiscovery()
    {
        const complete = this.visited.size === this.items.length
        this.discovery.textContent = complete ? '小惊喜，全部发现了' : `已发现 ${this.visited.size} / ${this.items.length}`
        document.querySelectorAll('.discovery-dots i').forEach((dot, index) =>
            dot.classList.toggle('found', this.visited.has(this.items[index].id)))
        if(complete) this.world.fireflies?.unlock()
    }

    updateActionLabel()
    {
        if(!this.active) return
        const labels = {
            screen: this.screensPaused() ? '继续播放  →' : '暂停屏幕  Ⅱ',
            coffee: '给咖啡加点热气  ↑',
            chair: '让椅子转一圈  ↻'
        }
        this.actionButton.textContent = labels[this.active.id]
    }

    async act()
    {
        const item = this.active
        if(!item) return
        if(item.id === 'screen')
        {
            const version = this.selectionVersion
            let restoreFocus = document.activeElement === this.actionButton
            this.actionButton.disabled = true
            const onFocusMoved = () => { restoreFocus = false }
            document.addEventListener('focusin', onFocusMoved)
            const wasPaused = this.screensPaused()
            let results
            try
            {
                results = await Promise.all([this.world.pcScreen, this.world.macScreen].map((screen) =>
                {
                    if(wasPaused) return screen.play()
                    screen.pause()
                    return false
                }))
            }
            finally
            {
                document.removeEventListener('focusin', onFocusMoved)
            }
            if(this.active !== item || version !== this.selectionVersion) return
            this.actionButton.disabled = false
            this.status.textContent = wasPaused
                ? results.every(Boolean) ? '灵感，继续播放。' : '部分视频暂时无法播放，请再试一次。'
                : '给忙碌按一个暂停。'
            this.updateActionLabel()
            if(restoreFocus && document.activeElement === document.body)
                this.actionButton.focus({ preventScroll: true })
        }
        if(item.id === 'coffee')
        {
            this.world.coffeeSteam.puff()
            this.status.textContent = '呼——还是热的。'
        }
        if(item.id === 'chair')
        {
            this.world.topChair.spin()
            this.status.textContent = '快乐有时候就是这么简单。'
        }
    }

    screensPaused()
    {
        return this.world.pcScreen.model.element.paused && this.world.macScreen.model.element.paused
    }

    resize()
    {
        if(this.active) this.frameItem(this.active)
    }

    update()
    {
        const { width, height } = this.experience.config
        for(const item of this.targets)
        {
            this.projected.copy(item.anchor).project(this.camera)
            const outside = this.projected.z < -1 || this.projected.z > 1 || Math.abs(this.projected.x) > 0.94 || Math.abs(this.projected.y) > 0.92
            item.button.hidden = outside || Boolean(this.active && item !== this.lamp)
            if(!item.button.hidden)
            {
                const x = (this.projected.x * 0.5 + 0.5) * width - 22
                const y = (-this.projected.y * 0.5 + 0.5) * height - 22
                item.button.style.transform = `translate(${x}px, ${y}px)`
            }
        }
    }

    destroy()
    {
        this.listeners.forEach((remove) => remove())
        this.items.forEach((item) => item.button.remove())
        this.lamp.button.remove()
        this.coffeeHit.geometry.dispose()
        this.coffeeHit.material.dispose()
        this.experience.scene.remove(this.coffeeHit)
        this.element.classList.remove('is-hovering')
        document.body.classList.remove('is-exploring')
    }
}
