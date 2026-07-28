/**
 * JamendoService.js
 * -----------------
 * Integração com a API pública da Jamendo (https://www.jamendo.com),
 * uma plataforma de música sob licença Creative Commons — ou seja, faixas
 * que podem ser usadas legalmente, ao contrário de catálogos comerciais
 * como Beatport/Spotify.
 *
 * COMO CONFIGURAR (obrigatório antes de usar a busca):
 *   1. Crie uma conta gratuita em https://devportal.jamendo.com/
 *   2. Crie um "app" no painel — isso gera uma "Client ID"
 *   3. Cole essa Client ID na constante JAMENDO_CLIENT_ID abaixo
 *
 * Sem isso, a busca vai mostrar um aviso pedindo pra configurar a chave.
 */

const JAMENDO_CLIENT_ID = "f5531615"; // <-- troque pela sua Client ID gratuita da Jamendo

const BASE_URL = "https://api.jamendo.com/v3.0/tracks/";

function assertConfigured() {
    if (!JAMENDO_CLIENT_ID || JAMENDO_CLIENT_ID === "SUA_CLIENT_ID_AQUI") {
        throw new Error(
            "Configure sua Client ID gratuita da Jamendo em engine/JamendoService.js antes de buscar."
        );
    }
}

/**
 * Busca faixas no catálogo da Jamendo por texto livre (artista, gênero, título...).
 * @returns {Promise<Array<{id:string, title:string, artist:string, duration:number, streamUrl:string, license:string}>>}
 */
export async function searchTracks(query, limit = 15) {

    assertConfigured();

    const url = new URL(BASE_URL);
    url.searchParams.set("client_id", JAMENDO_CLIENT_ID);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("search", query);
    url.searchParams.set("audioformat", "mp32");

    const response = await fetch(url.toString());

    if (!response.ok) {
        throw new Error(`Erro ao buscar no Jamendo (HTTP ${response.status}).`);
    }

    const data = await response.json();

    if (!data.results || data.results.length === 0) return [];

    return data.results.map((track) => ({
        id: track.id,
        title: track.name,
        artist: track.artist_name,
        duration: track.duration,
        streamUrl: track.audio,
        license: track.license_ccurl
    }));
}

/**
 * Traz uma lista pronta de faixas populares da Jamendo, sem precisar de
 * nenhum termo de busca — usada para já deixar várias músicas disponíveis
 * assim que o deck é aberto, antes mesmo do usuário procurar por algo.
 * @returns {Promise<Array<{id:string, title:string, artist:string, duration:number, streamUrl:string, license:string}>>}
 */
export async function fetchFeaturedTracks(limit = 20) {

    assertConfigured();

    const url = new URL(BASE_URL);
    url.searchParams.set("client_id", JAMENDO_CLIENT_ID);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("order", "popularity_month");
    url.searchParams.set("audioformat", "mp32");

    const response = await fetch(url.toString());

    if (!response.ok) {
        throw new Error(`Erro ao carregar músicas em destaque (HTTP ${response.status}).`);
    }

    const data = await response.json();

    if (!data.results || data.results.length === 0) return [];

    return data.results.map((track) => ({
        id: track.id,
        title: track.name,
        artist: track.artist_name,
        duration: track.duration,
        streamUrl: track.audio,
        license: track.license_ccurl
    }));
}

/**
 * Baixa o áudio de uma faixa da Jamendo e devolve um Blob "parecido com
 * arquivo" (com .name e .arrayBuffer()), pronto para usar com engine.load().
 */
export async function fetchTrackAsFile(track) {

    if (!track.streamUrl) {
        throw new Error("Essa faixa não tem um link de áudio disponível.");
    }

    const response = await fetch(track.streamUrl);

    if (!response.ok) {
        throw new Error(`Não foi possível baixar "${track.title}" (HTTP ${response.status}).`);
    }

    const blob = await response.blob();

    // Blob já tem .arrayBuffer() nativamente — só adicionamos um nome amigável,
    // igual a um File vindo do input de arquivo.
    blob.name = `${track.artist} - ${track.title}.mp3`;

    return blob;
}
