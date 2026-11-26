import * as THREE from 'three'
import { gsap } from 'gsap'

import Experience from './Experience.js'

export default class TopChair
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources
        this.debug = this.experience.debug
        this.scene = this.experience.scene
        this.world = this.experience.world
        this.time = this.experience.time
        this.animation = { rotation: 0 }
        this.spinTween = null

        this.setModel()
    }

    setModel()
    {
        this.model = {}

        this.model.group = this.resources.items.topChairModel.scene.children[0]
        this.scene.add(this.model.group)
        
        this.model.group.traverse((_child) =>
        {
            if(_child instanceof THREE.Mesh)
            {
                _child.material = this.world.baked.model.material
            }
        })
    }

    spin()
    {
        if(this.spinTween)
            return false

        this.spinTween = gsap.to(this.animation, {
            rotation: Math.PI * 2,
            duration: 1.8,
            ease: 'power2.inOut',
            onComplete: () =>
            {
                this.animation.rotation = 0
                this.spinTween = null
            }
        })

        return true
    }

    update()
    {
        this.model.group.rotation.y = Math.sin(this.time.elapsed * 0.0005) * 0.5 + this.animation.rotation
    }

    destroy()
    {
        if(this.spinTween)
            this.spinTween.kill()

        this.scene.remove(this.model.group)
    }
}
