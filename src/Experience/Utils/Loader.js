import EventEmitter from './EventEmitter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

export default class Loader extends EventEmitter
{
    constructor()
    {
        super()
        this.toLoad = 0
        this.loaded = 0
        this.items = {}
        this.destroyed = false
        this.pendingModels = 0
        this.releaseRequested = false
        this.setLoaders()
    }

    setLoaders()
    {
        this.dracoLoader = new DRACOLoader()
        this.dracoLoader.setDecoderPath('draco/')
        this.dracoLoader.setDecoderConfig({ type: 'js' })
        this.dracoLoader.setWorkerLimit(2)
        const gltfLoader = new GLTFLoader()
        gltfLoader.setDRACOLoader(this.dracoLoader)
        this.loaders = [
            {
                extensions: ['jpg', 'png'],
                action: (resource) =>
                {
                    const image = new Image()
                    image.addEventListener('load', () => this.fileLoadEnd(resource, image), { once: true })
                    image.addEventListener('error', () => this.fileLoadError(resource, new Error('Image could not be loaded')), { once: true })
                    image.src = resource.source
                }
            },
            {
                extensions: ['glb', 'gltf'],
                action: (resource) =>
                {
                    this.pendingModels++
                    let settled = false
                    const complete = (data, error) =>
                    {
                        if(settled) return
                        settled = true
                        this.pendingModels--
                        // In-flight parses must finish before terminating their shared workers.
                        if(this.releaseRequested) this.releaseDecoders()
                        if(error) this.fileLoadError(resource, error)
                        else this.fileLoadEnd(resource, data)
                    }
                    try { gltfLoader.load(resource.source, data => complete(data), undefined, error => complete(undefined, error)) }
                    catch(error) { complete(undefined, error) }
                }
            }
        ]
    }

    load(resources = [])
    {
        if(this.destroyed) return
        if(this.releaseRequested) throw new Error('Resource loading has already completed')
        const requests = resources.map(resource =>
        {
            const extension = resource.source.split('.').pop().toLowerCase()
            const loader = this.loaders.find(loader => loader.extensions.includes(extension))
            if(!loader) throw new Error('Unsupported resource: ' + resource.source)
            return { resource, loader }
        })
        this.toLoad += requests.length
        for(const { resource, loader } of requests) loader.action(resource)
        if(!requests.length) this.trigger('end')
    }

    fileLoadEnd(resource, data)
    {
        this.loaded++
        if(!this.destroyed)
        {
            this.items[resource.name] = data
            this.trigger('fileEnd', [resource, data])
            if(this.loaded === this.toLoad) this.trigger('end')
        }
    }

    fileLoadError(resource, error)
    {
        this.loaded++
        if(!this.destroyed)
        {
            this.trigger('error', [resource, error])
            if(this.loaded === this.toLoad) this.trigger('end')
        }
    }

    releaseDecoders()
    {
        this.releaseRequested = true
        if(this.pendingModels || !this.dracoLoader) return
        const decoder = this.dracoLoader
        this.dracoLoader = null
        decoder.dispose()
        // Three r130 terminates workers but does not revoke this generated URL.
        if(decoder.workerSourceURL) URL.revokeObjectURL(decoder.workerSourceURL)
        decoder.workerSourceURL = ''
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.releaseDecoders()
        this.items = {}
        this.callbacks = { base: {} }
    }
}
