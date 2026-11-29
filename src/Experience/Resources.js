import * as THREE from 'three'
import EventEmitter from './Utils/EventEmitter.js'
import Loader from './Utils/Loader.js'

export default class Resources extends EventEmitter
{
    constructor(_assets)
    {
        super()

        // Items (will contain every resources)
        this.items = {}
        this.destroyed = false

        // Loader
        this.loader = new Loader()

        this.groups = {}
        this.groups.assets = [..._assets]
        this.groups.loaded = []
        this.groups.current = null

        // Loader file end event
        this.loader.on('fileEnd', (_resource, _data) =>
        {
            if(this.destroyed) return
            let data = _data

            // Convert to texture
            if(_resource.type === 'texture')
            {
                if(!(data instanceof THREE.Texture))
                {
                    data = new THREE.Texture(_data)
                }
                data.needsUpdate = true
            }

            this.items[_resource.name] = data

            // Progress and event
            this.groups.current.loaded++
            this.trigger('progress', [this.groups.current, _resource, data])
        })

        this.loader.on('error', (resource, error) =>
        {
            this.groups.current.failed = true
            this.trigger('error', [resource, error])
        })

        // Loader all end event
        this.loader.on('end', () =>
        {
            if(this.destroyed) return
            this.groups.loaded.push(this.groups.current)
            
            // Trigger
            if(!this.groups.current.failed) this.trigger('groupEnd', [this.groups.current])

            if(!this.groups.current.failed && this.groups.assets.length > 0)
            {
                this.loadNextGroup()
            }
            else
            {
                this.loader.releaseDecoders()
                if(!this.groups.current.failed) this.trigger('end')
            }
        })

        if(this.groups.assets.length) this.loadNextGroup()
        else this.loader.releaseDecoders()
    }

    loadNextGroup()
    {
        this.groups.current = this.groups.assets.shift()
        this.groups.current.toLoad = this.groups.current.items.length
        this.groups.current.loaded = 0

        this.loader.load(this.groups.current.items)
    }

    createInstancedMeshes(_children, _groups)
    {
        // Groups
        const groups = []

        for(const _group of _groups)
        {
            groups.push({
                name: _group.name,
                regex: _group.regex,
                meshesGroups: [],
                instancedMeshes: []
            })
        }

        // Result
        const result = {}

        for(const _group of groups)
        {
            result[_group.name] = _group.instancedMeshes
        }

        return result
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.loader.destroy()
        for(const _itemKey in this.items)
        {
            const item = this.items[_itemKey]
            if(item instanceof THREE.Texture)
            {
                item.dispose()
            }
        }
        this.items = {}
        this.callbacks = { base: {} }
    }
}
