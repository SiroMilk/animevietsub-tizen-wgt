/*
 * AnimeTV v2.4.0 - Configuration, Clean JSON Providers, Themes & Key Codes (Strict ES5)
 * Target: Samsung Tizen 3.0 (Chromium 47) & Tizen 4.0+ (Chromium 56+)
 */

var WGT_CONFIG = {
  version: '2.4.0',
  debugPerf: false,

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
    history: 'avswgt_v2_history',
    recentSearches: 'avswgt_v2_recent_searches',
    theme: 'avswgt_v2_theme',
    myList: 'avswgt_v2_mylist',
    watched: 'avswgt_v2_watched',
    franchiseSort: 'avswgt_v2_franchise_sort',
    prefs: 'avswgt_v2_prefs',
    sportsLeague: 'avswgt_v2_sports_league',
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
    brand: 'Siêu Thể Thao',
    railLabel: 'Thể Thao',
    refreshMs: 30000,
    timeoutMs: 8000,
    cacheTtl: {
      schedule: 120000,
      detail: 20000,
      staleMax: 1800000
    },
    leagues: [
      { id: 'epl', name: 'Ngoại hạng Anh', aliases: ['Ngoại hạng Anh', 'Premier League', 'ENG PR'], rawIds: ['97'] },
      { id: 'laliga', name: 'La Liga', aliases: ['La Liga', 'LaLiga', 'SPA D1'], rawIds: ['140'] }
    ],
    sources: [
      { id: 'keovip', name: 'Keovip', baseUrl: 'https://live-api.keovip88.net' },
      { id: 'keovip', name: 'Keonhacai', baseUrl: 'https://live-api.keonhacaitp.one' }
    ]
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
