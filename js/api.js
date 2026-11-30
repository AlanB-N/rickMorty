/**
 * ============================================================================
 * js/api.js — Cliente REST para The Rick and Morty API (Solo Personajes)
 * ============================================================================
 * Flujo de datos:
 * 1. Recibe los filtros activos (name, status, species, gender, type, page).
 * 2. Construye la URL final utilizando `URLSearchParams` para combinar filtros.
 * 3. Verifica si la URL exacta ya existe en la caché en memoria (`Map`) para
 *    responder de inmediato ante búsquedas o páginas repetidas.
 * 4. Realiza la petición `fetch` con soporte de cancelación (`AbortSignal`).
 * 5. Maneja HTTP 404 como "sin coincidencias" (comportamiento esperado de esta API)
 *    sin arrojar error rojo de red.
 */
(function (global) {
  'use strict';

  const BASE_CHARACTER_URL = 'https://rickandmortyapi.com/api/character';

  /**
   * Caché en memoria: almacena respuestas previas indexadas por la URL completa
   * con sus parámetros serializados.
   * @type {Map<string, Object>}
   */
  const responseCache = new Map();

  /**
   * Construye la URL de consulta usando URLSearchParams y omitiendo filtros vacíos.
   * @param {Object} filters
   * @param {number} [filters.page=1]
   * @param {string} [filters.name='']
   * @param {string} [filters.status='']
   * @param {string} [filters.species='']
   * @param {string} [filters.gender='']
   * @param {string} [filters.type='']
   * @returns {string} URL completa lista para fetch.
   */
  function buildCharactersUrl(filters = {}) {
    const params = new URLSearchParams();

    const page = Number(filters.page) || 1;
    if (page > 1) {
      params.set('page', String(page));
    }

    // Parámetros aceptados por el endpoint /api/character de The Rick and Morty API
    const allowedKeys = ['name', 'status', 'species', 'gender', 'type'];
    allowedKeys.forEach((key) => {
      const value = String(filters[key] || '').trim();
      if (value) {
        params.set(key, value);
      }
    });

    const queryString = params.toString();
    return queryString ? `${BASE_CHARACTER_URL}?${queryString}` : BASE_CHARACTER_URL;
  }

  /**
   * Consulta personajes aplicando filtros combinados y caché en memoria.
   *
   * @param {Object} filters - Filtros activos y número de página.
   * @param {AbortSignal} [signal] - Señal opcional para abortar peticiones obsoletas.
   * @returns {Promise<{empty: boolean, info: Object, results: Array, fromCache: boolean, requestUrl: string}>}
   */
  async function fetchCharacters(filters = {}, signal) {
    const requestUrl = buildCharactersUrl(filters);

    // 1. Retorno instantáneo si esta consulta exacta ya fue cacheada
    if (responseCache.has(requestUrl)) {
      const cached = responseCache.get(requestUrl);
      return {
        ...cached,
        fromCache: true,
        requestUrl,
      };
    }

    // 2. Petición a la API REST
    const response = await fetch(requestUrl, { signal });

    // 3. Caso especial documentado: The Rick and Morty API devuelve HTTP 404
    //    cuando ningún personaje coincide con los parámetros de búsqueda.
    if (response.status === 404) {
      const emptyPayload = {
        empty: true,
        info: { count: 0, pages: 0, next: null, prev: null },
        results: [],
      };
      responseCache.set(requestUrl, emptyPayload);
      return {
        ...emptyPayload,
        fromCache: false,
        requestUrl,
      };
    }

    // 4. Otros códigos HTTP no exitosos sí representan un fallo real del servicio
    if (!response.ok) {
      throw new Error(`La API respondió con código HTTP ${response.status}`);
    }

    const data = await response.json();

    const normalizedPayload = {
      empty: !Array.isArray(data.results) || data.results.length === 0,
      info: data.info || { count: 0, pages: 1, next: null, prev: null },
      results: Array.isArray(data.results) ? data.results : [],
    };

    // Guardar en caché en memoria para acelerar navegación entre páginas repetidas
    responseCache.set(requestUrl, normalizedPayload);

    return {
      ...normalizedPayload,
      fromCache: false,
      requestUrl,
    };
  }

  /**
   * Limpia la caché en memoria (útil si el usuario fuerza un reintento tras un error).
   */
  function clearCache() {
    responseCache.clear();
  }

  global.CitadelAPI = {
    BASE_CHARACTER_URL,
    buildCharactersUrl,
    fetchCharacters,
    clearCache,
  };
})(window);
