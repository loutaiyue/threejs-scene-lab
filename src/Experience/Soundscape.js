export default class Soundscape
{
    constructor({ AudioContext = window.AudioContext || window.webkitAudioContext, onChange = () => {} } = {})
    {
        this.AudioContext = AudioContext
        this.supported = Boolean(AudioContext)
        this.onChange = onChange
        this.context = null
        this.nodes = []
        this.sources = []
        this.enabled = false
        this.pending = false
        this.failed = false
        this.hidden = false
        this.suspensionVersion = 0
        this.destroyed = false
        this.request = 0
        this.weather = 'clear'
        this.volume = 0.35
    }

    createAudio()
    {
        if(this.context) return
        const context = this.context = new this.AudioContext()
        const track = (node) => { this.nodes.push(node); return node }
        this.master = track(context.createGain())
        this.master.gain.value = 0
        this.master.connect(context.destination)

        // Generate a stereo noise bed locally; no audio files or network requests.
        const buffer = context.createBuffer(2, context.sampleRate * 4, context.sampleRate)
        for(let channel = 0; channel < buffer.numberOfChannels; channel++)
        {
            const samples = buffer.getChannelData(channel)
            let brown = 0
            for(let i = 0; i < samples.length; i++)
            {
                const white = Math.random() * 2 - 1
                brown = (brown + white * 0.02) / 1.02
                samples[i] = white * 0.55 + brown * 2
            }
        }
        const noise = track(context.createBufferSource())
        noise.buffer = buffer
        noise.loop = true
        for(const [id, frequency] of [['room', 240], ['rain', 4800], ['wind', 650]])
        {
            const filter = track(context.createBiquadFilter())
            filter.type = 'lowpass'
            filter.frequency.value = frequency
            const gain = this[`${id}Gain`] = track(context.createGain())
            gain.gain.value = 0
            noise.connect(filter)
            filter.connect(gain)
            gain.connect(this.master)
        }
        this.sources.push(noise)
        noise.start()
        for(const frequency of [110, 164.81])
        {
            const oscillator = track(context.createOscillator())
            oscillator.type = 'sine'
            oscillator.frequency.value = frequency
            const gain = track(context.createGain())
            gain.gain.value = 0.004
            oscillator.connect(gain)
            gain.connect(this.master)
            this.sources.push(oscillator)
            oscillator.start()
        }
    }

    async toggle()
    {
        if(this.destroyed || !this.supported) return false
        const request = ++this.request
        this.enabled = !this.enabled
        this.failed = false
        this.pending = this.enabled
        this.applyMix()
        this.onChange()
        if(!this.enabled) return false
        try
        {
            // This call runs synchronously inside the user's click gesture.
            this.createAudio()
            const context = this.context
            let suspensionVersion
            do
            {
                suspensionVersion = this.suspensionVersion
                await context.resume()
                if(this.destroyed || request !== this.request) return false
            }
            // A hidden/visible round trip may have suspended this resume before its continuation.
            while(!this.hidden && context.state === 'suspended' && suspensionVersion !== this.suspensionVersion)
            if(context.state !== 'running' && !(this.hidden && context.state === 'suspended'))
                throw new Error('Audio is suspended')
            this.pending = false
            this.applyMix()
            if(this.hidden) context.suspend().catch(() => {})
            this.onChange()
            return true
        }
        catch(_error)
        {
            if(this.destroyed || request !== this.request) return false
            this.pending = false
            this.enabled = false
            this.failed = true
            this.applyMix()
            // Also recover from a partially constructed graph on the next click.
            if(this.context)
            {
                this.releaseAudio()
            }
            this.onChange()
            return false
        }
    }

    setMix(weather, volume)
    {
        this.weather = weather
        this.volume = volume
        this.applyMix()
    }

    applyMix()
    {
        if(!this.context || !this.master) return
        const now = this.context.currentTime
        const ramp = (parameter, value) =>
        {
            if(parameter.cancelAndHoldAtTime) parameter.cancelAndHoldAtTime(now)
            else
            {
                parameter.cancelScheduledValues(now)
                parameter.setValueAtTime(parameter.value, now)
            }
            parameter.setTargetAtTime(value, now, 0.18)
        }
        ramp(this.master.gain, this.enabled && !this.pending && !this.hidden ? this.volume : 0)
        if(this.roomGain) ramp(this.roomGain.gain, 0.055)
        if(this.rainGain) ramp(this.rainGain.gain, this.weather === 'rain' ? 0.32 : 0)
        if(this.windGain) ramp(this.windGain.gain, this.weather === 'snow' ? 0.15 : 0.015)
    }

    setHidden(hidden)
    {
        this.hidden = hidden
        this.applyMix()
        if(!this.context || this.destroyed) return
        const context = this.context
        if(hidden)
        {
            this.suspensionVersion++
            context.suspend().catch(() => {})
        }
        else if(this.enabled && !this.pending)
        {
            const request = this.request
            context.resume().then(() =>
            {
                if(this.destroyed || this.context !== context || request !== this.request) return
                if(this.hidden) { context.suspend().catch(() => {}); return }
                if(context.state !== 'running') throw new Error('Audio needs another gesture')
                this.applyMix()
            }).catch(() =>
            {
                if(this.destroyed || this.context !== context || request !== this.request) return
                this.enabled = false
                this.failed = true
                this.applyMix()
                this.onChange()
            })
        }
    }

    releaseAudio()
    {
        this.sources.forEach((source) => { try { source.stop() } catch(_error) { /* Already stopped. */ } })
        this.nodes.forEach((node) => node.disconnect())
        if(this.context) this.context.close().catch(() => {})
        this.context = null
        this.master = null
        this.roomGain = this.rainGain = this.windGain = null
        this.sources = []
        this.nodes = []
    }

    destroy()
    {
        this.destroyed = true
        this.request++
        this.enabled = false
        this.releaseAudio()
    }
}
