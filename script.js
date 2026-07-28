import AudioEngine from "./engine/AudioEngine.js";
import { createKnob } from "./engine/Knob.js";
import uiSound from "./engine/UISound.js";
import BackgroundFX from "./engine/BackgroundFX.js";
import { searchTracks as searchJamendoTracks, fetchTrackAsFile as fetchJamendoTrackAsFile, fetchFeaturedTracks as fetchJamendoFeaturedTracks } from "./engine/JamendoService.js";

// =====================
// UTILITÁRIOS
// =====================

function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) seconds = 0;
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

// =====================
// CONSTRUÇÃO DE UM DECK
// =====================

function createDeck(containerId, deckLabel, visualizerCanvas) {

    const container = document.getElementById(containerId);
    const engine = new AudioEngine();

    let songs = [];
    let currentSongIndex = 0;

    // ---- Cabeçalho ----
    const header = el("div", "deck-header");
    header.appendChild(el("span", "deck-name", deckLabel));
    container.appendChild(header);

    // ---- Carregar arquivos ----
    const loader = el("div", "deck-loader");

    const fileInput = el("input");
    fileInput.type = "file";
    fileInput.accept = "audio/*";
    fileInput.multiple = true;
    loader.appendChild(fileInput);

    const playlistEl = el("ul", "playlist");
    loader.appendChild(playlistEl);

    container.appendChild(loader);

    // ---- Busca de músicas online (Jamendo — licença Creative Commons) ----

    const onlineBlock = el("div", "online-search");
    onlineBlock.appendChild(el("div", "online-search-header", "🌐 Músicas online (Creative Commons)"));

    const onlineForm = el("div", "online-search-form");
    const onlineInput = el("input");
    onlineInput.type = "text";
    onlineInput.placeholder = "Buscar por artista, gênero, faixa...";
    const onlineSearchBtn = el("button", "", "Buscar");
    const onlineFeaturedBtn = el("button", "online-featured-btn", "🔥 Sugestões");
    onlineForm.appendChild(onlineInput);
    onlineForm.appendChild(onlineSearchBtn);
    onlineForm.appendChild(onlineFeaturedBtn);
    onlineBlock.appendChild(onlineForm);

    const onlineResults = el("ul", "online-results");
    onlineBlock.appendChild(onlineResults);

    const onlineStatus = el("div", "online-status");
    onlineBlock.appendChild(onlineStatus);

    container.appendChild(onlineBlock);

    async function runOnlineSearch() {

        const query = onlineInput.value.trim();
        if (!query) return;

        uiSound.click();
        onlineResults.innerHTML = "";
        onlineStatus.textContent = "Buscando...";

        try {
            const tracks = await searchJamendoTracks(query);
            onlineStatus.textContent = tracks.length ? "" : "Nenhum resultado encontrado.";
            renderOnlineTracks(tracks);

        } catch (err) {
            console.error(err);
            onlineStatus.textContent = "⚠️ " + (err.message || err);
            uiSound.exportError();
        }
    }

    /** Desenha uma lista de faixas (usado tanto pela busca quanto pelas sugestões automáticas). */
    function renderOnlineTracks(tracks) {

        onlineResults.innerHTML = "";

        tracks.forEach((track) => {

            const item = el("li");
            const info = el("span", "online-track-info", `${track.artist} — ${track.title}`);
            const addBtn = el("button", "online-add-btn", "▶ Tocar");

            addBtn.addEventListener("click", () => downloadAndPlayOnlineTrack(track, addBtn));

            item.appendChild(info);
            item.appendChild(addBtn);
            onlineResults.appendChild(item);
        });
    }

    /** Carrega uma lista pronta de músicas populares assim que o deck abre,
     *  para já ter várias opções disponíveis sem precisar digitar nada. */
    async function loadFeaturedTracks() {

        onlineStatus.textContent = "Carregando sugestões...";

        try {
            const tracks = await fetchJamendoFeaturedTracks();
            onlineStatus.textContent = tracks.length ? "" : "Não foi possível carregar sugestões agora.";
            renderOnlineTracks(tracks);

        } catch (err) {
            console.error(err);
            onlineStatus.textContent = "⚠️ " + (err.message || err);
        }
    }

    loadFeaturedTracks();

    async function downloadAndPlayOnlineTrack(track, buttonEl) {

        buttonEl.disabled = true;
        const original = buttonEl.textContent;
        buttonEl.textContent = "Baixando...";
        uiSound.trackLoad();

        try {
            const file = await fetchJamendoTrackAsFile(track);

            songs.push(file);

            const item = el("li", "", file.name);
            item.addEventListener("click", () => {
                uiSound.trackSelect();
                loadAndPlaySong(songs.indexOf(file));
            });
            playlistEl.appendChild(item);

            await loadAndPlaySong(songs.length - 1);

        } catch (err) {
            console.error(err);
            onlineStatus.textContent = "⚠️ " + (err.message || err);
            uiSound.exportError();
        } finally {
            buttonEl.disabled = false;
            buttonEl.textContent = original;
        }
    }

    onlineSearchBtn.addEventListener("click", runOnlineSearch);
    onlineInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") runOnlineSearch();
    });
    onlineFeaturedBtn.addEventListener("click", () => {
        uiSound.click();
        onlineInput.value = "";
        loadFeaturedTracks();
    });

    // ---- Faixa atual / transporte ----
    const trackBlock = el("div", "deck-track");

    const songTitle = el("div", "song-title", "Nenhuma música carregada");
    trackBlock.appendChild(songTitle);

    const progressContainer = el("div", "progress-container");
    const progressBar = el("div", "progress-bar");
    progressContainer.appendChild(progressBar);
    trackBlock.appendChild(progressContainer);

    const timeInfo = el("div", "time-info");
    const currentTimeEl = el("span", "current-time", "0:00");
    const totalTimeEl = el("span", "total-time", "0:00");
    timeInfo.appendChild(currentTimeEl);
    timeInfo.appendChild(totalTimeEl);
    trackBlock.appendChild(timeInfo);

    const transport = el("div", "transport");
    const prevBtn = el("button", "", "⏮");
    const playPauseBtn = el("button", "", "▶️");
    const nextBtn = el("button", "", "⏭");
    transport.appendChild(prevBtn);
    transport.appendChild(playPauseBtn);
    transport.appendChild(nextBtn);
    trackBlock.appendChild(transport);

    container.appendChild(trackBlock);

    // ---- Knobs ----
    const knobsGrid = el("div", "deck-knobs");
    container.appendChild(knobsGrid);

    const speedKnob = createKnob({
        label: "Speed",
        min: 0.5, max: 2, value: 1, step: 0.01,
        formatValue: (v) => v.toFixed(2) + "x",
        onChange: (v) => {
            engine.setSpeed(v);
            refreshPitchReadout();
        }
    });

    const pitchKnob = createKnob({
        label: "Pitch",
        min: -12, max: 12, value: 0, step: 0.1,
        formatValue: (v) => v.toFixed(1) + "st",
        onChange: (v) => {
            if (!engine.linkPitchToSpeed) engine.setPitch(v);
        }
    });

    const bassKnob = createKnob({
        label: "Bass", min: -20, max: 20, value: 0, step: 1,
        formatValue: (v) => v + "dB",
        onChange: (v) => engine.setBass(v)
    });

    const midKnob = createKnob({
        label: "Mid", min: -20, max: 20, value: 0, step: 1,
        formatValue: (v) => v + "dB",
        onChange: (v) => engine.setMid(v)
    });

    const highKnob = createKnob({
        label: "High", min: -20, max: 20, value: 0, step: 1,
        formatValue: (v) => v + "dB",
        onChange: (v) => engine.setHigh(v)
    });

    const reverbKnob = createKnob({
        label: "Reverb", min: 0, max: 100, value: 0, step: 1,
        formatValue: (v) => v + "%",
        onChange: (v) => engine.setReverb(v)
    });

    const echoKnob = createKnob({
        label: "Echo", min: 0, max: 100, value: 0, step: 1,
        formatValue: (v) => v + "%",
        onChange: (v) => engine.setEcho(v)
    });

    [speedKnob, pitchKnob, bassKnob, midKnob, highKnob, reverbKnob, echoKnob]
        .forEach(k => knobsGrid.appendChild(k.element));

    // ---- Vínculo pitch/velocidade ----
    const linkRow = el("div", "pitch-link-row");
    const linkLabel = el("label", "switch-label");
    const linkToggle = el("input");
    linkToggle.type = "checkbox";
    linkToggle.checked = true;
    linkLabel.appendChild(linkToggle);
    linkLabel.appendChild(document.createTextNode(" Pitch acompanha a velocidade (clássico)"));
    linkRow.appendChild(linkLabel);
    container.appendChild(linkRow);

    function refreshPitchReadout() {
        const semitones = engine.getPitchSemitones();
        if (engine.linkPitchToSpeed) {
            pitchKnob.setValue(semitones, true);
        }
    }

    linkToggle.addEventListener("change", () => {
        uiSound.click();
        const linked = linkToggle.checked;
        engine.setPitchLinked(linked);
        pitchKnob.element.classList.toggle("disabled", linked);
        refreshPitchReadout();
    });

    pitchKnob.element.classList.add("disabled"); // vinculado por padrão

    // ---- Presets ----
    const presets = el("div", "deck-presets");

    const normalBtn = el("button", "", "Normal");
    const reverbBtn = el("button", "", "Reverb");
    const nightcoreBtn = el("button", "", "Nightcore");
    const slowedBtn = el("button", "", "Slowed + Reverb");

    presets.appendChild(normalBtn);
    presets.appendChild(reverbBtn);
    presets.appendChild(nightcoreBtn);
    presets.appendChild(slowedBtn);
    container.appendChild(presets);

    function applyPreset(rate, reverbPercent = 0, echoPercent = 0) {

        linkToggle.checked = true;
        engine.setPitchLinked(true);
        pitchKnob.element.classList.add("disabled");

        speedKnob.setValue(rate);
        reverbKnob.setValue(reverbPercent);
        echoKnob.setValue(echoPercent);

        refreshPitchReadout();
    }

    normalBtn.addEventListener("click", () => { uiSound.preset(); applyPreset(1, 0); });
    reverbBtn.addEventListener("click", () => { uiSound.preset(); applyPreset(1, 60); });
    nightcoreBtn.addEventListener("click", () => { uiSound.preset(); applyPreset(1.3, 0); });
    slowedBtn.addEventListener("click", () => { uiSound.preset(); applyPreset(0.8, 55); });

    // ---- Exportar áudio processado ----

    const exportRow = el("div", "deck-export");
    const exportBtn = el("button", "export-btn", "💾 Exportar áudio (.wav)");
    const exportStatus = el("div", "export-status");
    exportRow.appendChild(exportBtn);
    exportRow.appendChild(exportStatus);
    container.appendChild(exportRow);

    exportBtn.addEventListener("click", async () => {

        if (!engine.isLoaded) {
            uiSound.exportError();
            exportStatus.textContent = "Carregue uma faixa primeiro.";
            return;
        }

        exportBtn.disabled = true;
        exportBtn.classList.add("recording");
        uiSound.exportStart();
        exportStatus.textContent = "⏺ Gravando... 0%";

        try {
            const blob = await engine.exportAudio({
                onProgress: (ratio) => {
                    exportStatus.textContent = `⏺ Gravando... ${Math.round(ratio * 100)}%`;
                }
            });

            uiSound.exportDone();
            exportStatus.textContent = "✅ Exportado com sucesso!";

            const rawName = songs[currentSongIndex]
                ? songs[currentSongIndex].name.replace(/\.[^/.]+$/, "")
                : "faixa";

            const url = URL.createObjectURL(blob);
            const link = el("a");
            link.href = url;
            link.download = `${rawName}_${deckLabel.replace(/\s+/g, "_")}_mix.wav`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);

        } catch (err) {
            console.error(err);
            uiSound.exportError();
            exportStatus.textContent = "❌ Erro ao exportar: " + (err.message || err);
        } finally {
            exportBtn.disabled = false;
            exportBtn.classList.remove("recording");
            setPlayPauseUI(engine.isPlaying);
            setTimeout(() => { exportStatus.textContent = ""; }, 4000);
        }
    });

    // ---- Playlist / carregamento ----

    function updatePlaylistHighlight() {
        playlistEl.querySelectorAll("li").forEach((item, index) => {
            item.classList.toggle("playing", index === currentSongIndex);
        });
    }

    function setPlayPauseUI(isPlaying) {
        playPauseBtn.textContent = isPlaying ? "⏸" : "▶️";
    }

    async function loadAndPlaySong(index) {

        if (index < 0 || index >= songs.length) return;

        currentSongIndex = index;
        updatePlaylistHighlight();

        const song = songs[index];
        songTitle.textContent = song.name;

        await engine.load(song);
        await engine.play();

        setPlayPauseUI(true);
        refreshPitchReadout();
    }

    fileInput.addEventListener("change", async function () {

        songs = Array.from(this.files);
        playlistEl.innerHTML = "";

        songs.forEach((song, index) => {
            const item = el("li", "", song.name);
            item.addEventListener("click", () => {
                uiSound.trackSelect();
                loadAndPlaySong(index);
            });
            playlistEl.appendChild(item);
        });

        if (songs.length > 0) {
            uiSound.trackLoad();
            await loadAndPlaySong(0);
        }
    });

    playPauseBtn.addEventListener("click", async () => {

        if (!engine.isLoaded) return;

        if (engine.isPlaying) {
            engine.pause();
            uiSound.pause();
            setPlayPauseUI(false);
        } else {
            await engine.play();
            uiSound.play();
            setPlayPauseUI(true);
        }
    });

    prevBtn.addEventListener("click", () => {
        if (songs.length === 0) return;
        uiSound.prev();
        loadAndPlaySong((currentSongIndex - 1 + songs.length) % songs.length);
    });

    nextBtn.addEventListener("click", () => {
        if (songs.length === 0) return;
        uiSound.next();
        loadAndPlaySong((currentSongIndex + 1) % songs.length);
    });

    engine.onEnded = () => {
        setPlayPauseUI(false);
        if (currentSongIndex + 1 < songs.length) {
            loadAndPlaySong(currentSongIndex + 1);
        }
    };

    progressContainer.addEventListener("click", (event) => {
        if (!engine.isLoaded) return;
        const width = progressContainer.clientWidth;
        engine.seek((event.offsetX / width) * engine.getDuration());
    });

    // ---- Loop de progresso + visualizador ----

    const canvasCtx = visualizerCanvas.getContext("2d");

    function drawVisualizer() {

        requestAnimationFrame(drawVisualizer);

        if (!engine.isPlaying) return;

        const bufferLength = engine.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        engine.analyser.getByteFrequencyData(dataArray);

        canvasCtx.clearRect(0, 0, visualizerCanvas.width, visualizerCanvas.height);

        const barWidth = (visualizerCanvas.width / bufferLength) * 2.5;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            const barHeight = (dataArray[i] / 255) * visualizerCanvas.height;
            canvasCtx.fillStyle = deckLabel === "DECK A" ? "#00ffd5" : "#ff5fd8";
            canvasCtx.fillRect(x, visualizerCanvas.height - barHeight, barWidth, barHeight);
            x += barWidth + 1;
        }
    }

    drawVisualizer();

    function updateProgressLoop() {

        requestAnimationFrame(updateProgressLoop);

        if (!engine.isLoaded) return;

        engine.tick();

        const current = engine.getCurrentTime();
        const total = engine.getDuration();

        if (total) {
            progressBar.style.width = ((current / total) * 100) + "%";
        }

        currentTimeEl.textContent = formatTime(current);
        totalTimeEl.textContent = formatTime(total);
    }

    updateProgressLoop();

    return { engine };
}

// =====================
// MONTAGEM DOS DOIS DECKS
// =====================

const visualizerA = document.getElementById("visualizerA");
const visualizerB = document.getElementById("visualizerB");

const deckA = createDeck("deckA", "DECK A", visualizerA);
const deckB = createDeck("deckB", "DECK B", visualizerB);

// =====================
// CROSSFADER (mixagem equal-power entre os dois decks)
// =====================

const crossfader = document.getElementById("crossfader");

function applyCrossfade(position) {

    // position: 0 = 100% Deck A, 1 = 100% Deck B
    const gainA = Math.cos(position * Math.PI / 2);
    const gainB = Math.sin(position * Math.PI / 2);

    deckA.engine.setVolume(gainA);
    deckB.engine.setVolume(gainB);
}

crossfader.addEventListener("input", () => {
    uiSound.tick();
    applyCrossfade(parseFloat(crossfader.value));
});

applyCrossfade(0.5); // começa equilibrado

// =====================
// FUNDO ANIMADO (BackgroundFX)
// =====================

const bgCanvas = document.getElementById("bgFx");
const backgroundFx = new BackgroundFX(bgCanvas);

// O fundo troca de efeito sozinho, sem nenhum botão ou escolha do usuário —
// só vai revezando entre os climas visuais em intervalos regulares.
const AUTO_FX_INTERVAL_MS = 22000;
let autoFxIndex = 0;

setInterval(() => {
    autoFxIndex = (autoFxIndex + 1) % BackgroundFX.MODES.length;
    backgroundFx.setMode(BackgroundFX.MODES[autoFxIndex].id);
}, AUTO_FX_INTERVAL_MS);

// Faz o fundo reagir sutilmente ao volume médio do que está tocando nos decks.
function sampleAudioEnergy() {

    requestAnimationFrame(sampleAudioEnergy);

    let total = 0;
    let activeDecks = 0;

    [deckA, deckB].forEach((deck) => {
        if (!deck.engine.isPlaying || !deck.engine.analyser) return;

        const analyser = deck.engine.analyser;
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);

        const average = data.reduce((sum, value) => sum + value, 0) / data.length;
        total += average / 255;
        activeDecks++;
    });

    backgroundFx.setEnergy(activeDecks ? total / activeDecks : 0);
}

sampleAudioEnergy();

// =====================
// INTERFACE SOME QUANDO O USUÁRIO FICA PARADO
// =====================

const IDLE_DELAY_MS = 6000; // 6s sem interação -> some a interface, fica só o fundo
let idleTimer = null;

function showInterface() {
    document.body.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
        document.body.classList.add("idle");
    }, IDLE_DELAY_MS);
}

["mousemove", "mousedown", "keydown", "touchstart", "wheel", "pointerdown"]
    .forEach((eventName) => window.addEventListener(eventName, showInterface, { passive: true }));

showInterface(); // inicia o cronômetro assim que a página carrega
