import * as THREE from 'three'
import Experience from './Experience.js'
import Baked from './Baked.js'
import GoogleLeds from './GoogleLeds.js'
import LoupedeckButtons from './LoupedeckButtons.js'
import CoffeeSteam from './CoffeeSteam.js'
import TopChair from './TopChair.js'
import ElgatoLight from './ElgatoLight.js'
import BouncingLogo from './BouncingLogo.js'
import Screen from './Screen.js'
import Exploration from './Exploration.js'
import Ambience from './Ambience.js'
import RoomEnvironment from './RoomEnvironment.js'
import Fireflies from './Fireflies.js'

export default class World
{
    constructor(_options)
    {
        this.experience = new Experience()
        this.config = this.experience.config
        this.scene = this.experience.scene
        this.resources = this.experience.resources
        this.destroyed = false
        
        this.resources.on('groupEnd.room', (_group) =>
        {
            if(this.destroyed) return
            if(_group.name === 'base')
            {
                this.setBaked()
                this.setGoogleLeds()
                this.setLoupedeckButtons()
                this.setCoffeeSteam()
                this.setTopChair()
                this.setElgatoLight()
                this.setBouncingLogo()
                this.setScreens()
                this.ambience = new Ambience()
                this.environment = new RoomEnvironment(this.experience)
                this.fireflies = new Fireflies(this.experience)
                this.exploration = new Exploration()
            }
        })
    }

    setBaked()
    {
        this.baked = new Baked()
    }

    setGoogleLeds()
    {
        this.googleLeds = new GoogleLeds()
    }

    setLoupedeckButtons()
    {
        this.loupedeckButtons = new LoupedeckButtons()
    }

    setCoffeeSteam()
    {
        this.coffeeSteam = new CoffeeSteam()
    }

    setTopChair()
    {
        this.topChair = new TopChair()
    }

    setElgatoLight()
    {
        this.elgatoLight = new ElgatoLight()
    }

    setBouncingLogo()
    {
        this.bouncingLogo = new BouncingLogo()
    }

    setScreens()
    {
        this.pcScreen = new Screen(
            this.resources.items.pcScreenModel.scene.children[0],
            '/assets/videoPortfolio.mp4'
        )
        this.macScreen = new Screen(
            this.resources.items.macScreenModel.scene.children[0],
            '/assets/videoStream.mp4'
        )
    }

    resize()
    {
        if(this.destroyed) return
        if(this.exploration) this.exploration.resize()
    }

    update()
    {
        if(this.destroyed) return
        if(this.googleLeds)
            this.googleLeds.update()

        if(this.loupedeckButtons)
            this.loupedeckButtons.update()

        if(this.coffeeSteam)
            this.coffeeSteam.update()

        if(this.topChair)
            this.topChair.update()

        if(this.bouncingLogo)
            this.bouncingLogo.update()

        if(this.exploration)
            this.exploration.update()

        if(this.environment)
            this.environment.update()

        if(this.fireflies)
            this.fireflies.update()
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        this.resources.off('groupEnd.room')
        if(this.pcScreen) this.pcScreen.destroy()
        if(this.macScreen) this.macScreen.destroy()
        if(this.exploration) this.exploration.destroy()
        if(this.ambience) this.ambience.destroy()
        if(this.environment) this.environment.destroy()
        if(this.fireflies) this.fireflies.destroy()
        this.resources.destroy()
    }
}
