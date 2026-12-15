(function () {
    "use strict";

    var TOTAL_FECHAS_TEMPORADA = 9;
    var ZONE_KEYS = ["Z10", "Z9", "Z8", "Z7", "Z6", "Z5", "Z4", "Z3", "Z2", "Z1", "Z0"];
    var TIMELINE_MONTHS = ["Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov"];
    var PHOTO_KEYS = ["podio", "cierre"];

    var MONTH_ABBR_MAP = {
        enero: "Ene*",
        febrero: "Feb",
        marzo: "Mar",
        abril: "Abr",
        mayo: "May",
        junio: "Jun",
        julio: "Jul",
        agosto: "Ago",
        septiembre: "Sep",
        setiembre: "Sep",
        octubre: "Oct",
        noviembre: "Nov",
        diciembre: "Dic"
    };

    var PODIUM_CONFIG = [
        { className: "podium-card--first", medal: "🥇 Campeón", isFirst: true },
        { className: "podium-card--second", medal: "🥈 Subcampeón", isFirst: false },
        { className: "podium-card--third", medal: "🥉 Tercer Puesto", isFirst: false }
    ];

    var TARGET_CENTER_X = 180;
    var TARGET_CENTER_Y = 192;

    var TARGET_RINGS = [
        { key: "Z1", ring: 1, r: 152, tier: "outer", labelX: 144.5 },
        { key: "Z2", ring: 2, r: 137, tier: "outer", labelX: 129.5 },
        { key: "Z3", ring: 3, r: 122, tier: "outer", labelX: 114.5 },
        { key: "Z4", ring: 4, r: 107, tier: "outer", labelX: 99.5 },
        { key: "Z5", ring: 5, r: 92, tier: "outer", labelX: 84.5 },
        { key: "Z6", ring: 6, r: 77, tier: "outer", labelX: 69.5 },
        { key: "Z7", ring: 7, r: 62, tier: "black", labelX: 54.5 },
        { key: "Z8", ring: 8, r: 47, tier: "black", labelX: 39.5 },
        { key: "Z9", ring: 9, r: 32, tier: "black", labelX: 25.0 },
        { key: "Z10", ring: 10, r: 18, tier: "center", labelX: 0 }
    ];

    var ZONE_DESCRIPTIONS = {
        Z10: "Centro de Oro · Máxima precisión (10 pts)",
        Z9: "Anillo 9 · Zona Negra interna (9 pts)",
        Z8: "Anillo 8 · Zona Negra intermedia (8 pts)",
        Z7: "Anillo 7 · Borde Zona Negra (7 pts)",
        Z6: "Anillo 6 · Corona exterior próxima (6 pts)",
        Z5: "Anillo 5 · Zona media (5 pts)",
        Z4: "Anillo 4 · Zona exterior (4 pts)",
        Z3: "Anillo 3 · Periferia interna (3 pts)",
        Z2: "Anillo 2 · Periferia media (2 pts)",
        Z1: "Anillo 1 · Borde exterior del blanco (1 pt)",
        Z0: "Z0 · Impactos fuera de zona puntuable (0 pts)"
    };

    var state = {
        activeFilter: "all",
        searchQuery: "",
        sortBy: "pos",
        activeZone: null,
        selectedMonthIdx: 8,
        compareA: null,
        compareB: null,
        currentLightboxKey: null,
        isLightboxOpen: false,
        isShooterModalOpen: false,
        currentModalShooterId: null,
        isNavOpen: false,
        lastFocusedElement: null,
        reducedMotion: false,
        revealObserver: null,
        revealTimerId: null,
        counterObserver: null,
        modalFlags: {
            shooterUsesHidden: false,
            lightboxUsesHidden: false
        }
    };

    var dom = {};
    var torneoData = null;

    /**
     * Escapa caracteres especiales HTML para prevenir XSS al insertar texto en plantillas.
     * @param {*} value
     * @returns {string}
     */
    function escapeHtml(value) {
        if (value === null || value === undefined) {
            return "";
        }
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    /**
     * Normaliza un texto a minúsculas sin tildes para búsqueda insensible a acentos.
     * @param {*} str
     * @returns {string}
     */
    function normalizeText(str) {
        if (str === null || str === undefined) {
            return "";
        }
        return String(str)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
    }

    /**
     * Convierte un valor numérico con respaldo seguro frente a NaN o nulos.
     * @param {*} value
     * @param {number} fallback
     * @returns {number}
     */
    function toFiniteNumber(value, fallback) {
        if (value === null || value === undefined || value === "") {
            return fallback;
        }
        var num = Number(value);
        return Number.isFinite(num) ? num : fallback;
    }

    /**
     * Formatea enteros con separador de miles estilo es-AR (punto) de forma determinística.
     * @param {number} value
     * @returns {string}
     */
    function formatIntThousands(value) {
        var rounded = Math.round(toFiniteNumber(value, 0));
        return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }

    /**
     * Formatea un decimal con coma o punto según convención elegida.
     * @param {number} value
     * @param {number} decimals
     * @param {boolean} useComma
     * @returns {string}
     */
    function formatDecimal(value, decimals, useComma) {
        var num = toFiniteNumber(value, 0);
        var fixed = num.toFixed(decimals);
        return useComma ? fixed.replace(".", ",") : fixed;
    }

    /**
     * Formatea el promedio de un tirador de manera segura ante 0 o 1 fecha.
     * @param {Object} shooter
     * @param {boolean} withUnit
     * @returns {string}
     */
    function formatShooterAverage(shooter, withUnit) {
        var fechas = toFiniteNumber(shooter && shooter.fechas, 0);
        if (fechas <= 0) {
            return "—";
        }
        var rawAvg = shooter && shooter.promedio;
        var avg = (typeof rawAvg === "number" && Number.isFinite(rawAvg))
            ? rawAvg
            : toFiniteNumber(shooter && shooter.totalScore, 0) / fechas;
        if (!Number.isFinite(avg)) {
            return "—";
        }
        return avg.toFixed(1) + (withUnit ? " pts" : "");
    }

    /**
     * Abrevia nombres de mes preservando asterisco si corresponde a fecha extraordinaria.
     * @param {string} monthLabel
     * @returns {string}
     */
    function abbreviateMonth(monthLabel) {
        var raw = String(monthLabel || "").trim();
        if (!raw) {
            return "—";
        }
        var hasAsterisk = raw.indexOf("*") !== -1;
        var clean = normalizeText(raw.replace(/\*/g, ""));
        var abbr = MONTH_ABBR_MAP[clean];
        if (!abbr) {
            abbr = raw.replace(/\*/g, "").trim().slice(0, 3);
        }
        if (hasAsterisk && abbr.indexOf("*") === -1) {
            abbr += "*";
        }
        return abbr;
    }

    /**
     * Valida que una ruta de imagen sea segura para asignar al atributo src.
     * @param {*} filePath
     * @returns {string}
     */
    function getSafeImagePath(filePath) {
        if (typeof filePath !== "string") {
            return "";
        }
        var trimmed = filePath.trim();
        if (!trimmed || /^\s*(?:javascript|vbscript|data:text\/html):/i.test(trimmed)) {
            return "";
        }
        return trimmed;
    }

    /**
     * Busca un tirador por ID dentro de TORNEO_2026.rankings.
     * @param {string|number} id
     * @returns {Object|null}
     */
    function findShooterById(id) {
        if (!torneoData || !Array.isArray(torneoData.rankings) || id === null || id === undefined) {
            return null;
        }
        var targetId = String(id);
        for (var i = 0; i < torneoData.rankings.length; i += 1) {
            if (String(torneoData.rankings[i].id) === targetId) {
                return torneoData.rankings[i];
            }
        }
        return null;
    }

    /**
     * Determina el rival directo más representativo para comparar a un tirador dado.
     * @param {string|number} shooterId
     * @returns {string|null}
     */
    function getDirectRivalId(shooterId) {
        var rankings = Array.isArray(torneoData && torneoData.rankings) ? torneoData.rankings : [];
        if (rankings.length < 2) {
            return rankings[0] ? String(rankings[0].id) : null;
        }
        var target = String(shooterId);
        var idx = -1;
        for (var i = 0; i < rankings.length; i += 1) {
            if (String(rankings[i].id) === target) {
                idx = i;
                break;
            }
        }
        if (idx === -1) {
            return String(rankings[1].id);
        }
        var current = rankings[idx];
        if (rankings[idx + 1] && rankings[idx + 1].totalScore === current.totalScore) {
            return String(rankings[idx + 1].id);
        }
        if (rankings[idx - 1] && rankings[idx - 1].totalScore === current.totalScore) {
            return String(rankings[idx - 1].id);
        }
        if (idx === 0) {
            return String(rankings[1].id);
        }
        if (idx <= 2) {
            return String(rankings[0].id);
        }
        return String(rankings[idx - 1].id);
    }

    /**
     * Cachea referencias a todos los nodos del DOM definidos en index.html.
     */
    function cacheDom() {
        dom.heroKpis = document.getElementById("heroKpis");
        dom.podiumStage = document.getElementById("podiumStage");
        dom.podiumPhotoCard = document.getElementById("podiumPhotoCard");
        dom.podiumPhotoImg = document.getElementById("podiumPhotoImg");
        dom.podiumPhotoTitle = document.getElementById("podiumPhotoTitle");
        dom.podiumPhotoDesc = document.getElementById("podiumPhotoDesc");

        dom.statsGrid = document.getElementById("statsGrid");
        dom.targetSvgWrap = document.getElementById("targetSvgWrap");
        dom.targetZ0Pill = document.querySelector(".target-z0-pill");
        dom.targetResetBtn = document.getElementById("targetResetBtn");
        dom.targetReadout = document.getElementById("targetReadout");
        dom.globalZonesBars = document.getElementById("globalZonesBars");

        dom.monthlyTrendChart = document.getElementById("monthlyTrendChart");
        dom.monthlyDetailCard = document.getElementById("monthlyDetailCard");
        dom.consistencyList = document.getElementById("consistencyList");
        dom.weaponsGrid = document.getElementById("weaponsGrid");

        dom.comparePresets = document.getElementById("comparePresets");
        dom.compareSelectA = document.getElementById("compareSelectA");
        dom.compareSwapBtn = document.getElementById("compareSwapBtn");
        dom.compareSelectB = document.getElementById("compareSelectB");
        dom.compareChartWrap = document.getElementById("compareChartWrap");
        dom.compareMetricsWrap = document.getElementById("compareMetricsWrap");

        dom.searchShooter = document.getElementById("searchShooter");
        dom.filterButtons = document.getElementById("filterButtons");
        dom.sortSelect = document.getElementById("sortSelect");
        dom.resultsCount = document.getElementById("resultsCount");
        dom.tieCallout = document.querySelector(".tie-callout");
        dom.rankingBody = document.getElementById("rankingBody");
        dom.emptyState = document.getElementById("emptyState");

        dom.closingPhotoCard = document.getElementById("closingPhotoCard");
        dom.closingPhotoImg = document.getElementById("closingPhotoImg");
        dom.closingPhotoTitle = document.getElementById("closingPhotoTitle");
        dom.closingPhotoDesc = document.getElementById("closingPhotoDesc");

        dom.shooterModal = document.getElementById("shooterModal");
        dom.modalClose = document.getElementById("modalClose");
        dom.modalRankBadge = document.getElementById("modalRankBadge");
        dom.modalShooterName = document.getElementById("modalShooterName");
        dom.modalShooterMeta = document.getElementById("modalShooterMeta");
        dom.modalCompareBtn = document.getElementById("modalCompareBtn");
        dom.modalKpiRow = document.getElementById("modalKpiRow");
        dom.modalChartWrap = document.getElementById("modalChartWrap");
        dom.modalZonesWrap = document.getElementById("modalZonesWrap");
        dom.modalMonthlyBody = document.getElementById("modalMonthlyBody");

        dom.lightboxModal = document.getElementById("lightboxModal");
        dom.lightboxClose = document.getElementById("lightboxClose");
        dom.lightboxPrev = document.getElementById("lightboxPrev");
        dom.lightboxNext = document.getElementById("lightboxNext");
        dom.lightboxImg = document.getElementById("lightboxImg");
        dom.lightboxTag = document.getElementById("lightboxTag");
        dom.lightboxTitle = document.getElementById("lightboxTitle");
        dom.lightboxCaption = document.getElementById("lightboxCaption");
        dom.lightboxCounter = document.getElementById("lightboxCounter");

        dom.navToggle = document.getElementById("navToggle");
        dom.navLinks = document.getElementById("navLinks");

        state.modalFlags.shooterUsesHidden = Boolean(dom.shooterModal && dom.shooterModal.hasAttribute("hidden"));
        state.modalFlags.lightboxUsesHidden = Boolean(dom.lightboxModal && dom.lightboxModal.hasAttribute("hidden"));
    }

    /**
     * Sincroniza el bloqueo de scroll del body mientras haya un modal o lightbox abierto.
     */
    function syncBodyScrollLock() {
        var hasOpenModal = state.isShooterModalOpen || state.isLightboxOpen;
        document.body.classList.toggle("modal-open", hasOpenModal);
        document.body.style.overflow = hasOpenModal ? "hidden" : "";
    }

    /**
     * Ajusta --svg-line-length al largo real de cada .svg-draw-line para un trazado exacto.
     * @param {HTMLElement|null} container
     */
    function syncSvgLineLengths(container) {
        if (!container || state.reducedMotion) {
            return;
        }
        var lines = container.querySelectorAll(".svg-draw-line");
        for (var i = 0; i < lines.length; i += 1) {
            if (typeof lines[i].getTotalLength === "function") {
                try {
                    var len = Math.ceil(lines[i].getTotalLength());
                    if (Number.isFinite(len) && len > 0) {
                        lines[i].style.setProperty("--svg-line-length", String(len));
                    }
                } catch (err) {
                    // Ignora nodos aún sin geometría en entornos sin layout (ej. tests Node)
                }
            }
        }
    }

    /**
     * Revela todos los elementos .reveal-on-scroll y limpia observadores/timers activos.
     */
    function revealAllPendingElements() {
        var elements = document.querySelectorAll(".reveal-on-scroll");
        for (var i = 0; i < elements.length; i += 1) {
            elements[i].classList.add("is-revealed");
        }
        if (state.revealObserver) {
            state.revealObserver.disconnect();
            state.revealObserver = null;
        }
        if (state.revealTimerId) {
            window.clearTimeout(state.revealTimerId);
            state.revealTimerId = null;
        }
    }

    /**
     * Inicializa animaciones de aparición progresiva al hacer scroll con fallback seguro de 900ms.
     */
    function initScrollAnimations() {
        var elements = document.querySelectorAll(".reveal-on-scroll");
        if (!elements.length) {
            return;
        }
        if (state.reducedMotion || typeof window.IntersectionObserver !== "function") {
            revealAllPendingElements();
            return;
        }

        if (state.revealObserver) {
            state.revealObserver.disconnect();
        }
        if (state.revealTimerId) {
            window.clearTimeout(state.revealTimerId);
        }

        state.revealObserver = new window.IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i += 1) {
                if (entries[i].isIntersecting) {
                    entries[i].target.classList.add("is-revealed");
                    if (state.revealObserver) {
                        state.revealObserver.unobserve(entries[i].target);
                    }
                }
            }
        }, {
            threshold: 0.05,
            rootMargin: "0px 0px -20px 0px"
        });

        var viewportH = window.innerHeight || document.documentElement.clientHeight || 900;
        for (var j = 0; j < elements.length; j += 1) {
            var el = elements[j];
            if (el.classList.contains("is-revealed")) {
                continue;
            }
            var rect = el.getBoundingClientRect();
            if (rect.top < viewportH * 0.96 && rect.bottom > 0) {
                el.classList.add("is-revealed");
            } else {
                state.revealObserver.observe(el);
            }
        }

        state.revealTimerId = window.setTimeout(revealAllPendingElements, 900);
    }

    /**
     * Parsea configuración numérica de un elemento [data-count].
     * @param {HTMLElement} el
     * @returns {Object|null}
     */
    function parseCounterConfig(el) {
        var raw = el.getAttribute("data-count");
        if (raw === null) {
            return null;
        }
        var prefixAttr = el.getAttribute("data-prefix");
        var suffixAttr = el.getAttribute("data-suffix");
        var decimalsAttr = el.getAttribute("data-decimals");
        var thousandsAttr = el.getAttribute("data-thousands") === "true";

        var trimmed = String(raw).trim();
        var match = trimmed.match(/^([^0-9+-]*?)([+-]?\d+(?:[.,]\d+)?)(.*)$/);
        if (!match) {
            return null;
        }

        var numStr = match[2];
        var usesComma = el.hasAttribute("data-comma")
            ? el.getAttribute("data-comma") === "true"
            : numStr.indexOf(",") !== -1;

        var decimals = 0;
        if (decimalsAttr !== null && decimalsAttr !== "") {
            decimals = Math.max(0, parseInt(decimalsAttr, 10) || 0);
        } else if (!thousandsAttr) {
            var decPart = numStr.split(/[.,]/)[1];
            if (decPart) {
                decimals = decPart.length;
            }
        }

        var target = parseFloat(numStr.replace(",", "."));
        if (!Number.isFinite(target)) {
            return null;
        }

        return {
            prefix: prefixAttr !== null ? prefixAttr : match[1],
            suffix: suffixAttr !== null ? suffixAttr : match[3],
            target: target,
            decimals: decimals,
            usesComma: usesComma,
            useThousands: thousandsAttr
        };
    }

    /**
     * Formatea un valor numérico según la configuración del contador.
     * @param {number} val
     * @param {Object} cfg
     * @returns {string}
     */
    function formatCounterValue(val, cfg) {
        var numStr;
        if (cfg.decimals > 0) {
            numStr = formatDecimal(val, cfg.decimals, cfg.usesComma);
        } else if (cfg.useThousands) {
            numStr = formatIntThousands(val);
        } else {
            numStr = String(Math.round(val));
        }
        return cfg.prefix + numStr + cfg.suffix;
    }

    /**
     * Ejecuta la animación de conteo progresivo con requestAnimationFrame sobre un elemento.
     * @param {HTMLElement} el
     */
    function runCounterAnimation(el) {
        if (!el || el.getAttribute("data-counted") === "1") {
            return;
        }
        var cfg = parseCounterConfig(el);
        if (!cfg) {
            return;
        }
        el.setAttribute("data-counted", "1");

        var finalText = formatCounterValue(cfg.target, cfg);
        if (state.reducedMotion || typeof window.requestAnimationFrame !== "function") {
            el.textContent = finalText;
            return;
        }

        var duration = 640;
        var startTime = null;

        function tick(now) {
            if (startTime === null) {
                startTime = now;
            }
            var elapsed = now - startTime;
            var progress = Math.min(1, elapsed / duration);
            var eased = 1 - Math.pow(1 - progress, 3);
            var currentVal = cfg.target * eased;
            el.textContent = formatCounterValue(currentVal, cfg);
            if (progress < 1) {
                window.requestAnimationFrame(tick);
            } else {
                el.textContent = finalText;
            }
        }

        window.requestAnimationFrame(tick);
    }

    /**
     * Anima contadores [data-count] respetando prefers-reduced-motion y visibilidad.
     * @param {Document|HTMLElement} root
     */
    function animateCounters(root) {
        var container = root || document;
        var nodes = container.querySelectorAll("[data-count]");
        if (!nodes.length) {
            return;
        }

        if (state.reducedMotion || typeof window.IntersectionObserver !== "function") {
            for (var i = 0; i < nodes.length; i += 1) {
                runCounterAnimation(nodes[i]);
            }
            return;
        }

        if (state.counterObserver) {
            state.counterObserver.disconnect();
        }

        state.counterObserver = new window.IntersectionObserver(function (entries) {
            for (var j = 0; j < entries.length; j += 1) {
                if (entries[j].isIntersecting) {
                    runCounterAnimation(entries[j].target);
                    if (state.counterObserver) {
                        state.counterObserver.unobserve(entries[j].target);
                    }
                }
            }
        }, {
            threshold: 0.1
        });

        var viewportH = window.innerHeight || document.documentElement.clientHeight || 900;
        for (var k = 0; k < nodes.length; k += 1) {
            var node = nodes[k];
            if (node.getAttribute("data-counted") === "1") {
                continue;
            }
            var rect = node.getBoundingClientRect();
            if (rect.top < viewportH && rect.bottom > 0) {
                runCounterAnimation(node);
            } else {
                state.counterObserver.observe(node);
            }
        }
    }

    /**
     * Renderiza las 4 tarjetas KPI del Hero (#heroKpis) con soporte de conteo progresivo.
     */
    function renderHeroKpis() {
        if (!dom.heroKpis) {
            return;
        }
        var stats = torneoData.stats || {};
        var meta = torneoData.meta || {};

        var totalParticipantes = toFiniteNumber(stats.totalParticipantes, 0);
        var conTiradas = toFiniteNumber(stats.participantesConTiradas, 0);
        var totalFechas = toFiniteNumber(stats.totalFechasDisputadas, TOTAL_FECHAS_TEMPORADA);
        var puntajeCampeon = toFiniteNumber(stats.puntajeCampeon, 0);
        var campeonNombre = stats.campeonNombre || "—";
        var totalDisparos = toFiniteNumber(stats.totalDisparos, 0);
        var totalTiradas = toFiniteNumber(stats.totalTiradasRegistradas, 0);
        var temporada = meta.temporada || "Marzo – Noviembre 2026";

        var cards = [
            {
                label: "Participantes",
                count: String(totalParticipantes),
                suffix: "",
                thousands: false,
                display: String(totalParticipantes),
                sub: conTiradas + " con puntaje oficial"
            },
            {
                label: "Fechas Disputadas",
                count: String(totalFechas),
                suffix: "",
                thousands: false,
                display: String(totalFechas),
                sub: temporada
            },
            {
                label: "Puntaje Campeón",
                count: String(puntajeCampeon),
                suffix: " pts",
                thousands: false,
                display: puntajeCampeon + " pts",
                sub: campeonNombre
            },
            {
                label: "Disparos Oficiales",
                count: String(totalDisparos),
                suffix: "",
                thousands: true,
                display: formatIntThousands(totalDisparos),
                sub: totalTiradas + " tarjetas registradas"
            }
        ];

        dom.heroKpis.innerHTML = cards.map(function (card) {
            return (
                '<article class="kpi-card">' +
                    '<div class="kpi-label">' + escapeHtml(card.label) + "</div>" +
                    '<div class="kpi-value" data-count="' + escapeHtml(card.count) + '"' +
                        (card.suffix ? ' data-suffix="' + escapeHtml(card.suffix) + '"' : "") +
                        (card.thousands ? ' data-thousands="true"' : "") +
                        ' aria-label="' + escapeHtml(card.display) + '">' +
                        escapeHtml(card.display) +
                    "</div>" +
                    '<div class="kpi-sub">' + escapeHtml(card.sub) + "</div>" +
                "</article>"
            );
        }).join("");
    }

    /**
     * Renderiza el Podio Oficial (#podiumStage) con botones de ficha y comparación directa.
     */
    function renderPodium() {
        if (!dom.podiumStage) {
            return;
        }
        var topThree = (torneoData.rankings || []).slice(0, 3);
        dom.podiumStage.innerHTML = topThree.map(function (shooter, index) {
            var configIndex = (shooter.pos >= 1 && shooter.pos <= 3) ? (shooter.pos - 1) : index;
            var cfg = PODIUM_CONFIG[configIndex] || PODIUM_CONFIG[index] || PODIUM_CONFIG[2];
            var fechas = toFiniteNumber(shooter.fechas, 0);
            var z10 = toFiniteNumber(shooter.z10, 0);
            var totalScore = toFiniteNumber(shooter.totalScore, 0);
            var avgText = formatShooterAverage(shooter, false);
            var rivalId = getDirectRivalId(shooter.id);
            var sheenHtml = cfg.isFirst ? '<div class="champion-sheen" aria-hidden="true"></div>' : "";

            return (
                '<article class="podium-card ' + escapeHtml(cfg.className) + '">' +
                    sheenHtml +
                    '<div class="podium-rank-band">' +
                        '<span class="podium-medal">' + escapeHtml(cfg.medal) + "</span>" +
                        '<span class="podium-pos">' + escapeHtml(shooter.pos) + ".°</span>" +
                    "</div>" +
                    '<h3 class="podium-name">' + escapeHtml(shooter.nombre) + "</h3>" +
                    '<p class="podium-weapon">' + escapeHtml(shooter.arma || "Sin especificar") + " · " + escapeHtml(shooter.calibre || "9 mm") + "</p>" +
                    '<div class="podium-score">' +
                        '<span class="podium-score-num" data-count="' + escapeHtml(totalScore) + '">' + escapeHtml(totalScore) + "</span>" +
                        '<span class="podium-score-unit">pts</span>' +
                    "</div>" +
                    '<div class="podium-meta-row">' +
                        '<span class="podium-meta-item">Fechas: <strong>' + escapeHtml(fechas) + "/" + TOTAL_FECHAS_TEMPORADA + "</strong></span>" +
                        '<span class="podium-meta-item">Prom: <strong>' + escapeHtml(avgText) + "</strong></span>" +
                        '<span class="podium-meta-item">Centros Z10: <strong>' + escapeHtml(z10) + "</strong></span>" +
                    "</div>" +
                    '<div class="podium-actions">' +
                        '<button type="button" class="btn-podium-detail" data-shooter-id="' + escapeHtml(shooter.id) + '">Ver ficha completa</button>' +
                        '<button type="button" class="btn-podium-compare" data-compare-id="' + escapeHtml(shooter.id) + '" data-rival-id="' + escapeHtml(rivalId || "") + '">Comparar duelo</button>' +
                    "</div>" +
                "</article>"
            );
        }).join("");
    }

    /**
     * Pobla las 2 fotografías oficiales del torneo (podio y cierre) desde TORNEO_2026.photos.
     */
    function renderOfficialPhotos() {
        var photos = (torneoData && torneoData.photos) ? torneoData.photos : {};
        var podio = photos.podio;
        if (podio) {
            var podioSrc = getSafeImagePath(podio.file);
            if (dom.podiumPhotoImg && podioSrc) {
                if (dom.podiumPhotoImg.getAttribute("src") !== podioSrc) {
                    dom.podiumPhotoImg.src = podioSrc;
                }
                dom.podiumPhotoImg.alt = podio.title || "Podio Oficial Torneo SITAS 2026";
            }
            if (dom.podiumPhotoTitle && podio.title) {
                dom.podiumPhotoTitle.textContent = podio.title;
            }
            if (dom.podiumPhotoDesc && podio.caption) {
                dom.podiumPhotoDesc.textContent = podio.caption;
            }
        }

        var cierre = photos.cierre;
        if (cierre) {
            var cierreSrc = getSafeImagePath(cierre.file);
            if (dom.closingPhotoImg && cierreSrc) {
                if (dom.closingPhotoImg.getAttribute("src") !== cierreSrc) {
                    dom.closingPhotoImg.src = cierreSrc;
                }
                dom.closingPhotoImg.alt = cierre.title || "Cierre y entrega de diplomas Torneo SITAS 2026";
            }
            if (dom.closingPhotoTitle && cierre.title) {
                dom.closingPhotoTitle.textContent = cierre.title;
            }
            if (dom.closingPhotoDesc && cierre.caption) {
                dom.closingPhotoDesc.textContent = cierre.caption;
            }
        }
    }

    /**
     * Renderiza las 4 tarjetas principales de Telemetría (#statsGrid).
     */
    function renderStatsGrid() {
        if (!dom.statsGrid) {
            return;
        }
        var stats = torneoData.stats || {};
        var recordFecha = stats.recordFecha || {};
        var reyCentros = stats.reyCentros || {};
        var masRegular = stats.masRegularCompleto || {};
        var zonaNegra = stats.zonaNegraGlobal || {};
        var anillo7Plus = stats.anillo7PlusGlobal || {};

        var recordPuntaje = toFiniteNumber(recordFecha.puntaje, 0);
        var recordZ10 = toFiniteNumber(recordFecha.z10, 0);
        var reyZ10 = toFiniteNumber(reyCentros.z10, 0);
        var reyPct = toFiniteNumber(reyCentros.pctZ10, 0);
        var stdVal = toFiniteNumber(masRegular.stdDev, 0);
        var zonaNegraPct = toFiniteNumber(zonaNegra.pct, 0);
        var zonaNegraHits = toFiniteNumber(zonaNegra.impactos, 0);
        var totalDisparos = toFiniteNumber(stats.totalDisparos, 1660);
        var anillo7Pct = toFiniteNumber(anillo7Plus.pct, 73.3);

        var cards = [
            {
                eyebrow: "Mejor Fecha Individual",
                count: String(recordPuntaje),
                prefix: "",
                suffix: " / 100 pts",
                decimals: 0,
                display: recordPuntaje + " / 100 pts",
                winner: recordFecha.tirador || "—",
                detail: "Registrado en " + (recordFecha.mes || "—") + (recordZ10 ? " (" + recordZ10 + " centros Z10)" : "")
            },
            {
                eyebrow: "Mayor Precisión (Z10)",
                count: String(reyZ10),
                prefix: "",
                suffix: " centros",
                decimals: 0,
                display: reyZ10 + " centros",
                winner: reyCentros.tirador || "—",
                detail: formatDecimal(reyPct, 1, true) + "% de sus disparos impactaron en el centro Z10"
            },
            {
                eyebrow: "Mayor Regularidad (9/9)",
                count: stdVal.toFixed(2),
                prefix: "±",
                suffix: " pts",
                decimals: 2,
                display: "±" + stdVal.toFixed(2) + " pts",
                winner: masRegular.tirador || "—",
                detail: "Menor desvío estándar en " + toFiniteNumber(masRegular.fechas, TOTAL_FECHAS_TEMPORADA) +
                    " fechas (rango " + toFiniteNumber(masRegular.min, 0) + "–" + toFiniteNumber(masRegular.max, 0) + " pts)"
            },
            {
                eyebrow: "Precisión Zona Negra",
                count: zonaNegraPct.toFixed(1),
                prefix: "",
                suffix: " %",
                decimals: 1,
                display: zonaNegraPct.toFixed(1) + " %",
                winner: formatIntThousands(zonaNegraHits) + " impactos Z9–Z10",
                detail: "Sobre " + formatIntThousands(totalDisparos) + " tiros (" + formatDecimal(anillo7Pct, 1, true) + "% en anillo 7+)"
            }
        ];

        dom.statsGrid.innerHTML = cards.map(function (card) {
            return (
                '<article class="stat-card">' +
                    '<div class="stat-eyebrow">' + escapeHtml(card.eyebrow) + "</div>" +
                    '<div class="stat-value" data-count="' + escapeHtml(card.count) + '"' +
                        (card.prefix ? ' data-prefix="' + escapeHtml(card.prefix) + '"' : "") +
                        (card.suffix ? ' data-suffix="' + escapeHtml(card.suffix) + '"' : "") +
                        (card.decimals ? ' data-decimals="' + escapeHtml(card.decimals) + '"' : "") +
                        ' aria-label="' + escapeHtml(card.display) + '">' +
                        escapeHtml(card.display) +
                    "</div>" +
                    '<div class="stat-winner">' + escapeHtml(card.winner) + "</div>" +
                    '<div class="stat-detail">' + escapeHtml(card.detail) + "</div>" +
                "</article>"
            );
        }).join("");
    }

    /**
     * Obtiene el arreglo globalZones de Z10 a Z0 (con cálculo de respaldo desde rankings si faltara).
     * @returns {Array<Object>}
     */
    function getGlobalZonesList() {
        var stats = torneoData && torneoData.stats ? torneoData.stats : {};
        if (Array.isArray(stats.globalZones) && stats.globalZones.length > 0) {
            return stats.globalZones;
        }
        var rankings = Array.isArray(torneoData && torneoData.rankings) ? torneoData.rankings : [];
        var totals = Object.create(null);
        var grandTotalHits = 0;
        ZONE_KEYS.forEach(function (k) {
            totals[k] = 0;
        });
        rankings.forEach(function (shooter) {
            var z = shooter.zones || {};
            ZONE_KEYS.forEach(function (k) {
                var hits = toFiniteNumber(z[k], 0);
                totals[k] += hits;
                grandTotalHits += hits;
            });
        });
        var cumHits = 0;
        return ZONE_KEYS.map(function (key) {
            var ring = parseInt(key.slice(1), 10);
            var hits = totals[key];
            cumHits += hits;
            var pct = grandTotalHits > 0 ? (hits / grandTotalHits) * 100 : 0;
            var cumPct = grandTotalHits > 0 ? (cumHits / grandTotalHits) * 100 : 0;
            return {
                key: key,
                ring: ring,
                label: key,
                hits: hits,
                pct: Number(pct.toFixed(1)),
                cumHits: cumHits,
                cumPct: Number(cumPct.toFixed(1)),
                points: hits * ring,
                isBlackCenter: key === "Z10" || key === "Z9",
                isAimingBlack: ring >= 7
            };
        });
    }

    /**
     * Busca los datos de una zona específica (Z10..Z0).
     * @param {string} zoneKey
     * @returns {Object|null}
     */
    function findZoneData(zoneKey) {
        var zones = getGlobalZonesList();
        for (var i = 0; i < zones.length; i += 1) {
            if (zones[i].key === zoneKey) {
                return zones[i];
            }
        }
        return null;
    }

    /**
     * Construye el SVG proporcional del blanco oficial de 15 metros (#targetSvgWrap).
     */
    function renderTargetSvg() {
        if (!dom.targetSvgWrap) {
            return;
        }
        var zones = getGlobalZonesList();
        var zoneMap = Object.create(null);
        zones.forEach(function (z) {
            zoneMap[z.key] = z;
        });

        var ringsSvg = TARGET_RINGS.map(function (ring) {
            var info = zoneMap[ring.key] || { hits: 0, pct: 0 };
            var fillColor;
            var strokeColor;
            var strokeWidth = "1.2";

            if (ring.tier === "center") {
                fillColor = "#B88933";
                strokeColor = "#FDFBF7";
                strokeWidth = "1.4";
            } else if (ring.tier === "black") {
                fillColor = "#1C2328";
                strokeColor = "rgba(247, 244, 236, 0.34)";
            } else {
                fillColor = "#EFE8DA";
                strokeColor = "#B8AD99";
            }

            var aria = "Zona " + ring.key + ": " + formatIntThousands(info.hits) +
                " impactos (" + formatDecimal(info.pct, 1, true) + "%)";

            return (
                '<circle class="target-ring target-ring--' + ring.tier + '"' +
                    ' data-zone="' + ring.key + '"' +
                    ' cx="' + TARGET_CENTER_X + '" cy="' + TARGET_CENTER_Y + '" r="' + ring.r + '"' +
                    ' fill="' + fillColor + '"' +
                    ' stroke="' + strokeColor + '"' +
                    ' stroke-width="' + strokeWidth + '"' +
                    ' tabindex="0" role="button" aria-pressed="false"' +
                    ' aria-label="' + escapeHtml(aria) + '">' +
                    "<title>" + escapeHtml(aria) + "</title>" +
                "</circle>"
            );
        }).join("");

        var ringLabelsSvg = TARGET_RINGS.map(function (ring) {
            if (ring.ring === 10) {
                return (
                    '<circle cx="' + TARGET_CENTER_X + '" cy="' + TARGET_CENTER_Y + '" r="8" fill="#9E1B24" stroke="rgba(253,251,247,0.75)" stroke-width="0.9" pointer-events="none"></circle>' +
                    '<text class="target-ring-label target-ring-label--center" x="' + TARGET_CENTER_X + '" y="' + (TARGET_CENTER_Y + 0.5) + '" text-anchor="middle" dominant-baseline="central" font-size="8.2" font-weight="700" fill="#FDFBF7" pointer-events="none">10</text>'
                );
            }
            var textColor = ring.tier === "black" ? "rgba(247, 244, 236, 0.85)" : "#4F5961";
            var xRight = (TARGET_CENTER_X + ring.labelX).toFixed(1);
            var xLeft = (TARGET_CENTER_X - ring.labelX).toFixed(1);
            var labelY = (TARGET_CENTER_Y + 0.5).toFixed(1);
            return (
                '<text class="target-ring-label" x="' + xRight + '" y="' + labelY + '" text-anchor="middle" dominant-baseline="central" font-size="8.2" font-weight="700" fill="' + textColor + '" pointer-events="none">' + ring.ring + "</text>" +
                '<text class="target-ring-label" x="' + xLeft + '" y="' + labelY + '" text-anchor="middle" dominant-baseline="central" font-size="8.2" font-weight="700" fill="' + textColor + '" pointer-events="none">' + ring.ring + "</text>"
            );
        }).join("");

        var reticlesSvg =
            '<rect x="8" y="8" width="344" height="344" rx="14" fill="none" stroke="rgba(201, 188, 165, 0.75)" stroke-width="1" pointer-events="none"></rect>' +
            '<line x1="180" y1="31" x2="180" y2="39" stroke="rgba(184, 137, 51, 0.45)" stroke-width="1" pointer-events="none"></line>' +
            '<line x1="180" y1="345" x2="180" y2="352" stroke="rgba(184, 137, 51, 0.45)" stroke-width="1" pointer-events="none"></line>' +
            '<line x1="12" y1="' + TARGET_CENTER_Y + '" x2="27" y2="' + TARGET_CENTER_Y + '" stroke="rgba(184, 137, 51, 0.45)" stroke-width="1" pointer-events="none"></line>' +
            '<line x1="333" y1="' + TARGET_CENTER_Y + '" x2="348" y2="' + TARGET_CENTER_Y + '" stroke="rgba(184, 137, 51, 0.45)" stroke-width="1" pointer-events="none"></line>' +
            '<text x="180" y="23" text-anchor="middle" font-size="8.8" font-weight="700" fill="#4F596E" letter-spacing="1.4" pointer-events="none">BLANCO OFICIAL · 15 M</text>';

        dom.targetSvgWrap.innerHTML =
            '<svg class="target-svg" viewBox="0 0 360 360" width="100%" role="group" aria-label="Blanco concéntrico interactivo de 15 metros">' +
                reticlesSvg +
                ringsSvg +
                ringLabelsSvg +
            "</svg>";
    }

    /**
     * Renderiza las 11 barras de distribución de impactos (#globalZonesBars).
     */
    function renderGlobalZonesBars() {
        if (!dom.globalZonesBars) {
            return;
        }
        var zones = getGlobalZonesList();
        var maxHits = 1;
        for (var i = 0; i < zones.length; i += 1) {
            if (zones[i].hits > maxHits) {
                maxHits = zones[i].hits;
            }
        }

        dom.globalZonesBars.innerHTML = zones.map(function (z) {
            var widthPct = Math.max(0, Math.min(100, (z.hits / maxHits) * 100)).toFixed(1);
            var rowClasses = "global-zone-row" +
                (z.isBlackCenter ? " is-black-center" : "") +
                (z.isAimingBlack && !z.isBlackCenter ? " is-aiming-black" : "") +
                (state.activeZone === z.key ? " is-active" : "");
            var pctLabel = formatDecimal(z.pct, 1, true) + " %";
            var hitsLabel = formatIntThousands(z.hits) + " tiros";

            return (
                '<button type="button" class="' + rowClasses + '" data-zone="' + escapeHtml(z.key) + '"' +
                    ' aria-pressed="' + (state.activeZone === z.key ? "true" : "false") + '">' +
                    '<span class="zone-label">' + escapeHtml(z.key) + "</span>" +
                    '<span class="zone-bar-track" aria-hidden="true">' +
                        '<span class="zone-bar-fill" style="width: ' + widthPct + '%;"></span>' +
                    "</span>" +
                    '<span class="zone-pct">' + escapeHtml(pctLabel) + "</span>" +
                    '<span class="zone-hits">' + escapeHtml(hitsLabel) + "</span>" +
                "</button>"
            );
        }).join("");
    }

    /**
     * Actualiza el panel #targetReadout con el resumen global o el detalle de la zona seleccionada.
     */
    function renderTargetReadout() {
        if (!dom.targetReadout) {
            return;
        }
        var stats = torneoData.stats || {};
        var totalDisparos = toFiniteNumber(stats.totalDisparos, 1660);
        var totalSeries = toFiniteNumber(stats.totalTiradasRegistradas, 166);
        var zonaNegra = stats.zonaNegraGlobal || { impactos: 639, pct: 38.5 };
        var anillo7Plus = stats.anillo7PlusGlobal || { impactos: 1216, pct: 73.3 };
        var totalPts = toFiniteNumber(stats.totalPuntosAcumulados, 0);
        var promDisp = toFiniteNumber(stats.promedioGlobalPorDisparo, 0);
        var modalidad = (torneoData.meta && torneoData.meta.modalidad && torneoData.meta.modalidad.resumen)
            ? torneoData.meta.modalidad.resumen
            : "15 m · 10 tiros / 1 min";

        if (!state.activeZone) {
            dom.targetReadout.innerHTML =
                '<div class="target-readout-title">Vista Global del Blanco (' + escapeHtml(formatIntThousands(totalDisparos)) + ' tiros)</div>' +
                '<div class="target-readout-kpis">' +
                    '<div class="target-readout-kpi">' +
                        '<span>Disparos totales</span>' +
                        '<strong>' + escapeHtml(formatIntThousands(totalDisparos)) + ' tiros (' + escapeHtml(totalSeries) + ' series)</strong>' +
                    "</div>" +
                    '<div class="target-readout-kpi">' +
                        '<span>Zona Negra (Z9–Z10)</span>' +
                        '<strong>' + escapeHtml(formatDecimal(zonaNegra.pct, 1, true)) + '% (' + escapeHtml(formatIntThousands(zonaNegra.impactos)) + ' imp.)</strong>' +
                    "</div>" +
                    '<div class="target-readout-kpi">' +
                        '<span>Anillo 7+ (Z7–Z10)</span>' +
                        '<strong>' + escapeHtml(formatDecimal(anillo7Plus.pct, 1, true)) + '% (' + escapeHtml(formatIntThousands(anillo7Plus.impactos)) + ' imp.)</strong>' +
                    "</div>" +
                    '<div class="target-readout-kpi">' +
                        '<span>Acumulado global</span>' +
                        '<strong>' + escapeHtml(formatIntThousands(totalPts)) + ' pts (' + escapeHtml(formatDecimal(promDisp, 2, true)) + '/tiro)</strong>' +
                    "</div>" +
                "</div>" +
                '<p class="target-readout-note">Modalidad: 15 m · 10 tiros / 1 min · ' + escapeHtml(modalidad) + "</p>";
            return;
        }

        var z = findZoneData(state.activeZone);
        if (!z) {
            return;
        }
        var desc = ZONE_DESCRIPTIONS[z.key] || ("Zona " + z.key);

        dom.targetReadout.innerHTML =
            '<div class="target-readout-title">' + escapeHtml(z.key) + " — " + escapeHtml(desc) + "</div>" +
            '<div class="target-readout-kpis">' +
                '<div class="target-readout-kpi">' +
                    '<span>Impactos</span>' +
                    '<strong>' + escapeHtml(formatIntThousands(z.hits)) + " tiros</strong>" +
                "</div>" +
                '<div class="target-readout-kpi">' +
                    '<span>% del torneo</span>' +
                    '<strong>' + escapeHtml(formatDecimal(z.pct, 1, true)) + " %</strong>" +
                "</div>" +
                '<div class="target-readout-kpi">' +
                    '<span>Acumulado desde centro</span>' +
                    '<strong>' + escapeHtml(formatDecimal(z.cumPct, 1, true)) + "% (" + escapeHtml(formatIntThousands(z.cumHits)) + ")</strong>" +
                "</div>" +
                '<div class="target-readout-kpi">' +
                    '<span>Puntos aportados</span>' +
                    '<strong>' + escapeHtml(formatIntThousands(z.points)) + " pts</strong>" +
                "</div>" +
            "</div>" +
            '<p class="target-readout-note">Referencia técnica: 15 m · 10 tiros / 1 min · Calibre 9 mm</p>';
    }

    /**
     * Sincroniza el estado activo (.is-active) entre anillos SVG, píldora Z0, barras y readout.
     * @param {string|null} zoneKey
     */
    function selectTargetZone(zoneKey) {
        var valid = (zoneKey && ZONE_KEYS.indexOf(zoneKey) !== -1) ? zoneKey : null;
        state.activeZone = valid;

        if (dom.targetSvgWrap) {
            var targetSvg = dom.targetSvgWrap.querySelector("svg");
            if (targetSvg) {
                targetSvg.classList.toggle("has-active-zone", valid !== null);
            }
            var svgRings = dom.targetSvgWrap.querySelectorAll("[data-zone]");
            for (var i = 0; i < svgRings.length; i += 1) {
                var isMatch = svgRings[i].getAttribute("data-zone") === valid;
                svgRings[i].classList.toggle("is-active", isMatch);
                svgRings[i].setAttribute("aria-pressed", isMatch ? "true" : "false");
            }
        }

        if (dom.globalZonesBars) {
            var barRows = dom.globalZonesBars.querySelectorAll("[data-zone]");
            for (var j = 0; j < barRows.length; j += 1) {
                var barMatch = barRows[j].getAttribute("data-zone") === valid;
                barRows[j].classList.toggle("is-active", barMatch);
                barRows[j].setAttribute("aria-pressed", barMatch ? "true" : "false");
            }
        }

        if (dom.targetZ0Pill) {
            var z0Active = valid === "Z0";
            dom.targetZ0Pill.classList.toggle("is-active", z0Active);
            dom.targetZ0Pill.setAttribute("aria-pressed", z0Active ? "true" : "false");
        }

        if (dom.targetResetBtn) {
            var isGlobal = valid === null;
            dom.targetResetBtn.classList.toggle("is-active", isGlobal);
            dom.targetResetBtn.setAttribute("aria-pressed", isGlobal ? "true" : "false");
        }

        renderTargetReadout();
    }

    /**
     * Construye el SVG de evolución mensual del polígono (#monthlyTrendChart) y sus chips táctiles.
     */
    function renderMonthlyTrendChart() {
        if (!dom.monthlyTrendChart) {
            return;
        }
        var series = Array.isArray(torneoData.stats && torneoData.stats.monthlySeries)
            ? torneoData.stats.monthlySeries
            : [];

        if (!series.length) {
            dom.monthlyTrendChart.innerHTML = '<p class="modal-empty-note">Sin serie mensual disponible.</p>';
            return;
        }

        if (state.selectedMonthIdx < 0 || state.selectedMonthIdx >= series.length) {
            state.selectedMonthIdx = series.length - 1;
        }

        var width = 720;
        var height = 260;
        var padLeft = 48;
        var padRight = 32;
        var padTop = 30;
        var padBottom = 42;
        var plotW = width - padLeft - padRight;
        var plotH = height - padTop - padBottom;
        var baselineY = padTop + plotH;

        var minAvg = 100;
        series.forEach(function (m) {
            var avg = toFiniteNumber(m.promedio, 60);
            if (avg < minAvg) {
                minAvg = avg;
            }
        });
        var yMin = Math.min(40, Math.floor((minAvg - 8) / 10) * 10);
        if (yMin < 0) {
            yMin = 0;
        }
        var yMax = 100;
        var ySpan = Math.max(10, yMax - yMin);

        function mapY(val) {
            var clamped = Math.max(yMin, Math.min(yMax, toFiniteNumber(val, yMin)));
            return padTop + plotH - ((clamped - yMin) / ySpan) * plotH;
        }

        var guideValues = [100, 85, 70, 55, 40].filter(function (v) {
            return v >= yMin && v <= yMax;
        });
        if (guideValues[guideValues.length - 1] !== yMin) {
            guideValues.push(yMin);
        }

        var guidesSvg = guideValues.map(function (val) {
            var y = mapY(val).toFixed(1);
            var isBase = val === yMin;
            var strokeColor = isBase ? "rgba(22, 27, 31, 0.25)" : "rgba(22, 27, 31, 0.1)";
            var dash = isBase ? "" : ' stroke-dasharray="4 4"';
            return (
                '<line x1="' + padLeft + '" y1="' + y + '" x2="' + (width - padRight) + '" y2="' + y + '"' +
                    ' stroke="' + strokeColor + '" stroke-width="1"' + dash + "></line>" +
                '<text x="' + (padLeft - 10) + '" y="' + y + '" text-anchor="end" dominant-baseline="middle"' +
                    ' font-size="11" fill="#5C666E">' + val + "</text>"
            );
        }).join("");

        var nodes = series.map(function (entry, idx) {
            var x = series.length === 1
                ? padLeft + plotW / 2
                : padLeft + (idx / (series.length - 1)) * plotW;
            var avgVal = toFiniteNumber(entry.promedio, 0);
            var maxVal = toFiniteNumber(entry.maxScore, 0);
            return {
                idx: idx,
                indexNum: toFiniteNumber(entry.index, idx + 1),
                mes: entry.mes || ("Fecha " + (idx + 1)),
                abbr: entry.abbr || abbreviateMonth(entry.mes),
                x: Number(x.toFixed(1)),
                yAvg: Number(mapY(avgVal).toFixed(1)),
                yMax: Number(mapY(maxVal).toFixed(1)),
                avgVal: avgVal,
                maxVal: maxVal,
                tiradores: toFiniteNumber(entry.tiradores, 0)
            };
        });

        var avgLinePts = nodes.map(function (n) { return n.x + "," + n.yAvg; }).join(" ");
        var maxLinePts = nodes.map(function (n) { return n.x + "," + n.yMax; }).join(" ");

        var seriesSvg = "";
        if (nodes.length >= 2) {
            var avgAreaPts =
                nodes[0].x + "," + baselineY.toFixed(1) + " " +
                avgLinePts + " " +
                nodes[nodes.length - 1].x + "," + baselineY.toFixed(1);

            seriesSvg += '<polygon class="svg-fade-area" points="' + avgAreaPts + '" fill="rgba(184, 137, 51, 0.14)"></polygon>';
            seriesSvg += '<polyline class="svg-draw-line" points="' + avgLinePts + '" fill="none" stroke="#121619" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>';
            seriesSvg += '<polyline class="svg-draw-line" points="' + maxLinePts + '" fill="none" stroke="#9E1B24" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"></polyline>';
        }

        var pointsSvg = nodes.map(function (n) {
            var isSel = n.idx === state.selectedMonthIdx;
            var labelMaxY = Math.max(14, n.yMax - 12).toFixed(1);
            var labelAvgY = Math.min(baselineY - 8, n.yAvg + 16).toFixed(1);
            var monthY = (baselineY + 22).toFixed(1);
            var aria = "Fecha " + n.indexNum + " (" + n.mes + "): promedio " + n.avgVal.toFixed(1) + " pts, mejor marca " + n.maxVal + " pts";

            return (
                '<g class="monthly-node' + (isSel ? " is-selected" : "") + '"' +
                    ' data-month-idx="' + n.idx + '"' +
                    ' tabindex="0" role="button"' +
                    ' aria-pressed="' + (isSel ? "true" : "false") + '"' +
                    ' aria-label="' + escapeHtml(aria) + '">' +
                    "<title>" + escapeHtml(aria) + "</title>" +
                    '<line class="monthly-guide-v" x1="' + n.x + '" y1="' + padTop + '" x2="' + n.x + '" y2="' + baselineY.toFixed(1) + '"' +
                        ' stroke="' + (isSel ? "rgba(184, 137, 51, 0.55)" : "transparent") + '" stroke-width="1.5" stroke-dasharray="3 3"></line>' +
                    '<rect x="' + (n.x - 28).toFixed(1) + '" y="' + (padTop - 8) + '" width="56" height="' + (plotH + 38) + '" fill="transparent"></rect>' +
                    '<circle class="monthly-dot monthly-dot--max" cx="' + n.x + '" cy="' + n.yMax + '" r="' + (isSel ? "6.5" : "4.8") + '" fill="#9E1B24" stroke="#FDFBF7" stroke-width="2"></circle>' +
                    '<circle class="monthly-dot monthly-dot--avg" cx="' + n.x + '" cy="' + n.yAvg + '" r="' + (isSel ? "6" : "4.5") + '" fill="#B88933" stroke="#121619" stroke-width="1.75"></circle>' +
                    '<text x="' + n.x + '" y="' + labelMaxY + '" text-anchor="middle" font-size="11" font-weight="700" fill="#9E1B24">' + escapeHtml(n.maxVal) + "</text>" +
                    '<text x="' + n.x + '" y="' + labelAvgY + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="#161B1F">' + escapeHtml(n.avgVal.toFixed(1)) + "</text>" +
                    '<text class="monthly-axis-label" x="' + n.x + '" y="' + monthY + '" text-anchor="middle" font-size="11.5" font-weight="' + (isSel ? "700" : "600") + '" fill="' + (isSel ? "#9E1B24" : "#4F5961") + '">' + escapeHtml(n.abbr) + "</text>" +
                "</g>"
            );
        }).join("");

        var legendHtml =
            '<div class="monthly-legend" aria-hidden="true">' +
                '<span class="monthly-legend-item"><span class="legend-swatch" style="background-color: #9E1B24;"></span>Mejor Marca</span>' +
                '<span class="monthly-legend-item"><span class="legend-swatch" style="background-color: #121619;"></span>Promedio del Club</span>' +
            "</div>";

        var chipsHtml =
            '<div class="monthly-chips" role="group" aria-label="Seleccionar fecha del campeonato">' +
                nodes.map(function (n) {
                    var isSel = n.idx === state.selectedMonthIdx;
                    return (
                        '<button type="button" class="month-chip' + (isSel ? " is-selected" : "") + '"' +
                            ' data-month-idx="' + n.idx + '"' +
                            ' aria-pressed="' + (isSel ? "true" : "false") + '">' +
                            "F" + escapeHtml(n.indexNum) + " · " + escapeHtml(n.abbr) +
                        "</button>"
                    );
                }).join("") +
            "</div>";

        dom.monthlyTrendChart.innerHTML =
            legendHtml +
            '<svg class="monthly-trend-svg" viewBox="0 0 ' + width + " " + height + '" width="100%" role="img" aria-label="Curva mensual de promedio del club y mejor marca (fechas 1 a 9)">' +
                guidesSvg +
                seriesSvg +
                pointsSvg +
            "</svg>" +
            chipsHtml;
        syncSvgLineLengths(dom.monthlyTrendChart);
    }

    /**
     * Actualiza la tarjeta de detalle mensual (#monthlyDetailCard) para la fecha elegida.
     */
    function renderMonthlyDetailCard() {
        if (!dom.monthlyDetailCard) {
            return;
        }
        var series = Array.isArray(torneoData.stats && torneoData.stats.monthlySeries)
            ? torneoData.stats.monthlySeries
            : [];
        var entry = series[state.selectedMonthIdx] || series[series.length - 1];
        if (!entry) {
            dom.monthlyDetailCard.innerHTML = "";
            return;
        }

        var lideres = Array.isArray(entry.lideres) && entry.lideres.length
            ? entry.lideres.join(" · ")
            : "—";
        var noteHtml = entry.nota
            ? '<p class="monthly-detail-note">' + escapeHtml(entry.nota) + "</p>"
            : "";

        dom.monthlyDetailCard.innerHTML =
            '<div class="monthly-detail-head">' +
                '<h4 class="monthly-detail-title">' + escapeHtml(entry.mes) + " 2026</h4>" +
                '<span class="monthly-detail-badge">Fecha ' + escapeHtml(entry.index) + " / " + TOTAL_FECHAS_TEMPORADA + "</span>" +
            "</div>" +
            '<div class="monthly-detail-grid">' +
                '<div class="monthly-detail-item">' +
                    '<span class="monthly-detail-label">Tiradores presentes</span>' +
                    '<span class="monthly-detail-value">' + escapeHtml(entry.tiradores) + "</span>" +
                "</div>" +
                '<div class="monthly-detail-item">' +
                    '<span class="monthly-detail-label">Promedio del mes</span>' +
                    '<span class="monthly-detail-value">' + escapeHtml(formatDecimal(entry.promedio, 1, false)) + " pts</span>" +
                "</div>" +
                '<div class="monthly-detail-item">' +
                    '<span class="monthly-detail-label">Mejor marca</span>' +
                    '<span class="monthly-detail-value">' + escapeHtml(entry.maxScore) + " pts</span>" +
                "</div>" +
                '<div class="monthly-detail-item">' +
                    '<span class="monthly-detail-label">Centros Z10 totales</span>' +
                    '<span class="monthly-detail-value">' + escapeHtml(entry.totalZ10) + "</span>" +
                "</div>" +
            "</div>" +
            '<p class="monthly-detail-leaders">Líder(es) de la fecha: <strong>' + escapeHtml(lideres) + "</strong></p>" +
            noteHtml;
    }

    /**
     * Cambia la fecha seleccionada en la curva mensual y sincroniza SVG, chips y detalle.
     * @param {number} idx
     */
    function selectMonthIndex(idx) {
        var series = Array.isArray(torneoData.stats && torneoData.stats.monthlySeries)
            ? torneoData.stats.monthlySeries
            : [];
        if (!series.length) {
            return;
        }
        var parsed = parseInt(idx, 10);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed >= series.length) {
            return;
        }
        state.selectedMonthIdx = parsed;
        renderMonthlyTrendChart();
        renderMonthlyDetailCard();
    }

    /**
     * Renderiza el Top 6 del Ranking de Regularidad (#consistencyList) sobre eje 60–100.
     */
    function renderConsistencyList() {
        if (!dom.consistencyList) {
            return;
        }
        var list = Array.isArray(torneoData.stats && torneoData.stats.consistencyTop)
            ? torneoData.stats.consistencyTop.slice(0, 6)
            : [];

        if (!list.length) {
            dom.consistencyList.innerHTML = '<p class="modal-empty-note">Sin datos de regularidad disponibles.</p>';
            return;
        }

        var axisMin = 60;
        var axisMax = 100;
        var axisSpan = axisMax - axisMin;

        dom.consistencyList.innerHTML = list.map(function (item, idx) {
            var minS = toFiniteNumber(item.minScore, axisMin);
            var maxS = toFiniteNumber(item.maxScore, axisMax);
            var avgS = toFiniteNumber(item.promedio, (minS + maxS) / 2);
            var stdDev = toFiniteNumber(item.stdDev, 0);

            var leftPct = Math.max(0, Math.min(100, ((minS - axisMin) / axisSpan) * 100));
            var rightPct = Math.max(leftPct, Math.min(100, ((maxS - axisMin) / axisSpan) * 100));
            var spanWidth = Math.max(2, rightPct - leftPct);
            var avgPct = Math.max(0, Math.min(100, ((avgS - axisMin) / axisSpan) * 100));

            return (
                '<div class="consistency-row" data-shooter-id="' + escapeHtml(item.id) + '" tabindex="0" role="button" aria-label="Ver ficha de ' + escapeHtml(item.nombre) + '">' +
                    '<div class="consistency-info">' +
                        '<span class="consistency-name">' + escapeHtml(item.rank || (idx + 1)) + ".° " + escapeHtml(item.nombre) + "</span>" +
                        '<span class="consistency-meta">#' + escapeHtml(item.posGeneral) + " general · " + escapeHtml(item.arma) + "</span>" +
                    "</div>" +
                    '<div class="consistency-range-wrap">' +
                        '<div class="range-track" aria-label="Rango ' + escapeHtml(minS) + " a " + escapeHtml(maxS) + " pts, promedio " + escapeHtml(avgS.toFixed(1)) + '">' +
                            '<div class="range-span" style="left: ' + leftPct.toFixed(1) + "%; width: " + spanWidth.toFixed(1) + '%;"></div>' +
                            '<span class="range-avg-dot" style="left: ' + avgPct.toFixed(1) + '%;" title="Promedio: ' + escapeHtml(avgS.toFixed(1)) + ' pts"></span>' +
                        "</div>" +
                        '<div class="range-minmax">' +
                            "<span>Mín " + escapeHtml(minS) + "</span>" +
                            "<span>Prom " + escapeHtml(avgS.toFixed(1)) + "</span>" +
                            "<span>Máx " + escapeHtml(maxS) + "</span>" +
                        "</div>" +
                    "</div>" +
                    '<span class="sigma-badge" title="Desvío estándar en 9 fechas">±' + escapeHtml(stdDev.toFixed(2)) + "</span>" +
                "</div>"
            );
        }).join("");
    }

    /**
     * Renderiza la telemetría agregada por marca/plataforma de arma (#weaponsGrid).
     */
    function renderWeaponsGrid() {
        if (!dom.weaponsGrid) {
            return;
        }
        var weapons = Array.isArray(torneoData.stats && torneoData.stats.weaponsTelemetry)
            ? torneoData.stats.weaponsTelemetry
            : [];

        if (!weapons.length) {
            dom.weaponsGrid.innerHTML = '<p class="modal-empty-note">Sin datos por plataforma.</p>';
            return;
        }

        dom.weaponsGrid.innerHTML = weapons.map(function (w) {
            var avgSerie = toFiniteNumber(w.promedioSerie, 0);
            var pctZ10 = toFiniteNumber(w.pctZ10, 0);
            var mejorSerie = toFiniteNumber(w.mejorSerie, 0);
            var barWidth = Math.max(0, Math.min(100, avgSerie)).toFixed(1);
            var tirLabel = toFiniteNumber(w.tiradores, 0) === 1 ? "tirador" : "tiradores";
            var seriesLabel = toFiniteNumber(w.series, 0) === 1 ? "serie" : "series";
            var modelsHtml = Array.isArray(w.modelos) && w.modelos.length
                ? '<div class="weapon-models">' + escapeHtml(w.modelos.join(" · ")) + "</div>"
                : "";

            return (
                '<article class="weapon-card">' +
                    '<div class="weapon-card-head">' +
                        '<strong class="weapon-brand">' + escapeHtml(w.marca) + "</strong>" +
                        '<span class="weapon-avg">' + escapeHtml(avgSerie.toFixed(1)) + " pts/serie</span>" +
                    "</div>" +
                    '<div class="weapon-bar-track" aria-hidden="true">' +
                        '<div class="weapon-bar-fill" style="width: ' + barWidth + '%;"></div>' +
                    "</div>" +
                    '<div class="weapon-card-meta">' +
                        "<span>" + escapeHtml(w.tiradores) + " " + tirLabel + " · " + escapeHtml(w.series) + " " + seriesLabel + "</span>" +
                        "<span>Z10: " + escapeHtml(formatDecimal(pctZ10, 1, true)) + "%</span>" +
                        "<span>Máx: " + escapeHtml(mejorSerie) + " pts</span>" +
                    "</div>" +
                    modelsHtml +
                "</article>"
            );
        }).join("");
    }

    /**
     * Inicializa controles del Comparador Mano a Mano (#comparador) con preset inicial.
     */
    function initComparator() {
        var rankings = Array.isArray(torneoData.rankings) ? torneoData.rankings : [];
        if (!rankings.length) {
            return;
        }

        var optionsHtml = rankings.map(function (s) {
            var label = s.pos + ".° " + s.nombre + " (" + s.totalScore + " pts)";
            return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(label) + "</option>";
        }).join("");

        if (dom.compareSelectA) {
            dom.compareSelectA.innerHTML = optionsHtml;
        }
        if (dom.compareSelectB) {
            dom.compareSelectB.innerHTML = optionsHtml;
        }

        var presets = Array.isArray(torneoData.stats && torneoData.stats.comparePresets)
            ? torneoData.stats.comparePresets
            : [];

        if (dom.comparePresets) {
            dom.comparePresets.innerHTML = presets.map(function (preset, idx) {
                return (
                    '<button type="button" class="preset-pill" data-preset-idx="' + idx + '"' +
                        ' data-a="' + escapeHtml(preset.a) + '" data-b="' + escapeHtml(preset.b) + '"' +
                        ' aria-pressed="false">' +
                        escapeHtml(preset.label) +
                    "</button>"
                );
            }).join("");
        }

        var defaultA = presets[0] ? presets[0].a : String(rankings[0].id);
        var defaultB = presets[0] ? presets[0].b : String((rankings[1] || rankings[0]).id);
        setComparatorPair(defaultA, defaultB, false);
    }

    /**
     * Establece la dupla comparada en #comparador y actualiza selectores, presets, gráfico y métricas.
     * @param {string} idA
     * @param {string} idB
     * @param {boolean} shouldScroll
     */
    function setComparatorPair(idA, idB, shouldScroll) {
        var shooterA = findShooterById(idA);
        var shooterB = findShooterById(idB);
        var rankings = Array.isArray(torneoData.rankings) ? torneoData.rankings : [];

        if (!shooterA && rankings.length) {
            shooterA = rankings[0];
        }
        if (!shooterB && rankings.length) {
            shooterB = rankings[1] || rankings[0];
        }
        if (!shooterA || !shooterB) {
            return;
        }

        state.compareA = String(shooterA.id);
        state.compareB = String(shooterB.id);

        if (dom.compareSelectA) {
            dom.compareSelectA.value = state.compareA;
        }
        if (dom.compareSelectB) {
            dom.compareSelectB.value = state.compareB;
        }

        if (dom.comparePresets) {
            var pills = dom.comparePresets.querySelectorAll(".preset-pill");
            for (var i = 0; i < pills.length; i += 1) {
                var pA = pills[i].getAttribute("data-a");
                var pB = pills[i].getAttribute("data-b");
                var active = (pA === state.compareA && pB === state.compareB);
                pills[i].classList.toggle("is-active", active);
                pills[i].setAttribute("aria-pressed", active ? "true" : "false");
            }
        }

        renderCompareChart(shooterA, shooterB);
        renderCompareMetrics(shooterA, shooterB);

        if (shouldScroll) {
            var compSection = document.getElementById("comparador");
            if (compSection && typeof compSection.scrollIntoView === "function") {
                compSection.scrollIntoView({
                    behavior: state.reducedMotion ? "auto" : "smooth",
                    block: "start"
                });
            }
        }
    }

    /**
     * Genera los segmentos SVG para un tirador sobre timeline9 manejando null y 0/1 fechas sin NaN.
     * @param {Object} shooter
     * @param {string} color
     * @param {Function} mapX
     * @param {Function} mapY
     * @param {Array<number>} labelOffsets
     * @param {number} baselineY
     * @returns {string}
     */
    function buildCompareTimelineSeries(shooter, color, mapX, mapY, labelOffsets, baselineY) {
        var rawTimeline = Array.isArray(shooter && shooter.timeline9) ? shooter.timeline9 : [];
        var pts = [];
        for (var i = 0; i < TIMELINE_MONTHS.length; i += 1) {
            var rawVal = rawTimeline[i];
            if (rawVal === null || rawVal === undefined || !Number.isFinite(Number(rawVal))) {
                pts.push(null);
            } else {
                var scoreVal = Number(rawVal);
                pts.push({
                    idx: i,
                    x: Number(mapX(i).toFixed(1)),
                    y: Number(mapY(scoreVal).toFixed(1)),
                    score: scoreVal,
                    mes: TIMELINE_MONTHS[i]
                });
            }
        }

        var segments = [];
        var currentSeg = [];
        var nonNullPts = [];
        for (var j = 0; j < pts.length; j += 1) {
            if (pts[j]) {
                currentSeg.push(pts[j]);
                nonNullPts.push(pts[j]);
            } else if (currentSeg.length > 0) {
                segments.push(currentSeg);
                currentSeg = [];
            }
        }
        if (currentSeg.length > 0) {
            segments.push(currentSeg);
        }

        if (nonNullPts.length === 0) {
            return "";
        }

        var svgParts = [];

        // Conectores punteados sobre ausencias intermedias para conservar continuidad visual honesta
        for (var k = 0; k < nonNullPts.length - 1; k += 1) {
            var p1 = nonNullPts[k];
            var p2 = nonNullPts[k + 1];
            if (p2.idx - p1.idx > 1) {
                svgParts.push(
                    '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"' +
                        ' stroke="' + color + '" stroke-width="1.75" stroke-opacity="0.45" stroke-dasharray="4 4"></line>'
                );
            }
        }

        // Polilíneas sólidas únicamente para rachas contiguas de >= 2 fechas
        segments.forEach(function (seg) {
            if (seg.length >= 2) {
                var coords = seg.map(function (p) { return p.x + "," + p.y; }).join(" ");
                svgParts.push(
                    '<polyline class="svg-draw-line" points="' + coords + '" fill="none"' +
                        ' stroke="' + color + '" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"></polyline>'
                );
            }
        });

        // Puntos y etiquetas dinámicas por fecha para evitar superposiciones cuando A < B
        nonNullPts.forEach(function (p) {
            var tip = (shooter.nombre || "") + " · " + p.mes + ": " + p.score + " pts";
            var offset = (Array.isArray(labelOffsets) && Number.isFinite(labelOffsets[p.idx]))
                ? labelOffsets[p.idx]
                : -11;
            var maxLabelY = baselineY - 6;
            var labelY = Math.max(15, Math.min(maxLabelY, p.y + offset)).toFixed(1);
            svgParts.push(
                '<g class="compare-point">' +
                    "<title>" + escapeHtml(tip) + "</title>" +
                    '<circle cx="' + p.x + '" cy="' + p.y + '" r="5.2" fill="' + color + '" stroke="#FDFBF7" stroke-width="2"></circle>' +
                    '<text x="' + p.x + '" y="' + labelY + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + color + '">' + escapeHtml(p.score) + "</text>" +
                "</g>"
            );
        });

        return svgParts.join("");
    }

    /**
     * Renderiza el gráfico comparativo SVG (#compareChartWrap) entre Tirador A (#9E1B24) y Tirador B (#244A34).
     * @param {Object} shooterA
     * @param {Object} shooterB
     */
    function renderCompareChart(shooterA, shooterB) {
        if (!dom.compareChartWrap) {
            return;
        }
        var width = 680;
        var height = 250;
        var padLeft = 44;
        var padRight = 28;
        var padTop = 30;
        var padBottom = 38;
        var plotW = width - padLeft - padRight;
        var plotH = height - padTop - padBottom;
        var baselineY = padTop + plotH;

        var values = [];
        [shooterA, shooterB].forEach(function (s) {
            var tl = Array.isArray(s && s.timeline9) ? s.timeline9 : [];
            tl.forEach(function (v) {
                if (v !== null && v !== undefined && Number.isFinite(Number(v))) {
                    values.push(Number(v));
                }
            });
        });

        var minVal = values.length ? Math.min.apply(null, values) : 50;
        var yMin = minVal < 40 ? 0 : Math.max(0, Math.floor((minVal - 10) / 10) * 10);
        if (yMin > 60) {
            yMin = 60;
        }
        var yMax = 100;
        var ySpan = Math.max(10, yMax - yMin);

        function mapX(idx) {
            return padLeft + (idx / (TIMELINE_MONTHS.length - 1)) * plotW;
        }

        function mapY(val) {
            var clamped = Math.max(yMin, Math.min(yMax, val));
            return padTop + plotH - ((clamped - yMin) / ySpan) * plotH;
        }

        // Offsets dinámicos por mes: mayor puntaje arriba (-11), menor puntaje abajo (+16)
        var tlA = Array.isArray(shooterA && shooterA.timeline9) ? shooterA.timeline9 : [];
        var tlB = Array.isArray(shooterB && shooterB.timeline9) ? shooterB.timeline9 : [];
        var offsetsA = [];
        var offsetsB = [];
        for (var idxM = 0; idxM < TIMELINE_MONTHS.length; idxM += 1) {
            var vA = (tlA[idxM] !== null && tlA[idxM] !== undefined && Number.isFinite(Number(tlA[idxM]))) ? Number(tlA[idxM]) : null;
            var vB = (tlB[idxM] !== null && tlB[idxM] !== undefined && Number.isFinite(Number(tlB[idxM]))) ? Number(tlB[idxM]) : null;
            if (vA !== null && vB !== null) {
                if (vA >= vB) {
                    offsetsA.push(-11);
                    offsetsB.push(16);
                } else {
                    offsetsA.push(16);
                    offsetsB.push(-11);
                }
            } else {
                offsetsA.push(-11);
                offsetsB.push(-11);
            }
        }

        var step = yMin === 0 ? 25 : 15;
        var guideValues = [];
        for (var g = yMax; g >= yMin; g -= step) {
            guideValues.push(g);
        }
        if (guideValues[guideValues.length - 1] !== yMin) {
            guideValues.push(yMin);
        }

        var guidesSvg = guideValues.map(function (val) {
            var y = mapY(val).toFixed(1);
            var isBase = val === yMin;
            return (
                '<line x1="' + padLeft + '" y1="' + y + '" x2="' + (width - padRight) + '" y2="' + y + '"' +
                    ' stroke="' + (isBase ? "rgba(22,27,31,0.24)" : "rgba(22,27,31,0.1)") + '" stroke-width="1"' +
                    (isBase ? "" : ' stroke-dasharray="4 4"') + "></line>" +
                '<text x="' + (padLeft - 10) + '" y="' + y + '" text-anchor="end" dominant-baseline="middle" font-size="11" fill="#5C666E">' + val + "</text>"
            );
        }).join("");

        var xLabelsSvg = TIMELINE_MONTHS.map(function (abbr, idx) {
            var x = mapX(idx).toFixed(1);
            return (
                '<text x="' + x + '" y="' + (baselineY + 21).toFixed(1) + '" text-anchor="middle" font-size="11.5" font-weight="600" fill="#4F5961">' +
                    escapeHtml(abbr) +
                "</text>"
            );
        }).join("");

        var seriesBSvg = buildCompareTimelineSeries(shooterB, "#244A34", mapX, mapY, offsetsB, baselineY);
        var seriesASvg = buildCompareTimelineSeries(shooterA, "#9E1B24", mapX, mapY, offsetsA, baselineY);

        var hasA = toFiniteNumber(shooterA.fechas, 0) > 0;
        var hasB = toFiniteNumber(shooterB.fechas, 0) > 0;
        var emptyNoteHtml = (!hasA || !hasB)
            ? '<p class="compare-empty-note">' +
                (!hasA ? escapeHtml(shooterA.nombre) + " no registra tiradas puntuadas en 2026. " : "") +
                (!hasB ? escapeHtml(shooterB.nombre) + " no registra tiradas puntuadas en 2026." : "") +
              "</p>"
            : "";

        var legendHtml =
            '<div class="compare-legend">' +
                '<span class="compare-legend-item compare-legend-item--a">' +
                    '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#9E1B24;"></span>' +
                    escapeHtml(shooterA.nombre) + " (" + escapeHtml(shooterA.fechas) + "/9)" +
                "</span>" +
                '<span class="compare-legend-item compare-legend-item--b">' +
                    '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#244A34;"></span>' +
                    escapeHtml(shooterB.nombre) + " (" + escapeHtml(shooterB.fechas) + "/9)" +
                "</span>" +
            "</div>";

        dom.compareChartWrap.innerHTML =
            legendHtml +
            '<svg class="compare-svg" viewBox="0 0 ' + width + " " + height + '" width="100%" role="img" aria-label="Comparación mensual entre ' + escapeHtml(shooterA.nombre) + " y " + escapeHtml(shooterB.nombre) + '">' +
                guidesSvg +
                xLabelsSvg +
                seriesBSvg +
                seriesASvg +
            "</svg>" +
            emptyNoteHtml;
        syncSvgLineLengths(dom.compareChartWrap);
    }

    /**
     * Renderiza las 7 filas comparativas de rendimiento (#compareMetricsWrap).
     * @param {Object} shooterA
     * @param {Object} shooterB
     */
    function renderCompareMetrics(shooterA, shooterB) {
        if (!dom.compareMetricsWrap) {
            return;
        }
        var fechasA = toFiniteNumber(shooterA.fechas, 0);
        var fechasB = toFiniteNumber(shooterB.fechas, 0);

        var totalA = toFiniteNumber(shooterA.totalScore, 0);
        var totalB = toFiniteNumber(shooterB.totalScore, 0);

        var avgA = fechasA > 0 ? toFiniteNumber(shooterA.promedio, totalA / fechasA) : null;
        var avgB = fechasB > 0 ? toFiniteNumber(shooterB.promedio, totalB / fechasB) : null;

        var z10A = toFiniteNumber(shooterA.z10, 0);
        var z10B = toFiniteNumber(shooterB.z10, 0);

        var blackA = fechasA > 0 ? toFiniteNumber(shooterA.pctBlack, 0) : null;
        var blackB = fechasB > 0 ? toFiniteNumber(shooterB.pctBlack, 0) : null;

        var stdA = (fechasA >= 2 && shooterA.stdDev !== null && Number.isFinite(Number(shooterA.stdDev)))
            ? Number(shooterA.stdDev)
            : null;
        var stdB = (fechasB >= 2 && shooterB.stdDev !== null && Number.isFinite(Number(shooterB.stdDev)))
            ? Number(shooterB.stdDev)
            : null;

        var bestA = shooterA.mejorFecha && Number.isFinite(Number(shooterA.mejorFecha.score))
            ? Number(shooterA.mejorFecha.score)
            : null;
        var bestB = shooterB.mejorFecha && Number.isFinite(Number(shooterB.mejorFecha.score))
            ? Number(shooterB.mejorFecha.score)
            : null;

        var minA = shooterA.peorFecha && Number.isFinite(Number(shooterA.peorFecha.score))
            ? Number(shooterA.peorFecha.score)
            : null;
        var minB = shooterB.peorFecha && Number.isFinite(Number(shooterB.peorFecha.score))
            ? Number(shooterB.peorFecha.score)
            : null;

        var rows = [
            {
                label: "Total",
                numA: totalA,
                numB: totalB,
                textA: totalA + " pts",
                textB: totalB + " pts",
                lowerWins: false
            },
            {
                label: "Promedio",
                numA: avgA,
                numB: avgB,
                textA: avgA !== null ? avgA.toFixed(1) + " pts" : "—",
                textB: avgB !== null ? avgB.toFixed(1) + " pts" : "—",
                lowerWins: false
            },
            {
                label: "Centros Z10",
                numA: z10A,
                numB: z10B,
                textA: String(z10A),
                textB: String(z10B),
                lowerWins: false
            },
            {
                label: "Zona Negra %",
                numA: blackA,
                numB: blackB,
                textA: blackA !== null ? formatDecimal(blackA, 1, true) + "%" : "—",
                textB: blackB !== null ? formatDecimal(blackB, 1, true) + "%" : "—",
                lowerWins: false
            },
            {
                label: "Regularidad ±σ",
                numA: stdA,
                numB: stdB,
                textA: stdA !== null ? "±" + stdA.toFixed(2) : "—",
                textB: stdB !== null ? "±" + stdB.toFixed(2) : "—",
                lowerWins: true
            },
            {
                label: "Mejor Serie",
                numA: bestA,
                numB: bestB,
                textA: bestA !== null ? bestA + " pts (" + abbreviateMonth(shooterA.mejorFecha.mes) + ")" : "—",
                textB: bestB !== null ? bestB + " pts (" + abbreviateMonth(shooterB.mejorFecha.mes) + ")" : "—",
                lowerWins: false
            },
            {
                label: "Serie Mínima",
                numA: minA,
                numB: minB,
                textA: minA !== null ? minA + " pts (" + abbreviateMonth(shooterA.peorFecha.mes) + ")" : "—",
                textB: minB !== null ? minB + " pts (" + abbreviateMonth(shooterB.peorFecha.mes) + ")" : "—",
                lowerWins: false
            }
        ];

        var headHtml =
            '<div class="compare-metrics-head">' +
                '<span class="head-a">' + escapeHtml(shooterA.pos) + ".° " + escapeHtml(shooterA.nombre) + "</span>" +
                "<span>VS</span>" +
                '<span class="head-b">' + escapeHtml(shooterB.pos) + ".° " + escapeHtml(shooterB.nombre) + "</span>" +
            "</div>";

        var rowsHtml = rows.map(function (row) {
            var winA = false;
            var winB = false;
            if (row.numA !== null && row.numB !== null && Number.isFinite(row.numA) && Number.isFinite(row.numB)) {
                if (row.lowerWins) {
                    if (row.numA < row.numB) {
                        winA = true;
                    } else if (row.numB < row.numA) {
                        winB = true;
                    }
                } else {
                    if (row.numA > row.numB) {
                        winA = true;
                    } else if (row.numB > row.numA) {
                        winB = true;
                    }
                }
            }

            return (
                '<div class="compare-metric-row">' +
                    '<div class="compare-side compare-side--a' + (winA ? " is-winner" : "") + '">' + escapeHtml(row.textA) + "</div>" +
                    '<div class="compare-metric-label">' + escapeHtml(row.label) + "</div>" +
                    '<div class="compare-side compare-side--b' + (winB ? " is-winner" : "") + '">' + escapeHtml(row.textB) + "</div>" +
                "</div>"
            );
        }).join("");

        dom.compareMetricsWrap.innerHTML = headHtml + rowsHtml;
    }

    /**
     * Ordena una copia del arreglo de tiradores según el criterio de #sortSelect.
     * @param {Array<Object>} list
     * @param {string} sortBy
     * @returns {Array<Object>}
     */
    function sortShooters(list, sortBy) {
        var copy = list.slice();
        copy.sort(function (a, b) {
            var posA = toFiniteNumber(a.pos, 999);
            var posB = toFiniteNumber(b.pos, 999);

            if (sortBy === "promedio") {
                var fA = toFiniteNumber(a.fechas, 0);
                var fB = toFiniteNumber(b.fechas, 0);
                var avgA = fA > 0 ? toFiniteNumber(a.promedio, 0) : -1;
                var avgB = fB > 0 ? toFiniteNumber(b.promedio, 0) : -1;
                if (avgB !== avgA) {
                    return avgB - avgA;
                }
                return posA - posB;
            }

            if (sortBy === "z10") {
                var zA = toFiniteNumber(a.z10, 0);
                var zB = toFiniteNumber(b.z10, 0);
                if (zB !== zA) {
                    return zB - zA;
                }
                return posA - posB;
            }

            if (sortBy === "pctBlack") {
                var bA = toFiniteNumber(a.fechas, 0) > 0 ? toFiniteNumber(a.pctBlack, 0) : -1;
                var bB = toFiniteNumber(b.fechas, 0) > 0 ? toFiniteNumber(b.pctBlack, 0) : -1;
                if (bB !== bA) {
                    return bB - bA;
                }
                return posA - posB;
            }

            if (sortBy === "stdDev") {
                var hasStdA = a.stdDev !== null && a.stdDev !== undefined && Number.isFinite(Number(a.stdDev));
                var hasStdB = b.stdDev !== null && b.stdDev !== undefined && Number.isFinite(Number(b.stdDev));
                if (hasStdA && !hasStdB) {
                    return -1;
                }
                if (!hasStdA && hasStdB) {
                    return 1;
                }
                if (hasStdA && hasStdB) {
                    var diffStd = Number(a.stdDev) - Number(b.stdDev);
                    if (diffStd !== 0) {
                        return diffStd;
                    }
                }
                return posA - posB;
            }

            return posA - posB;
        });
        return copy;
    }

    /**
     * Filtra, ordena y renderiza la tabla general de posiciones (#rankingBody).
     */
    function renderRankingTable() {
        if (!dom.rankingBody) {
            return;
        }
        var rankings = Array.isArray(torneoData.rankings) ? torneoData.rankings : [];
        var normalizedQuery = normalizeText(state.searchQuery);

        var filtered = rankings.filter(function (shooter) {
            if (state.activeFilter === "full" && toFiniteNumber(shooter.fechas, 0) !== TOTAL_FECHAS_TEMPORADA) {
                return false;
            }
            if (state.activeFilter === "top10" && toFiniteNumber(shooter.pos, 999) > 10) {
                return false;
            }
            if (normalizedQuery) {
                var haystack = normalizeText(
                    (shooter.nombre || "") + " " +
                    (shooter.arma || "") + " " +
                    (shooter.marca || "") + " " +
                    (shooter.calibre || "")
                );
                if (haystack.indexOf(normalizedQuery) === -1) {
                    return false;
                }
            }
            return true;
        });

        var sorted = sortShooters(filtered, state.sortBy);

        if (dom.resultsCount) {
            dom.resultsCount.textContent =
                "Mostrando " + sorted.length + " de " + rankings.length + " participantes";
        }

        if (sorted.length === 0) {
            dom.rankingBody.innerHTML = "";
            if (dom.emptyState) {
                dom.emptyState.hidden = false;
            }
            return;
        }

        if (dom.emptyState) {
            dom.emptyState.hidden = true;
        }

        dom.rankingBody.innerHTML = sorted.map(function (shooter) {
            var pos = toFiniteNumber(shooter.pos, 0);
            var fechas = toFiniteNumber(shooter.fechas, 0);
            var z10 = toFiniteNumber(shooter.z10, 0);
            var totalScore = toFiniteNumber(shooter.totalScore, 0);
            var avgDisplay = formatShooterAverage(shooter, false);
            var hasTie = Boolean(shooter.tieNote);

            var rowClasses = "ranking-row" +
                (pos > 0 && pos <= 3 ? " is-top3" : "") +
                (hasTie ? " is-tied" : "");
            var badgeModifier = (pos >= 1 && pos <= 3) ? String(pos) : "std";
            var tieHtml = hasTie
                ? ' <span class="tie-pill">' + escapeHtml(shooter.tieNote) + "</span>"
                : "";

            var extraMetricHtml = "";
            if (state.sortBy === "pctBlack") {
                var blackLabel = fechas > 0 ? formatDecimal(shooter.pctBlack, 1, true) + "%" : "—";
                extraMetricHtml = ' <span class="tie-pill">Zona Negra ' + escapeHtml(blackLabel) + "</span>";
            } else if (state.sortBy === "stdDev") {
                var stdLabel = (fechas >= 2 && shooter.stdDev !== null && shooter.stdDev !== undefined && Number.isFinite(Number(shooter.stdDev)))
                    ? "±" + Number(shooter.stdDev).toFixed(2)
                    : "±—";
                extraMetricHtml = ' <span class="tie-pill">' + escapeHtml(stdLabel) + "</span>";
            }

            return (
                '<tr class="' + rowClasses + '" tabindex="0" data-shooter-id="' + escapeHtml(shooter.id) + '">' +
                    '<td class="col-pos"><span class="pos-badge pos-badge--' + badgeModifier + '">' + escapeHtml(pos) + ".°</span></td>" +
                    '<td class="col-name">' +
                        '<span class="shooter-name">' + escapeHtml(shooter.nombre) + "</span>" +
                        tieHtml +
                        extraMetricHtml +
                        '<span class="shooter-mobile-meta">' + escapeHtml(shooter.arma || "Sin especificar") + " · " + escapeHtml(fechas) + "/" + TOTAL_FECHAS_TEMPORADA + " fechas · " + escapeHtml(z10) + " Z10</span>" +
                    "</td>" +
                    '<td class="col-weapon"><span class="weapon-name">' + escapeHtml(shooter.arma || "Sin especificar") + '</span> <span class="caliber-tag">' + escapeHtml(shooter.calibre || "9 mm") + "</span></td>" +
                    '<td class="col-fechas">' + escapeHtml(fechas) + "/" + TOTAL_FECHAS_TEMPORADA + "</td>" +
                    '<td class="col-avg">' + escapeHtml(avgDisplay) + "</td>" +
                    '<td class="col-z10">' + escapeHtml(z10) + "</td>" +
                    '<td class="col-score"><strong>' + escapeHtml(totalScore) + "</strong> <span>pts</span></td>" +
                    '<td class="col-action"><button type="button" class="btn-row-detail" data-shooter-id="' + escapeHtml(shooter.id) + '" aria-label="Ver ficha de ' + escapeHtml(shooter.nombre) + '">Ficha</button></td>' +
                "</tr>"
            );
        }).join("");
    }

    /**
     * Genera el gráfico SVG mensual dentro de #shooterModal (maneja 0, 1 o más fechas sin NaN).
     * @param {Object} shooter
     * @returns {string}
     */
    function buildMonthlyChartSvg(shooter) {
        var monthly = Array.isArray(shooter && shooter.monthly) ? shooter.monthly : [];
        if (monthly.length === 0) {
            return '<p class="modal-empty-note">Sin tarjetas mensuales registradas en la temporada 2026.</p>';
        }

        var width = 640;
        var height = 230;
        var padLeft = 44;
        var padRight = 28;
        var padTop = 28;
        var padBottom = 38;
        var plotW = width - padLeft - padRight;
        var plotH = height - padTop - padBottom;
        var baselineY = padTop + plotH;

        var guideValues = [100, 75, 50, 25, 0];
        var guidesHtml = guideValues.map(function (val) {
            var y = (padTop + plotH - (val / 100) * plotH).toFixed(1);
            var isBaseline = val === 0;
            var strokeColor = isBaseline ? "rgba(26, 30, 38, 0.24)" : "rgba(26, 30, 38, 0.12)";
            var dashAttr = isBaseline ? "" : ' stroke-dasharray="4 4"';
            return (
                '<line x1="' + padLeft + '" y1="' + y + '" x2="' + (width - padRight) + '" y2="' + y + '" stroke="' + strokeColor + '" stroke-width="1"' + dashAttr + "></line>" +
                '<text x="' + (padLeft - 10) + '" y="' + y + '" text-anchor="end" dominant-baseline="middle" font-size="11" fill="#6B655E">' + val + "</text>"
            );
        }).join("");

        var points = monthly.map(function (entry, index) {
            var rawScore = toFiniteNumber(entry && entry.score, 0);
            var clampedScore = Math.max(0, Math.min(100, rawScore));
            var x = monthly.length === 1
                ? padLeft + plotW / 2
                : padLeft + (index / (monthly.length - 1)) * plotW;
            var y = padTop + plotH - (clampedScore / 100) * plotH;

            return {
                x: Number(x.toFixed(1)),
                y: Number(y.toFixed(1)),
                score: rawScore,
                z10: toFiniteNumber(entry && entry.z10, 0),
                mesFull: String(entry && entry.mes ? entry.mes : "—"),
                mesAbbr: abbreviateMonth(entry && entry.mes)
            };
        });

        var seriesHtml = "";
        if (points.length >= 2) {
            var linePoints = points.map(function (pt) {
                return pt.x + "," + pt.y;
            }).join(" ");
            var areaPoints =
                points[0].x + "," + baselineY.toFixed(1) + " " +
                linePoints + " " +
                points[points.length - 1].x + "," + baselineY.toFixed(1);

            seriesHtml += '<polygon class="svg-fade-area" points="' + areaPoints + '" fill="rgba(184,137,51,0.16)"></polygon>';
            seriesHtml += '<polyline class="svg-draw-line" points="' + linePoints + '" fill="none" stroke="#9E1B24" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"></polyline>';
        } else {
            var singlePt = points[0];
            seriesHtml +=
                '<line x1="' + singlePt.x + '" y1="' + singlePt.y + '" x2="' + singlePt.x + '" y2="' + baselineY.toFixed(1) + '" stroke="rgba(184,137,51,0.45)" stroke-width="1.75" stroke-dasharray="3 3"></line>';
        }

        var pointsHtml = points.map(function (pt) {
            var labelY = Math.max(14, pt.y - 12).toFixed(1);
            var monthY = (baselineY + 20).toFixed(1);
            var tooltip = pt.mesFull + ": " + pt.score + " pts (" + pt.z10 + " centros Z10)";

            return (
                '<g class="chart-point">' +
                    "<title>" + escapeHtml(tooltip) + "</title>" +
                    '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="5.5" fill="#9E1B24" stroke="#FAF8F3" stroke-width="2"></circle>' +
                    '<text x="' + pt.x + '" y="' + labelY + '" text-anchor="middle" font-size="12" font-weight="700" fill="#1A1E26">' + escapeHtml(pt.score) + "</text>" +
                    '<text x="' + pt.x + '" y="' + monthY + '" text-anchor="middle" font-size="11.5" font-weight="600" fill="#5A554E">' + escapeHtml(pt.mesAbbr) + "</text>" +
                "</g>"
            );
        }).join("");

        var ariaLabel = "Evolución mensual de puntajes de " + (shooter.nombre || "tirador");
        return (
            '<svg class="monthly-chart" viewBox="0 0 ' + width + " " + height + '" width="100%" role="img" aria-label="' + escapeHtml(ariaLabel) + '">' +
                "<title>" + escapeHtml(ariaLabel) + "</title>" +
                guidesHtml +
                seriesHtml +
                pointsHtml +
            "</svg>"
        );
    }

    /**
     * Abre y puebla el modal completo con la ficha del tirador (#shooterModal).
     * @param {string|number} shooterId
     */
    function openShooterModal(shooterId) {
        var shooter = findShooterById(shooterId);
        if (!shooter || !dom.shooterModal) {
            return;
        }

        state.lastFocusedElement = document.activeElement;
        state.currentModalShooterId = String(shooter.id);

        var pos = toFiniteNumber(shooter.pos, 0);
        var fechas = toFiniteNumber(shooter.fechas, 0);
        var z10 = toFiniteNumber(shooter.z10, 0);
        var totalScore = toFiniteNumber(shooter.totalScore, 0);
        var pctBlackText = fechas > 0 && shooter.pctBlack !== undefined && shooter.pctBlack !== null
            ? formatDecimal(shooter.pctBlack, 1, true) + "%"
            : "—";
        var stdText = (fechas >= 2 && shooter.stdDev !== null && shooter.stdDev !== undefined && Number.isFinite(Number(shooter.stdDev)))
            ? "±" + Number(shooter.stdDev).toFixed(2) + " pts"
            : "—";

        if (dom.modalRankBadge) {
            dom.modalRankBadge.textContent = "Puesto " + pos + ".°" + (shooter.tieNote ? " · " + shooter.tieNote : "");
        }
        if (dom.modalShooterName) {
            dom.modalShooterName.textContent = shooter.nombre || "—";
        }
        if (dom.modalShooterMeta) {
            dom.modalShooterMeta.textContent = (shooter.arma || "Sin especificar") + " · Calibre " + (shooter.calibre || "9 mm");
        }
        if (dom.modalCompareBtn) {
            var rivalId = getDirectRivalId(shooter.id);
            dom.modalCompareBtn.setAttribute("data-compare-id", String(shooter.id));
            dom.modalCompareBtn.setAttribute("data-rival-id", rivalId || "");
        }

        if (dom.modalKpiRow) {
            var modalKpis = [
                { label: "Total", value: totalScore + " pts" },
                { label: "Fechas", value: fechas + "/" + TOTAL_FECHAS_TEMPORADA },
                { label: "Promedio", value: formatShooterAverage(shooter, true) },
                { label: "Centros Z10", value: String(z10) },
                { label: "Zona Negra %", value: pctBlackText },
                { label: "Regularidad ±σ", value: stdText }
            ];
            dom.modalKpiRow.innerHTML = modalKpis.map(function (kpi) {
                return (
                    '<div class="modal-kpi">' +
                        '<div class="modal-kpi-label">' + escapeHtml(kpi.label) + "</div>" +
                        '<div class="modal-kpi-val">' + escapeHtml(kpi.value) + "</div>" +
                    "</div>"
                );
            }).join("");
        }

        if (dom.modalChartWrap) {
            dom.modalChartWrap.innerHTML = buildMonthlyChartSvg(shooter);
            syncSvgLineLengths(dom.modalChartWrap);
        }

        if (dom.modalZonesWrap) {
            var zonesObj = (shooter.zones && typeof shooter.zones === "object") ? shooter.zones : {};
            var counts = ZONE_KEYS.map(function (key) {
                var val = toFiniteNumber(zonesObj[key], 0);
                return val > 0 ? val : 0;
            });
            var maxZone = Math.max.apply(null, [1].concat(counts));

            dom.modalZonesWrap.innerHTML = ZONE_KEYS.map(function (key, idx) {
                var count = counts[idx];
                var pct = Math.max(0, Math.min(100, (count / maxZone) * 100)).toFixed(1);
                var rowClass = "zone-row" + (key === "Z10" ? " zone-row--center" : "");

                return (
                    '<div class="' + rowClass + '">' +
                        '<span class="zone-label">' + escapeHtml(key) + "</span>" +
                        '<div class="zone-bar-track" aria-hidden="true">' +
                            '<div class="zone-bar-fill" style="width: ' + pct + '%;"></div>' +
                        "</div>" +
                        '<span class="zone-count">' + escapeHtml(count) + "</span>" +
                    "</div>"
                );
            }).join("");
        }

        if (dom.modalMonthlyBody) {
            var monthly = Array.isArray(shooter.monthly) ? shooter.monthly : [];
            if (monthly.length === 0) {
                dom.modalMonthlyBody.innerHTML =
                    '<tr><td colspan="3" class="modal-empty-cell">Sin participaciones registradas</td></tr>';
            } else {
                dom.modalMonthlyBody.innerHTML = monthly.map(function (entry) {
                    var mesRaw = String(entry && entry.mes ? entry.mes : "—");
                    var isExtraordinary = /^ene/i.test(normalizeText(mesRaw)) || mesRaw.indexOf("*") !== -1;
                    var mesCellHtml = escapeHtml(mesRaw) +
                        (isExtraordinary ? ' <span class="month-note">(fecha extraordinaria)</span>' : "");
                    var scoreVal = toFiniteNumber(entry && entry.score, 0);
                    var z10Val = toFiniteNumber(entry && entry.z10, 0);

                    return (
                        "<tr>" +
                            "<td>" + mesCellHtml + "</td>" +
                            '<td class="num">' + escapeHtml(scoreVal) + " pts</td>" +
                            '<td class="num">' + escapeHtml(z10Val) + "</td>" +
                        "</tr>"
                    );
                }).join("");
            }
        }

        state.isShooterModalOpen = true;
        dom.shooterModal.hidden = false;
        dom.shooterModal.classList.add("is-open");
        dom.shooterModal.setAttribute("aria-hidden", "false");
        syncBodyScrollLock();

        if (dom.modalClose) {
            dom.modalClose.focus();
        }
    }

    /**
     * Cierra el modal de ficha del tirador y restaura foco/scroll.
     * @param {boolean} skipRestoreFocus
     */
    function closeShooterModal(skipRestoreFocus) {
        if (!dom.shooterModal || !state.isShooterModalOpen) {
            return;
        }
        state.isShooterModalOpen = false;
        state.currentModalShooterId = null;
        dom.shooterModal.classList.remove("is-open");
        dom.shooterModal.setAttribute("aria-hidden", "true");
        if (state.modalFlags.shooterUsesHidden) {
            dom.shooterModal.hidden = true;
        }
        syncBodyScrollLock();

        var focusTarget = state.lastFocusedElement;
        state.lastFocusedElement = null;
        if (!skipRestoreFocus && focusTarget && typeof focusTarget.focus === "function") {
            focusTarget.focus();
        }
    }

    /**
     * Devuelve la lista ordenada de fotografías disponibles para el Lightbox ("podio", "cierre").
     * @returns {Array<Object>}
     */
    function getAvailablePhotos() {
        var photos = (torneoData && torneoData.photos) ? torneoData.photos : {};
        var list = [];
        PHOTO_KEYS.forEach(function (key) {
            if (photos[key]) {
                list.push({
                    key: key,
                    file: photos[key].file,
                    tag: photos[key].tag || "",
                    title: photos[key].title || "",
                    caption: photos[key].caption || ""
                });
            }
        });
        if (!list.length) {
            list.push({
                key: "podio",
                file: "img/podio-2026.jpg",
                tag: "Podio Oficial 2026",
                title: "Premiación de los Tres Campeones",
                caption: ""
            });
            list.push({
                key: "cierre",
                file: "img/cierre-grupal-2026.jpg",
                tag: "Cierre de Temporada",
                title: "Entrega de Diplomas y Camaradería SITAS 2026",
                caption: ""
            });
        }
        return list;
    }

    /**
     * Actualiza imagen, textos y contador del modal Lightbox.
     */
    function renderLightboxContent() {
        var photos = getAvailablePhotos();
        if (!photos.length) {
            closeLightbox();
            return;
        }

        var currentIndex = 0;
        for (var i = 0; i < photos.length; i += 1) {
            if (photos[i].key === state.currentLightboxKey) {
                currentIndex = i;
                break;
            }
        }
        var photo = photos[currentIndex];
        state.currentLightboxKey = photo.key;

        var safePath = getSafeImagePath(photo.file);
        if (dom.lightboxImg) {
            dom.lightboxImg.src = safePath;
            dom.lightboxImg.alt = photo.title || "Fotografía oficial Torneo SITAS 2026";
        }
        if (dom.lightboxTag) {
            dom.lightboxTag.textContent = photo.tag;
        }
        if (dom.lightboxTitle) {
            dom.lightboxTitle.textContent = photo.title;
        }
        if (dom.lightboxCaption) {
            dom.lightboxCaption.textContent = photo.caption;
        }
        if (dom.lightboxCounter) {
            dom.lightboxCounter.textContent = "Foto " + (currentIndex + 1) + " de " + photos.length;
        }

        var disableNav = photos.length <= 1;
        if (dom.lightboxPrev) {
            dom.lightboxPrev.disabled = disableNav;
        }
        if (dom.lightboxNext) {
            dom.lightboxNext.disabled = disableNav;
        }
    }

    /**
     * Abre el modal Lightbox mostrando la fotografía oficial indicada ("podio" o "cierre").
     * @param {string} photoKey
     */
    function openLightbox(photoKey) {
        if (!dom.lightboxModal) {
            return;
        }
        state.lastFocusedElement = document.activeElement;
        state.currentLightboxKey = (photoKey === "cierre" || photoKey === "podio") ? photoKey : "podio";
        state.isLightboxOpen = true;
        renderLightboxContent();

        dom.lightboxModal.hidden = false;
        dom.lightboxModal.classList.add("is-open");
        dom.lightboxModal.setAttribute("aria-hidden", "false");
        syncBodyScrollLock();

        if (dom.lightboxClose) {
            dom.lightboxClose.focus();
        }
    }

    /**
     * Avanza o retrocede entre las fotos oficiales en el Lightbox.
     * @param {number} step
     */
    function stepLightbox(step) {
        var photos = getAvailablePhotos();
        if (photos.length <= 1) {
            return;
        }
        var currentIndex = 0;
        for (var i = 0; i < photos.length; i += 1) {
            if (photos[i].key === state.currentLightboxKey) {
                currentIndex = i;
                break;
            }
        }
        var nextIndex = (currentIndex + step + photos.length) % photos.length;
        state.currentLightboxKey = photos[nextIndex].key;
        renderLightboxContent();
    }

    /**
     * Cierra el modal Lightbox y restaura foco y scroll.
     */
    function closeLightbox() {
        if (!dom.lightboxModal || !state.isLightboxOpen) {
            return;
        }
        state.isLightboxOpen = false;
        dom.lightboxModal.classList.remove("is-open");
        dom.lightboxModal.setAttribute("aria-hidden", "true");
        if (state.modalFlags.lightboxUsesHidden) {
            dom.lightboxModal.hidden = true;
        }
        syncBodyScrollLock();

        var focusTarget = state.lastFocusedElement;
        state.lastFocusedElement = null;
        if (focusTarget && typeof focusTarget.focus === "function") {
            focusTarget.focus();
        }
    }

    /**
     * Alterna el menú móvil de navegación.
     * @param {boolean} nextOpen
     */
    function setMobileNavState(nextOpen) {
        state.isNavOpen = Boolean(nextOpen);
        if (dom.navLinks) {
            dom.navLinks.classList.toggle("is-open", state.isNavOpen);
        }
        if (dom.navToggle) {
            dom.navToggle.classList.toggle("is-open", state.isNavOpen);
            dom.navToggle.setAttribute("aria-expanded", state.isNavOpen ? "true" : "false");
        }
    }

    /**
     * Aplica un filtro rápido en la tabla de posiciones y actualiza los botones activos.
     * @param {string} filterKey
     */
    function applyFilter(filterKey) {
        var validFilter = (filterKey === "full" || filterKey === "top10") ? filterKey : "all";
        state.activeFilter = validFilter;

        if (dom.filterButtons) {
            var buttons = dom.filterButtons.querySelectorAll("[data-filter]");
            for (var i = 0; i < buttons.length; i += 1) {
                var btn = buttons[i];
                var isMatch = btn.getAttribute("data-filter") === validFilter;
                btn.classList.toggle("is-active", isMatch);
                btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
            }
        }
        renderRankingTable();
    }

    /**
     * Registra listeners de tarjetas fotográficas (podio y cierre) para click y teclado.
     * @param {HTMLElement|null} cardEl
     * @param {string} photoKey
     */
    function bindPhotoCardTrigger(cardEl, photoKey) {
        if (!cardEl) {
            return;
        }
        cardEl.addEventListener("click", function () {
            openLightbox(photoKey);
        });
        cardEl.addEventListener("keydown", function (event) {
            if (event.key !== "Enter" && event.key !== " ") {
                return;
            }
            event.preventDefault();
            openLightbox(photoKey);
        });
    }

    /**
     * Registra todos los listeners interactivos de la aplicación.
     */
    function bindEvents() {
        // Podio: Ver ficha o Comparar duelo
        if (dom.podiumStage) {
            dom.podiumStage.addEventListener("click", function (event) {
                var detailBtn = event.target.closest(".btn-podium-detail");
                if (detailBtn) {
                    var shooterId = detailBtn.getAttribute("data-shooter-id");
                    if (shooterId !== null) {
                        openShooterModal(shooterId);
                    }
                    return;
                }
                var compareBtn = event.target.closest(".btn-podium-compare");
                if (compareBtn) {
                    var compareId = compareBtn.getAttribute("data-compare-id");
                    var rivalId = compareBtn.getAttribute("data-rival-id") || getDirectRivalId(compareId);
                    if (compareId) {
                        setComparatorPair(compareId, rivalId, true);
                    }
                }
            });
        }

        // Tarjetas de foto oficial (podio y cierre)
        bindPhotoCardTrigger(dom.podiumPhotoCard, "podio");
        bindPhotoCardTrigger(dom.closingPhotoCard, "cierre");

        // Blanco interactivo 15m: hover en PC (pointerenter no táctil), focus, click/tap y teclado
        if (dom.targetSvgWrap) {
            dom.targetSvgWrap.addEventListener("pointerenter", function (event) {
                if (event.pointerType === "touch") {
                    return;
                }
                var ring = event.target.closest("[data-zone]");
                if (ring) {
                    selectTargetZone(ring.getAttribute("data-zone"));
                }
            }, true);

            dom.targetSvgWrap.addEventListener("focusin", function (event) {
                var ring = event.target.closest("[data-zone]");
                if (ring) {
                    selectTargetZone(ring.getAttribute("data-zone"));
                }
            });

            dom.targetSvgWrap.addEventListener("click", function (event) {
                var ring = event.target.closest("[data-zone]");
                if (ring) {
                    selectTargetZone(ring.getAttribute("data-zone"));
                }
            });

            dom.targetSvgWrap.addEventListener("keydown", function (event) {
                if (event.key !== "Enter" && event.key !== " ") {
                    return;
                }
                var ring = event.target.closest("[data-zone]");
                if (ring) {
                    event.preventDefault();
                    selectTargetZone(ring.getAttribute("data-zone"));
                }
            });
        }

        if (dom.globalZonesBars) {
            dom.globalZonesBars.addEventListener("pointerenter", function (event) {
                if (event.pointerType === "touch") {
                    return;
                }
                var row = event.target.closest("[data-zone]");
                if (row) {
                    selectTargetZone(row.getAttribute("data-zone"));
                }
            }, true);

            dom.globalZonesBars.addEventListener("focusin", function (event) {
                var row = event.target.closest("[data-zone]");
                if (row) {
                    selectTargetZone(row.getAttribute("data-zone"));
                }
            });

            dom.globalZonesBars.addEventListener("click", function (event) {
                var row = event.target.closest("[data-zone]");
                if (row) {
                    selectTargetZone(row.getAttribute("data-zone"));
                }
            });
        }

        if (dom.targetZ0Pill) {
            dom.targetZ0Pill.addEventListener("pointerenter", function (event) {
                if (event.pointerType !== "touch") {
                    selectTargetZone("Z0");
                }
            });
            dom.targetZ0Pill.addEventListener("focus", function () {
                selectTargetZone("Z0");
            });
            dom.targetZ0Pill.addEventListener("click", function () {
                selectTargetZone("Z0");
            });
        }

        if (dom.targetResetBtn) {
            dom.targetResetBtn.addEventListener("click", function () {
                selectTargetZone(null);
            });
        }

        // Curva Mensual: clic o Enter/Space en nodos SVG o chips táctiles
        if (dom.monthlyTrendChart) {
            dom.monthlyTrendChart.addEventListener("click", function (event) {
                var trigger = event.target.closest("[data-month-idx]");
                if (trigger) {
                    selectMonthIndex(trigger.getAttribute("data-month-idx"));
                }
            });

            dom.monthlyTrendChart.addEventListener("keydown", function (event) {
                if (event.key !== "Enter" && event.key !== " ") {
                    return;
                }
                var trigger = event.target.closest("[data-month-idx]");
                if (trigger) {
                    event.preventDefault();
                    selectMonthIndex(trigger.getAttribute("data-month-idx"));
                }
            });
        }

        // Regularidad: clic o Enter para abrir la ficha del tirador
        if (dom.consistencyList) {
            dom.consistencyList.addEventListener("click", function (event) {
                var row = event.target.closest(".consistency-row[data-shooter-id]");
                if (row) {
                    openShooterModal(row.getAttribute("data-shooter-id"));
                }
            });

            dom.consistencyList.addEventListener("keydown", function (event) {
                if (event.key !== "Enter" && event.key !== " ") {
                    return;
                }
                var row = event.target.closest(".consistency-row[data-shooter-id]");
                if (row) {
                    event.preventDefault();
                    openShooterModal(row.getAttribute("data-shooter-id"));
                }
            });
        }

        // Comparador Mano a Mano
        if (dom.comparePresets) {
            dom.comparePresets.addEventListener("click", function (event) {
                var pill = event.target.closest(".preset-pill");
                if (!pill) {
                    return;
                }
                setComparatorPair(pill.getAttribute("data-a"), pill.getAttribute("data-b"), false);
            });
        }

        if (dom.compareSelectA) {
            dom.compareSelectA.addEventListener("change", function () {
                setComparatorPair(dom.compareSelectA.value, state.compareB, false);
            });
        }

        if (dom.compareSelectB) {
            dom.compareSelectB.addEventListener("change", function () {
                setComparatorPair(state.compareA, dom.compareSelectB.value, false);
            });
        }

        if (dom.compareSwapBtn) {
            dom.compareSwapBtn.addEventListener("click", function () {
                setComparatorPair(state.compareB, state.compareA, false);
            });
        }

        // Botón de desempate en Posiciones (.btn-tie-compare)
        if (dom.tieCallout) {
            dom.tieCallout.addEventListener("click", function (event) {
                var btn = event.target.closest(".btn-tie-compare");
                if (!btn) {
                    return;
                }
                setComparatorPair(btn.getAttribute("data-a"), btn.getAttribute("data-b"), true);
            });
        }

        // Tabla de posiciones: búsqueda, filtros y orden
        if (dom.searchShooter) {
            dom.searchShooter.addEventListener("input", function () {
                state.searchQuery = dom.searchShooter.value || "";
                renderRankingTable();
            });
        }

        if (dom.filterButtons) {
            dom.filterButtons.addEventListener("click", function (event) {
                var btn = event.target.closest("[data-filter]");
                if (btn) {
                    applyFilter(btn.getAttribute("data-filter") || "all");
                }
            });
        }

        if (dom.sortSelect) {
            dom.sortSelect.addEventListener("change", function () {
                state.sortBy = dom.sortSelect.value || "pos";
                renderRankingTable();
            });
        }

        if (dom.emptyState) {
            dom.emptyState.addEventListener("click", function (event) {
                if (!event.target.closest("button")) {
                    return;
                }
                state.searchQuery = "";
                state.sortBy = "pos";
                if (dom.searchShooter) {
                    dom.searchShooter.value = "";
                }
                if (dom.sortSelect) {
                    dom.sortSelect.value = "pos";
                }
                applyFilter("all");
            });
        }

        if (dom.rankingBody) {
            dom.rankingBody.addEventListener("click", function (event) {
                var btn = event.target.closest(".btn-row-detail");
                var row = event.target.closest(".ranking-row");
                var shooterId = btn
                    ? btn.getAttribute("data-shooter-id")
                    : (row ? row.getAttribute("data-shooter-id") : null);
                if (shooterId !== null) {
                    openShooterModal(shooterId);
                }
            });

            dom.rankingBody.addEventListener("keydown", function (event) {
                if (event.key !== "Enter" || event.target.closest(".btn-row-detail")) {
                    return;
                }
                var row = event.target.closest(".ranking-row");
                if (!row) {
                    return;
                }
                event.preventDefault();
                var shooterId = row.getAttribute("data-shooter-id");
                if (shooterId !== null) {
                    openShooterModal(shooterId);
                }
            });
        }

        // Modal de ficha del tirador
        if (dom.modalClose) {
            dom.modalClose.addEventListener("click", function () {
                closeShooterModal(false);
            });
        }

        if (dom.modalCompareBtn) {
            dom.modalCompareBtn.addEventListener("click", function () {
                var shooterId = dom.modalCompareBtn.getAttribute("data-compare-id") || state.currentModalShooterId;
                var rivalId = dom.modalCompareBtn.getAttribute("data-rival-id") || getDirectRivalId(shooterId);
                closeShooterModal(true);
                if (shooterId) {
                    setComparatorPair(shooterId, rivalId, true);
                }
            });
        }

        if (dom.shooterModal) {
            dom.shooterModal.addEventListener("click", function (event) {
                var target = event.target;
                if (
                    target === dom.shooterModal ||
                    target.matches('.modal-backdrop[data-close-modal="shooter"]') ||
                    Boolean(target.closest('button[data-close-modal="shooter"]'))
                ) {
                    closeShooterModal(false);
                }
            });
        }

        // Lightbox
        if (dom.lightboxClose) {
            dom.lightboxClose.addEventListener("click", closeLightbox);
        }
        if (dom.lightboxPrev) {
            dom.lightboxPrev.addEventListener("click", function () {
                stepLightbox(-1);
            });
        }
        if (dom.lightboxNext) {
            dom.lightboxNext.addEventListener("click", function () {
                stepLightbox(1);
            });
        }
        if (dom.lightboxModal) {
            dom.lightboxModal.addEventListener("click", function (event) {
                var target = event.target;
                if (
                    target === dom.lightboxModal ||
                    target.classList.contains("lightbox-dialog") ||
                    target.matches('.modal-backdrop, [data-close-modal="lightbox"]') ||
                    Boolean(target.closest('button[data-close-modal="lightbox"]'))
                ) {
                    closeLightbox();
                }
            });
        }

        // Menú móvil
        if (dom.navToggle) {
            dom.navToggle.addEventListener("click", function () {
                setMobileNavState(!state.isNavOpen);
            });
        }

        if (dom.navLinks) {
            dom.navLinks.addEventListener("click", function (event) {
                if (event.target.closest("a")) {
                    setMobileNavState(false);
                }
            });
        }

        document.addEventListener("click", function (event) {
            if (!state.isNavOpen || !dom.navLinks || !dom.navToggle) {
                return;
            }
            if (!dom.navLinks.contains(event.target) && !dom.navToggle.contains(event.target)) {
                setMobileNavState(false);
            }
        });

        // Atajos de teclado globales
        document.addEventListener("keydown", function (event) {
            if (state.isLightboxOpen) {
                if (event.key === "Escape") {
                    event.preventDefault();
                    closeLightbox();
                } else if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    stepLightbox(-1);
                } else if (event.key === "ArrowRight") {
                    event.preventDefault();
                    stepLightbox(1);
                }
                return;
            }

            if (state.isShooterModalOpen && event.key === "Escape") {
                event.preventDefault();
                closeShooterModal(false);
                return;
            }

            if (state.isNavOpen && event.key === "Escape") {
                event.preventDefault();
                setMobileNavState(false);
            }
        });
    }

    /**
     * Punto de entrada principal ejecutado al completarse el DOM.
     */
    function init() {
        state.reducedMotion = Boolean(
            window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
        document.documentElement.classList.add("js-anim-ready");

        if (!window.TORNEO_2026 || !Array.isArray(window.TORNEO_2026.rankings)) {
            console.error(
                "No se encontraron los datos del Torneo Anual 2026 (window.TORNEO_2026). " +
                "Verificá que el archivo data/torneo2026.js esté incluido antes de assets/app.js."
            );
            revealAllPendingElements();
            return;
        }

        torneoData = window.TORNEO_2026;
        cacheDom();

        renderHeroKpis();
        renderPodium();
        renderOfficialPhotos();

        renderStatsGrid();
        renderTargetSvg();
        renderGlobalZonesBars();
        selectTargetZone(null);

        var monthlySeries = Array.isArray(torneoData.stats && torneoData.stats.monthlySeries)
            ? torneoData.stats.monthlySeries
            : [];
        state.selectedMonthIdx = monthlySeries.length > 0 ? monthlySeries.length - 1 : 0;
        renderMonthlyTrendChart();
        renderMonthlyDetailCard();

        renderConsistencyList();
        renderWeaponsGrid();

        initComparator();
        renderRankingTable();
        bindEvents();

        initScrollAnimations();
        animateCounters(document);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
