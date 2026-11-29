import * as THREE from 'three'

import Time from './Utils/Time.js'
import Sizes from './Utils/Sizes.js'

import Renderer from './Renderer.js'
import Camera from './Camera.js'
import Navigation from './Navigation.js'

export default class Experience
{
    static instance

    constructor(_options = {})
    {
        if(Experience.instance)
        {
            return Experience.instance
        }
        Experience.instance = this

        // Options
        this.targetElement = _options.targetElement
        const {
            WorldClass,
            ResourcesClass,
            assetGroups = [],
            debugTools,
            camera,
            navigation
        } = _options.sceneOptions || {}

        this.debugTools = debugTools

        if(!this.targetElement)
        {
            console.warn('Missing \'targetElement\' property')
            return
        }

        this.time = new Time()
        this.sizes = new Sizes()
        this.setConfig()
        this.setStats()
        this.setDebug()
        this.setScene()
        this.setCamera(camera)
        this.setRenderer()
        if(assetGroups.length) this.setResources(assetGroups, ResourcesClass)
        this.setNavigation(navigation)
        this.setWorld(WorldClass)
        
        this.sizes.on('resize', () =>
        {
            this.resize()
        })

        this.update()
    }

    // static getInstance(_options = {})
    // {
    //     console.log(Experience.instance)
    //     if(Experience.instance)
    //     {
    //         return Experience.instance
    //     }
        
    //     console.log('create')
    //     Experience.instance = new Experience(_options)
        
    //     return Experience.instance
    // }

    setConfig()
    {
        this.config = {}
    
        // Pixel ratio
        this.config.pixelRatio = Math.min(Math.max(window.devicePixelRatio, 1), 2)

        // Width and height
        const boundings = this.targetElement.getBoundingClientRect()
        this.config.width = boundings.width
        this.config.height = boundings.height || window.innerHeight
        this.config.smallestSide = Math.min(this.config.width, this.config.height)
        this.config.largestSide = Math.max(this.config.width, this.config.height)
        
        // Debug
        this.config.debug = Boolean(this.debugTools)
    }

    setStats()
    {
        if(this.config.debug)
        {
            this.stats = new this.debugTools.Stats(true)
        }
    }

    setDebug()
    {
        if(this.config.debug)
        {
            this.debug = new this.debugTools.Pane()
            this.debug.containerElem_.style.width = '320px'
        }
    }
    
    setScene()
    {
        this.scene = new THREE.Scene()
    }

    setCamera(options)
    {
        this.camera = new Camera(options)
    }

    setRenderer()
    {
        this.renderer = new Renderer({ rendererInstance: this.rendererInstance })

        this.targetElement.appendChild(this.renderer.instance.domElement)
    }

    setResources(assetGroups, ResourcesClass)
    {
        this.resources = new ResourcesClass(assetGroups)
        this.resources.on?.('error', (resource, error) =>
        {
            console.error('Unable to load room resource', resource.source, error)
            this.failed = true
            this.time.stop()
            this.renderer.destroy()
            this.targetElement.removeAttribute('aria-busy')
            this.targetElement.setAttribute('data-scene-state', 'error')
            this.targetElement.setAttribute('role', 'alert')
            this.targetElement.textContent = '暂时无法打开这个场景，请刷新页面重试。'
        })
    }

    setWorld(WorldClass)
    {
        this.world = new WorldClass()
    }

    setNavigation(options)
    {
        this.navigation = new Navigation(options)
    }

    update()
    {
        if(this.failed) return
        if(this.stats)
            this.stats.update()
        
        if(this.navigation)
            this.navigation.update()

        this.camera.update()

        if(this.world)
            this.world.update()

        if(this.renderer)
            this.renderer.update()

        window.requestAnimationFrame(() =>
        {
            this.update()
        })
    }

    resize()
    {
        // Config
        const boundings = this.targetElement.getBoundingClientRect()
        this.config.width = boundings.width
        this.config.height = boundings.height
        this.config.smallestSide = Math.min(this.config.width, this.config.height)
        this.config.largestSide = Math.max(this.config.width, this.config.height)

        this.config.pixelRatio = Math.min(Math.max(window.devicePixelRatio, 1), 2)

        if(this.navigation)
            this.navigation.resize()

        if(this.camera)
            this.camera.resize()

        if(this.renderer)
            this.renderer.resize()

        if(this.world)
            this.world.resize()
    }

    destroy()
    {
        
    }
}
