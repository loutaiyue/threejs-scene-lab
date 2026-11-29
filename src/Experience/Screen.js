import * as THREE from 'three'

import Experience from './Experience.js'

export default class Screen
{
    constructor(_mesh, _sourcePath)
    {
        this.experience = new Experience()
        this.resources = this.experience.resources
        this.debug = this.experience.debug
        this.scene = this.experience.scene
        this.world = this.experience.world

        this.mesh = _mesh
        this.sourcePath = _sourcePath
        this.destroyed = false
        this.playbackRequest = 0
        this.wantsPlayback = true
        this.document = document
        this.onVisibilityChange = () => this.syncVisibility()

        this.setModel()
        this.document.addEventListener('visibilitychange', this.onVisibilityChange)
    }

    setModel()
    {
        this.model = {}

        // Element
        this.model.element = document.createElement('video')
        this.model.element.muted = true
        this.model.element.loop = true
        this.model.element.controls = true
        this.model.element.playsInline = true
        this.model.element.autoplay = !this.document.hidden
        this.model.element.src = this.sourcePath
        this.play()

        // Texture
        this.model.texture = new THREE.VideoTexture(this.model.element)
        this.model.texture.encoding = THREE.sRGBEncoding

        // Material
        this.model.material = new THREE.MeshBasicMaterial({
            map: this.model.texture
        })

        // Mesh
        this.model.mesh = this.mesh
        this.model.mesh.material = this.model.material
        this.scene.add(this.model.mesh)
    }

    async play()
    {
        if(this.destroyed)
            return false

        const request = ++this.playbackRequest
        this.wantsPlayback = true
        if(this.document?.hidden) return false

        try
        {
            await this.model.element.play()
        }
        catch(_error)
        {
            // Autoplay may be blocked; the user can retry through the interaction button.
            if(request === this.playbackRequest && !this.document?.hidden)
                this.wantsPlayback = false
        }

        if(this.destroyed || this.document?.hidden || !this.wantsPlayback)
        {
            this.model.element.pause()
            return false
        }
        return request === this.playbackRequest && !this.model.element.paused
    }

    syncVisibility()
    {
        if(this.destroyed) return
        if(this.document.hidden)
        {
            this.playbackRequest++
            this.model.element.pause()
        }
        else if(this.wantsPlayback) this.play()
    }

    async togglePlayback()
    {
        if(this.destroyed)
            return false

        if(this.wantsPlayback || !this.model.element.paused)
        {
            this.pause()
            return false
        }

        return this.play()
    }

    pause()
    {
        if(this.destroyed) return
        this.playbackRequest++
        this.wantsPlayback = false
        this.model.element.pause()
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.playbackRequest++
        this.wantsPlayback = false
        this.document.removeEventListener('visibilitychange', this.onVisibilityChange)
        this.model.element.pause()
        this.model.element.removeAttribute('src')
        this.model.element.load()
        this.model.texture.dispose()
        this.model.material.dispose()
        this.scene.remove(this.model.mesh)
    }
}
