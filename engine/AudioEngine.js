import SignalsmithStretch from "signalsmith-stretch";

/**
 * AudioEngine
 * -----------
 * Motor único de áudio do DJ Playground.
 *
 * Toca o arquivo através do Signalsmith Stretch. Por padrão, o pitch
 * acompanha a velocidade (linkPitchToSpeed = true) - é o efeito clássico
 * de "fita/vinil acelerado ou desacelerado", que é o som real de
 * Slowed e Nightcore. Desligando o vínculo, dá pra mudar velocidade e
 * pitch de forma TOTALMENTE independente (útil pra correções finas ou
 * efeitos criativos que não existem na natureza).
 *
 * Cadeia de sinal:
 *   stretch -> bass -> mid -> high -> [dry] -----------------\
 *                                   -> [echo send]  ----------> master -> destino + analyser
 *                                   -> [reverb send] ---------/
 */
export default class AudioEngine {

    constructor() {

        this.audioContext =
            new (window.AudioContext || window.webkitAudioContext)();

        this.stretch = null;

        this.audioBuffer = null;
        this.duration = 0;

        this.isLoaded = false;
        this.isPlaying = false;

        this.rate = 1;
        this.manualSemitones = 0;

        // Modo clássico: o pitch acompanha a velocidade automaticamente
        // (é assim que "Slowed" e "Nightcore" soam de verdade - tipo
        // desacelerar/acelerar uma fita/vinil). Quando desligado, o pitch
        // fica 100% independente da velocidade (usando setPitch manual).
        this.linkPitchToSpeed = true;

        this.onEnded = null;

        // ---- Nós de efeito ----
        this.bassFilter = this.audioContext.createBiquadFilter();
        this.midFilter = this.audioContext.createBiquadFilter();
        this.highFilter = this.audioContext.createBiquadFilter();

        this.delayNode = this.audioContext.createDelay(5);
        this.feedbackNode = this.audioContext.createGain();
        this.echoGain = this.audioContext.createGain();

        this.convolver = this.audioContext.createConvolver();
        this.reverbGain = this.audioContext.createGain();

        this.dryGain = this.audioContext.createGain();
        this.masterGain = this.audioContext.createGain();

        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;

        // Nó de captura usado exclusivamente para exportar o áudio processado
        // (com todos os efeitos aplicados) para um arquivo .wav no computador.
        this.recordDestination = this.audioContext.createMediaStreamDestination();

        this._configureFilters();
        this.convolver.buffer = this._createImpulseResponse();
    }

    // =====================
    // CONFIGURAÇÃO INICIAL
    // =====================

    _configureFilters() {

        this.bassFilter.type = "lowshelf";
        this.bassFilter.frequency.value = 200;
        this.bassFilter.gain.value = 0;

        this.midFilter.type = "peaking";
        this.midFilter.frequency.value = 1000;
        this.midFilter.Q.value = 1;
        this.midFilter.gain.value = 0;

        this.highFilter.type = "highshelf";
        this.highFilter.frequency.value = 4000;
        this.highFilter.gain.value = 0;

        this.delayNode.delayTime.value = 0.25;
        this.feedbackNode.gain.value = 0;
        this.echoGain.gain.value = 0;

        this.reverbGain.gain.value = 0;

        this.dryGain.gain.value = 1;
        this.masterGain.gain.value = 1;
    }

    _createImpulseResponse() {

        const duration = 3;
        const decay = 4;

        const length = this.audioContext.sampleRate * duration;

        const impulse = this.audioContext.createBuffer(
            2,
            length,
            this.audioContext.sampleRate
        );

        for (let channel = 0; channel < 2; channel++) {

            const data = impulse.getChannelData(channel);

            for (let i = 0; i < length; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
            }
        }

        return impulse;
    }

    // =====================
    // CICLO DE VIDA
    // =====================

    async initialize() {

        if (this.stretch) return;

        this.stretch = await SignalsmithStretch(this.audioContext);

        // Cadeia de EQ
        this.stretch.connect(this.bassFilter);
        this.bassFilter.connect(this.midFilter);
        this.midFilter.connect(this.highFilter);

        // Caminho seco (dry)
        this.highFilter.connect(this.dryGain);
        this.dryGain.connect(this.masterGain);

        // Envio de echo
        this.highFilter.connect(this.delayNode);
        this.delayNode.connect(this.feedbackNode);
        this.feedbackNode.connect(this.delayNode);
        this.delayNode.connect(this.echoGain);
        this.echoGain.connect(this.masterGain);

        // Envio de reverb
        this.highFilter.connect(this.convolver);
        this.convolver.connect(this.reverbGain);
        this.reverbGain.connect(this.masterGain);

        // Saída final
        this.masterGain.connect(this.analyser);
        this.masterGain.connect(this.audioContext.destination);

        // Também envia o som final (já com todos os efeitos) para o nó de
        // captura, que é o que a exportação em .wav vai gravar.
        this.masterGain.connect(this.recordDestination);
    }

    async load(file) {

        await this.initialize();

        this.stop();

        const arrayBuffer = await file.arrayBuffer();
        this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
        this.duration = this.audioBuffer.duration;

        // O Signalsmith Stretch é estéreo por padrão (2 canais).
        const left = this.audioBuffer.getChannelData(0);
        const right = this.audioBuffer.numberOfChannels > 1
            ? this.audioBuffer.getChannelData(1)
            : left;

        this.stretch.dropBuffers();
        await this.stretch.addBuffers([left, right]);

        // Reaplica velocidade/pitch atuais na nova faixa
        this.stretch.schedule({ rate: this.rate, semitones: this._effectiveSemitones() });

        this.isLoaded = true;
    }

    async play() {

        if (!this.isLoaded) return;

        if (this.audioContext.state === "suspended") {
            await this.audioContext.resume();
        }

        this.stretch.start();
        this.isPlaying = true;
    }

    pause() {

        if (!this.stretch) return;

        this.stretch.stop();
        this.isPlaying = false;
    }

    stop() {

        if (!this.stretch) return;

        this.stretch.stop();
        this.stretch.schedule({ input: 0 });
        this.isPlaying = false;
    }

    seek(seconds) {

        if (!this.stretch || !this.isLoaded) return;

        seconds = Math.max(0, Math.min(this.duration, seconds));
        this.stretch.schedule({ input: seconds });
    }

    // =====================
    // ESTADO / TEMPO
    // =====================

    getCurrentTime() {
        return this.stretch ? this.stretch.inputTime : 0;
    }

    getDuration() {
        return this.duration;
    }

    /** Deve ser chamado periodicamente (ex.: requestAnimationFrame) para detectar o fim da faixa. */
    tick() {

        if (this.isPlaying && this.duration && this.getCurrentTime() >= this.duration - 0.05) {
            this.isPlaying = false;
            if (this.onEnded) this.onEnded();
        }
    }

    // =====================
    // VELOCIDADE / PITCH
    // =====================

    /** Semitons que a mudança de velocidade sozinha causaria (efeito de fita/vinil). */
    _naturalSemitonesFromRate() {
        return 12 * Math.log2(this.rate);
    }

    /** Pitch final aplicado: natural (se vinculado) + ajuste manual. */
    _effectiveSemitones() {
        return this.linkPitchToSpeed
            ? this._naturalSemitonesFromRate()
            : this.manualSemitones;
    }

    setSpeed(rate) {
        this.rate = rate;
        if (this.stretch) {
            this.stretch.schedule({ rate, semitones: this._effectiveSemitones() });
        }
    }

    /** Ajuste manual de pitch (só tem efeito quando o vínculo está desligado). */
    setPitch(semitones) {
        this.manualSemitones = semitones;
        if (this.stretch && !this.linkPitchToSpeed) {
            this.stretch.schedule({ semitones });
        }
    }

    /** Pitch (em semitons) que está realmente soando agora, seja automático ou manual. */
    getPitchSemitones() {
        return this._effectiveSemitones();
    }

    /** Liga/desliga o vínculo pitch-velocidade (efeito clássico vs. independente). */
    setPitchLinked(linked) {
        this.linkPitchToSpeed = linked;
        if (this.stretch) {
            this.stretch.schedule({ semitones: this._effectiveSemitones() });
        }
    }

    // =====================
    // EQ / EFEITOS
    // =====================

    setBass(db) { this.bassFilter.gain.value = db; }
    setMid(db) { this.midFilter.gain.value = db; }
    setHigh(db) { this.highFilter.gain.value = db; }

    setEcho(percent) {
        this.delayNode.delayTime.value = 0.20 + percent / 500;
        this.feedbackNode.gain.value = percent / 1000;
        this.echoGain.gain.value = percent / 250;
    }

    setReverb(percent) {
        this.reverbGain.gain.value = percent / 50;
    }

    setVolume(value) {
        this.masterGain.gain.value = value;
    }

    // =====================
    // EXPORTAÇÃO DO ÁUDIO PROCESSADO
    // =====================

    /**
     * Grava a reprodução da faixa do início ao fim, já com velocidade,
     * pitch, EQ, reverb e echo aplicados, e devolve um Blob .wav pronto
     * para download.
     *
     * Funciona gravando em tempo real a saída do master (via
     * MediaRecorder) e depois reconvertendo o resultado em PCM/WAV puro,
     * para garantir compatibilidade máxima com qualquer player.
     *
     * @param {{ onProgress?: (ratio:number)=>void }} options
     * @returns {Promise<Blob>}
     */
    async exportAudio({ onProgress } = {}) {

        if (!this.isLoaded || !this.stretch) {
            throw new Error("Carregue uma faixa antes de exportar.");
        }

        if (typeof MediaRecorder === "undefined") {
            throw new Error("Este navegador não suporta gravação de áudio (MediaRecorder).");
        }

        // Garante que a exportação sempre comece do zero da faixa.
        this.pause();
        this.seek(0);

        const stream = this.recordDestination.stream;

        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");

        const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 320000 })
            : new MediaRecorder(stream);

        const chunks = [];
        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
        };

        const recordedBlob = await new Promise((resolve, reject) => {

            recorder.onerror = (event) => reject(event.error || new Error("Erro ao gravar áudio."));
            recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));

            recorder.start(250);
            this.play();

            const progressTimer = setInterval(() => {

                const current = this.getCurrentTime();
                if (onProgress) onProgress(this.duration ? Math.min(1, current / this.duration) : 0);

                const reachedEnd = this.duration > 0 && current >= this.duration - 0.05;

                if (!this.isPlaying || reachedEnd) {
                    clearInterval(progressTimer);
                    this.pause();
                    // Pequeno atraso para garantir que o último buffer de áudio
                    // seja capturado antes de encerrar a gravação.
                    setTimeout(() => recorder.stop(), 200);
                }

            }, 100);
        });

        // Reconverte a gravação (webm/opus) em PCM puro e empacota como .wav,
        // que é o formato universal para importar em qualquer editor/DAW.
        const arrayBuffer = await recordedBlob.arrayBuffer();
        const decodedBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));

        if (onProgress) onProgress(1);

        return this._encodeWav(decodedBuffer);
    }

    /** Codifica um AudioBuffer em um Blob .wav (PCM 16-bit) puro. */
    _encodeWav(audioBuffer) {

        const numChannels = audioBuffer.numberOfChannels;
        const sampleRate = audioBuffer.sampleRate;
        const numFrames = audioBuffer.length;

        const bytesPerSample = 2;
        const blockAlign = numChannels * bytesPerSample;
        const dataSize = numFrames * blockAlign;

        const buffer = new ArrayBuffer(44 + dataSize);
        const view = new DataView(buffer);

        function writeString(offset, str) {
            for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
        }

        writeString(0, "RIFF");
        view.setUint32(4, 36 + dataSize, true);
        writeString(8, "WAVE");
        writeString(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, bytesPerSample * 8, true);
        writeString(36, "data");
        view.setUint32(40, dataSize, true);

        const channelData = [];
        for (let ch = 0; ch < numChannels; ch++) {
            channelData.push(audioBuffer.getChannelData(ch));
        }

        let offset = 44;
        for (let i = 0; i < numFrames; i++) {
            for (let ch = 0; ch < numChannels; ch++) {
                let sample = Math.max(-1, Math.min(1, channelData[ch][i]));
                sample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
                view.setInt16(offset, sample, true);
                offset += 2;
            }
        }

        return new Blob([view], { type: "audio/wav" });
    }
}
