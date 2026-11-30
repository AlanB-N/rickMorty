/**
 * ============================================================================
 * js/utils.js — Utilidades, Diccionarios y Generador de Expedientes
 * ============================================================================
 * Responsabilidades:
 * 1. Traducir al español los valores técnicos de The Rick and Morty API
 *    (status, species, gender y ubicaciones frecuentes).
 * 2. Generar descripciones narrativas breves en español combinando los
 *    atributos reales de cada personaje.
 * 3. Proveer funciones auxiliares de formato, seguridad HTML y debounce.
 *
 * Se expone en window.CitadelUtils para mantener compatibilidad sin módulos ES
 * tanto en servidor local como abriendo index.html directamente (file://).
 */
(function (global) {
  'use strict';

  /**
   * Diccionario de traducción para el parámetro `status` de la API.
   * Valores posibles en la API: Alive, Dead, unknown.
   */
  const STATUS_DICTIONARY = {
    alive: 'Vivo',
    dead: 'Muerto',
    unknown: 'Desconocido',
  };

  /**
   * Diccionario de traducción para el parámetro `species` de la API.
   */
  const SPECIES_DICTIONARY = {
    human: 'Humano',
    alien: 'Alienígena',
    humanoid: 'Humanoide',
    robot: 'Robot',
    cronenberg: 'Cronenberg',
    'mythological creature': 'Criatura Mitológica',
    animal: 'Animal',
    disease: 'Enfermedad',
    poopybutthole: 'Poopybutthole',
    unknown: 'Desconocida',
  };

  /**
   * Diccionario de traducción para el parámetro `gender` de la API.
   * Valores posibles en la API: Female, Male, Genderless, unknown.
   */
  const GENDER_DICTIONARY = {
    male: 'Masculino',
    female: 'Femenino',
    genderless: 'Sin género',
    unknown: 'Desconocido',
  };

  /**
   * Normaliza la clave de estado para usarla en clases CSS y diccionarios.
   * @param {string} status - Estado recibido desde la API.
   * @returns {'alive'|'dead'|'unknown'}
   */
  function getStatusKey(status) {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'alive' || normalized === 'dead') {
      return normalized;
    }
    return 'unknown';
  }

  /**
   * Traduce el estado del personaje al español.
   * @param {string} status
   * @returns {string}
   */
  function translateStatus(status) {
    const key = getStatusKey(status);
    return STATUS_DICTIONARY[key] || 'Desconocido';
  }

  /**
   * Traduce la especie del personaje al español conservando variantes no listadas.
   * @param {string} species
   * @returns {string}
   */
  function translateSpecies(species) {
    const raw = String(species || '').trim();
    if (!raw) return 'Desconocida';
    return SPECIES_DICTIONARY[raw.toLowerCase()] || raw;
  }

  /**
   * Traduce el género del personaje al español.
   * @param {string} gender
   * @returns {string}
   */
  function translateGender(gender) {
    const raw = String(gender || '').trim();
    if (!raw) return 'Desconocido';
    return GENDER_DICTIONARY[raw.toLowerCase()] || raw;
  }

  /**
   * Formatea y traduce nombres frecuentes de origen o ubicación de la serie.
   * @param {string} placeName
   * @returns {string}
   */
  function formatPlaceName(placeName) {
    const raw = String(placeName || '').trim();
    if (!raw || raw.toLowerCase() === 'unknown') {
      return 'Desconocido';
    }

    return raw
      .replace(/^Earth\b/i, 'Tierra')
      .replace(/\bCitadel of Ricks\b/i, 'Ciudadela de Ricks')
      .replace(/\bReplacement Dimension\b/i, 'Dimensión de Reemplazo');
  }

  /**
   * Formatea el identificador numérico del personaje con ceros a la izquierda (#001).
   * @param {number|string} id
   * @returns {string}
   */
  function formatDossierId(id) {
    return `#${String(id).padStart(3, '0')}`;
  }

  /**
   * Genera una descripción narrativa breve en español a partir de los datos
   * reales del personaje devueltos por la API (ya que no existe campo bio).
   * @param {Object} character - Objeto personaje de The Rick and Morty API.
   * @returns {string}
   */
  function generateCharacterDossier(character) {
    const speciesEs = translateSpecies(character.species);
    const typeRaw = String(character.type || '').trim();
    const statusKey = getStatusKey(character.status);
    const originName = formatPlaceName(character.origin && character.origin.name);
    const locationName = formatPlaceName(character.location && character.location.name);
    const episodeCount = Array.isArray(character.episode) ? character.episode.length : 0;

    // Cláusula de especie y variante (si posee subtipo/type en la API)
    const speciesClause =
      speciesEs === 'Desconocida'
        ? 'Sujeto de especie no clasificada'
        : `Sujeto de especie ${speciesEs}`;
    const typeClause = typeRaw ? ` (variante ${typeRaw})` : '';

    // Cláusula de origen dimensional
    const originClause =
      originName === 'Desconocido'
        ? 'de origen interdimensional desconocido'
        : `originario de ${originName}`;

    // Cláusula de estado vital actual
    let statusClause = 'Su estado vital actual es desconocido';
    if (statusKey === 'alive') {
      statusClause = 'Actualmente se encuentra vivo';
    } else if (statusKey === 'dead') {
      statusClause = 'Actualmente consta como fallecido';
    }

    // Cláusula de última ubicación registrada
    const locationClause =
      locationName === 'Desconocido'
        ? 'sin ubicación reciente confirmada'
        : `registrado por última vez en ${locationName}`;

    // Concordancia singular/plural para el conteo de episodios
    const episodeClause =
      episodeCount === 1
        ? '1 aparición documentada'
        : `${episodeCount} apariciones documentadas`;

    return `${speciesClause}${typeClause} ${originClause}. ${statusClause}, ${locationClause} y cuenta con ${episodeClause}.`;
  }

  /**
   * Extrae los números de episodio a partir de las URLs del arreglo `episode`.
   * @param {string[]} episodeUrls
   * @returns {string[]}
   */
  function extractEpisodeNumbers(episodeUrls) {
    if (!Array.isArray(episodeUrls)) return [];
    return episodeUrls
      .map((url) => {
        const match = String(url).match(/\/episode\/(\d+)$/);
        return match ? match[1] : null;
      })
      .filter(Boolean);
  }

  /**
   * Formatea una fecha ISO de creación de registro a formato legible en español.
   * @param {string} isoDate
   * @returns {string}
   */
  function formatRecordDate(isoDate) {
    if (!isoDate) return 'No disponible';
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return 'No disponible';
    return parsed.toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  /**
   * Escapa caracteres especiales HTML para prevenir inyección al renderizar plantillas.
   * @param {string|number} value
   * @returns {string}
   */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Retrasa la ejecución de una función hasta que el usuario deje de escribir.
   * @param {Function} fn - Función objetivo.
   * @param {number} delay - Tiempo de espera en milisegundos (por defecto 400 ms).
   * @returns {Function}
   */
  function debounce(fn, delay = 400) {
    let timerId = null;
    return function debounced(...args) {
      clearTimeout(timerId);
      timerId = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  global.CitadelUtils = {
    getStatusKey,
    translateStatus,
    translateSpecies,
    translateGender,
    formatPlaceName,
    formatDossierId,
    generateCharacterDossier,
    extractEpisodeNumbers,
    formatRecordDate,
    escapeHtml,
    debounce,
  };
})(window);
