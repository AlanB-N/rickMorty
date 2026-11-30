/**
 * ============================================================================
 * js/app.js — Controlador Principal de la Interfaz (DOM, Eventos y Estados)
 * ============================================================================
 * Conecta los módulos `CitadelUtils` y `CitadelAPI` con la interfaz HTML.
 *
 * Responsabilidades:
 * - Mantener el estado global de filtros (`name`, `status`, `species`, `gender`,
 *   `type`) y la página actual (`page`).
 * - Ejecutar búsqueda reactiva con debounce de 400 ms en los campos de texto.
 * - Cancelar peticiones anteriores en vuelo (`AbortController`) para evitar
 *   condiciones de carrera al escribir rápido o cambiar filtros seguidos.
 * - Renderizar tarjetas de expediente interdimensional, paginación y modal
 *   con la ficha completa del personaje seleccionado.
 */
(function (global) {
  'use strict';

  const Utils = global.CitadelUtils;
  const API = global.CitadelAPI;

  /**
   * Estado centralizado de la aplicación.
   */
  const state = {
    filters: {
      name: '',
      status: '',
      species: '',
      gender: '',
      type: '',
    },
    page: 1,
    totalPages: 0,
    totalCount: 0,
    characters: [],
    activeController: null,
  };

  /**
   * Referencias cacheadas a elementos del DOM.
   */
  const dom = {
    searchForm: document.getElementById('searchForm'),
    nameInput: document.getElementById('filterName'),
    typeInput: document.getElementById('filterType'),
    speciesSelect: document.getElementById('filterSpecies'),
    genderSelect: document.getElementById('filterGender'),
    statusPills: document.querySelectorAll('.status-pill'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),

    totalCountEl: document.getElementById('totalCount'),
    pageSummaryEl: document.getElementById('pageSummary'),
    cacheBadgeEl: document.getElementById('cacheBadge'),

    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    emptyResetBtn: document.getElementById('emptyResetBtn'),
    errorState: document.getElementById('errorState'),
    errorMessageEl: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),

    charactersGrid: document.getElementById('charactersGrid'),

    paginationBar: document.getElementById('paginationBar'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
    paginationIndicator: document.getElementById('paginationIndicator'),

    modalOverlay: document.getElementById('dossierModal'),
    modalBody: document.getElementById('modalBody'),
    modalCloseBtn: document.getElementById('modalCloseBtn'),
  };

  /**
   * Controla qué vista de resultados se muestra en pantalla (carga, vacío,
   * error de red o cuadrícula de personajes).
   * @param {'loading'|'empty'|'error'|'results'} view
   */
  function setViewState(view) {
    dom.loadingState.hidden = view !== 'loading';
    dom.emptyState.hidden = view !== 'empty';
    dom.errorState.hidden = view !== 'error';

    const showResults = view === 'results';
    dom.charactersGrid.hidden = !showResults;
    dom.paginationBar.hidden = !showResults || state.totalPages <= 1;
  }

  /**
   * Actualiza los contadores de telemetría (coincidencias totales y página).
   * @param {boolean} fromCache
   */
  function updateTelemetry(fromCache) {
    dom.totalCountEl.textContent = state.totalCount.toLocaleString('es-MX');

    if (state.totalPages > 0) {
      dom.pageSummaryEl.textContent = `Página ${state.page} de ${state.totalPages}`;
      dom.paginationIndicator.textContent = `Página ${state.page} de ${state.totalPages}`;
    } else {
      dom.pageSummaryEl.textContent = 'Página 0 de 0';
      dom.paginationIndicator.textContent = 'Página 0 de 0';
    }

    dom.prevPageBtn.disabled = state.page <= 1;
    dom.nextPageBtn.disabled = state.page >= state.totalPages;

    if (dom.cacheBadgeEl) {
      dom.cacheBadgeEl.hidden = !fromCache;
    }
  }

  /**
   * Construye el HTML de una tarjeta de expediente interdimensional.
   * @param {Object} character
   * @param {number} index - Índice en la página actual para escalonar animación.
   * @returns {string}
   */
  function createCharacterCardHtml(character, index) {
    const statusKey = Utils.getStatusKey(character.status);
    const statusText = Utils.translateStatus(character.status);
    const speciesText = Utils.translateSpecies(character.species);
    const genderText = Utils.translateGender(character.gender);
    const originText = Utils.formatPlaceName(character.origin && character.origin.name);
    const locationText = Utils.formatPlaceName(character.location && character.location.name);
    const episodeCount = Array.isArray(character.episode) ? character.episode.length : 0;
    const narrative = Utils.generateCharacterDossier(character);
    const dossierId = Utils.formatDossierId(character.id);
    const typeRaw = String(character.type || '').trim();

    return `
      <article class="dossier-card" style="animation-delay: ${Math.min(index * 25, 250)}ms">
        <div class="card-top-bar">
          <span class="dossier-id">${Utils.escapeHtml(dossierId)}</span>
          <span class="status-badge status-badge--${statusKey}">
            <span class="pill-dot pill-dot--${statusKey}" aria-hidden="true"></span>
            ${Utils.escapeHtml(statusText)}
          </span>
        </div>

        <div class="portal-avatar-stage">
          <div class="portal-ring portal-ring--${statusKey}" aria-hidden="true"></div>
          <div class="portal-avatar-inner">
            <img
              src="${Utils.escapeHtml(character.image)}"
              alt="Retrato de ${Utils.escapeHtml(character.name)}"
              loading="lazy"
            >
          </div>
        </div>

        <h2 class="card-title">${Utils.escapeHtml(character.name)}</h2>

        <div class="card-tags">
          <span class="meta-chip meta-chip--cyan">${Utils.escapeHtml(speciesText)}</span>
          <span class="meta-chip">${Utils.escapeHtml(genderText)}</span>
          ${typeRaw ? `<span class="meta-chip">${Utils.escapeHtml(typeRaw)}</span>` : ''}
        </div>

        <p class="card-narrative">${Utils.escapeHtml(narrative)}</p>

        <div class="card-specs">
          <div class="spec-row">
            <span class="spec-label">Origen</span>
            <span class="spec-value" title="${Utils.escapeHtml(originText)}">${Utils.escapeHtml(originText)}</span>
          </div>
          <div class="spec-row">
            <span class="spec-label">Última ubicación</span>
            <span class="spec-value" title="${Utils.escapeHtml(locationText)}">${Utils.escapeHtml(locationText)}</span>
          </div>
          <div class="spec-row">
            <span class="spec-label">Episodios</span>
            <span class="spec-value">${episodeCount} ${episodeCount === 1 ? 'episodio' : 'episodios'}</span>
          </div>
        </div>

        <div class="card-footer">
          <button
            type="button"
            class="btn btn-ghost btn-dossier"
            data-character-id="${Number(character.id)}"
          >
            Ver Expediente
          </button>
        </div>
      </article>
    `;
  }

  /**
   * Renderiza el arreglo de personajes en la cuadrícula principal.
   * @param {Array<Object>} characters
   */
  function renderCharacters(characters) {
    dom.charactersGrid.innerHTML = characters
      .map((character, idx) => createCharacterCardHtml(character, idx))
      .join('');
  }

  /**
   * Ejecuta la consulta de personajes con los filtros y página actuales.
   * @param {Object} [options]
   * @param {boolean} [options.scrollToGrid=false]
   */
  async function loadCharacters(options = {}) {
    // Cancelar petición anterior si aún seguía pendiente
    if (state.activeController) {
      state.activeController.abort();
    }
    const controller = new AbortController();
    state.activeController = controller;

    setViewState('loading');

    try {
      const response = await API.fetchCharacters(
        {
          ...state.filters,
          page: state.page,
        },
        controller.signal
      );

      // Si esta petición ya no es la activa, ignoramos su resultado
      if (state.activeController !== controller) return;

      if (response.empty) {
        state.characters = [];
        state.totalCount = 0;
        state.totalPages = 0;
        updateTelemetry(response.fromCache);
        setViewState('empty');
        return;
      }

      state.characters = response.results;
      state.totalCount = response.info.count || response.results.length;
      state.totalPages = response.info.pages || 1;

      renderCharacters(state.characters);
      updateTelemetry(response.fromCache);
      setViewState('results');

      if (options.scrollToGrid) {
        dom.charactersGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        return;
      }

      state.characters = [];
      state.totalCount = 0;
      state.totalPages = 0;
      updateTelemetry(false);

      dom.errorMessageEl.textContent =
        'No fue posible establecer enlace con los servidores de la Ciudadela. Verifica tu conexión a internet e intenta de nuevo.';
      setViewState('error');
    } finally {
      if (state.activeController === controller) {
        state.activeController = null;
      }
    }
  }

  /**
   * Abre el modal con todos los datos técnicos ampliados de un personaje.
   * @param {number} characterId
   */
  function openDossierModal(characterId) {
    const character = state.characters.find((item) => item.id === characterId);
    if (!character) return;

    const statusKey = Utils.getStatusKey(character.status);
    const statusText = Utils.translateStatus(character.status);
    const speciesText = Utils.translateSpecies(character.species);
    const genderText = Utils.translateGender(character.gender);
    const originText = Utils.formatPlaceName(character.origin && character.origin.name);
    const locationText = Utils.formatPlaceName(character.location && character.location.name);
    const typeText = String(character.type || '').trim() || 'Estándar / Sin variante';
    const narrative = Utils.generateCharacterDossier(character);
    const episodes = Utils.extractEpisodeNumbers(character.episode);
    const createdText = Utils.formatRecordDate(character.created);
    const dossierId = Utils.formatDossierId(character.id);

    dom.modalBody.innerHTML = `
      <div class="modal-hero">
        <div class="portal-avatar-stage">
          <div class="portal-ring portal-ring--${statusKey}" aria-hidden="true"></div>
          <div class="portal-avatar-inner">
            <img src="${Utils.escapeHtml(character.image)}" alt="${Utils.escapeHtml(character.name)}">
          </div>
        </div>
        <div class="modal-hero-info">
          <div class="card-top-bar" style="margin-bottom: 0.55rem;">
            <span class="dossier-id">EXPEDIENTE ${Utils.escapeHtml(dossierId)}</span>
            <span class="status-badge status-badge--${statusKey}">
              <span class="pill-dot pill-dot--${statusKey}" aria-hidden="true"></span>
              ${Utils.escapeHtml(statusText)}
            </span>
          </div>
          <h2>${Utils.escapeHtml(character.name)}</h2>
          <p class="card-narrative" style="margin-bottom: 0;">${Utils.escapeHtml(narrative)}</p>
        </div>
      </div>

      <div class="modal-specs-grid">
        <div class="modal-spec-box">
          <span>Especie</span>
          <strong>${Utils.escapeHtml(speciesText)}</strong>
        </div>
        <div class="modal-spec-box">
          <span>Subespecie / Tipo</span>
          <strong>${Utils.escapeHtml(typeText)}</strong>
        </div>
        <div class="modal-spec-box">
          <span>Género</span>
          <strong>${Utils.escapeHtml(genderText)}</strong>
        </div>
        <div class="modal-spec-box">
          <span>Fecha de registro</span>
          <strong>${Utils.escapeHtml(createdText)}</strong>
        </div>
        <div class="modal-spec-box">
          <span>Planeta / Dimensión de Origen</span>
          <strong>${Utils.escapeHtml(originText)}</strong>
        </div>
        <div class="modal-spec-box">
          <span>Última Ubicación Conocida</span>
          <strong>${Utils.escapeHtml(locationText)}</strong>
        </div>
      </div>

      <div class="modal-spec-box">
        <span>Apariciones en episodios (${episodes.length})</span>
        <div class="modal-episodes-list">
          ${episodes
            .map((ep) => `<span class="ep-pill">EP ${Utils.escapeHtml(ep)}</span>`)
            .join('')}
        </div>
      </div>
    `;

    dom.modalOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
    dom.modalCloseBtn.focus();
  }

  /**
   * Cierra el modal de ficha completa.
   */
  function closeDossierModal() {
    if (dom.modalOverlay.hidden) return;
    dom.modalOverlay.hidden = true;
    document.body.style.overflow = '';
  }

  /**
   * Restablece todos los filtros y vuelve a la página 1.
   */
  function resetAllFilters() {
    state.filters = {
      name: '',
      status: '',
      species: '',
      gender: '',
      type: '',
    };
    state.page = 1;

    dom.nameInput.value = '';
    dom.typeInput.value = '';
    dom.speciesSelect.value = '';
    dom.genderSelect.value = '';

    dom.statusPills.forEach((pill) => {
      pill.setAttribute('aria-pressed', pill.dataset.status === '' ? 'true' : 'false');
    });

    loadCharacters();
  }

  /**
   * Registra los escuchadores de eventos de búsqueda, filtros, paginación y modal.
   */
  function bindEvents() {
    // Búsqueda reactiva con debounce de 400 ms para Nombre y Subespecie/Tipo
    const handleTextFilterChange = Utils.debounce(() => {
      state.filters.name = dom.nameInput.value.trim();
      state.filters.type = dom.typeInput.value.trim();
      state.page = 1;
      loadCharacters();
    }, 400);

    dom.nameInput.addEventListener('input', handleTextFilterChange);
    dom.typeInput.addEventListener('input', handleTextFilterChange);

    // Envío manual del formulario con el botón "Buscar" o tecla Enter
    dom.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.filters.name = dom.nameInput.value.trim();
      state.filters.type = dom.typeInput.value.trim();
      state.page = 1;
      loadCharacters();
    });

    // Filtro tipo píldora para Estado (status)
    dom.statusPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const selectedStatus = pill.dataset.status || '';
        if (state.filters.status === selectedStatus) return;

        state.filters.status = selectedStatus;
        state.page = 1;

        dom.statusPills.forEach((btn) => {
          btn.setAttribute('aria-pressed', btn === pill ? 'true' : 'false');
        });

        loadCharacters();
      });
    });

    // Selectores combinables de Especie y Género
    dom.speciesSelect.addEventListener('change', () => {
      state.filters.species = dom.speciesSelect.value;
      state.page = 1;
      loadCharacters();
    });

    dom.genderSelect.addEventListener('change', () => {
      state.filters.gender = dom.genderSelect.value;
      state.page = 1;
      loadCharacters();
    });

    // Botones de limpiar filtros y reintento ante fallo de red
    dom.clearFiltersBtn.addEventListener('click', resetAllFilters);
    dom.emptyResetBtn.addEventListener('click', resetAllFilters);
    dom.retryBtn.addEventListener('click', () => {
      API.clearCache();
      loadCharacters();
    });

    // Paginación conservando filtros activos
    dom.prevPageBtn.addEventListener('click', () => {
      if (state.page <= 1) return;
      state.page -= 1;
      loadCharacters({ scrollToGrid: true });
    });

    dom.nextPageBtn.addEventListener('click', () => {
      if (state.page >= state.totalPages) return;
      state.page += 1;
      loadCharacters({ scrollToGrid: true });
    });

    // Delegación de eventos para abrir modal de expediente desde cualquier tarjeta
    dom.charactersGrid.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-character-id]');
      if (!trigger) return;
      const id = Number(trigger.getAttribute('data-character-id'));
      openDossierModal(id);
    });

    // Cierre del modal por botón, clic fuera o tecla Escape
    dom.modalCloseBtn.addEventListener('click', closeDossierModal);
    dom.modalOverlay.addEventListener('click', (event) => {
      if (event.target === dom.modalOverlay) {
        closeDossierModal();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeDossierModal();
      }
    });
  }

  /**
   * Inicialización de la aplicación al cargar el documento.
   */
  function init() {
    bindEvents();
    loadCharacters();
  }

  init();
})(window);
