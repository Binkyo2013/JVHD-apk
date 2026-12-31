(function () {
    "use strict";

    /* =====================================================
       BinTV - APP.JS
       - Cáº­p nháº­t bá»‘ cá»¥c thá»i tiáº¿t: Icon + Nhiá»‡t Ä‘á»™ (ngang), MÃ´ táº£ (dÆ°á»›i).
       ===================================================== */

    // [JVHD-VIP2 2026-09] Khi index.html khai bÃ¡o
    // window.__JVHD_STANDALONE__ = true (báº£n APK JVHD Ä‘á»™c láº­p), á»©ng dá»¥ng
    // khá»Ÿi Ä‘á»™ng tháº³ng vÃ o JVHD thay vÃ¬ mÃ n launcher. Má»i nhÃ¡nh dÆ°á»›i Ä‘Ã¢y Ä‘á»u
    // khÃ³a báº±ng flag nÃ y.
    var JVHD_STANDALONE = !!window.__JVHD_STANDALONE__;

    var apps = [];
    var installedApps = [];
    var buttons = [];
    var index = 0;

    var appsContainer = document.getElementById("apps");
    var backgroundLayer = document.getElementById("bg");

    var TEST_MODE = !(window.tizen && tizen.application);

    var APP_ORDER_KEY = "bintv_app_order";
    var HIDDEN_APPS_KEY = "bintv_hidden_apps";
    var FAVORITE_APPS_KEY = "bintv_favorite_apps";
    var AUTO_FAVORITE_DISABLED_KEY = "bintv_auto_favorite_disabled";
    var SORT_MODE_KEY = "bintv_sort_mode";

    var BUILTIN_MOVIE_APP_ID = "bintv.movie";
    var MOVIE_CONFIG_URL = "https://api.jsonbin.io/v3/b/6a81965cda38895dfeeb049e";

    // [BinTV] JVHD - á»©ng dá»¥ng nguá»“n web thá»© hai (cáº¡nh Phim), cÃ³ mÃ n hÃ¬nh riÃªng.
    var BUILTIN_JVHD_APP_ID = "bintv.jvhd";
    var JVHD_SERVER_BASE = "https://jvhd-server.onrender.com";
    // JVHD sources/TargetUrl are served by JVHD Server. APK never reads the
    // private Member/Hash4/TargetUrl stores directly.
    var JVHD_CONFIG_URL = JVHD_SERVER_BASE + "/config";
    // [JVHD-VIP2 2026-09] TargetUrl.txt raw GitLab URL. APK fetches directly
    // to avoid dependency on /config endpoint.
    var JVHD_TARGETURL_URL = "https://gitlab.com/binmedia-group/jvhd-sever2/-/raw/main/TargetUrl.txt?ref_type=heads";
    // [JVHD-AUTH-FIX] Salt.txt raw GitLab URL. The username hash is
    // SHA-256(lowercase(username) + SALT); the SALT is read from this canonical
    // file (never hard-coded) so the APK and the server's Hash4.txt stay in
    // sync. Previously the salt lived only inside the opaque native lib and was
    // never applied, which is why every valid username was rejected.
    var JVHD_SALT_URL = "https://gitlab.com/binmedia-group/jvhd-sever2/-/raw/main/Salt.txt?ref_type=heads";
    var JVHD_REQUEST_TIMEOUT = 12000;
    // [JVHD-VIP2 2026-09] Sá»‘ láº§n gá»i láº¡i /config khi tháº¥t báº¡i táº¡m thá»i. Render
    // free tier cold-start cÃ³ thá»ƒ máº¥t vÃ i chá»¥c giÃ¢y, nÃªn 2 láº§n gá»i láº¡i (tá»•ng 3
    // láº§n) vá»›i backoff 0.4s -> 0.8s váº«n chÆ°a Ä‘á»§; vÃ¬ váº­y ngoÃ i retry tá»± Ä‘á»™ng cÃ²n
    // cÃ³ nÃºt "Thá»­ láº¡i" Ä‘á»ƒ ngÆ°á»i dÃ¹ng chá»§ Ä‘á»™ng gá»i láº¡i vÃ´ háº¡n.
    var JVHD_CONFIG_RETRY_COUNT = 2;
    // [JVHD-VIP2 2026-09] Retry count for TargetUrl.txt fetch from GitLab.
    var JVHD_TARGETURL_RETRY_COUNT = 2;
    var jvhdPinErrorOpen = false;
    var jvhdPinErrorFocus = 0;
    var JVHD_RESOLVE_TIMEOUT = 32000;
    var JVHD_MAX_RESOLVE_PAGES = 8;
    var JVHD_DEFAULT_PIN = "1994";
    var jvhdLaunchInProgress = false;
    var jvhdPinOpen = false;
    var jvhdPinValue = "";
    var jvhdPinFocusIndex = 0;
    var jvhdPinAttemptToken = 0;
    var jvhdPinAuthorized = false;
    var jvhdPinConfigPending = false;
    var jvhdPinSources = [];
    var jvhdPinConfigError = null;
    // [BinTV USER-AUTH 2026-08] Xac thuc Username sau PIN dung (bao mat lai):
    // hash SHA-256(lowercase(username) + SALT) duoc tinh bang JS (jvhdSha256Hex)
    // voi SALT tai tu Salt.txt; danh sach hash tai tu JVHD Server; 3 lan sai
    // lien tiep ->
    // khoa 3 phut theo thoi gian thuc (localStorage, reload khong reset).
    var jvhdUserGateOpen = false;
    var jvhdUserChecking = false;
    var jvhdUserCountdownTimer = null;
    // [JVHD-AUTH-FIX 2026-12-31] Keep auth on the same Render service as JVHD_SERVER_BASE.
    // The backend deployment owns /auth/start, /auth/bind and /auth/verify.
    // Allow the free Render instance enough time to wake from a cold start.
    var JVHD_AUTH_API = JVHD_SERVER_BASE;
    var JVHD_AUTH_TIMEOUT = 65000;
    var JVHD_USER_FAIL_LIMIT = 3;
    var JVHD_USER_LOCK_MS = 180000;
    // [JVHD-AUTH-FIX] Salt used for username hashing, loaded from Salt.txt.
    // null until first successful fetch; login hashing waits for it (fail-closed).
    var jvhdSalt = null;
    var jvhdScreenOpen = false;
    var jvhdSources = [];
    var jvhdActiveSource = 0;
    var jvhdAllItems = [];
    var jvhdGridIndex = 0;
    var jvhdFocusArea = "sidebar";   // "sidebar" | "grid"
    var jvhdLoading = false;
    var jvhdSourceLoadToken = 0;
    var jvhdResolveToken = 0;
    var jvhdResolveInProgress = false;
    var jvhdResolveRequest = null;
    var jvhdPlayerSession = false;
    var jvhdPlaybackQueue = [];
    // [BinTV FIX 2026-08] LIVE (stripchat): phiÃªn phÃ¡t dÃ¹ng URL master m3u8 Ä‘Ã£ kÃ¨m
    // pkey há»£p lá»‡ cá»§a CDN -> phÃ¡t trá»±c tiáº¿p báº±ng hls.js (CORS *), khÃ´ng bá»c proxy.
    var jvhdPlaybackUseDirectUrl = false;
    var jvhdPlaybackFallbacks = [];
    var jvhdPlaybackQualities = {};
    var jvhdCurrentQuality = "720";
    var jvhdQualitySelectorOpen = false;
    var jvhdQualitySelectorIndex = 0;
    var jvhdQualitySwitching = false;
    var jvhdQualitySwitchSerial = 0;
    var jvhdQualitySwitchCleanup = null;
    // [BinTV QUALITY 2026-08] Tu dong phat hien TAT CA cac muc chat luong that
    // cua nguon video/live (HLS master playlist, hls.js levels...) thay vi chi
    // hard-code 720/1080 nhu truoc.
    var jvhdQualityMasterUrl = "";      // URL master (che do Auto) dang phat duoc
    var jvhdQualityHlsLevels = null;    // [{height, index}] lay tu hls.js levels (LIVE)
    var jvhdQualityProbeSerial = 0;     // huy ket qua doc manifest cu khi doi video
    var jvhdQualityRenderedKey = "";    // cache danh sach option da render trong UI
    var jvhdPlaybackIndex = -1;
    var jvhdPlaybackTransitioning = false;
    var jvhdReturnScrollTop = 0;
    var jvhdSelectedItem = null;

    var MOVIE_REQUEST_TIMEOUT = 10000;
    var MOVIE_SCRUB_HOLD_DELAY = 280;
    var MOVIE_SCRUB_TICK_INTERVAL = 250;
    var MOVIE_SCRUB_RELEASE_FALLBACK = 450;
    var MOVIE_CLASSIFICATION_TIMEOUT = 6000;
    var MOVIE_CLASSIFICATION_CONCURRENCY = 8;
    var MOVIE_CATALOG_SCAN_CONCURRENCY = 6;
    var MOVIE_MERGED_CATALOG_CONCURRENCY = 4;
    var MOVIE_CATALOG_CACHE_TTL = 20 * 60 * 1000;
    var MOVIE_CATALOG_BACKGROUND_REFRESH_AGE = 5 * 60 * 1000;
    var MOVIE_CATALOG_CACHE_STALE_MAX = 7 * 24 * 60 * 60 * 1000;
    var MOVIE_PREFETCH_DELAY = 1600;
    var MOVIE_PREFETCH_CONCURRENCY = 4;
    var MOVIE_PREFETCH_PRIORITY_PER_TYPE = 4;
    var MOVIE_CACHE_VERSION = "v4";
    var MOVIE_SEARCH_CONCURRENCY = 6;
    var MOVIE_SEARCH_MAX_RESULTS = 72;
    var MOVIE_BRAND_FILTER_CONCURRENCY = 6;
    var MOVIE_BRAND_FILTER_MAX_CANDIDATES = 240;
    var MOVIE_TV_VALIDATION_CONCURRENCY = 5;
    var MOVIE_TV_VALIDATION_TIMEOUT = 4500;
    var MOVIE_TV_VALIDATION_TTL = 2 * 60 * 1000;
    var MOVIE_SUBTITLE_SOURCES = [
        { name: "OpenSubtitles", manifestUrl: "https://opensubtitles-v3.strem.io/manifest.json", maxAttempts: 1, acceptAllLanguages: false }
    ];
    var MOVIE_SUBTITLE_TIMEOUT = 8000;
    var MOVIE_SUBTITLE_MENU_TIMEOUT = 8000;
    var MOVIE_FILTER_MENU_OPTIONS = [
        { mode: "all", label: "Táº¥t cáº£" },
        { mode: "vietnam", label: "Viá»‡t Nam" },
        { mode: "narrated", label: "Thuyáº¿t Minh" },
        { mode: "china", label: "Trung Quá»‘c" },
        { mode: "korea", label: "HÃ n Quá»‘c" },
        { mode: "western", label: "Ã‚u Má»¹" },
        { mode: "marvel", label: "Mavel" }
    ];
    var MOVIE_CINEMETA_URL = "https://v3-cinemeta.strem.io";

    var isMovingApp = false;
    var isMultiSelectMode = false;
    var selectedAppIds = {};
    var actionMenuOpen = false;
    var movieLaunchInProgress = false;
    var movieBrowserOpen = false;
    var moviePlayerOpen = false;
    var movieEpisodeOpen = false;
    var moviePlayerPaused = false;
    var moviePlayerUsingAVPlay = false;
    var movieScrubHoldTimer = null;
    var movieScrubTickTimer = null;
    var movieScrubReleaseTimer = null;
    var movieScrubKeyDown = false;
    var movieScrubDirection = 0;
    var movieScrubRepeatSeen = false;
    var movieScrubPressStartedAt = 0;
    var movieScrubOriginMilliseconds = -1;
    var movieScrubTargetMilliseconds = -1;
    var movieScrubDurationMilliseconds = 0;
    var movieScrubMoved = false;
    var movieLastKnownPlaybackMilliseconds = 0;
    var moviePlaybackClockMilliseconds = 0;
    var moviePlaybackClockStartedAt = 0;
    var moviePlaybackClockRunning = false;
    var moviePlaybackReportedTimeScale = 0;
    var moviePlaybackLastRawTime = -1;
    var moviePlaybackLastRawAt = 0;
    var movieSeekTimelineHideTimer = null;
    var movieSeekTimelineVisible = false;
    var movieSeekInProgress = false;
    var movieSeekActiveTargetMilliseconds = -1;
    var moviePendingSeekTargetMilliseconds = -1;
    var movieSeekOperationSerial = 0;
    var movieSeekFailureHandler = null;
    var movieSeekCancelOperation = null;
    var movieSeekErrorGraceUntil = 0;
    var moviePlayerEpisodeMenuOpen = false;
    var moviePlayerEpisodeIndex = 0;
    var movieCurrentEpisodeIndex = -1;
    var moviePlayerEpisodeSwitchInProgress = false;
    var movieManifestUrl = "";
    var movieBaseUrl = "";
    var movieManifest = null;
    var movieCatalogs = [];
    var movieAllCatalogs = [];
    var movieCatalogDataCache = {};
    var movieProcessedCatalogCache = {};
    var movieFilterResultCache = {};
    var movieCatalogRequestInFlight = {};
    var movieMetaRequestInFlight = {};
    var movieStreamRequestInFlight = {};
    var movieTvStreamValidationCache = {};
    var movieTvPlaybackFallback = null;
    var movieBootstrapRequestInFlight = null;
    var movieBootstrapCache = null;
    var moviePrefetchTimer = null;
    var moviePrefetchStarted = false;
    var movieMergedRefreshTimer = null;
    var movieMergedRefreshPending = false;
    var movieActiveCatalogIdentity = "";
    var movieCatalogScanToken = 0;
    var movieCatalogLoadToken = 0;
    var movieCatalogIndex = 0;
    var movieItems = [];
    var movieAllItems = [];
    var movieItemIndex = 0;
    var movieBrowserFocusArea = "catalogs";
    var movieCatalogRowElements = [];
    var movieCardElements = [];
    var movieFilterButtonElements = [];
    var movieLastFocusArea = "";
    var movieLastCatalogFocusIndex = -1;
    var movieLastSelectedCatalogIndex = -1;
    var movieLastItemFocusIndex = -1;
    var movieFilterMode = "all";
    var movieFilterIndex = 0;
    var movieFilterToken = 0;
    var movieFilterInProgress = false;
    var movieFilterMenuOpen = false;
    var movieFilterMenuIndex = 0;
    var movieClassificationCache = {};
    var movieReclassifiedSeriesBySource = {};
    var movieSearchOpen = false;
    var movieSearchFocusIndex = 1;
    var movieSearchEditing = false;
    var movieSearchRecognition = null;
    var movieSearchVoiceClient = null;
    var movieSearchVoiceListenerId = null;
    var movieVoiceRemoteKeyCodes = { "10225": true };
    var movieSearchToken = 0;
    var movieSearchQuery = "";
    var movieSearchResultsActive = false;
    var movieSearchReturnCatalogIndex = 0;
    var movieEpisodes = [];
    var movieEpisodeIndex = 0;
    var movieEpisodeType = "series";
    var movieEpisodeTitle = "";
    var movieEpisodeMeta = null;
    var movieCurrentSubtitleContext = null;
    var movieSubtitleOptions = [];
    var movieSubtitleMenuOpen = false;
    var movieSubtitleMenuIndex = 0;
    var movieSubtitleMenuTimer = null;
    var movieSubtitleActiveIndex = -1;
    var movieSubtitleCues = [];
    var movieSubtitleTimer = null;
    var movieSubtitleRequestToken = 0;
    var movieSubtitleUserDisabled = true;
    var movieSubtitleEnableRequested = false;
    var movieSubtitleLoadState = "idle";
    var movieSubtitleCueCursor = 0;
    var movieSubtitleActiveSource = "";

    var okPressTimer = null;
    var okKeyDown = false;
    var longPressTriggered = false;
    var suppressNextOkUp = false;

    var launchedAppIds = [];
    var exitModalOpen = false;
    var exitModalOkDown = false;
    var exitModalReturnIndex = 0;
    var wallpaperWasPausedForHidden = false;
    var cleanupInProgress = false;
    var exitRequestFallbackTimer = null;
    var lastBackSignalAt = 0;

    var backgrounds = ["bg1.jpg", "bg2.jpg", "bg3.jpg", "bg4.jpg", "bg5.jpg"];
    var backgroundIndex = 0;
    var activeBgLayer = 0;
    var wallpaperTimer = null;
    var dateTimeTimer = null;
    var weatherTimer = null;

    var WEATHER_LOCATION_KEY = "bintv_weather_location";
    var WEATHER_LOCATION_TTL = 7 * 24 * 60 * 60 * 1000;
    var IP_LOCATION_URL = "https://ipapi.co/json/";
    var WEATHER_API_URL = "https://api.open-meteo.com/v1/forecast";
    var weatherRequestInProgress = false;

    function readJson(key, fallback) {
        try {
            var value = localStorage.getItem(key);
            if (!value) return fallback;
            var parsed = JSON.parse(value);
            return parsed == null ? fallback : parsed;
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {}
    }

    function createBuiltinMovieApp() {
        return {
            id: BUILTIN_MOVIE_APP_ID,
            name: "Phim",
            iconPath: "Phim.png",
            categories: [],
            isBuiltinMovie: true,
            isPermanentFavorite: true
        };
    }

    function isBuiltinMovieApp(item) {
        return !!(item && (item.isBuiltinMovie === true || item.id === BUILTIN_MOVIE_APP_ID));
    }

    function isBuiltinMovieAppId(appId) {
        return appId === BUILTIN_MOVIE_APP_ID;
    }

    function createBuiltinJvhdApp() {
        return { id: BUILTIN_JVHD_APP_ID, name: "JVHD", iconPath: "JVHD.png", categories: [], isBuiltinMovie: true, isBuiltinJvhd: true, isPermanentFavorite: true };
    }
    function isBuiltinJvhdApp(item) {
        return !!(item && (item.isBuiltinJvhd === true || item.id === BUILTIN_JVHD_APP_ID));
    }
    function isBuiltinJvhdAppId(appId) {
        return appId === BUILTIN_JVHD_APP_ID;
    }

    function putBuiltinMovieFirst() {
        for (var i = 0; i < apps.length; i++) {
            if (isBuiltinMovieApp(apps[i])) {
                if (i > 0) apps.unshift(apps.splice(i, 1)[0]);
                return;
            }
        }
        apps.unshift(createBuiltinMovieApp());
    }

    function getSavedAppOrder() {
        var value = readJson(APP_ORDER_KEY, []);
        return Array.isArray(value) ? value : [];
    }

    function saveAppOrder() {
        var order = [];
        for (var i = 0; i < apps.length; i++) {
            if (apps[i] && apps[i].id && !isBuiltinMovieApp(apps[i])) order.push(apps[i].id);
        }
        writeJson(APP_ORDER_KEY, order);
    }

    function getHiddenApps() {
        var value = readJson(HIDDEN_APPS_KEY, []);
        return Array.isArray(value) ? value : [];
    }

    function saveHiddenApps(hidden) {
        writeJson(HIDDEN_APPS_KEY, hidden);
    }

    function addToHidden(ids) {
        var hidden = getHiddenApps();
        for (var i = 0; i < ids.length; i++) {
            if (ids[i] && !isBuiltinMovieAppId(ids[i]) && hidden.indexOf(ids[i]) === -1) hidden.push(ids[i]);
        }
        saveHiddenApps(hidden);
    }

    /* =====================================================
       AUTO FAVORITE - APP MáºªU
       ===================================================== */
    var AUTO_FAVORITE_PATTERNS = [
        ["Netflix", ["netflix"]],
        ["YouTube", ["youtube"]],
        ["Amazon Prime Video", ["amazon prime video", "prime video", "amazon video"]],
        ["Disney+", ["disney+", "disney plus", "disney"]],
        ["Apple TV+", ["apple tv+", "apple tv", "appletv"]],
        ["VieON", ["vieon", "vie on"]],
        ["FPT Play", ["fpt play", "fptplay"]],
        ["VTV Go", ["vtv go", "vtvgo"]],
        ["Spotify", ["spotify"]],
        ["NhacCuaTui", ["nhaccuatui", "nhac cua tui", "nct"]],
        ["Samsung TV Plus", ["samsung tv plus", "samsung tv+", "tv plus"]],
        ["SmartThings", ["smartthings", "smart things"]],
        ["AccuWeather", ["accuweather", "accu weather"]],
        ["Stremio", ["stremio"]],
        ["Tizenbrew nexgerenal", ["tizenbrew", "nexgerenal"]]
    ];

    function normalizeAppNameForMatching(name) {
        var value = String(name || "").toLowerCase();
        try {
            value = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        } catch (e) {}
        return value.replace(/[^a-z0-9+]+/g, " ").replace(/\s+/g, " ").trim();
    }

    function isSampleFavoriteAppName(name) {
        var normalized = normalizeAppNameForMatching(name);
        if (!normalized) return false;

        for (var i = 0; i < AUTO_FAVORITE_PATTERNS.length; i++) {
            var patterns = AUTO_FAVORITE_PATTERNS[i][1];
            for (var j = 0; j < patterns.length; j++) {
                var pattern = normalizeAppNameForMatching(patterns[j]);
                if (pattern && normalized.indexOf(pattern) !== -1) return true;
            }
        }
        return false;
    }

    function getAutoFavoriteDisabledApps() {
        var value = readJson(AUTO_FAVORITE_DISABLED_KEY, []);
        return Array.isArray(value) ? value : [];
    }

    function saveAutoFavoriteDisabledApps(ids) {
        writeJson(AUTO_FAVORITE_DISABLED_KEY, ids);
    }

    function isAutoFavoriteDisabled(appId) {
        return getAutoFavoriteDisabledApps().indexOf(appId) !== -1;
    }

    function disableAutoFavorite(appId) {
        if (!appId) return;
        var ids = getAutoFavoriteDisabledApps();
        if (ids.indexOf(appId) === -1) ids.push(appId);
        saveAutoFavoriteDisabledApps(ids);
    }

    function enableAutoFavorite(appId) {
        if (!appId) return;
        var ids = getAutoFavoriteDisabledApps();
        var result = [];
        for (var i = 0; i < ids.length; i++) {
            if (ids[i] !== appId) result.push(ids[i]);
        }
        saveAutoFavoriteDisabledApps(result);
    }

    function findInstalledAppById(appId) {
        if (!appId) return null;
        for (var i = 0; i < installedApps.length; i++) {
            if (installedApps[i] && installedApps[i].id === appId) return installedApps[i];
        }
        return null;
    }

    function syncAutoFavoritesFromInstalledApps() {
        var favorites = getFavoriteApps();
        var disabled = getAutoFavoriteDisabledApps();
        var changedFavorites = false;

        for (var i = 0; i < installedApps.length; i++) {
            var info = installedApps[i];
            if (!info || !info.id) continue;

            var id = info.id;
            if (!isSampleFavoriteAppName(info.name)) continue;
            if (disabled.indexOf(id) !== -1) continue;

            if (favorites.indexOf(id) === -1) {
                favorites.push(id);
                changedFavorites = true;
            }
        }

        if (changedFavorites) saveFavoriteApps(favorites);
    }

    function getFavoriteApps() {
        var value = readJson(FAVORITE_APPS_KEY, []);
        return Array.isArray(value) ? value : [];
    }

    function saveFavoriteApps(favorites) {
        writeJson(FAVORITE_APPS_KEY, favorites);
    }

    function isFavorite(appId) {
        if (isBuiltinMovieAppId(appId) || isBuiltinJvhdAppId(appId)) return true;
        var favs = getFavoriteApps();
        return favs.indexOf(appId) !== -1;
    }

    function toggleFavorite(appId) {
        if (!appId || isBuiltinMovieAppId(appId) || isBuiltinJvhdAppId(appId)) return;
        var favs = getFavoriteApps();
        var idx = favs.indexOf(appId);
        var installed = findInstalledAppById(appId);
        var sampleMatched = installed ? isSampleFavoriteAppName(installed.name) : false;

        if (idx !== -1) {
            favs.splice(idx, 1);
            if (sampleMatched) disableAutoFavorite(appId);
        } else {
            favs.push(appId);
            if (sampleMatched) enableAutoFavorite(appId);
        }
        saveFavoriteApps(favs);
    }

    function pruneStorageAgainstInstalledApps() {
        var installedIds = {};
        var i;
        for (i = 0; i < installedApps.length; i++) {
            if (installedApps[i] && installedApps[i].id) installedIds[installedApps[i].id] = true;
        }

        var hidden = getHiddenApps();
        var cleanHidden = [];
        for (i = 0; i < hidden.length; i++) { if (installedIds[hidden[i]]) cleanHidden.push(hidden[i]); }
        saveHiddenApps(cleanHidden);

        var order = getSavedAppOrder();
        var cleanOrder = [];
        for (i = 0; i < order.length; i++) { if (installedIds[order[i]]) cleanOrder.push(order[i]); }
        writeJson(APP_ORDER_KEY, cleanOrder);

        var favs = getFavoriteApps();
        var cleanFavs = [];
        for (i = 0; i < favs.length; i++) { if (installedIds[favs[i]]) cleanFavs.push(favs[i]); }
        saveFavoriteApps(cleanFavs);

        var disabledAutoFavs = getAutoFavoriteDisabledApps();
        var cleanDisabledAutoFavs = [];
        for (i = 0; i < disabledAutoFavs.length; i++) { if (installedIds[disabledAutoFavs[i]]) cleanDisabledAutoFavs.push(disabledAutoFavs[i]); }
        saveAutoFavoriteDisabledApps(cleanDisabledAutoFavs);
    }

    /* =====================================================
       WEATHER MODULE
       ===================================================== */
    var WEATHER_LATITUDE = 21.181088;
    var WEATHER_LONGITUDE = 105.660672;
    var WEATHER_LOCATION_NAME = "Äá»‹a Ä‘iá»ƒm táº¡i 21.181088, 105.660672";
    var WEATHER_CACHE_KEY = "bintv_weather_cache_21_181088_105_660672";
    var WEATHER_CACHE_TTL = 20 * 60 * 1000;
    var WEATHER_FALLBACK_URL = "https://wttr.in/21.181088,105.660672?format=j1&lang=vi";

    // [JVHD-VIP2 2026-09] `retries` (tÃ¹y chá»n, máº·c Ä‘á»‹nh 0) cho phÃ©p gá»i láº¡i khi
    // yÃªu cáº§u tháº¥t báº¡i táº¡m thá»i. Host free (Render) cÃ³ thá»ƒ "ngá»§ láº¡nh" nÃªn láº§n
    // gá»i Ä‘áº§u tiÃªn thÆ°á»ng timeout/5xx trong lÃºc mÃ¡y chá»§ khá»Ÿi Ä‘á»™ng. KhÃ´ng truyá»n
    // tham sá»‘ nÃ y thÃ¬ hÃ nh vi giá»‘ng há»‡t báº£n cÅ©: gá»i Ä‘Ãºng má»™t láº§n.
    function isTransientRequestError(error) {
        var detail = String((error && error.message) || "");
        if (detail.indexOf("HTTP ") === 0) {
            var status = parseInt(detail.substring(5), 10) || 0;
            // 408/429/5xx lÃ  lá»—i táº¡m thá»i; cÃ¡c mÃ£ 4xx cÃ²n láº¡i (401/403/404) lÃ 
            // lá»—i tháº­t, gá»i láº¡i cÅ©ng khÃ´ng Ã­ch gÃ¬.
            return status === 408 || status === 429 || status >= 500;
        }
        // "Network error", "Request timeout", lá»—i parse JSON: Ä‘á»u Ä‘Ã¡ng thá»­ láº¡i.
        return true;
    }

    function requestJson(url, timeout, success, failure, retries) {
        var attemptsLeft = (typeof retries === "number" && retries > 0) ? Math.floor(retries) : 0;
        var attemptsTotal = attemptsLeft;

        function run(left) {
            var xhr = new XMLHttpRequest();
            var finished = false;
            var timer = null;

            function finishOk(data) {
                if (finished) return; finished = true;
                if (timer) clearTimeout(timer); success(data);
            }

            function finishFail(error) {
                if (finished) return; finished = true;
                if (timer) clearTimeout(timer);
                error = error || new Error("Network request failed");
                if (left > 0 && isTransientRequestError(error)) {
                    var used = attemptsTotal - left;              // 0, 1, 2 ...
                    var wait = Math.min(400 * Math.pow(2, used), 3200);
                    setTimeout(function () { run(left - 1); }, wait);
                    return;
                }
                failure(error);
            }

            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if (xhr.status < 200 || xhr.status >= 300) { finishFail(new Error("HTTP " + xhr.status)); return; }
                try { finishOk(JSON.parse(xhr.responseText)); } catch (e) { finishFail(e); }
            };

            xhr.onerror = function () { finishFail(new Error("Network error")); };
            xhr.ontimeout = function () { finishFail(new Error("Request timeout")); };

            try {
                xhr.open("GET", url, true); xhr.timeout = timeout || 8000;
                timer = setTimeout(function () { try { xhr.abort(); } catch (e) {} finishFail(new Error("Request timeout")); }, (timeout || 8000) + 500);
                xhr.send();
            } catch (e) { finishFail(e); }
        }

        run(attemptsLeft);
    }

    function ensureWeatherElement() {
        var weather = document.getElementById("weather");
        if (!weather) {
            var datetime = document.querySelector(".datetime");
            if (!datetime) return null;
            
            weather = document.createElement("div");
            weather.id = "weather";
            weather.className = "weather";
            datetime.appendChild(weather);
        }

        weather.setAttribute("aria-label", "Thá»i tiáº¿t hiá»‡n táº¡i táº¡i " + WEATHER_LOCATION_NAME);

        // THAY Äá»”I Cáº¤U TRÃšC á»ž ÄÃ‚Y: Ãp dá»¥ng bá»‘ cá»¥c dá»c (column) cÄƒng pháº£i.
        // Cá»¥m 1 (Icon + Nhiá»‡t Ä‘á»™) xáº¿p ngang hÃ ng
        // Cá»¥m 2 (MÃ´ táº£) náº±m dÆ°á»›i cÃ¹ng.
        if (!document.getElementById("weather-icon") || 
            !document.getElementById("weather-description") || 
            !document.getElementById("weather-temp")) {
            weather.innerHTML =
                '<div style="display: flex; flex-direction: column; align-items: flex-end;">' +
                    '<div style="display: flex; align-items: center; gap: 8px;">' +
                        '<span id="weather-icon" class="weather-icon" aria-hidden="true"></span>' +
                        '<span id="weather-temp" class="weather-temp"></span>' +
                    '</div>' +
                    '<span id="weather-description" class="weather-description" style="margin-top: 4px; text-align: right; display: block; opacity: 0.9;"></span>' +
                '</div>';
        }

        return weather;
    }

    function getWeatherIconMarkup(code, isDay) {
        code = parseInt(code, 10);
        if (code === 0) return isDay ? '<svg viewBox="0 0 64 64" class="weather-svg weather-sun" role="img"><circle cx="32" cy="32" r="13"></circle><g class="sun-rays"><line x1="32" y1="5" x2="32" y2="13"></line><line x1="32" y1="51" x2="32" y2="59"></line><line x1="5" y1="32" x2="13" y2="32"></line><line x1="51" y1="32" x2="59" y2="32"></line><line x1="13" y1="13" x2="19" y2="19"></line><line x1="45" y1="45" x2="51" y2="51"></line><line x1="51" y1="13" x2="45" y2="19"></line><line x1="19" y1="45" x2="13" y2="51"></line></g></svg>' : '<svg viewBox="0 0 64 64" class="weather-svg weather-moon" role="img"><path d="M43 10c-9 3-15 12-15 22 0 12 9 22 21 22 2 0 5 0 7-1-4 6-11 10-19 10-13 0-24-11-24-24S22 15 35 11c3-1 5-1 8-1z"></path></svg>';
        if (code === 1) return isDay ? '<svg viewBox="0 0 64 64" class="weather-svg weather-partly" role="img"><circle class="weather-sun-small" cx="23" cy="23" r="9"></circle><g class="sun-rays-small"><line x1="23" y1="7" x2="23" y2="12"></line><line x1="7" y1="23" x2="12" y2="23"></line><line x1="12" y1="12" x2="16" y2="16"></line><line x1="34" y1="12" x2="30" y2="16"></line></g><path class="cloud-shape" d="M18 46h28c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 10 6z"></path></svg>' : '<svg viewBox="0 0 64 64" class="weather-svg weather-partly weather-night-partly" role="img"><path d="M31 7c-7 3-11 10-11 17 0 9 7 16 16 16 2 0 4 0 6-1-3 5-8 8-14 8-10 0-18-8-18-18 0-9 6-17 15-20 2-1 4-2 6-2z" fill="#fff"></path><path class="cloud-shape" d="M22 52h27c5 0 9-4 9-8s-4-8-9-8c-1-6-6-10-12-10-7 0-12 5-12 12v1c-5 0-9 3-9 7s3 6 6 6z"></path></svg>';
        if (code === 2) return isDay ? '<svg viewBox="0 0 64 64" class="weather-svg weather-cloud weather-cloud-moving" role="img"><circle cx="22" cy="18" r="8" class="weather-sun-small"></circle><path class="cloud-shape" d="M17 47h29c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path></svg>' : '<svg viewBox="0 0 64 64" class="weather-svg weather-cloud weather-cloud-moving weather-night-partly" role="img"><path d="M29 6c-7 3-11 9-11 16 0 9 7 16 16 16 2 0 4 0 6-1-3 5-8 8-14 8-10 0-18-8-18-18 0-9 6-17 15-20 2-1 4-1 6-1z" fill="#fff"></path><path class="cloud-shape" d="M17 49h29c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path></svg>';
        if (code === 3) return '<svg viewBox="0 0 64 64" class="weather-svg weather-cloud weather-cloud-moving" role="img"><path class="cloud-shape cloud-back" d="M11 33h28c5 0 9-3 9-8s-4-8-9-8c-1-6-6-10-12-10-7 0-12 5-12 12v1c-5 0-8 3-8 7s3 6 8 6z"></path><path class="cloud-shape" d="M19 50h29c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path></svg>';
        if ((code >= 51 && code <= 67) || code === 80 || code === 81 || code === 82) return '<svg viewBox="0 0 64 64" class="weather-svg weather-rain" role="img"><path class="cloud-shape" d="M17 37h30c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path><g class="rain-drops"><line x1="19" y1="44" x2="16" y2="53"></line><line x1="32" y1="44" x2="29" y2="53"></line><line x1="45" y1="44" x2="42" y2="53"></line></g></svg>';
        if (code === 95 || code === 96 || code === 99) return '<svg viewBox="0 0 64 64" class="weather-svg weather-storm" role="img"><path class="cloud-shape" d="M14 34h32c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 10 6z"></path><path class="lightning" d="M34 37L25 51h8l-4 10 12-16h-8z"></path></svg>';
        if (code >= 45 && code <= 48) return '<svg viewBox="0 0 64 64" class="weather-svg weather-fog" role="img"><g class="fog-lines"><line x1="12" y1="22" x2="52" y2="22"></line><line x1="7" y1="32" x2="57" y2="32"></line><line x1="13" y1="42" x2="51" y2="42"></line></g></svg>';
        if (code >= 71 && code <= 77 || code === 85 || code === 86) return '<svg viewBox="0 0 64 64" class="weather-svg weather-snow" role="img"><path class="cloud-shape" d="M17 38h30c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path><g class="snow-flakes"><circle cx="20" cy="49" r="2"></circle><circle cx="32" cy="53" r="2"></circle><circle cx="44" cy="49" r="2"></circle></g></svg>';
        return '<svg viewBox="0 0 64 64" class="weather-svg weather-cloud" role="img"><path class="cloud-shape" d="M17 45h30c6 0 10-4 10-9s-4-9-10-9c-1-7-7-12-14-12-8 0-14 6-14 14v1c-6 0-10 4-10 9s4 6 9 6z"></path></svg>';
    }

    function getWeatherDescription(code, isDay) {
        code = parseInt(code, 10);
        if (code === 0) return { text: isDay ? "Trá»i náº¯ng" : "Trá»i quang" };
        if (code === 1) return { text: isDay ? "Ãt mÃ¢y" : "ÄÃªm Ã­t mÃ¢y" };
        if (code === 2) return { text: isDay ? "MÃ¢y ráº£i rÃ¡c" : "ÄÃªm cÃ³ mÃ¢y" };
        if (code === 3) return { text: "Nhiá»u mÃ¢y" };
        if (code === 45 || code === 48) return { text: "SÆ°Æ¡ng mÃ¹" };
        if (code >= 51 && code <= 67) return { text: "MÆ°a" };
        if (code >= 71 && code <= 77) return { text: "Tuyáº¿t" };
        if (code === 80 || code === 81 || code === 82) return { text: "MÆ°a rÃ o" };
        if (code === 85 || code === 86) return { text: "MÆ°a tuyáº¿t" };
        if (code === 95 || code === 96 || code === 99) return { text: "DÃ´ng bÃ£o" };
        return { text: "Thá»i tiáº¿t hiá»‡n táº¡i" };
    }

    function buildWeatherUrl() {
        return WEATHER_API_URL + "?latitude=" + encodeURIComponent(WEATHER_LATITUDE) + "&longitude=" + encodeURIComponent(WEATHER_LONGITUDE) + "&current=temperature_2m,weather_code,is_day&temperature_unit=celsius&timezone=auto";
    }

    function readWeatherCache() {
        var cached = readJson(WEATHER_CACHE_KEY, null);
        if (!cached || !cached.data || typeof cached.savedAt !== "number") return null;
        return cached;
    }

    function saveWeatherCache(data) {
        if (!data || !data.current) return;
        writeJson(WEATHER_CACHE_KEY, { data: data, savedAt: Date.now() });
    }

    function isWeatherCacheFresh(cached) {
        return !!(cached && typeof cached.savedAt === "number" && (Date.now() - cached.savedAt) <= WEATHER_CACHE_TTL);
    }

    function setWeatherState(state, message) {
        var weather = ensureWeatherElement();
        if (!weather) return;

        var icon = document.getElementById("weather-icon");
        var temp = document.getElementById("weather-temp");
        var description = document.getElementById("weather-description");

        weather.className = "weather weather-" + state;

        if (state === "loading") {
            if (icon) icon.innerHTML = '<svg viewBox="0 0 64 64" class="weather-svg weather-loader" aria-hidden="true"><circle cx="32" cy="32" r="18" fill="none"></circle></svg>';
            if (temp) temp.textContent = "";
            if (description) description.textContent = message || "Äang cáº­p nháº­tâ€¦";
            weather.style.display = "flex";
            return;
        }

        if (state === "error") {
            if (icon) icon.innerHTML = getWeatherIconMarkup(3, true);
            if (temp) temp.textContent = "";
            if (description) description.textContent = message || "KhÃ´ng cÃ³ dá»¯ liá»‡u";
            weather.style.display = "flex";
            return;
        }

        weather.style.display = "flex";
    }

    function renderWeather(data, fromCache) {
        if (!data || !data.current) { setWeatherState("error", "KhÃ´ng cÃ³ dá»¯ liá»‡u"); return; }
        var current = data.current;
        var temperature = Number(current.temperature_2m);
        var weatherCode = Number(current.weather_code);
        var isDay = Number(current.is_day) !== 0;

        if (!isFinite(temperature) || !isFinite(weatherCode)) { setWeatherState("error", "KhÃ´ng cÃ³ dá»¯ liá»‡u"); return; }
        var description = getWeatherDescription(weatherCode, isDay);
        var weather = ensureWeatherElement(); if (!weather) return;

        var icon = document.getElementById("weather-icon");
        var temp = document.getElementById("weather-temp");
        var descriptionElement = document.getElementById("weather-description");

        if (icon) icon.innerHTML = getWeatherIconMarkup(weatherCode, isDay);
        if (temp) { temp.textContent = Math.round(temperature) + "Â°C"; temp.title = WEATHER_LOCATION_NAME + (fromCache ? " Â· dá»¯ liá»‡u Ä‘Ã£ lÆ°u" : ""); }
        if (descriptionElement) { descriptionElement.textContent = description.text; descriptionElement.title = WEATHER_LOCATION_NAME + (fromCache ? " Â· dá»¯ liá»‡u Ä‘Ã£ lÆ°u" : ""); }

        weather.className = "weather weather-ready";
        weather.setAttribute("aria-label", "Thá»i tiáº¿t " + Math.round(temperature) + " Ä‘á»™ C - " + description.text + " táº¡i " + WEATHER_LOCATION_NAME);
        weather.style.display = "flex";
    }

    function mapWttrCodeToOpenMeteo(code) {
        code = parseInt(code, 10);
        if (code === 113) return 0;
        if (code === 116) return 2;
        if (code === 119 || code === 122) return 3;
        if (code === 143 || code === 149 || code === 248 || code === 260) return 45;
        if (code === 200 || code === 386 || code === 389) return 95;
        if (code === 176 || code === 263 || code === 266 || code === 293 || code === 296 || code === 299 || code === 302 || code === 305 || code === 308 || code === 353 || code === 356 || code === 359) return 61;
        if (code === 317 || code === 320 || code === 350 || code === 362 || code === 365 || code === 368 || code === 371 || code === 374 || code === 377 || code === 392 || code === 395) return 71;
        return 3;
    }

    function parseWttrClock(value) {
        var match = String(value || "").toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
        if (!match) return -1;
        var hour = parseInt(match[1], 10);
        var minute = parseInt(match[2], 10);
        if (hour === 12) hour = 0;
        if (match[3] === "PM") hour += 12;
        return hour * 60 + minute;
    }

    function getWttrDayState(data, condition) {
        var dayValue = String((condition && condition.isdaytime) || "").toLowerCase();
        if (dayValue === "yes") return true;
        if (dayValue === "no") return false;

        try {
            var astronomy = data && data.weather && data.weather[0] && data.weather[0].astronomy && data.weather[0].astronomy[0];
            var sunrise = parseWttrClock(astronomy && astronomy.sunrise);
            var sunset = parseWttrClock(astronomy && astronomy.sunset);
            var now = new Date();
            var currentMinutes = now.getHours() * 60 + now.getMinutes();
            if (sunrise >= 0 && sunset >= 0) return currentMinutes >= sunrise && currentMinutes < sunset;
        } catch (e) {}

        var currentHour = new Date().getHours();
        return currentHour >= 6 && currentHour < 18;
    }

    function normalizeWttrResponse(data) {
        try {
            var condition = data && data.current_condition && data.current_condition[0];
            if (!condition) return null;
            var temp = Number(condition.temp_C);
            var code = Number(condition.weatherCode);
            if (!isFinite(temp) || !isFinite(code)) return null;
            var isDay = getWttrDayState(data, condition);
            return { current: { temperature_2m: temp, weather_code: mapWttrCodeToOpenMeteo(code), is_day: isDay ? 1 : 0 } };
        } catch (e) { return null; }
    }

    function requestWeatherFallback() {
        requestJson(WEATHER_FALLBACK_URL, 8000, function (data) {
            var normalized = normalizeWttrResponse(data);
            if (normalized) { saveWeatherCache(normalized); renderWeather(normalized, false); }
            else { setWeatherState("error", "KhÃ´ng Ä‘á»c Ä‘Æ°á»£c dá»¯ liá»‡u"); }
            weatherRequestInProgress = false;
        }, function () {
            weatherRequestInProgress = false;
            var cached = readWeatherCache();
            if (cached) renderWeather(cached.data, true);
            else setWeatherState("error", "KhÃ´ng thá»ƒ cáº­p nháº­t");
        });
    }

    function requestWeather() {
        requestJson(buildWeatherUrl(), 8000, function (data) {
            try { saveWeatherCache(data); renderWeather(data, false); weatherRequestInProgress = false; }
            catch (e) { requestWeatherFallback(); }
        }, function () { requestWeatherFallback(); });
    }

    function updateWeather(force) {
        if (weatherRequestInProgress) return;
        var cached = readWeatherCache();
        if (!force && isWeatherCacheFresh(cached)) { renderWeather(cached.data, true); return; }
        weatherRequestInProgress = true;
        setWeatherState("loading", "Äang cáº­p nháº­tâ€¦");
        requestWeather();
    }

    /* =====================================================
       ICON & APP DATA & SORTING
       ===================================================== */
    function createFallbackIcon(name) {
        var canvas = document.createElement("canvas");
        canvas.width = 128; canvas.height = 128;
        var ctx = canvas.getContext("2d"); if (!ctx) return "";
        ctx.fillStyle = "#202020"; ctx.fillRect(0, 0, 128, 128);
        var firstLetter = String(name || "?").replace(/[^a-zA-Z0-9Ã€-á»¹]/g, "").charAt(0).toUpperCase();
        ctx.fillStyle = "#ffffff"; ctx.font = "bold 60px Arial";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(firstLetter || "?", 64, 64);
        return canvas.toDataURL("image/png");
    }

    function normalizeIconPath(path) {
        if (!path) return "";
        if (path.indexOf("://") !== -1 || path.indexOf("data:") === 0) return path;
        if (path.charAt(0) === "/") return "file://" + path;
        return path;
    }

    function getCurrentAppId() {
        try { if (window.tizen && tizen.application && tizen.application.getCurrentApplication) return tizen.application.getCurrentApplication().appInfo.id || ""; } catch (e) {}
        return "";
    }

    function sortInstalledApps() {
        var order = getSavedAppOrder();
        var position = {};
        for (var i = 0; i < order.length; i++) position[order[i]] = i;

        apps.sort(function (a, b) {
            if (isBuiltinMovieApp(a)) return isBuiltinMovieApp(b) ? 0 : -1;
            if (isBuiltinMovieApp(b)) return 1;
            var aHas = Object.prototype.hasOwnProperty.call(position, a.id);
            var bHas = Object.prototype.hasOwnProperty.call(position, b.id);
            if (aHas && bHas) return position[a.id] - position[b.id];
            if (aHas) return -1;
            if (bHas) return 1;
            return 0;
        });

        var permanentFavorites = [], favorites = [], nonFavorites = [];
        for (var j = 0; j < apps.length; j++) {
            if (isBuiltinMovieApp(apps[j])) permanentFavorites.push(apps[j]);
            else if (isFavorite(apps[j].id)) favorites.push(apps[j]);
            else nonFavorites.push(apps[j]);
        }
        apps = permanentFavorites.concat(favorites, nonFavorites);
    }

    function buildVisibleApps() {
        var currentAppId = getCurrentAppId();
        var hidden = getHiddenApps();
        var visible = [createBuiltinMovieApp(), createBuiltinJvhdApp()];
        for (var i = 0; i < installedApps.length; i++) {
            var info = installedApps[i];
            if (!info || !info.id || isBuiltinMovieAppId(info.id) || isBuiltinJvhdAppId(info.id) || (currentAppId && info.id === currentAppId) || hidden.indexOf(info.id) !== -1) continue;
            visible.push({ name: info.name || "App", id: info.id || "", iconPath: info.iconPath || "", categories: info.categories || [] });
        }
        apps = visible;
        syncAutoFavoritesFromInstalledApps();
        sortInstalledApps();
    }

    function loadTestApps() {
        installedApps = [
            { name: "YouTube", id: "111299001912", iconPath: "", categories: ["http://tizen.org/category/downloaded"] },
            { name: "Netflix", id: "11101200001", iconPath: "", categories: [] },
            { name: "Spotify", id: "spotify.app", iconPath: "", categories: ["http://tizen.org/category/store"] },
            { name: "System Settings", id: "org.tizen.settings", iconPath: ["http://tizen.org/category/system"] }
        ];
        buildVisibleApps();
    }

    function loadInstalledApps(callback) {
        if (TEST_MODE) { loadTestApps(); if (callback) callback(true); return; }
        if (!tizen.application || !tizen.application.getAppsInfo) { installedApps = []; apps = [createBuiltinMovieApp()]; if (callback) callback(false); return; }
        try {
            tizen.application.getAppsInfo(function (list) {
                installedApps = list || []; pruneStorageAgainstInstalledApps(); buildVisibleApps();
                if (callback) callback(true);
            }, function () { putBuiltinMovieFirst(); if (callback) callback(false); });
        } catch (e) { putBuiltinMovieFirst(); if (callback) callback(false); }
    }

    /* =====================================================
       WALLPAPER ROTATION WITH FADE EFFECT
       ===================================================== */
    function initBackgroundLayers() {
        var bgElem = document.getElementById("bg"); if (!bgElem) return;
        bgElem.innerHTML = '<div class="bg-layer active" style="background-image: url(\'' + backgrounds[0] + '\');"></div><div class="bg-layer" style="background-image: url(\'' + backgrounds[1] + '\');"></div>';
        activeBgLayer = 0; backgroundIndex = 0;
    }

    function rotateBackground() {
        var bgElem = document.getElementById("bg"); if (!bgElem) return;
        var layers = bgElem.querySelectorAll(".bg-layer"); if (layers.length < 2) return;
        backgroundIndex = (backgroundIndex + 1) % backgrounds.length;
        var nextImgUrl = 'url("' + backgrounds[backgroundIndex] + '")';
        var inactiveLayer = layers[1 - activeBgLayer];
        var activeLayer = layers[activeBgLayer];
        inactiveLayer.style.backgroundImage = nextImgUrl; inactiveLayer.classList.add("active");
        activeLayer.classList.remove("active"); activeBgLayer = 1 - activeBgLayer;
    }

    function startWallpaperRotation() {
        if (wallpaperTimer) { clearInterval(wallpaperTimer); wallpaperTimer = null; }
        wallpaperTimer = setInterval(rotateBackground, 15000);
    }

    /* =====================================================
       UI - APP LIST
       ===================================================== */
    function scrollToSelected() {
        if (!appsContainer || !buttons[index]) return;
        var containerRect = appsContainer.getBoundingClientRect();
        var buttonRect = buttons[index].getBoundingClientRect();
        if (buttonRect.left < containerRect.left) appsContainer.scrollLeft -= (containerRect.left - buttonRect.left) + 20;
        else if (buttonRect.right > containerRect.right) appsContainer.scrollLeft += (buttonRect.right - containerRect.right) + 20;
    }

    function focusApp() {
        if (apps.length === 0) { index = 0; return; }
        if (index < 0) index = 0; if (index >= apps.length) index = apps.length - 1;
        for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle("focus", i === index);
        if (buttons[index]) { try { buttons[index].focus(); } catch (e) {} scrollToSelected(); }
    }

    function updateSelectedVisuals() {
        for (var i = 0; i < buttons.length; i++) {
            var id = apps[i] && apps[i].id, selected = !!(id && selectedAppIds[id]);
            buttons[i].classList.toggle("selected", selected);
            var mark = buttons[i].querySelector(".multi-check");
            if (mark) mark.textContent = selected ? "âœ“" : "";
        }
    }

    function createApps() {
        if (!appsContainer) return; appsContainer.innerHTML = ""; buttons = [];
        for (var i = 0; i < apps.length; i++) {
            (function (buttonIndex) {
                var item = apps[buttonIndex];
                var button = document.createElement("button"); button.className = "app";
                if (isBuiltinMovieApp(item)) button.classList.add("builtin-movie");
                var fav = isFavorite(item.id); if (fav) button.classList.add("favorite");

                var icon = document.createElement("img"); icon.className = "app-icon"; icon.alt = item.name;
                var fallback = isBuiltinMovieApp(item) ? "" : createFallbackIcon(item.name);
                if (fallback) icon.setAttribute("data-fallback-src", fallback);
                icon.src = item.iconPath ? normalizeIconPath(item.iconPath) : fallback;
                icon.onerror = function () {
                    if (isBuiltinMovieApp(item)) {
                        this.style.visibility = "hidden";
                        showToast("KhÃ´ng tÃ¬m tháº¥y icon Phim.png");
                        return;
                    }
                    if (this.getAttribute("data-fallback") === "1") return;
                    this.setAttribute("data-fallback", "1"); this.src = this.getAttribute("data-fallback-src") || fallback;
                };

                var name = document.createElement("b"); name.textContent = item.name;
                var check = document.createElement("span"); check.className = "multi-check";
                var favBadge = document.createElement("span"); favBadge.className = "favorite-badge"; favBadge.textContent = "â¤ï¸";
                if (!fav) favBadge.style.display = "none";

                button.appendChild(icon); button.appendChild(name);
                button.appendChild(check); button.appendChild(favBadge);
                appsContainer.appendChild(button); buttons.push(button);

                button.addEventListener("click", function (e) {
                    e.preventDefault(); if (isMovingApp || actionMenuOpen) return;
                    index = buttonIndex; focusApp();
                    if (isMultiSelectMode) toggleSelectedCurrentApp(); else launch();
                });
            })(i);
        }
        updateSelectedVisuals(); focusApp();
        if (isMovingApp && buttons[index]) buttons[index].classList.add("moving");
    }

    /* =====================================================
       MODES & ACTIONS
       ===================================================== */
    function enterMoveMode() { closeActionMenu(); dropMultiSelectMode(); isMovingApp = true; if (appsContainer) appsContainer.classList.add("move-mode"); createApps(); if (buttons[index]) buttons[index].classList.add("moving"); }
    function dropMoveMode() { if (!isMovingApp) return; isMovingApp = false; if (appsContainer) appsContainer.classList.remove("move-mode"); if (buttons[index]) buttons[index].classList.remove("moving"); saveAppOrder(); suppressNextOkUp = true; focusApp(); }
    function enterMultiSelectMode() { closeActionMenu(); isMovingApp = false; isMultiSelectMode = true; selectedAppIds = {}; if (appsContainer) appsContainer.classList.add("multi-select-mode"); if (apps[index] && apps[index].id && !isBuiltinMovieApp(apps[index])) selectedAppIds[apps[index].id] = true; createApps(); updateSelectedVisuals(); showMultiSelectBar(); }
    function dropMultiSelectMode() { isMultiSelectMode = false; if (appsContainer) appsContainer.classList.remove("multi-select-mode"); closeMultiSelectBar(); }
    function toggleSelectedCurrentApp() { if (!isMultiSelectMode || !apps[index] || isBuiltinMovieApp(apps[index])) return; var id = apps[index].id; if (selectedAppIds[id]) delete selectedAppIds[id]; else selectedAppIds[id] = true; updateSelectedVisuals(); }
    function deleteSelectedApps() {
        var ids = Object.keys(selectedAppIds).filter(function(id) { return selectedAppIds[id] && !isBuiltinMovieAppId(id); });
        if (ids.length === 0) { showToast("ChÆ°a chá»n á»©ng dá»¥ng nÃ o"); return; }
        addToHidden(ids);
        var nextApps = []; for (var i = 0; i < apps.length; i++) { if (ids.indexOf(apps[i].id) === -1) nextApps.push(apps[i]); }
        apps = nextApps; saveAppOrder(); selectedAppIds = {}; dropMultiSelectMode(); closeActionMenu();
        if (index >= apps.length) index = Math.max(0, apps.length - 1); createApps(); focusApp();
    }

    /* =====================================================
       ACTION MENU
       ===================================================== */
    function ensureActionMenu() {
        var menu = document.getElementById("bintv-app-menu"); if (menu) return menu;
        menu = document.createElement("div"); menu.id = "bintv-app-menu"; document.body.appendChild(menu); return menu;
    }

    function showActionMenu() {
        var menu = ensureActionMenu(); menu.innerHTML = "";
        var currentItem = apps[index];
        var currentIsMovie = isBuiltinMovieApp(currentItem);
        var favLabel = currentIsMovie ? "Favorite cá»‘ Ä‘á»‹nh" : ((currentItem && isFavorite(currentItem.id)) ? "Bá» Favorite" : "Favorite");
        var favoriteAction = currentIsMovie ? handlePermanentFavoriteAction : handleToggleFavoriteAction;
        var currentSortMode = readJson(SORT_MODE_KEY, "name");
        var sortLabel = currentSortMode === "name" ? "Sáº¯p xáº¿p theo tÃªn" : "Sáº¯p xáº¿p theo Ä‘á»‹nh dáº¡ng";
        var sortAction = currentSortMode === "name" ? handleAutoSortByName : handleAutoSortByFormat;
        var items = [
            { label: "Di chuyá»ƒn", action: enterMoveMode }, { label: "Chá»n nhiá»u", action: enterMultiSelectMode },
            { label: favLabel, action: favoriteAction }, { label: "XÃ³a", action: deleteCurrentApp },
            { label: "Update list", action: updateList }, { label: sortLabel, action: sortAction },
            { label: "Há»§y", action: closeActionMenu }
        ];

        for (var i = 0; i < items.length; i++) {
            (function (item) {
                var row = document.createElement("div"); row.className = "bintv-menu-item"; row.textContent = item.label;
                row.addEventListener("click", function () { item.action(); }); menu.appendChild(row);
            })(items[i]);
        }
        actionMenuOpen = true; menu.setAttribute("data-menu-index", "0"); updateMenuFocus(); positionActionMenu();
    }

    function handlePermanentFavoriteAction() {
        closeActionMenu();
        showToast("Phim luÃ´n lÃ  Favorite");
        focusApp();
    }

    function handleToggleFavoriteAction() {
        var item = apps[index]; if (!item || !item.id || isBuiltinMovieApp(item)) return;
        toggleFavorite(item.id); var currentAppId = item.id; sortInstalledApps();
        var newIndex = 0; for (var i = 0; i < apps.length; i++) { if (apps[i].id === currentAppId) { newIndex = i; break; } }
        index = newIndex; saveAppOrder(); closeActionMenu(); createApps(); focusApp();
        showToast(isFavorite(currentAppId) ? "ÄÃ£ thÃªm vÃ o Favorite â¤ï¸" : "ÄÃ£ gá»¡ khá»i Favorite");
    }

    function handleAutoSortByName() {
        var currentAppId = apps[index] && apps[index].id ? apps[index].id : null;
        var favorites = [], nonFavorites = [];
        for (var i = 0; i < apps.length; i++) { if (isFavorite(apps[i].id)) favorites.push(apps[i]); else nonFavorites.push(apps[i]); }
        nonFavorites.sort(function(a, b) {
            var nameA = String(a.name || "").toLowerCase(), nameB = String(b.name || "").toLowerCase();
            if (typeof nameA.localeCompare === 'function') return nameA.localeCompare(nameB);
            return nameA < nameB ? -1 : (nameA > nameB ? 1 : 0);
        });
        apps = favorites.concat(nonFavorites); putBuiltinMovieFirst(); saveAppOrder(); writeJson(SORT_MODE_KEY, "format");
        if (currentAppId) { for (var j = 0; j < apps.length; j++) { if (apps[j].id === currentAppId) { index = j; break; } } } else { index = 0; }
        closeActionMenu(); createApps(); focusApp(); showToast("ÄÃ£ sáº¯p xáº¿p á»©ng dá»¥ng theo tÃªn");
    }

    function isVerifiedAppStoreApp(appId) {
        var info = null;
        for (var i = 0; i < installedApps.length; i++) { if (installedApps[i].id === appId) { info = installedApps[i]; break; } }
        if (!info || !info.categories || !Array.isArray(info.categories)) return false;
        for (var k = 0; k < info.categories.length; k++) {
            var cat = String(info.categories[k]).toLowerCase();
            if (cat.indexOf("downloaded") !== -1 || cat.indexOf("store") !== -1) return true;
        }
        return false;
    }

    function handleAutoSortByFormat() {
        var currentAppId = apps[index] && apps[index].id ? apps[index].id : null;
        var favorites = [], appStoreApps = [], otherApps = [];
        for (var i = 0; i < apps.length; i++) {
            if (isFavorite(apps[i].id)) favorites.push(apps[i]);
            else if (isVerifiedAppStoreApp(apps[i].id)) appStoreApps.push(apps[i]);
            else otherApps.push(apps[i]);
        }
        apps = favorites.concat(appStoreApps, otherApps); putBuiltinMovieFirst(); saveAppOrder(); writeJson(SORT_MODE_KEY, "name");
        if (currentAppId) { for (var j = 0; j < apps.length; j++) { if (apps[j].id === currentAppId) { index = j; break; } } } else { index = 0; }
        closeActionMenu(); createApps(); focusApp(); showToast("ÄÃ£ sáº¯p xáº¿p theo Ä‘á»‹nh dáº¡ng");
    }

    function positionActionMenu() {
        var menu = document.getElementById("bintv-app-menu"); var button = buttons[index]; if (!menu || !button) return;
        var rect = button.getBoundingClientRect();
        var left = rect.left, top = rect.top - menu.offsetHeight - 12;
        if (top < 20) top = rect.bottom + 12;
        if (left + menu.offsetWidth > window.innerWidth - 20) left = window.innerWidth - menu.offsetWidth - 20;
        if (left < 20) left = 20;
        menu.style.left = Math.round(left) + "px"; menu.style.top = Math.round(top) + "px";
    }

    function updateMenuFocus() {
        var menu = document.getElementById("bintv-app-menu"); if (!menu) return;
        var rows = menu.querySelectorAll(".bintv-menu-item");
        var selected = parseInt(menu.getAttribute("data-menu-index") || "0", 10);
        if (selected < 0) selected = rows.length - 1; if (selected >= rows.length) selected = 0;
        menu.setAttribute("data-menu-index", String(selected));
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("focus", i === selected);
    }

    function activateMenuItem() {
        var menu = document.getElementById("bintv-app-menu"); if (!menu) return;
        var rows = menu.querySelectorAll(".bintv-menu-item");
        var selected = parseInt(menu.getAttribute("data-menu-index") || "0", 10);
        if (rows[selected]) rows[selected].click();
    }

    function closeActionMenu() {
        var menu = document.getElementById("bintv-app-menu");
        if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
        actionMenuOpen = false;
    }

    function deleteCurrentApp() {
        var item = apps[index]; if (!item || !item.id) return;
        if (isBuiltinMovieApp(item)) { closeActionMenu(); showToast("KhÃ´ng thá»ƒ xÃ³a á»©ng dá»¥ng Phim"); focusApp(); return; }
        addToHidden([item.id]); apps.splice(index, 1); saveAppOrder();
        closeActionMenu(); if (index >= apps.length) index = Math.max(0, apps.length - 1);
        createApps(); focusApp();
    }

    function updateList() {
        closeActionMenu(); dropMultiSelectMode(); isMovingApp = false; selectedAppIds = {};
        loadInstalledApps(function (ok) {
            if (!ok) { showToast("KhÃ´ng thá»ƒ cáº­p nháº­t danh sÃ¡ch"); return; }
            if (index >= apps.length) index = Math.max(0, apps.length - 1);
            createApps(); focusApp(); showToast("ÄÃ£ quÃ©t vÃ  Ä‘á»“ng bá»™ láº¡i danh sÃ¡ch tá»« TV");
        });
    }

    function showMultiSelectBar() {
        var bar = document.getElementById("bintv-multi-bar");
        if (!bar) { bar = document.createElement("div"); bar.id = "bintv-multi-bar"; document.body.appendChild(bar); }
        bar.innerHTML = '<span class="multi-title">ÄÃ£ chá»n: 0</span><span class="multi-help">OK: Chá»n/Bá» chá»n</span><button class="multi-action" data-action="delete">XÃ³a Ä‘Ã£ chá»n</button><button class="multi-action" data-action="cancel">Há»§y</button>';
        var controls = bar.querySelectorAll(".multi-action");
        for (var i = 0; i < controls.length; i++) {
            controls[i].addEventListener("click", function () {
                if (this.getAttribute("data-action") === "delete") deleteSelectedApps();
                else { selectedAppIds = {}; dropMultiSelectMode(); createApps(); focusApp(); }
            });
        }
        updateMultiSelectBar();
    }

    function updateMultiSelectBar() {
        var bar = document.getElementById("bintv-multi-bar"); if (!bar) return;
        var count = Object.keys(selectedAppIds).filter(function(id) { return selectedAppIds[id]; }).length;
        var title = bar.querySelector(".multi-title"); if (title) title.textContent = "ÄÃ£ chá»n: " + count;
    }

    function closeMultiSelectBar() { var bar = document.getElementById("bintv-multi-bar"); if (bar && bar.parentNode) bar.parentNode.removeChild(bar); }

    function showMultiSelectMenu() {
        var menu = ensureActionMenu(); menu.innerHTML = "";
        var items = [
            { label: "XÃ³a Ä‘Ã£ chá»n", action: deleteSelectedApps },
            { label: "Há»§y", action: function() { selectedAppIds = {}; dropMultiSelectMode(); createApps(); focusApp(); closeActionMenu(); } }
        ];
        for (var i = 0; i < items.length; i++) {
            (function (item) {
                var row = document.createElement("div"); row.className = "bintv-menu-item"; row.textContent = item.label;
                row.addEventListener("click", function () { item.action(); }); menu.appendChild(row);
            })(items[i]);
        }
        actionMenuOpen = true; menu.setAttribute("data-menu-index", "0"); updateMenuFocus(); positionActionMenu();
    }

    function showToast(message) {
        var toast = document.getElementById("bintv-toast");
        if (!toast) { toast = document.createElement("div"); toast.id = "bintv-toast"; document.body.appendChild(toast); }
        toast.textContent = message; toast.classList.add("show");
        if (toast._timer) clearTimeout(toast._timer);
        toast._timer = setTimeout(function () { toast.classList.remove("show"); }, 3500);
    }

    /* =====================================================
       EXIT / KILL PROCESSES
       ===================================================== */
    function trackLaunchedApp(appId) {
        if (!appId || appId === getCurrentAppId()) return;
        if (launchedAppIds.indexOf(appId) === -1) launchedAppIds.push(appId);
    }

    function clearSessionReferences() {
        if (okPressTimer) { clearTimeout(okPressTimer); okPressTimer = null; }
        okKeyDown = false; longPressTriggered = false; suppressNextOkUp = false; selectedAppIds = {};
        if (movieBrowserOpen || moviePlayerOpen) closeMovieBrowser();
        closeActionMenu(); closeExitModal();
        if (wallpaperTimer) { clearInterval(wallpaperTimer); wallpaperTimer = null; wallpaperWasPausedForHidden = true; }
    }

    function resumeSessionResources() {
        if (wallpaperWasPausedForHidden && !wallpaperTimer) { startWallpaperRotation(); wallpaperWasPausedForHidden = false; }
        if (!cleanupInProgress) updateWeather(true);
        focusApp();
    }

    function killLaunchedApps(done) {
        var pendingIds = [];
        var finished = false;
        var operationTimer = null;

        function finishKillLaunchedApps() {
            if (finished) return;
            finished = true;
            if (operationTimer) { clearTimeout(operationTimer); operationTimer = null; }
            launchedAppIds = [];
            if (done) done();
        }

        for (var i = 0; i < launchedAppIds.length; i++) {
            if (launchedAppIds[i] && launchedAppIds[i] !== getCurrentAppId()) {
                if (pendingIds.indexOf(launchedAppIds[i]) === -1) pendingIds.push(launchedAppIds[i]);
            }
        }
        if (pendingIds.length === 0 || TEST_MODE || !tizen.application || !tizen.application.getAppsContext || !tizen.application.kill) { finishKillLaunchedApps(); return; }

        operationTimer = setTimeout(finishKillLaunchedApps, 4500);
        try {
            tizen.application.getAppsContext(function (contexts) {
                if (finished) return;
                var contextIds = [];
                for (var i = 0; i < contexts.length; i++) {
                    var ctx = contexts[i]; if (!ctx || !ctx.appId || !ctx.id || pendingIds.indexOf(ctx.appId) === -1 || ctx.appId === getCurrentAppId()) continue;
                    if (contextIds.indexOf(ctx.id) === -1) contextIds.push(ctx.id);
                }
                function killNext(pos) {
                    if (finished) return;
                    if (pos >= contextIds.length) { finishKillLaunchedApps(); return; }
                    var killFinished = false;
                    var killTimer = setTimeout(continueKill, 1000);
                    function continueKill() {
                        if (killFinished || finished) return;
                        killFinished = true;
                        if (killTimer) { clearTimeout(killTimer); killTimer = null; }
                        killNext(pos + 1);
                    }
                    try { tizen.application.kill(contextIds[pos], continueKill, continueKill); } catch (e) { continueKill(); }
                }
                killNext(0);
            }, finishKillLaunchedApps);
        } catch (e) { finishKillLaunchedApps(); }
    }

    function stopCleanupResources() {
        cancelLongPressTimer();
        if (wallpaperTimer) { clearInterval(wallpaperTimer); wallpaperTimer = null; }
        wallpaperWasPausedForHidden = false;
        if (dateTimeTimer) { clearInterval(dateTimeTimer); dateTimeTimer = null; }
        if (weatherTimer) { clearInterval(weatherTimer); weatherTimer = null; }
        var toast = document.getElementById("bintv-toast");
        if (toast && toast._timer) { clearTimeout(toast._timer); toast._timer = null; }
        try { if (window.performance && window.performance.clearResourceTimings) window.performance.clearResourceTimings(); } catch (e) {}
    }

    function clearBinTVManagedCache(done) {
        var finished = false;
        var remaining = 2;
        var cleanupTimer = setTimeout(finishCleanup, 2500);

        function finishCleanup() {
            if (finished) return;
            finished = true;
            if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = null; }
            if (done) done();
        }

        function finishPart() {
            if (finished) return;
            remaining--;
            if (remaining <= 0) finishCleanup();
        }

        try { if (window.sessionStorage) window.sessionStorage.clear(); } catch (e) {}
        try { localStorage.removeItem(WEATHER_CACHE_KEY); } catch (e) {}

        (function clearWebViewCookies() {
            var partFinished = false;
            function partDone() { if (partFinished) return; partFinished = true; finishPart(); }
            try {
                if (window.tizen && tizen.websetting && tizen.websetting.removeAllCookies) {
                    tizen.websetting.removeAllCookies(partDone, partDone);
                } else {
                    partDone();
                }
            } catch (e) { partDone(); }
        })();

        (function clearOriginCacheStorage() {
            var partFinished = false;
            function partDone() { if (partFinished) return; partFinished = true; finishPart(); }
            try {
                if (!window.caches || typeof window.caches.keys !== "function" || typeof window.caches.delete !== "function") { partDone(); return; }
                var keysRequest = window.caches.keys();
                if (!keysRequest || typeof keysRequest.then !== "function") { partDone(); return; }
                keysRequest.then(function (cacheNames) {
                    cacheNames = cacheNames || [];
                    if (cacheNames.length === 0) { partDone(); return; }
                    var pending = cacheNames.length;
                    function cacheDone() { pending--; if (pending <= 0) partDone(); }
                    for (var i = 0; i < cacheNames.length; i++) {
                        try {
                            var deleteRequest = window.caches.delete(cacheNames[i]);
                            if (deleteRequest && typeof deleteRequest.then === "function") deleteRequest.then(cacheDone, cacheDone);
                            else cacheDone();
                        } catch (e) { cacheDone(); }
                    }
                }, partDone);
            } catch (e) { partDone(); }
        })();
    }

    function closeBinTVApplication() {
        var exitRequested = false;
        try {
            if (window.tizen && tizen.application) {
                exitRequested = true;
                tizen.application.getCurrentApplication().exit();
            }
        } catch (e) { exitRequested = false; }

        if (!exitRequested) {
            cleanupInProgress = false;
            return;
        }

        if (exitRequestFallbackTimer) clearTimeout(exitRequestFallbackTimer);
        exitRequestFallbackTimer = setTimeout(function () {
            exitRequestFallbackTimer = null;
            cleanupInProgress = false;
        }, 1500);
    }

    function scanAndExitBinTV() {
        if (cleanupInProgress) return;
        cleanupInProgress = true;
        closeActionMenu(); closeExitModal(); clearSessionReferences(); stopCleanupResources();
        clearBinTVManagedCache(function () {
            killLaunchedApps(function () { closeBinTVApplication(); });
        });
    }

    function exitBinTV() {
        if (cleanupInProgress) return;
        cleanupInProgress = true;
        closeExitModal(); cancelLongPressTimer();
        closeBinTVApplication();
    }

    function ensureExitModal() {
        var modal = document.getElementById("bintv-exit-modal");
        if (modal) return modal;
        modal = document.createElement("div"); modal.id = "bintv-exit-modal";
        // [JVHD-VIP2 2026-09] Báº£n Ä‘á»™c láº­p dÃ¹ng tÃªn JVHD trÃªn há»™p
        // thoáº¡i thoÃ¡t (báº£n BinTV gá»‘c giá»¯ nguyÃªn chá»¯ BinTV nhÆ° cÅ©).
        // [JVHD-VIP2 2026-09] Báº£n Ä‘á»™c láº­p Ä‘Ã£ Ä‘á»•i tÃªn á»©ng dá»¥ng thÃ nh "JVHD Vip2"
        // (khá»›p @string/app_name), nÃªn há»™p thoáº¡i thoÃ¡t dÃ¹ng Ä‘Ãºng tÃªn má»›i.
        var exitBrand = JVHD_STANDALONE ? "JVHD Vip2" : "JVHD";
        modal.innerHTML = '<div class="bintv-exit-backdrop"></div><div class="bintv-exit-dialog" role="dialog" aria-modal="true"><div class="bintv-exit-title">ThoÃ¡t ' + exitBrand + '?</div><div class="bintv-exit-message">QuÃ©t dá»n ' + exitBrand + ' vÃ  Ä‘Ã³ng cÃ¡c á»©ng dá»¥ng Ä‘Ã£ má»Ÿ, hoáº·c chá»‰ thoÃ¡t ' + exitBrand + '.</div><div class="bintv-exit-actions"><button type="button" class="bintv-exit-button" data-exit-action="scan">QuÃ©t</button><button type="button" class="bintv-exit-button" data-exit-action="exit">ThoÃ¡t</button><button type="button" class="bintv-exit-button" data-exit-action="cancel">Há»§y</button></div></div>';
        document.body.appendChild(modal);
        var controls = modal.querySelectorAll(".bintv-exit-button");
        for (var i = 0; i < controls.length; i++) {
            controls[i].addEventListener("click", function () {
                var action = this.getAttribute("data-exit-action");
                if (action === "scan") scanAndExitBinTV();
                else if (action === "exit") exitBinTV();
                else closeExitModal();
            });
        }
        return modal;
    }

    function updateExitModalFocus() {
        var modal = document.getElementById("bintv-exit-modal"); if (!modal) return;
        var buttonsModal = modal.querySelectorAll(".bintv-exit-button");
        var selected = parseInt(modal.getAttribute("data-focus-index") || "0", 10);
        if (selected < 0) selected = buttonsModal.length - 1; if (selected >= buttonsModal.length) selected = 0;
        modal.setAttribute("data-focus-index", String(selected));
        for (var i = 0; i < buttonsModal.length; i++) buttonsModal[i].classList.toggle("focus", i === selected);
        if (buttonsModal[selected]) try { buttonsModal[selected].focus(); } catch (e) {}
    }

    function showExitModal() {
        if (exitModalOpen || cleanupInProgress) return; closeActionMenu();
        if (isMultiSelectMode) { selectedAppIds = {}; dropMultiSelectMode(); }
        if (isMovingApp) { isMovingApp = false; if (appsContainer) appsContainer.classList.remove("move-mode"); }
        exitModalReturnIndex = index;
        var modal = ensureExitModal(); exitModalOpen = true; exitModalOkDown = false;
        modal.setAttribute("data-focus-index", "0"); modal.classList.add("show"); updateExitModalFocus();
    }

    function closeExitModal() {
        var modal = document.getElementById("bintv-exit-modal");
        var wasOpen = exitModalOpen;
        exitModalOpen = false; exitModalOkDown = false;
        if (modal) modal.classList.remove("show");
        if (wasOpen && !cleanupInProgress && apps.length > 0) {
            index = exitModalReturnIndex;
            if (index < 0) index = 0;
            if (index >= apps.length) index = apps.length - 1;
        }
        focusApp();
        // [JVHD-VIP2 2026-09] Báº£n Ä‘á»™c láº­p: "Há»§y" thoÃ¡t dialog nhÆ°ng
        // khÃ´ng cÃ³ launcher Ä‘á»ƒ quay vá» -> má»Ÿ láº¡i cá»•ng PIN JVHD (khÃ´ng deadlock).
        if (JVHD_STANDALONE && wasOpen && !jvhdScreenOpen && !jvhdPinOpen && !moviePlayerOpen && !jvhdPlayerSession) setTimeout(launchBuiltinJvhd, 0);
    }

    function handleBackKey() {
        if (jvhdUserGateOpen) return true; // [BinTV USER-AUTH] Back khong bo qua xac thuc username
        if (jvhdPinOpen) { cancelJvhdPinGate(false); if (JVHD_STANDALONE) showExitModal(); return true; }
        if (jvhdResolveInProgress) { cancelJvhdResolution(true); return true; }
        if (jvhdScreenOpen) { closeJvhdScreen(); if (JVHD_STANDALONE) showExitModal(); return true; }
        if (exitModalOpen) { closeExitModal(); return true; }
        if (actionMenuOpen) { closeActionMenu(); return true; }
        if (isMultiSelectMode) { selectedAppIds = {}; dropMultiSelectMode(); createApps(); focusApp(); return true; }
        if (isMovingApp) { isMovingApp = false; if (appsContainer) appsContainer.classList.remove("move-mode"); createApps(); focusApp(); return true; }
        showExitModal(); return true;
    }

    function getRemoteKeyCode(e) {
        if (!e) return 0;
        return e.keyCode || e.which || 0;
    }

    function getRemoteKeyName(e) {
        if (!e) return "";
        return String(e.key || e.keyName || "").toLowerCase();
    }

    function isRemoteBackEvent(e) {
        var keyCode = getRemoteKeyCode(e);
        var keyName = getRemoteKeyName(e);
        return keyCode === 10009 || keyCode === 27 || keyCode === 8 ||
            keyName === "escape" || keyName === "back" || keyName === "browserback" ||
            keyName === "goback" || keyName === "xf86back";
    }

    function isRemoteExitEvent(e) {
        var keyCode = getRemoteKeyCode(e);
        var keyName = getRemoteKeyName(e);
        return keyCode === 10182 || keyName === "exit" || keyName === "xf86exit";
    }

    function preventRemoteDefault(e) {
        try { if (e && e.preventDefault) e.preventDefault(); } catch (error) {}
        try { if (e && e.stopPropagation) e.stopPropagation(); } catch (error) {}
    }

    function handleRemoteBackOrExit(e) {
        if (!isRemoteBackEvent(e) && !isRemoteExitEvent(e)) return;

        var now = Date.now();
        if ((e && e.__bintvBackHandled) || now - lastBackSignalAt < 300) {
            preventRemoteDefault(e);
            return;
        }
        try { if (e) e.__bintvBackHandled = true; } catch (markError) {}
        lastBackSignalAt = now;

        if (handleMovieBackAction()) {
            preventRemoteDefault(e);
            return;
        }

        if (!cleanupInProgress) handleBackKey();
        preventRemoteDefault(e);
    }

    function registerRemoteExitKey() {
        try {
            if (window.tizen && tizen.tvinputdevice && tizen.tvinputdevice.registerKey) {
                tizen.tvinputdevice.registerKey("Exit");
                try { tizen.tvinputdevice.registerKey("MediaRewind"); } catch (rewindError) {}
                try { tizen.tvinputdevice.registerKey("MediaFastForward"); } catch (forwardError) {}
            }
        } catch (e) {}
    }

    function getMovieRequestErrorMessage(prefix, error) {
        var detail = String((error && error.message) || "");
        var errorName = String((error && error.name) || "");
        if (detail.toLowerCase().indexOf("timeout") !== -1) return prefix + ": yÃªu cáº§u quÃ¡ thá»i gian";
        if (detail.indexOf("HTTP ") === 0) return prefix + ": lá»—i " + detail;
        if (errorName === "SyntaxError" || detail.toLowerCase().indexOf("json") !== -1) return prefix + ": JSON khÃ´ng há»£p lá»‡";
        return prefix + ": khÃ´ng thá»ƒ káº¿t ná»‘i";
    }

    function extractMovieTargetUrl(data) {
        var payload = data;
        if (data && data.record && typeof data.record === "object") payload = data.record;
        if (!payload || typeof payload.target_url !== "string") return "";
        return payload.target_url.replace(/^\s+|\s+$/g, "");
    }

    function isValidMovieTargetUrl(url) {
        if (!url) return false;
        try {
            var link = document.createElement("a");
            link.href = url;
            return (link.protocol === "http:" || link.protocol === "https:") && !!link.hostname;
        } catch (e) { return false; }
    }

    function normalizeMovieManifestUrl(url) {
        var normalized = String(url || "").replace(/^\s+|\s+$/g, "");
        return normalized.replace(/\/+$/, "");
    }

    function getMovieBaseUrl(manifestUrl) {
        return String(manifestUrl || "").replace(/\/manifest\.json$/i, "");
    }

    function applyVietnameseMovieImeHints(input) {
        try { document.documentElement.setAttribute("lang", "vi-VN"); } catch (rootLanguageError) {}
        try { if (document.body) document.body.setAttribute("lang", "vi-VN"); } catch (bodyLanguageError) {}
        if (!input) return;
        try {
            input.setAttribute("lang", "vi-VN");
            input.setAttribute("xml:lang", "vi-VN");
            input.setAttribute("inputmode", "text");
            input.setAttribute("enterkeyhint", "search");
            input.setAttribute("spellcheck", "true");
            input.setAttribute("aria-label", "TÃªn phim cáº§n tÃ¬m báº±ng tiáº¿ng Viá»‡t");
        } catch (inputLanguageError) {}
    }

    function refreshVietnameseMovieImeLanguage(input) {
        applyVietnameseMovieImeHints(input);
        if (!input) return;
        setTimeout(function () {
            if (!movieSearchOpen || document.activeElement !== input) return;
            try {
                input.setAttribute("lang", "vi");
                input.setAttribute("xml:lang", "vi");
                setTimeout(function () {
                    if (!movieSearchOpen || document.activeElement !== input) return;
                    applyVietnameseMovieImeHints(input);
                }, 0);
            } catch (imeLanguageRefreshError) {}
        }, 120);
    }

    // [BinTV TOUCH 2026-08] Äiá»u khiá»ƒn báº±ng cáº£m á»©ng cho trÃ¬nh phÃ¡t video: trÃªn mÃ¡y
    // tÃ­nh báº£ng/Ä‘iá»‡n thoáº¡i Android khÃ´ng cÃ³ remote hay bÃ n phÃ­m váº­t lÃ½, ngÆ°á»i dÃ¹ng
    // khÃ´ng thá»ƒ má»Ÿ timeline Ä‘á»ƒ tua hay chá»n cháº¥t lÆ°á»£ng. Giáº£i phÃ¡p: má»i cÃº cháº¡m
    // Ä‘Æ°á»£c bÆ¡m thÃ nh Sá»° KIá»†N PHÃM áº¢O Ä‘i qua Ä‘Ãºng trÃ¬nh xá»­ lÃ½ keydown/keyup hiá»‡n
    // cÃ³ cá»§a app nÃªn hÃ nh vi 100% giá»‘ng báº¥m remote:
    //   - GIá»® ~1s Ná»¬A TRÃI mÃ n hÃ¬nh  -> giá»¯ phÃ­m <-  (tua lÃ¹i, timeline tÄƒng dáº§n)
    //   - GIá»® ~1s Ná»¬A PHáº¢I mÃ n hÃ¬nh  -> giá»¯ phÃ­m ->  (tua tiáº¿n)
    //   - GIá»® ~1s GIá»®A-TRÃŠN          -> phÃ­m ^     (má»Ÿ danh sÃ¡ch cháº¥t lÆ°á»£ng/phá»¥ Ä‘á»)
    //   - GIá»® ~1s GIá»®A-DÆ¯á»šI          -> phÃ­m v     (danh sÃ¡ch táº­p)
    //   - CHáº M NHANH (nhá» hÆ¡n 1s)    -> phÃ­m OK    (táº¡m dá»«ng/tiáº¿p tá»¥c, chá»n menu)
    // Giá»¯ trÃ¡i/pháº£i cÃ²n tá»± láº·p phÃ­m (auto-repeat) nhÆ° remote tháº­t: giá»¯ cÃ ng lÃ¢u
    // bÆ°á»›c tua cÃ ng lá»›n; THáº¢ TAY = keyup -> thá»±c hiá»‡n tua Ä‘Ãºng vá»‹ trÃ­ Ä‘Ã£ xem.
    // Cháº¡m lÃªn cÃ¡c nÃºt/menu (cháº¥t lÆ°á»£ng, táº­p, phá»¥ Ä‘á») váº«n Ä‘á»ƒ trÃ¬nh duyá»‡t xá»­ lÃ½
    // click nhÆ° thÆ°á»ng nÃªn khÃ´ng phÃ¡ giao diá»‡n chuá»—i hiá»‡n cÃ³.
    var MOVIE_TOUCH_HOLD_DELAY = 1000;
    var MOVIE_TOUCH_REPEAT_INTERVAL = 260;
    var MOVIE_TOUCH_MOVE_SLOP = 30;
    var MOVIE_TOUCH_KEY_CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13 };
    var MOVIE_TOUCH_INTERACTIVE_SELECTOR = ".jvhd-quality-option, .movie-subtitle-option, .movie-player-episode-option, button, a, input, select, textarea";
    var movieTouchTracker = null;
    var movieTouchHintShown = false;

    function dispatchMovieTouchKey(eventType, keyName) {
        try {
            var event;
            try {
                event = new KeyboardEvent(eventType, { key: keyName, code: keyName, bubbles: true, cancelable: true });
            } catch (constructorError) {
                event = document.createEvent("KeyboardEvent");
                event.initKeyboardEvent(eventType, true, true, window, keyName, 0, false, false, false, false);
            }
            var code = MOVIE_TOUCH_KEY_CODES[keyName] || 0;
            try {
                Object.defineProperty(event, "keyCode", { get: function () { return code; } });
                Object.defineProperty(event, "which", { get: function () { return code; } });
            } catch (defineError) {}
            window.dispatchEvent(event);
        } catch (dispatchError) {}
    }

    function movieTouchZoneKey(x, y) {
        var width = window.innerWidth || 1, height = window.innerHeight || 1;
        var column = x / width;
        if (column < 0.34) return "ArrowLeft";
        if (column > 0.66) return "ArrowRight";
        return (y / height) < 0.5 ? "ArrowUp" : "ArrowDown";
    }

    function cancelMovieTouchTracker(sendRelease) {
        var tracker = movieTouchTracker;
        if (!tracker) return;
        movieTouchTracker = null;
        if (tracker.holdTimer) { clearTimeout(tracker.holdTimer); tracker.holdTimer = null; }
        if (tracker.repeatTimer) { clearInterval(tracker.repeatTimer); tracker.repeatTimer = null; }
        if (sendRelease && tracker.fired && (tracker.key === "ArrowLeft" || tracker.key === "ArrowRight")) {
            dispatchMovieTouchKey("keyup", tracker.key);
        }
    }

    function setupMoviePlayerTouchControls(playerElement) {
        if (!playerElement || playerElement.__bintvTouchControls) return;
        playerElement.__bintvTouchControls = true;
        try { playerElement.style.touchAction = "manipulation"; } catch (styleError) {}

        function trackerTouch(event, listName) {
            var tracker = movieTouchTracker;
            if (!tracker || !event[listName]) return null;
            for (var i = 0; i < event[listName].length; i++) {
                if (event[listName][i].identifier === tracker.id) return event[listName][i];
            }
            return null;
        }

        playerElement.addEventListener("touchstart", function (event) {
            if (movieTouchTracker || !moviePlayerOpen || !event.touches || !event.touches.length) return;
            var touch = event.touches[0];
            var target = touch.target || event.target;
            var interactive = false;
            try { interactive = !!(target && target.closest && target.closest(MOVIE_TOUCH_INTERACTIVE_SELECTOR)); } catch (selectorError) {}
            if (!movieTouchHintShown) {
                movieTouchHintShown = true;
                showToast("Cáº£m á»©ng: giá»¯ trÃ¡i/pháº£i Ä‘á»ƒ tua Â· giá»¯ giá»¯a-trÃªn: cháº¥t lÆ°á»£ng Â· cháº¡m nhanh: táº¡m dá»«ng/tiáº¿p tá»¥c");
            }
            var tracker = {
                id: touch.identifier,
                startX: touch.clientX,
                startY: touch.clientY,
                key: movieTouchZoneKey(touch.clientX, touch.clientY),
                fired: false,
                interactive: interactive,
                holdTimer: null,
                repeatTimer: null
            };
            movieTouchTracker = tracker;
            if (tracker.interactive) return; // cháº¡m lÃªn nÃºt/menu: Ä‘á»ƒ click tá»± xá»­ lÃ½
            tracker.holdTimer = setTimeout(function () {
                if (movieTouchTracker !== tracker || tracker.interactive) return;
                tracker.fired = true;
                dispatchMovieTouchKey("keydown", tracker.key);
                if (tracker.key === "ArrowLeft" || tracker.key === "ArrowRight") {
                    tracker.repeatTimer = setInterval(function () {
                        if (movieTouchTracker !== tracker) return;
                        dispatchMovieTouchKey("keydown", tracker.key);
                    }, MOVIE_TOUCH_REPEAT_INTERVAL);
                }
            }, MOVIE_TOUCH_HOLD_DELAY);
        }, { passive: true });

        playerElement.addEventListener("touchmove", function (event) {
            var tracker = movieTouchTracker;
            if (!tracker) return;
            var touch = trackerTouch(event, "touches");
            if (!touch) return;
            if (tracker.fired) return; // Ä‘ang giá»¯ ->/-> Ä‘á»ƒ tua: giá»¯ nguyÃªn Ä‘áº¿n khi tháº£
            var deltaX = touch.clientX - tracker.startX, deltaY = touch.clientY - tracker.startY;
            if (Math.sqrt(deltaX * deltaX + deltaY * deltaY) > MOVIE_TOUCH_MOVE_SLOP) cancelMovieTouchTracker(false);
        }, { passive: true });

        playerElement.addEventListener("touchend", function (event) {
            var tracker = movieTouchTracker;
            if (!tracker) return;
            var touch = trackerTouch(event, "changedTouches");
            if (!touch) return;
            var wasFired = tracker.fired;
            var interactive = tracker.interactive;
            var key = tracker.key;
            cancelMovieTouchTracker(wasFired); // tháº£ tay -> keyup -> thá»±c hiá»‡n tua
            if (wasFired || interactive || !key) return;
            // Äang má»Ÿ menu (cháº¥t lÆ°á»£ng/phá»¥ Ä‘á»/táº­p): cháº¡m ra vÃ¹ng trá»‘ng khÃ´ng tá»±
            // "OK" Ä‘á»ƒ trÃ¡nh vÃ´ tÃ¬nh chá»n nháº§m; ngÆ°á»i dÃ¹ng cháº¡m tháº³ng vÃ o lá»±a chá»n.
            if (jvhdQualitySelectorOpen || movieSubtitleMenuOpen || moviePlayerEpisodeMenuOpen) return;
            dispatchMovieTouchKey("keydown", "Enter"); // cháº¡m nhanh = phÃ­m OK
            dispatchMovieTouchKey("keyup", "Enter");
        });

        playerElement.addEventListener("touchcancel", function () {
            cancelMovieTouchTracker(true);
        });
    }

    function ensureMovieExperienceUI() {
        applyVietnameseMovieImeHints(null);
        var browser = document.getElementById("bintv-movie-browser");
        if (!browser) {
            browser = document.createElement("div");
            browser.id = "bintv-movie-browser";
            browser.innerHTML = '<div class="movie-browser-header"><div class="movie-browser-title">Phim</div><div id="bintv-movie-filters" class="movie-filter-bar"><button type="button" class="movie-filter-button" data-movie-filter="all">Táº¥t cáº£</button><button id="bintv-movie-search-button" type="button" class="movie-search-button" aria-label="TÃ¬m kiáº¿m phim"><span class="movie-search-button-mic">ðŸ”</span><span>TÃ¬m kiáº¿m</span></button><button id="bintv-movie-filter-menu-button" type="button" class="movie-filter-button" data-movie-filter="filter-menu">Lá»c Phim</button></div><div id="bintv-movie-catalog-title" class="movie-browser-catalog-title"></div></div><div class="movie-browser-body"><div id="bintv-movie-catalogs" class="movie-catalogs"></div><div class="movie-content"><div id="bintv-movie-status" class="movie-status"></div><div id="bintv-movie-grid" class="movie-grid"></div></div></div><div id="bintv-movie-search" class="movie-search-overlay"><div class="movie-search-dialog"><div class="movie-search-title">TÃ¬m kiáº¿m phim</div><div id="bintv-movie-search-status" class="movie-search-status">Nháº­p tÃªn phim báº±ng bÃ n phÃ­m TV</div><input id="bintv-movie-search-input" class="movie-search-input" type="text" inputmode="text" lang="vi-VN" xml:lang="vi-VN" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="true" placeholder="Nháº­p tÃªn phim..." aria-label="TÃªn phim cáº§n tÃ¬m báº±ng tiáº¿ng Viá»‡t"><div class="movie-search-actions"><button id="bintv-movie-search-keyboard" type="button" class="movie-search-action movie-search-keyboard" data-search-index="1"><span class="movie-search-keyboard-icon">âŒ¨</span> BÃ n PhÃ­m</button><button id="bintv-movie-search-submit" type="button" class="movie-search-action" data-search-index="2">TÃ¬m kiáº¿m</button></div><div class="movie-search-help">â†/â†’: Chá»n Â· OK: XÃ¡c nháº­n Â· Back: ÄÃ³ng</div></div></div><div id="bintv-movie-filter-menu" class="movie-filter-menu"><div class="movie-filter-menu-dialog"><div class="movie-filter-menu-title">Lá»c Phim</div><div id="bintv-movie-filter-menu-list" class="movie-filter-menu-list"></div><div class="movie-filter-menu-help">â†‘/â†“: Chá»n Â· OK: Ãp dá»¥ng Â· Back: ÄÃ³ng</div></div></div><div id="bintv-movie-episodes" class="movie-episodes"><div class="movie-episodes-dialog"><div id="bintv-movie-episodes-title" class="movie-episodes-title">Chá»n táº­p</div><div id="bintv-movie-episodes-list" class="movie-episodes-list"></div><div class="movie-episodes-help">â†/â†’/â†‘/â†“: Chá»n táº­p Â· OK: PhÃ¡t Â· Back: Quay láº¡i</div></div></div>';
            document.body.appendChild(browser);
            var filterButtons = browser.querySelectorAll(".movie-filter-button");
            movieFilterButtonElements = filterButtons;
            for (var filterIndex = 0; filterIndex < filterButtons.length; filterIndex++) {
                (function (buttonIndex) {
                    filterButtons[buttonIndex].addEventListener("click", function () {
                        movieFilterIndex = buttonIndex;
                        movieBrowserFocusArea = "filters";
                        var selectedMode = this.getAttribute("data-movie-filter") || "all";
                        if (selectedMode === "filter-menu") { openMovieFilterMenu(); return; }
                        movieFilterMode = "all";
                        applyCurrentMovieFilter();
                    });
                })(filterIndex);
            }
            var searchButton = document.getElementById("bintv-movie-search-button");
            var searchInput = document.getElementById("bintv-movie-search-input");
            var keyboardButton = document.getElementById("bintv-movie-search-keyboard");
            var submitButton = document.getElementById("bintv-movie-search-submit");
            applyVietnameseMovieImeHints(searchInput);
            if (searchButton) searchButton.addEventListener("click", function () { openMovieSearch(); });
            if (searchInput) {
                searchInput.addEventListener("focus", function () { movieSearchEditing = true; movieSearchFocusIndex = 0; updateMovieSearchFocus(); });
                searchInput.addEventListener("blur", function () { finishMovieSearchKeyboardInput(); });
                searchInput.addEventListener("input", function () { movieSearchQuery = this.value || ""; });
                searchInput.addEventListener("change", function () { movieSearchQuery = this.value || ""; });
                searchInput.addEventListener("compositionend", function () { movieSearchQuery = this.value || ""; });
                searchInput.addEventListener("keyup", function () { movieSearchQuery = this.value || ""; });
                searchInput.addEventListener("keydown", function (event) {
                    var code = event && (event.keyCode || event.which);
                    if (code === 65376 || (event && event.key === "Done")) setTimeout(function () {
                        try { searchInput.blur(); } catch (e) {}
                        finishMovieSearchKeyboardInput();
                    }, 0);
                });
            }
            if (keyboardButton) keyboardButton.addEventListener("click", function () { focusMovieSearchKeyboard(false); });
            if (submitButton) submitButton.addEventListener("click", function () { submitMovieSearch(); });
        }

        var player = document.getElementById("bintv-movie-player");
        if (!player) {
            player = document.createElement("div");
            player.id = "bintv-movie-player";
            player.innerHTML = '<object id="bintv-movie-avplayer" type="application/avplayer"></object><video id="bintv-movie-html5-player"></video><div id="bintv-movie-subtitle-text" class="movie-subtitle-text"></div><div class="movie-player-overlay"><div id="bintv-movie-player-title" class="movie-player-title"></div><div id="bintv-movie-player-status" class="movie-player-status">Äang chuáº©n bá»‹ phÃ¡tâ€¦</div></div><div id="bintv-movie-seek-timeline" class="movie-seek-timeline" aria-hidden="true"><div class="movie-seek-timeline-times"><span id="bintv-movie-seek-current">00:00</span><span id="bintv-movie-seek-target">00:00</span><span id="bintv-movie-seek-duration">00:00</span></div><div class="movie-seek-timeline-track"><div id="bintv-movie-seek-progress" class="movie-seek-timeline-progress"></div><div id="bintv-movie-seek-thumb" class="movie-seek-timeline-thumb"></div></div></div><div id="bintv-movie-subtitle-menu" class="movie-subtitle-menu"><div class="movie-subtitle-dialog"><div class="movie-subtitle-title">Vietsub</div><div id="bintv-movie-subtitle-status" class="movie-subtitle-status">Äang tÃ¬m phá»¥ Ä‘á»â€¦</div><div id="bintv-movie-subtitle-list" class="movie-subtitle-list"></div></div></div><div id="bintv-movie-player-episodes" class="movie-player-episodes"><div class="movie-player-episodes-dialog"><div class="movie-player-episodes-title">Danh sÃ¡ch táº­p</div><div id="bintv-movie-player-episodes-list" class="movie-player-episodes-list"></div></div></div>';
            document.body.appendChild(player);
        }
        // [BinTV TOUCH 2026-08] gáº¯n Ä‘iá»u khiá»ƒn cáº£m á»©ng cho player (cháº¡y 1 láº§n).
        setupMoviePlayerTouchControls(player);
    }

    function showMovieStatus(message, isError) {
        var status = document.getElementById("bintv-movie-status");
        if (!status) return;
        status.textContent = message || "";
        status.classList.toggle("error", !!isError);
    }

    function getMovieCatalogTypeLabel(catalog) {
        if (catalog && catalog.type === "series") return "Phim bá»™";
        if (catalog && catalog.type === "tv") return "Truyá»n hÃ¬nh";
        return "Phim láº»";
    }

    function getMovieCatalogSourceNumber(catalogIndex) {
        var catalog = movieCatalogs[catalogIndex];
        var type = catalog && catalog.type;
        var count = 0;
        for (var i = 0; i <= catalogIndex; i++) {
            if (movieCatalogs[i] && movieCatalogs[i].type === type) count++;
        }
        return count;
    }

    function getMovieCatalogDisplayName(catalogIndex) {
        var catalog = movieCatalogs[catalogIndex];
        if (catalog && catalog._bintvMergedCatalog) return catalog.name || getMovieCatalogTypeLabel(catalog);
        return getMovieCatalogTypeLabel(catalog) + " Â· Nguá»“n " + getMovieCatalogSourceNumber(catalogIndex);
    }

    function groupMovieCatalogsByType(catalogs) {
        var movies = [], series = [], others = [];
        for (var i = 0; i < catalogs.length; i++) {
            if (catalogs[i] && catalogs[i].type === "movie") movies.push(catalogs[i]);
            else if (catalogs[i] && catalogs[i].type === "series") series.push(catalogs[i]);
            else others.push(catalogs[i]);
        }
        return movies.concat(series, others);
    }

    function buildMergedMovieCatalogs(catalogs) {
        var grouped = groupMovieCatalogsByType(Array.isArray(catalogs) ? catalogs : []);
        var movies = [];
        var series = [];
        var others = [];
        for (var i = 0; i < grouped.length; i++) {
            if (grouped[i] && grouped[i].type === "movie") movies.push(grouped[i]);
            else if (grouped[i] && grouped[i].type === "series") series.push(grouped[i]);
            else if (grouped[i]) others.push(grouped[i]);
        }
        var merged = [];
        if (movies.length) merged.push({ type: "movie", id: "bintv-merged-movie", name: "Phim Láº»", _bintvMergedCatalog: true, _bintvMemberCatalogs: movies });
        if (series.length) merged.push({ type: "series", id: "bintv-merged-series", name: "Phim Bá»™", _bintvMergedCatalog: true, _bintvMemberCatalogs: series });
        return merged.concat(others);
    }

    function isMergedMovieCatalog(catalog) {
        return !!(catalog && catalog._bintvMergedCatalog && Array.isArray(catalog._bintvMemberCatalogs));
    }

    function getMergedMovieCatalogSignature(catalog) {
        if (!isMergedMovieCatalog(catalog)) return "";
        var identities = [];
        for (var i = 0; i < catalog._bintvMemberCatalogs.length; i++) identities.push(getMovieCatalogIdentity(catalog._bintvMemberCatalogs[i], movieBaseUrl));
        return identities.join("||");
    }

    function expandMergedMovieCatalogs(catalogs) {
        var expanded = [];
        var seen = {};
        var list = Array.isArray(catalogs) ? catalogs : [];
        for (var i = 0; i < list.length; i++) {
            var members = isMergedMovieCatalog(list[i]) ? list[i]._bintvMemberCatalogs : [list[i]];
            for (var memberIndex = 0; memberIndex < members.length; memberIndex++) {
                var member = members[memberIndex];
                var identity = getMovieCatalogIdentity(member, movieBaseUrl);
                if (!member || seen[identity]) continue;
                seen[identity] = true;
                expanded.push(member);
            }
        }
        return expanded;
    }

    function scheduleActiveMergedMovieCatalogRefresh() {
        if (!movieBrowserOpen) return;
        var activeCatalog = movieCatalogs[movieCatalogIndex];
        if (!isMergedMovieCatalog(activeCatalog)) return;
        if (moviePlayerOpen) { movieMergedRefreshPending = true; return; }
        if (movieMergedRefreshTimer) clearTimeout(movieMergedRefreshTimer);
        movieMergedRefreshTimer = setTimeout(function () {
            movieMergedRefreshTimer = null;
            if (!movieBrowserOpen || moviePlayerOpen || !isMergedMovieCatalog(movieCatalogs[movieCatalogIndex])) return;
            movieMergedRefreshPending = false;
            loadMovieCatalog(movieCatalogIndex, 0);
        }, 400);
    }

    function getMovieCatalogIdentity(catalog, baseUrl) {
        if (!catalog) return "";
        return String(baseUrl == null ? movieBaseUrl : baseUrl) + "|" + String(catalog.type || "") + "|" + String(catalog.id || "");
    }

    function hashMovieCacheIdentity(value) {
        var text = String(value || "");
        var hash = 2166136261;
        for (var i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        }
        return (hash >>> 0).toString(36);
    }

    function getMoviePersistentCacheKey(kind, identity) {
        return "bintv_movie_" + kind + "_" + MOVIE_CACHE_VERSION + "_" + hashMovieCacheIdentity(identity);
    }

    function readMoviePersistentCache(kind, identity) {
        try {
            var raw = localStorage.getItem(getMoviePersistentCacheKey(kind, identity));
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || parsed.identity !== identity || !parsed.updatedAt || Date.now() - parsed.updatedAt > MOVIE_CATALOG_CACHE_STALE_MAX) return null;
            return parsed;
        } catch (e) { return null; }
    }

    function writeMoviePersistentCache(kind, identity, payload) {
        try {
            payload.identity = identity;
            localStorage.setItem(getMoviePersistentCacheKey(kind, identity), JSON.stringify(payload));
        } catch (e) {}
    }

    function removeMoviePersistentCache(kind, identity) {
        try { localStorage.removeItem(getMoviePersistentCacheKey(kind, identity)); } catch (e) {}
    }

    function buildMovieCatalogSignature(metas) {
        var list = Array.isArray(metas) ? metas : [];
        var parts = [String(list.length)];
        for (var i = 0; i < list.length; i++) {
            var item = list[i] || {};
            parts.push([item.id || "", item.type || "", item.name || "", item.releaseInfo || "", item.poster || ""].join(":"));
        }
        return hashMovieCacheIdentity(parts.join("|"));
    }

    function getMovieCatalogCacheEntry(catalog, baseUrl) {
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        if (!identity) return null;
        var entry = movieCatalogDataCache[identity];
        if (!entry) {
            var stored = readMoviePersistentCache("catalog", identity);
            if (stored && Array.isArray(stored.metas)) {
                entry = { identity: identity, updatedAt: stored.updatedAt, signature: stored.signature || buildMovieCatalogSignature(stored.metas), metas: stored.metas };
                movieCatalogDataCache[identity] = entry;
            }
        }
        if (!entry || Date.now() - entry.updatedAt > MOVIE_CATALOG_CACHE_STALE_MAX) return null;
        entry.isFresh = Date.now() - entry.updatedAt <= MOVIE_CATALOG_CACHE_TTL;
        return entry;
    }

    function hasCachedMovieCatalog(catalog, baseUrl) {
        return !!getMovieCatalogCacheEntry(catalog, baseUrl);
    }

    function getCachedMovieCatalogMetas(catalog, baseUrl) {
        var entry = getMovieCatalogCacheEntry(catalog, baseUrl);
        return entry ? entry.metas.slice(0) : null;
    }

    function invalidateMovieProcessedCatalogsForSource(catalog, baseUrl) {
        var sourceKey = getMovieCatalogSourceKey(catalog);
        var pools = movieAllCatalogs.length ? movieAllCatalogs : [catalog];
        for (var i = 0; i < pools.length; i++) {
            var candidate = pools[i];
            if (!candidate || (sourceKey && getMovieCatalogSourceKey(candidate) !== sourceKey)) continue;
            var identity = getMovieCatalogIdentity(candidate, baseUrl);
            delete movieProcessedCatalogCache[identity];
            removeMoviePersistentCache("processed", identity);
            delete movieFilterResultCache[identity + "|narrated"];
            delete movieFilterResultCache[identity + "|vietsub"];
            delete movieFilterResultCache[identity + "|vietnam"];
            delete movieFilterResultCache[identity + "|korea"];
            delete movieFilterResultCache[identity + "|western"];
            delete movieFilterResultCache[identity + "|cinema"];
            delete movieFilterResultCache[identity + "|china"];
            delete movieFilterResultCache[identity + "|brands"];
            delete movieFilterResultCache[identity + "|marvel"];
            removeMoviePersistentCache("filter_narrated", identity);
            removeMoviePersistentCache("filter_vietsub", identity);
            removeMoviePersistentCache("filter_vietnam", identity);
            removeMoviePersistentCache("filter_korea", identity);
            removeMoviePersistentCache("filter_western", identity);
            removeMoviePersistentCache("filter_cinema", identity);
            removeMoviePersistentCache("filter_china", identity);
            removeMoviePersistentCache("filter_brands", identity);
            removeMoviePersistentCache("filter_marvel", identity);
        }
        var mergedModes = ["narrated", "vietsub", "vietnam", "korea", "western", "cinema", "china", "brands", "marvel"];
        var mergedIdentities = [
            getMovieCatalogIdentity({ type: "movie", id: "bintv-merged-movie" }, baseUrl),
            getMovieCatalogIdentity({ type: "series", id: "bintv-merged-series" }, baseUrl)
        ];
        for (var mergedIndex = 0; mergedIndex < mergedIdentities.length; mergedIndex++) {
            for (var modeIndex = 0; modeIndex < mergedModes.length; modeIndex++) {
                delete movieFilterResultCache[mergedIdentities[mergedIndex] + "|" + mergedModes[modeIndex]];
                removeMoviePersistentCache("filter_" + mergedModes[modeIndex], mergedIdentities[mergedIndex]);
            }
        }
    }

    function cacheMovieCatalogMetas(catalog, metas, baseUrl) {
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        if (!identity) return null;
        var list = Array.isArray(metas) ? metas.slice(0) : [];
        var signature = buildMovieCatalogSignature(list);
        var previous = getMovieCatalogCacheEntry(catalog, baseUrl);
        var changed = !!(previous && previous.signature !== signature);
        var entry = { identity: identity, updatedAt: Date.now(), signature: signature, metas: list, isFresh: true };
        movieCatalogDataCache[identity] = entry;
        writeMoviePersistentCache("catalog", identity, { updatedAt: entry.updatedAt, signature: signature, metas: list });
        if (changed) {
            invalidateMovieProcessedCatalogsForSource(catalog, baseUrl);
            scheduleActiveMergedMovieCatalogRefresh();
        }
        return entry;
    }

    function copyMovieCatalogCacheItem(item) {
        var result = {};
        for (var key in item) {
            if (!Object.prototype.hasOwnProperty.call(item, key) || key === "videos") continue;
            result[key] = item[key];
        }
        return result;
    }

    function getMovieCatalogProcessingSignature(catalog, baseUrl) {
        var own = getMovieCatalogCacheEntry(catalog, baseUrl);
        var pairedType = catalog && catalog.type === "series" ? "movie" : "series";
        var pairedCatalog = catalog && (catalog.type === "movie" || catalog.type === "series") ? findPairedMovieCatalog(catalog, pairedType) : null;
        var paired = pairedCatalog ? getMovieCatalogCacheEntry(pairedCatalog, baseUrl) : null;
        return String(own ? own.signature : "") + "|" + String(paired ? paired.signature : "");
    }

    function getProcessedMovieCatalogEntry(catalog, baseUrl) {
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        if (!identity) return null;
        var entry = movieProcessedCatalogCache[identity];
        if (!entry) {
            var stored = readMoviePersistentCache("processed", identity);
            if (stored && Array.isArray(stored.items)) {
                entry = { identity: identity, updatedAt: stored.updatedAt, dependencySignature: stored.dependencySignature || "", items: stored.items };
                movieProcessedCatalogCache[identity] = entry;
            }
        }
        if (!entry || Date.now() - entry.updatedAt > MOVIE_CATALOG_CACHE_STALE_MAX) return null;
        var currentDependencySignature = getMovieCatalogProcessingSignature(catalog, baseUrl);
        if (entry.dependencySignature && currentDependencySignature && entry.dependencySignature !== currentDependencySignature) {
            delete movieProcessedCatalogCache[identity];
            removeMoviePersistentCache("processed", identity);
            return null;
        }
        entry.isFresh = Date.now() - entry.updatedAt <= MOVIE_CATALOG_CACHE_TTL;
        return entry;
    }

    function cacheProcessedMovieCatalog(catalog, items, baseUrl) {
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        if (!identity) return;
        var compact = [];
        var source = Array.isArray(items) ? items : [];
        for (var i = 0; i < source.length; i++) compact.push(copyMovieCatalogCacheItem(source[i]));
        var dependencySignature = getMovieCatalogProcessingSignature(catalog, baseUrl);
        var entry = { identity: identity, updatedAt: Date.now(), dependencySignature: dependencySignature, items: compact };
        movieProcessedCatalogCache[identity] = entry;
        writeMoviePersistentCache("processed", identity, { updatedAt: entry.updatedAt, dependencySignature: dependencySignature, items: compact });
    }

    function isMovieGenreFilterMode(mode) {
        return mode === "vietnam" || mode === "korea" || mode === "western" || mode === "cinema" || mode === "china" || mode === "brands" || mode === "marvel";
    }

    function getMovieFilterCacheEntry(catalog, mode, baseUrl) {
        if (!catalog || mode === "all") return null;
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        var key = identity + "|" + mode;
        var entry = movieFilterResultCache[key];
        if (!entry) {
            var stored = readMoviePersistentCache("filter_" + mode, identity);
            if (stored && isMovieGenreFilterMode(mode) && Array.isArray(stored.items)) {
                entry = { updatedAt: stored.updatedAt, items: stored.items };
                movieFilterResultCache[key] = entry;
            } else if (stored && Array.isArray(stored.itemIds)) {
                entry = { updatedAt: stored.updatedAt, itemIds: stored.itemIds };
                movieFilterResultCache[key] = entry;
            }
        }
        if (!entry || Date.now() - entry.updatedAt > MOVIE_CATALOG_CACHE_TTL) return null;
        if (isMovieGenreFilterMode(mode) && Array.isArray(entry.items)) {
            return { updatedAt: entry.updatedAt, items: sortMovieItemsByProductionYear(entry.items.slice(0)) };
        }
        var includedIds = {};
        for (var i = 0; i < entry.itemIds.length; i++) includedIds[entry.itemIds[i]] = true;
        var items = [];
        for (var j = 0; j < movieAllItems.length; j++) if (movieAllItems[j] && includedIds[movieAllItems[j].id]) items.push(movieAllItems[j]);
        return { updatedAt: entry.updatedAt, items: items };
    }

    function cacheMovieFilterResult(catalog, mode, items, baseUrl) {
        if (!catalog || mode === "all") return;
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        var list = Array.isArray(items) ? items : [];
        if (isMovieGenreFilterMode(mode)) {
            var compact = [];
            for (var compactIndex = 0; compactIndex < list.length; compactIndex++) compact.push(copyMovieCatalogCacheItem(list[compactIndex]));
            var vietnamEntry = { updatedAt: Date.now(), items: compact };
            movieFilterResultCache[identity + "|" + mode] = vietnamEntry;
            writeMoviePersistentCache("filter_" + mode, identity, { updatedAt: vietnamEntry.updatedAt, items: compact });
            return;
        }
        var ids = [];
        for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) ids.push(list[i].id);
        var entry = { updatedAt: Date.now(), itemIds: ids };
        movieFilterResultCache[identity + "|" + mode] = entry;
        writeMoviePersistentCache("filter_" + mode, identity, { updatedAt: entry.updatedAt, itemIds: ids });
    }

    function fetchMovieCatalogShared(catalog, baseUrl, success, failure) {
        var identity = getMovieCatalogIdentity(catalog, baseUrl);
        if (!identity) { failure(new Error("Invalid catalog")); return; }
        if (movieCatalogRequestInFlight[identity]) {
            movieCatalogRequestInFlight[identity].push({ success: success, failure: failure });
            return;
        }
        movieCatalogRequestInFlight[identity] = [{ success: success, failure: failure }];
        requestJson(buildMovieResourceUrlForBase(baseUrl, "catalog", catalog.type, catalog.id), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
            var metas = data && Array.isArray(data.metas) ? data.metas : [];
            cacheMovieCatalogMetas(catalog, metas, baseUrl);
            var listeners = movieCatalogRequestInFlight[identity] || [];
            delete movieCatalogRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].success(metas.slice(0)); } catch (callbackError) {}
        }, function (error) {
            var listeners = movieCatalogRequestInFlight[identity] || [];
            delete movieCatalogRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].failure(error); } catch (callbackError) {}
        });
    }

    function scanMovieCatalogAvailability(catalogs, scanToken, done, progress) {
        var list = Array.isArray(catalogs) ? catalogs : [];
        if (list.length === 0) { done([]); return; }
        var results = new Array(list.length);
        var nextIndex = 0;
        var completed = 0;
        var active = 0;

        function finishOne(index, catalog, metas, keepOnError) {
            active--;
            completed++;
            if (scanToken !== movieCatalogScanToken) return;
            if (keepOnError || (Array.isArray(metas) && metas.length > 0)) results[index] = catalog;
            if (progress) {
                var partial = [];
                for (var progressIndex = 0; progressIndex < results.length; progressIndex++) if (results[progressIndex]) partial.push(results[progressIndex]);
                (function (partialSnapshot, completedCatalog, isAvailable) {
                    setTimeout(function () {
                        if (scanToken !== movieCatalogScanToken) return;
                        try { progress(partialSnapshot, completedCatalog, isAvailable); } catch (progressError) {}
                    }, 0);
                })(partial, catalog, !!results[index]);
            }
            if (completed >= list.length) {
                var available = [];
                for (var i = 0; i < results.length; i++) if (results[i]) available.push(results[i]);
                done(available);
                return;
            }
            launchNext();
        }

        function launchNext() {
            if (scanToken !== movieCatalogScanToken) return;
            while (active < MOVIE_CATALOG_SCAN_CONCURRENCY && nextIndex < list.length) {
                (function (catalogIndex) {
                    var catalog = list[catalogIndex];
                    var cachedEntry = getMovieCatalogCacheEntry(catalog, movieBaseUrl);
                    active++;
                    if (cachedEntry) {
                        finishOne(catalogIndex, catalog, cachedEntry.metas, false);
                        if (Date.now() - cachedEntry.updatedAt > MOVIE_CATALOG_BACKGROUND_REFRESH_AGE) {
                            fetchMovieCatalogShared(catalog, movieBaseUrl, function () {}, function () {});
                        }
                        return;
                    }
                    fetchMovieCatalogShared(catalog, movieBaseUrl, function (metas) {
                        finishOne(catalogIndex, catalog, metas, false);
                    }, function () { finishOne(catalogIndex, catalog, null, true); });
                })(nextIndex++);
            }
        }
        launchNext();
    }

    function getMovieCatalogSourceKey(catalog) {
        if (!catalog) return "";
        var id = String(catalog.id || "").toLowerCase();
        var normalizedId = id.replace(/(?:[-_.])(movie|series)$/i, "");
        if (normalizedId && normalizedId !== id) return normalizedId;
        var name = String(catalog.name || "").toLowerCase().split("â€¢")[0];
        return name.replace(/phim\s*(láº»|le|bá»™|bo)|hoáº¡t\s*hÃ¬nh|series|movie/g, "").replace(/[^a-z0-9]+/g, "");
    }

    function findPairedMovieCatalog(catalog, pairedType) {
        var sourceKey = getMovieCatalogSourceKey(catalog);
        if (!sourceKey) return null;
        var pools = [movieAllCatalogs, movieCatalogs];
        for (var poolIndex = 0; poolIndex < pools.length; poolIndex++) {
            var pool = pools[poolIndex] || [];
            for (var i = 0; i < pool.length; i++) {
                var candidate = pool[i];
                if (candidate && candidate !== catalog && candidate.type === pairedType && getMovieCatalogSourceKey(candidate) === sourceKey) return candidate;
            }
        }
        return null;
    }

    function hasSeriesEpisodeHint(item) {
        if (!item) return false;
        var text = [item.name, item.description, item.releaseInfo].join(" ").toLowerCase();
        if (/\b(phim\s*bá»™|tv\s*series|television\s*series|mini\s*series|miniseries)\b/i.test(text)) return true;
        if (/\bs\d{1,2}e\d{1,3}\b/i.test(text)) return true;
        var range = /(?:táº­p|tap|episode|ep\.?)[^0-9]{0,4}\d{1,4}\s*[-~â€“â€”]\s*(\d{1,4})/ig;
        var match;
        while ((match = range.exec(text))) if (parseInt(match[1], 10) > 1) return true;
        var episode = /(?:táº­p|tap|episode|ep\.?)[^0-9]{0,4}(\d{1,4})/ig;
        while ((match = episode.exec(text))) if (parseInt(match[1], 10) > 1) return true;
        var count = /(\d{1,4})\s*(?:táº­p|tap|episodes?)/ig;
        while ((match = count.exec(text))) if (parseInt(match[1], 10) > 1) return true;
        return false;
    }

    function countDistinctMovieEpisodes(videos) {
        if (!Array.isArray(videos) || videos.length === 0) return 0;
        var keys = {};
        var structured = false;
        var count = 0;
        for (var i = 0; i < videos.length; i++) {
            var video = videos[i] || {};
            var key = "";
            if (video.episode != null && !isNaN(parseInt(video.episode, 10))) {
                structured = true;
                key = String(video.season == null ? 1 : video.season) + ":" + String(parseInt(video.episode, 10));
            } else {
                var title = String(video.title || video.name || "").toLowerCase().replace(/^\s+|\s+$/g, "");
                if (title && title !== "full" && title !== "trá»n bá»™" && title !== "tron bo") key = title;
            }
            if (key && !keys[key]) { keys[key] = true; count++; }
        }
        if (structured) return count;
        return count || videos.length;
    }

    function getEffectiveMovieItemType(item, meta, fallbackType) {
        var details = meta || item || {};
        var declaredType = String(details.type || (item && item.type) || fallbackType || "movie").toLowerCase();
        var videos = details && Array.isArray(details.videos) ? details.videos : [];
        if (declaredType === "series") return "series";
        if (countDistinctMovieEpisodes(videos) > 1) return "series";
        if (meta && declaredType === "movie") return "movie";
        if (hasSeriesEpisodeHint(details) || hasSeriesEpisodeHint(item)) return "series";
        if (declaredType === "movie") return "movie";
        return String(fallbackType || declaredType || "movie").toLowerCase();
    }

    function mergeClassifiedMovieItem(item, meta, effectiveType) {
        var result = {};
        var key;
        for (key in item) if (Object.prototype.hasOwnProperty.call(item, key)) result[key] = item[key];
        if (meta) for (key in meta) if (Object.prototype.hasOwnProperty.call(meta, key) && meta[key] != null) result[key] = meta[key];
        result.type = effectiveType;
        return result;
    }

    function fetchMovieMetaShared(requestType, itemId, baseUrl, success, failure) {
        var identity = String(baseUrl || "") + "|meta|" + String(requestType || "") + "|" + String(itemId || "");
        if (movieMetaRequestInFlight[identity]) {
            movieMetaRequestInFlight[identity].push({ success: success, failure: failure });
            return;
        }
        movieMetaRequestInFlight[identity] = [{ success: success, failure: failure }];
        requestJson(buildMovieResourceUrlForBase(baseUrl, "meta", requestType, itemId), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
            var listeners = movieMetaRequestInFlight[identity] || [];
            delete movieMetaRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].success(data); } catch (callbackError) {}
        }, function (error) {
            var listeners = movieMetaRequestInFlight[identity] || [];
            delete movieMetaRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].failure(error); } catch (callbackError) {}
        });
    }

    function fetchMovieStreamsShared(type, itemId, success, failure) {
        var identity = String(movieBaseUrl || "") + "|stream|" + String(type || "") + "|" + String(itemId || "");
        if (movieStreamRequestInFlight[identity]) {
            movieStreamRequestInFlight[identity].push({ success: success, failure: failure });
            return;
        }
        movieStreamRequestInFlight[identity] = [{ success: success, failure: failure }];
        requestJson(buildMovieResourceUrl("stream", type, itemId), MOVIE_REQUEST_TIMEOUT, function (data) {
            var streams = data && Array.isArray(data.streams) ? data.streams : [];
            var listeners = movieStreamRequestInFlight[identity] || [];
            delete movieStreamRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].success(streams.slice(0)); } catch (callbackError) {}
        }, function (error) {
            var listeners = movieStreamRequestInFlight[identity] || [];
            delete movieStreamRequestInFlight[identity];
            for (var i = 0; i < listeners.length; i++) try { listeners[i].failure(error); } catch (callbackError) {}
        });
    }

    function classifyMovieItem(item, fallbackType, done) {
        if (!item || !item.id) { done(null); return; }
        var requestType = String(item.type || fallbackType || "movie").toLowerCase();
        if (requestType !== "movie" && requestType !== "series") requestType = fallbackType === "series" ? "series" : "movie";
        var cacheKey = String(movieBaseUrl || "") + "|" + requestType + "|" + String(item.id);
        if (movieClassificationCache[cacheKey]) { done(mergeClassifiedMovieItem(item, movieClassificationCache[cacheKey], movieClassificationCache[cacheKey].type)); return; }
        var stored = readMoviePersistentCache("meta", cacheKey);
        if (stored && stored.classified && Date.now() - stored.updatedAt <= MOVIE_CATALOG_CACHE_TTL) {
            movieClassificationCache[cacheKey] = stored.classified;
            done(mergeClassifiedMovieItem(item, stored.classified, stored.classified.type));
            return;
        }

        fetchMovieMetaShared(requestType, item.id, movieBaseUrl, function (data) {
            var meta = data && data.meta ? data.meta : null;
            var effectiveType = getEffectiveMovieItemType(item, meta, fallbackType);
            var classified = mergeClassifiedMovieItem(item, meta, effectiveType);
            movieClassificationCache[cacheKey] = classified;
            writeMoviePersistentCache("meta", cacheKey, { updatedAt: Date.now(), classified: copyMovieCatalogCacheItem(classified) });
            done(classified);
        }, function () {
            var effectiveType = getEffectiveMovieItemType(item, null, fallbackType);
            var classified = mergeClassifiedMovieItem(item, null, effectiveType);
            movieClassificationCache[cacheKey] = classified;
            done(classified);
        });
    }

    function classifyMovieItems(items, fallbackType, token, done, onProgress) {
        var list = Array.isArray(items) ? items : [];
        if (list.length === 0) { done([]); return; }
        var results = new Array(list.length);
        var nextIndex = 0;
        var completed = 0;
        var active = 0;

        function launchNext() {
            if (token !== movieCatalogLoadToken) return;
            while (active < MOVIE_CLASSIFICATION_CONCURRENCY && nextIndex < list.length) {
                (function (itemIndex) {
                    active++;
                    classifyMovieItem(list[itemIndex], fallbackType, function (classified) {
                        active--;
                        completed++;
                        results[itemIndex] = classified;
                        if (token !== movieCatalogLoadToken) return;
                        if (completed >= list.length) { done(results); return; }
                        if (onProgress) { try { onProgress(results, completed, list.length); } catch (progressError) {} }
                        launchNext();
                    });
                })(nextIndex++);
            }
        }
        launchNext();
    }

    function dedupeMovieItems(items) {
        var result = [];
        var seen = {};
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item || !item.id || seen[item.id]) continue;
            seen[item.id] = true;
            result.push(item);
        }
        return result;
    }

    function dedupeMergedMovieItems(items) {
        var byId = {};
        var byContent = {};
        var result = [];
        var list = Array.isArray(items) ? items : [];
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            if (!item || !item.id) continue;
            var idKey = String(item.type || "") + "|" + String(item.id);
            if (byId[idKey]) continue;
            byId[idKey] = true;
            var imdbMatch = [item.imdb_id, item.imdbId, item.id].join(" ").match(/tt\d{5,12}/i);
            var contentKey = imdbMatch ? String(item.type || "") + "|imdb|" + imdbMatch[0].toLowerCase() : "";
            if (!contentKey) {
                var normalizedTitle = normalizeMovieSearchText(item.name || item.title || "");
                var productionYear = getMovieProductionYear(item);
                if (normalizedTitle && productionYear) contentKey = String(item.type || "") + "|title|" + normalizedTitle + "|" + productionYear;
            }
            if (contentKey && byContent[contentKey]) continue;
            if (contentKey) byContent[contentKey] = true;
            result.push(item);
        }
        return result;
    }

    function parseMovieYearFromValue(value) {
        var match = String(value == null ? "" : value).match(/(?:19|20)\d{2}/);
        if (!match) return 0;
        var year = parseInt(match[0], 10);
        return year >= 1900 && year <= 2099 ? year : 0;
    }

    function getMovieProductionYear(item) {
        if (!item) return 0;
        var explicitYear = parseMovieYearFromValue(item.year || item.productionYear);
        if (explicitYear) return explicitYear;

        var description = String(item.description || "");
        var labeled = description.match(/(?:nÄƒm\s*(?:sáº£n\s*xuáº¥t|phÃ¡t\s*hÃ nh|khá»Ÿi\s*chiáº¿u)|release\s*year)[^0-9]{0,24}((?:19|20)\d{2})/i);
        if (labeled) return parseInt(labeled[1], 10);
        var originalTitle = description.match(/(?:tá»±a\s*gá»‘c|original\s*title)[\s\S]{0,150}?\(((?:19|20)\d{2})\)/i);
        if (originalTitle) return parseInt(originalTitle[1], 10);
        var titleYear = String(item.name || item.title || "").match(/\(((?:19|20)\d{2})\)/);
        if (titleYear) return parseInt(titleYear[1], 10);

        var fields = [item.releaseInfo, item.releaseDate, item.released, item.premiered, item.firstAired];
        for (var i = 0; i < fields.length; i++) {
            var year = parseMovieYearFromValue(fields[i]);
            if (year) return year;
        }
        return 0;
    }

    function sortMovieItemsByProductionYear(items) {
        var source = Array.isArray(items) ? items : [];
        var decorated = [];
        for (var i = 0; i < source.length; i++) decorated.push({ item: source[i], year: getMovieProductionYear(source[i]), index: i });
        decorated.sort(function (a, b) {
            if (a.year !== b.year) return b.year - a.year;
            return a.index - b.index;
        });
        var result = [];
        for (var j = 0; j < decorated.length; j++) result.push(decorated[j].item);
        return result;
    }

    function isPrimaryMovieTvCatalog(catalog) {
        if (!catalog || catalog.type !== "tv") return false;
        var tvNumber = 0;
        for (var i = 0; i < movieCatalogs.length; i++) {
            if (movieCatalogs[i] && movieCatalogs[i].type === "tv") tvNumber++;
            if (movieCatalogs[i] === catalog || (movieCatalogs[i] && movieCatalogs[i].id === catalog.id && movieCatalogs[i].type === catalog.type)) return tvNumber === 1;
        }
        return false;
    }

    function getMovieTvValidationKey(item) {
        return String(movieBaseUrl || "") + "|tv|" + String((item && item.id) || "");
    }

    function probeMovieLiveStreamUrl(url, done) {
        if (!isValidMovieTargetUrl(url)) { done(false); return; }
        if (movieBaseUrl && url.indexOf(movieBaseUrl + "/tv-live/") === 0) { done(true); return; }
        var xhr = new XMLHttpRequest();
        var finished = false;
        var timer = null;
        var isHls = /\.m3u8(?:\?|$)/i.test(url);
        function finish(ok) {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            done(!!ok);
        }
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status < 200 || xhr.status >= 300) { finish(false); return; }
            if (!isHls) { finish(true); return; }
            finish(String(xhr.responseText || "").indexOf("#EXTM3U") !== -1);
        };
        xhr.onerror = function () { finish(false); };
        xhr.ontimeout = function () { finish(false); };
        try {
            xhr.open(isHls ? "GET" : "HEAD", url, true);
            xhr.timeout = MOVIE_TV_VALIDATION_TIMEOUT;
            timer = setTimeout(function () { try { xhr.abort(); } catch (e) {} finish(false); }, MOVIE_TV_VALIDATION_TIMEOUT + 300);
            xhr.send();
        } catch (e) { finish(false); }
    }

    function validateMovieTvItem(item, done) {
        if (!item || !item.id) { done(false, []); return; }
        var cacheKey = getMovieTvValidationKey(item);
        var cached = movieTvStreamValidationCache[cacheKey];
        if (cached && Date.now() - cached.updatedAt <= MOVIE_TV_VALIDATION_TTL) { done(cached.active, cached.streams || []); return; }
        fetchMovieStreamsShared("tv", item.id, function (streams) {
            var validStreams = [];
            for (var i = 0; i < streams.length; i++) if (streams[i] && typeof streams[i].url === "string" && isValidMovieTargetUrl(streams[i].url)) validStreams.push(streams[i]);
            if (!validStreams.length) {
                movieTvStreamValidationCache[cacheKey] = { updatedAt: Date.now(), active: false, streams: [] };
                done(false, []);
                return;
            }
            var probeLimit = Math.min(validStreams.length, 4);
            function probeNext(index) {
                if (index >= probeLimit) {
                    movieTvStreamValidationCache[cacheKey] = { updatedAt: Date.now(), active: false, streams: validStreams };
                    done(false, validStreams);
                    return;
                }
                probeMovieLiveStreamUrl(validStreams[index].url, function (active) {
                    if (!active) { probeNext(index + 1); return; }
                    var ordered = [validStreams[index]];
                    for (var streamIndex = 0; streamIndex < validStreams.length; streamIndex++) if (streamIndex !== index) ordered.push(validStreams[streamIndex]);
                    movieTvStreamValidationCache[cacheKey] = { updatedAt: Date.now(), active: true, streams: ordered };
                    done(true, ordered);
                });
            }
            probeNext(0);
        }, function () {
            movieTvStreamValidationCache[cacheKey] = { updatedAt: Date.now(), active: false, streams: [] };
            done(false, []);
        });
    }

    function validateMovieTvCatalogItems(items, token, done) {
        var list = Array.isArray(items) ? items : [];
        if (!list.length) { done([]); return; }
        var results = new Array(list.length);
        var nextIndex = 0;
        var active = 0;
        var completed = 0;
        var lastProgressUpdateAt = 0;
        function launchMore() {
            if (token !== movieCatalogLoadToken) return;
            while (active < MOVIE_TV_VALIDATION_CONCURRENCY && nextIndex < list.length) {
                (function (itemIndex) {
                    active++;
                    validateMovieTvItem(list[itemIndex], function (available, streams) {
                        active--;
                        completed++;
                        if (available) {
                            list[itemIndex]._bintvTvValidatedStreams = streams;
                            results[itemIndex] = list[itemIndex];
                        }
                        if (token !== movieCatalogLoadToken) return;
                        var progressNow = Date.now();
                        if (completed >= list.length || progressNow - lastProgressUpdateAt >= 120) {
                            lastProgressUpdateAt = progressNow;
                            showMovieStatus("Äang kiá»ƒm tra link truyá»n hÃ¬nh " + completed + "/" + list.length + "â€¦", false);
                        }
                        if (completed >= list.length) {
                            var availableItems = [];
                            for (var i = 0; i < results.length; i++) if (results[i]) availableItems.push(results[i]);
                            done(availableItems);
                            return;
                        }
                        launchMore();
                    });
                })(nextIndex++);
            }
        }
        launchMore();
    }

    function prepareClassifiedMovieCatalog(catalog, metas, token, done, onProgress) {
        var sourceKey = getMovieCatalogSourceKey(catalog);
        var candidates = Array.isArray(metas) ? metas.slice(0) : [];
        if (!catalog || (catalog.type !== "movie" && catalog.type !== "series")) { done(candidates); return; }

        function classifyCandidates() {
            classifyMovieItems(candidates, catalog.type, token, function (classified) {
                if (token !== movieCatalogLoadToken) return;
                var visible = [];
                var reclassifiedSeries = [];
                for (var i = 0; i < classified.length; i++) {
                    var item = classified[i];
                    if (!item) continue;
                    if (item.type === catalog.type) visible.push(item);
                    if (item.type === "series") reclassifiedSeries.push(item);
                }
                if (sourceKey) movieReclassifiedSeriesBySource[sourceKey] = dedupeMovieItems(reclassifiedSeries);
                if (catalog.type === "series" && sourceKey && movieReclassifiedSeriesBySource[sourceKey]) {
                    visible = visible.concat(movieReclassifiedSeriesBySource[sourceKey]);
                }
                visible = sortMovieItemsByProductionYear(dedupeMovieItems(visible));
                cacheProcessedMovieCatalog(catalog, visible, movieBaseUrl);
                done(visible);
            }, function (results) {
                // Tiáº¿n Ä‘á»™: bÃ¡o danh má»¥c phim Ä‘Ã£ xÃ¡c minh (Ä‘Ãºng loáº¡i) Ä‘á»ƒ hiá»ƒn thá»‹ dáº§n
                if (!onProgress) return;
                var partial = [];
                for (var partialIndex = 0; partialIndex < results.length; partialIndex++) {
                    var partialItem = results[partialIndex];
                    if (!partialItem) continue;
                    if (partialItem.type === catalog.type) partial.push(partialItem);
                }
                onProgress(partial);
            });
        }

        if (catalog.type !== "movie" && catalog.type !== "series") { classifyCandidates(); return; }
        var pairedType = catalog.type === "series" ? "movie" : "series";
        var pairedCatalog = findPairedMovieCatalog(catalog, pairedType);
        if (!pairedCatalog) { classifyCandidates(); return; }
        var cachedPairedMetas = getCachedMovieCatalogMetas(pairedCatalog);
        if (cachedPairedMetas !== null) {
            candidates = candidates.concat(cachedPairedMetas);
            classifyCandidates();
            return;
        }
        fetchMovieCatalogShared(pairedCatalog, movieBaseUrl, function (pairedMetas) {
            if (token !== movieCatalogLoadToken) return;
            candidates = candidates.concat(pairedMetas);
            classifyCandidates();
        }, function () { if (token === movieCatalogLoadToken) classifyCandidates(); });
    }

    function renderMovieCatalogs() {
        var container = document.getElementById("bintv-movie-catalogs");
        movieCatalogRowElements = [];
        movieLastCatalogFocusIndex = -1;
        movieLastSelectedCatalogIndex = -1;
        if (movieLastFocusArea === "catalogs") movieLastFocusArea = "";
        if (!container) return;
        container.innerHTML = "";
        var lastType = "";
        for (var i = 0; i < movieCatalogs.length; i++) {
            var currentType = movieCatalogs[i] && movieCatalogs[i].type;
            if (!isMergedMovieCatalog(movieCatalogs[i]) && currentType !== lastType) {
                var heading = document.createElement("div");
                heading.className = "movie-catalog-group-title";
                heading.textContent = getMovieCatalogTypeLabel(movieCatalogs[i]);
                container.appendChild(heading);
            }
            lastType = currentType;
            (function (catalogIndex) {
                var catalog = movieCatalogs[catalogIndex];
                var row = document.createElement("div");
                row.className = "movie-catalog-row";
                row.textContent = isMergedMovieCatalog(catalog) ? (catalog.name || getMovieCatalogTypeLabel(catalog)) : "Nguá»“n " + getMovieCatalogSourceNumber(catalogIndex);
                row.addEventListener("click", function () {
                    movieBrowserFocusArea = "catalogs";
                    movieCatalogIndex = catalogIndex;
                    loadMovieCatalog(catalogIndex, 0);
                });
                movieCatalogRowElements[catalogIndex] = row;
                container.appendChild(row);
            })(i);
        }
        updateMovieBrowserFocus();
    }

    function renderMovieFilters() {
        var buttons = movieFilterButtonElements;
        if (!buttons || !buttons.length) {
            buttons = document.querySelectorAll("#bintv-movie-filters .movie-filter-button");
            movieFilterButtonElements = buttons;
        }
        for (var i = 0; i < buttons.length; i++) {
            var mode = buttons[i].getAttribute("data-movie-filter") || "all";
            var isActive = mode === "filter-menu" ? movieFilterMode !== "all" : mode === movieFilterMode;
            buttons[i].classList.toggle("active", isActive);
            buttons[i].classList.toggle("focus", movieBrowserFocusArea === "filters" && i === movieFilterIndex);
        }
        // NÃºt "Lá»c Phim" hiá»ƒn thá»‹ tÃªn bá»™ lá»c Ä‘ang báº­t (VD: Ä‘ang lá»c Mavel thÃ¬ hiá»‡n "Mavel")
        var filterMenuButton = document.getElementById("bintv-movie-filter-menu-button");
        if (filterMenuButton) {
            var activeFilterLabel = "";
            for (var optionIndex = 0; optionIndex < MOVIE_FILTER_MENU_OPTIONS.length; optionIndex++) {
                if (MOVIE_FILTER_MENU_OPTIONS[optionIndex].mode === movieFilterMode) { activeFilterLabel = MOVIE_FILTER_MENU_OPTIONS[optionIndex].label; break; }
            }
            filterMenuButton.textContent = (movieFilterMode !== "all" && activeFilterLabel) ? activeFilterLabel : "Lá»c Phim";
        }
        var searchButton = document.getElementById("bintv-movie-search-button");
        if (searchButton) searchButton.classList.toggle("focus", movieBrowserFocusArea === "search");
    }

    function getMovieFilterMenuIndex(mode) {
        for (var i = 0; i < MOVIE_FILTER_MENU_OPTIONS.length; i++) if (MOVIE_FILTER_MENU_OPTIONS[i].mode === mode) return i;
        return 0;
    }

    function renderMovieFilterMenu() {
        var list = document.getElementById("bintv-movie-filter-menu-list");
        if (!list) return;
        list.innerHTML = "";
        for (var i = 0; i < MOVIE_FILTER_MENU_OPTIONS.length; i++) {
            (function (optionIndex) {
                var option = MOVIE_FILTER_MENU_OPTIONS[optionIndex];
                var row = document.createElement("div");
                row.className = "movie-filter-menu-option";
                row.textContent = option.label;
                row.classList.toggle("active", option.mode === movieFilterMode);
                row.classList.toggle("focus", optionIndex === movieFilterMenuIndex);
                row.addEventListener("click", function () { movieFilterMenuIndex = optionIndex; selectMovieFilterMenuItem(); });
                list.appendChild(row);
            })(i);
        }
    }

    function openMovieFilterMenu() {
        if (!movieBrowserOpen || moviePlayerOpen || movieSearchOpen || movieEpisodeOpen) return;
        movieFilterMenuOpen = true;
        movieFilterMenuIndex = getMovieFilterMenuIndex(movieFilterMode);
        var menu = document.getElementById("bintv-movie-filter-menu");
        if (menu) menu.classList.add("show");
        renderMovieFilterMenu();
    }

    function closeMovieFilterMenu() {
        movieFilterMenuOpen = false;
        var menu = document.getElementById("bintv-movie-filter-menu");
        if (menu) menu.classList.remove("show");
        renderMovieFilters();
    }

    function selectMovieFilterMenuItem() {
        var option = MOVIE_FILTER_MENU_OPTIONS[movieFilterMenuIndex] || MOVIE_FILTER_MENU_OPTIONS[0];
        movieFilterMode = option.mode;
        movieFilterIndex = movieFilterMode === "all" ? 0 : 1;
        movieBrowserFocusArea = "filters";
        closeMovieFilterMenu();
        applyCurrentMovieFilter();
    }

    function setMovieSearchStatus(message, isError) {
        var status = document.getElementById("bintv-movie-search-status");
        if (!status) return;
        status.textContent = message || "";
        status.classList.toggle("error", !!isError);
    }

    function syncMovieSearchInputValue() {
        var input = document.getElementById("bintv-movie-search-input");
        if (input) movieSearchQuery = input.value || "";
        return movieSearchQuery;
    }

    function finishMovieSearchKeyboardInput() {
        var value = String(syncMovieSearchInputValue() || "").replace(/^\s+|\s+$/g, "");
        movieSearchEditing = false;
        if (!movieSearchOpen) return;
        movieSearchFocusIndex = value ? 2 : 1;
        updateMovieSearchFocus();
        if (value) setMovieSearchStatus('ÄÃ£ nháº­p: "' + value + '". Chá»n TÃ¬m kiáº¿m vÃ  nháº¥n OK', false);
        else setMovieSearchStatus("ChÆ°a cÃ³ ná»™i dung tÃ¬m kiáº¿m. HÃ£y chá»n BÃ n PhÃ­m Ä‘á»ƒ nháº­p láº¡i", true);
    }

    function isMovieSearchKeyboardEditing() {
        if (!movieSearchOpen || !movieSearchEditing) return false;
        var input = document.getElementById("bintv-movie-search-input");
        if (!input) return false;
        return !document.activeElement || document.activeElement === input || document.activeElement === document.body;
    }

    function setMovieRecognizedSearchText(text) {
        text = String(text || "").replace(/^\s+|\s+$/g, "");
        if (!text || !movieSearchOpen) return false;
        movieSearchQuery = text;
        movieSearchEditing = false;
        movieSearchFocusIndex = 2;
        var input = document.getElementById("bintv-movie-search-input");
        if (input) input.value = text;
        updateMovieSearchFocus();
        setMovieSearchStatus('ÄÃ£ nháº­n dáº¡ng: "' + text + '". Chá»n TÃ¬m kiáº¿m vÃ  nháº¥n OK', false);
        return true;
    }

    function updateMovieSearchFocus() {
        var controls = [
            document.getElementById("bintv-movie-search-input"),
            document.getElementById("bintv-movie-search-keyboard"),
            document.getElementById("bintv-movie-search-submit")
        ];
        for (var i = 0; i < controls.length; i++) if (controls[i]) controls[i].classList.toggle("focus", i === movieSearchFocusIndex);
    }

    function stopMovieVoiceSearch() {
        if (movieSearchRecognition) {
            try { movieSearchRecognition.abort(); } catch (e) {}
            movieSearchRecognition = null;
        }
        if (movieSearchVoiceClient) {
            try {
                if (movieSearchVoiceListenerId != null) movieSearchVoiceClient.removeResultListener(movieSearchVoiceListenerId);
            } catch (removeError) {}
            try { movieSearchVoiceClient.unsetCommandList("FOREGROUND"); } catch (unsetError) {}
        }
        movieSearchVoiceClient = null;
        movieSearchVoiceListenerId = null;
    }

    function openMovieSearch() {
        if (!movieBrowserOpen || moviePlayerOpen || movieEpisodeOpen) return;
        ensureMovieExperienceUI();
        movieSearchOpen = true;
        movieSearchEditing = false;
        movieSearchFocusIndex = 1;
        var overlay = document.getElementById("bintv-movie-search");
        var input = document.getElementById("bintv-movie-search-input");
        applyVietnameseMovieImeHints(input);
        if (overlay) overlay.classList.add("show");
        if (input) input.value = movieSearchQuery || "";
        setMovieSearchStatus("Chá»n BÃ n PhÃ­m Ä‘á»ƒ nháº­p tÃªn phim, sau Ä‘Ã³ chá»n TÃ¬m kiáº¿m", false);
        updateMovieSearchFocus();
    }

    function closeMovieSearch() {
        movieSearchOpen = false;
        movieSearchEditing = false;
        stopMovieVoiceSearch();
        var overlay = document.getElementById("bintv-movie-search");
        var input = document.getElementById("bintv-movie-search-input");
        if (overlay) overlay.classList.remove("show");
        if (input) try { input.blur(); } catch (e) {}
        updateMovieBrowserFocus();
    }

    function buildMovieCatalogSearchUrl(catalog, query) {
        return movieBaseUrl + "/catalog/" + encodeURIComponent(catalog.type) + "/" + encodeURIComponent(catalog.id) + "/search=" + encodeURIComponent(query) + ".json";
    }

    function movieCatalogSupportsSearch(catalog) {
        if (!catalog || (catalog.type !== "movie" && catalog.type !== "series")) return false;
        if (!Array.isArray(catalog.extra) || catalog.extra.length === 0) return true;
        for (var i = 0; i < catalog.extra.length; i++) if (catalog.extra[i] && catalog.extra[i].name === "search") return true;
        return false;
    }

    function normalizeMovieSearchText(value) {
        var text = String(value || "").toLowerCase();
        try { if (text.normalize) text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
        return text.replace(/Ä‘/g, "d").replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "").replace(/\s+/g, " ");
    }

    function buildMovieSearchQueryVariants(query) {
        var original = String(query || "").replace(/^\s+|\s+$/g, "");
        var normalized = normalizeMovieSearchText(original);
        var variants = [];
        var seen = {};
        function addVariant(value) {
            value = String(value || "").replace(/^\s+|\s+$/g, "");
            if (!value || seen[value.toLowerCase()]) return;
            seen[value.toLowerCase()] = true;
            variants.push(value);
        }
        addVariant(original);
        addVariant(normalized);
        if (normalized.indexOf("phim ") === 0) addVariant(normalized.substring(5));
        return variants;
    }

    function rankMovieSearchResults(items, query) {
        var normalizedQuery = normalizeMovieSearchText(query);
        var queryWords = normalizedQuery ? normalizedQuery.split(" ") : [];
        var ranked = [];
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item || !item.id) continue;
            var title = normalizeMovieSearchText(item.name || item.title || "");
            var allWords = queryWords.length > 0;
            for (var wordIndex = 0; wordIndex < queryWords.length; wordIndex++) if (title.indexOf(queryWords[wordIndex]) === -1) { allWords = false; break; }
            var score = 20;
            if (title === normalizedQuery) score = 0;
            else if (title.indexOf(normalizedQuery) === 0) score = 1;
            else if (normalizedQuery && title.indexOf(normalizedQuery) !== -1) score = 2;
            else if (allWords) score = 3;
            ranked.push({ item: item, score: score, order: i });
        }
        ranked.sort(function (a, b) { return a.score === b.score ? a.order - b.order : a.score - b.score; });
        var matched = [];
        var fallback = [];
        for (var j = 0; j < ranked.length; j++) {
            if (ranked[j].score < 20) matched.push(ranked[j].item);
            else fallback.push(ranked[j].item);
        }
        var result = matched.length ? matched : fallback;
        return result.slice(0, MOVIE_SEARCH_MAX_RESULTS);
    }

    function dedupeMovieSearchResults(items) {
        var result = [];
        var positions = {};
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item || !item.id) continue;
            var key = String(item.id);
            if (positions[key] == null) {
                positions[key] = result.length;
                result.push(item);
            } else if (item.type === "series" && result[positions[key]].type !== "series") {
                result[positions[key]] = item;
            }
        }
        return result;
    }

    function showMovieSearchResults(query, items, token) {
        if (token !== movieSearchToken || !movieBrowserOpen) return;
        var results = rankMovieSearchResults(dedupeMergedMovieItems(dedupeMovieSearchResults(items)), query);
        movieSearchResultsActive = true;
        movieSearchQuery = query;
        movieFilterToken++;
        movieFilterInProgress = false;
        movieFilterMode = "all";
        movieFilterIndex = 0;
        movieAllItems = results;
        movieItems = results;
        movieItemIndex = 0;
        movieBrowserFocusArea = results.length ? "items" : "search";
        var title = document.getElementById("bintv-movie-catalog-title");
        if (title) title.textContent = 'Káº¿t quáº£: "' + query + '"';
        closeMovieSearch();
        renderMovieItems();
        updateMovieBrowserFocus();
        showMovieStatus(results.length ? results.length + " káº¿t quáº£ tÃ¬m kiáº¿m" : "KhÃ´ng tÃ¬m tháº¥y phim phÃ¹ há»£p", results.length === 0);
    }

    function executeMovieSearch(query) {
        query = String(query || "").replace(/^\s+|\s+$/g, "");
        if (!query) { setMovieSearchStatus("HÃ£y nÃ³i hoáº·c nháº­p tÃªn phim cáº§n tÃ¬m", true); return; }
        if (!movieCatalogs.length) { setMovieSearchStatus("CÃ¡c nguá»“n phim Ä‘ang Ä‘Æ°á»£c táº£i, vui lÃ²ng thá»­ láº¡i", true); return; }
        movieSearchQuery = query;
        movieSearchReturnCatalogIndex = movieCatalogIndex;
        var token = ++movieSearchToken;
        var catalogs = [];
        var searchableCatalogs = expandMergedMovieCatalogs(movieCatalogs);
        for (var i = 0; i < searchableCatalogs.length; i++) if (movieCatalogSupportsSearch(searchableCatalogs[i])) catalogs.push(searchableCatalogs[i]);
        if (catalogs.length === 0) { setMovieSearchStatus("Nguá»“n phim hiá»‡n táº¡i khÃ´ng há»— trá»£ tÃ¬m kiáº¿m", true); return; }
        var queryVariants = buildMovieSearchQueryVariants(query);
        setMovieSearchStatus('Äang tÃ¬m "' + query + '" trÃªn ' + catalogs.length + " nguá»“nâ€¦", false);
        var results = [];
        var tasks = [];
        for (var catalogIndex = 0; catalogIndex < catalogs.length; catalogIndex++) {
            var cachedCatalog = getProcessedMovieCatalogEntry(catalogs[catalogIndex], movieBaseUrl);
            if (cachedCatalog && Array.isArray(cachedCatalog.items)) results = results.concat(cachedCatalog.items);
            for (var variantIndex = 0; variantIndex < queryVariants.length; variantIndex++) tasks.push({ catalog: catalogs[catalogIndex], query: queryVariants[variantIndex] });
        }
        var nextIndex = 0;
        var active = 0;
        var completed = 0;

        function finishTask() {
            active--;
            completed++;
            if (token !== movieSearchToken) return;
            if (completed >= tasks.length) { showMovieSearchResults(query, results, token); return; }
            launchNext();
        }

        function launchNext() {
            if (token !== movieSearchToken) return;
            while (active < MOVIE_SEARCH_CONCURRENCY && nextIndex < tasks.length) {
                (function (task) {
                    active++;
                    requestJson(buildMovieCatalogSearchUrl(task.catalog, task.query), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
                        var metas = data && Array.isArray(data.metas) ? data.metas : [];
                        for (var resultIndex = 0; resultIndex < metas.length; resultIndex++) {
                            if (!metas[resultIndex].type) metas[resultIndex].type = task.catalog.type;
                            results.push(metas[resultIndex]);
                        }
                        finishTask();
                    }, function () { finishTask(); });
                })(tasks[nextIndex++]);
            }
        }
        if (tasks.length) launchNext();
        else showMovieSearchResults(query, results, token);
    }

    function submitMovieSearch() {
        var input = document.getElementById("bintv-movie-search-input");
        executeMovieSearch(input ? input.value : movieSearchQuery);
    }

    function clearMovieSearchResults() {
        if (!movieSearchResultsActive) return false;
        movieSearchToken++;
        movieSearchResultsActive = false;
        movieSearchQuery = "";
        movieBrowserFocusArea = "catalogs";
        if (movieCatalogs.length) {
            movieCatalogIndex = Math.max(0, Math.min(movieSearchReturnCatalogIndex, movieCatalogs.length - 1));
            loadMovieCatalog(movieCatalogIndex, 0);
        } else {
            movieItems = [];
            movieAllItems = [];
            renderMovieItems();
        }
        return true;
    }

    function hasTizenVoiceCapability(capability) {
        try {
            if (window.tizen && tizen.systeminfo && tizen.systeminfo.getCapability) return tizen.systeminfo.getCapability(capability) !== false;
        } catch (e) {}
        return true;
    }

    function startSamsungMovieVoiceInteraction() {
        if (!(window.webapis && webapis.voiceinteraction && webapis.voiceinteraction.setCallback && webapis.voiceinteraction.listen)) return false;
        if (!hasTizenVoiceCapability("http://tizen.org/feature/speech.control") || !hasTizenVoiceCapability("http://tizen.org/feature/microphone")) return false;
        try {
            var manager = webapis.voiceinteraction;
            manager.setCallback({
                onupdatestate: function () { return moviePlayerOpen ? "Player" : (movieSearchOpen ? "Search" : (movieBrowserOpen ? "List" : "None")); },
                onsearch: function (searchTerm) {
                    if (!movieBrowserOpen || moviePlayerOpen) return false;
                    var title = "";
                    try { if (manager.getDataFromSearchTerm) title = manager.getDataFromSearchTerm(searchTerm, "search_term_title") || ""; } catch (parseError) {}
                    if (!title && typeof searchTerm === "string") title = searchTerm;
                    if (!title && searchTerm && typeof searchTerm === "object") title = searchTerm.title || searchTerm.searchTerm || searchTerm.query || searchTerm.to || "";
                    return title ? setMovieRecognizedSearchText(title) : false;
                },
                ontitleselection: function (title) {
                    if (!title || !movieBrowserOpen || !movieSearchOpen) return false;
                    return setMovieRecognizedSearchText(title);
                },
                onrequestcontentcontext: function () {
                    try {
                        var contexts = [];
                        for (var i = 0; i < movieItems.length && i < 50; i++) {
                            contexts.push(manager.buildVoiceInteractionContentContextItem(i % 5, Math.floor(i / 5), movieItems[i].name || "Phim", [], i === movieItemIndex));
                        }
                        return manager.buildVoiceInteractionContentContextResponse(contexts);
                    } catch (contextError) { return "[]"; }
                }
            });
            manager.listen();
            setMovieSearchStatus("Äang chá» giá»ng nÃ³i â€” Nháº¥n giá»¯ nÃºt Micro trÃªn remote Samsung vÃ  nÃ³i tÃªn phim", false);
            return true;
        } catch (e) { return false; }
    }

    function startTizenMovieVoiceControl() {
        if (!(window.tizen && tizen.voicecontrol && tizen.VoiceControlCommand)) return false;
        try {
            var client = tizen.voicecontrol.getVoiceControlClient();
            var commands = [];
            var seen = {};
            for (var i = 0; i < movieItems.length && commands.length < 100; i++) {
                var title = String(movieItems[i].name || "").replace(/^\s+|\s+$/g, "");
                if (title && !seen[title]) { seen[title] = true; commands.push(new tizen.VoiceControlCommand(title, "FOREGROUND")); }
            }
            if (!commands.length) return false;
            client.setCommandList(commands, "FOREGROUND");
            movieSearchVoiceClient = client;
            movieSearchVoiceListenerId = client.addResultListener(function (event, list, result) {
                if (event !== "SUCCESS" || !result || !movieSearchOpen) return;
                setMovieRecognizedSearchText(result);
            });
            var language = "";
            try { language = String(client.getCurrentLanguage() || ""); } catch (languageError) {}
            setMovieSearchStatus(language.toLowerCase().indexOf("vi") === 0 ? "Giá»¯ nÃºt micro trÃªn Ä‘iá»u khiá»ƒn vÃ  nÃ³i tÃªn phim" : "Giá»¯ nÃºt micro vÃ  nÃ³i. NÃªn Ä‘áº·t ngÃ´n ngá»¯ nháº­n diá»‡n cá»§a TV lÃ  Tiáº¿ng Viá»‡t", false);
            return true;
        } catch (e) { return false; }
    }

    function focusMovieSearchKeyboard(isFallback) {
        movieSearchFocusIndex = 0;
        updateMovieSearchFocus();
        var input = document.getElementById("bintv-movie-search-input");
        if (input) {
            applyVietnameseMovieImeHints(input);
            try { input.focus(); input.click(); } catch (e) {}
            refreshVietnameseMovieImeLanguage(input);
        }
        if (isFallback) setMovieSearchStatus("KhÃ´ng tÃ¬m tháº¥y nháº­n diá»‡n giá»ng nÃ³i tÆ°Æ¡ng thÃ­ch. HÃ£y nháº­p tÃªn phim báº±ng bÃ n phÃ­m TV", true);
        else setMovieSearchStatus("ÄÃ£ yÃªu cáº§u bÃ n phÃ­m Samsung dÃ¹ng Tiáº¿ng Viá»‡t. Nháº­p tÃªn phim rá»“i chá»n TÃ¬m kiáº¿m", false);
    }

    function startMovieVoiceSearch() {
        if (!movieSearchOpen) return;
        stopMovieVoiceSearch();
        if (startSamsungMovieVoiceInteraction()) return;
        if (startTizenMovieVoiceControl()) return;
        var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            try {
                var recognition = new SpeechRecognition();
                movieSearchRecognition = recognition;
                recognition.lang = "vi-VN";
                recognition.continuous = false;
                recognition.interimResults = true;
                recognition.maxAlternatives = 3;
                var finalTranscript = "";
                recognition.onstart = function () { setMovieSearchStatus("Äang ngheâ€¦ HÃ£y nÃ³i tÃªn phim báº±ng tiáº¿ng Viá»‡t", false); };
                recognition.onresult = function (event) {
                    var transcript = "";
                    for (var i = event.resultIndex || 0; i < event.results.length; i++) {
                        var value = event.results[i][0] ? event.results[i][0].transcript : "";
                        transcript += value;
                        if (event.results[i].isFinal) finalTranscript += value;
                    }
                    if (finalTranscript.replace(/^\s+|\s+$/g, "")) setMovieRecognizedSearchText(finalTranscript);
                    else {
                        var input = document.getElementById("bintv-movie-search-input");
                        if (input) input.value = transcript;
                        setMovieSearchStatus('Äang nghe: "' + transcript + '"', false);
                    }
                };
                recognition.onerror = function (event) {
                    if (!movieSearchOpen) return;
                    var error = String((event && event.error) || "");
                    setMovieSearchStatus(error === "not-allowed" ? "TV chÆ°a cáº¥p quyá»n sá»­ dá»¥ng micro" : "KhÃ´ng nháº­n Ä‘Æ°á»£c giá»ng nÃ³i. HÃ£y thá»­ láº¡i hoáº·c nháº­p tÃªn phim", true);
                };
                recognition.onend = function () {
                    if (movieSearchRecognition === recognition) movieSearchRecognition = null;
                    if (!movieSearchOpen) return;
                    if (finalTranscript.replace(/^\s+|\s+$/g, "")) setMovieRecognizedSearchText(finalTranscript);
                    else setMovieSearchStatus("KhÃ´ng nghe rÃµ tÃªn phim. HÃ£y nháº¥n nÃºt Micro Ä‘á»ƒ thá»­ láº¡i", true);
                };
                recognition.start();
                return;
            } catch (speechError) { movieSearchRecognition = null; }
        }
        focusMovieSearchKeyboard(true);
    }

    function activateMovieSearchControl() {
        if (movieSearchFocusIndex === 0 || movieSearchFocusIndex === 1) {
            focusMovieSearchKeyboard(false);
            return;
        }
        submitMovieSearch();
    }

    function resolveMovieFilterContext(item, done) {
        if (!item || !item.id || !item.type) { done(null); return; }
        if (item.type !== "series") {
            done({ id: item.id, videoId: item.id, type: item.type, name: item.name, releaseInfo: item.releaseInfo, imdb_id: item.imdb_id || item.imdbId });
            return;
        }
        requestJson(buildMovieResourceUrl("meta", item.type, item.id), MOVIE_REQUEST_TIMEOUT, function (data) {
            var meta = data && data.meta ? data.meta : item;
            var videos = meta && Array.isArray(meta.videos) ? meta.videos : [];
            var episode = videos.length ? videos[0] : null;
            done({
                id: meta.id || item.id,
                videoId: episode && episode.id ? episode.id : item.id,
                type: "series",
                name: meta.name || item.name,
                releaseInfo: meta.releaseInfo || item.releaseInfo,
                imdb_id: meta.imdb_id || meta.imdbId || item.imdb_id || item.imdbId,
                season: episode && episode.season,
                episode: episode && episode.episode
            });
        }, function () { done(null); });
    }

    function isNarratedMovieStream(stream) {
        if (!stream) return false;
        var hints = stream.behaviorHints || {};
        var values = [stream.audioLanguage, stream.audioLanguages, stream.language, stream.languages, hints.audioLanguage, hints.audioLanguages, hints.language, hints.languages, stream.title, stream.name];
        var text = values.join(" ").toLowerCase();
        return text.indexOf("thuyáº¿t minh") !== -1 || text.indexOf("thuyet minh") !== -1 ||
            text.indexOf("lá»“ng tiáº¿ng") !== -1 || text.indexOf("long tieng") !== -1 ||
            text.indexOf("vietnamese audio") !== -1 || text.indexOf("audio vi") !== -1 ||
            text.indexOf("dubbed vi") !== -1;
    }

    function probeNarratedMovieItem(item, done) {
        resolveMovieFilterContext(item, function (context) {
            if (!context || !context.videoId) { done(false); return; }
            requestJson(buildMovieResourceUrl("stream", context.type, context.videoId), MOVIE_REQUEST_TIMEOUT, function (data) {
                var streams = data && Array.isArray(data.streams) ? data.streams : [];
                for (var i = 0; i < streams.length; i++) {
                    if (isNarratedMovieStream(streams[i])) { done(true); return; }
                }
                done(false);
            }, function () { done(false); });
        });
    }

    function collectAvailableFilterSubtitleSources(token, done) {
        var available = [];
        function checkSource(sourceIndex, attempt) {
            if (token !== movieFilterToken) return;
            if (sourceIndex >= MOVIE_SUBTITLE_SOURCES.length) { done(available); return; }
            var source = MOVIE_SUBTITLE_SOURCES[sourceIndex];
            var maxAttempts = source.maxAttempts || 1;
            var url = source.manifestUrl + (source.manifestUrl.indexOf("?") === -1 ? "?" : "&") + "_=" + Date.now();
            requestJson(url, MOVIE_SUBTITLE_TIMEOUT, function (manifest) {
                if (token !== movieFilterToken) return;
                if (manifest && manifest.resources) available.push(source);
                checkSource(sourceIndex + 1, 1);
            }, function () {
                if (token !== movieFilterToken) return;
                if (attempt < maxAttempts) checkSource(sourceIndex, attempt + 1);
                else checkSource(sourceIndex + 1, 1);
            });
        }
        checkSource(0, 1);
    }

    function probeVietsubMovieItem(item, availableSources, done) {
        resolveMovieFilterContext(item, function (context) {
            if (!context) { done(false); return; }
            resolveMovieSubtitleId(context, function (resolvedSubtitleId) {
                var requestId = resolvedSubtitleId || getSubtitleContextId(context);
                if (!requestId) { done(false); return; }
                function checkSource(sourceIndex) {
                    if (sourceIndex >= availableSources.length) { done(false); return; }
                    var source = availableSources[sourceIndex];
                    requestJson(buildSubtitleSourceRequestUrl(source, requestId, context), MOVIE_SUBTITLE_TIMEOUT, function (data) {
                        if (getVietnameseSubtitleOptions(source, data).length > 0) done(true);
                        else checkSource(sourceIndex + 1);
                    }, function () { checkSource(sourceIndex + 1); });
                }
                checkSource(0);
            });
        });
    }

    function getMovieCatalogGenreOptions(catalog, mode) {
        if (!catalog || !Array.isArray(catalog.extra)) return [];
        var options = [];
        for (var i = 0; i < catalog.extra.length; i++) {
            var extra = catalog.extra[i];
            if (!extra || extra.name !== "genre" || !Array.isArray(extra.options)) continue;
            for (var optionIndex = 0; optionIndex < extra.options.length; optionIndex++) {
                var option = String(extra.options[optionIndex] || "");
                var normalized = normalizeMovieSearchText(option);
                if (mode === "vietnam" && normalized === "quoc gia viet nam") options.push(option);
                else if (mode === "china" && (normalized === "quoc gia trung quoc" || normalized === "the loai trung quoc")) options.push(option);
                else if (mode === "korea" && normalized === "quoc gia han quoc") options.push(option);
                else if (mode === "western" && (normalized === "quoc gia au my" || normalized === "quoc gia my")) options.push(option);
                else if (mode === "cinema" && (normalized === "danh muc phim chieu rap" || normalized.indexOf("the loai dien anh ") === 0)) options.push(option);
            }
        }
        if (options.length || mode !== "cinema") return options.length > 1 && mode !== "cinema" ? [options[0]] : options;
        for (var extraIndex = 0; extraIndex < catalog.extra.length; extraIndex++) {
            var fallbackExtra = catalog.extra[extraIndex];
            if (!fallbackExtra || fallbackExtra.name !== "genre" || !Array.isArray(fallbackExtra.options)) continue;
            for (var fallbackIndex = 0; fallbackIndex < fallbackExtra.options.length; fallbackIndex++) {
                var fallbackOption = String(fallbackExtra.options[fallbackIndex] || "");
                if (normalizeMovieSearchText(fallbackOption) === "danh muc phim le") return [fallbackOption];
            }
        }
        return [];
    }

    function getVietnamCountryGenreOption(catalog) {
        var options = getMovieCatalogGenreOptions(catalog, "vietnam");
        return options.length ? options[0] : "";
    }

    function buildMovieCatalogGenreUrl(catalog, genre) {
        return movieBaseUrl + "/catalog/" + encodeURIComponent(catalog.type) + "/" + encodeURIComponent(catalog.id) + "/genre=" + encodeURIComponent(genre) + ".json";
    }

    function getMovieProductionCountryValues(item) {
        if (!item) return [];
        var fields = [item.country, item.countries, item.productionCountry, item.productionCountries, item.production_countries, item.originCountry, item.origin_country, item.countryOfOrigin];
        var values = [];
        for (var i = 0; i < fields.length; i++) {
            var field = fields[i];
            if (Array.isArray(field)) {
                for (var arrayIndex = 0; arrayIndex < field.length; arrayIndex++) {
                    var value = field[arrayIndex];
                    if (value && typeof value === "object") values.push(value.name || value.iso_3166_1 || value.code || "");
                    else values.push(value);
                }
            } else if (field && typeof field === "object") values.push(field.name || field.iso_3166_1 || field.code || "");
            else values.push(field);
        }
        return values;
    }

    function isMovieItemFromCountryMode(item, mode) {
        var values = getMovieProductionCountryValues(item);
        var westernNames = { us: true, usa: true, gb: true, gbr: true, uk: true, ca: true, can: true, au: true, aus: true, fr: true, fra: true, de: true, deu: true, es: true, esp: true, it: true, ita: true };
        for (var valueIndex = 0; valueIndex < values.length; valueIndex++) {
            var normalized = normalizeMovieSearchText(String(values[valueIndex] || ""));
            if (mode === "vietnam" && (normalized === "vn" || normalized === "vnm" || normalized === "viet nam" || normalized === "vietnam" || /(^| )viet nam( |$)/.test(normalized) || /(^| )vietnam( |$)/.test(normalized))) return true;
            if (mode === "china" && (normalized === "cn" || normalized === "chn" || normalized === "prc" || normalized === "trung quoc" || normalized === "china" || normalized === "mainland china" || normalized === "peoples republic of china" || normalized === "chinese")) return true;
            if (mode === "korea" && (normalized === "kr" || normalized === "kor" || normalized === "han quoc" || normalized === "south korea" || normalized === "korea" || normalized === "republic of korea")) return true;
            if (mode === "western" && (westernNames[normalized] || normalized === "au my" || normalized === "chau au" || normalized === "europe" || normalized === "my" || normalized === "hoa ky" || normalized === "united states" || normalized === "united kingdom" || normalized === "england" || normalized === "canada" || normalized === "australia" || normalized === "france" || normalized === "germany" || normalized === "spain" || normalized === "italy")) return true;
        }
        return false;
    }

    function isVietnamProducedMovieItem(item) {
        return isMovieItemFromCountryMode(item, "vietnam");
    }

    function appendMovieMetadataText(value, output, depth) {
        if (value == null || depth > 2) return;
        if (typeof value === "string" || typeof value === "number") { output.push(String(value)); return; }
        if (Array.isArray(value)) {
            for (var i = 0; i < value.length; i++) appendMovieMetadataText(value[i], output, depth + 1);
            return;
        }
        if (typeof value === "object") {
            var preferredKeys = ["name", "title", "description", "overview", "label", "keyword"];
            for (var keyIndex = 0; keyIndex < preferredKeys.length; keyIndex++) if (value[preferredKeys[keyIndex]] != null) appendMovieMetadataText(value[preferredKeys[keyIndex]], output, depth + 1);
        }
    }

    function getMovieMetadataFilterText(item) {
        if (!item) return "";
        var values = [];
        var fields = [item.name, item.title, item.originalTitle, item.original_title, item.description, item.overview, item.genres, item.genre, item.tags, item.keywords, item.studio, item.studios, item.network, item.networks, item.productionCompanies, item.production_companies, item.links, item.country, item.countries, item.productionCountries, item.production_countries, item.originCountry, item.origin_country];
        for (var i = 0; i < fields.length; i++) appendMovieMetadataText(fields[i], values, 0);
        return normalizeMovieSearchText(values.join(" "));
    }

    /* =====================================================
       QUY Táº®C Lá»ŒC NÃšT "MAVEL" (mode: marvel) - Báº¢N Má»šI
       Lá»c cÃ¡c phim thuá»™c 5 thÆ°Æ¡ng hiá»‡u:
       Marvel, DC, Disney, Sony, Star Wars
       ===================================================== */

    // Tá»« khÃ³a khá»›p á»Ÿ Báº¤T Ká»² trÆ°á»ng metadata nÃ o (tÃªn phim, mÃ´ táº£, hÃ£ng
    // sáº£n xuáº¥t, tá»« khÃ³a...): tÃªn thÆ°Æ¡ng hiá»‡u, studio vÃ  cÃ¡c cá»¥m tÃªn phim
    // Ä‘áº·c thÃ¹ khÃ´ng bá»‹ nháº§m vá»›i phim khÃ¡c.
    var MOVIE_BRAND_STRONG_KEYWORDS = [
        // Marvel
        "marvel", "marvels", "mavel", "mcu", "marvel studios", "marvel comics", "marvel films",
        "avengers", "iron man", "captain america", "black panther", "black widow", "spider man", "spiderman",
        "guardians of the galaxy", "ve binh dai ngan ha", "doctor strange", "deadpool", "wolverine",
        "x men", "xmen", "fantastic four", "bo tu sieu dang", "daredevil", "loki", "wandavision",
        "hawkeye", "moon knight", "she hulk", "thor", "hulk", "ant man", "eternals",
        "nguoi sat", "nguoi nhen", "bao den", "phu thuy toi thuong", "nguoi kien", "di nhan", "ms marvel", "dai uy marvel",
        // DC
        "dc comics", "dc universe", "dcu", "dc extended universe",
        "batman", "batgirl", "dark knight", "superman", "man of steel", "wonder woman",
        "aquaman", "green lantern", "justice league", "joker", "shazam", "suicide squad", "harley quinn", "gotham",
        // Disney
        "disney", "disney studios", "pixar",
        "lion king", "moana", "zootopia", "aladdin", "mulan", "tarzan", "pinocchio", "cinderella",
        "snow white", "little mermaid", "beauty and the beast", "jungle book", "hercules", "bambi",
        "dumbo", "pocahontas", "toy story", "finding nemo", "incredibles", "ratatouille", "wall e",
        "inside out", "monsters inc", "monsters university", "buzz lightyear", "tinker bell",
        "pirates of the caribbean", "mary poppins", "hocus pocus", "croods", "encanto", "turning red",
        "lilo and stitch", "winnie the pooh", "muppets", "high school musical", "hannah montana",
        "101 dalmatians", "hunchback of notre dame", "lady and the tramp", "emperor new groove", "alice in wonderland",
        // Sony
        "sony", "sony pictures", "jumanji", "men in black", "venom", "bad boys", "ghostbusters", "jack reacher",
        // Star Wars
        "star wars", "star war", "skywalker", "jedi", "darth vader", "darth sith", "chewbacca",
        "c3po", "bb8", "r2d2", "a new hope", "empire strikes back", "return of the jedi",
        "force awakens", "last jedi", "rise of skywalker", "phantom menace", "clone wars",
        "rogue one", "mandalorian", "obi wan", "ahsoka", "boba fett", "bad batch",
        "chien tranh gia cac vi sao"
    ];

    // Tá»« khÃ³a chá»‰ khá»›p trong TÃŠN PHIM (khÃ´ng khá»›p á»Ÿ mÃ´ táº£): cÃ¡c tá»« Ä‘Æ¡n
    // cÃ³ thá»ƒ xuáº¥t hiá»‡n trong mÃ´ táº£ cá»§a phim khÃ¡c nÃªn giá»›i háº¡n á»Ÿ tÃªn Ä‘á»ƒ
    // trÃ¡nh lá»c nháº§m.
    var MOVIE_BRAND_TITLE_KEYWORDS = [
        "frozen", "cars", "brave", "flash", "stitch", "pooh", "olaf", "dc"
    ];

    function buildBrandKeywordRegExp(keywords) {
        var terms = [];
        for (var i = 0; i < keywords.length; i++) {
            var term = String(keywords[i] || "").replace(/\s+/g, " ");
            if (term) terms.push(term);
        }
        return new RegExp("(^| )(" + terms.join("|") + ")( |$)");
    }

    var MOVIE_BRAND_STRONG_PATTERN = buildBrandKeywordRegExp(MOVIE_BRAND_STRONG_KEYWORDS);
    var MOVIE_BRAND_TITLE_PATTERN = buildBrandKeywordRegExp(MOVIE_BRAND_TITLE_KEYWORDS);

    function getMovieTitleFilterText(item) {
        if (!item) return "";
        var values = [];
        var fields = [item.name, item.title, item.originalTitle, item.original_title];
        for (var i = 0; i < fields.length; i++) appendMovieMetadataText(fields[i], values, 0);
        return normalizeMovieSearchText(values.join(" "));
    }

    function isMovieBrandItem(item) {
        var text = getMovieMetadataFilterText(item);
        if (!text) return false;
        if (MOVIE_BRAND_STRONG_PATTERN.test(text)) return true;
        var title = getMovieTitleFilterText(item);
        return !!title && MOVIE_BRAND_TITLE_PATTERN.test(title);
    }

    function classifyMovieFilterItems(items, fallbackType, token, done, onProgress) {
        var list = Array.isArray(items) ? items : [];
        if (list.length === 0) { done([]); return; }
        var results = new Array(list.length);
        var nextIndex = 0;
        var completed = 0;
        var active = 0;

        function launchMore() {
            if (token !== movieFilterToken) return;
            while (active < MOVIE_CLASSIFICATION_CONCURRENCY && nextIndex < list.length) {
                (function (itemIndex) {
                    active++;
                    classifyMovieItem(list[itemIndex], fallbackType, function (classified) {
                        active--;
                        completed++;
                        results[itemIndex] = classified;
                        if (token !== movieFilterToken) return;
                        if (completed >= list.length) { done(results); return; }
                        if (onProgress) { try { onProgress(results, completed, list.length); } catch (progressError) {} }
                        launchMore();
                    });
                })(nextIndex++);
            }
        }
        launchMore();
    }

    function runMovieGenreFilter(mode, token) {
        var catalog = movieCatalogs[movieCatalogIndex];
        if (!catalog) return;
        var catalogIdentity = getMovieCatalogIdentity(catalog, movieBaseUrl);
        var labels = {
            vietnam: { title: "Viá»‡t Nam", loading: "Äang lá»c phim sáº£n xuáº¥t táº¡i Viá»‡t Namâ€¦", unsupported: "Nguá»“n nÃ y khÃ´ng cung cáº¥p thÃ´ng tin quá»‘c gia Viá»‡t Nam" },
            china: { title: "Trung Quá»‘c", loading: "Äang lá»c phim Trung Quá»‘c vÃ  cá»‘t truyá»‡n Trung Hoaâ€¦", unsupported: "Nguá»“n nÃ y khÃ´ng cung cáº¥p thÃ´ng tin phim Trung Quá»‘c" },
            korea: { title: "HÃ n Quá»‘c", loading: "Äang lá»c phim HÃ n Quá»‘câ€¦", unsupported: "Nguá»“n nÃ y khÃ´ng cung cáº¥p thÃ´ng tin phim HÃ n Quá»‘c" },
            western: { title: "Ã‚u Má»¹", loading: "Äang lá»c phim Ã‚u Má»¹â€¦", unsupported: "Nguá»“n nÃ y khÃ´ng cung cáº¥p thÃ´ng tin phim Ã‚u Má»¹" },
            cinema: { title: "Äiá»‡n áº¢nh", loading: "Äang lá»c phim Äiá»‡n áº¢nhâ€¦", unsupported: "Nguá»“n nÃ y khÃ´ng cung cáº¥p danh má»¥c Äiá»‡n áº¢nh" }
        };
        var label = labels[mode] || labels.vietnam;

        function finishGenreFilter(items, sourceUnavailable) {
            if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
            movieItems = sortMovieItemsByProductionYear(isMergedMovieCatalog(catalog) ? dedupeMergedMovieItems(items || []) : dedupeMovieItems(items || []));
            movieItemIndex = 0;
            movieFilterInProgress = false;
            cacheMovieFilterResult(catalog, mode, movieItems, movieBaseUrl);
            renderMovieItems();
            if (movieItems.length) showMovieStatus(movieItems.length + " phim " + label.title, false);
            else showMovieStatus(sourceUnavailable ? label.unsupported : "KhÃ´ng tÃ¬m tháº¥y phim " + label.title, true);
        }

        function useLocalMetadata(sourceUnavailable) {
            var localMatches = [];
            for (var i = 0; i < movieAllItems.length; i++) {
                var item = movieAllItems[i];
                if (mode === "cinema" ? item && item.type === "movie" : mode === "china" ? isMovieItemFromCountryMode(item, "china") : isMovieItemFromCountryMode(item, mode)) localMatches.push(item);
            }
            finishGenreFilter(localMatches, sourceUnavailable && localMatches.length === 0);
        }

        if (isMergedMovieCatalog(catalog)) {
            if (mode === "cinema") { useLocalMetadata(false); return; }
            var mergedLocalMatches = [];
            for (var localIndex = 0; localIndex < movieAllItems.length; localIndex++) {
                var localItem = movieAllItems[localIndex];
                if (mode === "china" ? isMovieItemFromCountryMode(localItem, "china") : isMovieItemFromCountryMode(localItem, mode)) mergedLocalMatches.push(localItem);
            }
            var memberTasks = [];
            for (var memberIndex = 0; memberIndex < catalog._bintvMemberCatalogs.length; memberIndex++) {
                var memberCatalog = catalog._bintvMemberCatalogs[memberIndex];
                var memberOptions = getMovieCatalogGenreOptions(memberCatalog, mode);
                for (var memberOptionIndex = 0; memberOptionIndex < memberOptions.length; memberOptionIndex++) memberTasks.push({ catalog: memberCatalog, option: memberOptions[memberOptionIndex] });
            }
            if (!memberTasks.length) { finishGenreFilter(mergedLocalMatches, mergedLocalMatches.length === 0); return; }
            showMovieStatus(label.loading, false);
            var mergedPending = memberTasks.length;
            var mergedSuccessfulResponses = 0;
            var mergedMetas = [];
            var mergedMetasIds = {};
            var mergedDisplayQueued = false;
            var mergedTaskIndex = 0;
            var mergedActive = 0;

            // Hiá»ƒn thá»‹ ngay khi cÃ³ nguá»“n tráº£ vá» phim (gá»™p vá»›i phim khá»›p trong danh má»¥c Ä‘ang má»Ÿ)
            function queueMergedGenreDisplay() {
                if (mergedDisplayQueued) return;
                mergedDisplayQueued = true;
                setTimeout(function () {
                    mergedDisplayQueued = false;
                    if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                    var items = mergedLocalMatches.concat(mergedMetas);
                    if (!items.length) return;
                    movieItems = sortMovieItemsByProductionYear(dedupeMergedMovieItems(items));
                    movieItemIndex = 0;
                    renderMovieItems();
                    showMovieStatus(movieItems.length + " phim " + label.title + " Â· Ä‘ang tÃ¬m tiáº¿pâ€¦", false);
                }, 300);
            }
            function finishMergedGenreRequest() {
                mergedActive--;
                mergedPending--;
                if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                if (mergedPending <= 0) {
                    if (!mergedSuccessfulResponses) { finishGenreFilter(mergedLocalMatches, mergedLocalMatches.length === 0); return; }
                    classifyMovieFilterItems(dedupeMovieItems(mergedMetas), catalog.type, token, function (classified) {
                        if (token !== movieFilterToken) return;
                        var matching = mergedLocalMatches.slice(0);
                        for (var classifiedIndex = 0; classifiedIndex < classified.length; classifiedIndex++) if (classified[classifiedIndex] && classified[classifiedIndex].type === catalog.type) matching.push(classified[classifiedIndex]);
                        finishGenreFilter(matching, false);
                    });
                    return;
                }
                launchMergedGenreRequests();
            }
            function launchMergedGenreRequests() {
                if (token !== movieFilterToken) return;
                while (mergedActive < MOVIE_MERGED_CATALOG_CONCURRENCY && mergedTaskIndex < memberTasks.length) {
                    (function (task) {
                        mergedActive++;
                        requestJson(buildMovieCatalogGenreUrl(task.catalog, task.option), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
                            if (token !== movieFilterToken) return;
                            mergedSuccessfulResponses++;
                            var metas = data && Array.isArray(data.metas) ? data.metas : [];
                            var added = false;
                            for (var metaIndex = 0; metaIndex < metas.length; metaIndex++) {
                                var meta = metas[metaIndex];
                                if (!meta || !meta.id) continue;
                                if (!meta.type) meta.type = task.catalog.type;
                                if (!mergedMetasIds[String(meta.id)]) { mergedMetasIds[String(meta.id)] = true; mergedMetas.push(meta); added = true; }
                            }
                            if (added) queueMergedGenreDisplay();
                            finishMergedGenreRequest();
                        }, function () { finishMergedGenreRequest(); });
                    })(memberTasks[mergedTaskIndex++]);
                }
            }
            launchMergedGenreRequests();
            return;
        }

        var genreOptions = getMovieCatalogGenreOptions(catalog, mode);
        if (!genreOptions.length) { useLocalMetadata(true); return; }
        showMovieStatus(label.loading, false);
        var pending = genreOptions.length;
        var collected = [];
        var collectedIds = {};
        var successfulResponses = 0;
        var genreDisplayQueued = false;

        // Hiá»ƒn thá»‹ ngay khi nguá»“n tráº£ vá» phim, khÃ´ng chá» háº¿t cÃ¡c nguá»“n
        function queueGenreDisplay() {
            if (genreDisplayQueued) return;
            genreDisplayQueued = true;
            setTimeout(function () {
                genreDisplayQueued = false;
                if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                if (!collected.length) return;
                var items = dedupeMovieItems(collected);
                movieItems = sortMovieItemsByProductionYear(isMergedMovieCatalog(catalog) ? dedupeMergedMovieItems(items) : items);
                movieItemIndex = 0;
                renderMovieItems();
                showMovieStatus(movieItems.length + " phim " + label.title + " Â· Ä‘ang tÃ¬m tiáº¿pâ€¦", false);
            }, 300);
        }

        function pushCollectedMetas(metas, fallbackType) {
            var added = false;
            for (var metaIndex = 0; metaIndex < metas.length; metaIndex++) {
                var meta = metas[metaIndex];
                if (!meta || !meta.id) continue;
                if (!meta.type) meta.type = fallbackType;
                if (!collectedIds[String(meta.id)]) { collectedIds[String(meta.id)] = true; collected.push(meta); added = true; }
            }
            if (added) queueGenreDisplay();
        }

        function finishRequest() {
            pending--;
            if (pending > 0 || token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
            if (!successfulResponses) { useLocalMetadata(true); return; }
            classifyMovieFilterItems(dedupeMovieItems(collected), catalog.type, token, function (classified) {
                if (token !== movieFilterToken) return;
                var matchingType = [];
                for (var i = 0; i < classified.length; i++) {
                    if (!classified[i]) continue;
                    if (mode === "cinema" ? classified[i].type === "movie" : classified[i].type === catalog.type) matchingType.push(classified[i]);
                }
                if (mode === "china") for (var localChinaIndex = 0; localChinaIndex < movieAllItems.length; localChinaIndex++) if (isMovieItemFromCountryMode(movieAllItems[localChinaIndex], "china")) matchingType.push(movieAllItems[localChinaIndex]);
                finishGenreFilter(matchingType, false);
            });
        }
        for (var optionIndex = 0; optionIndex < genreOptions.length; optionIndex++) {
            requestJson(buildMovieCatalogGenreUrl(catalog, genreOptions[optionIndex]), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
                if (token !== movieFilterToken) return;
                successfulResponses++;
                var metas = data && Array.isArray(data.metas) ? data.metas : [];
                pushCollectedMetas(metas, catalog.type);
                finishRequest();
            }, function () { finishRequest(); });
        }
    }

    function runVietnamMovieFilter(token) {
        runMovieGenreFilter("vietnam", token);
    }

    function runMovieBrandFilter(token) {
        var catalog = movieCatalogs[movieCatalogIndex];
        if (!catalog) return;
        var catalogIdentity = getMovieCatalogIdentity(catalog, movieBaseUrl);
        var localMatches = [];
        for (var localIndex = 0; localIndex < movieAllItems.length; localIndex++) if (isMovieBrandItem(movieAllItems[localIndex])) localMatches.push(movieAllItems[localIndex]);
        localMatches = sortMovieItemsByProductionYear(dedupeMergedMovieItems(localMatches));

        function finishBrandFilter(extraItems) {
            if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
            var combined = localMatches.concat(extraItems || []);
            movieItems = sortMovieItemsByProductionYear(dedupeMergedMovieItems(combined));
            movieItemIndex = 0;
            movieFilterInProgress = false;
            cacheMovieFilterResult(catalog, "marvel", movieItems, movieBaseUrl);
            renderMovieItems();
            showMovieStatus(movieItems.length ? movieItems.length + " phim Mavel/Marvel" : "KhÃ´ng tÃ¬m tháº¥y phim Mavel/Marvel", movieItems.length === 0);
        }

        var members = expandMergedMovieCatalogs([catalog]);
        var searchableMembers = [];
        for (var memberIndex = 0; memberIndex < members.length; memberIndex++) if (members[memberIndex] && members[memberIndex].type === catalog.type && movieCatalogSupportsSearch(members[memberIndex])) searchableMembers.push(members[memberIndex]);
        var brandTerms = [
            "Marvel", "Mavel", "Avengers", "Spider Man", "Guardians of the Galaxy",
            "DC", "Batman", "Superman", "Wonder Woman", "Aquaman", "Flash", "Justice League", "Joker",
            "Disney", "Pixar", "Lion King", "Frozen", "Toy Story", "Aladdin", "Incredibles", "Pirates of the Caribbean", "Encanto",
            "Sony", "Jumanji", "Men in Black", "Venom", "Ghostbusters",
            "Star Wars", "Skywalker", "Mandalorian", "Rogue One"
        ];
        // Xáº¿p vÃ²ng trÃ²n: má»—i tá»« khÃ³a quÃ©t qua Táº¤T Cáº¢ nguá»“n trong má»™t lÆ°á»£t,
        // Ä‘á»ƒ káº¿t quáº£ tá»« tá»«ng nguá»“n sá»›m cÃ³ thay vÃ¬ chá» cáº¡n nguá»“n thá»© nháº¥t
        var tasks = [];
        for (var termIndex = 0; termIndex < brandTerms.length; termIndex++) for (var sourceIndex = 0; sourceIndex < searchableMembers.length; sourceIndex++) tasks.push({ catalog: searchableMembers[sourceIndex], term: brandTerms[termIndex] });
        if (!tasks.length) { finishBrandFilter([]); return; }

        if (localMatches.length) {
            movieItems = localMatches.slice(0);
            movieItemIndex = 0;
            renderMovieItems();
        }
        showMovieStatus("Äang tÃ¬m phim Mavel/Marvel trÃªn " + searchableMembers.length + " nguá»“nâ€¦", false);
        var candidates = [];
        var candidateIds = {};
        var displayItems = [];
        var displayIds = {};
        var displayQueued = false;
        var nextTask = 0;
        var active = 0;
        var completed = 0;
        var lastProgressAt = 0;

        function brandDisplayKey(item) {
            return String((item && item.type) || catalog.type) + "|" + String((item && item.id) || "");
        }

        // Hiá»ƒn thá»‹ ngay láº­p tá»©c khi tÃ¬m tháº¥y phim Ä‘áº¡t Ä‘iá»u kiá»‡n lá»c (khÃ´ng chá» háº¿t cÃ¡c nguá»“n)
        function queueBrandDisplay() {
            if (displayQueued) return;
            displayQueued = true;
            setTimeout(function () {
                displayQueued = false;
                if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                if (!displayItems.length) return;
                movieItems = displayItems.slice(0);
                movieItemIndex = 0;
                renderMovieItems();
                showMovieStatus(movieItems.length + " phim Mavel/Marvel Â· Ä‘ang tÃ¬m tiáº¿pâ€¦", false);
            }, 250);
        }

        function finishTask() {
            active--;
            completed++;
            if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
            var now = Date.now();
            if (now - lastProgressAt >= 180 && completed < tasks.length) {
                lastProgressAt = now;
                showMovieStatus("Äang lá»c thÆ°Æ¡ng hiá»‡u " + completed + "/" + tasks.length + " Â· Ä‘Ã£ cÃ³ " + displayItems.length + " phimâ€¦", false);
            }
            if (completed >= tasks.length) {
                if (!candidates.length) { finishBrandFilter([]); return; }
                var verifyQueued = false;
                classifyMovieFilterItems(dedupeMovieItems(candidates), catalog.type, token, function (classified) {
                    if (token !== movieFilterToken) return;
                    var matched = [];
                    for (var classifiedIndex = 0; classifiedIndex < classified.length; classifiedIndex++) {
                        var item = classified[classifiedIndex];
                        if (item && item.type === catalog.type && isMovieBrandItem(item)) matched.push(item);
                    }
                    finishBrandFilter(matched);
                }, function (results) {
                    // XÃ¡c minh xong tá»«ng phim lÃ  cáº­p nháº­t lÆ°á»›i ngay (loáº¡i phim sai loáº¡i, giá»¯ phim Ä‘Ãºng)
                    if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                    if (verifyQueued) return;
                    verifyQueued = true;
                    setTimeout(function () {
                        verifyQueued = false;
                        if (token !== movieFilterToken || catalogIdentity !== movieActiveCatalogIdentity) return;
                        var verified = localMatches.slice(0);
                        var verifiedIds = {};
                        for (var localKeyIndex = 0; localKeyIndex < localMatches.length; localKeyIndex++) verifiedIds[brandDisplayKey(localMatches[localKeyIndex])] = true;
                        for (var resultIndex = 0; resultIndex < results.length; resultIndex++) {
                            var item = results[resultIndex];
                            if (!item) continue;
                            if (item.type === catalog.type && isMovieBrandItem(item)) {
                                var verifiedKey = brandDisplayKey(item);
                                if (!verifiedIds[verifiedKey]) { verifiedIds[verifiedKey] = true; verified.push(item); }
                            }
                        }
                        movieItems = sortMovieItemsByProductionYear(verified);
                        movieItemIndex = 0;
                        renderMovieItems();
                        showMovieStatus(movieItems.length + " phim Mavel/Marvel Â· Ä‘ang xÃ¡c minhâ€¦", false);
                    }, 500);
                });
                return;
            }
            launchTasks();
        }

        function launchTasks() {
            if (token !== movieFilterToken) return;
            while (active < MOVIE_BRAND_FILTER_CONCURRENCY && nextTask < tasks.length) {
                (function (task) {
                    active++;
                    requestJson(buildMovieCatalogSearchUrl(task.catalog, task.term), MOVIE_CLASSIFICATION_TIMEOUT, function (data) {
                        if (token !== movieFilterToken) return;
                        var metas = data && Array.isArray(data.metas) ? data.metas : [];
                        var addedForDisplay = false;
                        for (var metaIndex = 0; metaIndex < metas.length && candidates.length < MOVIE_BRAND_FILTER_MAX_CANDIDATES; metaIndex++) {
                            var meta = metas[metaIndex];
                            if (!meta || !meta.id) continue;
                            if (!meta.type) meta.type = task.catalog.type;
                            if (!isMovieBrandItem(meta)) continue;
                            if (!candidateIds[String(meta.id)]) { candidateIds[String(meta.id)] = true; candidates.push(meta); }
                            var displayKey = brandDisplayKey(meta);
                            if (!displayIds[displayKey]) { displayIds[displayKey] = true; displayItems.push(meta); addedForDisplay = true; }
                        }
                        if (addedForDisplay) queueBrandDisplay();
                        finishTask();
                    }, function () { finishTask(); });
                })(tasks[nextTask++]);
            }
        }
        launchTasks();
    }

    function runMovieItemFilter(mode, availableSources, token) {
        var sourceItems = movieAllItems.slice(0);
        var results = [];
        var nextIndex = 0;
        var pending = 0;
        var completed = 0;
        var concurrency = 3;
        var matchedItems = [];
        var matchedQueued = false;

        // Hiá»ƒn thá»‹ ngay khi kiá»ƒm tra tháº¥y phim Ä‘áº¡t Ä‘iá»u kiá»‡n, khÃ´ng chá» háº¿t danh sÃ¡ch
        function queueMatchedDisplay() {
            if (matchedQueued) return;
            matchedQueued = true;
            setTimeout(function () {
                matchedQueued = false;
                if (token !== movieFilterToken) return;
                if (!matchedItems.length) return;
                movieItems = sortMovieItemsByProductionYear(matchedItems.slice(0));
                movieItemIndex = 0;
                renderMovieItems();
            }, 300);
        }

        function finishOne(itemIndex, matched) {
            if (token !== movieFilterToken) return;
            pending--;
            completed++;
            if (matched) { results.push({ index: itemIndex, item: sourceItems[itemIndex] }); matchedItems.push(sourceItems[itemIndex]); queueMatchedDisplay(); }
            showMovieStatus("Äang kiá»ƒm tra " + completed + "/" + sourceItems.length + "â€¦", false);
            if (completed >= sourceItems.length) {
                results.sort(function (a, b) { return a.index - b.index; });
                movieItems = [];
                for (var i = 0; i < results.length; i++) movieItems.push(results[i].item);
                movieItems = sortMovieItemsByProductionYear(movieItems);
                movieItemIndex = 0;
                movieFilterInProgress = false;
                if (movieCatalogs[movieCatalogIndex] && getMovieCatalogIdentity(movieCatalogs[movieCatalogIndex], movieBaseUrl) === movieActiveCatalogIdentity) {
                    cacheMovieFilterResult(movieCatalogs[movieCatalogIndex], mode, movieItems, movieBaseUrl);
                }
                renderMovieItems();
                showMovieStatus(movieItems.length ? movieItems.length + " phim phÃ¹ há»£p" : "KhÃ´ng tÃ¬m tháº¥y phim phÃ¹ há»£p", movieItems.length === 0);
                return;
            }
            launchMore();
        }

        function launchMore() {
            if (token !== movieFilterToken) return;
            while (pending < concurrency && nextIndex < sourceItems.length) {
                (function (itemIndex) {
                    pending++;
                    nextIndex++;
                    if (mode === "narrated") probeNarratedMovieItem(sourceItems[itemIndex], function (matched) { finishOne(itemIndex, matched); });
                    else probeVietsubMovieItem(sourceItems[itemIndex], availableSources, function (matched) { finishOne(itemIndex, matched); });
                })(nextIndex);
            }
        }

        if (sourceItems.length === 0) {
            movieFilterInProgress = false;
            movieItems = [];
            renderMovieItems();
            showMovieStatus("Danh má»¥c nÃ y chÆ°a cÃ³ ná»™i dung", true);
            return;
        }
        launchMore();
    }

    function applyCurrentMovieFilter() {
        movieFilterToken++;
        var token = movieFilterToken;
        movieItemIndex = 0;
        renderMovieFilters();

        if (movieFilterMode === "all") {
            movieFilterInProgress = false;
            movieItems = sortMovieItemsByProductionYear(movieAllItems.slice(0));
            renderMovieItems();
            showMovieStatus(movieItems.length ? movieItems.length + " ná»™i dung" : "Danh má»¥c nÃ y chÆ°a cÃ³ ná»™i dung", movieItems.length === 0);
            return;
        }

        var activeCatalog = movieCatalogs[movieCatalogIndex];
        var cachedFilter = activeCatalog ? getMovieFilterCacheEntry(activeCatalog, movieFilterMode, movieBaseUrl) : null;
        if (cachedFilter) {
            movieFilterInProgress = false;
            movieItems = sortMovieItemsByProductionYear(cachedFilter.items);
            renderMovieItems();
            var cachedFilterLabels = { vietnam: "Viá»‡t Nam", china: "Trung Quá»‘c", korea: "HÃ n Quá»‘c", western: "Ã‚u Má»¹", marvel: "Mavel/Marvel" };
            var cachedFilterLabel = cachedFilterLabels[movieFilterMode];
            if (cachedFilterLabel) showMovieStatus(movieItems.length ? movieItems.length + " phim " + cachedFilterLabel : "KhÃ´ng tÃ¬m tháº¥y phim " + cachedFilterLabel, movieItems.length === 0);
            else showMovieStatus(movieItems.length ? movieItems.length + " phim phÃ¹ há»£p" : "KhÃ´ng tÃ¬m tháº¥y phim phÃ¹ há»£p", movieItems.length === 0);
            return;
        }

        movieFilterInProgress = true;
        movieItems = [];
        renderMovieLoadingSkeleton();
        if (movieFilterMode === "vietnam" || movieFilterMode === "china" || movieFilterMode === "korea" || movieFilterMode === "western") {
            runMovieGenreFilter(movieFilterMode, token);
            return;
        }
        if (movieFilterMode === "marvel") {
            runMovieBrandFilter(token);
            return;
        }
        if (movieFilterMode === "narrated") {
            showMovieStatus("Äang kiá»ƒm tra audio Thuyáº¿t Minhâ€¦", false);
            runMovieItemFilter("narrated", [], token);
            return;
        }

        showMovieStatus("Äang kiá»ƒm tra VietSub thá»±c táº¿â€¦", false);
        collectAvailableFilterSubtitleSources(token, function (sources) {
            if (token !== movieFilterToken) return;
            if (sources.length === 0) {
                movieFilterInProgress = false;
                renderMovieItems();
                showMovieStatus("KhÃ´ng cÃ³ nguá»“n VietSub hoáº¡t Ä‘á»™ng", true);
                return;
            }
            runMovieItemFilter("vietsub", sources, token);
        });
    }

    function isMovieTvCardLayoutActive() {
        var catalog = movieCatalogs[movieCatalogIndex];
        return !!(catalog && catalog.type === "tv");
    }

    function updateMovieGridCardLayout(grid) {
        if (grid) grid.classList.toggle("movie-grid-tv", isMovieTvCardLayoutActive());
    }

    function renderMovieLoadingSkeleton() {
        var grid = document.getElementById("bintv-movie-grid");
        updateMovieGridCardLayout(grid);
        movieCardElements = [];
        movieLastItemFocusIndex = -1;
        if (movieLastFocusArea === "items") movieLastFocusArea = "";
        if (!grid) return;
        grid.innerHTML = "";
        for (var i = 0; i < 12; i++) {
            var card = document.createElement("div");
            card.className = "movie-card movie-card-skeleton";
            var poster = document.createElement("div");
            poster.className = "movie-card-poster movie-skeleton-block";
            var name = document.createElement("div");
            name.className = "movie-skeleton-name movie-skeleton-block";
            var meta = document.createElement("div");
            meta.className = "movie-skeleton-meta movie-skeleton-block";
            card.appendChild(poster);
            card.appendChild(name);
            card.appendChild(meta);
            grid.appendChild(card);
        }
    }

    function renderMovieItems() {
        var grid = document.getElementById("bintv-movie-grid");
        updateMovieGridCardLayout(grid);
        movieCardElements = [];
        movieLastItemFocusIndex = -1;
        if (movieLastFocusArea === "items") movieLastFocusArea = "";
        if (!grid) return;
        grid.innerHTML = "";
        for (var i = 0; i < movieItems.length; i++) {
            (function (itemIndex) {
                var item = movieItems[itemIndex];
                var card = document.createElement("div");
                card.className = "movie-card";

                var poster = document.createElement("img");
                poster.className = "movie-card-poster";
                poster.alt = item.name || "Phim";
                poster.setAttribute("loading", "lazy");
                poster.setAttribute("decoding", "async");
                poster.src = item.poster || item.background || "Phim.png";
                poster.onerror = function () { this.onerror = null; this.src = "Phim.png"; };

                var name = document.createElement("div");
                name.className = "movie-card-name";
                name.textContent = item.name || "Phim";

                var meta = document.createElement("div");
                meta.className = "movie-card-meta";
                meta.textContent = item.releaseInfo || item.description || "";

                card.appendChild(poster);
                card.appendChild(name);
                card.appendChild(meta);
                card.addEventListener("click", function () {
                    movieBrowserFocusArea = "items";
                    movieItemIndex = itemIndex;
                    openMovieItem(movieItems[itemIndex]);
                });
                movieCardElements[itemIndex] = card;
                grid.appendChild(card);
            })(i);
        }
        updateMovieBrowserFocus();
    }

    function updateMovieBrowserFocus() {
        renderMovieFilters();
        var previousArea = movieLastFocusArea;
        var previousCatalogIndex = movieLastCatalogFocusIndex;
        var previousItemIndex = movieLastItemFocusIndex;
        var areaChanged = previousArea !== movieBrowserFocusArea;

        if (previousArea === "catalogs" && (areaChanged || previousCatalogIndex !== movieCatalogIndex)) {
            if (movieCatalogRowElements[previousCatalogIndex]) movieCatalogRowElements[previousCatalogIndex].classList.remove("focus");
        }
        if (previousArea === "items" && (areaChanged || previousItemIndex !== movieItemIndex)) {
            if (movieCardElements[previousItemIndex]) movieCardElements[previousItemIndex].classList.remove("focus");
        }

        if (movieLastSelectedCatalogIndex !== movieCatalogIndex) {
            if (movieCatalogRowElements[movieLastSelectedCatalogIndex]) movieCatalogRowElements[movieLastSelectedCatalogIndex].classList.remove("selected");
            if (movieCatalogRowElements[movieCatalogIndex]) movieCatalogRowElements[movieCatalogIndex].classList.add("selected");
            movieLastSelectedCatalogIndex = movieCatalogIndex;
        }

        if (movieBrowserFocusArea === "catalogs" && (areaChanged || previousCatalogIndex !== movieCatalogIndex)) {
            if (movieCatalogRowElements[movieCatalogIndex]) movieCatalogRowElements[movieCatalogIndex].classList.add("focus");
        }
        if (movieBrowserFocusArea === "items" && (areaChanged || previousItemIndex !== movieItemIndex)) {
            if (movieCardElements[movieItemIndex]) movieCardElements[movieItemIndex].classList.add("focus");
        }

        if (movieBrowserFocusArea === "catalogs" && (areaChanged || previousCatalogIndex !== movieCatalogIndex) && movieCatalogRowElements[movieCatalogIndex]) {
            try { movieCatalogRowElements[movieCatalogIndex].scrollIntoView(false); } catch (catalogScrollError) {}
        }
        if (movieBrowserFocusArea === "items" && (areaChanged || Math.floor(previousItemIndex / 5) !== Math.floor(movieItemIndex / 5)) && movieCardElements[movieItemIndex]) {
            try { movieCardElements[movieItemIndex].scrollIntoView(false); } catch (itemScrollError) {}
        }

        movieLastFocusArea = movieBrowserFocusArea;
        if (movieBrowserFocusArea === "catalogs") movieLastCatalogFocusIndex = movieCatalogIndex;
        if (movieBrowserFocusArea === "items") movieLastItemFocusIndex = movieItemIndex;
    }

    function buildMovieResourceUrlForBase(baseUrl, resource, type, id) {
        return String(baseUrl || "") + "/" + resource + "/" + encodeURIComponent(type) + "/" + encodeURIComponent(id) + ".json";
    }

    function buildMovieResourceUrl(resource, type, id) {
        return buildMovieResourceUrlForBase(movieBaseUrl, resource, type, id);
    }

    function removeEmptyMovieCatalog(catalogIndex, autoRemaining) {
        if (catalogIndex < 0 || catalogIndex >= movieCatalogs.length) return;
        movieCatalogs.splice(catalogIndex, 1);
        if (movieCatalogs.length === 0) {
            movieCatalogIndex = 0;
            movieItems = [];
            movieAllItems = [];
            renderMovieCatalogs();
            renderMovieItems();
            showMovieStatus("KhÃ´ng cÃ²n nguá»“n nÃ o cÃ³ ná»™i dung", true);
            return;
        }
        var nextIndex = Math.min(catalogIndex, movieCatalogs.length - 1);
        movieCatalogIndex = nextIndex;
        renderMovieCatalogs();
        loadMovieCatalog(nextIndex, Math.max(1, (autoRemaining || 1) - 1));
    }

    function loadMovieCatalog(catalogIndex, autoRemaining) {
        if (!movieBrowserOpen || !movieCatalogs[catalogIndex]) return;
        movieSearchResultsActive = false;
        movieSearchQuery = "";
        movieFilterToken++;
        movieFilterInProgress = false;
        movieCatalogIndex = catalogIndex;
        movieItemIndex = 0;
        var catalog = movieCatalogs[catalogIndex];
        var catalogIdentity = getMovieCatalogIdentity(catalog, movieBaseUrl);
        movieActiveCatalogIdentity = catalogIdentity;
        var loadToken = ++movieCatalogLoadToken;
        renderMovieCatalogs();

        var title = document.getElementById("bintv-movie-catalog-title");
        if (title) title.textContent = getMovieCatalogDisplayName(catalogIndex);

        function isStillActive() {
            return movieBrowserOpen && movieActiveCatalogIdentity === catalogIdentity && loadToken === movieCatalogLoadToken;
        }

        function applyClassifiedItems(classifiedItems, backgroundUpdate) {
            if (!isStillActive()) return;
            if (classifiedItems.length === 0) {
                if (!backgroundUpdate) {
                    var currentCatalogIndex = -1;
                    for (var emptyIndex = 0; emptyIndex < movieCatalogs.length; emptyIndex++) if (getMovieCatalogIdentity(movieCatalogs[emptyIndex], movieBaseUrl) === catalogIdentity) { currentCatalogIndex = emptyIndex; break; }
                    if (currentCatalogIndex >= 0) removeEmptyMovieCatalog(currentCatalogIndex, autoRemaining);
                }
                return;
            }
            function commitItems(items) {
                if (!isStillActive()) return;
                movieAllItems = items;
                movieItemIndex = 0;
                applyCurrentMovieFilter();
            }
            if (isPrimaryMovieTvCatalog(catalog)) {
                if (!backgroundUpdate) {
                    renderMovieLoadingSkeleton();
                    showMovieStatus("Äang kiá»ƒm tra cÃ¡c link truyá»n hÃ¬nh Ä‘ang hoáº¡t Ä‘á»™ngâ€¦", false);
                }
                validateMovieTvCatalogItems(classifiedItems, loadToken, function (availableItems) {
                    if (!isStillActive()) return;
                    if (!availableItems.length) {
                        movieItems = [];
                        movieAllItems = [];
                        renderMovieItems();
                        showMovieStatus("KhÃ´ng cÃ³ link truyá»n hÃ¬nh Ä‘ang hoáº¡t Ä‘á»™ng", true);
                        return;
                    }
                    commitItems(availableItems);
                });
                return;
            }
            commitItems(classifiedItems);
        }

        var lastPartialCommitAt = 0;

        function processCatalogMetas(metas, backgroundUpdate) {
            if (!isStillActive()) return;
            if (!backgroundUpdate) showMovieStatus("Äang xÃ¡c minh phim láº» vÃ  phim bá»™â€¦", false);
            prepareClassifiedMovieCatalog(catalog, metas, loadToken, function (classifiedItems) {
                applyClassifiedItems(classifiedItems, backgroundUpdate);
            }, function (partialItems) {
                // Hiá»ƒn thá»‹ dáº§n: phim nÃ o xÃ¡c minh xong lÃ  cho xem ngay, khÃ´ng chá» Ä‘á»§ danh sÃ¡ch
                if (backgroundUpdate || isPrimaryMovieTvCatalog(catalog) || !partialItems.length) return;
                var now = Date.now();
                if (now - lastPartialCommitAt < 400) return;
                lastPartialCommitAt = now;
                movieAllItems = partialItems.slice(0);
                movieItemIndex = 0;
                if (movieFilterMode === "all") applyCurrentMovieFilter();
                // Äang báº­t bá»™ lá»c: chá»‰ cáº­p nháº­t kho phim, láº§n commit cuá»‘i sáº½ cháº¡y lá»c láº¡i
            });
        }

        function processMergedCatalog() {
            var members = catalog._bintvMemberCatalogs || [];
            var memberResults = new Array(members.length);
            var tasks = [];
            var cachedMemberCount = 0;
            var lastMergedCommitAt = 0;
            for (var memberIndex = 0; memberIndex < members.length; memberIndex++) {
                var memberProcessed = getProcessedMovieCatalogEntry(members[memberIndex], movieBaseUrl);
                if (memberProcessed && Array.isArray(memberProcessed.items)) {
                    memberResults[memberIndex] = memberProcessed.items.slice(0);
                    cachedMemberCount++;
                    continue;
                }
                var memberRaw = getMovieCatalogCacheEntry(members[memberIndex], movieBaseUrl);
                tasks.push({ index: memberIndex, catalog: members[memberIndex], metas: memberRaw ? memberRaw.metas.slice(0) : null });
            }

            function collectMergedItems() {
                var mergedItems = [];
                for (var resultIndex = 0; resultIndex < memberResults.length; resultIndex++) if (Array.isArray(memberResults[resultIndex])) mergedItems = mergedItems.concat(memberResults[resultIndex]);
                var matchingType = [];
                for (var itemIndex = 0; itemIndex < mergedItems.length; itemIndex++) if (mergedItems[itemIndex] && mergedItems[itemIndex].type === catalog.type) matchingType.push(mergedItems[itemIndex]);
                return sortMovieItemsByProductionYear(dedupeMergedMovieItems(matchingType));
            }

            function commitMergedItems(isFinal, completedCount) {
                if (!isStillActive()) return;
                var mergedItems = collectMergedItems();
                if (!mergedItems.length) {
                    if (isFinal) {
                        movieAllItems = [];
                        movieItems = [];
                        renderMovieItems();
                        showMovieStatus("KhÃ´ng thá»ƒ táº£i ná»™i dung tá»« cÃ¡c nguá»“n " + getMovieCatalogTypeLabel(catalog), true);
                    }
                    return;
                }
                movieAllItems = mergedItems;
                movieItemIndex = 0;
                lastMergedCommitAt = Date.now();
                if (movieFilterMode === "all" || isFinal) applyCurrentMovieFilter();
                if (!isFinal) showMovieStatus(mergedItems.length + " ná»™i dung Â· Ä‘ang gá»™p nguá»“n " + completedCount + "/" + members.length + "â€¦", false);
            }

            if (cachedMemberCount > 0) commitMergedItems(tasks.length === 0, cachedMemberCount);
            if (!tasks.length) return;
            if (!cachedMemberCount) {
                movieItems = [];
                movieAllItems = [];
                renderMovieLoadingSkeleton();
            }
            showMovieStatus("Äang gá»™p " + members.length + " nguá»“n " + getMovieCatalogTypeLabel(catalog) + "â€¦", false);
            var nextTaskIndex = 0;
            var activeTasks = 0;
            var completedTasks = 0;

            function finishMergedTask(task, items) {
                activeTasks--;
                completedTasks++;
                if (!isStillActive()) return;
                if (Array.isArray(items)) memberResults[task.index] = items;
                var totalReady = cachedMemberCount + completedTasks;
                if (completedTasks >= tasks.length) commitMergedItems(true, totalReady);
                else if (movieFilterMode === "all" && (lastMergedCommitAt === 0 || Date.now() - lastMergedCommitAt >= 250)) commitMergedItems(false, totalReady);
                launchMergedTasks();
            }

            function classifyMergedTask(task, metas) {
                prepareClassifiedMovieCatalog(task.catalog, metas || [], loadToken, function (classifiedItems) {
                    if (!isStillActive()) return;
                    finishMergedTask(task, classifiedItems || []);
                });
            }

            function launchMergedTasks() {
                if (!isStillActive()) return;
                while (activeTasks < MOVIE_MERGED_CATALOG_CONCURRENCY && nextTaskIndex < tasks.length) {
                    (function (task) {
                        activeTasks++;
                        if (task.metas) { classifyMergedTask(task, task.metas); return; }
                        fetchMovieCatalogShared(task.catalog, movieBaseUrl, function (metas) { classifyMergedTask(task, metas); }, function () { finishMergedTask(task, []); });
                    })(tasks[nextTaskIndex++]);
                }
            }
            launchMergedTasks();
        }

        function refreshInBackground(previousSignature) {
            fetchMovieCatalogShared(catalog, movieBaseUrl, function (metas) {
                var refreshed = getMovieCatalogCacheEntry(catalog, movieBaseUrl);
                if (!isStillActive() || (refreshed && refreshed.signature === previousSignature)) return;
                loadToken = ++movieCatalogLoadToken;
                processCatalogMetas(metas, true);
            }, function () {
                if (isStillActive() && !movieItems.length) showMovieStatus("KhÃ´ng thá»ƒ cáº­p nháº­t nguá»“n, Ä‘ang dÃ¹ng dá»¯ liá»‡u Cache", false);
            });
        }

        if (isMergedMovieCatalog(catalog)) {
            processMergedCatalog();
            return;
        }

        var processedEntry = isPrimaryMovieTvCatalog(catalog) ? null : getProcessedMovieCatalogEntry(catalog, movieBaseUrl);
        var rawEntry = getMovieCatalogCacheEntry(catalog, movieBaseUrl);
        if (processedEntry) {
            movieAllItems = sortMovieItemsByProductionYear(processedEntry.items);
            movieItems = movieAllItems.slice(0);
            applyCurrentMovieFilter();
            if (!rawEntry || Date.now() - rawEntry.updatedAt > MOVIE_CATALOG_BACKGROUND_REFRESH_AGE) {
                refreshInBackground(rawEntry ? rawEntry.signature : "");
            }
            return;
        }

        movieItems = [];
        movieAllItems = [];
        renderMovieLoadingSkeleton();
        showMovieStatus("Äang táº£i danh má»¥câ€¦", false);

        if (rawEntry) {
            processCatalogMetas(rawEntry.metas.slice(0), false);
            if (Date.now() - rawEntry.updatedAt > MOVIE_CATALOG_BACKGROUND_REFRESH_AGE) refreshInBackground(rawEntry.signature);
            return;
        }

        fetchMovieCatalogShared(catalog, movieBaseUrl, function (metas) {
            if (!isStillActive()) return;
            processCatalogMetas(metas, false);
        }, function (error) {
            if (!isStillActive()) return;
            var staleEntry = getMovieCatalogCacheEntry(catalog, movieBaseUrl);
            if (staleEntry) { processCatalogMetas(staleEntry.metas.slice(0), false); return; }
            if (autoRemaining > 1) {
                loadMovieCatalog((catalogIndex + 1) % movieCatalogs.length, autoRemaining - 1);
                return;
            }
            movieItems = [];
            renderMovieItems();
            showMovieStatus(getMovieRequestErrorMessage("KhÃ´ng thá»ƒ táº£i danh má»¥c", error), true);
        });
    }

    function openMovieBrowser(manifestUrl, manifest) {
        ensureMovieExperienceUI();
        movieManifestUrl = manifestUrl;
        movieBaseUrl = getMovieBaseUrl(manifestUrl);
        movieManifest = manifest;
        movieAllCatalogs = manifest && Array.isArray(manifest.catalogs) ? groupMovieCatalogsByType(manifest.catalogs) : [];
        movieCatalogs = [];
        movieCatalogScanToken++;
        movieCatalogLoadToken++;
        var catalogScanToken = movieCatalogScanToken;
        movieCatalogIndex = 0;
        movieActiveCatalogIdentity = "";
        movieItemIndex = 0;
        movieItems = [];
        movieAllItems = [];
        movieReclassifiedSeriesBySource = {};
        movieSearchToken++;
        movieSearchOpen = false;
        movieSearchEditing = false;
        movieSearchQuery = "";
        movieSearchResultsActive = false;
        movieSearchReturnCatalogIndex = 0;
        movieEpisodes = [];
        movieCurrentEpisodeIndex = -1;
        moviePlayerEpisodeMenuOpen = false;
        movieFilterMode = "all";
        movieFilterIndex = 0;
        movieFilterMenuOpen = false;
        movieFilterMenuIndex = 0;
        movieFilterToken++;
        movieFilterInProgress = false;
        movieBrowserFocusArea = "catalogs";
        movieBrowserOpen = true;
        try { if (document.body) document.body.classList.add("bintv-movie-mode"); } catch (movieModeClassError) {}
        movieEpisodeOpen = false;
        movieLaunchInProgress = false;

        var browser = document.getElementById("bintv-movie-browser");
        if (browser) browser.classList.add("show");
        renderMovieCatalogs();
        renderMovieLoadingSkeleton();

        if (movieAllCatalogs.length === 0) {
            renderMovieItems();
            showMovieStatus("Nguá»“n Phim khÃ´ng cÃ³ danh má»¥c", true);
            return;
        }
        showMovieStatus("Äang kiá»ƒm tra vÃ  loáº¡i bá» nguá»“n trá»‘ngâ€¦", false);
        var cachedAvailableCatalogs = [];
        for (var cachedIndex = 0; cachedIndex < movieAllCatalogs.length; cachedIndex++) {
            var cachedCatalogEntry = getMovieCatalogCacheEntry(movieAllCatalogs[cachedIndex], movieBaseUrl);
            if (cachedCatalogEntry && cachedCatalogEntry.metas.length > 0) cachedAvailableCatalogs.push(movieAllCatalogs[cachedIndex]);
        }

        function applyAvailableCatalogs(availableCatalogs, isFinal) {
            if (!movieBrowserOpen || catalogScanToken !== movieCatalogScanToken) return;
            var activeIdentity = movieActiveCatalogIdentity;
            var previousActiveCatalog = movieCatalogs[movieCatalogIndex] || null;
            var previousMergedSignature = getMergedMovieCatalogSignature(previousActiveCatalog);
            movieCatalogs = buildMergedMovieCatalogs(availableCatalogs);
            var activeIndex = -1;
            for (var i = 0; i < movieCatalogs.length; i++) if (getMovieCatalogIdentity(movieCatalogs[i], movieBaseUrl) === activeIdentity) { activeIndex = i; break; }
            if (activeIndex >= 0) movieCatalogIndex = activeIndex;
            else movieCatalogIndex = 0;
            renderMovieCatalogs();
            if (movieCatalogs.length === 0) {
                if (isFinal) {
                    renderMovieItems();
                    showMovieStatus("KhÃ´ng cÃ³ nguá»“n nÃ o cÃ³ ná»™i dung", true);
                }
                return;
            }
            if (activeIndex < 0) loadMovieCatalog(0, movieCatalogs.length);
            else {
                var activeCatalog = movieCatalogs[activeIndex];
                var mergedChanged = isMergedMovieCatalog(activeCatalog) && previousMergedSignature !== getMergedMovieCatalogSignature(activeCatalog);
                if (!moviePlayerOpen && mergedChanged) loadMovieCatalog(activeIndex, 0);
            }
        }

        function containsMovieOrSeriesCatalog(catalogs) {
            for (var catalogIndex = 0; catalogIndex < catalogs.length; catalogIndex++) if (catalogs[catalogIndex] && (catalogs[catalogIndex].type === "movie" || catalogs[catalogIndex].type === "series")) return true;
            return false;
        }
        if (cachedAvailableCatalogs.length > 0 && containsMovieOrSeriesCatalog(cachedAvailableCatalogs)) applyAvailableCatalogs(cachedAvailableCatalogs, false);
        scanMovieCatalogAvailability(movieAllCatalogs, catalogScanToken, function (availableCatalogs) {
            applyAvailableCatalogs(availableCatalogs, true);
        }, function (partialCatalogs) {
            if (!movieActiveCatalogIdentity && containsMovieOrSeriesCatalog(partialCatalogs)) applyAvailableCatalogs(partialCatalogs, false);
        });
    }

    function closeMovieBrowser() {
        movieFilterToken++;
        movieCatalogScanToken++;
        movieCatalogLoadToken++;
        movieSearchToken++;
        movieSearchOpen = false;
        movieSearchResultsActive = false;
        movieFilterMenuOpen = false;
        if (movieMergedRefreshTimer) { clearTimeout(movieMergedRefreshTimer); movieMergedRefreshTimer = null; }
        movieMergedRefreshPending = false;
        stopMovieVoiceSearch();
        movieFilterInProgress = false;
        if (moviePlayerOpen) stopMoviePlayback();
        movieBrowserOpen = false;
        try { if (document.body) document.body.classList.remove("bintv-movie-mode"); } catch (movieModeClassError) {}
        movieEpisodeOpen = false;
        movieLaunchInProgress = false;
        var browser = document.getElementById("bintv-movie-browser");
        var episodes = document.getElementById("bintv-movie-episodes");
        var searchOverlay = document.getElementById("bintv-movie-search");
        var filterMenu = document.getElementById("bintv-movie-filter-menu");
        if (browser) browser.classList.remove("show");
        if (episodes) episodes.classList.remove("show");
        if (searchOverlay) searchOverlay.classList.remove("show");
        if (filterMenu) filterMenu.classList.remove("show");
        focusApp();
        scheduleMovieBackgroundPrefetch();
    }

    function openMovieItem(item) {
        if (!item || !item.id || !item.type) return;
        if (item.type === "tv") {
            movieEpisodes = [];
            movieCurrentEpisodeIndex = -1;
            loadMovieStreams("tv", item.id, item.name || "Truyá»n hÃ¬nh", item);
            return;
        }
        showMovieStatus("Äang xÃ¡c minh thÃ´ng tin phimâ€¦", false);
        classifyMovieItem(item, item.type, function (classifiedItem) {
            if (!classifiedItem || !movieBrowserOpen) return;
            var videos = Array.isArray(classifiedItem.videos) ? classifiedItem.videos : [];
            if (classifiedItem.type === "series") {
                if (videos.length > 0) {
                    showMovieEpisodes(videos, "series", classifiedItem.name || "Phim", classifiedItem);
                    return;
                }
                requestJson(buildMovieResourceUrl("meta", "series", classifiedItem.id), MOVIE_REQUEST_TIMEOUT, function (data) {
                    var meta = data && data.meta ? data.meta : classifiedItem;
                    var metaVideos = meta && Array.isArray(meta.videos) ? meta.videos : [];
                    if (metaVideos.length > 0) showMovieEpisodes(metaVideos, "series", meta.name || classifiedItem.name || "Phim", meta);
                    else loadMovieStreams("series", classifiedItem.id, classifiedItem.name || "Phim", meta || classifiedItem);
                }, function () {
                    loadMovieStreams("series", classifiedItem.id, classifiedItem.name || "Phim", classifiedItem);
                });
                return;
            }
            movieEpisodes = [];
            movieCurrentEpisodeIndex = -1;
            loadMovieStreams(classifiedItem.type || "movie", classifiedItem.id, classifiedItem.name || "Phim", classifiedItem);
        });
    }

    function showMovieEpisodes(videos, type, title, meta) {
        ensureMovieExperienceUI();
        movieEpisodes = videos;
        movieEpisodeIndex = 0;
        movieEpisodeType = type || "series";
        movieEpisodeTitle = title || "Phim";
        movieEpisodeMeta = meta || null;
        movieCurrentEpisodeIndex = -1;
        movieEpisodeOpen = true;

        var overlay = document.getElementById("bintv-movie-episodes");
        var titleElement = document.getElementById("bintv-movie-episodes-title");
        var list = document.getElementById("bintv-movie-episodes-list");
        if (titleElement) titleElement.textContent = movieEpisodeTitle + " Â· Chá»n táº­p";
        if (list) {
            list.innerHTML = "";
            for (var i = 0; i < videos.length; i++) {
                (function (episodeIndex) {
                    var episode = videos[episodeIndex];
                    var button = document.createElement("div");
                    button.className = "movie-episode-button";
                    button.textContent = episode.title || ("Táº­p " + (episode.episode || episodeIndex + 1));
                    button.addEventListener("click", function () {
                        movieEpisodeIndex = episodeIndex;
                        updateMovieEpisodeFocus();
                        selectMovieEpisode();
                    });
                    list.appendChild(button);
                })(i);
            }
        }
        if (overlay) overlay.classList.add("show");
        updateMovieEpisodeFocus();
    }

    function updateMovieEpisodeFocus() {
        var rows = document.querySelectorAll("#bintv-movie-episodes-list .movie-episode-button");
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("focus", i === movieEpisodeIndex);
        if (rows[movieEpisodeIndex]) try { rows[movieEpisodeIndex].scrollIntoView(false); } catch (e) {}
    }

    function closeMovieEpisodes() {
        movieEpisodeOpen = false;
        var overlay = document.getElementById("bintv-movie-episodes");
        if (overlay) overlay.classList.remove("show");
        updateMovieBrowserFocus();
    }

    function selectMovieEpisode() {
        var episode = movieEpisodes[movieEpisodeIndex];
        if (!episode || !episode.id) return;
        movieCurrentEpisodeIndex = movieEpisodeIndex;
        closeMovieEpisodes();
        var subtitleContext = {
            id: movieEpisodeMeta && movieEpisodeMeta.id ? movieEpisodeMeta.id : episode.id,
            videoId: episode.id,
            type: movieEpisodeType,
            name: movieEpisodeTitle,
            releaseInfo: movieEpisodeMeta && movieEpisodeMeta.releaseInfo,
            imdb_id: movieEpisodeMeta && (movieEpisodeMeta.imdb_id || movieEpisodeMeta.imdbId),
            season: episode.season,
            episode: episode.episode
        };
        loadMovieStreams(movieEpisodeType, episode.id, movieEpisodeTitle + " Â· " + (episode.title || "Táº­p phim"), subtitleContext);
    }

    function clearMovieTvPlaybackFallback() {
        movieTvPlaybackFallback = null;
    }

    function playMovieTvFallbackStream() {
        var fallback = movieTvPlaybackFallback;
        if (!fallback || fallback.index >= fallback.streams.length) return false;
        var stream = fallback.streams[fallback.index];
        if (!stream || !stream.url) return false;
        updateMoviePlayerStatus("Äang má»Ÿ luá»“ng truyá»n hÃ¬nh " + (fallback.index + 1) + "/" + fallback.streams.length + "â€¦");
        startMoviePlayback(stream.url, fallback.title, fallback.subtitleContext);
        return true;
    }

    function startMovieTvPlaybackWithFallback(streams, title, subtitleContext) {
        var validStreams = [];
        for (var i = 0; i < streams.length; i++) if (streams[i] && streams[i].url && isValidMovieTargetUrl(streams[i].url)) validStreams.push(streams[i]);
        if (!validStreams.length) return false;
        movieTvPlaybackFallback = { streams: validStreams, index: 0, title: title || "Truyá»n hÃ¬nh", subtitleContext: subtitleContext || null };
        return playMovieTvFallbackStream();
    }

    function tryNextMovieTvFallbackStream() {
        if (!movieTvPlaybackFallback) return false;
        movieTvPlaybackFallback.index++;
        if (movieTvPlaybackFallback.index >= movieTvPlaybackFallback.streams.length) { clearMovieTvPlaybackFallback(); return false; }
        stopMoviePlayback(true, true);
        return playMovieTvFallbackStream();
    }

    function loadMovieStreams(type, id, title, subtitleContext) {
        showMovieStatus("Äang tÃ¬m nguá»“n phÃ¡tâ€¦", false);
        fetchMovieStreamsShared(type, id, function (streams) {
            if (!subtitleContext) subtitleContext = { id: id, videoId: id, type: type, name: title || "Phim" };
            if (type === "tv") {
                var validatedStreams = subtitleContext && Array.isArray(subtitleContext._bintvTvValidatedStreams) ? subtitleContext._bintvTvValidatedStreams : streams;
                if (startMovieTvPlaybackWithFallback(validatedStreams, title || "Truyá»n hÃ¬nh", subtitleContext)) return;
                moviePlayerEpisodeSwitchInProgress = false;
                showMovieStatus("Link truyá»n hÃ¬nh hiá»‡n khÃ´ng hoáº¡t Ä‘á»™ng", true);
                return;
            }
            clearMovieTvPlaybackFallback();
            var selected = null;
            for (var i = 0; i < streams.length; i++) {
                if (streams[i] && typeof streams[i].url === "string" && isValidMovieTargetUrl(streams[i].url)) {
                    selected = streams[i];
                    break;
                }
            }
            if (!selected) {
                moviePlayerEpisodeSwitchInProgress = false;
                if (moviePlayerOpen) updateMoviePlayerStatus("KhÃ´ng tÃ¬m tháº¥y nguá»“n phÃ¡t tÆ°Æ¡ng thÃ­ch");
                else showMovieStatus("KhÃ´ng tÃ¬m tháº¥y nguá»“n phÃ¡t tÆ°Æ¡ng thÃ­ch", true);
                return;
            }
            subtitleContext.stream = selected;
            startMoviePlayback(selected.url, title || selected.title || selected.name || "Phim", subtitleContext);
        }, function (error) {
            moviePlayerEpisodeSwitchInProgress = false;
            var message = getMovieRequestErrorMessage("KhÃ´ng thá»ƒ táº£i nguá»“n phÃ¡t", error);
            if (moviePlayerOpen) updateMoviePlayerStatus(message);
            else showMovieStatus(message, true);
        });
    }

    function requestText(url, timeout, success, failure) {
        var xhr = new XMLHttpRequest();
        var finished = false;
        var timer = null;
        function finishOk(text) {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            success(text || "");
        }
        function finishFail(error) {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            failure(error || new Error("Network request failed"));
        }
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status < 200 || xhr.status >= 300) { finishFail(new Error("HTTP " + xhr.status)); return; }
            finishOk(xhr.responseText);
        };
        xhr.onerror = function () { finishFail(new Error("Network error")); };
        xhr.ontimeout = function () { finishFail(new Error("Request timeout")); };
        try {
            xhr.open("GET", url, true);
            xhr.timeout = timeout || 10000;
            timer = setTimeout(function () { try { xhr.abort(); } catch (e) {} finishFail(new Error("Request timeout")); }, (timeout || 10000) + 500);
            xhr.send();
        } catch (e) { finishFail(e); }
    }

    function updateMovieSubtitleButton(text, active) {
        var status = document.getElementById("bintv-movie-subtitle-status");
        if (!status) return;
        status.textContent = text || "Vietsub";
        status.classList.toggle("active", !!active);
        if (movieSubtitleMenuOpen) renderMovieSubtitleMenu();
    }

    function getDirectMovieImdbId(context) {
        if (!context) return "";
        var candidates = [context.imdb_id, context.imdbId, context.videoId, context.id];
        for (var i = 0; i < candidates.length; i++) {
            var match = String(candidates[i] || "").match(/tt\d{5,12}/i);
            if (match) return match[0].toLowerCase();
        }
        return "";
    }

    function buildSubtitleVideoId(imdbId, context) {
        if (!imdbId) return "";
        if (context && context.type === "series" && context.season != null && context.episode != null) {
            return imdbId + ":" + context.season + ":" + context.episode;
        }
        return imdbId;
    }

    function resolveMovieSubtitleId(context, done) {
        var directId = getDirectMovieImdbId(context);
        if (directId) { done(buildSubtitleVideoId(directId, context)); return; }
        var title = String((context && context.name) || "").replace(/^\s+|\s+$/g, "");
        if (!title) { done(""); return; }
        var type = context && context.type === "series" ? "series" : "movie";
        var searchUrl = MOVIE_CINEMETA_URL + "/catalog/" + type + "/top/search=" + encodeURIComponent(title) + ".json";
        requestJson(searchUrl, MOVIE_REQUEST_TIMEOUT, function (data) {
            var metas = data && Array.isArray(data.metas) ? data.metas : [];
            if (metas.length === 0) { done(""); return; }
            var selected = metas[0];
            var imdbId = getDirectMovieImdbId(selected);
            done(buildSubtitleVideoId(imdbId, context));
        }, function () { done(""); });
    }

    function getSubtitleSourceBase(manifestUrl) {
        return String(manifestUrl || "").replace(/\/manifest\.json(?:\?.*)?$/i, "");
    }

    function getSubtitleContextId(context) {
        if (!context) return "";
        return String(context.videoId || context.id || "").replace(/^\s+|\s+$/g, "");
    }

    function buildSubtitleSourceRequestUrl(source, subtitleVideoId, context) {
        var type = context && context.type === "series" ? "series" : "movie";
        var base = getSubtitleSourceBase(source.manifestUrl);
        var url = base + "/subtitles/" + type + "/" + encodeURIComponent(subtitleVideoId) + ".json";
        var query = [];
        var streamUrl = context && context.stream && context.stream.url;
        var fileName = context && context.stream && context.stream.behaviorHints && context.stream.behaviorHints.filename;
        if (streamUrl) {
            query.push("videoUrl=" + encodeURIComponent(streamUrl));
            query.push("streamUrl=" + encodeURIComponent(streamUrl));
        }
        if (fileName) query.push("filename=" + encodeURIComponent(fileName));
        if (context && context.name) query.push("title=" + encodeURIComponent(context.name));
        query.push("targetLanguage=vi");
        return url + (query.length ? "?" + query.join("&") : "");
    }

    function getVietnameseSubtitleOptions(source, data) {
        var subtitles = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        var vietnamese = [];
        var allValid = [];
        for (var i = 0; i < subtitles.length; i++) {
            if (!subtitles[i] || !subtitles[i].url) continue;
            allValid.push(subtitles[i]);
            var lang = String(subtitles[i].lang || subtitles[i].language || "").toLowerCase();
            if (lang === "vie" || lang === "vi" || lang === "vietnamese" || lang === "vietnam") vietnamese.push(subtitles[i]);
        }
        if (vietnamese.length > 0) return vietnamese;
        return source.acceptAllLanguages ? allValid : [];
    }

    function finishMovieSubtitleSearchWithoutResult(token) {
        if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
        movieSubtitleOptions = [];
        movieSubtitleActiveSource = "";
        movieSubtitleLoadState = "error";
        movieSubtitleEnableRequested = false;
        movieSubtitleUserDisabled = true;
        updateMovieSubtitleButton("CC Vietsub: KhÃ´ng cÃ³ trÃªn OpenSubtitles", false);
    }

    function tryMovieSubtitleSource(sourceIndex, attempt, resolvedSubtitleId, context, token) {
        if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
        if (sourceIndex >= MOVIE_SUBTITLE_SOURCES.length) { finishMovieSubtitleSearchWithoutResult(token); return; }

        var source = MOVIE_SUBTITLE_SOURCES[sourceIndex];
        var maxAttempts = source.maxAttempts || 1;
        updateMovieSubtitleButton("CC Vietsub: " + source.name + " " + attempt + "/" + maxAttempts, false);

        function retryOrNextSource() {
            if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
            if (attempt < maxAttempts) tryMovieSubtitleSource(sourceIndex, attempt + 1, resolvedSubtitleId, context, token);
            else tryMovieSubtitleSource(sourceIndex + 1, 1, resolvedSubtitleId, context, token);
        }

        var manifestRequestUrl = source.manifestUrl + (source.manifestUrl.indexOf("?") === -1 ? "?" : "&") + "_=" + Date.now();
        requestJson(manifestRequestUrl, MOVIE_SUBTITLE_TIMEOUT, function (manifest) {
            if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
            if (!manifest || !manifest.resources) { retryOrNextSource(); return; }

            var requestId = resolvedSubtitleId || getSubtitleContextId(context);
            if (!requestId) { retryOrNextSource(); return; }
            var subtitleRequestUrl = buildSubtitleSourceRequestUrl(source, requestId, context);
            requestJson(subtitleRequestUrl, MOVIE_SUBTITLE_TIMEOUT, function (data) {
                if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
                var options = getVietnameseSubtitleOptions(source, data);
                if (options.length === 0) {
                    tryMovieSubtitleSource(sourceIndex + 1, 1, resolvedSubtitleId, context, token);
                    return;
                }
                for (var i = 0; i < options.length; i++) options[i]._bintvSourceName = source.name;
                movieSubtitleOptions = options;
                movieSubtitleActiveSource = source.name;
                movieSubtitleLoadState = "loaded";
                updateMovieSubtitleButton("CC Vietsub: " + options.length + " báº£n OpenSubtitles", false);
                if (movieSubtitleEnableRequested && !movieSubtitleUserDisabled) applyMovieSubtitle(0, true);
                else updateMovieSubtitleButton("CC Vietsub: Táº¯t", false);
            }, retryOrNextSource);
        }, retryOrNextSource);
    }

    function loadVietnameseSubtitles(context) {
        movieSubtitleRequestToken++;
        var token = movieSubtitleRequestToken;
        context = context || movieCurrentSubtitleContext || null;
        movieCurrentSubtitleContext = context;
        movieSubtitleOptions = [];
        movieSubtitleActiveIndex = -1;
        movieSubtitleActiveSource = "";
        movieSubtitleLoadState = "loading";
        clearMovieSubtitleRendering();
        updateMovieSubtitleButton("CC Vietsub: Äang táº£i OpenSubtitlesâ€¦", false);

        resolveMovieSubtitleId(context, function (resolvedSubtitleId) {
            if (token !== movieSubtitleRequestToken || !moviePlayerOpen) return;
            tryMovieSubtitleSource(0, 1, resolvedSubtitleId, context, token);
        });
    }

    function parseSubtitleTime(value) {
        var match = String(value || "").match(/(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})/);
        if (!match) return -1;
        return parseInt(match[1], 10) * 3600 + parseInt(match[2], 10) * 60 + parseInt(match[3], 10) + parseInt(match[4], 10) / 1000;
    }

    function parseSrtSubtitles(text) {
        var normalized = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        var blocks = normalized.split(/\n\s*\n/);
        var cues = [];
        for (var i = 0; i < blocks.length; i++) {
            var lines = blocks[i].split("\n");
            var timingIndex = -1;
            for (var j = 0; j < lines.length; j++) { if (lines[j].indexOf("-->") !== -1) { timingIndex = j; break; } }
            if (timingIndex === -1) continue;
            var times = lines[timingIndex].split("-->");
            var start = parseSubtitleTime(times[0]);
            var end = parseSubtitleTime(times[1]);
            if (start < 0 || end <= start) continue;
            var cueText = lines.slice(timingIndex + 1).join("\n").replace(/<[^>]+>/g, "").replace(/\{[^}]+\}/g, "").replace(/^\s+|\s+$/g, "");
            if (cueText) cues.push({ start: start, end: end, text: cueText });
        }
        cues.sort(function (a, b) { return a.start - b.start; });
        return cues;
    }

    function getMoviePlaybackSeconds() {
        if (moviePlayerUsingAVPlay && window.webapis && webapis.avplay) {
            try { return webapis.avplay.getCurrentTime() / 1000; } catch (e) { return 0; }
        }
        var video = document.getElementById("bintv-movie-html5-player");
        return video && isFinite(video.currentTime) ? video.currentTime : 0;
    }

    function renderCurrentMovieSubtitle() {
        var element = document.getElementById("bintv-movie-subtitle-text");
        if (!element) return;
        if (movieSubtitleActiveIndex < 0 || movieSubtitleCues.length === 0) { element.textContent = ""; return; }
        var time = getMoviePlaybackSeconds();
        var activeCue = movieSubtitleCues[movieSubtitleCueCursor];
        if (activeCue && time >= activeCue.start && time <= activeCue.end) {
            if (element.textContent !== activeCue.text) element.textContent = activeCue.text;
            return;
        }
        var low = 0;
        var high = movieSubtitleCues.length - 1;
        var candidateIndex = -1;
        while (low <= high) {
            var middle = Math.floor((low + high) / 2);
            if (movieSubtitleCues[middle].start <= time) { candidateIndex = middle; low = middle + 1; }
            else high = middle - 1;
        }
        movieSubtitleCueCursor = candidateIndex >= 0 ? candidateIndex : 0;
        var candidate = candidateIndex >= 0 ? movieSubtitleCues[candidateIndex] : null;
        var text = candidate && time <= candidate.end ? candidate.text : "";
        if (element.textContent !== text) element.textContent = text;
    }

    function clearMovieSubtitleRendering() {
        if (movieSubtitleTimer) { clearInterval(movieSubtitleTimer); movieSubtitleTimer = null; }
        movieSubtitleCues = [];
        movieSubtitleCueCursor = 0;
        var element = document.getElementById("bintv-movie-subtitle-text");
        if (element) element.textContent = "";
    }

    function disableMovieSubtitle(userInitiated) {
        if (userInitiated) {
            movieSubtitleUserDisabled = true;
            movieSubtitleEnableRequested = false;
            if (movieSubtitleLoadState === "loading") {
                movieSubtitleRequestToken++;
                movieSubtitleLoadState = "idle";
                movieSubtitleOptions = [];
                movieSubtitleActiveSource = "";
            }
        }
        movieSubtitleActiveIndex = -1;
        clearMovieSubtitleRendering();
        updateMovieSubtitleButton("CC Vietsub: Táº¯t", false);
    }

    function enableMovieSubtitleOnDemand() {
        if (!moviePlayerOpen) return;
        movieSubtitleUserDisabled = false;
        movieSubtitleEnableRequested = true;
        if (movieSubtitleOptions.length && movieSubtitleLoadState === "loaded") {
            applyMovieSubtitle(0, false);
            return;
        }
        if (movieSubtitleLoadState === "loading") return;
        loadVietnameseSubtitles(movieCurrentSubtitleContext);
    }

    function applyMovieSubtitle(optionIndex, automatic) {
        if (!automatic) {
            movieSubtitleUserDisabled = false;
            movieSubtitleEnableRequested = true;
        }
        if (movieSubtitleUserDisabled || !movieSubtitleEnableRequested) return;
        var option = movieSubtitleOptions[optionIndex];
        if (!option || !option.url) { disableMovieSubtitle(false); return; }
        updateMovieSubtitleButton("CC Vietsub: Äang táº£iâ€¦", false);
        requestText(option.url, MOVIE_SUBTITLE_TIMEOUT, function (text) {
            if (!moviePlayerOpen || movieSubtitleUserDisabled || !movieSubtitleEnableRequested) return;
            var cues = parseSrtSubtitles(text);
            if (cues.length === 0) { updateMovieSubtitleButton("CC Vietsub: KhÃ´ng Ä‘á»c Ä‘Æ°á»£c", false); return; }
            clearMovieSubtitleRendering();
            movieSubtitleCues = cues;
            movieSubtitleCueCursor = 0;
            movieSubtitleActiveIndex = optionIndex;
            movieSubtitleTimer = setInterval(renderCurrentMovieSubtitle, 250);
            renderCurrentMovieSubtitle();
            updateMovieSubtitleButton("CC Vietsub: Báº­t Â· " + (option._bintvSourceName || movieSubtitleActiveSource), true);
        }, function () { if (moviePlayerOpen && !movieSubtitleUserDisabled && movieSubtitleEnableRequested) updateMovieSubtitleButton("CC Vietsub: Lá»—i táº£i", false); });
    }

    function renderMovieSubtitleMenu() {
        var list = document.getElementById("bintv-movie-subtitle-list");
        if (!list) return;
        list.innerHTML = "";
        var labels = ["Táº¯t Vietsub"];
        if (movieSubtitleOptions.length) {
            for (var i = 0; i < movieSubtitleOptions.length; i++) labels.push("Vietsub " + (i + 1) + " Â· " + (movieSubtitleOptions[i]._bintvSourceName || movieSubtitleActiveSource));
        } else if (movieSubtitleLoadState === "loading") labels.push("Äang táº£i OpenSubtitlesâ€¦");
        else labels.push(movieSubtitleLoadState === "error" ? "Thá»­ báº­t Vietsub" : "Báº­t Vietsub");
        for (var j = 0; j < labels.length; j++) {
            (function (menuIndex) {
                var row = document.createElement("div");
                row.className = "movie-subtitle-option";
                row.textContent = labels[menuIndex];
                row.addEventListener("click", function () { movieSubtitleMenuIndex = menuIndex; selectMovieSubtitleMenuItem(); });
                list.appendChild(row);
            })(j);
        }
        updateMovieSubtitleMenuFocus();
    }

    function updateMovieSubtitleMenuFocus() {
        var rows = document.querySelectorAll("#bintv-movie-subtitle-list .movie-subtitle-option");
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("focus", i === movieSubtitleMenuIndex);
    }

    function getMovieSubtitleMenuItemCount() {
        return movieSubtitleOptions.length ? movieSubtitleOptions.length + 1 : 2;
    }

    function resetMovieSubtitleMenuTimer() {
        if (movieSubtitleMenuTimer) { clearTimeout(movieSubtitleMenuTimer); movieSubtitleMenuTimer = null; }
        if (!movieSubtitleMenuOpen) return;
        movieSubtitleMenuTimer = setTimeout(function () { closeMovieSubtitleMenu(); }, MOVIE_SUBTITLE_MENU_TIMEOUT);
    }

    function openMovieSubtitleMenu() {
        if (!moviePlayerOpen) return;
        cancelMovieScrubInteraction(true);
        hideMovieSeekTimelineImmediately();
        movieSubtitleMenuOpen = true;
        movieSubtitleMenuIndex = movieSubtitleActiveIndex >= 0 ? movieSubtitleActiveIndex + 1 : 0;
        var menu = document.getElementById("bintv-movie-subtitle-menu");
        if (menu) menu.classList.add("show");
        renderMovieSubtitleMenu();
        resetMovieSubtitleMenuTimer();
    }

    function closeMovieSubtitleMenu() {
        movieSubtitleMenuOpen = false;
        if (movieSubtitleMenuTimer) { clearTimeout(movieSubtitleMenuTimer); movieSubtitleMenuTimer = null; }
        var menu = document.getElementById("bintv-movie-subtitle-menu");
        if (menu) menu.classList.remove("show");
    }

    function selectMovieSubtitleMenuItem() {
        if (movieSubtitleMenuIndex === 0) disableMovieSubtitle(true);
        else if (movieSubtitleOptions.length) applyMovieSubtitle(movieSubtitleMenuIndex - 1, false);
        else if (movieSubtitleLoadState !== "loading") enableMovieSubtitleOnDemand();
        closeMovieSubtitleMenu();
    }

    function formatMovieSeekTime(milliseconds) {
        var totalSeconds = Math.max(0, Math.round((Number(milliseconds) || 0) / 1000));
        var hours = Math.floor(totalSeconds / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;
        return (hours > 0 ? (hours < 10 ? "0" : "") + hours + ":" : "") + (minutes < 10 ? "0" : "") + minutes + ":" + (seconds < 10 ? "0" : "") + seconds;
    }

    function updateMovieSeekTimeline(current, target, duration) {
        var timeline = document.getElementById("bintv-movie-seek-timeline");
        if (!timeline) return;
        if (movieSeekTimelineHideTimer) { clearTimeout(movieSeekTimelineHideTimer); movieSeekTimelineHideTimer = null; }
        var safeCurrent = Math.max(0, Number(current) || 0);
        var safeTarget = Math.max(0, Number(target) || 0);
        var safeDuration = Math.max(0, Number(duration) || 0);
        var percentage = safeDuration > 0 ? Math.max(0, Math.min(100, safeTarget * 100 / safeDuration)) : 0;
        var currentLabel = document.getElementById("bintv-movie-seek-current");
        var targetLabel = document.getElementById("bintv-movie-seek-target");
        var durationLabel = document.getElementById("bintv-movie-seek-duration");
        var progress = document.getElementById("bintv-movie-seek-progress");
        var thumb = document.getElementById("bintv-movie-seek-thumb");
        if (currentLabel) currentLabel.textContent = "Báº¯t Ä‘áº§u " + formatMovieSeekTime(safeCurrent);
        if (targetLabel) targetLabel.textContent = formatMovieSeekTime(safeTarget) + " / " + (safeDuration > 0 ? formatMovieSeekTime(safeDuration) : "--:--");
        if (durationLabel) durationLabel.textContent = safeTarget > safeCurrent ? "Tua tiáº¿n" : (safeTarget < safeCurrent ? "Tua lÃ¹i" : "Chá»n vá»‹ trÃ­");
        if (progress) progress.style.width = percentage + "%";
        if (thumb) thumb.style.left = percentage + "%";
        timeline.classList.add("show");
        timeline.setAttribute("aria-hidden", "false");
        movieSeekTimelineVisible = true;
        if (jvhdPlayerSession) updateJvhdQualitySelector();
    }

    function scheduleMovieSeekTimelineHide(delay) {
        if (jvhdQualitySelectorOpen) return;
        if (movieSeekTimelineHideTimer) clearTimeout(movieSeekTimelineHideTimer);
        var hideDelay = Math.max(0, Number(delay) || 450);
        if (canSelectJvhd1080Quality()) hideDelay = Math.max(4000, hideDelay);
        movieSeekTimelineHideTimer = setTimeout(function () {
            movieSeekTimelineHideTimer = null;
            var timeline = document.getElementById("bintv-movie-seek-timeline");
            if (timeline) {
                timeline.classList.remove("show");
                timeline.setAttribute("aria-hidden", "true");
            }
            movieSeekTimelineVisible = false;
            hideJvhdQualitySelector();
        }, hideDelay);
    }

    function hideMovieSeekTimelineImmediately() {
        if (movieSeekTimelineHideTimer) { clearTimeout(movieSeekTimelineHideTimer); movieSeekTimelineHideTimer = null; }
        var timeline = document.getElementById("bintv-movie-seek-timeline");
        if (timeline) {
            timeline.classList.remove("show");
            timeline.setAttribute("aria-hidden", "true");
        }
        movieSeekTimelineVisible = false;
        hideJvhdQualitySelector();
    }

    function getMoviePlaybackClockMilliseconds() {
        var position = Math.max(0, Number(moviePlaybackClockMilliseconds) || 0);
        if (moviePlaybackClockRunning && moviePlaybackClockStartedAt > 0) position += Math.max(0, Date.now() - moviePlaybackClockStartedAt);
        return position;
    }

    function syncMoviePlaybackClock(position, running) {
        var safePosition = Math.max(0, Number(position) || 0);
        moviePlaybackClockMilliseconds = safePosition;
        moviePlaybackClockStartedAt = running ? Date.now() : 0;
        moviePlaybackClockRunning = !!running;
        movieLastKnownPlaybackMilliseconds = safePosition;
    }

    function freezeMoviePlaybackClock() {
        syncMoviePlaybackClock(getMoviePlaybackClockMilliseconds(), false);
    }

    function resumeMoviePlaybackClock() {
        syncMoviePlaybackClock(getMoviePlaybackClockMilliseconds(), true);
    }

    function normalizeMovieReportedTimeMilliseconds(value) {
        var raw = Number(value);
        if (!isFinite(raw) || raw < 0) return 0;
        var now = Date.now();
        if (!moviePlaybackReportedTimeScale && moviePlaybackLastRawTime >= 0 && moviePlaybackLastRawAt > 0) {
            var rawDelta = raw - moviePlaybackLastRawTime;
            var wallDelta = now - moviePlaybackLastRawAt;
            if (rawDelta >= 0 && wallDelta >= 50) {
                var millisecondDeltaDifference = Math.abs(rawDelta - wallDelta);
                var secondDeltaDifference = Math.abs(rawDelta * 1000 - wallDelta);
                if (secondDeltaDifference + 50 < millisecondDeltaDifference) moviePlaybackReportedTimeScale = 1000;
                else if (millisecondDeltaDifference + 50 < secondDeltaDifference) moviePlaybackReportedTimeScale = 1;
            }
        }
        if (!moviePlaybackReportedTimeScale) {
            var estimated = getMoviePlaybackClockMilliseconds();
            if (raw > 0 && estimated >= 750) {
                var millisecondDifference = Math.abs(raw - estimated);
                var secondDifference = Math.abs(raw * 1000 - estimated);
                if (secondDifference + 250 < millisecondDifference) moviePlaybackReportedTimeScale = 1000;
                else if (millisecondDifference + 250 < secondDifference) moviePlaybackReportedTimeScale = 1;
            }
        }
        moviePlaybackLastRawTime = raw;
        moviePlaybackLastRawAt = now;
        return raw * (moviePlaybackReportedTimeScale || 1);
    }

    function normalizeMovieReportedDurationMilliseconds(value) {
        var duration = Math.max(0, Number(value) || 0);
        if (moviePlaybackReportedTimeScale === 1000 && duration > 0 && duration < 10000) duration *= 1000;
        return duration;
    }

    function getMovieSeekBounds() {
        if (moviePlayerUsingAVPlay && window.webapis && webapis.avplay) {
            var estimatedCurrent = getMoviePlaybackClockMilliseconds();
            try {
                var avCurrent = normalizeMovieReportedTimeMilliseconds(webapis.avplay.getCurrentTime());
                var avDuration = normalizeMovieReportedDurationMilliseconds(webapis.avplay.getDuration());
                if (!isFinite(avCurrent) || avCurrent < 0) avCurrent = 0;
                if (avCurrent > 0) {
                    syncMoviePlaybackClock(avCurrent, !moviePlayerPaused);
                    estimatedCurrent = avCurrent;
                } else {
                    estimatedCurrent = Math.max(estimatedCurrent, movieLastKnownPlaybackMilliseconds);
                }
                return { current: Math.max(0, estimatedCurrent || 0), duration: avDuration };
            } catch (e) {
                estimatedCurrent = Math.max(estimatedCurrent, movieLastKnownPlaybackMilliseconds);
                return { current: Math.max(0, estimatedCurrent), duration: 0 };
            }
        }
        var video = document.getElementById("bintv-movie-html5-player");
        if (!video) return null;
        var htmlCurrent = Math.max(0, (Number(video.currentTime) || 0) * 1000);
        if (htmlCurrent > 0) syncMoviePlaybackClock(htmlCurrent, !moviePlayerPaused);
        return { current: htmlCurrent, duration: isFinite(video.duration) && video.duration > 0 ? video.duration * 1000 : 0 };
    }

    function clampMovieSeekTarget(target, duration) {
        var clamped = Math.max(0, Number(target) || 0);
        if (duration > 0 && clamped > duration) clamped = duration;
        return clamped;
    }

    function cancelMovieScrubInteraction(hideTimeline) {
        if (movieScrubHoldTimer) { clearTimeout(movieScrubHoldTimer); movieScrubHoldTimer = null; }
        if (movieScrubTickTimer) { clearTimeout(movieScrubTickTimer); movieScrubTickTimer = null; }
        if (movieScrubReleaseTimer) { clearTimeout(movieScrubReleaseTimer); movieScrubReleaseTimer = null; }
        movieScrubKeyDown = false;
        movieScrubDirection = 0;
        movieScrubRepeatSeen = false;
        movieScrubPressStartedAt = 0;
        movieScrubOriginMilliseconds = -1;
        movieScrubTargetMilliseconds = -1;
        movieScrubDurationMilliseconds = 0;
        movieScrubMoved = false;
        if (hideTimeline) hideMovieSeekTimelineImmediately();
    }

    function getMovieScrubStepMilliseconds() {
        var elapsed = Math.max(0, Date.now() - movieScrubPressStartedAt);
        if (jvhdPlayerSession) {
            if (elapsed < 2000) return 5000;
            if (elapsed < 4000) return 20000;
            if (elapsed < 6000) return 40000;
            return 60000;
        }
        if (elapsed < 2500) return 5000;
        if (elapsed < 5000) return 10000;
        if (elapsed < 7500) return 20000;
        if (elapsed < 10000) return 30000;
        if (elapsed < 13000) return 45000;
        return 60000;
    }

    function updateMovieScrubPreview() {
        if (!movieScrubKeyDown || !moviePlayerOpen || movieSubtitleMenuOpen || moviePlayerEpisodeMenuOpen) return;
        var previousTarget = movieScrubTargetMilliseconds;
        var nextTarget = clampMovieSeekTarget(previousTarget + movieScrubDirection * getMovieScrubStepMilliseconds(), movieScrubDurationMilliseconds);
        if (nextTarget !== previousTarget) {
            movieScrubTargetMilliseconds = nextTarget;
            movieScrubMoved = true;
            updateMovieSeekTimeline(movieScrubOriginMilliseconds, nextTarget, movieScrubDurationMilliseconds);
        }
    }

    function scheduleNextMovieScrubTick() {
        if (movieScrubTickTimer || !movieScrubKeyDown || !movieScrubRepeatSeen) return;
        movieScrubTickTimer = setTimeout(function () {
            movieScrubTickTimer = null;
            if (!movieScrubKeyDown || !movieScrubRepeatSeen) return;
            updateMovieScrubPreview();
            scheduleNextMovieScrubTick();
        }, MOVIE_SCRUB_TICK_INTERVAL);
    }

    function startMovieScrubTicker() {
        if (movieScrubTickTimer || !movieScrubKeyDown || !movieScrubRepeatSeen) return;
        updateMovieScrubPreview();
        scheduleNextMovieScrubTick();
    }

    function finishMovieScrubInteraction() {
        if (!movieScrubKeyDown) return false;
        var origin = movieScrubOriginMilliseconds;
        var target = movieScrubTargetMilliseconds;
        var duration = movieScrubDurationMilliseconds;
        var moved = movieScrubMoved && target >= 0 && Math.abs(target - origin) >= 1;
        cancelMovieScrubInteraction(false);
        if (!moved) {
            updateMovieSeekTimeline(origin, origin, duration);
            scheduleMovieSeekTimelineHide(450);
            return true;
        }
        updateMovieSeekTimeline(origin, target, duration);
        performMovieScrubSeek(target);
        return true;
    }

    function armMovieScrubReleaseFallback(delay) {
        if (movieScrubReleaseTimer) clearTimeout(movieScrubReleaseTimer);
        movieScrubReleaseTimer = setTimeout(function () {
            movieScrubReleaseTimer = null;
            if (movieScrubKeyDown) finishMovieScrubInteraction();
        }, Math.max(MOVIE_SCRUB_RELEASE_FALLBACK, Number(delay) || 0));
    }

    function startMovieScrub(direction) {
        if (!moviePlayerOpen || !direction || movieSubtitleMenuOpen || moviePlayerEpisodeMenuOpen) return;
        if (movieScrubKeyDown) {
            if (movieScrubDirection === direction) {
                movieScrubRepeatSeen = true;
                if (Date.now() - movieScrubPressStartedAt >= MOVIE_SCRUB_HOLD_DELAY) startMovieScrubTicker();
                armMovieScrubReleaseFallback(MOVIE_SCRUB_RELEASE_FALLBACK);
                return;
            }
            cancelMovieScrubInteraction(false);
        }

        var bounds = getMovieSeekBounds();
        if (!bounds) { updateMoviePlayerStatus("KhÃ´ng Ä‘á»c Ä‘Æ°á»£c vá»‹ trÃ­ video Ä‘á»ƒ tua"); return; }
        var base = bounds.current;
        movieScrubKeyDown = true;
        movieScrubDirection = direction;
        movieScrubRepeatSeen = false;
        movieScrubPressStartedAt = Date.now();
        movieScrubOriginMilliseconds = clampMovieSeekTarget(base, bounds.duration);
        movieScrubTargetMilliseconds = movieScrubOriginMilliseconds;
        movieScrubDurationMilliseconds = bounds.duration;
        movieScrubMoved = false;
        updateMovieSeekTimeline(movieScrubOriginMilliseconds, movieScrubTargetMilliseconds, movieScrubDurationMilliseconds);
        movieScrubHoldTimer = setTimeout(function () {
            movieScrubHoldTimer = null;
            if (movieScrubKeyDown && movieScrubRepeatSeen) startMovieScrubTicker();
        }, MOVIE_SCRUB_HOLD_DELAY);
        armMovieScrubReleaseFallback(MOVIE_SCRUB_HOLD_DELAY + MOVIE_SCRUB_RELEASE_FALLBACK);
    }

    function handleMovieScrubKeyUp(e) {
        var direction = (isKey(e || {}, 37, "ArrowLeft") || isKey(e || {}, 412, "MediaRewind")) ? -1 :
            ((isKey(e || {}, 39, "ArrowRight") || isKey(e || {}, 417, "MediaFastForward")) ? 1 : 0);
        if (!direction || !movieScrubKeyDown || direction !== movieScrubDirection) return false;
        return finishMovieScrubInteraction();
    }

    function renderMoviePlayerEpisodeMenu() {
        var list = document.getElementById("bintv-movie-player-episodes-list");
        if (!list) return;
        list.innerHTML = "";
        for (var i = 0; i < movieEpisodes.length; i++) {
            (function (episodeIndex) {
                var episode = movieEpisodes[episodeIndex];
                var row = document.createElement("div");
                row.className = "movie-player-episode-option";
                row.textContent = episode.title || ("Táº­p " + (episode.episode || episodeIndex + 1));
                row.addEventListener("click", function () {
                    moviePlayerEpisodeIndex = episodeIndex;
                    selectMoviePlayerEpisode();
                });
                list.appendChild(row);
            })(i);
        }
        updateMoviePlayerEpisodeFocus();
    }

    function updateMoviePlayerEpisodeFocus() {
        var rows = document.querySelectorAll("#bintv-movie-player-episodes-list .movie-player-episode-option");
        for (var i = 0; i < rows.length; i++) {
            rows[i].classList.toggle("focus", i === moviePlayerEpisodeIndex);
            rows[i].classList.toggle("current", i === movieCurrentEpisodeIndex);
        }
        if (rows[moviePlayerEpisodeIndex]) try { rows[moviePlayerEpisodeIndex].scrollIntoView(false); } catch (e) {}
    }

    function openMoviePlayerEpisodeMenu() {
        if (!moviePlayerOpen) return;
        cancelMovieScrubInteraction(true);
        hideMovieSeekTimelineImmediately();
        if (!movieEpisodes || movieEpisodes.length === 0) {
            updateMoviePlayerStatus("Phim nÃ y khÃ´ng cÃ³ danh sÃ¡ch táº­p");
            return;
        }
        moviePlayerEpisodeMenuOpen = true;
        moviePlayerEpisodeIndex = movieCurrentEpisodeIndex >= 0 && movieCurrentEpisodeIndex < movieEpisodes.length ? movieCurrentEpisodeIndex : 0;
        var menu = document.getElementById("bintv-movie-player-episodes");
        if (menu) menu.classList.add("show");
        renderMoviePlayerEpisodeMenu();
    }

    function closeMoviePlayerEpisodeMenu() {
        moviePlayerEpisodeMenuOpen = false;
        var menu = document.getElementById("bintv-movie-player-episodes");
        if (menu) menu.classList.remove("show");
    }

    function selectMoviePlayerEpisode() {
        var episode = movieEpisodes[moviePlayerEpisodeIndex];
        if (!episode || !episode.id || moviePlayerEpisodeSwitchInProgress) return;
        movieCurrentEpisodeIndex = moviePlayerEpisodeIndex;
        moviePlayerEpisodeSwitchInProgress = true;
        closeMoviePlayerEpisodeMenu();

        var subtitleContext = {
            id: movieEpisodeMeta && movieEpisodeMeta.id ? movieEpisodeMeta.id : episode.id,
            videoId: episode.id,
            type: movieEpisodeType || "series",
            name: movieEpisodeTitle || "Phim",
            releaseInfo: movieEpisodeMeta && movieEpisodeMeta.releaseInfo,
            imdb_id: movieEpisodeMeta && (movieEpisodeMeta.imdb_id || movieEpisodeMeta.imdbId),
            season: episode.season,
            episode: episode.episode
        };
        stopMoviePlayback(true);
        updateMoviePlayerStatus("Äang chuyá»ƒn sang " + (episode.title || "táº­p Ä‘Ã£ chá»n") + "â€¦");
        loadMovieStreams(movieEpisodeType || "series", episode.id, (movieEpisodeTitle || "Phim") + " Â· " + (episode.title || "Táº­p phim"), subtitleContext);
    }

    function updateMoviePlayerStatus(message) {
        var msg = String(message || "");
        var hideJvhdPlayingStatus = jvhdPlayerSession && msg.indexOf("Äang phÃ¡t") === 0;
        var status = document.getElementById("bintv-movie-player-status");
        if (status) {
            status.textContent = msg;
            status.style.display = hideJvhdPlayingStatus ? "none" : "";
        }
        var overlay = document.querySelector("#bintv-movie-player .movie-player-overlay");
        if (overlay) {
            if (hideJvhdPlayingStatus) {
                overlay.style.display = "none";
            } else if (movieTvPlaybackFallback) {
                var idle = msg === "Äang phÃ¡t" || msg === "Táº¡m dá»«ng" || msg.indexOf("Äang phÃ¡t") === 0;
                overlay.style.display = idle ? "none" : "";
            } else {
                overlay.style.display = "";
            }
        }
    }

    function resetMovieSeekOperationState() {
        movieSeekOperationSerial++;
        if (movieSeekCancelOperation) try { movieSeekCancelOperation(); } catch (e) {}
        movieSeekCancelOperation = null;
        movieSeekFailureHandler = null;
        movieSeekInProgress = false;
        movieSeekActiveTargetMilliseconds = -1;
        moviePendingSeekTargetMilliseconds = -1;
        movieSeekErrorGraceUntil = 0;
    }

    function handleMovieAvPlaySeekError() {
        if (movieSeekInProgress) {
            if (movieSeekFailureHandler) {
                try { movieSeekFailureHandler(); } catch (e) { resetMovieSeekOperationState(); updateMoviePlayerStatus("Tua khÃ´ng thÃ nh cÃ´ng, váº«n giá»¯ trÃ¬nh phÃ¡t"); scheduleMovieSeekTimelineHide(450); }
            } else { resetMovieSeekOperationState(); updateMoviePlayerStatus("Tua khÃ´ng thÃ nh cÃ´ng, váº«n giá»¯ trÃ¬nh phÃ¡t"); scheduleMovieSeekTimelineHide(450); }
            return true;
        }
        if (Date.now() < movieSeekErrorGraceUntil) return true;
        return false;
    }

    function handleMoviePlaybackError() {
        if (jvhdPlayerSession) { handleJvhdPlaybackFailure(); return; }
        if (handleMovieAvPlaySeekError()) return;
        if (tryNextMovieTvFallbackStream()) return;
        stopMoviePlayback();
        showMovieStatus("KhÃ´ng thá»ƒ phÃ¡t nguá»“n phim nÃ y trÃªn TV", true);
    }

    function startMoviePlayback(url, title, subtitleContext) {
        ensureMovieExperienceUI();
        moviePlayerOpen = true;
        moviePlayerPaused = false;
        moviePlayerUsingAVPlay = false;
        cancelMovieScrubInteraction(true);
        resetMovieSeekOperationState();
        moviePlaybackReportedTimeScale = 0;
        moviePlaybackLastRawTime = -1;
        moviePlaybackLastRawAt = 0;
        syncMoviePlaybackClock(0, false);
        hideMovieSeekTimelineImmediately();
        moviePlayerEpisodeSwitchInProgress = false;

        var browser = document.getElementById("bintv-movie-browser");
        var player = document.getElementById("bintv-movie-player");
        var playerTitle = document.getElementById("bintv-movie-player-title");
        var avObject = document.getElementById("bintv-movie-avplayer");
        var htmlVideo = document.getElementById("bintv-movie-html5-player");
        if (browser) browser.classList.add("player-active");
        if (player) {
            player.classList.add("show");
            player.setAttribute("tabindex", "-1");
            try { player.focus(); } catch (focusError) {}
        }
        if (avObject) avObject.setAttribute("tabindex", "-1");
        if (playerTitle) {
            playerTitle.textContent = title || "Phim";
            playerTitle.style.display = (movieTvPlaybackFallback || jvhdPlayerSession) ? "none" : "";
        }
        updateMoviePlayerStatus("Äang chuáº©n bá»‹ phÃ¡tâ€¦");
        movieSubtitleRequestToken++;
        movieCurrentSubtitleContext = subtitleContext || { name: title || "Phim", type: "movie" };
        movieSubtitleUserDisabled = true;
        movieSubtitleEnableRequested = false;
        movieSubtitleLoadState = "idle";
        movieSubtitleOptions = [];
        movieSubtitleActiveIndex = -1;
        movieSubtitleActiveSource = "";
        clearMovieSubtitleRendering();
        updateMovieSubtitleButton("CC Vietsub: Táº¯t", false);

        if (window.webapis && webapis.avplay) {
            moviePlayerUsingAVPlay = true;
            try {
                try { webapis.avplay.close(); } catch (closeError) {}
                if (avObject) avObject.style.display = "block";
                if (htmlVideo) htmlVideo.style.display = "none";
                webapis.avplay.open(url);
                webapis.avplay.setListener({
                    onbufferingstart: function () { freezeMoviePlaybackClock(); updateMoviePlayerStatus("Äang táº£i dá»¯ liá»‡uâ€¦"); },
                    onbufferingprogress: function (percent) { updateMoviePlayerStatus("Äang táº£i " + percent + "%"); },
                    onbufferingcomplete: function () { if (!moviePlayerPaused) resumeMoviePlaybackClock(); updateMoviePlayerStatus("Äang phÃ¡t"); },
                    oncurrentplaytime: function (currentTime) {
                        var reportedTime = normalizeMovieReportedTimeMilliseconds(currentTime);
                        if (isFinite(reportedTime) && reportedTime >= 0) {
                            syncMoviePlaybackClock(reportedTime, !moviePlayerPaused);
                            if (jvhdPlayerSession) handleJvhdPlaybackProgress(reportedTime);
                        }
                    },
                    onstreamcompleted: function () {
                        if (jvhdPlayerSession) { handleJvhdPlaybackCompleted(); return; }
                        if (movieTvPlaybackFallback) { handleMoviePlaybackError(); return; }
                        stopMoviePlayback(); showMovieStatus("ÄÃ£ phÃ¡t xong", false);
                    },
                    onevent: function () {},
                    onerror: function () { handleMoviePlaybackError(); },
                    onsubtitlechange: function () {},
                    ondrmevent: function () {}
                });
                webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
                try { webapis.avplay.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX"); } catch (displayError) {}
                webapis.avplay.prepareAsync(function () {
                    try {
                        webapis.avplay.play();
                        resumeMoviePlaybackClock();
                        if (player) player.focus();
                        updateMoviePlayerStatus("Äang phÃ¡t");
                    } catch (e) { handleMoviePlaybackError(); }
                }, function () { handleMoviePlaybackError(); });
                return;
            } catch (e) {
                moviePlayerUsingAVPlay = false;
            }
        }

        try {
            if (avObject) avObject.style.display = "none";
            if (htmlVideo) {
                htmlVideo.style.display = "block";
                if (shouldUseJvhdHls(url)) {
                    // [JVHD-FIX 2026-09] LIVE / VIDEO HD / PRN HUB / NEW VIDEO:
                    // HLS via hls.js (LL-HLS, fMP4) for WebView compatibility.
                    attachJvhdHls(htmlVideo, url);
                } else {
                    detachJvhdHls();
                    htmlVideo.src = url;
                }
                htmlVideo.autoplay = true;
                htmlVideo.controls = false;
                htmlVideo.onplaying = function () { moviePlayerPaused = false; resumeMoviePlaybackClock(); updateMoviePlayerStatus("Äang phÃ¡t"); };
                htmlVideo.ontimeupdate = function () {
                    var htmlTime = Number(htmlVideo.currentTime);
                    if (isFinite(htmlTime) && htmlTime >= 0) {
                        syncMoviePlaybackClock(htmlTime * 1000, !moviePlayerPaused);
                        if (jvhdPlayerSession) handleJvhdPlaybackProgress(htmlTime * 1000);
                    }
                };
                htmlVideo.onended = function () { if (jvhdPlayerSession) handleJvhdPlaybackCompleted(); };
                htmlVideo.onerror = function () { handleMoviePlaybackError(); };
                var playResult = htmlVideo.play();
                if (playResult && typeof playResult.catch === "function") playResult.catch(function () { handleMoviePlaybackError(); });
            }
        } catch (e) { handleMoviePlaybackError(); }
    }

    function stopMoviePlayback(keepPlayerVisible, preserveTvFallback) {
        cancelMovieScrubInteraction(true);
        if (!preserveTvFallback) clearMovieTvPlaybackFallback();
        movieSubtitleRequestToken++;
        closeMovieSubtitleMenu();
        closeMoviePlayerEpisodeMenu();
        clearMovieSubtitleRendering();
        movieSubtitleOptions = [];
        movieSubtitleActiveIndex = -1;
        movieCurrentSubtitleContext = null;
        movieSubtitleUserDisabled = true;
        movieSubtitleEnableRequested = false;
        movieSubtitleLoadState = "idle";
        movieSubtitleActiveSource = "";
        if (moviePlayerUsingAVPlay && window.webapis && webapis.avplay) {
            try { webapis.avplay.stop(); } catch (stopError) {}
            try { webapis.avplay.close(); } catch (closeError) {}
        }
        var htmlVideo = document.getElementById("bintv-movie-html5-player");
        if (htmlVideo) {
            detachJvhdHls();
            try { htmlVideo.pause(); } catch (e) {}
            try { htmlVideo.removeAttribute("src"); htmlVideo.load(); } catch (e) {}
        }
        var player = document.getElementById("bintv-movie-player");
        var browser = document.getElementById("bintv-movie-browser");
        if (!keepPlayerVisible) {
            if (player) player.classList.remove("show");
            if (browser) browser.classList.remove("player-active");
            moviePlayerOpen = false;
            moviePlayerEpisodeSwitchInProgress = false;
            updateMovieBrowserFocus();
            if (movieMergedRefreshPending) {
                movieMergedRefreshPending = false;
                setTimeout(function () {
                    if (movieBrowserOpen && !moviePlayerOpen && isMergedMovieCatalog(movieCatalogs[movieCatalogIndex])) loadMovieCatalog(movieCatalogIndex, 0);
                }, 0);
            }
        } else {
            if (player) player.classList.add("show");
            if (browser) browser.classList.add("player-active");
            moviePlayerOpen = true;
        }
        moviePlayerPaused = false;
        moviePlayerUsingAVPlay = false;
        cancelMovieScrubInteraction(true);
        resetMovieSeekOperationState();
        moviePlaybackReportedTimeScale = 0;
        moviePlaybackLastRawTime = -1;
        moviePlaybackLastRawAt = 0;
        syncMoviePlaybackClock(0, false);
        hideMovieSeekTimelineImmediately();
    }

    function toggleMoviePlayback() {
        if (!moviePlayerOpen) return;
        if (moviePlayerUsingAVPlay && window.webapis && webapis.avplay) {
            try {
                if (moviePlayerPaused) { webapis.avplay.play(); moviePlayerPaused = false; resumeMoviePlaybackClock(); updateMoviePlayerStatus("Äang phÃ¡t"); }
                else { freezeMoviePlaybackClock(); webapis.avplay.pause(); moviePlayerPaused = true; updateMoviePlayerStatus("Táº¡m dá»«ng"); }
            } catch (e) {}
            return;
        }
        var video = document.getElementById("bintv-movie-html5-player");
        if (!video) return;
        try {
            if (video.paused) { video.play(); moviePlayerPaused = false; resumeMoviePlaybackClock(); updateMoviePlayerStatus("Äang phÃ¡t"); }
            else { freezeMoviePlaybackClock(); video.pause(); moviePlayerPaused = true; updateMoviePlayerStatus("Táº¡m dá»«ng"); }
        } catch (e) {}
    }

    function performMovieScrubSeek(requestedTarget) {
        if (!moviePlayerOpen || movieSubtitleMenuOpen || moviePlayerEpisodeMenuOpen) return;
        var bounds = getMovieSeekBounds();
        if (!bounds) { updateMoviePlayerStatus("KhÃ´ng Ä‘á»c Ä‘Æ°á»£c vá»‹ trÃ­ video Ä‘á»ƒ tua"); scheduleMovieSeekTimelineHide(450); return; }
        var target = clampMovieSeekTarget(requestedTarget, bounds.duration);
        updateMovieSeekTimeline(bounds.current, target, bounds.duration);

        if (movieSeekInProgress) {
            moviePendingSeekTargetMilliseconds = target;
            updateMoviePlayerStatus("ÄÃ£ chá»n " + formatMovieSeekTime(target) + ", Ä‘ang chá» seek hiá»‡n táº¡i");
            return;
        }

        if (Math.abs(target - bounds.current) < 1) {
            scheduleMovieSeekTimelineHide(450);
            return;
        }

        if (moviePlayerUsingAVPlay && window.webapis && webapis.avplay) {
            var state = "";
            try { if (webapis.avplay.getState) state = String(webapis.avplay.getState() || "").toUpperCase(); } catch (stateError) {}
            if (state && state !== "READY" && state !== "PLAYING" && state !== "PAUSED") {
                updateMoviePlayerStatus("Video chÆ°a sáºµn sÃ ng Ä‘á»ƒ tua");
                scheduleMovieSeekTimelineHide(450);
                return;
            }
            if (!webapis.avplay.seekTo) {
                updateMoviePlayerStatus("Nguá»“n phim nÃ y khÃ´ng há»— trá»£ tua");
                scheduleMovieSeekTimelineHide(450);
                return;
            }

            var current = bounds.current;
            var operationId = ++movieSeekOperationSerial;
            var operationFinished = false;
            var operationWatchdog = null;
            movieSeekInProgress = true;
            movieSeekActiveTargetMilliseconds = target;
            moviePendingSeekTargetMilliseconds = -1;
            updateMoviePlayerStatus("Äang chuyá»ƒn Ä‘áº¿n " + formatMovieSeekTime(target) + "â€¦");

            function clearOperationWatchdog() {
                if (operationWatchdog) { clearTimeout(operationWatchdog); operationWatchdog = null; }
            }

            function continuePlaybackAfterSeek() {
                try {
                    var currentState = webapis.avplay.getState ? String(webapis.avplay.getState() || "").toUpperCase() : "";
                    if (currentState === "READY" || currentState === "PAUSED") webapis.avplay.play();
                    moviePlayerPaused = false;
                } catch (playError) {}
            }

            function finishSeek(success) {
                if (operationFinished || operationId !== movieSeekOperationSerial) return;
                operationFinished = true;
                clearOperationWatchdog();
                movieSeekFailureHandler = null;
                movieSeekCancelOperation = null;
                movieSeekInProgress = false;
                movieSeekActiveTargetMilliseconds = -1;
                movieSeekErrorGraceUntil = Date.now() + 1500;
                if (success) {
                    syncMoviePlaybackClock(target, true);
                    continuePlaybackAfterSeek();
                    updateMovieSeekTimeline(target, target, bounds.duration);
                    updateMoviePlayerStatus("Äang phÃ¡t Â· " + formatMovieSeekTime(target));
                } else updateMoviePlayerStatus("Tua khÃ´ng thÃ nh cÃ´ng, váº«n giá»¯ trÃ¬nh phÃ¡t");
                var pendingTarget = moviePendingSeekTargetMilliseconds;
                moviePendingSeekTargetMilliseconds = -1;
                if (pendingTarget >= 0 && Math.abs(pendingTarget - target) >= 1 && moviePlayerOpen) {
                    setTimeout(function () { performMovieScrubSeek(pendingTarget); }, 0);
                } else scheduleMovieSeekTimelineHide(450);
            }

            function verifySeekAfterTimeout() {
                if (operationFinished || operationId !== movieSeekOperationSerial) return;
                var observed = current;
                try { observed = Number(webapis.avplay.getCurrentTime()) || current; } catch (observeError) {}
                finishSeek(Math.abs(observed - target) < 2000 || Math.abs(observed - current) >= 1000);
            }

            movieSeekCancelOperation = function () {
                if (operationFinished) return;
                operationFinished = true;
                clearOperationWatchdog();
            };
            movieSeekFailureHandler = function () { finishSeek(false); };

            try {
                webapis.avplay.seekTo(target, function () { finishSeek(true); }, function () { finishSeek(false); });
                if (!operationFinished) operationWatchdog = setTimeout(verifySeekAfterTimeout, 4000);
            } catch (seekError) { finishSeek(false); }
            return;
        }

        var video = document.getElementById("bintv-movie-html5-player");
        if (video) {
            try {
                video.currentTime = target / 1000;
                var playResult = video.play();
                if (playResult && typeof playResult.catch === "function") playResult.catch(function () {});
                moviePlayerPaused = false;
                syncMoviePlaybackClock(target, true);
                updateMovieSeekTimeline(target, target, bounds.duration);
                updateMoviePlayerStatus("Äang phÃ¡t Â· " + formatMovieSeekTime(target));
            } catch (htmlSeekError) {
                updateMoviePlayerStatus("Nguá»“n phim nÃ y khÃ´ng há»— trá»£ tua táº¡i vá»‹ trÃ­ hiá»‡n táº¡i");
            }
            scheduleMovieSeekTimelineHide(450);
        }
    }

    function handleMovieBackAction() {
        if (jvhdQualitySelectorOpen) { closeJvhdQualitySelector(true); return true; }
        if (jvhdPlayerSession && moviePlayerOpen) { closeJvhdPlayback(true); return true; }
        if (movieBrowserOpen || moviePlayerOpen || movieSubtitleMenuOpen || moviePlayerEpisodeMenuOpen || movieSearchOpen || movieFilterMenuOpen) cancelMovieScrubInteraction(true);
        if (movieFilterMenuOpen) { closeMovieFilterMenu(); return true; }
        if (movieSearchOpen) { movieSearchToken++; closeMovieSearch(); return true; }
        if (movieSubtitleMenuOpen) { closeMovieSubtitleMenu(); return true; }
        if (moviePlayerEpisodeMenuOpen) { closeMoviePlayerEpisodeMenu(); return true; }
        if (moviePlayerOpen) { stopMoviePlayback(); return true; }
        if (movieEpisodeOpen) { closeMovieEpisodes(); return true; }
        if (movieSearchResultsActive) { clearMovieSearchResults(); return true; }
        if (movieBrowserOpen) { closeMovieBrowser(); return true; }
        return false;
    }

    function handleMovieInterfaceKey(left, right, up, down, ok, e) {
        if (jvhdQualitySelectorOpen) return handleJvhdQualitySelectorKey(left, right, up, down, ok);
        if (movieFilterMenuOpen) {
            if (up || left) movieFilterMenuIndex--;
            else if (down || right) movieFilterMenuIndex++;
            else if (ok) { selectMovieFilterMenuItem(); return true; }
            if (movieFilterMenuIndex < 0) movieFilterMenuIndex = MOVIE_FILTER_MENU_OPTIONS.length - 1;
            if (movieFilterMenuIndex >= MOVIE_FILTER_MENU_OPTIONS.length) movieFilterMenuIndex = 0;
            renderMovieFilterMenu();
            return true;
        }
        if (movieSearchOpen) {
            if (movieSearchEditing) {
                if (ok) { movieSearchEditing = false; submitMovieSearch(); return true; }
                if (left || right || up || down) {
                    movieSearchEditing = false;
                    var editingInput = document.getElementById("bintv-movie-search-input");
                    if (editingInput) try { editingInput.blur(); } catch (blurError) {}
                }
            }
            if (left || up) movieSearchFocusIndex--;
            else if (right || down) movieSearchFocusIndex++;
            else if (ok) { activateMovieSearchControl(); return true; }
            if (movieSearchFocusIndex < 0) movieSearchFocusIndex = 2;
            if (movieSearchFocusIndex > 2) movieSearchFocusIndex = 0;
            updateMovieSearchFocus();
            return true;
        }

        if (movieSubtitleMenuOpen) {
            resetMovieSubtitleMenuTimer();
            if (up) movieSubtitleMenuIndex--;
            else if (down) movieSubtitleMenuIndex++;
            else if (ok) { selectMovieSubtitleMenuItem(); return true; }
            var subtitleMenuLength = getMovieSubtitleMenuItemCount();
            if (movieSubtitleMenuIndex < 0) movieSubtitleMenuIndex = subtitleMenuLength - 1;
            if (movieSubtitleMenuIndex >= subtitleMenuLength) movieSubtitleMenuIndex = 0;
            updateMovieSubtitleMenuFocus();
            return true;
        }

        if (moviePlayerEpisodeMenuOpen) {
            if (left) moviePlayerEpisodeIndex--;
            else if (right) moviePlayerEpisodeIndex++;
            else if (up || down) { closeMoviePlayerEpisodeMenu(); return true; }
            else if (ok) { selectMoviePlayerEpisode(); return true; }
            if (moviePlayerEpisodeIndex < 0) moviePlayerEpisodeIndex = movieEpisodes.length - 1;
            if (moviePlayerEpisodeIndex >= movieEpisodes.length) moviePlayerEpisodeIndex = 0;
            updateMoviePlayerEpisodeFocus();
            return true;
        }

        if (moviePlayerOpen) {
            if (left || right) {
                startMovieScrub(left ? -1 : 1);
            } else if (up) {
                if (!movieScrubKeyDown && openJvhdQualitySelector()) return true;
                cancelMovieScrubInteraction(true);
                openMovieSubtitleMenu();
            } else if (down) {
                cancelMovieScrubInteraction(true);
                openMoviePlayerEpisodeMenu();
            } else if (ok) toggleMoviePlayback();
            return true;
        }

        if (movieEpisodeOpen) {
            if (left || up) movieEpisodeIndex--;
            else if (right || down) movieEpisodeIndex++;
            else if (ok) { selectMovieEpisode(); return true; }
            if (movieEpisodeIndex < 0) movieEpisodeIndex = movieEpisodes.length - 1;
            if (movieEpisodeIndex >= movieEpisodes.length) movieEpisodeIndex = 0;
            updateMovieEpisodeFocus();
            return true;
        }

        if (!movieBrowserOpen) return false;
        if (movieBrowserFocusArea === "filters") {
            if (left && movieFilterIndex === 1) movieBrowserFocusArea = "search";
            else if (right && movieFilterIndex === 0) movieBrowserFocusArea = "search";
            else if (down) movieBrowserFocusArea = movieItems.length > 0 ? "items" : "catalogs";
            else if (ok) {
                if (movieFilterIndex === 1) { openMovieFilterMenu(); return true; }
                movieFilterMode = "all";
                applyCurrentMovieFilter();
                return true;
            }
            if (movieFilterIndex < 0) movieFilterIndex = 0;
            if (movieFilterIndex > 1) movieFilterIndex = 1;
        } else if (movieBrowserFocusArea === "search") {
            if (left) { movieBrowserFocusArea = "filters"; movieFilterIndex = 0; }
            else if (right) { movieBrowserFocusArea = "filters"; movieFilterIndex = 1; }
            else if (down) movieBrowserFocusArea = movieItems.length > 0 ? "items" : "catalogs";
            else if (ok) { openMovieSearch(); return true; }
        } else if (movieBrowserFocusArea === "catalogs") {
            if (up && movieCatalogIndex === 0) movieBrowserFocusArea = "filters";
            else if (up) movieCatalogIndex--;
            else if (down) movieCatalogIndex++;
            else if (right && movieItems.length > 0) movieBrowserFocusArea = "items";
            else if (ok) { loadMovieCatalog(movieCatalogIndex, 0); return true; }
            if (movieCatalogIndex < 0) movieCatalogIndex = 0;
            if (movieCatalogIndex >= movieCatalogs.length) movieCatalogIndex = movieCatalogs.length - 1;
        } else {
            var columns = 5;
            if (left) {
                if (movieItemIndex % columns === 0) movieBrowserFocusArea = "catalogs";
                else movieItemIndex--;
            } else if (right && movieItemIndex < movieItems.length - 1) movieItemIndex++;
            else if (up) {
                if (movieItemIndex - columns < 0) movieBrowserFocusArea = "filters";
                else movieItemIndex -= columns;
            } else if (down && movieItemIndex + columns < movieItems.length) movieItemIndex += columns;
            else if (ok && movieItems[movieItemIndex] && !movieFilterInProgress) { openMovieItem(movieItems[movieItemIndex]); return true; }
        }
        updateMovieBrowserFocus();
        return true;
    }

    function getMovieBootstrapCache() {
        if (movieBootstrapCache && Date.now() - movieBootstrapCache.updatedAt <= MOVIE_CATALOG_CACHE_STALE_MAX) return movieBootstrapCache;
        var stored = readMoviePersistentCache("bootstrap", MOVIE_CONFIG_URL);
        if (stored && stored.manifestUrl && stored.manifest && Array.isArray(stored.manifest.catalogs)) {
            movieBootstrapCache = { manifestUrl: stored.manifestUrl, manifest: stored.manifest, updatedAt: stored.updatedAt };
            return movieBootstrapCache;
        }
        return null;
    }

    function cacheMovieBootstrap(manifestUrl, manifest) {
        movieBootstrapCache = { manifestUrl: manifestUrl, manifest: manifest, updatedAt: Date.now() };
        writeMoviePersistentCache("bootstrap", MOVIE_CONFIG_URL, movieBootstrapCache);
        return movieBootstrapCache;
    }

    function fetchMovieBootstrapShared(success, failure) {
        if (movieBootstrapRequestInFlight) {
            movieBootstrapRequestInFlight.push({ success: success, failure: failure });
            return;
        }
        movieBootstrapRequestInFlight = [{ success: success, failure: failure }];

        function finishSuccess(payload) {
            var listeners = movieBootstrapRequestInFlight || [];
            movieBootstrapRequestInFlight = null;
            for (var i = 0; i < listeners.length; i++) try { listeners[i].success(payload); } catch (callbackError) {}
        }

        function finishFailure(error) {
            var listeners = movieBootstrapRequestInFlight || [];
            movieBootstrapRequestInFlight = null;
            for (var i = 0; i < listeners.length; i++) try { listeners[i].failure(error); } catch (callbackError) {}
        }

        var requestUrl = MOVIE_CONFIG_URL + (MOVIE_CONFIG_URL.indexOf("?") === -1 ? "?" : "&") + "_=" + Date.now();
        requestJson(requestUrl, MOVIE_REQUEST_TIMEOUT, function (data) {
            var targetUrl = normalizeMovieManifestUrl(extractMovieTargetUrl(data));
            if (!targetUrl) { finishFailure(new Error("Cáº¥u hÃ¬nh Phim khÃ´ng cÃ³ target_url")); return; }
            if (!isValidMovieTargetUrl(targetUrl)) { finishFailure(new Error("target_url cá»§a Phim khÃ´ng há»£p lá»‡")); return; }
            requestJson(targetUrl, MOVIE_REQUEST_TIMEOUT, function (manifest) {
                if (!manifest || !Array.isArray(manifest.catalogs)) { finishFailure(new Error("Manifest Phim khÃ´ng há»£p lá»‡")); return; }
                finishSuccess(cacheMovieBootstrap(targetUrl, manifest));
            }, finishFailure);
        }, finishFailure);
    }

    function buildMoviePrefetchCatalogQueue(manifest) {
        var grouped = groupMovieCatalogsByType(manifest && Array.isArray(manifest.catalogs) ? manifest.catalogs : []);
        var priority = [];
        var remaining = [];
        var counts = { movie: 0, series: 0 };
        for (var i = 0; i < grouped.length; i++) {
            var catalog = grouped[i];
            if (!catalog || (catalog.type !== "movie" && catalog.type !== "series")) continue;
            if (counts[catalog.type] < MOVIE_PREFETCH_PRIORITY_PER_TYPE) { priority.push(catalog); counts[catalog.type]++; }
            else remaining.push(catalog);
        }
        return priority.concat(remaining);
    }

    function prefetchMovieCatalogQueue(payload) {
        if (!payload || !payload.manifestUrl || !payload.manifest) return;
        var baseUrl = getMovieBaseUrl(payload.manifestUrl);
        var queue = buildMoviePrefetchCatalogQueue(payload.manifest);
        var nextIndex = 0;
        var active = 0;
        var resumeTimer = null;

        function launchMore() {
            if (movieBrowserOpen || movieLaunchInProgress) {
                if (!resumeTimer) resumeTimer = setTimeout(function () { resumeTimer = null; launchMore(); }, 750);
                return;
            }
            while (active < MOVIE_PREFETCH_CONCURRENCY && nextIndex < queue.length) {
                (function (catalog) {
                    var cached = getMovieCatalogCacheEntry(catalog, baseUrl);
                    if (cached && Date.now() - cached.updatedAt <= MOVIE_CATALOG_BACKGROUND_REFRESH_AGE) { launchMore(); return; }
                    active++;
                    fetchMovieCatalogShared(catalog, baseUrl, function () { active--; launchMore(); }, function () { active--; launchMore(); });
                })(queue[nextIndex++]);
            }
        }
        launchMore();
    }

    function startMovieBackgroundPrefetch() {
        if (moviePrefetchStarted || movieBrowserOpen || movieLaunchInProgress) return;
        moviePrefetchStarted = true;
        var cached = getMovieBootstrapCache();
        if (cached) prefetchMovieCatalogQueue(cached);
        fetchMovieBootstrapShared(function (payload) { prefetchMovieCatalogQueue(payload); }, function () {});
    }

    function scheduleMovieBackgroundPrefetch() {
        if (moviePrefetchTimer || moviePrefetchStarted) return;
        moviePrefetchTimer = setTimeout(function () {
            moviePrefetchTimer = null;
            startMovieBackgroundPrefetch();
        }, MOVIE_PREFETCH_DELAY);
    }

    /* =====================================================
       JVHD - mÃ n hÃ¬nh native (Header + Sidebar + Grid + Player dÃ¹ng chung)
       Website nguá»“n chá»‰ Ä‘Æ°á»£c táº£i báº±ng XHR Ä‘á»ƒ trÃ­ch xuáº¥t media. Redirect khÃ¡c
       origin, popunder vÃ  landing page khÃ´ng bao giá» Ä‘Æ°á»£c Ä‘Æ°a lÃªn giao diá»‡n.
       ===================================================== */
    function extractJvhdSources(data) {
        var payload = data;
        if (data && data.record && typeof data.record === "object") payload = data.record;
        if (!payload || typeof payload !== "object") return [];
        var sources = [];
        var keys = Object.keys(payload);
        keys.sort(function (a, b) {
            var an = parseInt(String(a).replace(/\D+/g, ""), 10);
            var bn = parseInt(String(b).replace(/\D+/g, ""), 10);
            if (isFinite(an) && isFinite(bn) && an !== bn) return an - bn;
            return String(a).localeCompare(String(b));
        });
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            if (!/^source/i.test(key)) continue;
            var entry = payload[key];
            if (/^source\d+$/i.test(key) && entry && typeof entry === "object" &&
                typeof entry.name === "string" && entry.name.trim() &&
                typeof entry.url === "string" && isValidMovieTargetUrl(entry.url)) {
                // [BinTV] Giá»¯ láº¡i parse_mode/extractor tá»« TargetUrl. TÃªn vÃ  URL
                // Ä‘á»u thuá»™c vá» object source nÃ y; khÃ´ng dÃ¹ng danh sÃ¡ch cá»‘ Ä‘á»‹nh.
                var jvhdSourceEntry = { name: entry.name.trim(), url: entry.url };
                if (typeof entry.parse_mode === "string" && entry.parse_mode) jvhdSourceEntry.parseMode = entry.parse_mode.toLowerCase();
                if (typeof entry.extractor === "string" && entry.extractor) jvhdSourceEntry.extractor = entry.extractor.toLowerCase();
                sources.push(jvhdSourceEntry);
            }
        }
        return sources;
    }

    function requestJvhdText(url, timeout, callback) {
        var xhr = new XMLHttpRequest();
        var finished = false;
        var timer = null;
        function finish(error) {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            var result = null;
            if (!error) {
                var contentType = "";
                try { contentType = xhr.getResponseHeader("Content-Type") || ""; } catch (headerError) {}
                result = {
                    text: xhr.responseText || "",
                    url: xhr.responseURL || url,
                    contentType: contentType,
                    status: xhr.status || 0
                };
            }
            try { callback(error || null, result); } catch (callbackError) {}
        }
        try {
            xhr.open("GET", url, true);
            xhr.timeout = timeout || JVHD_REQUEST_TIMEOUT;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if ((xhr.status >= 200 && xhr.status < 400) || (xhr.status === 0 && xhr.responseText)) finish(null);
                else finish(new Error("HTTP " + xhr.status));
            };
            xhr.onerror = function () { finish(new Error("Network error")); };
            xhr.ontimeout = function () { finish(new Error("Request timeout")); };
            timer = setTimeout(function () { try { xhr.abort(); } catch (abortError) {} finish(new Error("Request timeout")); }, (timeout || JVHD_REQUEST_TIMEOUT) + 500);
            xhr.send();
        } catch (error) { finish(error); }
        return xhr;
    }

    // [JVHD-AUTH-FIX] SHA-256 (UTF-8 in, lowercase hex out), implemented in
    // pure JS so the exact formula is transparent and verifiable. This replaces
    // the opaque native hash which did not apply the SALT.
    function jvhdSha256Hex(message) {
        function utf8Bytes(str) {
            var bytes = [];
            for (var i = 0; i < str.length; i++) {
                var c = str.charCodeAt(i);
                if (c < 0x80) {
                    bytes.push(c);
                } else if (c < 0x800) {
                    bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
                } else if (c >= 0xd800 && c <= 0xdbff) {
                    var c2 = str.charCodeAt(++i);
                    var cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
                    bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
                } else {
                    bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
                }
            }
            return bytes;
        }
        var K = [
            0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
            0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
            0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
            0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
            0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
            0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
            0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
            0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
        ];
        var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        var bytes = utf8Bytes(message);
        var origLen = bytes.length;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        var bitLen = origLen * 8;
        var hi = Math.floor(bitLen / 0x100000000);
        var lo = bitLen >>> 0;
        bytes.push((hi >>> 24)&0xff,(hi >>> 16)&0xff,(hi >>> 8)&0xff,hi&0xff);
        bytes.push((lo >>> 24)&0xff,(lo >>> 16)&0xff,(lo >>> 8)&0xff,lo&0xff);
        function rotr(x,n){ return (x>>>n)|(x<<(32-n)); }
        for (var off = 0; off < bytes.length; off += 64) {
            var w = new Array(64);
            for (var i = 0; i < 16; i++) {
                w[i] = (bytes[off+i*4]<<24)|(bytes[off+i*4+1]<<16)|(bytes[off+i*4+2]<<8)|(bytes[off+i*4+3]);
            }
            for (var j = 16; j < 64; j++) {
                var s0 = rotr(w[j-15],7)^rotr(w[j-15],18)^(w[j-15]>>>3);
                var s1 = rotr(w[j-2],17)^rotr(w[j-2],19)^(w[j-2]>>>10);
                w[j] = (w[j-16] + s0 + w[j-7] + s1) | 0;
            }
            var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
            for (var t = 0; t < 64; t++) {
                var S1 = rotr(e,6)^rotr(e,11)^rotr(e,25);
                var ch = (e&f)^((~e)&g);
                var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
                var S0 = rotr(a,2)^rotr(a,13)^rotr(a,22);
                var maj = (a&b)^(a&c)^(b&c);
                var t2 = (S0 + maj) | 0;
                h=g; g=f; f=e; e=(d+t1)|0; d=c; c=b; b=a; a=(t2+t1)|0;
            }
            H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
            H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
        }
        var hex = "";
        for (var k = 0; k < 8; k++) {
            hex += ("00000000" + ((H[k]>>>0).toString(16))).slice(-8);
        }
        return hex;
    }

    // [JVHD-AUTH-FIX] Fetch Salt.txt (plain text) from the canonical GitLab URL.
    // The salt is the second operand of SHA-256(lowercase(username) + SALT).
    // Retries transient failures the same way TargetUrl.txt does.
    function fetchJvhdSalt(callback, attempt) {
        attempt = typeof attempt === "number" ? attempt : 0;
        var url = JVHD_SALT_URL;
        var timeout = JVHD_REQUEST_TIMEOUT;
        function finish(error, value) {
            try { if (callback) callback(error, value); } catch (e) {}
        }
        function isTransient(status) {
            return !status || status === 408 || status === 429 || status >= 500;
        }
        function doRequest(currentAttempt) {
            var xhr = new XMLHttpRequest();
            var reqDone = false;
            var reqTimer = null;
            function reqFinish(err, text) {
                if (reqDone) return;
                reqDone = true;
                if (reqTimer) clearTimeout(reqTimer);
                if (err) {
                    var transient = err && (err.message === "Request timeout" || err.message === "Network error" ||
                        (err.message && err.message.indexOf("HTTP ") === 0 && isTransient(parseInt(err.message.substring(5), 10))));
                    if (transient && currentAttempt < JVHD_TARGETURL_RETRY_COUNT) {
                        setTimeout(function () { doRequest(currentAttempt + 1); }, 400 * Math.pow(2, currentAttempt));
                        return;
                    }
                    finish(err, null);
                    return;
                }
                // Strip BOM + surrounding whitespace/newline so the salt bytes
                // are exactly what the hash formula expects.
                var s = String(text || "").replace(/^ï»¿/, "").trim();
                if (!s) { finish(new Error("Salt.txt empty"), null); return; }
                jvhdSalt = s;
                finish(null, s);
            }
            try {
                xhr.open("GET", url, true);
                xhr.timeout = timeout;
                xhr.onreadystatechange = function () {
                    if (xhr.readyState !== 4) return;
                    if (xhr.status >= 200 && xhr.status < 400) {
                        var ct = "";
                        try { ct = xhr.getResponseHeader("Content-Type") || ""; } catch (e) {}
                        var rt = xhr.responseText || "";
                        if (ct.toLowerCase().indexOf("text/html") !== -1 ||
                            rt.trim().indexOf("<!DOCTYPE") === 0 || rt.trim().indexOf("<html") === 0) {
                            reqFinish(new Error("Salt.txt returned HTML (redirect)"), null);
                            return;
                        }
                        reqFinish(null, rt);
                    } else {
                        reqFinish(new Error("HTTP " + xhr.status), null);
                    }
                };
                xhr.onerror = function () { reqFinish(new Error("Network error"), null); };
                xhr.ontimeout = function () { reqFinish(new Error("Request timeout"), null); };
                reqTimer = setTimeout(function () { try { xhr.abort(); } catch (e) {} reqFinish(new Error("Request timeout"), null); }, timeout + 500);
                xhr.send();
            } catch (sendErr) { reqFinish(new Error("Network error"), null); }
        }
        doRequest(attempt);
    }

    // [JVHD-VIP2 2026-09] Fetch TargetUrl.txt directly from GitLab raw URL.
    // Handles redirects, HTTP errors, JSON parsing, and validation.
    // Retries on transient failures (timeout, 5xx, network error).
    function fetchJvhdTargetUrl(callback, attempt) {
        attempt = typeof attempt === "number" ? attempt : 0;
        var url = JVHD_TARGETURL_URL;
        var timeout = JVHD_REQUEST_TIMEOUT;
        var maxAttempts = JVHD_TARGETURL_RETRY_COUNT + 1;

        function finish(error, data) {
            try { callback(error, data); } catch (callbackError) {}
        }

        function isTransientError(status) {
            return !status || status === 408 || status === 429 || status >= 500;
        }

        function doRequest(currentAttempt) {
            var xhr = new XMLHttpRequest();
            var reqFinished = false;
            var reqTimer = null;

            function reqFinish(err, result) {
                if (reqFinished) return;
                reqFinished = true;
                if (reqTimer) clearTimeout(reqTimer);

                if (err) {
                    var transient = err && (err.message === "Request timeout" || err.message === "Network error" ||
                        (err.message && err.message.indexOf("HTTP ") === 0 && isTransientError(parseInt(err.message.substring(5), 10))));
                    if (transient && currentAttempt < JVHD_TARGETURL_RETRY_COUNT) {
                        var wait = 400 * Math.pow(2, currentAttempt);
                        setTimeout(function () { doRequest(currentAttempt + 1); }, wait);
                        return;
                    }
                    finish(err, null);
                    return;
                }

                var text = result.text || "";
                if (!text) {
                    finish(new Error("TargetUrl.txt empty"), null);
                    return;
                }

                var json;
                try {
                    json = JSON.parse(text);
                } catch (parseError) {
                    finish(new Error("TargetUrl.txt JSON invalid: " + parseError.message), null);
                    return;
                }

                if (!json || typeof json !== "object") {
                    finish(new Error("TargetUrl.txt not an object"), null);
                    return;
                }

                var hasSource = false;
                var keys = Object.keys(json);
                for (var i = 0; i < keys.length; i++) {
                    var key = keys[i];
                    if (/^source\d+$/i.test(key)) {
                        var entry = json[key];
                        if (entry && typeof entry === "object" && typeof entry.name === "string" && entry.name.trim() &&
                            typeof entry.url === "string" && entry.url.trim()) {
                            hasSource = true;
                            break;
                        }
                    }
                }
                if (!hasSource) {
                    finish(new Error("TargetUrl.txt no valid source"), null);
                    return;
                }

                finish(null, json);
            }

            try {
                xhr.open("GET", url, true);
                xhr.timeout = timeout;
                xhr.onreadystatechange = function () {
                    if (xhr.readyState !== 4) return;
                    if (xhr.status >= 200 && xhr.status < 400) {
                        var contentType = "";
                        try { contentType = xhr.getResponseHeader("Content-Type") || ""; } catch (e) {}
                        var responseText = xhr.responseText || "";
                        if (contentType.toLowerCase().indexOf("text/html") !== -1 ||
                            responseText.trim().indexOf("<!DOCTYPE") === 0 ||
                            responseText.trim().indexOf("<html") === 0) {
                            reqFinish(new Error("TargetUrl.txt returned HTML (redirect)"), null);
                            return;
                        }
                        reqFinish(null, {
                            text: responseText,
                            url: xhr.responseURL || url,
                            contentType: contentType,
                            status: xhr.status
                        });
                    } else {
                        reqFinish(new Error("HTTP " + xhr.status), null);
                    }
                };
                xhr.onerror = function () { reqFinish(new Error("Network error"), null); };
                xhr.ontimeout = function () { reqFinish(new Error("Request timeout"), null); };
                reqTimer = setTimeout(function () { try { xhr.abort(); } catch (e) {} reqFinish(new Error("Request timeout"), null); }, timeout + 500);
                xhr.send();
            } catch (e) { reqFinish(e, null); }
        }

        doRequest(attempt);
    }

    // [BinTV ISP-BYPASS 2026-08] Táº£i text nguá»“n CÃ“ dá»± phÃ²ng qua proxy native:
    // má»™t sá»‘ nhÃ  máº¡ng (Viettel/Vinaphone/...) cháº·n truy cáº­p trá»±c tiáº¿p tá»«
    // WebView tá»›i tÃªn miá»n ngÆ°á»ié•¿å¤§ (DNS bá»‹ Ä‘á»‹nh hÆ°á»›ng sai -> request lá»—i/
    // rá»—ng). Thá»­ tháº³ng trÆ°á»›c; náº¿u lá»—i hoáº·c rá»—ng vÃ  cÃ³ proxy native thÃ¬ táº£i láº¡i
    // qua proxy (MediaProxyServer tá»± giáº£i quyáº¿t DNS an toÃ n qua DoH + Ä‘Ãºng
    // Referer/UA). response.url luÃ´n lÃ  URL Gá»C Ä‘á»ƒ logic origin/relative cá»§a
    // caller giá»¯ nguyÃªn 100%.
    function jvhdFetchTextSmart(url, timeout, referer, callback) {
        var active = requestJvhdText(url, timeout, function (error, response) {
            if (!error && response && response.text) { callback(null, response); return; }
            var proxied = jvhdProxiedFetchUrl(url, referer || "");
            if (!proxied) { callback(error || new Error("fetch-failed"), response); return; }
            active = requestJvhdText(proxied, timeout, function (proxyError, proxyResponse) {
                if (proxyError || !proxyResponse || !proxyResponse.text) {
                    callback(proxyError || error || new Error("fetch-failed"), null);
                    return;
                }
                proxyResponse.url = url; // giá»¯ URL gá»‘c cho origin-check + relative
                callback(null, proxyResponse);
            });
        });
        return {
            abort: function () {
                try { if (active && active.abort) active.abort(); } catch (abortError) {}
            }
        };
    }

    function absoluteUrl(base, src) {
        if (!src) return "";
        src = String(src).replace(/^\s+|\s+$/g, "");
        if (!src || /^(?:javascript|data|blob|about):/i.test(src)) return "";
        if (/^https?:\/\//i.test(src)) return src;
        if (src.indexOf("//") === 0) {
            try { var protocolLink = document.createElement("a"); protocolLink.href = base; return (protocolLink.protocol === "http:" ? "http:" : "https:") + src; }
            catch (protocolError) { return "https:" + src; }
        }
        try {
            var a = document.createElement("a");
            a.href = base;
            if (src.charAt(0) === "/") return a.protocol + "//" + a.host + src;
            return a.protocol + "//" + a.host + a.pathname.replace(/[^/]*$/, "") + src;
        } catch (e) { return ""; }
    }

    function jvhdUrlInfo(raw, base) {
        var resolved = absoluteUrl(base || "file:///android_asset/index.html", raw);
        if (!resolved) return null;
        try {
            var a = document.createElement("a");
            a.href = resolved;
            if ((a.protocol !== "http:" && a.protocol !== "https:") || !a.hostname) return null;
            return {
                url: a.href || resolved,
                protocol: String(a.protocol || "").toLowerCase(),
                host: String(a.host || "").toLowerCase(),
                hostname: String(a.hostname || "").toLowerCase(),
                port: String(a.port || ""),
                origin: String(a.protocol || "").toLowerCase() + "//" + String(a.host || "").toLowerCase(),
                pathname: String(a.pathname || "/"),
                search: String(a.search || "")
            };
        } catch (e) { return null; }
    }

    function jvhdNormalizeHostname(hostname) {
        return String(hostname || "").toLowerCase().replace(/^www\./, "");
    }

    function isSameJvhdOrigin(first, second) {
        var a = typeof first === "string" ? jvhdUrlInfo(first, first) : first;
        var b = typeof second === "string" ? jvhdUrlInfo(second, second) : second;
        if (!a || !b) return false;
        return a.protocol === b.protocol && a.port === b.port && jvhdNormalizeHostname(a.hostname) === jvhdNormalizeHostname(b.hostname);
    }

    function decodeJvhdHtml(value) {
        var text = String(value == null ? "" : value);
        try { var area = document.createElement("textarea"); area.innerHTML = text; text = area.value; } catch (e) {}
        return text.replace(/\\u0026/gi, "&").replace(/\\u003d/gi, "=").replace(/\\\//g, "/").replace(/^\s+|\s+$/g, "");
    }

    function decodeJvhdUrlValue(value, base) {
        var decoded = decodeJvhdHtml(value).replace(/^['\"]|['\"]$/g, "");
        if (/^https?%3a/i.test(decoded)) {
            try { decoded = decodeURIComponent(decoded); } catch (decodeError) {}
        }
        return absoluteUrl(base, decoded);
    }

    function isJvhdDirectMediaUrl(url) {
        var info = jvhdUrlInfo(url, url);
        if (!info) return false;
        var target = (info.pathname + info.search).toLowerCase();
        return /\.(?:m3u8|mpd|mp4|m4v|webm|mov|mkv|ts)(?:$|[/?&#])/.test(target);
    }

    function isJvhdPreviewMediaUrl(url) {
        var lower = String(url || "").toLowerCase();
        return /(?:thumb|thumbnail|sprite|preview|trailer|teaser|flipbook|_fb\.mp4|\/thumbs?[_/.-])/.test(lower);
    }

    function isJvhdAdLikeUrl(url, context) {
        if (isJvhdDirectMediaUrl(url)) return false;
        var text = (String(url || "") + " " + String(context || "")).toLowerCase();
        return /(?:^|[\s._\-\/?&=])(ads?|advert|banner|popunder|popup|clickthrough|promo|campaign|affiliate|landing|interstitial|redirect|tracker|tracking|idzone|zoneid)(?:$|[\s._\-\/?&=])/.test(text) || /[?&]utm_(?:source|medium|campaign|term|content)=/.test(text);
    }

    function collectJvhdCardMeta(anchor, title) {
        var selectors = ".duration,.time,.ribbon,.quality,.video-quality,.views,.view-count,.preview-date,.status,.online,.location";
        var node = anchor;
        var values = [];
        var seen = {};
        for (var depth = 0; node && depth < 5 && values.length < 2; depth++, node = node.parentNode) {
            if (!node.querySelectorAll) continue;
            var parts = node.querySelectorAll(selectors);
            for (var i = 0; i < parts.length && values.length < 2; i++) {
                var value = String(parts[i].textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
                if (!value || value === title || value.length > 80 || seen[value]) continue;
                seen[value] = true;
                values.push(value);
            }
            if (!values.length && node.children) {
                for (var childIndex = 0; childIndex < node.children.length && values.length < 2; childIndex++) {
                    var childText = String(node.children[childIndex].textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
                    if (/^\d{1,3}:\d{2}(?::\d{2})?$/.test(childText) && !seen[childText]) { seen[childText] = true; values.push(childText); }
                }
            }
        }
        return values.join(" Â· ");
    }

    function scrapeJvhdItems(url, html, sourceName) {
        var doc = new DOMParser().parseFromString(html || "", "text/html");
        var sourceInfo = jvhdUrlInfo(url, url);
        var isPrnHubSource = String(sourceName || "").toUpperCase() === "PRN HUB";
        var itemLimit = isPrnHubSource ? 240 : 96;
        var seen = {};
        var items = [];
        var anchors = doc.querySelectorAll("a");
        for (var i = 0; i < anchors.length && items.length < itemLimit; i++) {
            var a = anchors[i];
            var img = a.querySelector("img");
            if (!img) continue;
            // [BinTV PRN-THUMB 2026-08] Thu tháº­p ÄA á»©ng viÃªn áº£nh cho má»™t tháº» (thay
            // vÃ¬ chá»‰ láº¥y 1 URL duy nháº¥t): data-thumb_url/data-image (PRN HUB Ä‘áº·t
            // báº£n gá»‘c á»Ÿ Ä‘Ã¢y), data-src/src, vÃ  má»i cá»¡ trong srcset (to trÆ°á»›c).
            // Náº¿u URL Ä‘áº§u bá»‹ CDN cháº·n hotlink (403 khÃ´ng Referer) hoáº·c háº¿t háº¡n
            // chá»¯ kÃ½, trÃ¬nh hiá»ƒn thá»‹ sáº½ láº§n lÆ°á»£t thá»­ cÃ¡c báº£n cÃ²n láº¡i, sau Ä‘Ã³ qua
            // proxy native. Loáº¡i bá» URL video (mediabook .webm/.mp4) vÃ  svg/logo.
            var posterCandidates = [];
            var pushJvhdPosterCandidate = function (rawValue) {
                var value = String(rawValue || "").replace(/&amp;/g, "&").replace(/^\s+|\s+$/g, "");
                if (!value || /^data:/i.test(value)) return;
                var absolute = absoluteUrl(url, value);
                if (!absolute) return;
                if (/\.(?:svg)(?:$|[?#])/i.test(absolute)) return;
                if (/\.(?:webm|mp4|m3u8|mpd|ts)(?:$|[?#])/i.test(absolute)) return;
                if (/logo|icon|sprite|blank|placeholder|loading|\/ads?\//i.test(absolute)) return;
                if (posterCandidates.indexOf(absolute) === -1) posterCandidates.push(absolute);
            };
            var posterAttrs = ["data-thumb_url", "data-image", "data-src", "data-original", "data-lazy-src", "data-poster", "src"];
            for (var pa = 0; pa < posterAttrs.length; pa++) pushJvhdPosterCandidate(img.getAttribute(posterAttrs[pa]));
            var srcsetRaw = img.getAttribute("data-srcset") || img.getAttribute("srcset") || "";
            if (srcsetRaw) {
                var srcsetParts = String(srcsetRaw).split(",");
                var srcsetList = [];
                for (var ss = 0; ss < srcsetParts.length; ss++) {
                    var bits = srcsetParts[ss].replace(/^\s+|\s+$/g, "").split(/\s+/);
                    if (bits[0]) srcsetList.push({ url: bits[0], w: parseInt((bits[1] || "").replace(/[wx]$/i, ""), 10) || 0 });
                }
                srcsetList.sort(function (a, b) { return b.w - a.w; });
                for (var sq = 0; sq < srcsetList.length; sq++) pushJvhdPosterCandidate(srcsetList[sq].url);
            }
            var poster = posterCandidates[0] || "";
            if (!poster) continue;
            var link = absoluteUrl(url, a.getAttribute("href") || "");
            var linkInfo = jvhdUrlInfo(link, url);
            if (!linkInfo || !sourceInfo || !isSameJvhdOrigin(linkInfo, sourceInfo)) continue;
            // PRN HUB gáº¯n class popunder lÃªn chÃ­nh link phim há»£p lá»‡. ChÃºng ta khÃ´ng
            // thá»±c thi onclick cá»§a website, nÃªn chá»‰ lá»c theo URL; náº¿u lá»c theo class
            // sáº½ lÃ m máº¥t pháº§n lá»›n card dÃ¹ href váº«n thuá»™c Ä‘Ãºng origin nguá»“n.
            var cardAdContext = isPrnHubSource ? "" : ((a.className || "") + " " + (a.getAttribute("rel") || ""));
            if (isJvhdAdLikeUrl(link, cardAdContext)) continue;
            var title = (img.getAttribute("alt") || a.getAttribute("title") || a.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
            if (!title || title.length < 2) continue;
            if ((linkInfo.pathname === "/" || linkInfo.pathname === sourceInfo.pathname) && /logo|home|trang chá»§/i.test(title + " " + (a.className || ""))) continue;
            var key = linkInfo.url;
            if (seen[key]) continue;
            seen[key] = true;
            items.push({
                title: title,
                meta: collectJvhdCardMeta(a, title),
                poster: poster,
                posterFallbacks: posterCandidates.slice(1, 5),
                url: linkInfo.url,
                sourceUrl: sourceInfo.url,
                sourceOrigin: sourceInfo.origin
            });
        }
        return items;
    }

    function ensureJvhdScreen() {
        var screen = document.getElementById("bintv-jvhd-screen");
        if (screen) return screen;
        screen = document.createElement("div");
        screen.id = "bintv-jvhd-screen";
        screen.innerHTML =
            '<div class="jvhd-header"><div class="jvhd-logo">JVHD</div></div>' +
            '<div class="jvhd-body">' +
                '<div id="bintv-jvhd-sidebar" class="jvhd-sidebar"></div>' +
                '<div class="jvhd-content"><div id="bintv-jvhd-grid" class="jvhd-grid"></div></div>' +
            '</div>';
        document.body.appendChild(screen);
        return screen;
    }

    function buildJvhdSidebar() {
        var sb = document.getElementById("bintv-jvhd-sidebar");
        if (!sb) return;
        sb.innerHTML = "";
        for (var i = 0; i < jvhdSources.length; i++) {
            (function (idx) {
                var row = document.createElement("div");
                row.className = "jvhd-source" + (idx === jvhdActiveSource ? " active" : "");
                row.setAttribute("data-s", String(idx));
                row.setAttribute("tabindex", "-1");
                row.textContent = jvhdSources[idx].name;
                row.addEventListener("click", function (e) { e.preventDefault(); jvhdFocusArea = "sidebar"; selectJvhdSource(idx); });
                sb.appendChild(row);
            })(i);
        }
    }

    function currentJvhdItems() { return jvhdAllItems; }

    // [BinTV LIVE-PREVIEW v2 2026-08] Tá»± lÃ m má»›i áº£nh tháº» LIVE: Ä‘á»‹nh ká»³ láº¥y frame
    // Má»šI NHáº¤T chá»¥p tá»« luá»“ng live. Giá»‘ng trÃ¬nh duyá»‡t: img.doppiocdn.net/snapshot/
    // {modelId}/{ts} - ts á»Ÿ quÃ¡ khá»© -> CDN tráº£ frame má»›i nháº¥t cá»§a luá»“ng (ts tÆ°Æ¡ng
    // lai sáº½ 404 nÃªn luÃ´n dÃ¹ng now-60). Chá»‰ Ä‘á»•i src cá»§a cÃ¡c <img> Ä‘ang HIá»‚N THá»Š -
    // khÃ´ng render láº¡i grid, khÃ´ng Ä‘á»¥ng focus/Ä‘iá»u hÆ°á»›ng/luá»“ng phÃ¡t.
    var jvhdLivePosterRefreshTimer = null;

    function stopJvhdLivePosterRefresh() {
        if (jvhdLivePosterRefreshTimer) { clearInterval(jvhdLivePosterRefreshTimer); jvhdLivePosterRefreshTimer = null; }
    }

    function refreshJvhdLivePosters() {
        if (!jvhdScreenOpen || jvhdLoading || moviePlayerOpen || jvhdPlayerSession || jvhdResolveInProgress) return;
        var grid = document.getElementById("bintv-jvhd-grid");
        if (!grid) return;
        var content = document.querySelector("#bintv-jvhd-screen .jvhd-content");
        var viewTop = content ? content.getBoundingClientRect().top : 0;
        var viewBottom = content ? (viewTop + content.clientHeight) : 1000000000;
        var bust = Math.floor(Date.now() / 1000) - 60;
        var imgs = grid.querySelectorAll("img[data-live-refresh]");
        for (var i = 0; i < imgs.length; i++) {
            var posterImg = imgs[i];
            var refreshBase = posterImg.getAttribute("data-live-refresh");
            if (!refreshBase) continue;
            var rect = posterImg.getBoundingClientRect();
            if (rect.bottom < viewTop - 240 || rect.top > viewBottom + 240) continue; // ngoÃ i mÃ n hÃ¬nh -> bá» qua
            var refreshUrl = /\/$/.test(refreshBase)
                ? (refreshBase + bust)                                           // doppiocdn path: {base}{ts}
                : (refreshBase + (refreshBase.indexOf("?") >= 0 ? "&" : "?") + "v=" + bust); // query buster
            if (posterImg.src === refreshUrl) continue;
            (function (targetImg, nextUrl) {
                var preloader = new Image();
                preloader.onload = function () { targetImg.src = nextUrl; };
                preloader.src = nextUrl;
            })(posterImg, refreshUrl);
        }
    }

    function startJvhdLivePosterRefresh() {
        stopJvhdLivePosterRefresh();
        if (!document.querySelector("#bintv-jvhd-grid img[data-live-refresh]")) return;
        jvhdLivePosterRefreshTimer = setInterval(refreshJvhdLivePosters, 45000);
    }

    function renderJvhdGrid() {
        var grid = document.getElementById("bintv-jvhd-grid");
        if (!grid) return;
        stopJvhdLivePosterRefresh();
        grid.innerHTML = "";
        if (jvhdLoading) {
            grid.innerHTML = '<div class="jvhd-status">Äang táº£i ná»™i dung ' + (jvhdSources[jvhdActiveSource] ? jvhdSources[jvhdActiveSource].name : "") + 'â€¦</div>';
            return;
        }
        var list = currentJvhdItems();
        if (!list.length) {
            grid.innerHTML = '<div class="jvhd-status">KhÃ´ng láº¥y Ä‘Æ°á»£c ná»™i dung tá»« nguá»“n nÃ y.<br>Thá»­ nguá»“n khÃ¡c (â–²â–¼ á»Ÿ sidebar).</div>';
            return;
        }
        for (var i = 0; i < list.length; i++) {
            (function (idx) {
                var item = list[idx];
                var card = document.createElement("div");
                card.className = "jvhd-card";
                card.setAttribute("tabindex", "-1");
                card.innerHTML = '<div class="jvhd-card-poster"><img alt="" loading="lazy" /></div><div class="jvhd-card-info"><div class="jvhd-card-name"></div><div class="jvhd-card-meta"></div></div>';
                var img = card.querySelector("img");
                // [BinTV LIVE-PREVIEW 2026-08] Lá»—i áº£nh -> thá»­ chuá»—i dá»± phÃ²ng (thumb nhá»
                // -> avatar) trÆ°á»›c khi má» áº£nh nhÆ° hÃ nh vi cÅ©.
                // [BinTV PRN-THUMB 2026-08] Bá»• sung bÆ°á»›c cuá»‘i: má»™t sá»‘ CDN thumbnail
                // (phncdn cá»§a PRN HUB) tráº£ 403 khi request khÃ´ng kÃ¨m Referer - WebView
                // táº£i trang tá»« file:// nÃªn khÃ´ng gá»­i Referer -> áº£nh Ä‘en. Khi chuá»—i dá»±
                // phÃ²ng cáº¡n, táº£i láº¡i áº£nh QUA PROXY NATIVE (MediaProxyServer tá»± gáº¯n
                // Referer + UA trÃ¬nh duyá»‡t). KhÃ´ng cÃ³ bridge (TV/trÃ¬nh duyá»‡t) thÃ¬ giá»¯
                // hÃ nh vi má» áº£nh nhÆ° cÅ©.
                if (item.posterRefreshBase) img.setAttribute("data-live-refresh", item.posterRefreshBase);
                if (item.posterFallbacks && item.posterFallbacks.length) img.setAttribute("data-poster-fallbacks", JSON.stringify(item.posterFallbacks));
                if (item.sourceOrigin) img.setAttribute("data-poster-origin", item.sourceOrigin);
                img.addEventListener("error", function () {
                    var chain = this.getAttribute("data-poster-fallbacks");
                    if (chain) {
                        try {
                            var nextPosters = JSON.parse(chain);
                            if (nextPosters.length) {
                                this.setAttribute("data-poster-fallbacks", JSON.stringify(nextPosters.slice(1)));
                                this.src = nextPosters[0];
                                return;
                            }
                        } catch (posterChainError) {}
                    }
                    if (this.getAttribute("data-poster-proxied") !== "1") {
                        var origin = this.getAttribute("data-poster-origin") || "";
                        var proxied = jvhdProxiedFetchUrl(item.poster, origin);
                        if (proxied) {
                            this.setAttribute("data-poster-proxied", "1");
                            this.src = proxied;
                            return;
                        }
                    }
                    this.style.opacity = "0.25";
                });
                img.src = item.poster;
                card.querySelector(".jvhd-card-name").textContent = item.title;
                var meta = card.querySelector(".jvhd-card-meta");
                if (item.meta) meta.textContent = item.meta; else meta.style.display = "none";
                card.addEventListener("click", function (e) { e.preventDefault(); jvhdGridIndex = idx; jvhdFocusArea = "grid"; openJvhdItem(item); });
                grid.appendChild(card);
            })(i);
        }
        if (jvhdGridIndex >= list.length) jvhdGridIndex = Math.max(0, list.length - 1);
        startJvhdLivePosterRefresh();
    }

    /* =====================================================
       [BinTV] JVHD LIVE - nguá»“n livestream (parse_mode: extract_stream).
       LIVE (stripchat) vÃ  NEW LIVE (chaturbate) khai bÃ¡o trong cáº¥u hÃ¬nh JVHD
       dáº¡ng extract_stream: ná»™i dung lÃ  danh sÃ¡ch phÃ²ng live + stream HLS nhÃºng,
       khÃ´ng pháº£i lÆ°á»›i card HTML nhÆ° VIDEO HD/PRN HUB. Grid, focus, Ä‘iá»u hÆ°á»›ng
       remote, player vÃ  phÃ­m BACK dÃ¹ng láº¡i Ä‘Ãºng luá»“ng JVHD hiá»‡n cÃ³.
       ===================================================== */

    function jvhdIsLiveSource(src) {
        // The server-controlled parse_mode is authoritative. A normal source
        // must never be promoted to extract_stream merely because its hostname
        // happens to look like a live provider.
        return !!src && String(src.parseMode || "").toLowerCase() === "extract_stream";
    }

    /* [BinTV] JVHD LIVE - phÃ¡t qua hls.js (assets/hls.min.js) khi cÃ³ thá»ƒ:
       livestream lÃ  LL-HLS/fMP4 (chaturbate dÃ¹ng EXT-X-PART, stripchat dÃ¹ng
       master + variant fMP4) mÃ  <video> thuáº§n cá»§a WebView khÃ´ng giáº£i mÃ£ ná»•i.
       Chá»‰ Ã¡p dá»¥ng cho item live cá»§a JVHD; VIDEO HD/PRN HUB/Phim giá»¯ nguyÃªn
       Ä‘Æ°á»ng phÃ¡t gá»‘c. Má»i request váº«n Ä‘i qua MediaProxyServer (proxy Ä‘Ã£
       rewrite URI con, ká»ƒ cáº£ EXT-X-PART/PREFETCH/MAP). */
    var jvhdHls = null;

    function jvhdCanUseHls() {
        try {
            return !!(window.Hls && window.Hls.isSupported && window.Hls.isSupported());
        } catch (hlsCheckError) { return false; }
    }

    function shouldUseJvhdHls(url) {
        if (!jvhdPlayerSession || !jvhdCanUseHls()) return false;
        if (jvhdSelectedItem && jvhdSelectedItem.isLive) return true;
        var checkUrl = url || "";
        if (!checkUrl) {
            var entry = currentJvhdPlaybackEntry();
            checkUrl = (entry && entry.url) || "";
        }
        // [JVHD-FIX 2026-09] VIDEO HD / PRN HUB / NEW VIDEO: if HLS, use hls.js
        // WebView on Android TV often doesn't decode HLS natively -> black screen
        // or audio-only. Using hls.js fixes rendering and keeps proxy rewrite.
        return /\.m3u8(?:$|[?&#])/i.test(checkUrl);
    }

    function detachJvhdHls() {
        if (jvhdHls) {
            try { jvhdHls.destroy(); } catch (destroyError) {}
            jvhdHls = null;
        }
    }

    function attachJvhdHls(video, url) {
        detachJvhdHls();
        var hls = new window.Hls({
            enableWorker: false,          // WebView file:// khÃ´ng luÃ´n cho phÃ©p Worker
            lowLatencyMode: true,         // há»— trá»£ EXT-X-PART cá»§a chaturbate
            backBufferLength: 30,
            maxBufferLength: 20,
            manifestLoadingTimeOut: 20000,
            manifestLoadingMaxRetry: 3,
            levelLoadingTimeOut: 20000,
            fragLoadingTimeOut: 30000,
            fragLoadingMaxRetry: 6
        });
        jvhdHls = hls;
        var recoveredMediaError = false;
        hls.on(window.Hls.Events.ERROR, function (event, data) {
            if (!jvhdPlayerSession || !data || !data.fatal) return;
            var errorType = String(data.type || "");
            if (errorType === String(window.Hls.ErrorTypes.MEDIA_ERROR) && !recoveredMediaError) {
                recoveredMediaError = true;
                try { hls.recoverMediaError(); return; } catch (recoverError) {}
            }
            // Lá»—i náº·ng (máº¡ng/manifest/giáº£i mÃ£): Ä‘Æ°a vá» luá»“ng xá»­ lÃ½ lá»—i sáºµn cÃ³
            // cá»§a JVHD (thá»­ nguá»“n dá»± phÃ²ng -> bÃ¡o lá»—i -> quay vá» grid).
            setTimeout(function () { handleMoviePlaybackError(); }, 0);
        });
        // [BinTV QUALITY 2026-08] LIVE: sau khi manifest that duoc phan tich, lap
        // danh sach chat luong that (height/bitrate) tu hls.js levels. Chi khi
        // nguon live that su co >=2 moi thi bo chon chat luong moi xuat hien.
        hls.on(window.Hls.Events.MANIFEST_PARSED, function (manifestEvent, manifestData) {
            if (!jvhdPlayerSession || jvhdHls !== hls) return;
            var levels = (manifestData && manifestData.levels) || hls.levels || [];
            applyJvhdHlsManifestLevels(levels);
        });
        hls.loadSource(url);
        hls.attachMedia(video);
    }

    function jvhdLiveExtractor(src) {
        var declared = String((src && src.extractor) || "").toLowerCase();
        if (declared) return declared;
        var info = jvhdUrlInfo(src && src.url, src && src.url);
        var host = info ? jvhdNormalizeHostname(info.hostname) : "";
        if (host.indexOf("chaturbate") !== -1) return "chaturbate";
        if (host.indexOf("stripchat") !== -1) return "stripchat";
        return "";
    }

    // Fetch qua proxy native (MediaProxyServer) - cáº§n cho nguá»“n cÃ³ WAF cháº·n
    // UA TV/Android (stripchat tráº£ 406 khi tháº¥y Accept */* hoáº·c UA Android/TV).
    function jvhdProxiedFetchUrl(url, referer) {
        try {
            if (window.AndroidBridge && typeof window.AndroidBridge.proxyMedia === "function") {
                var proxied = String(window.AndroidBridge.proxyMedia(url, referer || "") || "");
                if (/^http:\/\/127\.0\.0\.1:\d+\/jvhd-media\//i.test(proxied)) return proxied;
            }
        } catch (proxyError) {}
        return "";
    }

    // Táº£i text nguá»“n live: thá»­ theo thá»© tá»± Æ°u tiÃªn (proxy hoáº·c trá»±c tiáº¿p),
    // tá»± Ä‘á»™ng chuyá»ƒn cÃ¡ch cÃ²n láº¡i náº¿u cÃ¡ch trÆ°á»›c lá»—i (406/timeout/máº¡ng).
    // [BinTV FIX 2026-08] Tráº£ vá» request Ä‘ang cháº¡y Ä‘á»ƒ caller abort Ä‘Æ°á»£c (cancelJvhdResolution).
    // [BinTV LIVE-SPEED 2026-08] ThÃªm timeoutMs (máº·c Ä‘á»‹nh giá»¯ nguyÃªn JVHD_REQUEST_TIMEOUT):
    // manifest HLS ráº¥t nhá» -> timeout ngáº¯n giÃºp failover nhanh thay vÃ¬ chá» 12s.
    function jvhdLoadLiveText(url, preferProxy, callback, timeoutMs) {
        var attempts = preferProxy ? [true, false] : [false, true];
        var attemptIndex = 0;
        var info = jvhdUrlInfo(url, url);
        var referer = info ? info.origin + "/" : "";
        function nextAttempt() {
            if (attemptIndex >= attempts.length) { callback(new Error("live-load-failed")); return null; }
            var useProxy = attempts[attemptIndex++];
            var fetchUrl = useProxy ? jvhdProxiedFetchUrl(url, referer) : "";
            if (useProxy && !fetchUrl) { return nextAttempt(); }
            return requestJvhdText(fetchUrl || url, timeoutMs || JVHD_REQUEST_TIMEOUT, function (error, response) {
                if (!error && response && response.text) callback(null, response.text);
                else nextAttempt();
            });
        }
        return nextAttempt();
    }

    // QuÃ©t JSON cÃ¢n báº±ng ngoáº·c (bá» qua ngoáº·c náº±m trong chuá»—i "..." ).
    function jvhdExtractBalancedJson(text, startIndex) {
        var depth = 0, inString = false, escaped = false;
        for (var i = startIndex; i < text.length; i++) {
            var ch = text.charAt(i);
            if (inString) {
                if (escaped) escaped = false;
                else if (ch === "\\") escaped = true;
                else if (ch === "\"") inString = false;
                continue;
            }
            if (ch === "\"") { inString = true; continue; }
            if (ch === "{") depth++;
            else if (ch === "}") {
                depth--;
                if (depth === 0) return text.substring(startIndex, i + 1);
            }
        }
        return "";
    }

    function jvhdNormalizeStripchatUrl(url) {
        // Miá»n mirror *.stripchats.io Ä‘Ã£ bá»‹ WAF cháº·n (406), Ä‘á»•i vá» *.stripchat.com.
        return String(url || "").replace(/^(https?:\/\/)([^./]+\.)?stripchats\.io\//i, function (all, protocol, sub) {
            return protocol + (sub || "vi.") + "stripchat.com/";
        });
    }

    // Giáº£i mÃ£ URL chá»©a escape kiá»ƒu \\u002F / \\/ (trang cÃ³ thá»ƒ nhÃºng JSON 2 láº§n).
    function jvhdDecodeEscapedUrlValue(value) {
        var text = String(value == null ? "" : value);
        if (text.indexOf("\\") === -1) return text;
        return text.replace(/\\u([0-9a-fA-F]{4})/g, function (all, code) {
            return String.fromCharCode(parseInt(code, 16));
        }).replace(/\\\//g, "/");
    }

    function jvhdExtractStripchatItems(html, pageUrl) {
        var items = [];
        var seen = {};
        var originInfo = jvhdUrlInfo(pageUrl, pageUrl);
        if (!originInfo) return items;
        var text = String(html || "");

        function pushModel(model) {
            if (!model || items.length >= 96) return;
            var username = String(model.username || "").replace(/^\s+|\s+$/g, "");
            var playlist = jvhdDecodeEscapedUrlValue(model.hlsPlaylist);
            if (!username || seen[username] || !/^https?:\/\//.test(playlist)) return;
            if (model.isLive === false || model.isOnline === false) return;
            seen[username] = true;
            // [BinTV LIVE-PREVIEW v2 2026-08] DÃ¹ng ÄÃšNG há»‡ thá»‘ng thumbnail mÃ 
            // trang web dÃ¹ng khi duyá»‡t báº±ng trÃ¬nh duyá»‡t: áº£nh frame tháº­t chá»¥p tá»«
            // luá»“ng live táº¡i img.doppiocdn.net/snapshot/{modelId}/{snapshotTimestamp}
            // (modelId + snapshotTimestamp cÃ³ sáºµn trong dá»¯ liá»‡u nguá»“n; Ä‘Ã£ kiá»ƒmè¯
            // trÃªn trang tháº­t). CÃ¡c URL static-proxy.strpst.com/previews... chá»‰
            // cÃ²n lÃ  phÆ°Æ¡ng Ã¡n dá»± phÃ²ng khi snapshot khÃ´ng cÃ³.
            var previewSmallUrl = String(model.previewUrlThumbSmall || "");
            var liveAvatarUrl = String(model.avatarUrl || "");
            var liveStamp = String(model.snapshotTimestamp || Math.floor(Date.now() / 1000));
            var modelId = "";
            if (typeof model.id === "number" && model.id > 0) modelId = String(model.id);
            else if (typeof model.streamName !== "undefined" && /^\d+$/.test(String(model.streamName))) modelId = String(model.streamName);
            if (!modelId) modelId = jvhdStripchatModelIdFromUrl(streamUrl || playlist);
            // Base refresh dáº¡ng path: {base}{ts}. ts quÃ¡ khá»© -> CDN luÃ´n tráº£ frame
            // Má»šI NHáº¤T cá»§a luá»“ng (ts tÆ°Æ¡ng lai sáº½ 404 nÃªn refresh luÃ´n dÃ¹ng now-60).
            var doppiocdnSnapshotBase = modelId ? "https://img.doppiocdn.net/snapshot/" + modelId + "/" : "";
            var poster = doppiocdnSnapshotBase ? (doppiocdnSnapshotBase + liveStamp) : (previewSmallUrl || liveAvatarUrl);
            var posterRefreshBase = doppiocdnSnapshotBase;
            var posterFallbacks = [];
            if (previewSmallUrl) posterFallbacks.push(previewSmallUrl);
            if (liveAvatarUrl) posterFallbacks.push(liveAvatarUrl);
            var metaParts = [];
            if (model.isHd) metaParts.push("HD");
            if (typeof model.viewersCount === "number" && model.viewersCount >= 0) metaParts.push(model.viewersCount + " ngÆ°á»i xem");
            // Playlist gá»‘c thÆ°á»ng lÃ  <id>_240p.m3u8; Ä‘á»•i sang _auto.m3u8 (adaptive).
            // [BinTV FIX] Giá»¯ nguyÃªn query (psch/pkey - token xÃ¡c thá»±c cá»§a CDN).
            // TrÆ°á»›c Ä‘Ã¢y regex nuá»‘t máº¥t query -> request khÃ´ng token, CDN tráº£ vá»
            // video promo/quáº£ng cÃ¡o thay vÃ¬ luá»“ng live tháº­t.
            var streamUrl = playlist.replace(/_(?:auto|\d+p(?:_blurred)?)(\.m3u8(?:\?[^\s]*)?)$/i, "_auto$1");
            if (!/\.m3u8(?:\?|$)/i.test(streamUrl)) streamUrl = playlist;
            // Fallback theo preset cháº¥t lÆ°á»£ng mÃ  trang khai bÃ¡o cho tá»«ng model.
            var fallbackUrls = [];
            var presets = Array.isArray(model.presets) ? model.presets : [];
            var qualityPresets = [];
            for (var p = 0; p < presets.length; p++) {
                var preset = String(presets[p] || "");
                if (/^\d+p$/.test(preset) && qualityPresets.indexOf(preset) === -1) qualityPresets.push(preset);
            }
            qualityPresets.sort(function (a, b) { return parseInt(b, 10) - parseInt(a, 10); });
            for (var q = 0; q < qualityPresets.length && fallbackUrls.length < 2; q++) {
                var variant = playlist.replace(/_(?:auto|\d+p(?:_blurred)?)(\.m3u8(?:\?[^\s]*)?)$/i, "_" + qualityPresets[q] + "$1");
                if (variant !== streamUrl && fallbackUrls.indexOf(variant) === -1) fallbackUrls.push(variant);
            }
            if (playlist !== streamUrl && fallbackUrls.indexOf(playlist) === -1 && fallbackUrls.length < 3) fallbackUrls.push(playlist);
            var streamFallbacks = [];
            for (var f = 0; f < fallbackUrls.length; f++) streamFallbacks.push({ url: fallbackUrls[f], score: 100 });
            // [BinTV FIX 2026-08] modelId Ä‘Ã£ tÃ­nh á»Ÿ trÃªn (dÃ¹ng cho cáº£ poster
            // snapshot doppiocdn láº«n dá»±ng master m3u8 theo pkey khi click tháº»).
            items.push({
                title: username,
                meta: metaParts.join(" Â· "),
                poster: absoluteUrl(pageUrl, String(poster)),
                // [BinTV LIVE-PREVIEW 2026-08] ná»n táº£ng lÃ m má»›i áº£nh Ä‘á»‹nh ká»³ (xem refreshJvhdLivePosters).
                posterRefreshBase: posterRefreshBase ? absoluteUrl(pageUrl, posterRefreshBase) : "",
                posterFallbacks: posterFallbacks.map(function (fallbackUrl) { return absoluteUrl(pageUrl, fallbackUrl); }),
                url: originInfo.origin + "/" + username,
                sourceUrl: pageUrl,
                sourceOrigin: originInfo.origin,
                streamUrl: streamUrl,
                streamFallbacks: streamFallbacks,
                modelId: modelId,
                liveProvider: "stripchat",
                isLive: true
            });
        }

        function walk(node) {
            if (!node || typeof node !== "object" || items.length >= 96) return;
            if (Array.isArray(node)) {
                for (var i = 0; i < node.length; i++) walk(node[i]);
                return;
            }
            if (typeof node.username === "string" && typeof node.hlsPlaylist === "string") pushModel(node);
            var keys = Object.keys(node);
            for (var k = 0; k < keys.length; k++) walk(node[keys[k]]);
        }

        var statePattern = /__PRELOADED_STATE__\s*=\s*\{/g;
        var stateMatch;
        while ((stateMatch = statePattern.exec(text)) && !items.length) {
            var braceAt = stateMatch.index + stateMatch[0].length - 1;
            var blob = jvhdExtractBalancedJson(text, braceAt);
            if (blob) {
                try { walk(JSON.parse(blob)); } catch (parseError) {}
            }
        }
        if (!items.length) {
            // Dá»± phÃ²ng: quÃ©t thÃ´ cáº·p username/hlsPlaylist náº¿u Ä‘á»•i cáº¥u trÃºc JSON.
            var pattern = /\"username\"\s*:\s*\"([^\"]+)\"[\s\S]{0,2500}?\"hlsPlaylist\"\s*:\s*\"(https?:[^\"]+)\"/g;
            var match;
            while ((match = pattern.exec(text)) && items.length < 96) {
                pushModel({ username: match[1], hlsPlaylist: decodeJvhdUrlValue(match[2], pageUrl), isLive: true });
            }
        }
        return items;
    }

    function jvhdChaturbateApiUrl(src) {
        var info = jvhdUrlInfo(src.url, src.url);
        if (!info) return "";
        var genderMap = { female: "f", male: "m", couple: "c", trans: "t", shemale: "t" };
        var segments = info.pathname.split("/");
        var params = ["limit=90"];
        var keywords = "";
        var genders = "";
        for (var i = 0; i < segments.length; i++) {
            var rawSegment = segments[i];
            if (!rawSegment || rawSegment === "tag") continue;
            var segment = "";
            try { segment = decodeURIComponent(rawSegment).toLowerCase(); } catch (decodeError) { segment = rawSegment.toLowerCase(); }
            if (genderMap[segment]) { genders = genderMap[segment]; continue; }
            if (segment.slice(-5) === "-cams") {
                var keyword = segment.slice(0, -5);
                if (keyword && keyword !== "all" && keyword !== "featured") keywords = keyword;
                continue;
            }
            if (segment === "cams" || segment === "all" || segment === "featured") continue;
            if (!keywords) keywords = segment;
        }
        if (keywords) params.push("keywords=" + encodeURIComponent(keywords));
        if (genders) params.push("genders=" + genders);
        return info.origin + "/api/ts/roomlist/room-list/?" + params.join("&");
    }

    function jvhdExtractChaturbateItems(jsonText, pageUrl) {
        var items = [];
        var originInfo = jvhdUrlInfo(pageUrl, pageUrl);
        if (!originInfo) return items;
        var data = null;
        try { data = JSON.parse(String(jsonText || "")); } catch (parseError) { return items; }
        var rooms = data && Array.isArray(data.rooms) ? data.rooms : null;
        for (var i = 0; rooms && i < rooms.length && items.length < 96; i++) {
            var room = rooms[i];
            if (!room || typeof room.username !== "string" || !room.username) continue;
            if (room.has_password === true) continue;
            var metaParts = [];
            if (typeof room.display_age === "number" && room.display_age > 0) metaParts.push(room.display_age + " tuá»•i");
            if (typeof room.num_users === "number" && room.num_users >= 0) metaParts.push(room.num_users + " ngÆ°á»i xem");
            // [BinTV LIVE-PREVIEW 2026-08] roomimg cá»§a chaturbate lÃ  snapshot tá»«
            // luá»“ng live, CDN lÃ m má»›i liÃªn tá»¥c -> thÃªm stamp chá»‘ng cache + refresh
            // Ä‘á»‹nh ká»³ cho tháº» (giá»‘ng LIVE stripchat), khÃ´ng Ä‘á»•i gÃ¬ khÃ¡c.
            var cbPosterBase = absoluteUrl(pageUrl, String(room.img || ""));
            var cbRefreshable = /roomimg\.stream\.highwebmedia\.com/i.test(cbPosterBase);
            var cbPoster = cbRefreshable ? (cbPosterBase + (cbPosterBase.indexOf("?") >= 0 ? "&" : "?") + "v=" + Math.floor(Date.now() / 1000)) : cbPosterBase;
            items.push({
                title: room.username,
                meta: metaParts.join(" Â· "),
                poster: cbPoster,
                posterRefreshBase: cbRefreshable ? cbPosterBase : "",
                posterFallbacks: [],
                url: originInfo.origin + "/" + room.username + "/",
                sourceUrl: pageUrl,
                sourceOrigin: originInfo.origin,
                isLive: true
            });
        }
        return items;
    }

    // Láº¥y stream HLS trá»±c tiáº¿p tá»« trang phÃ²ng chaturbate (initialRoomDossier).
    function jvhdExtractChaturbateStream(html) {
        var text = String(html || "");
        var dossierMatch = text.match(/window\.initialRoomDossier\s*=\s*("(?:[^"\\]|\\.)*")/);
        if (dossierMatch) {
            try {
                var dossier = JSON.parse(JSON.parse(dossierMatch[1]));
                var stream = dossier ? (dossier.hls_source || dossier.hls_url || dossier.hls) : null;
                if (stream && /^https?:\/\//.test(String(stream))) return String(stream);
            } catch (dossierError) {}
            var decodedDossier = String(dossierMatch[1]).replace(/\\u([0-9a-fA-F]{4})/g, function (all, code) {
                return String.fromCharCode(parseInt(code, 16));
            });
            var streamMatch = decodedDossier.match(/"(?:hls_source|hls_url|hls)"\s*:\s*\\?"([^"\\]+)/);
            if (streamMatch) {
                var manualUrl = streamMatch[1].replace(/\\\//g, "/");
                if (/^https?:\/\//.test(manualUrl)) return manualUrl;
            }
        }
        var direct = text.match(/https?:(?:\\\/\\\/|\/\/)[^\s"'<>\\]+?\.m3u8(?:\?[^\s"'<>\\]*)?/);
        if (direct) {
            var candidate = decodeJvhdUrlValue(direct[0], "https://chaturbate.com/");
            if (candidate && candidate.indexOf(".m3u8") !== -1) return candidate;
        }
        return "";
    }

    /* =====================================================
       [BinTV FIX 2026-08] LIVE (stripchat) - cÆ¡ cháº¿ báº£o vá»‡ má»›i cá»§a CDN "Mouflon"
       (Ã¡p dá»¥ng tá»« khoáº£ng 08/2025, khiáº¿n má»i báº£n phÃ¡t cÅ© chá»‰ cháº¡y video promo):

       1. Trang danh sÃ¡ch váº«n nhÃºng hlsPlaylist nhÆ°ng CHá»ˆ LÃ€ master m3u8 KHÃ”NG
          token: https://edge-hls.doppiocdn.X/hls/{id}/master/{id}_NNNp.m3u8
       2. Trang phÃ²ng (vi.stripchat.com/{username}) KHÃ”NG cÃ²n nhÃºng hlsPlaylist
          trong __PRELOADED_STATE__ ná»¯a -> cÃ¡ch "resolve token tá»« trang phÃ²ng"
          cá»§a báº£n cÅ© luÃ´n tháº¥t báº¡i vÃ  rÆ¡i vá» playlist danh sÃ¡ch Ä‘Ã£ lá»—i thá»i.
       3. Master luÃ´n tráº£ 200, nhÆ°ng cÃ¡c playlist con (media-hls.../{id}_NNNp.m3u8)
          náº¿u KHÃ”NG kÃ¨m pkey há»£p lá»‡ sáº½ bá»‹ 302 sang /cpa/v2/stream.m3u8 -
          playlist Ä‘Ã¡nh dáº¥u #EXT-X-MOUFLON-ADVERT (video quáº£ng cÃ¡o/promo).
          ÄÃ¢y chÃ­nh lÃ  "video giá»›i thiá»‡u" ngÆ°á»i dÃ¹ng tháº¥y khi báº¥m tháº» LIVE.
       4. pkey lÃ  khÃ³a cÃ´ng khai nhÃºng trong player MMP cá»§a stripchat
          (img.doppiocdn.com/player/mmp/v{ver}/main.js, hÃ m
          searchParams.set("pkey","...")). Gá»i master kÃ¨m ?pkey=... thÃ¬ CDN tá»±
          nhÃºng pkey vÃ o tá»«ng variant -> media playlist tráº£ vá» sáº¡ch (khÃ´ng cÃ²n
          tag MOUFLON), phÃ¡t Ä‘Æ°á»£c báº±ng hls.js chuáº©n (HLS fMP4, CORS *).

       Luá»“ng sá»­a lá»—i: click tháº» -> dá»±ng master ?pkey= -> kiá»ƒm tra master cÃ²n
       "sá»‘ng" + variant sáº¡ch -> phÃ¡t trá»±c tiáº¿p báº±ng hls.js. Náº¿u pkey cÅ© bá»‹ tá»«
       chá»‘i -> táº£i trang phÃ²ng láº¥y mmpVersion -> táº£i main.js cá»§a player láº¥y
       pkey má»›i -> thá»­ láº¡i (cache localStorage 7 ngÃ y).
       ===================================================== */

    var JVHD_STRIPCHAT_PKEY_FALLBACK = "B0p93vi8Uj6AYyZb"; // pkey player MMP v2.12.0 (2026-08)
    var JVHD_STRIPCHAT_PKEY_CACHE_KEY = "bintv_jvhd_sc_pkey_v1";
    var jvhdStripchatPkey = null;

    function jvhdStripchatCachedPkey() {
        if (jvhdStripchatPkey) return jvhdStripchatPkey;
        try {
            var raw = window.localStorage.getItem(JVHD_STRIPCHAT_PKEY_CACHE_KEY);
            if (raw) {
                var entry = JSON.parse(raw);
                if (entry && /^[A-Za-z0-9]{6,64}$/.test(String(entry.pkey || "")) &&
                    Date.now() - (Number(entry.at) || 0) < 604800000) {
                    jvhdStripchatPkey = String(entry.pkey);
                }
            }
        } catch (cacheError) {}
        return jvhdStripchatPkey || JVHD_STRIPCHAT_PKEY_FALLBACK;
    }

    function jvhdStripchatSavePkey(pkey) {
        jvhdStripchatPkey = String(pkey || "");
        if (!jvhdStripchatPkey) return;
        try {
            window.localStorage.setItem(JVHD_STRIPCHAT_PKEY_CACHE_KEY,
                JSON.stringify({ pkey: jvhdStripchatPkey, at: Date.now() }));
        } catch (saveError) {}
    }

    // /hls/{modelId}/master/{modelId}_auto.m3u8 -> modelId
    function jvhdStripchatModelIdFromUrl(url) {
        var match = String(url || "").match(/\/hls\/(\d{4,})\/master\//);
        return match ? match[1] : "";
    }

    function jvhdStripchatEdgeHost(url) {
        var info = jvhdUrlInfo(url, url);
        if (info && /^edge-hls\./.test(info.host)) return info.host;
        return "";
    }

    // Host master Æ°u tiÃªn theo playlist cá»§a trang danh sÃ¡ch + cÃ¡c CDN dá»± phÃ²ng.
    function jvhdStripchatHostList(primary) {
        var hosts = [];
        var candidates = [primary, "edge-hls.doppiocdn.com", "edge-hls.doppiocdn.net", "edge-hls.doppiocdn.org"];
        for (var i = 0; i < candidates.length; i++) {
            var host = String(candidates[i] || "").replace(/\/+$/, "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
            if (host && hosts.indexOf(host) === -1) hosts.push(host);
        }
        return hosts;
    }

    function jvhdStripchatMasterUrl(host, modelId, pkey) {
        return "https://" + host + "/hls/" + modelId + "/master/" + modelId + "_auto.m3u8?pkey=" + encodeURIComponent(pkey);
    }

    // Master "sá»‘ng": cÃ³ biáº¿n thá»ƒ (EXT-X-STREAM-INF) vÃ  khÃ´ng pháº£i playlist quáº£ng cÃ¡o.
    function jvhdStripchatMasterIsLive(text) {
        var body = String(text || "");
        return body.indexOf("#EXT-X-STREAM-INF") !== -1 &&
            body.indexOf("MOUFLON-ADVERT") === -1 && body.indexOf("/cpa/") === -1;
    }

    // Media playlist sáº¡ch = pkey Ä‘Æ°á»£c CDN cháº¥p nháº­n (khÃ´ng cÃ²n tag MOUFLON/ADVERT).
    function jvhdStripchatMediaIsClean(text) {
        var body = String(text || "");
        return body.indexOf("#EXTINF") !== -1 &&
            body.indexOf("MOUFLON") === -1 && body.indexOf("/cpa/") === -1;
    }

    function jvhdStripchatVariantUrls(masterText) {
        var lines = String(masterText || "").split("\n");
        var urls = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^[\s\r\n]+|[\s\r\n]+$/g, "");
            if (/^https?:\/\//i.test(line) && /\.m3u8/i.test(line) && urls.indexOf(line) === -1) urls.push(line);
        }
        return urls;
    }

    // ThÃ´ng tin player MMP (láº¥y pkey) tá»« HTML trang stripchat báº¥t ká»³.
    function jvhdStripchatPlayerInfoFromHtml(html) {
        var text = String(html || "");
        var versionMatch = text.match(/\"mmpVersion\"\s*:\s*\"([^\"]{1,24})\"/);
        var originMatch = text.match(/\"MMPExternalSourceOrigin\"\s*:\s*\"([^\"]{1,160})\"/);
        return {
            version: versionMatch ? versionMatch[1] : "",
            origin: originMatch ? originMatch[1].replace(/\\u002[Ff]/g, "/") : ""
        };
    }

    // id phÃ²ng live tá»« __PRELOADED_STATE__ -> viewCam.model (id | streamName).
    function jvhdStripchatModelIdFromHtml(html) {
        var text = String(html || "");
        var found = "";
        var statePattern = /__PRELOADED_STATE__\s*=\s*\{/g;
        var stateMatch = null;
        var match;
        while ((match = statePattern.exec(text)) && !found) {
            stateMatch = match;
            var braceAt = match.index + match[0].length - 1;
            var blob = jvhdExtractBalancedJson(text, braceAt);
            if (!blob) continue;
            try {
                var data = JSON.parse(blob);
                var viewCam = data && typeof data.viewCam === "object" && data.viewCam ? data.viewCam : null;
                var model = viewCam && typeof viewCam.model === "object" && viewCam.model ? viewCam.model : null;
                if (model) {
                    if (typeof model.id === "number" && model.id > 0) found = String(model.id);
                    else if (typeof model.streamName === "string" && /^\d+$/.test(model.streamName)) found = model.streamName;
                }
            } catch (parseError) {}
        }
        if (!found && stateMatch) {
            var quick = text.substr(stateMatch.index, 40000).match(/\"viewCam\"[\s\S]{0,20000}?\"id\"\s*:\s*(\d{4,})/);
            if (quick) found = quick[1];
        }
        return found;
    }

    // Táº£i main.js cá»§a player MMP vÃ  nhá»• pkey má»›i nháº¥t (searchParams.set("pkey","...")).
    function jvhdStripchatFetchPkey(playerInfo, callback) {
        var origin = playerInfo && playerInfo.origin ? playerInfo.origin : "https://img.doppiocdn.com/player/mmp";
        var version = playerInfo && playerInfo.version ? String(playerInfo.version) : "";
        var base = origin.replace(/\/+$/, "") + (version ? "/" + (/^v/i.test(version) ? version : "v" + version) : "");
        jvhdLoadLiveText(base + "/main.js", false, function (error, jsText) {
            if (error || !jsText) { callback(""); return; }
            var match = jsText.match(/searchParams\.set\(\s*[\"']pkey[\"']\s*,\s*[\"']([A-Za-z0-9]{6,64})[\"']\s*\)/);
            if (!match) match = jsText.match(/[\"']pkey[\"']\s*[,=:]\s*[\"']([A-Za-z0-9]{6,64})[\"']/);
            callback(match ? match[1] : "");
        });
    }

    // Resolve livestream stripchat: master?pkey= -> xÃ¡c nháº­n variant sáº¡ch -> playback.
    // [BinTV LIVE-SPEED 2026-08] TÄƒng tá»‘c pháº£n há»“i khi click tháº» LIVE (logic kiá»ƒm
    // tra giá»¯ nguyÃªn 100%: master "sá»‘ng" + variant sáº¡ch + refresh pkey nhÆ° cÅ©):
    //  1. Cache master ÄÃƒ XÃC THá»°C theo modelId (TTL 60s) -> click láº¡i phÃ¡t ngay.
    //  2. Cháº¡y SONG SONG 4 host CDN (host nÃ o tráº£ lá»i trÆ°á»›c dÃ¹ng host Ä‘Ã³) thay vÃ¬
    //     thá»­ tuáº§n tá»± má»—i host 12s -> háº¿t cáº£nh chá» hÃ ng chá»¥c giÃ¢y khi host Ä‘áº§u cháº­m.
    //  3. Timeout manifest ngáº¯n (7s) -> failover nhanh.
    //  4. Warm-up ná»n: ngay khi grid LIVE hiá»ƒn thá»‹, resolve trÆ°á»›c tháº» Ä‘áº§u tiÃªn
    //     (ká»ƒ cáº£ refresh pkey náº¿u cáº§n) Ä‘á»ƒ tá»›i lÃºc ngÆ°á»i dÃ¹ng click lÃ  cÃ³ sáºµn káº¿t quáº£.
    var JVHD_LIVE_MANIFEST_TIMEOUT = 7000;
    var JVHD_LIVE_MASTER_TTL = 60000;
    var jvhdLiveVerifiedMasters = {};

    function jvhdVerifiedStripchatMaster(modelId) {
        var entry = jvhdLiveVerifiedMasters[modelId];
        if (entry && Date.now() - entry.at < JVHD_LIVE_MASTER_TTL) return entry;
        if (entry) delete jvhdLiveVerifiedMasters[modelId];
        return null;
    }

    function jvhdSaveStripchatVerifiedMaster(modelId, url, alternates) {
        if (!modelId || !url) return;
        jvhdLiveVerifiedMasters[modelId] = { url: url, alternates: Array.isArray(alternates) ? alternates : [], at: Date.now() };
    }

    function jvhdResolveStripchatLive(item, roomHtml, token, onDone, aliveFn) {
        var modelId = String(item && item.modelId ? item.modelId : "") ||
            jvhdStripchatModelIdFromUrl(item ? item.streamUrl : "") ||
            jvhdStripchatModelIdFromHtml(roomHtml);
        if (!modelId) { onDone(null); return; }
        // [BinTV LIVE-SPEED] ÄÃ£ verify trong 60s qua -> tráº£ ngay khÃ´ng fetch láº¡i.
        var verifiedMaster = jvhdVerifiedStripchatMaster(modelId);
        if (verifiedMaster) {
            onDone({
                main: { url: verifiedMaster.url },
                alternates: verifiedMaster.alternates.slice(0),
                qualities: {},
                isLive: true,
                stripchatDirect: true
            });
            return;
        }
        var hosts = jvhdStripchatHostList(jvhdStripchatEdgeHost(item ? item.streamUrl : ""));
        var triedPkeys = {};

        var alive = aliveFn || function () { return token === jvhdResolveToken && jvhdResolveInProgress; };

        function attemptPkey(pkey, refreshed) {
            if (!alive()) return;
            // [BinTV LIVE-SPEED] Äua song song táº¥t cáº£ host: host tráº£ lá»i master
            // "sá»‘ng" trÆ°á»›c sáº½ Ä‘Æ°á»£c probe variant; cÃ¡c request cÃ²n láº¡i bá»‹ bá» qua.
            var finished = 0;
            var won = false;
            var requests = [];
            var tracker = { abort: function () { for (var r = 0; r < requests.length; r++) { try { requests[r].abort(); } catch (abortError) {} } } };
            jvhdResolveRequest = tracker;
            function allFailed() {
                if (!alive()) return;
                if (!refreshed) refreshPkey(pkey);
                else onDone(null);
            }
            for (var hostIndex = 0; hostIndex < hosts.length; hostIndex++) {
                (function (host, index) {
                    var masterUrl = jvhdStripchatMasterUrl(host, modelId, pkey);
                    var req = jvhdLoadLiveText(masterUrl, false, function (error, text) {
                        var pos = requests.indexOf(req);
                        if (pos >= 0) requests.splice(pos, 1);
                        if (!alive() || won) return;
                        finished++;
                        if (!error && jvhdStripchatMasterIsLive(text)) {
                            won = true;
                            // [BinTV LIVE-SPEED] Host nÃ y tháº¯ng: há»§y ná»‘t cÃ¡c request
                            // thua cÃ²n Ä‘ang treo (chÃºng Ä‘Ã£ bá»‹ bá» qua bá»Ÿi cá» `won`).
                            try { tracker.abort(); } catch (killLosersError) {}
                            probeVariant(masterUrl, text, index, pkey, refreshed);
                        } else if (finished >= hosts.length && !won) {
                            allFailed();
                        }
                    }, JVHD_LIVE_MANIFEST_TIMEOUT);
                    if (req) requests.push(req);
                })(hosts[hostIndex], hostIndex);
            }
            if (!requests.length) allFailed();
        }

        function probeVariant(masterUrl, masterText, hostIndex, pkey, refreshed) {
            if (!alive()) return;
            var variants = jvhdStripchatVariantUrls(masterText);
            if (!variants.length) {
                // Master nÃ y khÃ´ng cÃ³ variant dÃ¹ng Ä‘Æ°á»£c -> pkey cÃ³ thá»ƒ há»ng.
                if (!refreshed) refreshPkey(pkey);
                else onDone(null);
                return;
            }
            // Variant cuá»‘i = cháº¥t lÆ°á»£ng tháº¥p nháº¥t (probe ráº» nháº¥t); URL Ä‘Ã£ tá»± chá»©a pkey.
            jvhdResolveRequest = jvhdLoadLiveText(variants[variants.length - 1], false, function (error, text) {
                jvhdResolveRequest = null;
                if (!alive()) return;
                if (!error && jvhdStripchatMediaIsClean(text)) {
                    var alternates = [];
                    for (var h = 0; h < hosts.length && alternates.length < 3; h++) {
                        if (h === hostIndex) continue;
                        alternates.push({ url: jvhdStripchatMasterUrl(hosts[h], modelId, pkey), score: 100 });
                    }
                    // [BinTV LIVE-SPEED] LÆ°u láº¡i master Ä‘Ã£ verify (TTL ngáº¯n) cho láº§n click sau.
                    jvhdSaveStripchatVerifiedMaster(modelId, masterUrl, alternates);
                    onDone({
                        main: { url: masterUrl },
                        alternates: alternates,
                        qualities: {},
                        isLive: true,
                        stripchatDirect: true
                    });
                } else if (!refreshed) {
                    // Playlist bá»‹ mÃ£ hoÃ¡ MOUFLON/ADVERT -> pkey khÃ´ng cÃ²n há»£p lá»‡.
                    refreshPkey(pkey);
                } else {
                    onDone(null);
                }
            }, JVHD_LIVE_MANIFEST_TIMEOUT);
        }

        function refreshPkey(oldPkey) {
            if (!alive()) return;
            triedPkeys[oldPkey] = true;
            var playerInfo = jvhdStripchatPlayerInfoFromHtml(roomHtml);
            if (playerInfo.version) { fetchPkeyFromPlayer(playerInfo); return; }
            // ChÆ°a cÃ³ mmpVersion: táº£i trang phÃ²ng (proxy trÆ°á»›c, trá»±c tiáº¿p sau).
            var info = jvhdUrlInfo(item.url, item.url);
            var referer = info ? info.origin + "/" : "";
            var proxied = jvhdProxiedFetchUrl(item.url, referer);
            var fetchRoom = function (url) {
                jvhdResolveRequest = requestJvhdText(url, JVHD_REQUEST_TIMEOUT, function (error, response) {
                    jvhdResolveRequest = null;
                    if (!alive()) return;
                    var html = !error && response && response.text ? response.text : "";
                    if (html) {
                        roomHtml = html;
                        var playerInfoFromHtml = {};
                        // Gáº§n nhÆ° khÃ´ng thá»ƒ lá»—i, nhÆ°ng bá»c try Ä‘á»ƒ má»™t exception parse khÃ´ng
                        // lÃ m cháº¿t ngáº§m chuá»—i resolve (callback bá»‹ requestJvhdText nuá»‘t).
                        try {
                            var idFromHtml = jvhdStripchatModelIdFromHtml(html);
                            if (idFromHtml && !String(item.modelId || "")) modelId = idFromHtml;
                            playerInfoFromHtml = jvhdStripchatPlayerInfoFromHtml(html);
                        } catch (parseGuardError) {}
                        fetchPkeyFromPlayer(playerInfoFromHtml);
                    } else {
                        onDone(null);
                    }
                });
            };
            if (proxied) fetchRoom(proxied);
            else fetchRoom(item.url);
        }

        function fetchPkeyFromPlayer(playerInfo) {
            if (!alive()) return;
            jvhdStripchatFetchPkey(playerInfo, function (freshPkey) {
                if (!alive()) return;
                if (freshPkey && !triedPkeys[freshPkey]) {
                    jvhdStripchatSavePkey(freshPkey);
                    attemptPkey(freshPkey, true);
                } else {
                    onDone(null);
                }
            });
        }

        attemptPkey(jvhdStripchatCachedPkey(), false);
    }

    // [BinTV LIVE-SPEED 2026-08] Warm-up ná»n: resolve trÆ°á»›c tháº» LIVE Ä‘áº§u tiÃªn ngay
    // khi grid hiá»ƒn thá»‹ (ká»ƒ cáº£ chuá»—i refresh pkey náº¿u pkey cÅ© háº¿t háº¡n) Ä‘á»ƒ tá»›i lÃºc
    // ngÆ°á»i dÃ¹ng click, master Ä‘Ã£ sáºµn sÃ ng trong cache -> phÃ¡t gáº§n nhÆ° tá»©c thÃ¬.
    // Cháº¡y ngáº§m báº±ng guard riÃªng, tá»± vÃ´ hiá»‡u khi ngÆ°á»i dÃ¹ng click (khÃ´ng cáº£n trá»Ÿ
    // luá»“ng resolve chÃ­nh) vÃ  khi mÃ n hÃ¬nh JVHD Ä‘Ã³ng.
    var jvhdLiveWarmSerial = 0;
    var jvhdLiveWarmRunning = false;

    function jvhdWarmStripchatLive(items) {
        if (jvhdLiveWarmRunning || jvhdResolveInProgress || jvhdPlayerSession) return;
        var warmItem = null;
        for (var i = 0; i < (items || []).length; i++) {
            var candidate = items[i];
            if (candidate && candidate.modelId && candidate.streamUrl) { warmItem = candidate; break; }
        }
        if (!warmItem) return;
        jvhdLiveWarmRunning = true;
        var serial = ++jvhdLiveWarmSerial;
        jvhdResolveStripchatLive(warmItem, "", "warm" + serial, function () {
            if (serial === jvhdLiveWarmSerial) jvhdLiveWarmRunning = false;
        }, function () {
            return serial === jvhdLiveWarmSerial && !jvhdResolveInProgress && !jvhdPlayerSession;
        });
        setTimeout(function () { if (serial === jvhdLiveWarmSerial) jvhdLiveWarmRunning = false; }, 25000);
    }

    function resolveJvhdLiveStream(item, token, callback) {
        var info = jvhdUrlInfo(item.url, item.url);
        var referer = info ? info.origin + "/" : "";
        var liveHost = info ? jvhdNormalizeHostname(info.hostname) : "";
        var isStripchatRoom = liveHost.indexOf("stripchat") !== -1;
        // [BinTV FIX 2026-08] LIVE (stripchat): trang phÃ²ng khÃ´ng cÃ²n nhÃºng hlsPlaylist;
        // dá»±ng master m3u8 kÃ¨m pkey cá»§a CDN Mouflon vÃ  xÃ¡c nháº­n playlist sáº¡ch
        // trÆ°á»›c khi phÃ¡t (xem khá»‘i [BinTV FIX 2026-08] phÃ­a trÃªn Ä‘á»ƒ biáº¿t chi tiáº¿t).
        if (isStripchatRoom) {
            jvhdResolveStripchatLive(item, "", token, function (playback) {
                if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
                if (playback && playback.main && playback.main.url) callback(null, playback);
                else callback(new Error("live-no-stream"), null);
            });
            return;
        }
        function buildPlayback(text) {
            var streamUrl = jvhdExtractChaturbateStream(text);
            return streamUrl ? { main: { url: streamUrl }, alternates: [], qualities: {}, isLive: true } : null;
        }
        function attempt(useProxy) {
            var fetchUrl = useProxy ? jvhdProxiedFetchUrl(item.url, referer) : "";
            if (useProxy && !fetchUrl) { callback(new Error("live-resolve-failed")); return; }
            jvhdResolveRequest = requestJvhdText(fetchUrl || item.url, JVHD_REQUEST_TIMEOUT, function (error, response) {
                jvhdResolveRequest = null;
                if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
                if (error || !response) {
                    if (!useProxy) { attempt(true); return; }
                    callback(new Error("live-resolve-failed"));
                    return;
                }
                var playback = buildPlayback(response.text || "");
                if (playback) callback(null, playback);
                else if (!useProxy) attempt(true);
                else callback(new Error("live-no-stream"));
            });
        }
        attempt(false);
    }

    // [BinTV LIVE-MORE 2026-08] Trang danh sÃ¡ch LIVE (stripchat) chá»‰ nhÃºng ~37
    // model Ä‘áº§u trong __PRELOADED_STATE__ trong khi trang web cÃ²n nhiá»u hÆ¡n
    // (filteredCount tá»›i hÃ ng trÄƒm). Sau khi grid Ä‘áº§u tiÃªn hiá»ƒn thá»‹, gá»i ná»n
    // Ä‘Ãºng API mÃ  trang web dÃ¹ng (/api/front/v2/models?primaryTag=girls&
    // requestPath=<danh sÃ¡ch>&limit=60) rá»“i Gá»˜P cÃ¡c model cÃ²n thiáº¿u vÃ o grid:
    // - model API khÃ´ng cÃ³ hlsPlaylist nhÆ°ng cÃ³ id/streamName -> dá»±ng master
    //   URL Ä‘Ãºng nhÆ° resolver váº«n lÃ m (pkey Ä‘Æ°á»£c gáº¯n khi click), nÃªn phÃ¡t bÃ¬nh
    //   thÆ°á»ng; poster váº«n dÃ¹ng Ä‘Ãºng cÆ¡ cháº¿ snapshot doppiocdn cá»§a trang web.
    // - Bá» qua má»i lá»—i (404/JSON Ä‘á»•i dáº¡ng...) má»™t cÃ¡ch im láº·ng: grid SSR gá»‘c
    //   Ä‘Ã£ hiá»ƒn thá»‹, Ä‘Ã¢y chá»‰ lÃ  "thÃªm ná»™i dung" khÃ´ng báº¯t buá»™c.
    function jvhdBoostStripchatList(src, fetchUrl, loadToken, index) {
        if (!jvhdAllItems.length || jvhdAllItems.length >= 96) return;
        var info = jvhdUrlInfo(fetchUrl, fetchUrl);
        if (!info) return;
        var requestPath = (info.pathname || "/").replace(/\/+$/, "") || "/";
        var apiUrl = info.origin + "/api/front/v2/models?primaryTag=girls&requestPath=" +
            encodeURIComponent(requestPath) + "&limit=60&offset=0";
        jvhdLoadLiveText(apiUrl, true, function (error, text) {
            if (loadToken !== jvhdSourceLoadToken || index !== jvhdActiveSource) return;
            if (error || !text) return;
            var data;
            try { data = JSON.parse(text); } catch (boostParseError) { return; }
            var blocks = data && Array.isArray(data.blocks) ? data.blocks : [];
            var blockUrl = requestPath.replace(/^\//, "");
            var block = null;
            for (var b = 0; b < blocks.length; b++) {
                if (String(blocks[b].url || "").replace(/^\//, "") === blockUrl) { block = blocks[b]; break; }
            }
            var models = block && Array.isArray(block.models) ? block.models : [];
            if (!models.length) return;
            var known = {};
            for (var k = 0; k < jvhdAllItems.length; k++) known[String(jvhdAllItems[k].title || "").toLowerCase()] = true;
            var added = 0;
            for (var m = 0; m < models.length && jvhdAllItems.length < 96; m++) {
                var model = models[m];
                if (!model || typeof model.username !== "string") continue;
                if (model.isLive === false || model.isOnline === false || String(model.status || "").toLowerCase() === "off") continue;
                var username = model.username.replace(/^\s+|\s+$/g, "");
                if (!username || known[username.toLowerCase()]) continue;
                known[username.toLowerCase()] = true;
                var modelId = "";
                if (typeof model.id === "number" && model.id > 0) modelId = String(model.id);
                else if (typeof model.streamName !== "undefined" && /^\d+$/.test(String(model.streamName))) modelId = String(model.streamName);
                if (!modelId) continue;
                var liveStamp = String(model.snapshotTimestamp || Math.floor(Date.now() / 1000));
                var snapshotBase = "https://img.doppiocdn.net/snapshot/" + modelId + "/";
                var previewSmall = String(model.previewUrlThumbSmall || "");
                var avatarUrl = String(model.avatarUrl || "");
                var posterFallbacks = [];
                if (previewSmall) posterFallbacks.push(absoluteUrl(fetchUrl, previewSmall));
                if (avatarUrl) posterFallbacks.push(absoluteUrl(fetchUrl, avatarUrl));
                var metaParts = [];
                if (model.isHd) metaParts.push("HD");
                if (typeof model.viewersCount === "number" && model.viewersCount >= 0) metaParts.push(model.viewersCount + " ngÆ°á»i xem");
                jvhdAllItems.push({
                    title: username,
                    meta: metaParts.join(" Â· "),
                    poster: absoluteUrl(fetchUrl, snapshotBase + liveStamp),
                    posterRefreshBase: absoluteUrl(fetchUrl, snapshotBase),
                    posterFallbacks: posterFallbacks,
                    url: info.origin + "/" + username,
                    sourceUrl: fetchUrl,
                    sourceOrigin: info.origin,
                    streamUrl: "https://edge-hls.doppiocdn.media/hls/" + modelId + "/master/" + modelId + "_auto.m3u8",
                    streamFallbacks: [],
                    modelId: modelId,
                    liveProvider: "stripchat",
                    isLive: true
                });
                added++;
            }
            if (added && jvhdScreenOpen && !jvhdLoading) { renderJvhdGrid(); updateJvhdFocus(); }
        });
    }

    function loadJvhdLiveSource(src, loadToken, index) {
        var extractor = jvhdLiveExtractor(src);
        var fetchUrl = src.url;
        if (extractor === "stripchat") fetchUrl = jvhdNormalizeStripchatUrl(src.url);
        else if (extractor === "chaturbate") fetchUrl = jvhdChaturbateApiUrl(src) || src.url;
        jvhdLoadLiveText(fetchUrl, extractor === "stripchat", function (error, text) {
            if (loadToken !== jvhdSourceLoadToken || index !== jvhdActiveSource) return;
            jvhdAllItems = [];
            if (!error && text) {
                src.effectiveUrl = fetchUrl;
                if (extractor === "chaturbate") jvhdAllItems = jvhdExtractChaturbateItems(text, fetchUrl);
                else if (extractor === "stripchat") jvhdAllItems = jvhdExtractStripchatItems(text, fetchUrl);
            }
            jvhdLoading = false;
            if (jvhdScreenOpen) { renderJvhdGrid(); updateJvhdFocus(); }
            // [BinTV LIVE-SPEED 2026-08] LIVE (stripchat): warm-up ngáº§m tháº» Ä‘áº§u
            // tiÃªn ngay khi grid hiá»‡n - pkey/master/probe sáºµn sÃ ng trÆ°á»›c khi click.
            if (extractor === "stripchat" && jvhdAllItems.length) jvhdWarmStripchatLive(jvhdAllItems);
            // [BinTV LIVE-MORE 2026-08] Gá»™p thÃªm model tá»« API phÃ¢n trang cá»§a
            // trang web (grid Ä‘Ã£ hiá»ƒn thá»‹ sáºµn, viá»‡c nÃ y cháº¡y ná»n vÃ  im láº·ng).
            if (extractor === "stripchat" && jvhdAllItems.length) jvhdBoostStripchatList(src, fetchUrl, loadToken, index);
        });
    }

    function selectJvhdSource(index) {
        if (index < 0 || index >= jvhdSources.length) return;
        cancelJvhdResolution(false);
        jvhdActiveSource = index;
        jvhdGridIndex = 0;
        var rows = document.querySelectorAll("#bintv-jvhd-sidebar .jvhd-source");
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("active", i === index);
        jvhdLoading = true;
        renderJvhdGrid();
        updateJvhdFocus();
        var src = jvhdSources[index];
        var loadToken = ++jvhdSourceLoadToken;
        // [BinTV] LIVE / NEW LIVE (extract_stream): dÃ¹ng luá»“ng táº£i livestream riÃªng,
        // cÃ¡c nguá»“n card HTML (VIDEO HD, PRN HUB, NEW VIDEO) giá»¯ nguyÃªn luá»“ng cÅ©.
        if (jvhdIsLiveSource(src)) {
            loadJvhdLiveSource(src, loadToken, index);
            return;
        }
        // [BinTV ISP-BYPASS 2026-08] Nguá»“n card HTML (VIDEO HD, PRN HUB, NEW
        // VIDEO): táº£i cÃ³ dá»± phÃ²ng qua proxy native khi nhÃ  máº¡ng cháº·n truy cáº­p
        // trá»±c tiáº¿p (Viettel/Vina...). Logic scrape/origin giá»¯ nguyÃªn.
        var sourceFetchInfo = jvhdUrlInfo(src.url, src.url);
        var sourceReferer = sourceFetchInfo ? sourceFetchInfo.origin + "/" : "";
        jvhdFetchTextSmart(src.url, JVHD_REQUEST_TIMEOUT, sourceReferer, function (error, response) {
            if (loadToken !== jvhdSourceLoadToken || index !== jvhdActiveSource) return;
            jvhdAllItems = [];
            if (!error && response) {
                var requestedInfo = jvhdUrlInfo(src.url, src.url);
                var finalInfo = jvhdUrlInfo(response.url, src.url);
                if (requestedInfo && finalInfo && isSameJvhdOrigin(requestedInfo, finalInfo)) {
                    src.effectiveUrl = finalInfo.url;
                    jvhdAllItems = scrapeJvhdItems(finalInfo.url, response.text, src.name);
                }
            }
            jvhdLoading = false;
            if (jvhdScreenOpen) { renderJvhdGrid(); updateJvhdFocus(); }
        });
    }

    function jvhdGridColumns() {
        var grid = document.getElementById("bintv-jvhd-grid");
        if (!grid) return 5;
        var card = grid.querySelector(".jvhd-card");
        if (!card) return 5;
        var cw = card.getBoundingClientRect().width || 260;
        var gap = 16;
        return Math.max(1, Math.floor((grid.clientWidth + gap) / (cw + gap)));
    }

    function updateJvhdFocus() {
        var sb = document.getElementById("bintv-jvhd-sidebar");
        if (sb) {
            var srows = sb.querySelectorAll(".jvhd-source");
            for (var i = 0; i < srows.length; i++) srows[i].classList.toggle("focus", jvhdFocusArea === "sidebar" && i === jvhdActiveSource);
            if (jvhdFocusArea === "sidebar" && srows[jvhdActiveSource] && !moviePlayerOpen) try { srows[jvhdActiveSource].focus(); } catch (sidebarFocusError) {}
        }
        var grid = document.getElementById("bintv-jvhd-grid");
        if (grid) {
            var cards = grid.querySelectorAll(".jvhd-card");
            for (var k = 0; k < cards.length; k++) cards[k].classList.toggle("focus", jvhdFocusArea === "grid" && k === jvhdGridIndex);
            var focusedCard = cards[jvhdGridIndex];
            if (focusedCard && jvhdFocusArea === "grid" && !moviePlayerOpen) {
                try { focusedCard.focus(); } catch (cardFocusError) {}
                try { focusedCard.scrollIntoView({ block: "nearest" }); } catch (scrollError) { try { focusedCard.scrollIntoView(false); } catch (ignoredScrollError) {} }
            }
        }
    }

    function addJvhdMediaCandidate(result, value, base, score, context) {
        var url = decodeJvhdUrlValue(value, base);
        if (!url || !isJvhdDirectMediaUrl(url)) return;
        var explicit = score >= 130;
        if (!explicit && isJvhdPreviewMediaUrl(url)) return;
        var lower = String(url).toLowerCase();
        var adjusted = score || 0;
        if (/\.mp4(?:$|[?&#])/.test(lower)) adjusted += 8;
        if (/\.m3u8(?:$|[?&#])/.test(lower)) adjusted += 6;
        if (/(?:^|[^0-9])720p?(?:[^0-9]|$)/.test(lower + " " + context)) adjusted += 24;
        else if (/(?:^|[^0-9])1080p?(?:[^0-9]|$)/.test(lower + " " + context)) adjusted += 20;
        else if (/(?:^|[^0-9])480p?(?:[^0-9]|$)/.test(lower + " " + context)) adjusted += 12;
        else if (/(?:^|[^0-9])240p?(?:[^0-9]|$)/.test(lower + " " + context)) adjusted -= 8;
        if (isJvhdPreviewMediaUrl(url)) adjusted -= 70;
        for (var i = 0; i < result.media.length; i++) {
            if (result.media[i].url === url) { if (adjusted > result.media[i].score) result.media[i].score = adjusted; return; }
        }
        result.media.push({ url: url, score: adjusted, order: result.media.length });
    }

    function addJvhdPageCandidate(result, value, base, sourceOrigin, context) {
        var url = decodeJvhdUrlValue(value, base);
        var info = jvhdUrlInfo(url, base);
        if (!info || isJvhdDirectMediaUrl(info.url) || isJvhdAdLikeUrl(info.url, context)) return;
        var sameOrigin = isSameJvhdOrigin(info, sourceOrigin);
        var playerContext = /player|embed|video|stream|watch|playback/i.test(String(context || "") + " " + info.pathname);
        if (!sameOrigin && !playerContext) return;
        for (var i = 0; i < result.pages.length; i++) if (result.pages[i].url === info.url) return;
        result.pages.push({ url: info.url, expectedOrigin: info.origin, trustedPlayer: !sameOrigin });
    }

    function addJvhdVastCandidate(result, value, base) {
        var url = decodeJvhdUrlValue(value, base);
        var info = jvhdUrlInfo(url, base);
        if (!info || !/\.xml(?:$|[?&#])/i.test(info.pathname + info.search)) return;
        for (var i = 0; i < result.vast.length; i++) if (result.vast[i] === info.url) return;
        result.vast.push(info.url);
    }

    function extractJvhdPageData(base, html, sourceOrigin) {
        var result = { media: [], pages: [], vast: [] };
        var text = String(html || "");
        var normalized = decodeJvhdHtml(text);
        var doc = new DOMParser().parseFromString(text, "text/html");
        var mediaNodes = doc.querySelectorAll("video[src],audio[src],source[src]");
        for (var i = 0; i < mediaNodes.length; i++) addJvhdMediaCandidate(result, mediaNodes[i].getAttribute("src"), base, 165, mediaNodes[i].outerHTML || "");
        var dataMediaNodes = doc.querySelectorAll("[data-video-url],[data-video-src],[data-stream-url],[data-hls],[data-file]");
        var dataAttrs = ["data-video-url", "data-video-src", "data-stream-url", "data-hls", "data-file"];
        for (var d = 0; d < dataMediaNodes.length; d++) {
            for (var da = 0; da < dataAttrs.length; da++) {
                var dataValue = dataMediaNodes[d].getAttribute(dataAttrs[da]);
                if (dataValue) addJvhdMediaCandidate(result, dataValue, base, 155, dataAttrs[da]);
            }
        }
        var metas = doc.querySelectorAll('meta[property="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"],meta[name="twitter:player:stream"],link[rel="preload"][as="video"]');
        for (var m = 0; m < metas.length; m++) addJvhdMediaCandidate(result, metas[m].getAttribute("content") || metas[m].getAttribute("href"), base, 158, metas[m].outerHTML || "");

        var atobPattern = /(?:window\.)?atob\(\s*["']([A-Za-z0-9+/_=-]{12,})["']\s*\)/gi;
        var atobMatch;
        while ((atobMatch = atobPattern.exec(normalized))) {
            try { addJvhdMediaCandidate(result, window.atob(atobMatch[1]), base, 160, "atob source"); } catch (atobError) {}
        }
        var namedPattern = /(?:videoUrl|video_url|streamUrl|stream_url|hlsUrl|hls_url|file|source)\s*["']?\s*[:=]\s*["']([^"']+)["']/gi;
        var namedMatch;
        while ((namedMatch = namedPattern.exec(normalized))) addJvhdMediaCandidate(result, namedMatch[1], base, 145, namedMatch[0]);
        var absoluteMediaPattern = /((?:https?:)?\/\/[^\s"'<>\\]+?\.(?:m3u8|mpd|mp4|m4v|webm|mov|mkv|ts)(?:\?[^\s"'<>\\]*)?)/gi;
        var absoluteMatch;
        while ((absoluteMatch = absoluteMediaPattern.exec(normalized))) addJvhdMediaCandidate(result, absoluteMatch[1], base, 95, normalized.slice(Math.max(0, absoluteMatch.index - 80), absoluteMatch.index + absoluteMatch[0].length + 80));
        var relativeMediaPattern = /["']((?:\.\.\/|\.\/|\/)[^"']+?\.(?:m3u8|mpd|mp4|m4v|webm|mov|mkv|ts)(?:\?[^"']*)?)["']/gi;
        var relativeMatch;
        while ((relativeMatch = relativeMediaPattern.exec(normalized))) addJvhdMediaCandidate(result, relativeMatch[1], base, 110, relativeMatch[0]);

        var frames = doc.querySelectorAll("iframe");
        var frameAttrs = ["src", "data-src", "data-litespeed-src", "data-original-src"];
        for (var f = 0; f < frames.length; f++) {
            var context = (frames[f].getAttribute("title") || "") + " " + (frames[f].id || "") + " " + (frames[f].className || "");
            if (frames[f].parentNode) context += " " + (frames[f].parentNode.className || "");
            for (var fa = 0; fa < frameAttrs.length; fa++) {
                var frameValue = frames[f].getAttribute(frameAttrs[fa]);
                if (frameValue && !/^about:blank$/i.test(frameValue)) addJvhdPageCandidate(result, frameValue, base, sourceOrigin, context);
            }
        }

        var vastPattern = /(?:vast(?:Tag)?(?:Url)?|adTag|tag)\s*["']?\s*[:=]\s*["']([^"']+\.xml(?:\?[^"']*)?)["']/gi;
        var vastMatch;
        while ((vastMatch = vastPattern.exec(normalized))) addJvhdVastCandidate(result, vastMatch[1], base);
        result.media.sort(function (a, b) { return (b.score - a.score) || ((a.order || 0) - (b.order || 0)); });
        return result;
    }

    function parseJvhdClock(value) {
        var text = String(value || "").replace(/^\s+|\s+$/g, "");
        var parts = text.split(":");
        if (parts.length !== 3) return 0;
        var seconds = (parseFloat(parts[0]) || 0) * 3600 + (parseFloat(parts[1]) || 0) * 60 + (parseFloat(parts[2]) || 0);
        return Math.max(0, Math.round(seconds * 1000));
    }

    function parseJvhdVast(xmlText, base) {
        var doc;
        try { doc = new DOMParser().parseFromString(xmlText || "", "application/xml"); } catch (e) { return null; }
        if (!doc || !doc.querySelector || !doc.querySelector("VAST, vast")) return null;
        var linear = doc.querySelector("Linear, linear");
        var durationMs = parseJvhdClock(linear ? (linear.querySelector("Duration, duration") || {}).textContent : "");
        var skipMs = 0;
        if (linear) {
            var skip = linear.getAttribute("skipoffset") || "";
            if (/%$/.test(skip) && durationMs > 0) skipMs = Math.round(durationMs * (parseFloat(skip) || 0) / 100);
            else skipMs = parseJvhdClock(skip);
        }
        var mediaResult = { media: [] };
        var mediaFiles = doc.querySelectorAll("MediaFile, mediafile");
        for (var i = 0; i < mediaFiles.length; i++) {
            var mediaText = String(mediaFiles[i].textContent || "").replace(/^\s+|\s+$/g, "");
            var width = parseInt(mediaFiles[i].getAttribute("width") || "0", 10) || 0;
            var score = 120 + (width >= 1280 && width <= 1920 ? 20 : 0);
            addJvhdMediaCandidate(mediaResult, mediaText, base, score, mediaFiles[i].getAttribute("type") || "");
        }
        mediaResult.media.sort(function (a, b) { return b.score - a.score; });
        var wrapper = doc.querySelector("VASTAdTagURI, vastadtaguri");
        return {
            mediaUrl: mediaResult.media.length ? mediaResult.media[0].url : "",
            wrapperUrl: wrapper ? decodeJvhdUrlValue(wrapper.textContent || "", base) : "",
            maxDurationMs: skipMs > 0 ? skipMs : (durationMs > 0 ? durationMs : 30000)
        };
    }

    function resolveJvhdVast(vastUrls, token, deadline, callback) {
        var queue = vastUrls.slice(0, 4);
        var visited = {};
        function next() {
            if (token !== jvhdResolveToken || !jvhdResolveInProgress || Date.now() >= deadline || !queue.length) { callback(null); return; }
            var url = queue.shift();
            if (!url || visited[url]) { next(); return; }
            visited[url] = true;
            var remaining = Math.max(1000, Math.min(7000, deadline - Date.now()));
            jvhdResolveRequest = requestJvhdText(url, remaining, function (error, response) {
                jvhdResolveRequest = null;
                if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
                if (error || !response || !/<\s*VAST\b/i.test(response.text)) { next(); return; }
                var parsed = parseJvhdVast(response.text, response.url || url);
                if (!parsed) { next(); return; }
                if (parsed.mediaUrl) { callback({ url: parsed.mediaUrl, isAd: true, maxDurationMs: parsed.maxDurationMs }); return; }
                if (parsed.wrapperUrl && !visited[parsed.wrapperUrl]) queue.unshift(parsed.wrapperUrl);
                next();
            });
        }
        next();
    }

    function getJvhdMediaFamilyKey(url) {
        var value = String(url || "");
        var match = value.match(/\/videos\/(?:\d{6}\/\d{2}\/)?(\d{6,})\//i);
        if (!match) match = value.match(/_(\d{6,})\.(?:mp4|m3u8)(?:$|[/?&#])/i);
        return match ? match[1] : "";
    }

    // [BinTV QUALITY 2026-08] Nhan dien chieu cao (height) thuc te duoc ghi trong
    // URL/text nguon, vi du "-720.m3u8", "/1080p/", "_480.m3u8"... Tra ve 0 neu
    // khong tim thay height hop le. Khong tao quality moi - chi nhan dien cac
    // gia tri chuuan ma nguon tu ghi (240/360/480/576/720/1080/1440/2160 hoac
    // bat ky <so>p nao do).
    var jvhdKnownHeightValues = { 144: 1, 240: 1, 360: 1, 480: 1, 576: 1, 720: 1, 1080: 1, 1440: 1, 2160: 1 };
    function jvhdHeightTokenFromText(value) {
        var pathOnly = String(value || "").split("#")[0].split("?")[0];
        var re = /\d{3,4}/g;
        var match = null;
        var best = 0;
        while ((match = re.exec(pathOnly))) {
            var before = match.index > 0 ? pathOnly.charAt(match.index - 1) : "";
            var after = pathOnly.charAt(match.index + match[0].length);
            if (/\d/.test(before) || /\d/.test(after)) continue; // nam giua chuoi so dai -> bo qua
            var height = parseInt(match[0], 10);
            var pSuffix = after === "p" || after === "P";
            if (height < 144 || height > 2160) continue;
            if (!pSuffix && !jvhdKnownHeightValues[height]) continue;
            if (height > best) best = height;
        }
        return best;
    }

    // [BinTV QUALITY 2026-08] Du doan height tu bitrate khi manifest khong ghi
    // RESOLUTION (chi dung khi khong co RESOLUTION va khong co token trong URL).
    function jvhdEstimateHeightFromBitrate(bitrate) {
        var bits = Number(bitrate) || 0;
        if (bits <= 0) return 0;
        if (bits >= 8000000) return 2160;
        if (bits >= 4000000) return 1440;
        if (bits >= 1900000) return 1080;
        if (bits >= 900000) return 720;
        if (bits >= 550000) return 480;
        if (bits >= 320000) return 360;
        return 240;
    }

    function selectJvhdMediaOptions(media, source) {
        var list = Array.isArray(media) ? media : [];
        if (!list.length) return { main: null, alternates: [], qualities: {} };
        var primary = list[0];
        var alternates = [];
        var qualities = {};
        var sourceName = String(source && source.name || "").toUpperCase();

        function addAlternate(candidate) {
            if (!candidate || candidate.url === primary.url) return;
            for (var a = 0; a < alternates.length; a++) if (alternates[a].url === candidate.url) return;
            alternates.push(candidate);
        }

        if (sourceName === "VIDEO HD") {
            var videoHdMaster = primary;
            var preferredVideoHd720 = null;
            var preferredVideoHd1080 = null;
            // [BinTV QUALITY 2026-08] Nhan dien moi variant m3u8 that cua nguon
            // (240/360/480/720/1080/1440/2160...) de hien day du cac muc chat luong.
            for (var videoHdIndex = 0; videoHdIndex < list.length; videoHdIndex++) {
                var videoHdUrl = list[videoHdIndex].url;
                if (!/\.m3u8(?:$|[?&#])/i.test(videoHdUrl)) continue;
                var videoHdHeight = jvhdHeightTokenFromText(videoHdUrl);
                if (videoHdHeight && !qualities[String(videoHdHeight)]) qualities[String(videoHdHeight)] = videoHdUrl;
                if (!preferredVideoHd720 && videoHdHeight === 720) preferredVideoHd720 = list[videoHdIndex];
                if (!preferredVideoHd1080 && videoHdHeight === 1080) preferredVideoHd1080 = list[videoHdIndex];
            }
            if (/-playlist\.m3u8(?:$|[?&#])/i.test(videoHdMaster.url)) {
                // [BinTV QUALITY 2026-08] Van giu fallback gon -720/-1080 nhu phien
                // ban truoc (chi dung khi scrape khong thay URL that; manifest that
                // se ghi de danh sach nay qua refreshJvhdStreamQualitiesFromManifest).
                if (!qualities["720"]) qualities["720"] = videoHdMaster.url.replace(/-playlist(\.m3u8(?:[?&#].*)?)$/i, "-720$1");
                if (!qualities["1080"]) qualities["1080"] = videoHdMaster.url.replace(/-playlist(\.m3u8(?:[?&#].*)?)$/i, "-1080$1");
            }
            if (!preferredVideoHd720 && qualities["720"]) preferredVideoHd720 = { url: qualities["720"], score: videoHdMaster.score + 1, order: videoHdMaster.order };
            if (!preferredVideoHd1080 && qualities["1080"]) preferredVideoHd1080 = { url: qualities["1080"], score: videoHdMaster.score + 1, order: videoHdMaster.order };
            if (preferredVideoHd720) {
                primary = preferredVideoHd720;
            } else {
                // [JVHD-FIX 2026-09] If primary is MP4 but HLS variants exist, prefer HLS
                // for WebView compatibility (hls.js) and quality switching.
                var isPrimaryHls = /\.m3u8(?:$|[?&#])/i.test(primary.url || "");
                if (!isPrimaryHls) {
                    var bestHls = null;
                    var bestHeight = 0;
                    for (var qKey in qualities) {
                        if (!Object.prototype.hasOwnProperty.call(qualities, qKey)) continue;
                        var h = parseInt(qKey, 10) || 0;
                        if (h > bestHeight) {
                            bestHeight = h;
                            bestHls = qualities[qKey];
                        }
                    }
                    if (bestHls) {
                        for (var vi = 0; vi < list.length; vi++) {
                            if (list[vi].url === bestHls) { primary = list[vi]; break; }
                        }
                        if (primary.url !== bestHls) primary = { url: bestHls, score: (primary.score || 100) + 1, order: primary.order || 0 };
                    } else if (list.length > 1) {
                        for (var vj = 0; vj < list.length; vj++) {
                            if (/\.m3u8(?:$|[?&#])/i.test(list[vj].url)) { primary = list[vj]; break; }
                        }
                    }
                }
            }
            return { main: primary, alternates: alternates, qualities: qualities };
        }

        if (sourceName !== "PRN HUB") return { main: primary, alternates: alternates, qualities: qualities };

        var family = getJvhdMediaFamilyKey(primary.url);
        var preferred720 = null;
        var preferred1080 = null;
        for (var i = 0; i < list.length; i++) {
            var candidate = list[i];
            var candidateFamily = getJvhdMediaFamilyKey(candidate.url);
            var sameFamily = !family || !candidateFamily || candidateFamily === family;
            if (!sameFamily || !/\.m3u8(?:$|[?&#])/i.test(candidate.url)) continue;
            // [BinTV QUALITY 2026-08] Nhan moi height that trong cung family video
            // (khong gioi han 720/1080 nhu truoc).
            var candidateHeight = jvhdHeightTokenFromText(candidate.url);
            if (candidateHeight && !qualities[String(candidateHeight)]) qualities[String(candidateHeight)] = candidate.url;
            if (!preferred720 && candidateHeight === 720) preferred720 = candidate;
            if (!preferred1080 && candidateHeight === 1080) preferred1080 = candidate;
        }
        if (preferred720) {
            primary = preferred720;
        }

        // Fallback váº«n chá»‰ láº¥y URL 720p cá»§a Ä‘Ãºng video. 1080p lÃ  lá»±a chá»n
        // chá»§ Ä‘á»™ng cá»§a ngÆ°á»i dÃ¹ng tá»« timeline, khÃ´ng pháº£i fallback tá»± Ä‘á»™ng.
        for (var j = 0; j < list.length && alternates.length < 3; j++) {
            var option = list[j];
            var optionFamily = getJvhdMediaFamilyKey(option.url);
            if (family && optionFamily && optionFamily !== family) continue;
            if (/(?:^|[^0-9])720p?(?:[^0-9]|$)/i.test(option.url) && /\.m3u8(?:$|[?&#])/i.test(option.url)) addAlternate(option);
        }
        return { main: primary, alternates: alternates, qualities: qualities };
    }

    function resolveJvhdPlayback(item, source, token, callback) {
        var sourceUrl = source && (source.effectiveUrl || source.url) ? (source.effectiveUrl || source.url) : item.sourceUrl;
        var sourceInfo = jvhdUrlInfo(sourceUrl, sourceUrl);
        var itemInfo = jvhdUrlInfo(item.url, sourceUrl);
        if (!sourceInfo || !itemInfo || !isSameJvhdOrigin(sourceInfo, itemInfo)) { callback(new Error("Blocked target origin")); return; }
        var deadline = Date.now() + JVHD_RESOLVE_TIMEOUT;
        var state = {
            queue: [{ url: itemInfo.url, expectedOrigin: itemInfo.origin, trustedPlayer: false }],
            visited: {},
            pages: 0,
            vast: []
        };
        function failOrContinue() {
            if (state.queue.length && state.pages < JVHD_MAX_RESOLVE_PAGES && Date.now() < deadline) processNext();
            else callback(new Error("No playable media"));
        }
        function finishWithMedia(media, alternates, qualities) {
            var fallbackList = Array.isArray(alternates) ? alternates : [];
            var qualityMap = qualities && typeof qualities === "object" ? qualities : {};
            if (!state.vast.length) { callback(null, { main: media, alternates: fallbackList, qualities: qualityMap, ad: null }); return; }
            resolveJvhdVast(state.vast, token, deadline, function (ad) {
                if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
                callback(null, { main: media, alternates: fallbackList, qualities: qualityMap, ad: ad || null });
            });
        }
        function processNext() {
            if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
            if (Date.now() >= deadline || state.pages >= JVHD_MAX_RESOLVE_PAGES || !state.queue.length) { callback(new Error("Resolve timeout")); return; }
            var entry = state.queue.shift();
            if (!entry || state.visited[entry.url]) { failOrContinue(); return; }
            state.visited[entry.url] = true;
            state.pages++;
            var remaining = Math.max(1000, Math.min(JVHD_REQUEST_TIMEOUT, deadline - Date.now()));
            // [BinTV ISP-BYPASS 2026-08] Táº£i trang cÃ³ dá»± phÃ²ng proxy native khi
            // nhÃ  máº¡ng cháº·n trá»±c tiáº¿p (thá»© tá»±: tháº³ng -> proxy; URL gá»‘c Ä‘Æ°á»£c giá»¯).
            jvhdResolveRequest = jvhdFetchTextSmart(entry.url, remaining, sourceInfo ? sourceInfo.origin + "/" : "", function (error, response) {
                jvhdResolveRequest = null;
                if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
                if (error || !response) { failOrContinue(); return; }
                var finalInfo = jvhdUrlInfo(response.url || entry.url, entry.url);
                var expectedInfo = jvhdUrlInfo(entry.expectedOrigin || entry.url, entry.url);
                var contentType = String(response.contentType || "").toLowerCase();
                var directResponse = isJvhdDirectMediaUrl(response.url || entry.url) || /^(?:video|audio)\//.test(contentType) || /mpegurl|dash\+xml/.test(contentType);
                if (!finalInfo || (!directResponse && expectedInfo && !isSameJvhdOrigin(finalInfo, expectedInfo))) {
                    // HTTP redirect sang origin khÃ¡c: coi lÃ  popunder/landing vÃ  bá» qua.
                    failOrContinue();
                    return;
                }
                if (directResponse) { finishWithMedia({ url: finalInfo.url, score: 200 }); return; }
                var extracted = extractJvhdPageData(finalInfo.url, response.text, sourceInfo);
                for (var v = 0; v < extracted.vast.length; v++) if (state.vast.indexOf(extracted.vast[v]) === -1) state.vast.push(extracted.vast[v]);
                if (extracted.media.length) {
                    var mediaOptions = selectJvhdMediaOptions(extracted.media, source);
                    finishWithMedia(mediaOptions.main, mediaOptions.alternates, mediaOptions.qualities);
                    return;
                }
                for (var p = 0; p < extracted.pages.length && state.queue.length < JVHD_MAX_RESOLVE_PAGES; p++) {
                    if (!state.visited[extracted.pages[p].url]) state.queue.push(extracted.pages[p]);
                }
                failOrContinue();
            });
        }
        processNext();
    }

    function cancelJvhdResolution(notify) {
        if (!jvhdResolveInProgress && !jvhdResolveRequest) return;
        jvhdResolveToken++;
        jvhdResolveInProgress = false;
        if (jvhdResolveRequest) { try { jvhdResolveRequest.abort(); } catch (abortError) {} jvhdResolveRequest = null; }
        if (notify) showToast("ÄÃ£ há»§y má»Ÿ video");
        if (jvhdScreenOpen && !moviePlayerOpen) updateJvhdFocus();
    }

    // Khá»Ÿi Ä‘á»™ng phiÃªn phÃ¡t JVHD dÃ¹ng chung cho cáº£ luá»“ng resolve card (VIDEO HD,
    // PRN HUB...) vÃ  luá»“ng livestream (LIVE, NEW LIVE) - giá»¯ nguyÃªn hÃ nh vi cÅ©.
    function startJvhdPlaybackSession(playback) {
        if (!playback || !playback.main || !playback.main.url) return;
        jvhdPlaybackQueue = [];
        // [BinTV FIX 2026-08] LIVE (stripchat): master m3u8 Ä‘Ã£ kÃ¨m pkey há»£p lá»‡ ->
        // phÃ¡t trá»±c tiáº¿p báº±ng hls.js (CDN cho CORS *), khÃ´ng bá»c qua proxy native
        // Ä‘á»ƒ trÃ¡nh máº¥t query pkey (máº¥t pkey -> CDN tráº£ video quáº£ng cÃ¡o).
        jvhdPlaybackUseDirectUrl = playback.stripchatDirect === true;
        jvhdPlaybackFallbacks = Array.isArray(playback.alternates) ? playback.alternates.slice(0) : [];
        jvhdPlaybackQualities = playback.qualities && typeof playback.qualities === "object" ? playback.qualities : {};
        // [BinTV QUALITY 2026-08] Phien moi: reset trang thai phat hien chat luong.
        // Chat luong hien tai duoc dan nhan tu URL that dang phay (variant 720 ->
        // "720", master playlist -> "auto"/ABR).
        jvhdQualityMasterUrl = "";
        jvhdQualityHlsLevels = null;
        jvhdQualityRenderedKey = "";
        jvhdQualityProbeSerial++;
        var initialQualityHeight = jvhdHeightTokenFromText(playback.main.url);
        if (initialQualityHeight) jvhdCurrentQuality = String(initialQualityHeight);
        else jvhdCurrentQuality = jvhdPlaybackQualities["720"] ? "720" : "auto";
        jvhdQualitySelectorOpen = false;
        jvhdQualitySelectorIndex = 0;
        if (playback.ad && playback.ad.url) jvhdPlaybackQueue.push(playback.ad);
        jvhdPlaybackQueue.push({ url: playback.main.url, isAd: false, maxDurationMs: 0, isLive: playback.isLive === true });
        jvhdPlaybackIndex = -1;
        jvhdPlaybackTransitioning = false;
        jvhdPlayerSession = true;
        playNextJvhdQueueEntry();
    }

    function openJvhdItem(item) {
        if (!item || !item.url || jvhdResolveInProgress || jvhdPlayerSession) return;
        var source = jvhdSources[jvhdActiveSource];
        var sourceUrl = source && (source.effectiveUrl || source.url);
        if (!sourceUrl || !isSameJvhdOrigin(item.url, sourceUrl)) { showToast("ÄÃ£ cháº·n liÃªn káº¿t ngoÃ i nguá»“n JVHD"); return; }
        var content = document.querySelector("#bintv-jvhd-screen .jvhd-content");
        jvhdReturnScrollTop = content ? content.scrollTop : 0;
        jvhdSelectedItem = item;
        // [BinTV] LIVE / NEW LIVE: phÃ¡t qua Ä‘Ãºng player/luá»“ng JVHD hiá»‡n cÃ³.
        // LIVE (stripchat) resolve master m3u8 kÃ¨m pkey cá»§a CDN Mouflon (xem khá»‘i
        // [BinTV FIX 2026-08]); NEW LIVE (chaturbate) má»Ÿ trang phÃ²ng láº¥y stream
        // tá»« initialRoomDossier nhÆ° cÅ©.
        if (jvhdIsLiveSource(source)) {
            // [BinTV FIX 2026-08] LIVE (stripchat): luÃ´n resolve luá»“ng HLS há»£p lá»‡
            // táº¡i thá»i Ä‘iá»ƒm click. Playlist nhÃºng trong trang danh sÃ¡ch khÃ´ng cÃ²n
            // dÃ¹ng Ä‘Æ°á»£c (CDN chá»‰ tráº£ video quáº£ng cÃ¡o khi thiáº¿u pkey) nÃªn Ä‘Ã£ bá» háº³n
            // phÆ°Æ¡ng Ã¡n dá»± phÃ²ng cÅ© dá»±a trÃªn playlist áº¥y.
            jvhdResolveInProgress = true;
            jvhdLiveWarmSerial++;        // [BinTV LIVE-SPEED] resolve tháº­t -> warm-up ngáº§m dá»«ng ngay
            jvhdLiveWarmRunning = false;
            var liveToken = ++jvhdResolveToken;
            showToast("Äang láº¥y livestream, website nguá»“n Ä‘Æ°á»£c xá»­ lÃ½ ngáº§mâ€¦");
            resolveJvhdLiveStream(item, liveToken, function (error, playback) {
                if (liveToken !== jvhdResolveToken || !jvhdResolveInProgress) return;
                jvhdResolveInProgress = false;
                jvhdResolveRequest = null;
                if (error || !playback || !playback.main || !playback.main.url) {
                    // [BinTV FIX 2026-08] KhÃ´ng phÃ¡t láº¡i playlist cÅ© tá»« trang danh sÃ¡ch:
                    // sau khi Stripchat báº­t báº£o vá»‡ Mouflon, playlist khÃ´ng pkey chá»‰ tráº£
                    // vá» video quáº£ng cÃ¡o (302 -> /cpa/v2/stream.m3u8) -> bÃ¡o lá»—i rÃµ rÃ ng.
                    showToast("KhÃ´ng tÃ¬m tháº¥y livestream tá»« nguá»“n nÃ y");
                    updateJvhdFocus();
                    return;
                }
                startJvhdPlaybackSession(playback);
            });
            return;
        }
        jvhdResolveInProgress = true;
        jvhdLiveWarmSerial++;            // [BinTV LIVE-SPEED] resolve tháº­t -> warm-up ngáº§m dá»«ng ngay
        jvhdLiveWarmRunning = false;
        var token = ++jvhdResolveToken;
        showToast("Äang láº¥y video, website nguá»“n Ä‘Æ°á»£c xá»­ lÃ½ ngáº§mâ€¦");
        resolveJvhdPlayback(item, source, token, function (error, playback) {
            if (token !== jvhdResolveToken || !jvhdResolveInProgress) return;
            jvhdResolveInProgress = false;
            jvhdResolveRequest = null;
            if (error || !playback || !playback.main || !playback.main.url) {
                showToast("KhÃ´ng tÃ¬m tháº¥y video tÆ°Æ¡ng thÃ­ch tá»« nguá»“n nÃ y");
                updateJvhdFocus();
                return;
            }
            startJvhdPlaybackSession(playback);
        });
    }

    function currentJvhdPlaybackEntry() {
        return jvhdPlaybackIndex >= 0 && jvhdPlaybackIndex < jvhdPlaybackQueue.length ? jvhdPlaybackQueue[jvhdPlaybackIndex] : null;
    }

    function canSelectJvhd1080Quality() {
        // [BinTV QUALITY 2026-08] Hien bo chon chat luong khi nguon that su co
        // tu 2 lua chon tro len (khong con buoc phai co du 720 VA 1080 nhu cu).
        var entry = currentJvhdPlaybackEntry();
        if (!(jvhdPlayerSession && moviePlayerOpen && entry && !entry.isAd)) return false;
        return getJvhdQualityOptionCount() >= 2;
    }

    // ============ [BinTV QUALITY 2026-08] Phat hien chat luong that tu nguon ============
    // Danh sach height (so) co the chon: gop tu qualities (URL variant - VIDEO HD/
    // PRN HUB) va hls.js levels (LIVE), sap xep CAO xuong THAP (2160p -> 1440p ->
    // 1080p -> 720p -> 480p -> 360p -> 240p).
    function getJvhdQualityHeights() {
        var seen = {};
        var heights = [];
        var key = null;
        var height = 0;
        for (key in jvhdPlaybackQualities) {
            if (!Object.prototype.hasOwnProperty.call(jvhdPlaybackQualities, key)) continue;
            height = parseInt(key, 10);
            if (height > 0 && !seen[height]) { seen[height] = true; heights.push(height); }
        }
        var levels = jvhdQualityHlsLevels || [];
        for (var i = 0; i < levels.length; i++) {
            height = parseInt(levels[i] && levels[i].height, 10);
            if (height > 0 && !seen[height]) { seen[height] = true; heights.push(height); }
        }
        heights.sort(function (a, b) { return b - a; });
        return heights;
    }

    // LIVE/hls.js: height nay co level tuong ung khong.
    function jvhdHlsHeightAvailable(quality) {
        var wanted = parseInt(quality, 10);
        var levels = jvhdQualityHlsLevels || [];
        if (!wanted) return false;
        for (var i = 0; i < levels.length; i++) if (levels[i] && levels[i].height === wanted) return true;
        return false;
    }

    function jvhdQualityAutoAvailable() {
        return !!((jvhdQualityHlsLevels && jvhdQualityHlsLevels.length) || jvhdQualityMasterUrl);
    }

    function getJvhdQualityOptionCount() {
        return getJvhdQualityHeights().length + (jvhdQualityAutoAvailable() ? 1 : 0);
    }

    // Thu tu hien thi trong UI: Auto (neu co) -> cac height cao xuong thap.
    function getJvhdQualityOrder() {
        var order = [];
        if (jvhdQualityAutoAvailable()) order.push("auto");
        var heights = getJvhdQualityHeights();
        for (var i = 0; i < heights.length; i++) order.push(String(heights[i]));
        return order;
    }

    function jvhdQualityStatusLabel(quality) {
        if (String(quality) === "auto") return "Auto";
        var height = parseInt(quality, 10);
        return height > 0 ? (height + "p") : "Auto";
    }

    // Phan tich HLS master playlist (#EXT-X-STREAM-INF) -> danh sach variant
    // {height, bandwidth, uri} that su cua nguon. uri da duoc resolve tuyet doi
    // (proxy MediaProxyServer rewrite URI con thanh URL proxy san dung duoc).
    function parseJvhdHlsMasterVariants(text, baseUrl) {
        var variants = [];
        var lines = String(text || "").split(/\r?\n/);
        var pending = null;
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, "");
            if (!line) continue;
            if (/^#EXT-X-STREAM-INF\b/i.test(line)) {
                var attrs = line.replace(/^#EXT-X-STREAM-INF:?\s*/i, "");
                var resolution = attrs.match(/RESOLUTION\s*=\s*(\d{2,4})[xX](\d{2,5})/i);
                var bandwidth = attrs.match(/BANDWIDTH\s*=\s*(\d+)/i);
                pending = {
                    width: resolution ? parseInt(resolution[1], 10) : 0,
                    height: resolution ? parseInt(resolution[2], 10) : 0,
                    bandwidth: bandwidth ? parseInt(bandwidth[1], 10) : 0,
                    uri: ""
                };
            } else if (line.charAt(0) !== "#") {
                if (pending) {
                    pending.uri = /^(?:https?:)?\/\//i.test(line) ? line : absoluteUrl(baseUrl, line);
                    variants.push(pending);
                }
                pending = null;
            }
        }
        return variants;
    }

    // Bien danh sach variant thanh map qualities {height: url}. Chi dung height
    // that (RESOLUTION > token URL > uoc luong bitrate); khong tao quality gia.
    function buildJvhdQualitiesFromVariants(variants) {
        var qualities = {};
        var heights = [];
        for (var i = 0; i < variants.length; i++) {
            var variant = variants[i];
            if (!variant || !variant.uri) continue;
            var height = variant.height;
            if (!height || height < 120 || height > 4320) height = jvhdHeightTokenFromText(variant.uri);
            // Bien chi co am thanh (khong RESOLUTION, bandwidth rat thap) -> bo qua.
            if (!height && variant.bandwidth > 0 && variant.bandwidth < 120000) continue;
            if (!height) height = jvhdEstimateHeightFromBitrate(variant.bandwidth);
            if (!height || height < 120 || height > 4320) continue;
            var key = String(height);
            if (qualities[key]) continue; // moi height giu variant cao nhat (dau tien trong master)
            qualities[key] = variant.uri;
            heights.push(height);
        }
        heights.sort(function (a, b) { return b - a; });
        return { qualities: qualities, heights: heights };
    }

    // Doc HLS master playlist that (qua proxy/native giong luong phat) de biet
    // chinh xac nguon co nhung muc chat luong nao. Chay sau khi video chinh bat
    // dau phat; ket qua ghi de danh sach qualities tu scrape. Neu khong doc duoc
    // manifest thi van giu nguyen danh sach hien co (hanh vi cu van hoat dong).
    function refreshJvhdStreamQualitiesFromManifest(entry) {
        if (!jvhdPlayerSession || !entry || entry.isAd || entry.isLive) return; // LIVE dung hls.js levels
        var originalUrl = String(entry.url || "");
        if (!/\.m3u8(?:$|[?#])/i.test(originalUrl)) return;
        var serial = ++jvhdQualityProbeSerial;
        var candidates = [originalUrl];
        // Neu dang phat mot variant (vi du ...-720.m3u8 / ..._720p.m3u8) thi thu
        // cac dang URL master thong dung cua cung video (chi ap dung neu fetch ve
        // dung master that co >=2 variant).
        var dashForm = originalUrl.replace(/-(\d{3,4})(\.m3u8(?:[?#].*)?)$/i, "-playlist$2");
        var plainForm = originalUrl.replace(/\/([^\/\/]*?)(?:-)?(\d{3,4})p?(\.m3u8(?:[?#].*)?)$/i, "/playlist$3");
        var autoForm = originalUrl.replace(/[-_](\d{3,4})p?(\.m3u8(?:[?#].*)?)$/i, "_auto$2");
        if (dashForm !== originalUrl && candidates.indexOf(dashForm) < 0) candidates.push(dashForm);
        if (plainForm !== originalUrl && plainForm !== dashForm && candidates.indexOf(plainForm) < 0) candidates.push(plainForm);
        if (autoForm !== originalUrl && autoForm !== dashForm && autoForm !== plainForm && candidates.indexOf(autoForm) < 0) candidates.push(autoForm);
        var candidateIndex = 0;
        function stillCurrent() {
            return serial === jvhdQualityProbeSerial && jvhdPlayerSession && currentJvhdPlaybackEntry() === entry;
        }
        function nextCandidate() {
            if (!stillCurrent() || candidateIndex >= candidates.length) return;
            var candidateUrl = candidates[candidateIndex++];
            var fetchUrl = getJvhdPlayerUrl(candidateUrl);
            if (!fetchUrl) { nextCandidate(); return; }
            requestJvhdText(fetchUrl, 8000, function (error, response) {
                if (!stillCurrent()) return;
                var text = (!error && response && response.text) ? String(response.text) : "";
                if (!/#EXT-X-STREAM-INF/i.test(text)) { nextCandidate(); return; } // khong phai master -> thu ung vien khac
                var built = buildJvhdQualitiesFromVariants(parseJvhdHlsMasterVariants(text, response.url || fetchUrl));
                if (built.heights.length < 2) { nextCandidate(); return; } // master 1 variant -> khong co gi de chon
                jvhdPlaybackQualities = built.qualities;
                jvhdQualityMasterUrl = fetchUrl;
                jvhdQualityHlsLevels = null;
                var currentKey = String(jvhdCurrentQuality || "");
                if (!built.qualities[currentKey]) {
                    var tokenKey = String(jvhdHeightTokenFromText(originalUrl) || "");
                    jvhdCurrentQuality = built.qualities[tokenKey] ? tokenKey : "auto";
                }
                jvhdQualityRenderedKey = "";
                updateJvhdQualitySelector();
            });
        }
        nextCandidate();
    }

    // LIVE / hls.js: lay danh sach chat luong that tu levels cua manifest ma
    // hls.js da phan tich (height/bitrate that, sap xep cao xuong thap).
    function applyJvhdHlsManifestLevels(levels) {
        var list = levels || [];
        var seen = {};
        var picked = [];
        for (var i = 0; i < list.length; i++) {
            var level = list[i] || null;
            var height = 0;
            try { height = parseInt(level && level.height, 10) || 0; } catch (heightError) { height = 0; }
            var levelBitrate = 0;
            try { levelBitrate = Number(level && level.bitrate) || 0; } catch (bitrateError) { levelBitrate = 0; }
            if (!height) {
                var levelUrl = "";
                try { levelUrl = level && level.url ? String(level.url.join ? level.url.join("") : level.url) : ""; } catch (urlError) { levelUrl = ""; }
                height = jvhdHeightTokenFromText(levelUrl);
            }
            // Bien chi co am thanh (khong RESOLUTION, bitrate rat thap) khong phai
            // chat luong video -> bo qua, khong tao label gia.
            if (!height && levelBitrate > 0 && levelBitrate < 120000) continue;
            if (!height) height = jvhdEstimateHeightFromBitrate(levelBitrate);
            if (!height || height < 120 || height > 4320) continue;
            if (seen[height]) continue;
            seen[height] = true;
            picked.push({ height: height, index: i });
        }
        picked.sort(function (a, b) { return b.height - a.height; });
        if (picked.length < 2) {
            jvhdQualityHlsLevels = null;
            jvhdQualityRenderedKey = "";
            updateJvhdQualitySelector();
            return;
        }
        jvhdQualityHlsLevels = picked;
        var currentHeight = parseInt(jvhdCurrentQuality, 10);
        if (String(jvhdCurrentQuality) !== "auto" && (!currentHeight || !seen[currentHeight])) jvhdCurrentQuality = "auto";
        jvhdQualityRenderedKey = "";
        updateJvhdQualitySelector();
    }

    // LIVE / hls.js: chuyen that su sang variant tuong ung bang API cua hls.js
    // (khong reload manifest, khong mat live edge). -1 = Auto (ABR).
    function applyJvhdHlsQualityLevel(targetQuality) {
        var hls = jvhdHls;
        if (!hls || !jvhdQualityHlsLevels || !jvhdQualityHlsLevels.length) return false;
        var targetLevel = -1;
        if (String(targetQuality) !== "auto") {
            var wanted = parseInt(targetQuality, 10);
            if (!wanted) return false;
            for (var i = 0; i < jvhdQualityHlsLevels.length; i++) {
                if (jvhdQualityHlsLevels[i].height === wanted) { targetLevel = jvhdQualityHlsLevels[i].index; break; }
            }
            if (targetLevel < 0) return false;
        }
        try {
            hls.nextLevel = targetLevel;
        } catch (levelError) {
            try { hls.currentLevel = targetLevel; } catch (fallbackError) { return false; }
        }
        try {
            hls.once(window.Hls.Events.LEVEL_SWITCHED, function () {
                if (jvhdHls !== hls || !jvhdPlayerSession) return;
                updateMoviePlayerStatus("Äang phÃ¡t");
            });
        } catch (onceError) {}
        return true;
    }
    // ======== het khoi [BinTV QUALITY 2026-08] ========

    function ensureJvhdQualitySelector() {
        var selector = document.getElementById("bintv-jvhd-quality-selector");
        if (selector) { renderJvhdQualitySelectorOptions(); return selector; }
        var player = document.getElementById("bintv-movie-player");
        if (!player) return null;
        selector = document.createElement("div");
        selector.id = "bintv-jvhd-quality-selector";
        selector.className = "jvhd-quality-selector";
        selector.setAttribute("aria-hidden", "true");
        // [BinTV QUALITY 2026-08] Khong con hard-code 720/1080: cac option duoc
        // render dong theo chat luong that cua nguon (xem render...Options).
        selector.innerHTML =
            '<div class="jvhd-quality-title">Cháº¥t lÆ°á»£ng video</div>' +
            '<div class="jvhd-quality-options"></div>' +
            '<div id="bintv-jvhd-quality-help" class="jvhd-quality-help">â†‘ Chá»n cháº¥t lÆ°á»£ng</div>';
        player.appendChild(selector);
        renderJvhdQualitySelectorOptions();
        return selector;
    }

    // [BinTV QUALITY 2026-08] Render lai cac option (Auto + danh sach height cao
    // xuong thap) chi khi danh sach chat luong thay doi.
    function renderJvhdQualitySelectorOptions() {
        var selector = document.getElementById("bintv-jvhd-quality-selector");
        if (!selector) return;
        var container = selector.querySelector(".jvhd-quality-options");
        if (!container) return;
        var order = getJvhdQualityOrder();
        var renderKey = order.join("|");
        if (renderKey === jvhdQualityRenderedKey) return;
        jvhdQualityRenderedKey = renderKey;
        var html = "";
        for (var i = 0; i < order.length; i++) {
            var label = String(order[i]) === "auto" ? "Auto" : (parseInt(order[i], 10) + "p");
            html += '<div class="jvhd-quality-option" data-quality="' + order[i] + '">' + label + '</div>';
        }
        container.innerHTML = html;
        var options = container.querySelectorAll(".jvhd-quality-option");
        for (var j = 0; j < options.length; j++) {
            options[j].setAttribute("data-quality-index", String(j));
            options[j].addEventListener("click", function (event) {
                event.preventDefault();
                if (!canSelectJvhd1080Quality()) return;
                jvhdQualitySelectorIndex = parseInt(this.getAttribute("data-quality-index") || "0", 10) || 0;
                jvhdQualitySelectorOpen = true;
                switchJvhdPlaybackQuality(this.getAttribute("data-quality") || "auto");
            });
        }
        if (jvhdQualitySelectorIndex >= order.length) jvhdQualitySelectorIndex = Math.max(0, order.length - 1);
    }

    function updateJvhdQualitySelector() {
        var selector = ensureJvhdQualitySelector();
        if (!selector) return;
        var visible = canSelectJvhd1080Quality() && movieSeekTimelineVisible;
        selector.classList.toggle("show", visible);
        selector.classList.toggle("selecting", visible && jvhdQualitySelectorOpen);
        selector.setAttribute("aria-hidden", visible ? "false" : "true");
        var options = selector.querySelectorAll(".jvhd-quality-option");
        var currentKey = String(jvhdCurrentQuality || "auto");
        for (var i = 0; i < options.length; i++) {
            var quality = options[i].getAttribute("data-quality") || "auto";
            options[i].classList.toggle("active", quality === currentKey);
            options[i].classList.toggle("focus", jvhdQualitySelectorOpen && i === jvhdQualitySelectorIndex);
        }
        var help = document.getElementById("bintv-jvhd-quality-help");
        if (help) help.textContent = jvhdQualitySelectorOpen ? "â†/â†’: Chá»n Â· OK: XÃ¡c nháº­n Â· â†“/BACK: ÄÃ³ng" : "â†‘ Chá»n cháº¥t lÆ°á»£ng";
    }

    function hideJvhdQualitySelector() {
        jvhdQualitySelectorOpen = false;
        var selector = document.getElementById("bintv-jvhd-quality-selector");
        if (selector) {
            selector.classList.remove("show");
            selector.classList.remove("selecting");
            selector.setAttribute("aria-hidden", "true");
        }
    }

    function openJvhdQualitySelector() {
        if (!canSelectJvhd1080Quality() || !movieSeekTimelineVisible) return false;
        if (movieSeekTimelineHideTimer) { clearTimeout(movieSeekTimelineHideTimer); movieSeekTimelineHideTimer = null; }
        jvhdQualitySelectorOpen = true;
        // [BinTV QUALITY 2026-08] Con tro bat dau tai muc chat luong dang phat.
        var order = getJvhdQualityOrder();
        var currentIndex = order.indexOf(String(jvhdCurrentQuality || "auto"));
        jvhdQualitySelectorIndex = currentIndex >= 0 ? currentIndex : 0;
        updateJvhdQualitySelector();
        return true;
    }

    function closeJvhdQualitySelector(keepPrompt) {
        jvhdQualitySelectorOpen = false;
        if (keepPrompt && canSelectJvhd1080Quality() && movieSeekTimelineVisible) {
            updateJvhdQualitySelector();
            scheduleMovieSeekTimelineHide(4000);
        } else hideJvhdQualitySelector();
    }

    function handleJvhdQualitySelectorKey(left, right, up, down, ok) {
        if (!jvhdQualitySelectorOpen) return false;
        // [BinTV QUALITY 2026-08] Di chuyen giua TAT CA cac option (Auto, 2160p,
        // 1080p, 720p, 480p...) thay vi chi 2 vi tri 720/1080 nhu truoc.
        var order = getJvhdQualityOrder();
        if (!order.length) return false;
        if (left) jvhdQualitySelectorIndex = Math.max(0, jvhdQualitySelectorIndex - 1);
        else if (right) jvhdQualitySelectorIndex = Math.min(order.length - 1, jvhdQualitySelectorIndex + 1);
        else if (down) { closeJvhdQualitySelector(true); return true; }
        else if (ok) {
            switchJvhdPlaybackQuality(order[jvhdQualitySelectorIndex] || "auto");
            return true;
        }
        updateJvhdQualitySelector();
        return true;
    }

    function cleanupJvhdQualityResume() {
        jvhdQualitySwitchSerial++;
        if (jvhdQualitySwitchCleanup) try { jvhdQualitySwitchCleanup(); } catch (cleanupError) {}
        jvhdQualitySwitchCleanup = null;
        jvhdQualitySwitching = false;
    }

    function installJvhdQualityResume(video, resumeMilliseconds, serial) {
        if (!video) { jvhdQualitySwitching = false; return; }
        var targetSeconds = Math.max(0, Number(resumeMilliseconds) || 0) / 1000;
        var applied = false;
        var finished = false;
        var timers = [];
        function clearListeners() {
            try { video.removeEventListener("loadedmetadata", tryResume); } catch (e) {}
            try { video.removeEventListener("canplay", tryResume); } catch (e2) {}
            try { video.removeEventListener("seeked", finishResume); } catch (e3) {}
            try { video.removeEventListener("timeupdate", checkResume); } catch (e4) {}
            for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
            timers = [];
        }
        function finishResume() {
            if (finished || serial !== jvhdQualitySwitchSerial) return;
            finished = true;
            clearListeners();
            if (jvhdQualitySwitchCleanup === clearListeners) jvhdQualitySwitchCleanup = null;
            jvhdQualitySwitching = false;
            syncMoviePlaybackClock(Math.max(0, Number(resumeMilliseconds) || 0), true);
            updateMoviePlayerStatus("Äang phÃ¡t");
        }
        function tryResume() {
            if (finished || serial !== jvhdQualitySwitchSerial) return;
            if (targetSeconds <= 0.5) { finishResume(); return; }
            try {
                if (video.readyState > 0) {
                    video.currentTime = targetSeconds;
                    applied = true;
                }
            } catch (seekError) {}
        }
        function checkResume() {
            if (finished || serial !== jvhdQualitySwitchSerial) return;
            if (!applied) { tryResume(); return; }
            var current = Number(video.currentTime) || 0;
            if (Math.abs(current - targetSeconds) <= 3 || current >= targetSeconds) finishResume();
        }
        video.addEventListener("loadedmetadata", tryResume);
        video.addEventListener("canplay", tryResume);
        video.addEventListener("seeked", finishResume);
        video.addEventListener("timeupdate", checkResume);
        timers.push(setTimeout(tryResume, 0));
        timers.push(setTimeout(tryResume, 600));
        timers.push(setTimeout(function () { if (!finished) { tryResume(); if (applied) finishResume(); } }, 2500));
        jvhdQualitySwitchCleanup = clearListeners;
    }

    function switchJvhdPlaybackQuality(quality) {
        var targetQuality = String(quality || "auto");
        var entry = currentJvhdPlaybackEntry();
        if (!canSelectJvhd1080Quality() || !entry || entry.isAd) return;
        if (targetQuality !== "auto" && !jvhdPlaybackQualities[targetQuality] && !jvhdHlsHeightAvailable(targetQuality)) return;
        if (targetQuality === String(jvhdCurrentQuality)) { closeJvhdQualitySelector(true); return; }

        // [BinTV QUALITY 2026-08] LIVE / trinh phat hls.js: chuyen THAT SU sang
        // variant tuong ung tren cung manifest (hls.nextLevel) - khong restart,
        // khong mat vi tri phat/live edge.
        if (jvhdHls && jvhdQualityHlsLevels && jvhdQualityHlsLevels.length) {
            if (!applyJvhdHlsQualityLevel(targetQuality)) return;
            jvhdCurrentQuality = targetQuality;
            jvhdQualitySelectorOpen = false;
            updateJvhdQualitySelector();
            updateMoviePlayerStatus("Äang chuyá»ƒn sang " + jvhdQualityStatusLabel(targetQuality) + "â€¦");
            scheduleMovieSeekTimelineHide(4000);
            return;
        }

        // [BinTV QUALITY 2026-08] VIDEO HD / PRN HUB: chuyen sang URL variant
        // (hoac master neu chon Auto) tuong ung - player tai dung stream that
        // su va resume dung vi tri dang xem.
        var targetUrl = targetQuality === "auto" ? jvhdQualityMasterUrl : jvhdPlaybackQualities[targetQuality];
        if (!targetUrl) return;
        var bounds = getMovieSeekBounds();
        var resumeMilliseconds = bounds ? bounds.current : getMoviePlaybackClockMilliseconds();
        cleanupJvhdQualityResume();
        var serial = jvhdQualitySwitchSerial;
        jvhdCurrentQuality = targetQuality;
        entry.url = targetUrl;
        jvhdQualitySelectorOpen = false;
        hideJvhdQualitySelector();
        jvhdQualitySwitching = true;
        jvhdPlaybackTransitioning = true;
        if (moviePlayerOpen) stopMoviePlayback(true);
        jvhdPlaybackTransitioning = false;
        var title = (jvhdSelectedItem && jvhdSelectedItem.title) || "JVHD";
        startMoviePlayback(getJvhdPlayerUrl(targetUrl), title, { name: title, type: "movie", jvhd: true, sourceUrl: jvhdSelectedItem && jvhdSelectedItem.url });
        updateMoviePlayerStatus("Äang chuyá»ƒn sang " + jvhdQualityStatusLabel(targetQuality) + "â€¦");
        installJvhdQualityResume(document.getElementById("bintv-movie-html5-player"), resumeMilliseconds, serial);
    }

    function getJvhdPlayerUrl(url) {
        var original = String(url || "");
        if (!original) return "";
        // [BinTV QUALITY 2026-08] URL da la URL proxy (doc tu manifest da rewrite
        // boi MediaProxyServer) -> dung nguyen, khong bao proxy lan hai.
        if (/^http:\/\/127\.0\.0\.1:\d+\/jvhd-media\//i.test(original)) return original;
        // [BinTV FIX 2026-08] LIVE (stripchat): giá»¯ nguyÃªn URL master+pkey. Proxy
        // native cÃ³ thá»ƒ lÃ m máº¥t/sá»­a query pkey -> CDN tá»« chá»‘i vÃ  tráº£ vá» video
        // quáº£ng cÃ¡o; CDN cháº¥p nháº­n CORS * nÃªn phÃ¡t trá»±c tiáº¿p lÃ  an toÃ n.
        if (jvhdPlaybackUseDirectUrl) return original;
        try {
            if (window.AndroidBridge && typeof window.AndroidBridge.proxyMedia === "function") {
                var referer = (jvhdSelectedItem && jvhdSelectedItem.url) || (jvhdSources[jvhdActiveSource] && (jvhdSources[jvhdActiveSource].effectiveUrl || jvhdSources[jvhdActiveSource].url)) || "";
                var proxied = String(window.AndroidBridge.proxyMedia(original, referer) || "");
                if (isValidMovieTargetUrl(proxied)) return proxied;
            }
        } catch (proxyError) {}
        return original;
    }

    function playNextJvhdQueueEntry() {
        if (!jvhdPlayerSession || jvhdPlaybackTransitioning) return;
        jvhdPlaybackIndex++;
        var entry = currentJvhdPlaybackEntry();
        if (!entry) { closeJvhdPlayback(true, "ÄÃ£ phÃ¡t xong"); return; }
        jvhdPlaybackTransitioning = true;
        if (moviePlayerOpen) stopMoviePlayback(true);
        jvhdPlaybackTransitioning = false;
        var title = entry.isAd ? "Quáº£ng cÃ¡o" : ((jvhdSelectedItem && jvhdSelectedItem.title) || "JVHD");
        var playerUrl = getJvhdPlayerUrl(entry.url);
        startMoviePlayback(playerUrl, title, { name: title, type: "movie", jvhd: true, sourceUrl: jvhdSelectedItem && jvhdSelectedItem.url });
        // [BinTV QUALITY 2026-08] Video chinh: doc HLS master playlist that de
        // lap day du danh sach chat luong (240p...2160p + Auto neu co nhieu
        // variant). LIVE khong can probe - hls.js MANIFEST_PARSED da lo.
        if (!entry.isAd) refreshJvhdStreamQualitiesFromManifest(entry);
        if (entry.isAd) {
            var seconds = entry.maxDurationMs > 0 ? Math.max(1, Math.ceil(entry.maxDurationMs / 1000)) : 0;
            updateMoviePlayerStatus(seconds ? ("Quáº£ng cÃ¡o Â· tá»± chuyá»ƒn video chÃ­nh sau " + seconds + " giÃ¢y") : "Quáº£ng cÃ¡o");
        }
    }

    function handleJvhdPlaybackProgress(milliseconds) {
        var entry = currentJvhdPlaybackEntry();
        if (!jvhdPlayerSession || jvhdPlaybackTransitioning || !entry || !entry.isAd || !entry.maxDurationMs) return;
        if (milliseconds + 120 >= entry.maxDurationMs) {
            jvhdPlaybackTransitioning = true;
            setTimeout(function () {
                if (!jvhdPlayerSession) return;
                jvhdPlaybackTransitioning = false;
                playNextJvhdQueueEntry();
            }, 0);
        }
    }

    function handleJvhdPlaybackCompleted() {
        if (!jvhdPlayerSession || jvhdPlaybackTransitioning) return;
        var entry = currentJvhdPlaybackEntry();
        if (entry && entry.isAd) { playNextJvhdQueueEntry(); return; }
        // Livestream káº¿t thÃºc Ä‘á»™t ngá»™t (hoáº·c CDN chá»‰ tráº£ vá» pre-roll ngáº¯n):
        // thá»­ phÃ¡t láº¡i 1 láº§n vá»›i master má»›i rá»“i má»›i Ä‘Ã³ng.
        if (entry && entry.isLive && !entry.liveRetried) {
            entry.liveRetried = true;
            jvhdPlaybackTransitioning = true;
            setTimeout(function () {
                if (!jvhdPlayerSession) return;
                jvhdPlaybackTransitioning = false;
                jvhdPlaybackIndex--;
                playNextJvhdQueueEntry();
            }, 800);
            return;
        }
        closeJvhdPlayback(true, "ÄÃ£ phÃ¡t xong");
    }

    function playNextJvhdFallback() {
        if (!jvhdPlaybackFallbacks.length || !jvhdPlayerSession) return false;
        var fallback = jvhdPlaybackFallbacks.shift();
        var entry = currentJvhdPlaybackEntry();
        if (!fallback || !fallback.url || !entry || entry.isAd) return false;
        entry.url = fallback.url;
        jvhdPlaybackTransitioning = true;
        if (moviePlayerOpen) stopMoviePlayback(true);
        jvhdPlaybackTransitioning = false;
        var title = (jvhdSelectedItem && jvhdSelectedItem.title) || "JVHD";
        updateMoviePlayerStatus("Äang thá»­ nguá»“n phÃ¡t dá»± phÃ²ngâ€¦");
        startMoviePlayback(getJvhdPlayerUrl(entry.url), title, { name: title, type: "movie", jvhd: true, sourceUrl: jvhdSelectedItem && jvhdSelectedItem.url });
        return true;
    }

    function handleJvhdPlaybackFailure() {
        if (!jvhdPlayerSession || jvhdPlaybackTransitioning) return;
        var entry = currentJvhdPlaybackEntry();
        if (entry && entry.isAd) {
            showToast("Bá» qua quáº£ng cÃ¡o khÃ´ng phÃ¡t Ä‘Æ°á»£c");
            playNextJvhdQueueEntry();
            return;
        }
        if (playNextJvhdFallback()) return;
        closeJvhdPlayback(true, "KhÃ´ng thá»ƒ phÃ¡t video nÃ y trÃªn TV");
    }

    function restoreJvhdFocusAfterPlayer() {
        if (!jvhdScreenOpen) return;
        jvhdFocusArea = "grid";
        var content = document.querySelector("#bintv-jvhd-screen .jvhd-content");
        if (content) content.scrollTop = jvhdReturnScrollTop;
        updateJvhdFocus();
        setTimeout(function () {
            if (!jvhdScreenOpen || moviePlayerOpen) return;
            if (content) content.scrollTop = jvhdReturnScrollTop;
            updateJvhdFocus();
        }, 0);
    }

    function closeJvhdPlayback(restoreFocus, message) {
        var hadSession = jvhdPlayerSession;
        cleanupJvhdQualityResume();
        hideJvhdQualitySelector();
        jvhdPlayerSession = false;
        jvhdPlaybackTransitioning = false;
        jvhdPlaybackQueue = [];
        jvhdPlaybackUseDirectUrl = false;
        jvhdPlaybackFallbacks = [];
        jvhdPlaybackQualities = {};
        // [BinTV QUALITY 2026-08] Don dep trang thai phat hien chat luong.
        jvhdQualityMasterUrl = "";
        jvhdQualityHlsLevels = null;
        jvhdQualityRenderedKey = "";
        jvhdQualityProbeSerial++;
        jvhdCurrentQuality = "auto";
        jvhdPlaybackIndex = -1;
        if (moviePlayerOpen) stopMoviePlayback();
        if (restoreFocus && hadSession) restoreJvhdFocusAfterPlayer();
        if (message) showToast(message);
    }

    function ensureJvhdPinGate() {
        var gate = document.getElementById("bintv-jvhd-pin-gate");
        if (gate) return gate;
        gate = document.createElement("div");
        gate.id = "bintv-jvhd-pin-gate";
        gate.innerHTML =
            '<div class="jvhd-pin-backdrop"></div>' +
            '<div class="jvhd-pin-dialog" role="dialog" aria-modal="true" aria-labelledby="bintv-jvhd-pin-title">' +
                '<div class="jvhd-pin-logo">JVHD</div>' +
                '<div id="bintv-jvhd-pin-title" class="jvhd-pin-title">KhÃ³a tráº» em</div>' +
                '<div class="jvhd-pin-description">Nháº­p mÃ£ PIN gá»“m 4 sá»‘ Ä‘á»ƒ tiáº¿p tá»¥c</div>' +
                '<input id="bintv-jvhd-pin-input" class="jvhd-pin-input" type="password" inputmode="numeric" maxlength="4" readonly tabindex="-1" aria-label="MÃ£ PIN 4 sá»‘" placeholder="â€¢â€¢â€¢â€¢" />' +
                '<div id="bintv-jvhd-pin-status" class="jvhd-pin-status">DÃ¹ng phÃ­m Ä‘iá»u hÆ°á»›ng vÃ  OK Ä‘á»ƒ nháº­p mÃ£ PIN</div>' +
                '<div class="jvhd-pin-keypad">' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="1">1</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="2">2</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="3">3</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="4">4</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="5">5</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="6">6</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="7">7</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="8">8</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="9">9</button>' +
                    '<button type="button" class="jvhd-pin-key jvhd-pin-delete" data-pin-action="delete" aria-label="XÃ³a sá»‘ cuá»‘i">âŒ«</button>' +
                    '<button type="button" class="jvhd-pin-key" data-pin-value="0">0</button>' +
                    '<button type="button" class="jvhd-pin-key jvhd-pin-cancel" data-pin-action="cancel">Há»§y</button>' +
                '</div>' +
                /* [JVHD-VIP2 2026-09] Panel lá»—i /config: giá»¯ nguyÃªn cá»•ng PIN vÃ 
                   cho phÃ©p "Thá»­ láº¡i" thay vÃ¬ tá»± Ä‘Ã³ng á»©ng dá»¥ng khi mÃ¡y chá»§ chÆ°a
                   sáºµn sÃ ng (Render free cold-start). DÃ¹ng style ná»™i tuyáº¿n Ä‘á»ƒ
                   khÃ´ng pháº£i sá»­a style.css - file Ä‘Ã³ pháº£i giá»¯ nguyÃªn digest so
                   vá»›i APK gá»‘c. */
                '<div id="bintv-jvhd-pin-error" hidden style="margin-top:18px;text-align:center;">' +
                    '<div id="bintv-jvhd-pin-error-message" style="color:#ff9b9b;font-size:20px;line-height:1.45;margin-bottom:16px;white-space:pre-wrap;"></div>' +
                    '<div style="display:flex;gap:14px;justify-content:center;">' +
                        '<button type="button" class="jvhd-pin-error-button" data-pin-error-action="retry" style="padding:12px 30px;font-size:20px;border-radius:10px;border:2px solid #2f6bff;background:#2f6bff;color:#ffffff;">Thá»­ láº¡i</button>' +
                        '<button type="button" class="jvhd-pin-error-button" data-pin-error-action="cancel" style="padding:12px 30px;font-size:20px;border-radius:10px;border:2px solid #4a4a55;background:transparent;color:#cfcfd8;">Há»§y</button>' +
                    '</div>' +
                '</div>' +
                '<div class="jvhd-pin-help">â†/â†’/â†‘/â†“: Chá»n Â· OK: Nháº­p Â· BACK: Há»§y</div>' +
            '</div>';
        document.body.appendChild(gate);
        var buttons = gate.querySelectorAll(".jvhd-pin-key");
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].setAttribute("data-pin-index", String(i));
            buttons[i].addEventListener("click", function (event) {
                event.preventDefault();
                if (!jvhdPinOpen || jvhdPinAuthorized) return;
                jvhdPinFocusIndex = parseInt(this.getAttribute("data-pin-index") || "0", 10) || 0;
                activateJvhdPinControl(this);
            });
        }
        // [JVHD-VIP2 2026-09] NÃºt cá»§a panel lá»—i dÃ¹ng class riÃªng Ä‘á»ƒ khÃ´ng lá»t vÃ o
        // lÆ°á»›i phÃ­m sá»‘ 3 cá»™t á»Ÿ trÃªn (handleJvhdPinKey Ä‘áº¿m ".jvhd-pin-key").
        var errorButtons = gate.querySelectorAll(".jvhd-pin-error-button");
        for (var j = 0; j < errorButtons.length; j++) {
            errorButtons[j].addEventListener("click", function (event) {
                event.preventDefault();
                if (!jvhdPinOpen || !jvhdPinErrorOpen) return;
                activateJvhdPinErrorControl(this.getAttribute("data-pin-error-action") || "");
            });
        }
        return gate;
    }

    function updateJvhdPinGate() {
        var gate = document.getElementById("bintv-jvhd-pin-gate");
        if (!gate) return;
        gate.classList.toggle("busy", jvhdPinAuthorized);
        var input = document.getElementById("bintv-jvhd-pin-input");
        if (input) input.value = jvhdPinValue;
        var status = document.getElementById("bintv-jvhd-pin-status");
        // [JVHD-VIP2 2026-09] Khi panel lá»—i Ä‘ang má»Ÿ: áº©n bÃ n phÃ­m sá»‘ vÃ  khÃ´ng ghi
        // Ä‘Ã¨ dÃ²ng thÃ´ng bÃ¡o lá»—i.
        var keypad = gate.querySelector(".jvhd-pin-keypad");
        var errorPanel = document.getElementById("bintv-jvhd-pin-error");
        if (errorPanel) {
            if (jvhdPinErrorOpen) errorPanel.removeAttribute("hidden");
            else errorPanel.setAttribute("hidden", "");
        }
        if (keypad) keypad.style.display = jvhdPinErrorOpen ? "none" : "";
        if (status && !jvhdPinErrorOpen) {
            status.textContent = jvhdPinAuthorized ? "Äang má»Ÿ JVHDâ€¦" : "DÃ¹ng phÃ­m Ä‘iá»u hÆ°á»›ng vÃ  OK Ä‘á»ƒ nháº­p mÃ£ PIN";
        }
        var buttons = gate.querySelectorAll(".jvhd-pin-key");
        if (jvhdPinFocusIndex < 0) jvhdPinFocusIndex = 0;
        if (jvhdPinFocusIndex >= buttons.length) jvhdPinFocusIndex = buttons.length - 1;
        var keypadFocusable = jvhdPinOpen && !jvhdPinAuthorized && !jvhdPinErrorOpen;
        for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle("focus", keypadFocusable && i === jvhdPinFocusIndex);
        if (keypadFocusable && buttons[jvhdPinFocusIndex]) try { buttons[jvhdPinFocusIndex].focus(); } catch (focusError) {}
        if (jvhdPinOpen && jvhdPinErrorOpen) updateJvhdPinErrorFocus();
    }

    // [JVHD-VIP2 2026-09] Panel lá»—i /config. á»¨ng dá»¥ng KHÃ”NG tá»± Ä‘Ã³ng: nÃ³ giá»¯ cá»•ng
    // PIN trÃªn mÃ n hÃ¬nh, bÃ¡o lá»—i vÃ  chá» ngÆ°á»i dÃ¹ng báº¥m "Thá»­ láº¡i".
    function jvhdPinErrorButtons() {
        var gate = document.getElementById("bintv-jvhd-pin-gate");
        if (!gate) return [];
        var list = gate.querySelectorAll(".jvhd-pin-error-button");
        var out = [];
        for (var i = 0; i < list.length; i++) out.push(list[i]);
        return out;
    }

    function updateJvhdPinErrorFocus() {
        var buttons = jvhdPinErrorButtons();
        if (!buttons.length) return;
        if (jvhdPinErrorFocus < 0) jvhdPinErrorFocus = 0;
        if (jvhdPinErrorFocus >= buttons.length) jvhdPinErrorFocus = buttons.length - 1;
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].style.outline = (i === jvhdPinErrorFocus) ? "3px solid #ffffff" : "none";
            if (i === jvhdPinErrorFocus) try { buttons[i].focus(); } catch (focusError) {}
        }
    }

    function showJvhdPinConfigError(error) {
        jvhdPinErrorOpen = true;
        jvhdPinErrorFocus = 0;
        var box = document.getElementById("bintv-jvhd-pin-error-message");
        if (box) {
            var detail = String((error && error.message) || "");
            var headline = (detail === "KhÃ´ng cÃ³ nguá»“n JVHD")
                ? "MÃ¡y chá»§ khÃ´ng tráº£ vá» nguá»“n JVHD nÃ o."
                : getMovieRequestErrorMessage("KhÃ´ng táº£i Ä‘Æ°á»£c cáº¥u hÃ¬nh JVHD", error);
            box.textContent = headline + "\nMÃ¡y chá»§ cÃ³ thá»ƒ Ä‘ang khá»Ÿi Ä‘á»™ng. Báº¥m \"Thá»­ láº¡i\" Ä‘á»ƒ thá»­ tiáº¿p.";
        }
        updateJvhdPinGate();
    }

    function hideJvhdPinConfigError() {
        jvhdPinErrorOpen = false;
        jvhdPinErrorFocus = 0;
        // Cáº­p nháº­t luÃ´n thuá»™c tÃ­nh `hidden` á»Ÿ Ä‘Ã¢y (khÃ´ng chá» updateJvhdPinGate):
        // cancelJvhdPinGate() Ä‘Ã³ng cá»•ng PIN mÃ  khÃ´ng gá»i updateJvhdPinGate(),
        // náº¿u khÃ´ng panel sáº½ cÃ²n náº±m láº¡i tráº¡ng thÃ¡i chÆ°a áº©n trong DOM.
        var panel = document.getElementById("bintv-jvhd-pin-error");
        if (panel) panel.setAttribute("hidden", "");
    }

    function activateJvhdPinErrorControl(action) {
        if (!jvhdPinErrorOpen) return;
        if (action === "cancel") { cancelJvhdPinGate(false); return; }
        if (action === "retry") retryJvhdConfigLoad();
    }

    function retryJvhdConfigLoad() {
        // Gá»i láº¡i /config mÃ  KHÃ”NG báº¯t ngÆ°á»i dÃ¹ng nháº­p láº¡i mÃ£ PIN.
        hideJvhdPinConfigError();
        jvhdPinConfigError = null;
        jvhdPinConfigPending = false;
        jvhdPinSources = [];
        jvhdPinAuthorized = true;
        updateJvhdPinGate();
        finishJvhdPinAuthorization();
    }

    function closeJvhdPinGateView() {
        var gate = document.getElementById("bintv-jvhd-pin-gate");
        if (gate) { gate.classList.remove("show"); gate.classList.remove("busy"); }
    }

    function cancelJvhdPinGate(showMessage) {
        if (jvhdUserGateOpen) closeJvhdUserGate(false); // [BinTV USER-AUTH] dong man username theo cua PIN
        if (!jvhdPinOpen && !jvhdLaunchInProgress) return;
        jvhdPinAttemptToken++;
        jvhdPinOpen = false;
        jvhdPinAuthorized = false;
        jvhdPinConfigPending = false;
        jvhdPinSources = [];
        jvhdPinConfigError = null;
        hideJvhdPinConfigError(); // [JVHD-VIP2 2026-09] Ä‘Ã³ng luÃ´n panel lá»—i /config
        jvhdPinValue = "";
        jvhdLaunchInProgress = false;
        closeJvhdPinGateView();
        focusApp();
        if (showMessage) showToast(showMessage);
    }

    function finishJvhdPinAuthorization() {
        if (jvhdUserGateOpen) return; // [JVHD-VIP2] dang trong man username -> mo JVHD sau khi qua xac thuc
        if (!jvhdPinOpen || !jvhdPinAuthorized) return;
        if (!jvhdPinConfigPending && !jvhdPinSources.length && !jvhdPinConfigError) {
            // Authentication has passed: fetch TargetUrl.txt directly from GitLab.
            jvhdPinConfigPending = true;
            var configToken = ++jvhdPinAttemptToken;
            fetchJvhdTargetUrl(function (error, data) {
                if (configToken !== jvhdPinAttemptToken || !jvhdPinOpen) return;
                if (error) {
                    jvhdPinConfigPending = false;
                    jvhdPinConfigError = error;
                    finishJvhdPinAuthorization();
                    return;
                }
                jvhdPinSources = extractJvhdSources(data);
                jvhdPinConfigPending = false;
                if (!jvhdPinSources.length) jvhdPinConfigError = new Error("KhÃ´ng cÃ³ nguá»“n JVHD");
                finishJvhdPinAuthorization();
            });
            return;
        }
        if (jvhdPinConfigPending) return;
        if (jvhdPinConfigError || !jvhdPinSources.length) {
            // [JVHD-VIP2 2026-09] KhÃ´ng Ä‘Ã³ng cá»•ng PIN, khÃ´ng thoÃ¡t á»©ng dá»¥ng:
            // giá»¯ giao diá»‡n lá»—i trÃªn mÃ n hÃ¬nh vÃ  chá» ngÆ°á»i dÃ¹ng báº¥m "Thá»­ láº¡i".
            // (TrÆ°á»›c Ä‘Ã¢y nhÃ¡nh nÃ y gá»i cancelJvhdPinGate + showToast, khiáº¿n mÃ n
            // hÃ¬nh trá»‘ng trÆ¡n vÃ  ngÆ°á»i dÃ¹ng tÆ°á»Ÿng á»©ng dá»¥ng tá»± thoÃ¡t.)
            jvhdPinAuthorized = false;
            showJvhdPinConfigError(jvhdPinConfigError);
            return;
        }
        var sources = jvhdPinSources.slice(0);
        jvhdPinAttemptToken++;
        jvhdPinOpen = false;
        jvhdPinAuthorized = false;
        jvhdPinSources = [];
        jvhdPinConfigError = null;
        jvhdPinValue = "";
        jvhdLaunchInProgress = false;
        closeJvhdPinGateView();
        openJvhdScreen(sources);
    }

    function verifyJvhdPin() {
        if (!jvhdPinOpen || jvhdPinAuthorized || jvhdPinValue.length !== 4) return;
        if (jvhdPinValue !== JVHD_DEFAULT_PIN) {
            cancelJvhdPinGate(false);
            showToast("MÃ£ PIN khÃ´ng Ä‘Ãºng");
            // [JVHD-VIP2 2026-09] Báº£n Ä‘á»™c láº­p: sai PIN váº«n á»Ÿ láº¡i
            // cá»•ng PIN (khÃ´ng cÃ³ launcher Ä‘á»ƒ quay vá») -> má»Ÿ láº¡i sau cÃ¢u thÃ´ng bÃ¡o.
            if (JVHD_STANDALONE) setTimeout(launchBuiltinJvhd, 400);
            return;
        }
        jvhdPinAuthorized = true;
        updateJvhdPinGate();
        // PIN dung -> thu xac thuc thiet bi thong minh (da tung bind thanh cong).
        // Chi khi khong the chung minh moi hien man Username. Moi lan deu phai qua challenge that cua server.
        tryJvhdSilentAuth();
    }

    function appendJvhdPinDigit(digit) {
        if (!jvhdPinOpen || jvhdPinAuthorized || !/^[0-9]$/.test(String(digit || "")) || jvhdPinValue.length >= 4) return;
        jvhdPinValue += String(digit);
        updateJvhdPinGate();
        if (jvhdPinValue.length === 4) verifyJvhdPin();
    }

    function deleteJvhdPinDigit() {
        if (!jvhdPinOpen || jvhdPinAuthorized || !jvhdPinValue.length) return;
        jvhdPinValue = jvhdPinValue.substring(0, jvhdPinValue.length - 1);
        updateJvhdPinGate();
    }

    function activateJvhdPinControl(control) {
        if (!control || !jvhdPinOpen || jvhdPinAuthorized) return;
        var action = control.getAttribute("data-pin-action") || "";
        if (action === "cancel") { cancelJvhdPinGate(false); return; }
        if (action === "delete") { deleteJvhdPinDigit(); return; }
        appendJvhdPinDigit(control.getAttribute("data-pin-value") || "");
    }

    function getJvhdPinDigitFromEvent(event) {
        var key = String((event && event.key) || "");
        if (/^[0-9]$/.test(key)) return key;
        var code = Number((event && (event.keyCode || event.which || event.charCode)) || 0);
        if (code >= 48 && code <= 57) return String(code - 48);
        if (code >= 96 && code <= 105) return String(code - 96);
        return "";
    }

    function handleJvhdPinKey(left, right, up, down, ok, event) {
        if (!jvhdPinOpen) return false;
        // [JVHD-VIP2 2026-09] Khi panel lá»—i Ä‘ang má»Ÿ, Ä‘iá»u hÆ°á»›ng chá»‰ gá»“m 2 nÃºt
        // "Thá»­ láº¡i" / "Há»§y"; phÃ­m sá»‘ bá»‹ bá» qua Ä‘á»ƒ khÃ´ng Ä‘á»•i tráº¡ng thÃ¡i PIN.
        if (jvhdPinErrorOpen) {
            var errorButtons = jvhdPinErrorButtons();
            var count = errorButtons.length || 1;
            if (left || right) {
                jvhdPinErrorFocus = (jvhdPinErrorFocus + (left ? -1 : 1) + count) % count;
                updateJvhdPinErrorFocus();
                return true;
            }
            if (ok && !okKeyDown) {
                okKeyDown = true;
                suppressNextOkUp = true;
                var control = errorButtons[jvhdPinErrorFocus];
                if (control) activateJvhdPinErrorControl(control.getAttribute("data-pin-error-action") || "");
                return true;
            }
            return true;
        }
        var digit = getJvhdPinDigitFromEvent(event);
        if (digit) { appendJvhdPinDigit(digit); return true; }
        if (isKey(event || {}, 46, "Delete")) { deleteJvhdPinDigit(); return true; }
        var buttons = document.querySelectorAll("#bintv-jvhd-pin-gate .jvhd-pin-key");
        if (!buttons.length || jvhdPinAuthorized) return true;
        var column = jvhdPinFocusIndex % 3;
        if (left && column > 0) jvhdPinFocusIndex--;
        else if (right && column < 2) jvhdPinFocusIndex++;
        else if (up && jvhdPinFocusIndex >= 3) jvhdPinFocusIndex -= 3;
        else if (down && jvhdPinFocusIndex + 3 < buttons.length) jvhdPinFocusIndex += 3;
        else if (ok && !okKeyDown) {
            okKeyDown = true;
            suppressNextOkUp = true;
            activateJvhdPinControl(buttons[jvhdPinFocusIndex]);
            return true;
        }
        updateJvhdPinGate();
        return true;
    }

    function openJvhdPinGate() {
        jvhdLaunchInProgress = true;
        jvhdPinOpen = true;
        jvhdPinValue = "";
        jvhdPinFocusIndex = 0;
        jvhdPinAuthorized = false;
        // Config must be loaded only after the server authentication succeeds.
        // There is intentionally no local/default source list or legacy fallback.
        jvhdPinConfigPending = false;
        jvhdPinSources = [];
        jvhdPinConfigError = null;
        hideJvhdPinConfigError(); // [JVHD-VIP2 2026-09] má»Ÿ cá»•ng PIN luÃ´n á»Ÿ tráº¡ng thÃ¡i sáº¡ch
        var gate = ensureJvhdPinGate();
        gate.classList.add("show");
        updateJvhdPinGate();
    }

    // ===== [BinTV USER-AUTH 2026-08] Man Xac thuc Username (hien sau khi PIN dung) =====
    // Chi THEM man chan moi; khong doi UI/logic/duong dan nao khac cua JVHD.
    // Bao mat: khong console.log username/hash; SALT duoc tai tu Salt.txt va
    // ap dung trong jvhdUserNativeHash (SHA-256(lowercase(username) + SALT)).
    // JS chi nhan chuoi hash 64 ky tu hex; allowlist do JVHD Server kiem tra.
    function jvhdUserLs() {
        try { return window.localStorage || null; } catch (lsError) { return null; }
    }
    function jvhdUserReadNum(key) {
        var store = jvhdUserLs();
        if (!store) return 0;
        try { var value = parseFloat(store.getItem(key)); return isFinite(value) ? value : 0; } catch (e) { return 0; }
    }
    function jvhdUserWriteNum(key, value) {
        var store = jvhdUserLs();
        if (!store) return;
        try { store.setItem(key, String(value)); } catch (e) {}
    }
    function jvhdUserRemove(key) {
        var store = jvhdUserLs();
        if (!store) return;
        try { store.removeItem(key); } catch (e) {}
    }
    // [BinTV USER-AUTH DEV-BIND 2026-08] "Ghi nho thiet bi": chi luu HASH username
    // (gia tri khong phai bi mat â€” moi quyen truy cap van phai do server chap
    // nhan chu ky Keystore). Khong co boolean/flag local nao co the bypass.
    function jvhdUserReadHash() {
        var store = jvhdUserLs();
        if (!store) return "";
        try {
            var v = String(store.getItem("jvhdUserHash") || "");
            return /^[0-9a-f]{64}$/.test(v) ? v : "";
        } catch (e) { return ""; }
    }
    function jvhdUserSaveHash(h) {
        var store = jvhdUserLs();
        if (!store) return;
        try { store.setItem("jvhdUserHash", h); } catch (e) {}
    }
    function jvhdUserClearHash() {
        jvhdUserRemove("jvhdUserHash");
    }
    function jvhdUserLockRemaining() {
        var until = jvhdUserReadNum("jvhdUserLockUntil");
        if (!until) return 0;
        return Math.max(0, until - Date.now());
    }
    function jvhdUserLockFormat(ms) {
        var total = Math.ceil(ms / 1000);
        var mm = Math.floor(total / 60), ss = total % 60;
        return mm + ":" + (ss < 10 ? "0" : "") + ss;
    }
    function jvhdUserNativeHash(name) {
        try {
            // [JVHD-AUTH-FIX] Compute SHA-256(lowercase(username) + SALT) in JS.
            // `name` is already trimmed + lowercased by the caller; jvhdSalt is
            // loaded from Salt.txt. The opaque native hash (c0) is intentionally
            // NOT used here: it never applied the SALT, which is why every valid
            // username was rejected with "TÃªn ngÆ°á»i dÃ¹ng khÃ´ng Ä‘Ãºng". Fail-closed
            // if the salt has not loaded yet.
            if (!jvhdSalt) return null;
            var digest = jvhdSha256Hex(String(name) + String(jvhdSalt));
            if (typeof digest !== "string") return null;
            return /^[0-9a-f]{64}$/.test(digest) ? digest : null;
        } catch (e) { return null; }
    }
    function ensureJvhdUserGate() {
        var gate = document.getElementById("bintv-jvhd-user-gate");
        if (gate) return gate;
        gate = document.createElement("div");
        gate.id = "bintv-jvhd-user-gate";
        gate.innerHTML =
            '<div class="jvhd-user-backdrop"></div>' +
            '<div class="jvhd-user-dialog" role="dialog" aria-modal="true" aria-labelledby="bintv-jvhd-user-title">' +
                '<div class="jvhd-user-logo">JVHD</div>' +
                '<div id="bintv-jvhd-user-title" class="jvhd-user-title">XÃ¡c thá»±c ngÆ°á»i dÃ¹ng</div>' +
                '<div class="jvhd-user-description">Nháº­p tÃªn ngÆ°á»i dÃ¹ng Ä‘á»ƒ tiáº¿p tá»¥c vÃ o JVHD</div>' +
                '<input id="bintv-jvhd-user-input" class="jvhd-user-input" type="text" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="TÃªn ngÆ°á»i dÃ¹ng" aria-label="TÃªn ngÆ°á»i dÃ¹ng" />' +
                '<div id="bintv-jvhd-user-status" class="jvhd-user-status">Nháº­p tÃªn ngÆ°á»i dÃ¹ng rá»“i chá»n XÃ¡c nháº­n</div>' +
                '<div class="jvhd-user-actions">' +
                    '<button type="button" id="bintv-jvhd-user-confirm" class="jvhd-user-confirm">XÃ¡c nháº­n</button>' +
                '</div>' +
                '<div class="jvhd-user-help">OK: XÃ¡c nháº­n Â· DÃ¹ng bÃ n phÃ­m hoáº·c remote Ä‘á»ƒ nháº­p tÃªn</div>' +
            '</div>';
        document.body.appendChild(gate);
        var confirmButton = gate.querySelector("#bintv-jvhd-user-confirm");
        if (confirmButton) confirmButton.addEventListener("click", function (event) {
            event.preventDefault();
            submitJvhdUserGate();
        });
        var gateInput = gate.querySelector("#bintv-jvhd-user-input");
        if (gateInput) gateInput.addEventListener("keydown", function (event) {
            // Enter truc tiep trong o input (ke ca remote QWERTY) -> Xac nhan.
            if (event.keyCode === 13 || (event.key === "Enter")) {
                event.preventDefault();
                event.stopPropagation();
                submitJvhdUserGate();
            }
        });
        return gate;
    }
    function updateJvhdUserGate() {
        var gate = document.getElementById("bintv-jvhd-user-gate");
        if (!gate) return;
        var locked = jvhdUserLockRemaining() > 0;
        var status = document.getElementById("bintv-jvhd-user-status");
        var help = gate.querySelector(".jvhd-user-help");
        gate.classList.toggle("locked", locked);
        if (locked) {
            if (status) status.textContent = "Nháº­p sai " + JVHD_USER_FAIL_LIMIT + " láº§n liÃªn tiáº¿p. Thá»­ láº¡i sau " + jvhdUserLockFormat(jvhdUserLockRemaining());
            if (help) help.textContent = "MÃ n hÃ¬nh sáº½ má»Ÿ láº¡i khi háº¿t thá»i gian khÃ³a";
        } else if (help) {
            help.textContent = "OK: XÃ¡c nháº­n Â· DÃ¹ng bÃ n phÃ­m hoáº·c remote Ä‘á»ƒ nháº­p tÃªn";
        }
    }
    function startJvhdUserCountdown() {
        if (jvhdUserCountdownTimer) { updateJvhdUserGate(); return; }
        updateJvhdUserGate();
        jvhdUserCountdownTimer = setInterval(function () {
            if (jvhdUserLockRemaining() <= 0) {
                clearInterval(jvhdUserCountdownTimer);
                jvhdUserCountdownTimer = null;
                // Het khoa: cho thu lai, dat lai bo dem sai (da tra gia bang 3 phut cho).
                jvhdUserWriteNum("jvhdUserFails", 0);
                jvhdUserRemove("jvhdUserLockUntil");
                updateJvhdUserGate();
                var unlockStatus = document.getElementById("bintv-jvhd-user-status");
                if (unlockStatus) unlockStatus.textContent = "ÄÃ£ háº¿t thá»i gian khÃ³a, vui lÃ²ng thá»­ láº¡i";
                var input = document.getElementById("bintv-jvhd-user-input");
                if (input && jvhdUserGateOpen) try { input.focus(); } catch (focusError) {}
                return;
            }
            updateJvhdUserGate();
        }, 500);
    }
    function closeJvhdUserGate(passed) {
        jvhdUserGateOpen = false;
        jvhdUserChecking = false;
        if (jvhdUserCountdownTimer) { clearInterval(jvhdUserCountdownTimer); jvhdUserCountdownTimer = null; }
        var gate = document.getElementById("bintv-jvhd-user-gate");
        if (gate) { gate.classList.remove("show"); gate.classList.remove("busy"); gate.classList.remove("locked"); }
        focusApp();
        if (passed) finishJvhdPinAuthorization();
    }
    // [BinTV USER-AUTH DEV-BIND 2026-08] Lan mo sau: hash username da luu +
    // private key trong Keystore -> xin challenge tu server, ky, server verify.
    // Dung -> vao thang JVHD (khong hoi Username). Sai/mang loi/thu hoi ->
    // man Username (xac thuc/dang ky lai). KHONG bao gio chap nhan offline.
    function tryJvhdSilentAuth() {
        var stored = jvhdUserReadHash();
        var bridge = null;
        try { bridge = window.AndroidBridge || null; } catch (bridgeError) { bridge = null; }
        if (!stored || !bridge || typeof bridge.e0 !== "function" || typeof bridge.d0 !== "function") {
            openJvhdUserGate();
            return;
        }
        jvhdUserChecking = true;
        var pinStatus = document.getElementById("bintv-jvhd-pin-status");
        if (pinStatus) pinStatus.textContent = "Äang xÃ¡c thá»±c thiáº¿t bá»‹â€¦";
        var alive = function () { return jvhdPinOpen && jvhdPinAuthorized && !jvhdUserGateOpen; };
        function fallback() {
            jvhdUserChecking = false;
            if (!jvhdPinOpen) return;
            openJvhdUserGate();
        }
        jvhdUserAuthRequest("/auth/start", { h: stored }, function (r) {
            if (!alive()) { jvhdUserChecking = false; return; }
            if (r && r.status === "challenge") {
                var sig = bridge.e0(r.challenge);
                if (!sig) { jvhdUserClearHash(); fallback(); return; }
                jvhdUserAuthRequest("/auth/verify", { h: stored, sig: sig }, function (v) {
                    if (!alive()) { jvhdUserChecking = false; return; }
                    if (v && v.status === "ok") {
                        jvhdUserChecking = false;
                        finishJvhdPinAuthorization();
                        return;
                    }
                    // Server tu choi: binding bi thu hoi hoac thiet bi khac da
                    // chiem -> xoa hash cu, yeu cau xac thuc lai bang Username.
                    jvhdUserClearHash();
                    fallback();
                }, fallback);
            } else {
                // "bind" (binding da mat tren server) hoac "unknown" (hash khong
                // con nam trong danh sach) -> phai xac thuc lai bang Username.
                jvhdUserClearHash();
                fallback();
            }
        }, fallback);
    }

    function openJvhdUserGate() {
        jvhdUserGateOpen = true;
        jvhdUserChecking = false;
        // [JVHD-AUTH-FIX] Äáº£m báº£o SALT Ä‘Ã£ sáºµn sÃ ng trÆ°á»›c khi ngÆ°á»i dÃ¹ng gá»­i.
        if (!jvhdSalt) fetchJvhdSalt(function () {});
        var gate = ensureJvhdUserGate();
        gate.classList.add("show");
        updateJvhdUserGate();
        if (jvhdUserLockRemaining() > 0) startJvhdUserCountdown();
        else {
            var input = document.getElementById("bintv-jvhd-user-input");
            if (input) try { input.focus(); } catch (focusError) {}
        }
    }
    // [BinTV USER-AUTH DEV-BIND 2026-08] Helper giao thuc xac thuc voi server.
    // Single network entry point for the JVHD protocol. Render may cold-start;
    // retry only transient transport/5xx failures (never authentication errors).
    function jvhdUserAuthRequest(path, payload, success, failure, attempt) {
        attempt = attempt || 0;
        var xhr = new XMLHttpRequest();
        var finished = false;
        var timeoutMs = JVHD_AUTH_TIMEOUT;
        var timer = setTimeout(function () {
            if (finished) return;
            finished = true;
            try { xhr.abort(); } catch (abortError) {}
            if (attempt < 2) { setTimeout(function () { jvhdUserAuthRequest(path, payload, success, failure, attempt + 1); }, 350 * (attempt + 1)); }
            else failure({ kind: "network", message: "timeout" });
        }, timeoutMs + 500);
        function done(fn, arg) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            fn(arg);
        }
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            var status = xhr.status;
            if (status < 200 || status >= 300) {
                var transient = status === 408 || status === 429 || status >= 500;
                if (transient && attempt < 2) {
                    done(function () { setTimeout(function () { jvhdUserAuthRequest(path, payload, success, failure, attempt + 1); }, 350 * (attempt + 1)); }, null);
                } else done(failure, { kind: transient ? "network" : "server", status: status, message: "HTTP " + status });
                return;
            }
            var data = null;
            try { data = JSON.parse(xhr.responseText); } catch (parseError) { done(failure, { kind: "server", message: "invalid response" }); return; }
            done(success, data);
        };
        xhr.onerror = function () {
            if (attempt < 2) done(function () { setTimeout(function () { jvhdUserAuthRequest(path, payload, success, failure, attempt + 1); }, 350 * (attempt + 1)); }, null);
            else done(failure, { kind: "network", message: "network error" });
        };
        try {
            xhr.open("POST", JVHD_AUTH_API + path, true);
            xhr.setRequestHeader("Content-Type", "application/json");
            xhr.timeout = timeoutMs;
            xhr.send(JSON.stringify(payload));
        } catch (sendError) { done(failure, { kind: "network", message: String(sendError) }); }
    }
    function jvhdUserAuthFinishChecking() {
        jvhdUserChecking = false;
        var busyGate = document.getElementById("bintv-jvhd-user-gate");
        if (busyGate) busyGate.classList.remove("busy");
    }
    function jvhdUserAuthSuccess(digest) {
        jvhdUserAuthFinishChecking();
        if (!jvhdUserGateOpen) return;
        // Ghi nho thiet bi: luu hash username lan dau thanh cong (silent lan sau).
        if (digest && /^[0-9a-f]{64}$/.test(digest)) jvhdUserSaveHash(digest);
        jvhdUserWriteNum("jvhdUserFails", 0);
        jvhdUserRemove("jvhdUserLockUntil");
        closeJvhdUserGate(true);
    }
    function jvhdUserAuthFail(message) {
        // Sai that (sai username / sai device) -> tang bo dem, du 3 lan khoa 3 phut.
        jvhdUserAuthFinishChecking();
        if (!jvhdUserGateOpen) return;
        var fails = jvhdUserReadNum("jvhdUserFails") + 1;
        var failStatus = document.getElementById("bintv-jvhd-user-status");
        if (fails >= JVHD_USER_FAIL_LIMIT) {
            jvhdUserWriteNum("jvhdUserFails", JVHD_USER_FAIL_LIMIT);
            jvhdUserWriteNum("jvhdUserLockUntil", Date.now() + JVHD_USER_LOCK_MS);
            var lockedInput = document.getElementById("bintv-jvhd-user-input");
            if (lockedInput) lockedInput.value = "";
            startJvhdUserCountdown();
        } else {
            jvhdUserWriteNum("jvhdUserFails", fails);
            if (failStatus) failStatus.textContent = message + " (cÃ²n " + (JVHD_USER_FAIL_LIMIT - fails) + " láº§n)";
        }
    }
    function jvhdUserAuthSoftError(message) {
        // Loi phien/ket thuc nonce: KHONG tang bo dem sai (thu lai duoc).
        jvhdUserAuthFinishChecking();
        if (!jvhdUserGateOpen) return;
        var softStatus = document.getElementById("bintv-jvhd-user-status");
        if (softStatus) softStatus.textContent = message;
    }
    function jvhdUserAuthNetworkError() {
        // Mat mang/server khong tra loi: KHONG bao gio coi nhu thanh cong,
        // KHONG tang bo dem sai, KHONG bind moi.
        jvhdUserAuthFinishChecking();
        if (!jvhdUserGateOpen) return;
        var netStatus = document.getElementById("bintv-jvhd-user-status");
        if (netStatus) netStatus.textContent = "KhÃ´ng káº¿t ná»‘i Ä‘Æ°á»£c mÃ¡y chá»§ xÃ¡c thá»±c, thá»­ láº¡i";
    }
    function jvhdUserAuthHardError() {
        jvhdUserAuthFinishChecking();
        if (!jvhdUserGateOpen) return;
        var hardStatus = document.getElementById("bintv-jvhd-user-status");
        if (hardStatus) hardStatus.textContent = "Thiáº¿t bá»‹ khÃ´ng há»— trá»£ xÃ¡c thá»±c, khÃ´ng thá»ƒ tiáº¿p tá»¥c";
    }

    function submitJvhdUserGate() {
        if (!jvhdUserGateOpen || jvhdUserChecking) return;
        if (jvhdUserLockRemaining() > 0) { updateJvhdUserGate(); return; }
        var input = document.getElementById("bintv-jvhd-user-input");
        var status = document.getElementById("bintv-jvhd-user-status");
        var name = input ? String(input.value || "").trim().toLowerCase() : "";
        if (!name) {
            if (status) status.textContent = "Vui lÃ²ng nháº­p tÃªn ngÆ°á»i dÃ¹ng";
            return;
        }
        var digest = jvhdUserNativeHash(name);
        if (!digest) {
            if (!jvhdSalt) {
                // [JVHD-AUTH-FIX] SALT chÆ°a táº£i xong -> yÃªu cáº§u táº£i láº¡i vÃ  báº£o
                // ngÆ°á»i dÃ¹ng thá»­ láº¡i (khÃ´ng pháº£i lá»—i thiáº¿t bá»‹/thiáº¿u native).
                fetchJvhdSalt(function () {});
                if (status) status.textContent = "Äang táº£i cáº¥u hÃ¬nh xÃ¡c thá»±c, vui lÃ²ng thá»­ láº¡i";
            } else {
                // Fail-closed: khÃ´ng tÃ­nh Ä‘Æ°á»£c hash -> khÃ´ng cho qua.
                if (status) status.textContent = "Thiáº¿t bá»‹ khÃ´ng há»— trá»£ xÃ¡c thá»±c, khÃ´ng thá»ƒ tiáº¿p tá»¥c";
            }
            return;
        }
        var bridge = null;
        try { bridge = window.AndroidBridge || null; } catch (bridgeError) { bridge = null; }
        if (!bridge || typeof bridge.d0 !== "function" || typeof bridge.e0 !== "function") {
            // Fail-closed: thieu device-key bridge (lib/Keystore) -> khong the xac thuc.
            if (status) status.textContent = "Thiáº¿t bá»‹ khÃ´ng há»— trá»£ xÃ¡c thá»±c, khÃ´ng thá»ƒ tiáº¿p tá»¥c";
            return;
        }
        jvhdUserChecking = true;
        var gate = document.getElementById("bintv-jvhd-user-gate");
        if (gate) gate.classList.add("busy");
        if (status) status.textContent = "Äang kiá»ƒm traâ€¦";
        jvhdUserAuthRequest("/auth/start", { h: digest }, function (r) {
            if (!jvhdUserGateOpen) return;
            if (r && r.status === "bind") {
                // Username hop le + chua bind -> dang ky device nay (public key).
                var devicePub = bridge.d0();
                var bindSig = devicePub ? bridge.e0(r.nonce) : "";
                if (!devicePub || !bindSig) { jvhdUserAuthHardError(); return; }
                jvhdUserAuthRequest("/auth/bind", { h: digest, k: devicePub, nonce: r.nonce, sig: bindSig }, function (b) {
                    if (!jvhdUserGateOpen) return;
                    if (b && b.status === "ok") { jvhdUserAuthSuccess(digest); return; }
                    if (b && b.status === "denied") { jvhdUserAuthFail("TÃ i khoáº£n Ä‘Ã£ Ä‘Æ°á»£c gáº¯n vá»›i thiáº¿t bá»‹ khÃ¡c"); return; }
                    jvhdUserAuthSoftError("PhiÃªn xÃ¡c thá»±c háº¿t háº¡n, vui lÃ²ng thá»­ láº¡i");
                }, jvhdUserAuthNetworkError);
            } else if (r && r.status === "challenge") {
                // Da bind: chung minh dung device da dang ky bang chu ky (private
                // key khong roi Keystore, chi gui chu ky).
                var sig = bridge.e0(r.challenge);
                if (!sig) { jvhdUserAuthHardError(); return; }
                jvhdUserAuthRequest("/auth/verify", { h: digest, sig: sig }, function (v) {
                    if (!jvhdUserGateOpen) return;
                    if (v && v.status === "ok") { jvhdUserAuthSuccess(digest); return; }
                    if (v && v.status === "denied") { jvhdUserAuthFail("Thiáº¿t bá»‹ khÃ´ng khá»›p thiáº¿t bá»‹ Ä‘Ã£ Ä‘Äƒng kÃ½"); return; }
                    jvhdUserAuthSoftError("PhiÃªn xÃ¡c thá»±c háº¿t háº¡n, vui lÃ²ng thá»­ láº¡i");
                }, jvhdUserAuthNetworkError);
            } else {
                // unknown = username khong trong danh sach (hoac server khong xac
                // minh duoc) -> DENY + tang bo dem sai.
                jvhdUserAuthFail("TÃªn ngÆ°á»i dÃ¹ng khÃ´ng Ä‘Ãºng");
            }
        }, jvhdUserAuthNetworkError);
    }
    function handleJvhdUserGateKey(left, right, up, down, ok, event) {
        if (!jvhdUserGateOpen) return false;
        var input = document.getElementById("bintv-jvhd-user-input");
        var confirmButton = document.getElementById("bintv-jvhd-user-confirm");
        if (jvhdUserLockRemaining() > 0) { if (event) event.preventDefault(); return true; }
        if (ok) {
            if (event) event.preventDefault();
            submitJvhdUserGate();
            return true;
        }
        var fromInput = !!(event && event.target && event.target === input);
        if (fromInput) {
            if (up && confirmButton) { confirmButton.focus(); if (event) event.preventDefault(); }
            return true; // ky tu/Backspace/<- ->: giu mac dinh de go duoc chu vao input
        }
        if (down && input) input.focus();
        if (event) event.preventDefault();
        return true;
    }

    function openJvhdScreen(sources) {
        jvhdSources = sources || [];
        if (!jvhdSources.length) { showToast("KhÃ´ng cÃ³ nguá»“n JVHD"); return; }
        jvhdActiveSource = 0;
        jvhdGridIndex = 0;
        jvhdFocusArea = "sidebar";
        var screen = ensureJvhdScreen();
        buildJvhdSidebar();
        try { if (document.body) document.body.classList.add("bintv-jvhd-mode"); } catch (jvhdModeError) {}
        screen.classList.add("show");
        jvhdScreenOpen = true;
        renderJvhdGrid();
        updateJvhdFocus();
        selectJvhdSource(0);
    }

    function closeJvhdScreen() {
        if (jvhdPinOpen) cancelJvhdPinGate(false);
        stopJvhdLivePosterRefresh(); // [BinTV LIVE-PREVIEW 2026-08]
        jvhdLiveWarmSerial++;        // [BinTV LIVE-SPEED] há»§y warm-up ngáº§m khi Ä‘Ã³ng mÃ n hÃ¬nh
        try { if (document.body) document.body.classList.remove("bintv-jvhd-mode"); } catch (jvhdModeError) {}
        if (!jvhdScreenOpen && !document.getElementById("bintv-jvhd-screen")) return;
        cancelJvhdResolution(false);
        if (jvhdPlayerSession) closeJvhdPlayback(false);
        jvhdSourceLoadToken++;
        jvhdScreenOpen = false;
        var screen = document.getElementById("bintv-jvhd-screen");
        if (screen) screen.classList.remove("show");
        focusApp();
    }

    function launchBuiltinJvhd() {
        if (jvhdLaunchInProgress || jvhdPinOpen || jvhdScreenOpen) return;
        openJvhdPinGate();
    }

    // Äiá»u hÆ°á»›ng remote riÃªng cho JVHD. Header chá»‰ lÃ  logo nÃªn khÃ´ng nháº­n focus.
    function handleJvhdScreenKey(left, right, up, down, ok) {
        if (!jvhdScreenOpen) return false;
        if (jvhdResolveInProgress) return true;
        if (jvhdFocusArea === "sidebar") {
            if (up && jvhdActiveSource > 0) selectJvhdSource(jvhdActiveSource - 1);
            else if (down && jvhdActiveSource < jvhdSources.length - 1) selectJvhdSource(jvhdActiveSource + 1);
            else if (right && currentJvhdItems().length) { jvhdFocusArea = "grid"; jvhdGridIndex = Math.min(jvhdGridIndex, currentJvhdItems().length - 1); updateJvhdFocus(); }
            else if (ok && !okKeyDown) { okKeyDown = true; suppressNextOkUp = true; selectJvhdSource(jvhdActiveSource); }
            return true;
        }
        var cols = jvhdGridColumns();
        var total = currentJvhdItems().length;
        if (ok && total) {
            if (!okKeyDown) { okKeyDown = true; suppressNextOkUp = true; var item = currentJvhdItems()[jvhdGridIndex]; if (item) openJvhdItem(item); }
            return true;
        }
        if (up) {
            if (jvhdGridIndex - cols >= 0) jvhdGridIndex -= cols;
            else { jvhdFocusArea = "sidebar"; }
            updateJvhdFocus();
            return true;
        }
        if (down && jvhdGridIndex + cols < total) { jvhdGridIndex += cols; updateJvhdFocus(); return true; }
        if (left) {
            if (jvhdGridIndex % cols === 0) jvhdFocusArea = "sidebar";
            else if (jvhdGridIndex > 0) jvhdGridIndex--;
            updateJvhdFocus();
            return true;
        }
        if (right && jvhdGridIndex < total - 1) { jvhdGridIndex++; updateJvhdFocus(); return true; }
        return true;
    }

    function launchBuiltinMovie() {
        if (movieLaunchInProgress || movieBrowserOpen) return;
        movieLaunchInProgress = true;
        var cachedBootstrap = getMovieBootstrapCache();
        var openedFromCache = false;
        if (cachedBootstrap) {
            openedFromCache = true;
            showToast("Äang má»Ÿ Phim tá»« Cacheâ€¦");
            openMovieBrowser(cachedBootstrap.manifestUrl, cachedBootstrap.manifest);
        } else showToast("Äang táº£i cáº¥u hÃ¬nh Phimâ€¦");

        fetchMovieBootstrapShared(function (payload) {
            if (openedFromCache) {
                if (!movieBrowserOpen) return;
                if (payload.manifestUrl !== movieManifestUrl) {
                    closeMovieBrowser();
                    openMovieBrowser(payload.manifestUrl, payload.manifest);
                }
                return;
            }
            movieLaunchInProgress = false;
            openMovieBrowser(payload.manifestUrl, payload.manifest);
        }, function (error) {
            if (openedFromCache) {
                if (movieBrowserOpen) showToast("KhÃ´ng thá»ƒ cáº­p nháº­t nguá»“n, Ä‘ang dÃ¹ng Cache");
                return;
            }
            movieLaunchInProgress = false;
            var directMessage = String((error && error.message) || "");
            if (directMessage.indexOf("target_url") !== -1 || directMessage.indexOf("Manifest Phim") !== -1) showToast(directMessage);
            else showToast(getMovieRequestErrorMessage("KhÃ´ng thá»ƒ táº£i cáº¥u hÃ¬nh Phim", error));
        });
    }

    function launch() {
        if (isMovingApp || isMultiSelectMode || actionMenuOpen || exitModalOpen || jvhdPinOpen) return;
        var item = apps[index]; if (!item || !item.id) return;
        if (isBuiltinJvhdApp(item)) { launchBuiltinJvhd(); return; }
        if (isBuiltinMovieApp(item)) { launchBuiltinMovie(); return; }
        if (TEST_MODE) return;
        try { tizen.application.launch(item.id, function () { trackLaunchedApp(item.id); }, function () {}); } catch (e) {}
    }

    /* =====================================================
       REMOTE CONTROLLER
       ===================================================== */
    function isKey(e, code, name) {
        if (!e) return false;
        var eventCode = Number(e.keyCode || e.which || e.charCode || 0);
        if (eventCode === code) return true;
        var expected = String(name || "").toLowerCase();
        var shortExpected = expected.indexOf("arrow") === 0 ? expected.substring(5) : expected;
        var names = [e.key, e.code, e.keyIdentifier];
        for (var i = 0; i < names.length; i++) {
            var actual = String(names[i] || "").toLowerCase();
            if (actual === expected || actual === shortExpected) return true;
        }
        return false;
    }

    function isMovieVoiceRemoteEvent(e) {
        if (!e) return false;
        var keyCode = String(e.keyCode || e.which || e.charCode || "");
        if (keyCode && movieVoiceRemoteKeyCodes[keyCode]) return true;
        var names = [e.key, e.code, e.keyIdentifier, e.keyName];
        for (var i = 0; i < names.length; i++) if (/(voice|mic|search)/i.test(String(names[i] || ""))) return true;
        return false;
    }

    function startLongPressTimer() {
        if (okPressTimer || longPressTriggered) return;
        okPressTimer = setTimeout(function () {
            okPressTimer = null; longPressTriggered = true;
            if (!isMovingApp && !isMultiSelectMode && !actionMenuOpen) showActionMenu();
        }, 700);
    }

    function cancelLongPressTimer() { if (okPressTimer) { clearTimeout(okPressTimer); okPressTimer = null; } }

    window.addEventListener("keydown", function (e) {
        if (isMovieSearchKeyboardEditing()) return;
        // [BinTV USER-AUTH DEV-BIND 2026-08] Man Username: cac phim bien tap tren o
        // input phai duoc xu ly TRUOC nhanh Back/Exit cua app â€” truoc day Backspace
        // (keyCode 8) bi isRemoteBackEvent nuot nen khong xoa duoc ky tu.
        if (jvhdUserGateOpen && !jvhdUserChecking && jvhdUserLockRemaining() <= 0) {
            var userEditInput = document.getElementById("bintv-jvhd-user-input");
            if (userEditInput && e.target === userEditInput) {
                if (e.isComposing || e.keyCode === 229) return; // IME dang go tiep
                var userEditKey = e.key || "";
                var userEditCode = e.keyCode || 0;
                if (userEditKey === "Backspace" || userEditCode === 8 ||
                    userEditKey === "Delete" || userEditCode === 46 ||
                    userEditKey === "ArrowLeft" || userEditCode === 37 ||
                    userEditKey === "ArrowRight" || userEditCode === 39 ||
                    userEditKey === "Home" || userEditKey === "End" ||
                    userEditKey.length === 1) {
                    return; // de input xu ly mac dinh: xoa/chen/con tro/select
                }
                // BACK cua remote (khong phai Escape) khi con tro trong o input va
                // van con chu: xoa 1 ky tu theo thoi quen TV, KHONG thoat man hinh.
                if (isRemoteBackEvent(e) && userEditCode !== 27 && userEditInput.value.length) {
                    e.preventDefault();
                    try { userEditInput.focus(); } catch (userFocusError) {}
                    var userDeleted = false;
                    try { userDeleted = document.execCommand("delete"); } catch (userExecError) { userDeleted = false; }
                    if (!userDeleted) {
                        var userPos = userEditInput.selectionStart;
                        var userVal = userEditInput.value;
                        if (typeof userPos === "number" && userPos > 0 && userPos <= userVal.length) {
                            userEditInput.value = userVal.slice(0, userPos - 1) + userVal.slice(userEditInput.selectionEnd);
                            try { userEditInput.setSelectionRange(userPos - 1, userPos - 1); } catch (userSelError) {}
                        }
                    }
                    return;
                }
            }
        }
        if (isRemoteBackEvent(e) || isRemoteExitEvent(e)) { handleRemoteBackOrExit(e); return; }
        if (cleanupInProgress) { e.preventDefault(); return; }
        var left = isKey(e, 37, "ArrowLeft") || isKey(e, 412, "MediaRewind");
        var right = isKey(e, 39, "ArrowRight") || isKey(e, 417, "MediaFastForward");
        var up = isKey(e, 38, "ArrowUp"), down = isKey(e, 40, "ArrowDown");
        var ok = isKey(e, 13, "Enter") || (movieSearchOpen && isKey(e, 65376, "Done"));

        // [BinTV USER-AUTH 2026-08] Man username: tu xu ly phim, khong preventDefault
        // khi dang go chu vao o input de ban phim/remote van nhap duoc.
        if (jvhdUserGateOpen) { handleJvhdUserGateKey(left, right, up, down, ok, e); return; }

        if (jvhdPinOpen) { handleJvhdPinKey(left, right, up, down, ok, e); e.preventDefault(); return; }

        if (handleMovieInterfaceKey(left, right, up, down, ok, e)) { e.preventDefault(); return; }

        if (jvhdScreenOpen) { handleJvhdScreenKey(left, right, up, down, ok); e.preventDefault(); return; }

        if (exitModalOpen) {
            if (left || right) {
                var exitModal = document.getElementById("bintv-exit-modal");
                if (exitModal) {
                    var exitIndex = parseInt(exitModal.getAttribute("data-focus-index") || "0", 10);
                    var exitButtons = exitModal.querySelectorAll(".bintv-exit-button");
                    exitIndex += right ? 1 : -1;
                    if (exitIndex < 0) exitIndex = exitButtons.length - 1;
                    if (exitIndex >= exitButtons.length) exitIndex = 0;
                    exitModal.setAttribute("data-focus-index", String(exitIndex)); updateExitModalFocus();
                }
                e.preventDefault(); return;
            }
            if (up || down) { e.preventDefault(); return; }
            if (ok) {
                if (exitModalOkDown) { e.preventDefault(); return; }
                exitModalOkDown = true; suppressNextOkUp = true;
                var exitModalCurrent = document.getElementById("bintv-exit-modal");
                if (exitModalCurrent) {
                    var exitRows = exitModalCurrent.querySelectorAll(".bintv-exit-button");
                    var exitSelected = parseInt(exitModalCurrent.getAttribute("data-focus-index") || "0", 10);
                    if (exitRows[exitSelected]) exitRows[exitSelected].click();
                }
                e.preventDefault(); return;
            }
            e.preventDefault(); return;
        }

        if (actionMenuOpen) {
            if (up) { var menu = document.getElementById("bintv-app-menu"); var selected = parseInt(menu.getAttribute("data-menu-index")||"0",10)-1; menu.setAttribute("data-menu-index", String(selected)); updateMenuFocus(); e.preventDefault(); return; }
            if (down) { var m = document.getElementById("bintv-app-menu"); var sel = parseInt(m.getAttribute("data-menu-index")||"0",10)+1; m.setAttribute("data-menu-index", String(sel)); updateMenuFocus(); e.preventDefault(); return; }
            if (left || right) { e.preventDefault(); return; }
            if (ok) { if (okKeyDown) { e.preventDefault(); return; } okKeyDown = true; suppressNextOkUp = true; activateMenuItem(); e.preventDefault(); return; }
            if (e.key === "Escape" || (e.keyCode || e.which) === 10009) { closeActionMenu(); e.preventDefault(); return; }
            return;
        }

        if (isMultiSelectMode) {
            if (left && index > 0) { index--; focusApp(); e.preventDefault(); return; }
            if (right && index < apps.length - 1) { index++; focusApp(); e.preventDefault(); return; }
            if (up) { showMultiSelectMenu(); e.preventDefault(); return; }
            if (down) { e.preventDefault(); return; }
            if (ok) { if (okKeyDown) { e.preventDefault(); return; } okKeyDown = true; toggleSelectedCurrentApp(); updateMultiSelectBar(); e.preventDefault(); return; }
            return;
        }

        if (isMovingApp) {
            if (left && index > 0) {
                if (isBuiltinMovieApp(apps[index]) || isBuiltinMovieApp(apps[index - 1])) { showToast("Phim luÃ´n náº±m Ä‘áº§u danh sÃ¡ch Favorite"); e.preventDefault(); return; }
                var tApp = apps[index]; apps[index] = apps[index-1]; apps[index-1] = tApp;
                var tBtn = buttons[index]; buttons[index] = buttons[index-1]; buttons[index-1] = tBtn;
                appsContainer.insertBefore(buttons[index-1], buttons[index]); index--; focusApp(); e.preventDefault(); return;
            }
            if (right && index < apps.length - 1) {
                if (isBuiltinMovieApp(apps[index]) || isBuiltinMovieApp(apps[index + 1])) { showToast("Phim luÃ´n náº±m Ä‘áº§u danh sÃ¡ch Favorite"); e.preventDefault(); return; }
                var trApp = apps[index]; apps[index] = apps[index+1]; apps[index+1] = trApp;
                var trBtn = buttons[index]; buttons[index] = buttons[index+1]; buttons[index+1] = trBtn;
                appsContainer.insertBefore(buttons[index+1], buttons[index].nextSibling); index++; focusApp(); e.preventDefault(); return;
            }
            if (ok) { if (okKeyDown) { e.preventDefault(); return; } okKeyDown = true; dropMoveMode(); e.preventDefault(); return; }
            e.preventDefault(); return;
        }

        if (left) { cancelLongPressTimer(); if (index > 0) { index--; focusApp(); } e.preventDefault(); return; }
        if (right) { cancelLongPressTimer(); if (index < apps.length - 1) { index++; focusApp(); } e.preventDefault(); return; }
        if (up || down) { cancelLongPressTimer(); e.preventDefault(); return; }
        if (ok) { if (okKeyDown) { e.preventDefault(); return; } okKeyDown = true; longPressTriggered = false; startLongPressTimer(); e.preventDefault(); }
    }, true);

    window.addEventListener("keyup", function (e) {
        if (isMovieSearchKeyboardEditing()) return;
        if (handleMovieScrubKeyUp(e)) { e.preventDefault(); return; }
        if (cleanupInProgress) { e.preventDefault(); return; }
        if (!isKey(e, 13, "Enter")) return;
        cancelLongPressTimer();
        if (movieBrowserOpen || moviePlayerOpen || movieEpisodeOpen) { longPressTriggered = false; okKeyDown = false; e.preventDefault(); return; }
        if (suppressNextOkUp) { suppressNextOkUp = false; longPressTriggered = false; okKeyDown = false; exitModalOkDown = false; e.preventDefault(); return; }
        if (actionMenuOpen || isMovingApp || isMultiSelectMode) { longPressTriggered = false; okKeyDown = false; e.preventDefault(); return; }
        if (longPressTriggered) { longPressTriggered = false; okKeyDown = false; e.preventDefault(); return; }
        okKeyDown = false; launch(); e.preventDefault();
    }, true);

    window.addEventListener("tizenhwkey", function (e) {
        if (isMovieSearchKeyboardEditing()) return;
        var keyName = String((e && e.keyName) || "").toLowerCase();
        if (keyName === "back" || keyName === "exit") handleRemoteBackOrExit(e);
    }, true);

    document.addEventListener("visibilitychange", function () { if (document.hidden) clearSessionReferences(); else resumeSessionResources(); }, false);
    window.addEventListener("pagehide", function () { if (wallpaperTimer) { clearInterval(wallpaperTimer); wallpaperTimer = null; } if (movieBrowserOpen || moviePlayerOpen) closeMovieBrowser(); cancelLongPressTimer(); closeActionMenu(); closeJvhdScreen(); }, false);

    function updateDateTime() {
        var now = new Date();
        var dElement = document.getElementById("date"), cElement = document.getElementById("clock");
        if(dElement && cElement) {
            dElement.textContent = ["Chá»§ nháº­t", "Thá»© 2", "Thá»© 3", "Thá»© 4", "Thá»© 5", "Thá»© 6", "Thá»© 7"][now.getDay()] + ", " +
                (now.getDate()<10?"0":"")+now.getDate() + "/" + (now.getMonth()+1<10?"0":"")+(now.getMonth() + 1) + "/" + now.getFullYear();
            cElement.textContent = (now.getHours()<10?"0":"")+now.getHours() + ":" + (now.getMinutes()<10?"0":"")+now.getMinutes();
        }
    }

    function init() {
        registerRemoteExitKey();
        // [JVHD-AUTH-FIX] Táº£i SALT sá»›m (cáº§n cho bÄƒm username khi xÃ¡c thá»±c).
        fetchJvhdSalt(function () {});
        // [JVHD-VIP2 2026-09] Báº£n JVHD Ä‘á»™c láº­p: khá»Ÿi Ä‘á»™ng tháº³ng vÃ o
        // cá»•ng PIN, KHÃ”NG táº¡o wallpaper/Ä‘á»“ng há»“/thá»i tiáº¿t/danh sÃ¡ch app cá»§a
        // BinTV (khÃ´ng request máº¡ng nÃ o cho thá»i tiáº¿t, khÃ´ng timer ná»n) ->
        // á»©ng dá»¥ng nháº¹ vÃ  mÆ°á»£t hÆ¡n. Báº£n BinTV gá»‘c khÃ´ng set flag -> giá»¯ nguyÃªn
        // toÃ n bá»™ quÃ¡ trÃ¬nh khá»Ÿi Ä‘á»™ng nhÆ° cÅ©.
        if (JVHD_STANDALONE) { setTimeout(launchBuiltinJvhd, 0); return; }
        initBackgroundLayers(); startWallpaperRotation();
        ensureWeatherElement();
        updateDateTime(); dateTimeTimer = setInterval(updateDateTime, 1000);
        updateWeather(true); weatherTimer = setInterval(function () { updateWeather(true); }, WEATHER_CACHE_TTL);
        loadInstalledApps(function () { createApps(); focusApp(); scheduleMovieBackgroundPrefetch(); });
    }

    // [JVHD-VIP2 2026-09] Bá»c init() Ä‘á»ƒ (a) báº­t cá» __JVHD_READY__ khi khá»Ÿi
    // Ä‘á»™ng Ä‘Ã£ xong - window.onerror trong index.html dá»±a vÃ o cá» nÃ y Ä‘á»ƒ khÃ´ng biáº¿n
    // má»™t lá»—i váº·t sau khá»Ÿi Ä‘á»™ng thÃ nh mÃ n hÃ¬nh bÃ¡o lá»—i - vÃ  (b) nÃ©m láº¡i lá»—i khá»Ÿi
    // Ä‘á»™ng cho handler Ä‘Ã³ hiá»ƒn thá»‹ thay vÃ¬ Ä‘á»ƒ láº¡i má»™t mÃ n hÃ¬nh Ä‘en.
    window.addEventListener("DOMContentLoaded", function () {
        try {
            init();
            window.__JVHD_READY__ = true;
        } catch (startupError) {
            window.__JVHD_STARTUP_ERROR__ = String((startupError && startupError.message) || startupError);
            throw startupError;
        }
    });
})();