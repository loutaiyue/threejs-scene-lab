import * as THREE from 'three'

/** Shared gesture handling and accessible detail navigation for procedural scenes. */
export default class SceneExploration
{
    constructor({ experience, hud, prefix, items, onAction, onSelect = () => {} })
    {
        this.experience = experience
        this.hud = hud
        this.prefix = prefix
        this.items = items
        this.onAction = onAction
        this.onSelect = onSelect
        this.listeners = []
        this.active = null
        this.destroyed = false
        this.projected = new THREE.Vector3()
        this.pointer = new THREE.Vector2()
        this.raycaster = new THREE.Raycaster()
        const find = (name) => hud.querySelector('[data-' + prefix + '-' + name + ']')
        this.panel = find('panel')
        this.title = find('title')
        this.category = find('category')
        this.description = find('description')
        this.actionButton = find('action')
        this.status = find('status')
        this.panel.id = prefix + '-detail-panel'
        this.hitTargets = []
        for(const item of items)
        {
            item.marker = hud.querySelector('[data-' + prefix + '-marker="' + item.id + '"]')
            item.nav = hud.querySelector('[data-' + prefix + '-focus="' + item.id + '"]')
            for(const button of [item.marker, item.nav])
            {
                button.setAttribute('aria-controls', this.panel.id)
                this.listen(button, 'click', () => this.select(item.id))
            }
            for(const mesh of Array.isArray(item.meshes) ? item.meshes : item.meshes ? [item.meshes] : [])
            {
                mesh.userData.explorationId = item.id
                this.hitTargets.push(mesh)
            }
        }
        for(const button of hud.querySelectorAll('[data-' + prefix + '-reset]')) this.listen(button, 'click', () => this.reset())
        this.listen(this.actionButton, 'click', () => { if(this.active && !this.actionButton.disabled) this.onAction(this.active.id) })
        this.setEvents()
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
            while(object && !object.userData.explorationId) object = object.parent
            if(object) this.select(object.userData.explorationId)
        })
        const cancel = (event) => { pointers.delete(event.pointerId); gesture = null }
        this.listen(element, 'pointercancel', cancel)
        this.listen(element, 'lostpointercapture', cancel)
        this.listen(window, 'blur', () => { pointers.clear(); gesture = null })
        this.listen(window, 'keydown', (event) =>
        {
            if(event.key !== 'Escape') return
            const switcher = this.hud.querySelector('.scene-switcher')
            if(switcher && switcher.open) { switcher.open = false; switcher.querySelector('summary').focus(); return }
            if(this.active) this.reset()
        })
    }

    viewFor(item)
    {
        const aspect = this.experience.config.width / Math.max(1, this.experience.config.height)
        const view = item.view
        return { ...view, target: view.target ? view.target.clone() : item.anchor.clone(), radius: view.radius * Math.max(1, 0.8 / aspect) }
    }

    select(id)
    {
        const item = this.items.find((item) => item.id === id)
        if(!item || this.destroyed) return
        this.active = item
        this.panel.hidden = false
        this.title.textContent = item.title
        this.category.textContent = item.category
        this.description.textContent = item.description
        this.status.textContent = ''
        this.experience.navigation.focusOn(this.viewFor(item))
        for(const target of this.items)
            for(const button of [target.nav, target.marker]) button.setAttribute('aria-pressed', String(target === item))
        this.hud.classList.add('is-focused')
        this.onSelect(item.id)
        this.actionButton.focus({ preventScroll: true })
    }

    reset()
    {
        const previous = this.active
        this.active = null
        this.panel.hidden = true
        this.hud.classList.remove('is-focused')
        this.experience.navigation.resetView()
        for(const item of this.items)
            for(const button of [item.nav, item.marker]) button.setAttribute('aria-pressed', 'false')
        if(previous) previous.nav.focus({ preventScroll: true })
    }

    resize()
    {
        if(this.active) this.experience.navigation.focusOn(this.viewFor(this.active))
    }

    update()
    {
        const { width, height } = this.experience.config
        for(const item of this.items)
        {
            this.projected.copy(item.anchor).project(this.experience.camera.instance)
            const outside = this.projected.z < -1 || this.projected.z > 1 || Math.abs(this.projected.x) > 0.91 || Math.abs(this.projected.y) > 0.82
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
    }
}
