/*
 * AnimeTV v2.4.0 - Configuration, Clean JSON Providers, Themes & Key Codes (Strict ES5)
 * Target: Samsung Tizen 3.0 (Chromium 47) & Tizen 4.0+ (Chromium 56+)
 */

var WGT_CONFIG = {
  version: '2.6.0',
  debugPerf: false,
  hubBaseDefault: 'http://127.0.0.1:8787',

  providers: [
    {
      id: 'kkphim',
      name: 'KKPhim',
      baseUrl: 'https://phimapi.com',
      defaultImgHost: 'https://phimimg.com'
    },
    {
      id: 'ophim',
      name: 'OPhim',
      baseUrl: 'https://ophim1.com',
      defaultImgHost: 'https://img.ophim.live/uploads/movies'
    },
    {
      id: 'nguonc',
      name: 'NguonC',
      baseUrl: 'https://' + ['phim', 'nguonc', 'com'].join('.'),
      defaultImgHost: ''
    },
    {
      id: 'animevietsub',
      name: 'AnimeVietSub',
      baseUrl: 'http://127.0.0.1:8787',
      defaultImgHost: 'https://cdn.animevietsub.zone'
    }
  ],

  themes: [
    {
      id: 'netflix',
      name: 'Netflix \u0110\u1ecf',
      accent: '#e50914',
      bodyClass: 'theme-netflix'
    },
    {
      id: 'crunchyroll',
      name: 'Crunchyroll Cam',
      accent: '#f47521',
      bodyClass: 'theme-crunchyroll'
    }
  ],

  popularSearches: [
    'One Piece',
    'Frieren',
    'Naruto',
    'Conan',
    'Solo Leveling',
    'Jujutsu Kaisen',
    'Attack on Titan',
    'Code Geass'
  ],

  requestTimeoutMs: 9000,
  searchTimeoutMs: 6500,
  franchiseTimeoutMs: 4000,

  cacheTtl: {
    home: 300000,
    catalog: 300000,
    detail: 600000,
    search: 180000
  },

  limits: {
    historyMax: 24,
    myListMax: 80,
    recentSearchMax: 10,
    watchedMaxShows: 100,
    apiCacheMax: 48,
    franchiseCacheMax: 40,
    heroPreloadMax: 24
  },

  storageKeys: {
    provider: 'avswgt_v2_provider',
    hubBase: 'avs_hub_base',
    history: 'avswgt_v2_history',
    recentSearches: 'avswgt_v2_recent_searches',
    theme: 'avswgt_v2_theme',
    myList: 'avswgt_v2_mylist',
    watched: 'avswgt_v2_watched',
    franchiseSort: 'avswgt_v2_franchise_sort',
    prefs: 'avswgt_v2_prefs',
    sportsLeague: 'avswgt_v2_sports_league',
    sportsReminders: 'avswgt_v2_sports_reminders',
    sportsHighlights: 'avswgt_v2_sports_highlights',
    schemaVersion: 'avswgt_v2_schema'
  },

  keys: {
    LEFT: 37,
    UP: 38,
    RIGHT: 39,
    DOWN: 40,
    ENTER: 13,
    IME_DONE: 65376,
    IME_CANCEL: 65385,
    BACK_TIZEN: 10009,
    BACK_ESC: 27,
    BACK_BS: 8,
    PLAY_PAUSE: 10252,
    PLAY: 415,
    PAUSE: 19,
    STOP: 413,
    REWIND: 412,
    FAST_FORWARD: 417,
    RED: 403,
    GREEN: 404,
    YELLOW: 405,
    BLUE: 406,
    CH_UP: 427,
    CH_DOWN: 428
  },

  sports: {
    version: 2,
    brand: 'Siêu Thể Thao',
    railLabel: 'Thể Thao',
    refreshMs: 30000,
    detailPollMs: 30000,
    timeoutMs: 8000,
    reminderLeadMin: 15,
    defaultSport: 'all',
    maxLeagues: 30,
    streamFailCooldownMs: 15000,
    cacheTtl: {
      schedule: 120000,
      detail: 20000,
      staleMax: 1800000,
      highlights: 600000,
      vtvVod: 600000
    },
    sports: {
      football: 'Bóng đá',
      basketball: 'Bóng rổ',
      tennis: 'Tennis',
      volleyball: 'Bóng chuyền',
      fighting: 'Võ thuật',
      amfootball: 'Bóng bầu dục',
      hockey: 'Khúc côn cầu',
      other: 'Khác'
    },
    showcaseLeagues: [
      { id: 'epl', name: 'Ngoại hạng Anh', aliases: ['Ngoại hạng Anh', 'Premier League', 'ENG PR'], rawIds: ['97'] },
      { id: 'laliga', name: 'La Liga', aliases: ['La Liga', 'LaLiga', 'SPA D1'], rawIds: ['140'] },
      { id: 'serie-a', name: 'Serie A', aliases: ['Seria A', 'Serie A', 'ITA D1'] },
      { id: 'bundesliga', name: 'Bundesliga', aliases: ['Bundesliga', 'GER D1'] },
      { id: 'v-league', name: 'V-League', aliases: ['V-League', 'VIE D1'] },
      { id: 'uefa-conference-league', name: 'Europa Conference League', aliases: ['Europa Conference League', 'UEFA ECL'] },
      { id: 'nba', name: 'NBA', aliases: ['National Basketball Association', 'NBA'] },
      { id: 'cba', name: 'CBA', aliases: ['Chinese Basketball Association', 'CBA'] },
      { id: 'euroleague', name: 'EuroLeague', aliases: ['EuroLeague'] },
      { id: 'nfl', name: 'NFL', aliases: ['NFL'] },
      { id: 'nhl', name: 'NHL', aliases: ['NHL', 'NHL - Tour Du Đấu Đức'] }
    ],
    leagues: [
      { id: 'epl', name: 'Ngoại hạng Anh', aliases: ['Ngoại hạng Anh', 'Premier League', 'ENG PR'], rawIds: ['97'] },
      { id: 'laliga', name: 'La Liga', aliases: ['La Liga', 'LaLiga', 'SPA D1'], rawIds: ['140'] }
    ],
    sources: [
      { id: 'keovip', name: 'Keovip', baseUrl: 'https://live-api.keovip88.net' },
      { id: 'keovip', name: 'Keonhacai', baseUrl: 'https://live-api.keonhacaitp.one' }
    ],
    sourcesJsonp: {
      socolive: {
        id: 'socolive',
        name: 'Socolive',
        baseUrl: 'https://json.vnres.co',
        roomsPath: '/all_live_rooms.json',
        timeoutMs: 8000
      }
    },
    highlights: {
      scorebatUrl: 'https://www.scorebat.com/video-api/v3/',
      ttlMs: 600000,
      staleMaxMs: 86400000,
      timeoutMs: 8000,
      max: 50
    },
    vtvgoVodApi: 'https://api.vtvdigital.org/content/v21.0/vod/list-vod?nodeId=',
    vtvgoVodNodes: {
      laligaFull: '532641',
      laligaHighlights: '533519',
      ligue1Highlights: '532138'
    }
  },

  tizenKeyNames: [
    'MediaPlayPause',
    'MediaPlay',
    'MediaPause',
    'MediaStop',
    'MediaRewind',
    'MediaFastForward',
    'ColorF0Red',
    'ColorF1Green',
    'ColorF2Yellow',
    'ColorF3Blue',
    'ChannelUp',
    'ChannelDown'
  ]
};

WGT_CONFIG.trimHubBase = function (raw) {
  var s = String(raw === null || typeof raw === 'undefined' ? '' : raw)
    .replace(/^\s+|\s+$/g, '')
    .replace(/\/+$/, '');
  return s || WGT_CONFIG.hubBaseDefault;
};

WGT_CONFIG.getHubBase = function () {
  var saved = '';
  try {
    var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
    saved = localStorage.getItem(key) || '';
  } catch (e) {}
  return WGT_CONFIG.trimHubBase(saved);
};

WGT_CONFIG.syncHubBaseToProviders = function (baseUrl) {
  var base = WGT_CONFIG.trimHubBase(baseUrl);
  for (var i = 0; i < WGT_CONFIG.providers.length; i++) {
    if (WGT_CONFIG.providers[i] && WGT_CONFIG.providers[i].id === 'animevietsub') {
      WGT_CONFIG.providers[i].baseUrl = base;
    }
  }
  return base;
};

WGT_CONFIG.setHubBase = function (raw) {
  var base = WGT_CONFIG.trimHubBase(raw);
  try {
    var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
    localStorage.setItem(key, base);
  } catch (e) {}
  WGT_CONFIG.syncHubBaseToProviders(base);
  return base;
};

WGT_CONFIG.syncHubBaseToProviders(WGT_CONFIG.getHubBase());
