import Weather from './Weather.js'
import Soundscape from './Soundscape.js'

const STORAGE_KEY = 'room001.environment.v1'
const WEATHER_NAMES = { clear: '晴朗', rain: '下雨', snow: '飘雪' }

export function normalizeEnvironment(value)
{
    const saved = value && typeof value === 'object' ? value : {}
    return {
        weather: typeof saved.weather === 'string' && Object.prototype.hasOwnProperty.call(WEATHER_NAMES, saved.weather) ? saved.weather : 'clear',
        volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.round(Math.max(0, Math.min(100, saved.volume))) : 35
    }
}

export default class RoomEnvironment
{
    constructor(experience)
    {
        this.experience = experience
        this.listeners = []
        this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
        this.state = this.load()
        this.weather = new Weather(experience)
        this.sound = new Soundscape({ onChange: () => this.updateInterface() })
        this.setInterface()
        this.apply()
        this.sound.setHidden(document.hidden)
    }

    load()
    {
        try { return normalizeEnvironment(JSON.parse(window.localStorage.getItem(STORAGE_KEY))) }
        catch(_error) { return normalizeEnvironment(null) }
    }

    listen(element, event, callback)
    {
        element.addEventListener(event, callback)
        this.listeners.push(() => element.removeEventListener(event, callback))
    }

    setInterface()
    {
        this.weatherButtons = [...document.querySelectorAll('[data-weather]')]
        this.soundButton = document.querySelector('[data-sound-toggle]')
        this.soundLabel = document.querySelector('[data-sound-label]')
        this.soundHint = document.querySelector('[data-sound-hint]')
        this.volume = document.querySelector('[data-volume]')
        this.volumeValue = document.querySelector('[data-volume-value]')
        this.summary = document.querySelector('[data-environment-summary]')
        this.announcement = document.querySelector('[data-environment-status]')
        for(const button of this.weatherButtons)
        {
            button.disabled = false
            this.listen(button, 'click', () => this.setWeather(button.dataset.weather))
        }
        this.soundButton.disabled = !this.sound.supported
        this.volume.disabled = !this.sound.supported
        this.listen(this.soundButton, 'click', () => { this.sound.toggle() })
        this.listen(this.volume, 'input', () => this.setVolume(Number(this.volume.value)))
        this.listen(document, 'visibilitychange', () => this.sound.setHidden(document.hidden))
    }

    setWeather(weather)
    {
        if(!Object.prototype.hasOwnProperty.call(WEATHER_NAMES, weather) || this.state.weather === weather) return
        this.state.weather = weather
        this.apply()
    }

    setVolume(volume)
    {
        if(!Number.isFinite(volume)) return
        this.state.volume = Math.round(Math.max(0, Math.min(100, volume)))
        this.apply()
    }

    apply()
    {
        this.weather.setWeather(this.state.weather)
        this.sound.setMix(this.state.weather, this.state.volume / 100)
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)) }
        catch(_error) { /* The current visit still works without saved settings. */ }
        this.updateInterface()
    }

    updateInterface()
    {
        for(const button of this.weatherButtons)
            button.setAttribute('aria-pressed', String(button.dataset.weather === this.state.weather))
        const active = this.sound.enabled
        this.soundButton.setAttribute('aria-pressed', String(active))
        this.soundButton.setAttribute('aria-label', active ? '关闭环境音' : '开启环境音')
        this.soundLabel.textContent = !this.sound.supported ? '当前浏览器不支持声音' : this.sound.pending ? '正在开启…' : active ? '环境音已开启' : '听听这个房间'
        this.soundHint.textContent = this.sound.failed ? '声音未能开启，点击重试' : this.sound.pending ? '再次点击可以取消' : active ? '随天气变化 · 切到后台时暂停' : '轻轻一点，让声音陪你待一会儿'
        this.volume.value = this.state.volume
        this.volume.setAttribute('aria-valuetext', `${this.state.volume}%`)
        this.volumeValue.textContent = `${this.state.volume}%`
        this.summary.textContent = `${WEATHER_NAMES[this.state.weather]} · ${active ? this.state.volume ? '声音开着' : '音量为零' : '安静模式'}`
        this.announcement.textContent = this.sound.failed ? '声音暂时无法播放，可点击重试。' : this.summary.textContent
    }

    update()
    {
        this.weather.update(this.experience.time.delta / 1000, this.motionPreference.matches, document.hidden)
    }

    destroy()
    {
        this.listeners.forEach((remove) => remove())
        this.sound.destroy()
        this.weather.destroy()
    }
}
