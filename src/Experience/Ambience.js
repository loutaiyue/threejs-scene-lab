import * as THREE from 'three'
import { gsap } from 'gsap'
import Experience from './Experience.js'

const STORAGE_KEY = 'room001.ambience.v1'
const THEMES = {
    warm: {
        name: '暖色放松',
        colors: { tv: '#f8ad69', desk: '#ffc17b', pc: '#d6ae8b' },
        strengths: { tv: 0.75, desk: 1.65, pc: 0.65 },
        lamp: '#ffedcf'
    },
    neon: {
        name: '霓虹游戏',
        colors: { tv: '#ff115e', desk: '#ff6700', pc: '#0082ff' },
        strengths: { tv: 1.47, desk: 1.9, pc: 1.4 },
        lamp: '#f5eeff'
    },
    focus: {
        name: '深夜工作',
        colors: { tv: '#7888b6', desk: '#f6dfba', pc: '#9fc9ff' },
        strengths: { tv: 0.25, desk: 1.1, pc: 0.8 },
        lamp: '#e8f0ff'
    }
}

export function normalizeSettings(value)
{
    const saved = value && typeof value === 'object' ? value : {}
    return {
        time: saved.time === 'day' ? 'day' : 'night',
        theme: typeof saved.theme === 'string' && Object.prototype.hasOwnProperty.call(THEMES, saved.theme) ? saved.theme : 'neon',
        lights: Object.fromEntries(['desk', 'pc', 'tv'].map((id) => [
            id, typeof saved.lights?.[id] === 'boolean' ? saved.lights[id] : true
        ]))
    }
}

export default class Ambience
{
    constructor()
    {
        this.experience = new Experience()
        this.world = this.experience.world
        this.uniforms = this.world.baked.model.material.uniforms
        this.listeners = []
        this.subscribers = new Set()
        this.transition = null
        this.state = this.load()
        this.setInterface()
        this.apply(true)
    }

    load()
    {
        try
        {
            return normalizeSettings(JSON.parse(window.localStorage.getItem(STORAGE_KEY)))
        }
        catch(_error)
        {
            // Private browsing or damaged saved data must not stop the room loading.
            return normalizeSettings(null)
        }
    }

    save()
    {
        try
        {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state))
        }
        catch(_error) { /* The controls still work when storage is unavailable. */ }
    }

    listen(element, type, callback)
    {
        element.addEventListener(type, callback)
        this.listeners.push(() => element.removeEventListener(type, callback))
    }

    setInterface()
    {
        this.trigger = document.querySelector('[data-ambience-toggle]')
        this.panel = document.querySelector('#ambience-panel')
        this.timeButtons = [...document.querySelectorAll('[data-time]')]
        this.themeButtons = [...document.querySelectorAll('[data-theme]')]
        this.lightButtons = [...document.querySelectorAll('[data-light]')]
        this.summary = document.querySelector('[data-ambience-summary]')
        this.announcement = document.querySelector('[data-ambience-status]')
        this.tabs = [...document.querySelectorAll('[data-ambience-tab]')]

        this.listen(this.trigger, 'click', () => this.setOpen(this.panel.hidden))
        this.listen(document.querySelector('[data-ambience-close]'), 'click', () => this.setOpen(false))
        for(const [index, tab] of this.tabs.entries())
        {
            this.listen(tab, 'click', () => this.setTab(tab.dataset.ambienceTab))
            this.listen(tab, 'keydown', (event) =>
            {
                const next = { ArrowRight: (index + 1) % this.tabs.length, ArrowLeft: (index + this.tabs.length - 1) % this.tabs.length, Home: 0, End: this.tabs.length - 1 }[event.key]
                if(next === undefined) return
                event.preventDefault()
                this.setTab(this.tabs[next].dataset.ambienceTab)
                this.tabs[next].focus({ preventScroll: true })
            })
        }
        this.setTab('lighting')
        for(const button of this.timeButtons)
        {
            button.disabled = false
            this.listen(button, 'click', () => this.setTime(button.dataset.time))
        }
        for(const button of this.themeButtons)
        {
            button.disabled = false
            this.listen(button, 'click', () => this.setTheme(button.dataset.theme))
        }
        for(const button of this.lightButtons)
        {
            button.disabled = false
            this.listen(button, 'click', () => this.toggleLight(button.dataset.light))
        }
        this.listen(window, 'keydown', (event) =>
        {
            if(event.key === 'Escape' && !this.panel.hidden)
            {
                // Close the foreground controls before dismissing a room close-up.
                event.stopImmediatePropagation()
                this.setOpen(false)
            }
        })
        this.listen(document, 'pointerdown', (event) =>
        {
            if(!this.panel.hidden && !event.target.closest('.ambience')) this.setOpen(false, false)
        })
        this.setOpen(false, false)
        this.trigger.disabled = false
    }

    setOpen(open, restoreFocus = true)
    {
        const focusWasInside = this.panel.contains(document.activeElement)
        this.panel.hidden = !open
        this.trigger.setAttribute('aria-expanded', String(open))
        document.body.classList.toggle('ambience-open', open)
        if(!open && restoreFocus && focusWasInside) this.trigger.focus({ preventScroll: true })
    }

    setTab(name)
    {
        if(!this.tabs.some((tab) => tab.dataset.ambienceTab === name)) return
        for(const tab of this.tabs)
        {
            const selected = tab.dataset.ambienceTab === name
            tab.setAttribute('aria-selected', String(selected))
            tab.tabIndex = selected ? 0 : -1
            document.querySelector(`#${tab.dataset.ambienceTab}-controls`).hidden = !selected
        }
        this.panel.scrollTop = 0
    }

    setTime(time)
    {
        if(!['day', 'night'].includes(time) || this.state.time === time) return
        this.state.time = time
        this.apply()
    }

    setTheme(theme)
    {
        if(!Object.prototype.hasOwnProperty.call(THEMES, theme) || this.state.theme === theme) return
        this.state.theme = theme
        this.apply()
    }

    toggleLight(id)
    {
        if(!Object.prototype.hasOwnProperty.call(this.state.lights, id)) return
        this.state.lights[id] = !this.state.lights[id]
        this.apply()
    }

    onChange(callback)
    {
        this.subscribers.add(callback)
        return () => this.subscribers.delete(callback)
    }

    apply(immediate = false)
    {
        if(this.transition) this.transition.kill()
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        const duration = immediate || reducedMotion ? 0 : 1.1
        this.transition = duration ? gsap.timeline({ defaults: { duration, ease: 'sine.inOut' } }) : null
        const animate = (target, values) =>
        {
            // Avoid zero-duration GSAP timelines, including when restoring saved settings.
            if(this.transition) this.transition.to(target, values, 0)
            else Object.assign(target, values)
        }
        const theme = THEMES[this.state.theme]
        animate(this.uniforms.uNightMix, { value: this.state.time === 'night' ? 1 : 0 })
        animate(this.uniforms.uNeutralMix, { value: 0 })

        for(const id of ['tv', 'desk', 'pc'])
        {
            const prefix = `uLight${id[0].toUpperCase()}${id.slice(1)}`
            const color = new THREE.Color(theme.colors[id])
            const strength = this.state.lights[id] ? theme.strengths[id] * (this.state.time === 'day' ? 0.35 : 1) : 0
            animate(this.uniforms[`${prefix}Color`].value, { r: color.r, g: color.g, b: color.b })
            animate(this.uniforms[`${prefix}Strength`], { value: strength })
            this.world.baked.colors[id] = theme.colors[id]
        }
        const lampColor = new THREE.Color(this.state.lights.desk ? theme.lamp : '#17191f')
        animate(this.world.elgatoLight.model.mesh.material.color,
            { r: lampColor.r, g: lampColor.g, b: lampColor.b })
        this.save()
        this.updateInterface()
        this.subscribers.forEach((callback) => callback(this.state))
    }

    updateInterface()
    {
        for(const button of this.timeButtons)
            button.setAttribute('aria-pressed', String(button.dataset.time === this.state.time))
        for(const button of this.themeButtons)
            button.setAttribute('aria-pressed', String(button.dataset.theme === this.state.theme))
        for(const button of this.lightButtons)
        {
            const enabled = this.state.lights[button.dataset.light]
            button.setAttribute('aria-pressed', String(enabled))
            button.querySelector('.light-state').textContent = enabled ? '已开' : '已关'
        }
        const time = this.state.time === 'day' ? '白天' : '夜晚'
        this.summary.textContent = `${time} · ${THEMES[this.state.theme].name}`
        const enabledCount = Object.values(this.state.lights).filter(Boolean).length
        this.announcement.textContent = `${time}，${THEMES[this.state.theme].name}，${enabledCount} 盏氛围灯亮着。`
        this.trigger.querySelector('[data-time-icon]').textContent = this.state.time === 'day' ? '☀' : '☾'
    }

    destroy()
    {
        if(this.transition) this.transition.kill()
        this.listeners.forEach((remove) => remove())
        this.subscribers.clear()
        document.body.classList.remove('ambience-open')
    }
}
