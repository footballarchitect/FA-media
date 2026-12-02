// ===============================================================
//  FA media – POSTAVKE (ovo je jedina datoteka koju mijenjaš)
// ===============================================================
window.FA_CONFIG = {

  // 1) Zamijeni ovaj blok svojim podacima iz Firebasea:
  //    Project settings → Your apps → (Web app) → SDK setup and configuration → Config
  firebase: {
    apiKey: "AIzaSyARZ-nCca8vsfEmVahul2TkbjWWHfmXa1Q",
    authDomain: "football-architect-media.firebaseapp.com",
    projectId: "football-architect-media",
    storageBucket: "football-architect-media.firebasestorage.app",
    messagingSenderId: "1013487960905",
    appId: "1:1013487960905:web:71132a3f6520b806715098"
  },

  // 2) Tvoj e-mail. Samo taj račun može dodavati suradnike (gumb "Tim").
  adminEmail: "franevojkovic88@gmail.com",

  // 3) Upload videa i slika u aplikaciju (Firebase Storage, Blaze plan).
  storage: true,

  // Ukupno najviše GB za videe i slike. Kad se napuni, upload se zaustavi,
  // da trošak ostane ispod 5 € mjesečno. (Isti broj stoji i u storage.rules.)
  storageLimitGB: 20,

  // 4) Najveća veličina jedne datoteke u MB.
  maxMB: 100
};
