import * as THREE from 'three'
import Experience from './Experience.js'
import normalizeWheel from 'normalize-wheel'

export default class Navigation
{
    constructor(options = {})
    {
        this.experience = new Experience()
        this.targetElement = this.experience.targetElement
        this.camera = this.experience.camera
        this.config = this.experience.config
        this.time = this.experience.time
        this.isFocused = false
        this.pointers = new Map()
        this.options = options

        this.setView()
        this.resize()
        this.snapView()
        this.setEvents()
    }

    setView()
    {
        this.overviewRadius = this.options.radius || 38
        this.portraitRatio = this.options.portraitRatio || 1.15
        this.maxRadius = this.options.maxRadius || 130
        this.overviewMinRadius = this.options.minRadius || 10
        const spherical = new THREE.Spherical(this.overviewRadius, this.options.phi ?? Math.PI * 0.35, this.options.theta ?? - Math.PI * 0.25)
        const target = this.options.target ? new THREE.Vector3(...this.options.target) : new THREE.Vector3(0, 2, 0)
        this.initialView = { spherical: spherical.clone(), target: target.clone() }
        this.view = {
            spherical: {
                value: spherical,
                smoothed: spherical.clone(),
                smoothing: 0.005,
                limits: {
                    radius: { min: this.overviewMinRadius, max: 50 },
                    phi: { min: 0.01, max: Math.PI * 0.5 },
                    theta: this.options.thetaLimits || { min: - Math.PI * 0.5, max: 0 }
                }
            },
            target: {
                value: target,
                smoothed: target.clone(),
                smoothing: 0.005,
                limits: this.options.targetLimits || {
                    x: { min: - 4, max: 4 },
                    y: { min: 1, max: 6 },
                    z: { min: - 4, max: 4 }
                }
            },
            drag: { delta: new THREE.Vector2(), sensitivity: 1 },
            pan: new THREE.Vector2(),
            zoom: { delta: 0, sensitivity: 0.01 }
        }
        this.up = new THREE.Vector3()
        this.right = new THREE.Vector3()
        this.position = new THREE.Vector3()
    }

    setEvents()
    {
        this.previousTouchAction = this.targetElement.style.touchAction
        this.targetElement.style.touchAction = 'none'
        this.onPointerDown = (event) =>
        {
            if(event.target.closest('button, a, input, select, textarea, [data-no-navigation]'))
                return

            if(event.pointerType === 'mouse' && event.button > 2)
                return

            this.pointers.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
                pan: event.button === 1 || event.button === 2 || event.ctrlKey || event.shiftKey
            })
            this.targetElement.setPointerCapture(event.pointerId)
        }

        this.onPointerMove = (event) =>
        {
            const pointer = this.pointers.get(event.pointerId)
            if(!pointer)
                return

            const deltaX = event.clientX - pointer.x
            const deltaY = event.clientY - pointer.y
            if(this.pointers.size > 1)
            {
                const other = Array.from(this.pointers.entries()).find(([id]) => id !== event.pointerId)[1]
                const previousDistance = Math.hypot(pointer.x - other.x, pointer.y - other.y)
                const distance = Math.hypot(event.clientX - other.x, event.clientY - other.y)
                this.view.zoom.delta += (previousDistance - distance) * 2
                this.view.pan.x += deltaX * 0.5
                this.view.pan.y += deltaY * 0.5
            }
            else if(pointer.pan)
            {
                this.view.pan.x += deltaX
                this.view.pan.y += deltaY
            }
            else
            {
                this.view.drag.delta.x += deltaX
                this.view.drag.delta.y += deltaY
            }

            pointer.x = event.clientX
            pointer.y = event.clientY
        }

        this.onPointerEnd = (event) =>
        {
            this.pointers.delete(event.pointerId)
            if(this.targetElement.hasPointerCapture(event.pointerId))
                this.targetElement.releasePointerCapture(event.pointerId)
        }

        this.onWheel = (event) =>
        {
            if(event.target.closest('button, a, input, select, textarea, [data-no-navigation]'))
                return

            event.preventDefault()
            this.view.zoom.delta += normalizeWheel(event).pixelY
        }
        this.onContextMenu = (event) => event.preventDefault()
        this.onBlur = () =>
        {
            for(const id of this.pointers.keys())
            {
                if(this.targetElement.hasPointerCapture(id))
                    this.targetElement.releasePointerCapture(id)
            }
            this.pointers.clear()
            this.clearDeltas()
        }

        this.targetElement.addEventListener('pointerdown', this.onPointerDown)
        this.targetElement.addEventListener('pointermove', this.onPointerMove)
        this.targetElement.addEventListener('pointerup', this.onPointerEnd)
        this.targetElement.addEventListener('pointercancel', this.onPointerEnd)
        this.targetElement.addEventListener('lostpointercapture', this.onPointerEnd)
        this.targetElement.addEventListener('wheel', this.onWheel, { passive: false })
        this.targetElement.addEventListener('contextmenu', this.onContextMenu)
        window.addEventListener('blur', this.onBlur)
    }

    clearDeltas()
    {
        this.view.drag.delta.set(0, 0)
        this.view.pan.set(0, 0)
        this.view.zoom.delta = 0
    }

    focusOn({ target, radius = 8, phi, theta })
    {
        this.clearDeltas()
        this.isFocused = true
        this.view.spherical.limits.radius.min = 4
        this.view.target.value.copy(target)
        this.view.spherical.value.radius = radius
        if(phi !== undefined)
            this.view.spherical.value.phi = phi
        if(theta !== undefined)
            this.view.spherical.value.theta = theta

        if(this.prefersReducedMotion())
            this.snapView()
    }

    resetView()
    {
        this.clearDeltas()
        this.isFocused = false
        this.view.spherical.limits.radius.min = this.overviewMinRadius || 10
        this.view.spherical.value.copy(this.initialView.spherical)
        this.view.target.value.copy(this.initialView.target)

        if(this.prefersReducedMotion())
            this.snapView()
    }

    prefersReducedMotion()
    {
        return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    snapView()
    {
        this.view.spherical.smoothed.copy(this.view.spherical.value)
        this.view.target.smoothed.copy(this.view.target.value)
    }

    resize()
    {
        const aspect = Math.max(this.config.width, 1) / Math.max(this.config.height, 1)
        // Preserve the room's horizontal framing in portrait, leaving enough room
        // for the model behind the target before the camera's 150-unit far plane.
        const radius = Math.min(this.maxRadius || 130, (this.overviewRadius || 38) * Math.max(1, (this.portraitRatio || 1.15) / aspect))
        this.initialView.spherical.radius = radius
        this.view.spherical.limits.radius.max = Math.min(this.maxRadius || 130, Math.max(50, radius * 1.4))

        if(!this.isFocused)
        {
            this.clearDeltas()
            this.view.spherical.value.radius = radius
            if(this.prefersReducedMotion())
                this.snapView()
        }
    }

    update()
    {
        const spherical = this.view.spherical
        spherical.value.radius += this.view.zoom.delta * this.view.zoom.sensitivity
        spherical.value.theta -= this.view.drag.delta.x * this.view.drag.sensitivity / Math.max(this.config.smallestSide, 1)
        spherical.value.phi -= this.view.drag.delta.y * this.view.drag.sensitivity / Math.max(this.config.smallestSide, 1)
        for(const key of ['radius', 'phi', 'theta'])
        {
            const limit = spherical.limits[key]
            spherical.value[key] = THREE.MathUtils.clamp(spherical.value[key], limit.min, limit.max)
        }

        if(this.view.pan.lengthSq() > 0)
        {
            // Scale pan movement with the viewing distance for precise close-up control.
            const sensitivity = spherical.value.radius / 3000
            const quaternion = this.camera.modes.default.instance.quaternion
            this.up.set(0, 1, 0).applyQuaternion(quaternion).multiplyScalar(this.view.pan.y * sensitivity)
            this.right.set(- 1, 0, 0).applyQuaternion(quaternion).multiplyScalar(this.view.pan.x * sensitivity)
            this.view.target.value.add(this.up).add(this.right)
            for(const axis of ['x', 'y', 'z'])
            {
                const limit = this.view.target.limits[axis]
                this.view.target.value[axis] = THREE.MathUtils.clamp(this.view.target.value[axis], limit.min, limit.max)
            }
        }
        this.clearDeltas()

        // Exponential damping stays smooth at different frame rates and cannot overshoot.
        const sphericalBlend = 1 - Math.exp(- spherical.smoothing * this.time.delta)
        const targetBlend = 1 - Math.exp(- this.view.target.smoothing * this.time.delta)
        for(const key of ['radius', 'phi', 'theta'])
            spherical.smoothed[key] += (spherical.value[key] - spherical.smoothed[key]) * sphericalBlend
        this.view.target.smoothed.lerp(this.view.target.value, targetBlend)

        this.position.setFromSpherical(spherical.smoothed).add(this.view.target.smoothed)
        this.camera.modes.default.instance.position.copy(this.position)
        this.camera.modes.default.instance.lookAt(this.view.target.smoothed)
    }

    destroy()
    {
        this.onBlur()
        this.targetElement.style.touchAction = this.previousTouchAction
        this.targetElement.removeEventListener('pointerdown', this.onPointerDown)
        this.targetElement.removeEventListener('pointermove', this.onPointerMove)
        this.targetElement.removeEventListener('pointerup', this.onPointerEnd)
        this.targetElement.removeEventListener('pointercancel', this.onPointerEnd)
        this.targetElement.removeEventListener('lostpointercapture', this.onPointerEnd)
        this.targetElement.removeEventListener('wheel', this.onWheel)
        this.targetElement.removeEventListener('contextmenu', this.onContextMenu)
        window.removeEventListener('blur', this.onBlur)
    }
}
