// =========================================================================
// 0. BIRTHDAY FORM (LOCKED ONCE SUBMITTED) & REAL-TIME AGE-UP CHECKER bro can it check the damn script already
// =========================================================================
const birthFormLayer = document.getElementById('birth-form-layer');
const bdayMonthSelect = document.getElementById('bday-month');
const bdayDaySelect = document.getElementById('bday-day');
const submitBdayBtn = document.getElementById('submit-bday-btn');

const BDAY_LOCK_KEY = 'capitalismis_locked_bday_v1';

// Inject red underlined warning right onto the form card
const formSubEl = birthFormLayer.querySelector('.form-sub');
if (formSubEl && !document.getElementById('bday-lock-warning')) {
    const warn = document.createElement('div');
    warn.id = 'bday-lock-warning';
    warn.style.cssText = 'color:#ff4d4d; text-decoration:underline; font-weight:bold; margin-top:8px; letter-spacing:0.5px;';
    warn.textContent = 'THIS CANNOT BE CHANGED.';
    formSubEl.appendChild(warn);
}

// Populate birth day dropdown reliably (1..31)
bdayDaySelect.innerHTML = '';
for (let d = 1; d <= 31; d++) {
    const opt = document.createElement('option');
    opt.value = String(d);
    opt.textContent = String(d);
    if (d === 27) opt.selected = true;
    bdayDaySelect.appendChild(opt);
}

let userBirthMonth = 12;
let userBirthDay = 27;
let kienBaseAge = 15;
let birthdayCelebratedThisSession = false;

function loadLockedBirthday() {
    try {
        const raw = localStorage.getItem(BDAY_LOCK_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.month && parsed.day) {
            userBirthMonth = parseInt(parsed.month, 10);
            userBirthDay = parseInt(parsed.day, 10);
            return true;
        }
    } catch (e) {}
    return false;
}

function checkKienAge() {
    const now = new Date();
    const isTodayBirthday = (now.getMonth() + 1 === userBirthMonth) && (now.getDate() === userBirthDay);
    const currentAge = isTodayBirthday ? kienBaseAge + 1 : kienBaseAge;

    const ageEl = document.getElementById('hud-age');
    const badgeEl = document.getElementById('hud-bday-badge');
    if (ageEl) ageEl.textContent = currentAge;
    if (badgeEl) badgeEl.textContent = isTodayBirthday ? '[BIRTHDAY! +1 AGE]' : '';

    if (isTodayBirthday && !birthdayCelebratedThisSession && typeof gameActive !== 'undefined' && gameActive) {
        birthdayCelebratedThisSession = true;
        showToast(`HAPPY BIRTHDAY! Kien aged up to ${currentAge}!`);
    }
}

setInterval(checkKienAge, 15000);

submitBdayBtn.addEventListener('click', (e) => {
    e.preventDefault();
    const m = parseInt(bdayMonthSelect.value, 10) || 12;
    const d = parseInt(bdayDaySelect.value, 10) || 27;
    userBirthMonth = m;
    userBirthDay = d;
    try {
        localStorage.setItem(BDAY_LOCK_KEY, JSON.stringify({ month: m, day: d }));
    } catch (err) {}
    bdayMonthSelect.disabled = true;
    bdayDaySelect.disabled = true;
    birthFormLayer.style.display = 'none';
    checkKienAge();
    startCutscene();
});

// =========================================================================
// 1. SOUNDS FOLDER AUDIO SYSTEM (.mp3, .wav, .ogg, .flac, .m4a)
// =========================================================================
const AudioSystem = {
    tracks: {},
    sfx: {},
    currentEnv: null,
    walkingActive: false,

    createMultiFormatAudio(baseName, loop) {
        const exts = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
        const aud = new Audio();
        aud.loop = loop;
        let idx = 0;
        const tryNext = () => {
            if (idx >= exts.length) return;
            aud.src = `SOUNDS/${baseName}.${exts[idx++]}`;
        };
        aud.addEventListener('error', tryNext);
        tryNext();
        return aud;
    },

    init() {
        const music = { intro: ['INTRO', false], menu: ['MAINMENU', true], outside: ['OUTSIDE', true], inside: ['INSIDE', true], walking: ['WALKING', true] };
        const effects = { digging: 'DIGGING', digTrash: 'DIGGINGTRASHPILE', money: 'MONEY', sleep: 'SLEEP', rare: 'RARE' };
        Object.entries(music).forEach(([k, [b, l]]) => { this.tracks[k] = this.createMultiFormatAudio(b, l); });
        Object.entries(effects).forEach(([k, b]) => { this.sfx[k] = this.createMultiFormatAudio(b, false); });
    },

    playTrack(key) {
        Object.entries(this.tracks).forEach(([k, a]) => { if (k !== key && k !== 'walking' && a) a.pause(); });
        const t = this.tracks[key];
        if (t && t.src) {
            if (key === 'intro' || key === 'menu') t.currentTime = 0;
            t.play().catch(() => {});
        }
    },

    playSFX(key) {
        const s = this.sfx[key];
        if (s && s.src) { s.currentTime = 0; s.play().catch(() => {}); }
    },

    setWalking(moving) {
        const w = this.tracks.walking;
        if (!w || !w.src) return;
        if (moving && !this.walkingActive) { this.walkingActive = true; w.play().catch(() => {}); }
        else if (!moving && this.walkingActive) { this.walkingActive = false; w.pause(); }
    },

    syncEnvironment(inside) {
        const env = inside ? 'inside' : 'outside';
        if (this.currentEnv === env) return;
        this.currentEnv = env;
        this.playTrack(env);
    },

    stopAll() {
        this.currentEnv = null;
        this.walkingActive = false;
        Object.values(this.tracks).forEach(a => { if (a) a.pause(); });
    }
};
AudioSystem.init();

// =========================================================================
// 2. CUTSCENE & MAIN MENU LOGIC
// =========================================================================
const cutsceneLayer = document.getElementById('cutscene-layer');
const menuLayer = document.getElementById('menu-layer');
const gameLayer = document.getElementById('game-layer');
const visualFrame = document.getElementById('visual-frame');
const sceneCanvas = document.getElementById('scene-canvas');
const sCtx = sceneCanvas.getContext('2d');
const captionBox = document.getElementById('caption-box');
const skipBtn = document.getElementById('skip-btn');
const replayBtn = document.getElementById('replay-btn');
const toast = document.getElementById('status-toast');
const btnOffline = document.getElementById('btn-offline');
const btnContinue = document.getElementById('btn-continue');
const btnMobileUI = document.getElementById('ui-mobile');
const btnPcUI = document.getElementById('ui-pc');

let selectedUIMode = 'PC UI';
let currentScene = 0;
let sceneTimer = null;
let sceneAnimId = null;
let cutsceneActive = false;
const SAVE_STORAGE_KEY = 'capitalismis_save_v1';

function refreshContinueButton() {
    btnContinue.style.display = localStorage.getItem(SAVE_STORAGE_KEY) ? 'block' : 'none';
}

const scenes = [
    { text: "The world was consumed by capitalism..", duration: 3600, hasImage: true, shake: false },
    { text: "Then, One day, it all fell..", duration: 3600, hasImage: true, shake: false },
    { text: "And so, most of the rich people were set to be in the slums.", duration: 4000, hasImage: true, shake: false },
    { text: "Vision down here is reduced to pure gray fog, and those who could afford it and keep it up, built higher.", duration: 4800, hasImage: true, shake: false },
    { text: "Atleast, that's what I was told..", duration: 1200, hasImage: false, shake: true }
];

const particles = Array.from({ length: 40 }, () => ({
    x: 170 + (Math.random() - 0.5) * 90, y: 230 + Math.random() * 40,
    vx: (Math.random() - 0.5) * 1.5, vy: -1.5 - Math.random() * 2.5, size: 6 + Math.random() * 12, life: Math.random()
}));

function drawSpinningDollar(time, onFire) {
    const w = sceneCanvas.width, h = sceneCanvas.height;
    sCtx.fillStyle = onFire ? '#160909' : '#0d110e';
    sCtx.fillRect(0, 0, w, h);
    const angle = (time * 0.0025) % (Math.PI * 2);
    const scaleX = Math.cos(angle);
    sCtx.save();
    sCtx.translate(w / 2, h / 2 + (onFire ? 15 : 0));
    sCtx.rotate(onFire ? 0.25 : 0);
    for (let i = 10; i >= 0; i--) {
        sCtx.save();
        sCtx.translate((i - 5) * 2.2 * Math.sin(angle), i * 0.8);
        sCtx.scale(Math.max(0.12, Math.abs(scaleX)), 1);
        sCtx.font = 'bold 175px "Courier New", monospace';
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';
        sCtx.fillStyle = i === 0 ? (onFire ? '#ff6a00' : '#43c962') : (onFire ? '#5c1900' : '#184d25');
        sCtx.fillText('$', 0, 0);
        if (i === 0) { sCtx.strokeStyle = onFire ? '#ffd000' : '#a8ffbc'; sCtx.lineWidth = 3; sCtx.strokeText('$', 0, 0); }
        sCtx.restore();
    }
    sCtx.restore();
    if (onFire) {
        particles.forEach(p => {
            p.x += p.vx + Math.sin(time * 0.01 + p.y) * 0.6; p.y += p.vy; p.life -= 0.022;
            if (p.life <= 0) { p.x = w / 2 + (Math.random() - 0.5) * 110; p.y = h / 2 + 75; p.life = 1; }
            sCtx.fillStyle = p.life > 0.5 ? `rgba(255,190,20,${p.life})` : `rgba(220,40,10,${p.life})`;
            sCtx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size * p.life, p.size * p.life);
        });
    }
}

function drawSlumTrashScene(time) {
    const w = sceneCanvas.width, h = sceneCanvas.height;
    sCtx.fillStyle = '#121212'; sCtx.fillRect(0, 0, w, h);
    sCtx.strokeStyle = '#242424'; sCtx.lineWidth = 2; sCtx.beginPath(); sCtx.moveTo(0, 255); sCtx.lineTo(w, 255); sCtx.stroke();
    sCtx.fillStyle = '#242a25'; sCtx.strokeStyle = '#4e544f'; sCtx.lineWidth = 3;
    sCtx.fillRect(85, 130, 170, 125); sCtx.strokeRect(85, 130, 170, 125);
    sCtx.fillStyle = '#3a372e'; sCtx.beginPath(); sCtx.arc(130, 128, 22, Math.PI, 0); sCtx.arc(215, 128, 26, Math.PI, 0); sCtx.fill();
    const digY = Math.sin(time * 0.008) * 6, sh = Math.cos(time * 0.008) * 3;
    sCtx.fillStyle = '#1b1b1b'; sCtx.strokeStyle = '#7a7a7a'; sCtx.lineWidth = 2.5;
    sCtx.fillRect(148, 218, 16, 68); sCtx.strokeRect(148, 218, 16, 68);
    sCtx.fillRect(174, 218, 16, 68); sCtx.strokeRect(174, 218, 16, 68);
    sCtx.fillStyle = '#262626'; sCtx.strokeStyle = '#9e9e9e';
    sCtx.beginPath(); sCtx.moveTo(142, 152 + sh); sCtx.lineTo(196, 152 - sh); sCtx.lineTo(191, 222); sCtx.lineTo(147, 222); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
    sCtx.strokeStyle = '#9e9e9e'; sCtx.lineWidth = 7; sCtx.lineCap = 'round';
    sCtx.beginPath(); sCtx.moveTo(144, 158 + sh); sCtx.lineTo(138, 128 + digY); sCtx.stroke();
    sCtx.beginPath(); sCtx.moveTo(194, 158 - sh); sCtx.lineTo(202, 126 - digY); sCtx.stroke();
    sCtx.fillStyle = '#1e1e1e'; sCtx.strokeStyle = '#b0b0b0'; sCtx.lineWidth = 2.5;
    sCtx.beginPath(); sCtx.arc(169, 136 + digY * 0.4, 15, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();
}

function drawSplitSkyscraperFog(time) {
    const w = sceneCanvas.width, h = sceneCanvas.height, half = w / 2;
    sCtx.save(); sCtx.beginPath(); sCtx.rect(0, 0, half, h); sCtx.clip();
    const grad = sCtx.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, '#1e2631'); grad.addColorStop(1, '#0b0d10');
    sCtx.fillStyle = grad; sCtx.fillRect(0, 0, half, h);
    sCtx.fillStyle = '#15191f'; sCtx.strokeStyle = '#6c7a89'; sCtx.lineWidth = 2;
    sCtx.fillRect(42, 45, 86, 295); sCtx.strokeRect(42, 45, 86, 295);
    for (let r = 60; r < 320; r += 18) for (let c = 52; c < 118; c += 16) {
        sCtx.fillStyle = ((r * 7 + c * 13) % 5) !== 0 ? '#f5d76e' : '#222831';
        sCtx.fillRect(c, r, 9, 10);
    }
    sCtx.restore();
    sCtx.save(); sCtx.beginPath(); sCtx.rect(half, 0, half, h); sCtx.clip();
    sCtx.fillStyle = '#5a5a5a'; sCtx.fillRect(half, 0, half, h);
    for (let y = 0; y < h; y += 6) for (let x = half; x < w; x += 6) {
        const s = 75 + Math.floor(Math.random() * 65);
        sCtx.fillStyle = `rgb(${s},${s},${s})`; sCtx.fillRect(x, y, 6, 6);
    }
    sCtx.restore();
    sCtx.strokeStyle = '#e0e0e0'; sCtx.lineWidth = 3; sCtx.beginPath(); sCtx.moveTo(half, 0);
    for (let y = 0; y <= h; y += 20) sCtx.lineTo(half + Math.sin(y + time * 0.02) * 2, y);
    sCtx.stroke();
}

function sceneRenderLoop(now) {
    if (!cutsceneActive) return;
    if (currentScene === 0) drawSpinningDollar(now, false);
    else if (currentScene === 1) drawSpinningDollar(now, true);
    else if (currentScene === 2) drawSlumTrashScene(now);
    else if (currentScene === 3) drawSplitSkyscraperFog(now);
    sceneAnimId = requestAnimationFrame(sceneRenderLoop);
}

function playScene(index) {
    if (index >= scenes.length) { endCutscene(); return; }
    currentScene = index;
    const sc = scenes[index];
    visualFrame.style.display = sc.hasImage ? 'flex' : 'none';
    captionBox.innerHTML = '';
    if (sc.shake) {
        sc.text.split('').forEach((ch, idx) => {
            const sp = document.createElement('span');
            sp.textContent = ch === ' ' ? '\u00A0' : ch;
            sp.className = 'shake-char';
            sp.style.animationDelay = `${(idx % 5) * 0.03}s`;
            captionBox.appendChild(sp);
        });
    } else {
        captionBox.textContent = sc.text;
    }
    clearTimeout(sceneTimer);
    sceneTimer = setTimeout(() => playScene(index + 1), sc.duration);
}

function endCutscene() {
    cutsceneActive = false;
    clearTimeout(sceneTimer);
    cancelAnimationFrame(sceneAnimId);
    cutsceneLayer.style.display = 'none';
    menuLayer.style.display = 'block';
    refreshContinueButton();
    AudioSystem.playTrack('menu');
}

function startCutscene() {
    cutsceneActive = true;
    gameActive = false;
    gameLayer.style.display = 'none';
    menuLayer.style.display = 'none';
    cutsceneLayer.style.display = 'flex';
    AudioSystem.playTrack('intro');
    playScene(0);
    sceneAnimId = requestAnimationFrame(sceneRenderLoop);
}

function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2900);
}

skipBtn.addEventListener('click', endCutscene);
replayBtn.addEventListener('click', startCutscene);

btnMobileUI.addEventListener('click', () => {
    selectedUIMode = 'MOBILE UI';
    btnMobileUI.classList.add('active'); btnPcUI.classList.remove('active');
    showToast('UI Layout set to: MOBILE UI');
});

btnPcUI.addEventListener('click', () => {
    selectedUIMode = 'PC UI';
    btnPcUI.classList.add('active'); btnMobileUI.classList.remove('active');
    showToast('UI Layout set to: PC UI');
});

if (window.innerWidth <= 720) btnMobileUI.click();

// Skip birthday form automatically if already locked in localStorage
if (loadLockedBirthday()) {
    birthFormLayer.style.display = 'none';
    menuLayer.style.display = 'block';
    refreshContinueButton();
    checkKienAge();
}

// =========================================================================
// 3. DISTRICTS, WEATHER / DENSITY EVENTS, AGING CAVES & WORLD STATE
// =========================================================================
const worldCanvas = document.getElementById('world-canvas');
const wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44;
const MAP_SIZE = 64;

// Tiles: 0=Street, 1=Wall, 2=Vein Wall, 3=Barebones Bed, 4=Trash Pile,
// 5=Warm Slum Cave, 6=Communication Board, 7=Sleeping Bag,
// 8=Aging Cave Floor (Cold/Weird), 9=Dusty Unfunctional Bed
let worldGrid = [];
let wallHP = {};
let placedProps = [];
let activeCrateProp = null;
let npcs = [];
let bullets = [];
let birds = [];
let raindrops = [];
let lastBirdCheckTime = 0;
let gameActive = false;
let gameAnimId = null;

const DISTRICT_ADJ = ["Foggy", "Outer", "Ash", "Hollow", "Bleak", "Soot", "Grim", "Lower", "Rusty", "Pale", "Silent", "Damp"];
const DISTRICT_CITY = ["Lin", "Tigrad", "Vorsk", "Kholm", "Mire", "Grad", "Belk", "Zarya", "Narrows", "Basin", "Trench", "Gora"];

let districts = [];
let currentDistrictKey = '';

// Weather & 5-minute (300s) Density Event State
let weatherState = {
    countdownSec: 300,
    activeType: null,      // null | 'DENSITY' | 'RAIN'
    activeRemainingSec: 0,
    targetDistrictName: '',
    nextType: 'DENSITY',
    nextDistrictName: '',
    convertedCaveCoords: []
};
let lastWeatherTick = performance.now();

function getDistrictAt(px, py) {
    const qx = px >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    const qy = py >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    return districts.find(d => d.qx === qx && d.qy === qy) || districts[0];
}

function scheduleNextWeather() {
    if (!districts.length) return;
    const pick = districts[Math.floor(Math.random() * districts.length)];
    weatherState.nextDistrictName = pick.name;
    weatherState.nextType = Math.random() < 0.65 ? 'DENSITY' : 'RAIN';
}

function triggerWeatherEvent() {
    weatherState.activeType = weatherState.nextType;
    weatherState.targetDistrictName = weatherState.nextDistrictName;
    weatherState.activeRemainingSec = 60;
    weatherState.convertedCaveCoords = [];

    if (weatherState.activeType === 'DENSITY') {
        // 90% of warm slum caves (tile 5) temporarily become Aging Slum Caves (tile 8)
        for (let y = 2; y < MAP_SIZE - 2; y++) {
            for (let x = 2; x < MAP_SIZE - 2; x++) {
                if (worldGrid[y][x] === 5 && Math.random() < 0.90) {
                    worldGrid[y][x] = 8;
                    weatherState.convertedCaveCoords.push({ x, y });
                }
            }
        }
        showToast(`DENSITY FOG ENGULFS ${weatherState.targetDistrictName.toUpperCase()}! Shelter in a Slum Cave!`);
    } else {
        showToast(`ACIDIC RAIN FALLS IN ${weatherState.targetDistrictName.toUpperCase()}!`);
    }
    scheduleNextWeather();
}

function endWeatherEvent() {
    if (weatherState.convertedCaveCoords.length > 0) {
        weatherState.convertedCaveCoords.forEach(({ x, y }) => {
            if (worldGrid[y][x] === 8) worldGrid[y][x] = 5;
        });
        weatherState.convertedCaveCoords = [];
    }
    weatherState.activeType = null;
    weatherState.activeRemainingSec = 0;
    weatherState.countdownSec = 300;
}

function generateDistricts() {
    const used = new Set();
    const makeName = () => {
        let c = '';
        do {
            c = `${DISTRICT_ADJ[Math.floor(Math.random() * DISTRICT_ADJ.length)]} ${DISTRICT_CITY[Math.floor(Math.random() * DISTRICT_CITY.length)]}`;
        } while (used.has(c));
        used.add(c);
        return c;
    };
    districts = [
        { qx: 0, qy: 0, name: makeName(), streetVision: 235, caveVision: 335, fogRgb: '36, 38, 41' },
        { qx: 1, qy: 0, name: makeName(), streetVision: 170, caveVision: 310, fogRgb: '44, 46, 50' },
        { qx: 0, qy: 1, name: makeName(), streetVision: 295, caveVision: 360, fogRgb: '30, 33, 36' },
        { qx: 1, qy: 1, name: makeName(), streetVision: 205, caveVision: 325, fogRgb: '40, 39, 37' }
    ];
}

// Player: Kien
const player = {
    x: 0, y: 0, radius: 14, angle: 0, baseSpeed: 3.65, speed: 3.65,
    rubleans: 0, health: 100, hunger: 100, thirst: 100,
    equippedId: null, swingTimer: 0, fireCooldown: 0
};

const MAX_SLOTS = 18;
let inventory = [];
let selectedItemUid = null;
let uidCounter = 1;

// Crafting & Shone Phone State
let craftSlotA = null;
let craftSlotB = null;
let activeShoneTab = 'weather';
let localTrades = [];
let myPostedDeals = [];

const ITEM_TEMPLATES = [
    // Tools, Beds & Containers
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds EITHER solids OR liquids (never both).' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out. Sleep [E] to save progress.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to place bed. Sleep [E] to save & restore health.' },

    // Shone Slum Phones (Crafted = 200 value; Original = 1200 shop / 950 sell)
    { key: 'shone_crafted', name: 'Jury-Rigged Shone', slots: 1, category: 'phone', value: 200, desc: 'Cobbled-together slum phone (Circuit Board + 5L Bottle). Opens Weather, Local Trades & Deals [P].' },
    { key: 'shone_original', name: 'Original Shone', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Factory pre-collapse Shone handset. Opens Weather, Local Trades & Deals [P].' },

    // Scavenge-Only Furniture Props
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Welded-sheet table (Scavenge/Aging Cave). Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Metal folding chair (Scavenge/Aging Cave). Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed floor rug (Scavenge/Aging Cave). Hold & click to place.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Storage crate. Place down & press [E] to stash up to 12 items.' },

    // UniverShop-Exclusive Small Decorative Props
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Brass oil lamp (UniverShop). Steady warm light in caves.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Tallow candle (UniverShop). Soft flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy gray-green weed in a tin can (UniverShop).' },

    // Liquids
    { key: 'water', name: 'Murky Water (1L)', slots: 1, category: 'liquid', thirstRestore: 32, hungerRestore: 0, value: 8, shopPrice: 15, desc: 'Drinkable water (+32 Thirst).' },
    { key: 'tea', name: 'Cold Slum Tea', slots: 1, category: 'liquid', thirstRestore: 45, hungerRestore: 5, value: 16, shopPrice: 28, desc: 'Bitter brewed herbs (+45 Thirst, +5 Hunger).' },
    { key: 'shake', name: 'Protein Shake', slots: 2, category: 'liquid', thirstRestore: 55, hungerRestore: 40, value: 65, shopPrice: 110, desc: 'Pre-fall nutrition shake (+55 Thirst, +40 Hunger).' },

    // Solids: Food & Salvage
    { key: 'ration', name: 'Stale Ration', slots: 1, category: 'solid', hungerRestore: 35, thirstRestore: -4, value: 12, shopPrice: 22, desc: 'Dry survival brick (+35 Hunger, -4 Thirst).' },
    { key: 'tincan', name: 'Canned Beans', slots: 1, category: 'solid', hungerRestore: 48, thirstRestore: 8, value: 22, shopPrice: 38, desc: 'Pre-collapse tin (+48 Hunger, +8 Thirst).' },
    { key: 'jerky', name: 'Mystery Jerky', slots: 1, category: 'solid', hungerRestore: 28, thirstRestore: -6, value: 15, shopPrice: 26, desc: 'Salted dried meat (+28 Hunger, -6 Thirst).' },
    { key: 'scrap', name: 'Slum Scrap', slots: 2, category: 'solid', value: 14, desc: 'Salvaged metal & wiring.' },
    { key: 'ore', name: 'Compressed Alloy', slots: 2, category: 'solid', value: 34, desc: 'Dense alloy mined from slum walls.' },
    { key: 'watch', name: 'Broken Gold Watch', slots: 1, category: 'solid', value: 130, desc: 'Pre-fall luxury relic.' },
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics. Combines with a 5L Bottle.' },

    // Guns & Ammo
    { key: 'scrap_pistol', name: 'Scrap Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_scrap_pistol', pellets: 1, spread: 0.04, cooldown: 18, value: 160, shopPrice: 240, desc: 'Handmade single-shot pistol.' },
    { key: 'solid_pistol', name: 'Solid Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_solid_pistol', pellets: 1, spread: 0.02, cooldown: 14, value: 320, shopPrice: 480, desc: 'Pre-fall machined sidearm.' },
    { key: 'scrap_shotty', name: 'Scrap Shotty', slots: 4, category: 'gun', ammoKey: 'ammo_scrap_shotty', pellets: 5, spread: 0.24, cooldown: 34, value: 450, shopPrice: 680, desc: 'Crude pipe shotgun firing 5-pellet spreads.' },
    { key: 'solid_rifle', name: 'Solid Automatic Rifle', slots: 5, category: 'gun', ammoKey: 'ammo_solid_rifle', pellets: 1, spread: 0.05, cooldown: 7, value: 850, shopPrice: 1250, desc: 'Heavy pre-collapse auto-rifle.' },
    { key: 'ammo_scrap_pistol', name: 'Scrap Pistol Ammo', slots: 1, category: 'ammo', count: 12, value: 15, shopPrice: 25, desc: '12 crude rounds for Scrap Pistol.' },
    { key: 'ammo_solid_pistol', name: 'Solid Pistol Ammo', slots: 1, category: 'ammo', count: 15, value: 28, shopPrice: 45, desc: '15 factory rounds for Solid Pistol.' },
    { key: 'ammo_scrap_shotty', name: 'Scrap Shotty Shells', slots: 1, category: 'ammo', count: 8, value: 35, shopPrice: 55, desc: '8 scrap shells for Scrap Shotty.' },
    { key: 'ammo_solid_rifle', name: 'Solid Rifle Rounds', slots: 2, category: 'ammo', count: 30, value: 60, shopPrice: 95, desc: '30 high-velocity rounds for Solid Rifle.' }
];

const NPC_FIRST = ["Vanya", "Miro", "Sora", "Kael", "Dima", "Zed", "Talia", "Bram", "Niko", "Luka", "Rina", "Oleg"];
const NPC_LAST = ["Ash", "Grime", "Rust", "Fogwalker", "Cinder", "Scrap", "Haze", "Vein", "Dust", "Soot"];

const WANDERER_LINES = [
    "Watch your Shone weather app. When Density Fog hits a district, stay indoors or you won't last a minute.",
    "Aging Caves have free furniture sitting around, but don't try sleeping in those dusty beds.",
    "Save up 50,000 Rubleans and reach a Communication Board to leave the slums.",
    "Always sleep in a real bed or sleeping bag—if you starve or dehydrate, you wake up at your last sleep minus 100 Ɍ¥."
];

function getUsedSlots() {
    return inventory.reduce((sum, i) => sum + i.slots, 0);
}

function addItemToBag(templateKey, customProps = {}) {
    const tpl = ITEM_TEMPLATES.find(t => t.key === templateKey);
    if (!tpl) return false;
    if (getUsedSlots() + tpl.slots > MAX_SLOTS) {
        showToast(`Bag full! Need ${tpl.slots} slots (${getUsedSlots()}/${MAX_SLOTS}).`);
        return false;
    }
    inventory.push({
        uid: uidCounter++,
        ...JSON.parse(JSON.stringify(tpl)),
        storedMode: null,
        storedItems: [],
        ...customProps
    });
    updateHUD();
    return true;
}

function carveCaveRoom(cx, cy, halfW, halfH, doorDir, floorTile = 5) {
    for (let y = cy - halfH; y <= cy + halfH; y++) {
        for (let x = cx - halfW; x <= cx + halfW; x++) {
            if (y > 2 && y < MAP_SIZE - 3 && x > 2 && x < MAP_SIZE - 3) worldGrid[y][x] = floorTile;
        }
    }
    if (doorDir === 'right') worldGrid[cy][cx + halfW + 1] = floorTile;
    else if (doorDir === 'left') worldGrid[cy][cx - halfW - 1] = floorTile;
    else if (doorDir === 'down') worldGrid[cy + halfH + 1][cx] = floorTile;
    else if (doorDir === 'up') worldGrid[cy - halfH - 1][cx] = floorTile;
}

function generateLocalTrades() {
    const pool = [
        { offerKey: 'watch', price: 110, seller: 'Miro Ash' },
        { offerKey: 'circuit', price: 80, seller: 'Sora Vein' },
        { offerKey: 'pickaxe', price: 65, seller: 'Dima Rust' },
        { offerKey: 'shake', price: 90, seller: 'Talia Soot' },
        { offerKey: 'scrap_pistol', price: 195, seller: 'Zed Grime' },
        { offerKey: 'sleeping_bag', price: 75, seller: 'Oleg Haze' }
    ];
    pool.sort(() => Math.random() - 0.5);
    localTrades = pool.slice(0, 3).map((t, idx) => ({ id: idx + 1, ...t }));
}

function generateSlumWorld() {
    generateDistricts();
    worldGrid = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill(1));
    wallHP = {};
    placedProps = [];
    activeCrateProp = null;
    npcs = [];
    bullets = [];
    birds = [];
    raindrops = [];
    myPostedDeals = [];
    generateLocalTrades();

    weatherState = {
        countdownSec: 300,
        activeType: null,
        activeRemainingSec: 0,
        targetDistrictName: '',
        nextType: 'DENSITY',
        nextDistrictName: '',
        convertedCaveCoords: []
    };
    scheduleNextWeather();

    // Starting warm cave
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right', 5);
    worldGrid[startY - 1][startX - 1] = 3;

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.health = 100;
    player.hunger = 100;
    player.thirst = 100;
    player.equippedId = null;
    currentDistrictKey = '';

    // Streets
    const streetCols = [12, 24, 38, 50];
    const streetRows = [8, 22, 36, 50];
    streetCols.forEach(c => { for (let y = 5; y <= 56; y++) { worldGrid[y][c] = 0; worldGrid[y][c + 1] = 0; } });
    streetRows.forEach(r => { for (let x = 12; x <= 55; x++) { worldGrid[r][x] = 0; worldGrid[r + 1][x] = 0; } });

    worldGrid[startY + 1][12] = 4; // Starter trash pile
    worldGrid[7][15] = 6; worldGrid[21][41] = 6; worldGrid[35][15] = 6; worldGrid[49][41] = 6;

    // Shops & Brokers
    const caves = [
        { cx: 18, cy: 5, hw: 2, hh: 1, door: 'down', type: 'broker' },
        { cx: 31, cy: 5, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 44, cy: 11, hw: 2, hh: 1, door: 'up', type: 'gunshop' },
        { cx: 18, cy: 19, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 31, cy: 25, hw: 2, hh: 1, door: 'up', type: 'broker' },
        { cx: 44, cy: 33, hw: 2, hh: 1, door: 'down', type: 'gunshop' },
        { cx: 18, cy: 39, hw: 2, hh: 1, door: 'up', type: 'broker' },
        { cx: 31, cy: 47, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 44, cy: 47, hw: 2, hh: 1, door: 'down', type: 'broker' }
    ];

    const rarePool = ['watch', 'circuit', 'shake', 'scrap_pistol', 'solid_pistol', 'pickaxe', 'bare_bed'];

    caves.forEach((cave, idx) => {
        carveCaveRoom(cave.cx, cave.cy, cave.hw, cave.hh, cave.door, 5);
        const name = `${NPC_FIRST[Math.floor(Math.random() * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(Math.random() * NPC_LAST.length)]}`;
        const homeX = (cave.cx + 0.5) * TILE_SIZE, homeY = (cave.cy + 0.5) * TILE_SIZE;
        const rareOffers = Math.random() < 0.35
            ? [rarePool[Math.floor(Math.random() * rarePool.length)], rarePool[Math.floor(Math.random() * rarePool.length)], rarePool[Math.floor(Math.random() * rarePool.length)]]
            : [];

        npcs.push({
            id: `${cave.type}_${idx}`,
            name,
            role: cave.type === 'broker' ? 'EXCHANGE BROKER' : (cave.type === 'gunshop' ? 'GUN SHOP' : 'UNIVERSHOP'),
            npcType: cave.type,
            caveBounds: { minX: cave.cx - cave.hw, maxX: cave.cx + cave.hw, minY: cave.cy - cave.hh, maxY: cave.cy + cave.hh },
            rareOffers,
            hasRareScrapGun: Math.random() < 0.35,
            rareGunKey: Math.random() < 0.65 ? 'scrap_pistol' : 'scrap_shotty',
            homeX, homeY, x: homeX, y: homeY,
            angle: Math.random() * Math.PI * 2,
            moveTimer: Math.floor(Math.random() * 80),
            isMoving: false,
            color: cave.type === 'broker' ? '#e0a952' : (cave.type === 'gunshop' ? '#c95b5b' : '#6ec49c')
        });
    });

    // Abandoned Aging Slum Caves (Cold, weird, dusty unfunctional bed + free furniture props to take!)
    const agingCaves = [
        { cx: 18, cy: 13, hw: 2, hh: 1, door: 'up' },
        { cx: 31, cy: 17, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 27, hw: 2, hh: 1, door: 'up' },
        { cx: 18, cy: 45, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 41, hw: 2, hh: 1, door: 'up' }
    ];
    const freeFurniture = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];
    agingCaves.forEach((ac, idx) => {
        carveCaveRoom(ac.cx, ac.cy, ac.hw, ac.hh, ac.door, 8);
        worldGrid[ac.cy - ac.hh][ac.cx - ac.hw] = 9; // Unfunctional dusty bed
        const fKey = freeFurniture[idx % freeFurniture.length];
        const fTpl = ITEM_TEMPLATES.find(t => t.key === fKey);
        placedProps.push({
            id: uidCounter++,
            tx: ac.cx + 1,
            ty: ac.cy,
            key: fTpl.key,
            name: fTpl.name,
            slots: fTpl.slots,
            solidBlock: !!fTpl.solidBlock,
            isStorage: !!fTpl.isStorage,
            storedItems: []
        });
    });

    // Street trash piles & Wanderers
    const streetTiles = [];
    for (let y = 5; y <= 56; y++) {
        for (let x = 12; x <= 55; x++) {
            if (worldGrid[y][x] === 0 && Math.hypot(x - 12, y - 8) > 3) streetTiles.push({ x, y });
        }
    }
    streetTiles.sort(() => Math.random() - 0.5);

    for (let i = 0; i < Math.min(36, streetTiles.length); i++) worldGrid[streetTiles[i].y][streetTiles[i].x] = 4;
    for (let i = 36; i < Math.min(46, streetTiles.length); i++) {
        const t = streetTiles[i];
        const hx = (t.x + 0.5) * TILE_SIZE, hy = (t.y + 0.5) * TILE_SIZE;
        npcs.push({
            id: `wanderer_${i}`,
            name: `${NPC_FIRST[Math.floor(Math.random() * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(Math.random() * NPC_LAST.length)]}`,
            role: 'SLUM SCAVENGER',
            npcType: 'wanderer',
            homeX: hx, homeY: hy, x: hx, y: hy,
            angle: Math.random() * Math.PI * 2,
            moveTimer: Math.floor(Math.random() * 60),
            isMoving: true,
            color: '#7da2b8'
        });
    }

    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) worldGrid[y][x] = 2;
        }
    }

    inventory = [];
    selectedItemUid = null;
    saveGameProgress(); // Initial baseline save at starter bed
    checkKienAge();
    updateHUD();
}

// =========================================================================
// 4. SAVE / LOAD & DEATH PENALTY RESPAWN SYSTEM
// =========================================================================
function saveGameProgress() {
    const saveData = {
        worldGrid, placedProps, npcs, districts, localTrades, myPostedDeals,
        player: {
            x: player.x, y: player.y, angle: player.angle,
            rubleans: player.rubleans, health: player.health, hunger: player.hunger, thirst: player.thirst,
            equippedId: player.equippedId
        },
        inventory, uidCounter, userBirthMonth, userBirthDay
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
    refreshContinueButton();
}

function loadSavedProgress() {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return false;
    try {
        const d = JSON.parse(raw);
        worldGrid = d.worldGrid;
        placedProps = d.placedProps || [];
        activeCrateProp = null;
        npcs = (d.npcs || []).map(n => ({ homeX: n.x, homeY: n.y, moveTimer: 40, isMoving: n.npcType === 'wanderer', ...n }));
        districts = d.districts;
        localTrades = d.localTrades || [];
        myPostedDeals = d.myPostedDeals || [];
        Object.assign(player, d.player);
        if (player.health === undefined) player.health = 100;
        inventory = d.inventory || [];
        uidCounter = d.uidCounter || 1;
        wallHP = {}; bullets = []; birds = [];
        currentDistrictKey = '';
        checkKienAge();
        updateHUD();
        return true;
    } catch (e) { return false; }
}

function handlePlayerDeath(causeText) {
    // Suddenly black/back out, reload last saved sleep position, charge 100 Rubleans or strip most valuable item
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    let respawnX = (8 + 0.5) * TILE_SIZE;
    let respawnY = (8 + 0.5) * TILE_SIZE;
    if (raw) {
        try {
            const saved = JSON.parse(raw);
            if (saved.player) {
                respawnX = saved.player.x;
                respawnY = saved.player.y;
            }
        } catch (e) {}
    }

    endWeatherEvent();
    player.x = respawnX;
    player.y = respawnY;
    player.health = 75;
    player.hunger = 65;
    player.thirst = 65;

    let penaltyMsg = '';
    if (player.rubleans >= 100) {
        player.rubleans -= 100;
        penaltyMsg = 'Lost 100 Rubleans while unconscious.';
    } else if (inventory.length > 0) {
        let bestIdx = 0;
        for (let i = 1; i < inventory.length; i++) {
            if (inventory[i].value > inventory[bestIdx].value) bestIdx = i;
        }
        const lostItem = inventory.splice(bestIdx, 1)[0];
        if (player.equippedId === lostItem.uid) player.equippedId = null;
        penaltyMsg = `Couldn't pay 100 Ɍ¥—scavengers took your ${lostItem.name}.`;
    } else {
        penaltyMsg = 'Woke up with nothing left to take.';
    }

    saveGameProgress();
    updateHUD();
    showToast(`YOU PASSED OUT (${causeText})! Back at last sleep. ${penaltyMsg}`);
}

function getCurrentZoneType() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 'street';
    const t = worldGrid[ty][tx];
    if (t === 5 || t === 3 || t === 7) return 'warm_cave';
    if (t === 8 || t === 9) return 'aging_cave';
    return 'street';
}

function hasShonePhone() {
    return inventory.some(i => i.key === 'shone_crafted' || i.key === 'shone_original');
}

function updateHUD() {
    const zone = getCurrentZoneType();
    AudioSystem.syncEnvironment(zone !== 'street');

    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) showToast(`Entered District: ${dist.name.toUpperCase()}`);
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (zone === 'warm_cave') {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else if (zone === 'aging_cave') {
        zoneEl.textContent = 'INDOOR: AGING CAVE (COLD / WEIRD)';
        zoneEl.className = 'hud-zone zone-aging';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    const alertEl = document.getElementById('hud-weather-alert');
    if (weatherState.activeType) {
        alertEl.style.display = 'block';
        alertEl.textContent = weatherState.activeType === 'DENSITY'
            ? `DENSITY FOG IN ${weatherState.targetDistrictName.toUpperCase()} (${Math.ceil(weatherState.activeRemainingSec)}s)`
            : `RAIN IN ${weatherState.targetDistrictName.toUpperCase()} (${Math.ceil(weatherState.activeRemainingSec)}s)`;
    } else {
        alertEl.style.display = 'none';
    }

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;

    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    document.getElementById('bar-hunger').style.width = `${Math.max(0, Math.min(100, player.hunger))}%`;
    document.getElementById('bar-thirst').style.width = `${Math.max(0, Math.min(100, player.thirst))}%`;

    const shoneBtn = document.getElementById('btn-open-shone');
    shoneBtn.style.display = hasShonePhone() ? 'inline-block' : 'none';

    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') {
        const ammo = inventory.filter(a => a.key === eq.ammoKey).reduce((s, a) => s + (a.count || 0), 0);
        document.getElementById('hud-hand-item').textContent = `${eq.name} [${ammo}]`;
    } else {
        document.getElementById('hud-hand-item').textContent = eq ? eq.name : 'Bare Hands';
    }
}

// =========================================================================
// 5. ACTIONS: DIGGING, PROPS, BEDS, AGING CAVES & GUNFIRE
// =========================================================================
function primaryHandAction() {
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') fireEquippedGun(eq);
    else if (eq && eq.category === 'bed') placeEquippedBed(eq);
    else if (eq && eq.category === 'prop') placeEquippedProp(eq);
    else if (eq && eq.category === 'phone') openShonePhone();
    else digWallInFront();
}

function placeEquippedBed(bedItem) {
    const reach = TILE_SIZE * 0.85;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx];
    if (tile !== 5 && tile !== 0 && tile !== 8) {
        showToast("Clear floor space required to place a bed!");
        return;
    }
    worldGrid[ty][tx] = bedItem.tileType;
    inventory = inventory.filter(i => i.uid !== bedItem.uid);
    player.equippedId = null;
    updateHUD();
    showToast(`Placed ${bedItem.name}! Press [E] near it to sleep & save.`);
}

function placeEquippedProp(propItem) {
    const reach = TILE_SIZE * 0.85;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx];
    if (tile !== 5 && tile !== 0 && tile !== 8) {
        showToast("Clear floor space required!");
        return;
    }
    const existing = placedProps.filter(p => p.tx === tx && p.ty === ty);
    const hasSurface = existing.some(p => p.key === 'scrap_table' || p.key === 'worn_rug');
    if (existing.length > 0 && !(hasSurface && propItem.slots === 1 && existing.length === 1)) {
        showToast("Tile occupied! Small lamps/candles/weeds can go on a Scrap Table or Worn Rug.");
        return;
    }
    placedProps.push({
        id: uidCounter++, tx, ty, key: propItem.key, name: propItem.name,
        slots: propItem.slots, solidBlock: !!propItem.solidBlock, isStorage: !!propItem.isStorage,
        lightRadius: propItem.lightRadius || 0, lightStyle: propItem.lightStyle || null,
        storedItems: propItem.storedItems || []
    });
    inventory = inventory.filter(i => i.uid !== propItem.uid);
    player.equippedId = null;
    updateHUD();
    showToast(`Placed ${propItem.name}! Press [E] near it to interact or pick up.`);
}

function fireEquippedGun(gun) {
    if (player.fireCooldown > 0) return;
    const ammo = inventory.find(a => a.key === gun.ammoKey && a.count > 0);
    if (!ammo) { showToast("Out of ammo!"); return; }
    ammo.count -= 1;
    if (ammo.count <= 0) inventory = inventory.filter(i => i.uid !== ammo.uid);
    player.fireCooldown = gun.cooldown;
    player.swingTimer = 6;
    for (let p = 0; p < gun.pellets; p++) {
        const ang = player.angle + (Math.random() - 0.5) * gun.spread;
        bullets.push({ x: player.x + Math.cos(player.angle) * 18, y: player.y + Math.sin(player.angle) * 18, vx: Math.cos(ang) * 12, vy: Math.sin(ang) * 12, life: 32 });
    }
    updateHUD();
}

function digWallInFront() {
    player.swingTimer = 10;
    const reach = TILE_SIZE * 0.95;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx];
    if (tile !== 1 && tile !== 2) return;

    AudioSystem.playSFX('digging');
    const key = `${tx},${ty}`;
    if (!wallHP[key]) wallHP[key] = tile === 2 ? 120 : 90;
    const eq = inventory.find(i => i.uid === player.equippedId);
    const hasPickaxe = eq && eq.key === 'pickaxe';
    wallHP[key] -= hasPickaxe ? 45 : 15;

    if (wallHP[key] <= 0) {
        worldGrid[ty][tx] = 5;
        delete wallHP[key];
        if (hasPickaxe) {
            const drop = tile === 2 ? 'ore' : 'scrap';
            addItemToBag(drop) && showToast(`Carved Slum Cave & harvested ${drop.toUpperCase()}!`);
        } else {
            showToast("Carved Slum Cave space!");
        }
    }
}

function interactNearby() {
    for (const npc of npcs) {
        if (Math.hypot(npc.x - player.x, npc.y - player.y) < TILE_SIZE * 1.45) {
            openNPCDialogue(npc);
            return;
        }
    }

    const ptx = Math.floor(player.x / TILE_SIZE), pty = Math.floor(player.y / TILE_SIZE);

    for (let i = placedProps.length - 1; i >= 0; i--) {
        const prop = placedProps[i];
        if (prop.shopOwned) continue;
        if (Math.abs(prop.tx - ptx) <= 1 && Math.abs(prop.ty - pty) <= 1) {
            if (prop.isStorage) { openCrateStorage(prop); return; }
            if (addItemToBag(prop.key)) {
                placedProps.splice(i, 1);
                showToast(`Picked up ${prop.name} into bag.`);
            }
            return;
        }
    }

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = ptx + dx, cy = pty + dy;
            if (cy < 0 || cx < 0 || cy >= MAP_SIZE || cx >= MAP_SIZE) continue;
            const tile = worldGrid[cy][cx];
            if (tile === 6) { openCommunicationBoard(); return; }
            if (tile === 4) { worldGrid[cy][cx] = 0; AudioSystem.playSFX('digTrash'); digTrashPile(); return; }
            if (tile === 9) {
                showToast("This abandoned bed is too old, dusty, and rotted to sleep in...");
                return;
            }
            if (tile === 3 || tile === 7) {
                AudioSystem.playSFX('sleep');
                player.health = Math.min(100, player.health + 35);
                saveGameProgress();
                updateHUD();
                showToast(`Slept in ${tile === 3 ? 'Barebones Bed' : 'Sleeping Bag'}. Progress saved & health rested!`);
                return;
            }
        }
    }
    primaryHandAction();
}

function digTrashPile() {
    const r = Math.random();
    if (r < 0.16) {
        const cash = 15 + Math.floor(Math.random() * 86);
        player.rubleans += cash; AudioSystem.playSFX('money'); updateHUD();
        showToast(`TRASH PILE: Found ${cash} Rubleans!`);
    } else if (r < 0.27) addItemToBag('bottle5l') && showToast("TRASH PILE: Found a 5L Water Bottle!");
    else if (r < 0.37) addItemToBag('pickaxe') && showToast("TRASH PILE: Found a Rusty Pickaxe!");
    else if (r < 0.45) addItemToBag('sleeping_bag') && showToast("TRASH PILE: Found a Sleeping Bag!");
    else if (r < 0.55) addItemToBag('water') && showToast("TRASH PILE: Found Murky Water (1L)!");
    else if (r < 0.62) addItemToBag('tea') && showToast("TRASH PILE: Found Cold Slum Tea!");
    else if (r < 0.70) addItemToBag('tincan') && showToast("TRASH PILE: Found Canned Beans!");
    else if (r < 0.76) addItemToBag('jerky') && showToast("TRASH PILE: Found Mystery Jerky!");
    else if (r < 0.82) addItemToBag('slum_chair') && showToast("TRASH PILE: Salvaged a Slum Chair!");
    else if (r < 0.87) addItemToBag('worn_rug') && showToast("TRASH PILE: Salvaged a Worn Rug!");
    else if (r < 0.91) addItemToBag('scrap_table') && showToast("TRASH PILE: Salvaged a Scrap Table!");
    else if (r < 0.95) addItemToBag('storage_crate') && showToast("TRASH PILE: Salvaged a Wooden Storage Crate!");
    else if (r < 0.98) { if (addItemToBag('circuit')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Old Circuit Board!"); } }
    else { if (addItemToBag('watch')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Broken Gold Watch!"); } }
}

// =========================================================================
// 6. STALKER INVENTORY (CONTINUOUS MULTI-SLOT RECTANGLES)
// =========================================================================
const invModal = document.getElementById('inv-modal');
const invGridEl = document.getElementById('inv-grid');
const inspectorDesc = document.getElementById('inspector-desc');
const inspectorActions = document.getElementById('inspector-actions');

function openInventory() { invModal.style.display = 'flex'; renderInventoryUI(); }
function closeInventory() { invModal.style.display = 'none'; }

function renderInventoryUI() {
    invGridEl.innerHTML = '';
    const used = getUsedSlots();

    // Render each item as ONE continuous rectangle spanning its slot width
    inventory.forEach(item => {
        const rect = document.createElement('div');
        rect.className = 'grid-cell occupied' + (item.uid === selectedItemUid ? ' selected' : '');
        rect.style.gridColumn = `span ${Math.min(6, item.slots)}`;

        const storageTag = item.key === 'bottle5l' && item.storedMode ? ` [${item.storedMode.toUpperCase()}:${item.storedItems.length}]` : '';
        const ammoTag = item.category === 'ammo' ? ` (${item.count})` : '';
        const eqTag = player.equippedId === item.uid ? '★ ' : '';
        rect.innerHTML = `<span class="slot-badge">${item.slots}s</span><strong>${eqTag}${item.name}${ammoTag}${storageTag}</strong>`;

        rect.addEventListener('click', () => { selectedItemUid = item.uid; renderInventoryUI(); });
        invGridEl.appendChild(rect);
    });

    for (let empty = used; empty < MAX_SLOTS; empty++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.innerHTML = `<span style="color:#333;">·</span>`;
        invGridEl.appendChild(cell);
    }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) {
        inspectorDesc.textContent = `Slots used: ${used}/${MAX_SLOTS}. Tap a rectangle to inspect, use, equip, or pack.`;
        return;
    }

    let extra = '';
    if (sel.key === 'bottle5l') {
        extra = !sel.storedMode ? ' [EMPTY - accepts Solids OR Liquids]' : ` [${sel.storedItems.length}/4 ${sel.storedMode.toUpperCase()}S]`;
    }
    inspectorDesc.textContent = `${sel.name} (${sel.slots} slots | Est. ${sel.value} Ɍ¥) — ${sel.desc}${extra}`;

    if (sel.hungerRestore || sel.thirstRestore) {
        const b = document.createElement('button');
        b.className = 'action-mini-btn';
        b.textContent = sel.category === 'liquid' ? 'DRINK' : 'EAT';
        b.onclick = () => {
            player.hunger = Math.max(0, Math.min(100, player.hunger + (sel.hungerRestore || 0)));
            player.thirst = Math.max(0, Math.min(100, player.thirst + (sel.thirstRestore || 0)));
            inventory = inventory.filter(i => i.uid !== sel.uid);
            if (player.equippedId === sel.uid) player.equippedId = null;
            selectedItemUid = null; updateHUD(); renderInventoryUI();
        };
        inspectorActions.appendChild(b);
    }

    if (sel.category === 'phone') {
        const b = document.createElement('button');
        b.className = 'action-mini-btn';
        b.textContent = 'OPEN SHONE';
        b.onclick = () => { closeInventory(); openShonePhone(); };
        inspectorActions.appendChild(b);
    }

    if (sel.category !== 'ammo') {
        const b = document.createElement('button');
        b.className = 'action-mini-btn';
        b.textContent = player.equippedId === sel.uid ? 'UNEQUIP' : 'HOLD IN HANDS';
        b.onclick = () => { player.equippedId = (player.equippedId === sel.uid) ? null : sel.uid; updateHUD(); renderInventoryUI(); };
        inspectorActions.appendChild(b);
    }

    if (sel.category === 'solid' || sel.category === 'liquid') {
        const bottle = inventory.find(b => b.key === 'bottle5l' && b.storedItems.length < 4 && (b.storedMode === null || b.storedMode === sel.category));
        if (bottle) {
            const b = document.createElement('button');
            b.className = 'action-mini-btn';
            b.textContent = `PUT IN 5L BOTTLE`;
            b.onclick = () => {
                bottle.storedMode = sel.category;
                bottle.storedItems.push({ ...sel });
                inventory = inventory.filter(i => i.uid !== sel.uid);
                if (player.equippedId === sel.uid) player.equippedId = null;
                selectedItemUid = bottle.uid; updateHUD(); renderInventoryUI();
            };
            inspectorActions.appendChild(b);
        }
    }

    if (sel.key === 'bottle5l' && sel.storedItems.length > 0) {
        const b = document.createElement('button');
        b.className = 'action-mini-btn';
        b.textContent = 'UNPACK 1 ITEM';
        b.onclick = () => {
            const next = sel.storedItems[sel.storedItems.length - 1];
            if (getUsedSlots() + next.slots > MAX_SLOTS) { showToast("Not enough bag slots!"); return; }
            sel.storedItems.pop();
            if (sel.storedItems.length === 0) sel.storedMode = null;
            inventory.push(next); updateHUD(); renderInventoryUI();
        };
        inspectorActions.appendChild(b);
    }

    const drop = document.createElement('button');
    drop.className = 'action-mini-btn';
    drop.textContent = 'DROP';
    drop.onclick = () => {
        inventory = inventory.filter(i => i.uid !== sel.uid);
        if (player.equippedId === sel.uid) player.equippedId = null;
        selectedItemUid = null; updateHUD(); renderInventoryUI();
    };
    inspectorActions.appendChild(drop);
}

document.getElementById('btn-open-inv').addEventListener('click', openInventory);
document.getElementById('close-inv-btn').addEventListener('click', closeInventory);

// =========================================================================
// 7. CRAFTING SYSTEM (COMBINE 2 ASSETS -> JURY-RIGGED SHONE, 1L WATER, ETC.)
// =========================================================================
const craftModal = document.getElementById('craft-modal');
const craftSlotAEl = document.getElementById('craft-slot-a');
const craftSlotBEl = document.getElementById('craft-slot-b');
const craftPreviewEl = document.getElementById('craft-preview');
const craftBagListEl = document.getElementById('craft-bag-list');

const CRAFT_RECIPES = [
    { a: 'circuit', b: 'bottle5l', resultKey: 'shone_crafted', note: 'Jury-Rigged Shone (Worth 200 Ɍ¥ | Unlocks Weather, Local Trades & Deals)' },
    { a: 'tea', b: 'bottle5l', resultKey: 'water', note: 'Murky Water (1L) — Filtered cold slum tea through a 5L bottle... what a trade.' },
    { a: 'scrap', b: 'scrap', resultKey: 'ammo_scrap_pistol', note: 'Scrap Pistol Ammo (12 crude rounds hammered from scrap)' },
    { a: 'ore', b: 'scrap', resultKey: 'pickaxe', note: 'Rusty Pickaxe forged from Compressed Alloy & Slum Scrap' }
];

function findRecipeMatch(itemA, itemB) {
    if (!itemA || !itemB) return null;
    return CRAFT_RECIPES.find(r => (r.a === itemA.key && r.b === itemB.key) || (r.a === itemB.key && r.b === itemA.key)) || null;
}

function openCrafting() {
    craftSlotA = null;
    craftSlotB = null;
    craftModal.style.display = 'flex';
    renderCraftingUI();
}

function renderCraftingUI() {
    const itemA = inventory.find(i => i.uid === craftSlotA);
    const itemB = inventory.find(i => i.uid === craftSlotB);
    craftSlotAEl.textContent = itemA ? `SLOT A: ${itemA.name}` : 'SLOT A: [Empty]';
    craftSlotAEl.className = 'craft-slot-box' + (itemA ? ' filled' : '');
    craftSlotBEl.textContent = itemB ? `SLOT B: ${itemB.name}` : 'SLOT B: [Empty]';
    craftSlotBEl.className = 'craft-slot-box' + (itemB ? ' filled' : '');

    const match = findRecipeMatch(itemA, itemB);
    if (itemA && itemB) {
        craftPreviewEl.textContent = match ? `RESULT: ${match.note}` : 'No known blueprint for combining these two items.';
    } else {
        craftPreviewEl.textContent = 'Select 2 items below to combine them...';
    }

    craftBagListEl.innerHTML = '';
    inventory.forEach(item => {
        const isLoaded = item.uid === craftSlotA || item.uid === craftSlotB;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name} (${item.slots}s)</span><button class="action-mini-btn">${isLoaded ? 'LOADED' : 'SELECT'}</button>`;
        row.querySelector('button').onclick = () => {
            if (isLoaded) return;
            if (!craftSlotA) craftSlotA = item.uid;
            else if (!craftSlotB) craftSlotB = item.uid;
            else craftSlotB = item.uid;
            renderCraftingUI();
        };
        craftBagListEl.appendChild(row);
    });
}

document.getElementById('btn-do-craft').addEventListener('click', () => {
    const itemA = inventory.find(i => i.uid === craftSlotA);
    const itemB = inventory.find(i => i.uid === craftSlotB);
    const match = findRecipeMatch(itemA, itemB);
    if (!match) { showToast("Pick a valid 2-item combination first!"); return; }

    inventory = inventory.filter(i => i.uid !== itemA.uid && i.uid !== itemB.uid);
    if (player.equippedId === itemA.uid || player.equippedId === itemB.uid) player.equippedId = null;
    craftSlotA = null; craftSlotB = null;

    addItemToBag(match.resultKey);
    updateHUD();
    renderCraftingUI();
    showToast(`Crafted ${ITEM_TEMPLATES.find(t => t.key === match.resultKey).name}!`);
});

document.getElementById('btn-clear-craft').addEventListener('click', () => { craftSlotA = null; craftSlotB = null; renderCraftingUI(); });
document.getElementById('btn-open-craft').addEventListener('click', openCrafting);
document.getElementById('close-craft-btn').addEventListener('click', () => { craftModal.style.display = 'none'; });

// =========================================================================
// 8. SHONE SLUM PHONE (WEATHER APP, LOCAL TRADES & POSTING DEALS)
// =========================================================================
const shoneModal = document.getElementById('shone-modal');
const shoneBody = document.getElementById('shone-body');

function openShonePhone() {
    if (!hasShonePhone()) {
        showToast("You need a Shone phone! Craft one (Circuit Board + 5L Bottle) or buy an Original at UniverShop.");
        return;
    }
    const hasOrig = inventory.some(i => i.key === 'shone_original');
    document.getElementById('shone-title').textContent = hasOrig ? 'ORIGINAL SHONE // SLUM OS' : 'JURY-RIGGED SHONE // SLUM OS';
    shoneModal.style.display = 'flex';
    renderShoneTab();
}

function renderShoneTab() {
    document.querySelectorAll('.shone-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === activeShoneTab);
    });

    if (activeShoneTab === 'weather') {
        const activeText = weatherState.activeType
            ? `<div style="color:#ff8a80; font-weight:bold; margin-bottom:8px;">ACTIVE ALERT: ${weatherState.activeType} IN ${weatherState.targetDistrictName.toUpperCase()} (${Math.ceil(weatherState.activeRemainingSec)}s left)</div>`
            : `<div style="color:#80e27e; margin-bottom:8px;">SKIES CLEAR — Next weather event in ${Math.ceil(weatherState.countdownSec)}s</div>`;

        const forecastLine = weatherState.nextType === 'DENSITY'
            ? `Next district to be Engulfed: <strong style="color:#ff9e8e;">${weatherState.nextDistrictName}</strong> (DENSITY FOG)`
            : `Watch out for rain in <strong style="color:#7cc4fa;">${weatherState.nextDistrictName}</strong>`;

        shoneBody.innerHTML = `
            <div style="font-size:0.78rem; color:#888; margin-bottom:6px;">SLUM ATMOSPHERIC RADAR</div>
            ${activeText}
            <div style="padding:10px; border:1px dashed #555; background:#14181c;">${forecastLine}</div>
            <div style="font-size:0.74rem; color:#888; margin-top:10px;">
                Note: During Density Fog, 90% of warm slum caves turn into cold Aging Caves. Stay inside a safe Slum Cave until it passes.
            </div>
        `;
    } else if (activeShoneTab === 'trades') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem; color:#888; margin-bottom:6px;">LOCAL SLUM LISTINGS (Instant Courier Drop):</div>`;
        const list = document.createElement('div');
        list.className = 'exchange-list';
        if (localTrades.length === 0) {
            list.innerHTML = `<div style="color:#666;">No active listings right now.</div>`;
        } else {
            localTrades.forEach(tr => {
                const tpl = ITEM_TEMPLATES.find(t => t.key === tr.offerKey);
                const row = document.createElement('div');
                row.className = 'exchange-row';
                row.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s) — <em>${tr.seller}</em></span><button class="action-mini-btn">BUY ${tr.price} Ɍ¥</button>`;
                row.querySelector('button').onclick = () => {
                    if (player.rubleans < tr.price) { showToast(`Need ${tr.price} Rubleans!`); return; }
                    if (addItemToBag(tr.offerKey)) {
                        player.rubleans -= tr.price;
                        AudioSystem.playSFX('money');
                        localTrades = localTrades.filter(x => x.id !== tr.id);
                        updateHUD();
                        renderShoneTab();
                        showToast(`Bought ${tpl.name} via Shone Local Trades!`);
                    }
                };
                list.appendChild(row);
            });
        }
        shoneBody.appendChild(list);
    } else if (activeShoneTab === 'deals') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem; color:#888; margin-bottom:6px;">PUT UP DEALS (List bag items for slum buyers):</div>`;
        const list = document.createElement('div');
        list.className = 'exchange-list';
        inventory.filter(i => i.category !== 'phone').forEach(item => {
            const dealPrice = Math.round(item.value * 1.25);
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.innerHTML = `<span>${item.name}</span><button class="action-mini-btn">POST DEAL (${dealPrice} Ɍ¥)</button>`;
            row.querySelector('button').onclick = () => {
                inventory = inventory.filter(i => i.uid !== item.uid);
                if (player.equippedId === item.uid) player.equippedId = null;
                myPostedDeals.push({ id: uidCounter++, name: item.name, price: dealPrice, timerSec: 25 });
                updateHUD();
                renderShoneTab();
                showToast(`Posted deal for ${item.name} (${dealPrice} Ɍ¥)! A buyer will claim it shortly.`);
            };
            list.appendChild(row);
        });
        if (myPostedDeals.length > 0) {
            const activeHead = document.createElement('div');
            activeHead.style.cssText = 'color:#ffd54f; font-size:0.75rem; margin-top:8px;';
            activeHead.textContent = 'ACTIVE DEALS AWAITING BUYER:';
            list.appendChild(activeHead);
            myPostedDeals.forEach(d => {
                const r = document.createElement('div');
                r.className = 'exchange-row';
                r.innerHTML = `<span>${d.name} — ${d.price} Ɍ¥</span><span style="color:#888;">~${Math.ceil(d.timerSec)}s</span>`;
                list.appendChild(r);
            });
        }
        shoneBody.appendChild(list);
    }
}

document.querySelectorAll('.shone-tab').forEach(btn => {
    btn.addEventListener('click', () => { activeShoneTab = btn.dataset.tab; renderShoneTab(); });
});
document.getElementById('btn-open-shone').addEventListener('click', openShonePhone);
document.getElementById('close-shone-btn').addEventListener('click', () => { shoneModal.style.display = 'none'; });

// =========================================================================
// 9. NPC DIALOGUE, BROKER FURNITURE PLACEMENT (45%) & RARE OFFERS
// =========================================================================
const talkModal = document.getElementById('talk-modal');
const talkNpcName = document.getElementById('talk-npc-name');
const talkDialogue = document.getElementById('talk-dialogue');
const exchangeSection = document.getElementById('exchange-section');
const exchangeSubtitle = document.getElementById('exchange-subtitle');
const exchangeList = document.getElementById('exchange-list');

function openCrateStorage(crateProp) {
    activeCrateProp = crateProp;
    talkDialogue.textContent = "Store extra weapons, food, ammo, or scavenged props safely inside your cave.";
    exchangeSection.style.display = 'block';
    exchangeSubtitle.textContent = 'CRATE STASH & BAG TRANSFER:';
    renderCrateUI();
    talkModal.style.display = 'flex';
}

function renderCrateUI() {
    if (!activeCrateProp) return;
    talkNpcName.textContent = `WOODEN STORAGE CRATE (${activeCrateProp.storedItems.length}/12 ITEMS)`;
    exchangeList.innerHTML = '';

    const packRow = document.createElement('div');
    packRow.className = 'exchange-row';
    packRow.innerHTML = `<span style="color:#aaa;">Pack Crate back into Bag</span><button class="action-mini-btn">PICK UP</button>`;
    packRow.querySelector('button').onclick = () => {
        if (activeCrateProp.storedItems.length > 0) { showToast("Empty the crate first!"); return; }
        if (addItemToBag('storage_crate')) {
            placedProps = placedProps.filter(p => p.id !== activeCrateProp.id);
            activeCrateProp = null; talkModal.style.display = 'none';
        }
    };
    exchangeList.appendChild(packRow);

    activeCrateProp.storedItems.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name} (${item.slots}s)</span><button class="action-mini-btn">TAKE</button>`;
        row.querySelector('button').onclick = () => {
            if (getUsedSlots() + item.slots > MAX_SLOTS) { showToast("Bag full!"); return; }
            activeCrateProp.storedItems.splice(idx, 1);
            inventory.push(item); updateHUD(); renderCrateUI();
        };
        exchangeList.appendChild(row);
    });

    inventory.forEach(item => {
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name} (${item.slots}s)</span><button class="action-mini-btn">STASH</button>`;
        row.querySelector('button').onclick = () => {
            if (activeCrateProp.storedItems.length >= 12) { showToast("Crate full!"); return; }
            activeCrateProp.storedItems.push(item);
            inventory = inventory.filter(i => i.uid !== item.uid);
            if (player.equippedId === item.uid) player.equippedId = null;
            updateHUD(); renderCrateUI();
        };
        exchangeList.appendChild(row);
    });
}

function brokerPlaceSoldFurniture(npc, item) {
    if (!npc.caveBounds || Math.random() >= 0.45) return;
    const candidates = [];
    for (let y = npc.caveBounds.minY; y <= npc.caveBounds.maxY; y++) {
        for (let x = npc.caveBounds.minX; x <= npc.caveBounds.maxX; x++) {
            const occupied = placedProps.some(p => p.tx === x && p.ty === y);
            const onNpc = Math.floor(npc.x / TILE_SIZE) === x && Math.floor(npc.y / TILE_SIZE) === y;
            if (!occupied && !onNpc) candidates.push({ x, y });
        }
    }
    if (candidates.length === 0) return;
    const spot = candidates[Math.floor(Math.random() * candidates.length)];
    placedProps.push({
        id: uidCounter++, tx: spot.x, ty: spot.y,
        key: item.key, name: item.name, slots: item.slots,
        solidBlock: !!item.solidBlock, isStorage: false,
        lightRadius: item.lightRadius || 0, lightStyle: item.lightStyle || null,
        storedItems: [], shopOwned: true
    });
    npc.x = (spot.x + 0.5) * TILE_SIZE;
    npc.y = (spot.y + 0.5) * TILE_SIZE;
    showToast(`${npc.name} liked that ${item.name} and set it up inside their cave!`);
}

function openNPCDialogue(npc) {
    activeCrateProp = null;
    talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') {
        talkDialogue.textContent = `"Got scrap, furniture, or a Shone to sell? Put it on the counter."`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'EXCHANGE COUNTER (Sell items—45% chance broker keeps & places sold furniture):';
        renderExchangeList(npc);
    } else if (npc.npcType === 'gunshop') {
        talkDialogue.textContent = `"Four guns on the rack, four ammo types in the crate. Pick your iron."`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'GUN SHOP CATALOG:';
        renderShopCatalog(['scrap_pistol', 'ammo_scrap_pistol', 'solid_pistol', 'ammo_solid_pistol', 'scrap_shotty', 'ammo_scrap_shotty', 'solid_rifle', 'ammo_solid_rifle']);
    } else if (npc.npcType === 'univershop') {
        talkDialogue.textContent = `"Original Shone handsets, oil lamps, candles, potted weeds, food, beds & ammo."`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'UNIVERSHOP CATALOG:';
        const keys = ['shone_original', 'oil_lamp', 'flickering_candle', 'potted_weed', 'water', 'tea', 'ration', 'tincan', 'jerky', 'bottle5l', 'pickaxe', 'sleeping_bag', 'bare_bed', 'ammo_scrap_pistol', 'ammo_solid_pistol', 'ammo_scrap_shotty', 'ammo_solid_rifle'];
        if (npc.hasRareScrapGun) keys.push(npc.rareGunKey);
        renderShopCatalog(keys);
    } else {
        talkDialogue.textContent = `"${WANDERER_LINES[Math.floor(Math.random() * WANDERER_LINES.length)]}"`;
        exchangeSection.style.display = 'none';
    }
    talkModal.style.display = 'flex';
}

function renderExchangeList(npc) {
    exchangeList.innerHTML = '';

    // Rare occasion: Broker offers up to 3 discounted items!
    if (npc.rareOffers && npc.rareOffers.length > 0) {
        const rareHdr = document.createElement('div');
        rareHdr.style.cssText = 'color:#6ec6ff; font-size:0.75rem; margin-bottom:4px;';
        rareHdr.textContent = 'RARE BROKER STASH (Discounted):';
        exchangeList.appendChild(rareHdr);

        npc.rareOffers.forEach((rKey, idx) => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === rKey);
            if (!tpl) return;
            const discountPrice = Math.max(10, Math.round((tpl.shopPrice || tpl.value * 1.4) * 0.72));
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s)</span><button class="action-mini-btn">BUY ${discountPrice} Ɍ¥</button>`;
            row.querySelector('button').onclick = () => {
                if (player.rubleans < discountPrice) { showToast(`Need ${discountPrice} Ɍ¥!`); return; }
                if (addItemToBag(tpl.key)) {
                    player.rubleans -= discountPrice;
                    AudioSystem.playSFX('money');
                    npc.rareOffers.splice(idx, 1);
                    updateHUD();
                    renderExchangeList(npc);
                }
            };
            exchangeList.appendChild(row);
        });
    }

    if (inventory.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:#666; font-size:0.8rem;';
        empty.textContent = 'Your bag is empty.';
        exchangeList.appendChild(empty);
        return;
    }

    inventory.forEach(item => {
        const bonus = item.storedItems ? item.storedItems.reduce((s, x) => s + x.value, 0) : 0;
        const totalVal = item.value + bonus;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name}${bonus > 0 ? ' (+Contents)' : ''}</span><button class="action-mini-btn">SELL FOR ${totalVal} Ɍ¥</button>`;
        row.querySelector('button').onclick = () => {
            player.rubleans += totalVal;
            AudioSystem.playSFX('money');
            inventory = inventory.filter(i => i.uid !== item.uid);
            if (player.equippedId === item.uid) player.equippedId = null;
            if (item.category === 'prop') brokerPlaceSoldFurniture(npc, item);
            updateHUD();
            renderExchangeList(npc);
            showToast(`Exchanged ${item.name} for +${totalVal} Rubleans!`);
        };
        exchangeList.appendChild(row);
    });
}

function renderShopCatalog(itemKeys) {
    exchangeList.innerHTML = '';
    itemKeys.forEach(k => {
        const tpl = ITEM_TEMPLATES.find(t => t.key === k);
        if (!tpl) return;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s) — <span style="color:#888;">${tpl.desc}</span></span><button class="action-mini-btn">BUY (${tpl.shopPrice} Ɍ¥)</button>`;
        row.querySelector('button').onclick = () => {
            if (player.rubleans < tpl.shopPrice) { showToast(`Need ${tpl.shopPrice} Ɍ¥!`); return; }
            if (addItemToBag(tpl.key)) {
                player.rubleans -= tpl.shopPrice;
                AudioSystem.playSFX('money');
                updateHUD();
                showToast(`Purchased ${tpl.name}!`);
            }
        };
        exchangeList.appendChild(row);
    });
}

function openCommunicationBoard() {
    activeCrateProp = null;
    const GOAL = 50000;
    talkNpcName.textContent = 'SLUM COMMUNICATION BOARD // TOWER UPLINK';
    exchangeSection.style.display = 'block';
    exchangeSubtitle.textContent = 'STATUS & LEVEL-UP TERMINAL:';
    exchangeList.innerHTML = '';

    if (player.rubleans >= GOAL) {
        talkDialogue.textContent = `"TRANSMISSION VERIFIED: ${player.rubleans.toLocaleString()} Rubleans confirmed. Upper-tier residency transfer approved."`;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span style="color:#76d482;"><strong>ASCEND OUT OF THE SLUMS (50,000 Ɍ¥)</strong></span><button class="action-mini-btn">ASCEND NOW</button>`;
        row.querySelector('button').onclick = () => {
            talkModal.style.display = 'none';
            gameActive = false; cancelAnimationFrame(gameAnimId);
            gameLayer.style.display = 'none'; menuLayer.style.display = 'block';
            AudioSystem.playTrack('menu');
            showToast(`VICTORY! Kien paid 50,000 Rubleans and escaped the slums!`);
        };
        exchangeList.appendChild(row);
    } else {
        talkDialogue.textContent = `"UPLINK LOCKED: You hold ${player.rubleans.toLocaleString()} / 50,000 Rubleans. Gather ${(GOAL - player.rubleans).toLocaleString()} more to leave the slums."`;
    }
    talkModal.style.display = 'flex';
}

document.getElementById('close-talk-btn').addEventListener('click', () => { activeCrateProp = null; talkModal.style.display = 'none'; });

// =========================================================================
// 10. MOVEMENT, WEATHER TICKS, BIRDS, RAYCAST & RENDERING
// =========================================================================
const keys = {};
let joyVec = { x: 0, y: 0 };

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (!gameActive) return;
    const k = e.key.toLowerCase();
    if (k === 'i') invModal.style.display === 'flex' ? closeInventory() : openInventory();
    else if (k === 'c') craftModal.style.display === 'flex' ? (craftModal.style.display = 'none') : openCrafting();
    else if (k === 'p') shoneModal.style.display === 'flex' ? (shoneModal.style.display = 'none') : openShonePhone();
    else if (k === 'e') {
        if (talkModal.style.display === 'flex') { activeCrateProp = null; talkModal.style.display = 'none'; }
        else interactNearby();
    } else if (e.key === ' ') primaryHandAction();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

worldCanvas.addEventListener('mousemove', e => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    const r = worldCanvas.getBoundingClientRect();
    player.angle = Math.atan2((e.clientY - r.top) - worldCanvas.height / 2, (e.clientX - r.left) - worldCanvas.width / 2);
});

worldCanvas.addEventListener('mousedown', () => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    if (invModal.style.display === 'flex' || talkModal.style.display === 'flex' || craftModal.style.display === 'flex' || shoneModal.style.display === 'flex') return;
    primaryHandAction();
});

const joyZone = document.getElementById('joystick-zone'), joyKnob = document.getElementById('joystick-knob');
let joyTouchId = null;
joyZone.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; joyTouchId = t.identifier; updateJoystick(t.clientX, t.clientY); });
joyZone.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY); });
const resetJoy = () => { joyTouchId = null; joyVec = { x: 0, y: 0 }; joyKnob.style.transform = 'translate(0px,0px)'; };
joyZone.addEventListener('touchend', resetJoy); joyZone.addEventListener('touchcancel', resetJoy);

function updateJoystick(cx, cy) {
    const r = joyZone.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > 38) { dx = (dx / d) * 38; dy = (dy / d) * 38; }
    joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    joyVec = { x: dx / 38, y: dy / 38 };
    if (d > 6) player.angle = Math.atan2(dy, dx);
}

document.getElementById('mob-btn-interact').addEventListener('click', interactNearby);
document.getElementById('mob-btn-dig').addEventListener('click', primaryHandAction);

function isWallAt(px, py) {
    const tx = Math.floor(px / TILE_SIZE), ty = Math.floor(py / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return true;
    return worldGrid[ty][tx] === 1 || worldGrid[ty][tx] === 2;
}

function isSolidCollisionAt(px, py) {
    if (isWallAt(px, py)) return true;
    const tx = Math.floor(px / TILE_SIZE), ty = Math.floor(py / TILE_SIZE);
    return placedProps.some(p => p.solidBlock && p.tx === tx && p.ty === ty);
}

function updateNPCs() {
    if (talkModal.style.display === 'flex') return;
    npcs.forEach(npc => {
        if (Math.hypot(npc.x - player.x, npc.y - player.y) < TILE_SIZE * 1.15) {
            npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x);
            return;
        }
        npc.moveTimer = (npc.moveTimer || 0) - 1;
        if (npc.moveTimer <= 0) {
            npc.isMoving = npc.npcType === 'wanderer' ? Math.random() < 0.78 : Math.random() < 0.45;
            npc.moveTimer = 55 + Math.floor(Math.random() * 105);
            npc.angle = Math.random() * Math.PI * 2;
        }
        if (!npc.isMoving) return;
        const spd = npc.npcType === 'wanderer' ? 1.15 : 0.65;
        const nx = npc.x + Math.cos(npc.angle) * spd, ny = npc.y + Math.sin(npc.angle) * spd;
        const tx = Math.floor(nx / TILE_SIZE), ty = Math.floor(ny / TILE_SIZE);
        const tile = (worldGrid[ty] && worldGrid[ty][tx] !== undefined) ? worldGrid[ty][tx] : 1;
        const okTile = npc.npcType === 'wanderer' ? (tile === 0) : (tile === 5 || tile === 8);
        if (okTile && !isSolidCollisionAt(nx - 12, ny - 12) && !isSolidCollisionAt(nx + 12, ny + 12)) {
            npc.x = nx; npc.y = ny;
        } else {
            npc.angle += Math.PI * 0.5; npc.moveTimer = 25;
        }
    });
}

function updateBirds(now, w, h) {
    if (now - lastBirdCheckTime >= 1000) {
        lastBirdCheckTime = now;
        if (Math.random() < 0.25 && birds.length < 2) {
            const m = 140, side = Math.floor(Math.random() * 4);
            let sx, sy, ex, ey;
            if (side === 0) { sx = -m; sy = Math.random() * h; ex = w + m; ey = Math.random() * h; }
            else if (side === 1) { sx = w + m; sy = Math.random() * h; ex = -m; ey = Math.random() * h; }
            else if (side === 2) { sx = Math.random() * w; sy = -m; ex = Math.random() * w; ey = h + m; }
            else { sx = Math.random() * w; sy = h + m; ex = Math.random() * w; ey = -m; }
            const ang = Math.atan2(ey - sy, ex - sx), spd = 15 + Math.random() * 6;
            birds.push({ sx, sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, angle: ang, scale: 2.2, flapPhase: 0 });
        }
    }
    for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.sx += b.vx; b.sy += b.vy; b.flapPhase += 0.34;
        if (b.sx < -220 || b.sx > w + 220 || b.sy < -220 || b.sy > h + 220) birds.splice(i, 1);
    }
}

function drawBird(bx, by, angle, flapPhase, scale) {
    const reach = 28 * scale, back = (-8 - Math.sin(flapPhase) * 9) * scale;
    wCtx.save(); wCtx.translate(bx, by); wCtx.rotate(angle); wCtx.scale(scale, scale);
    wCtx.fillStyle = '#141619'; wCtx.strokeStyle = '#7e8790'; wCtx.lineWidth = 1.4;
    wCtx.beginPath();
    wCtx.moveTo(16, 0); wCtx.quadraticCurveTo(5, -4, back, -reach);
    wCtx.lineTo(-11, -3); wCtx.lineTo(-22, -7); wCtx.lineTo(-19, 0); wCtx.lineTo(-22, 7); wCtx.lineTo(-11, 3);
    wCtx.quadraticCurveTo(5, 4, back, reach); wCtx.closePath();
    wCtx.fill(); wCtx.stroke(); wCtx.restore();
}

function updateWeatherAndDeals(dtSec) {
    if (!weatherState.activeType) {
        weatherState.countdownSec -= dtSec;
        if (weatherState.countdownSec <= 0) triggerWeatherEvent();
    } else {
        weatherState.activeRemainingSec -= dtSec;
        if (weatherState.activeRemainingSec <= 0) endWeatherEvent();
    }

    // Resolve player-posted Shone deals
    for (let i = myPostedDeals.length - 1; i >= 0; i--) {
        myPostedDeals[i].timerSec -= dtSec;
        if (myPostedDeals[i].timerSec <= 0) {
            const deal = myPostedDeals.splice(i, 1)[0];
            player.rubleans += deal.price;
            AudioSystem.playSFX('money');
            showToast(`SHONE DEAL SOLD! Buyer paid +${deal.price} Rubleans for ${deal.name}!`);
        }
    }
    if (shoneModal.style.display === 'flex' && (activeShoneTab === 'weather' || activeShoneTab === 'deals')) {
        renderShoneTab();
    }
}

function updatePlayer(dtSec) {
    const anyModalOpen = invModal.style.display === 'flex' || talkModal.style.display === 'flex' ||
        craftModal.style.display === 'flex' || shoneModal.style.display === 'flex';
    if (anyModalOpen) { AudioSystem.setWalking(false); return; }

    let vx = 0, vy = 0;
    if (keys['w'] || keys['arrowup']) vy -= 1;
    if (keys['s'] || keys['arrowdown']) vy += 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;
    if (Math.abs(joyVec.x) > 0.1 || Math.abs(joyVec.y) > 0.1) { vx = joyVec.x; vy = joyVec.y; }
    else if (vx !== 0 || vy !== 0) { const l = Math.hypot(vx, vy); vx /= l; vy /= l; }

    const moving = vx !== 0 || vy !== 0;
    AudioSystem.setWalking(moving);

    const nx = player.x + vx * player.speed, ny = player.y + vy * player.speed, r = player.radius - 2;
    if (!isSolidCollisionAt(nx - r, player.y - r) && !isSolidCollisionAt(nx + r, player.y + r)) player.x = nx;
    if (!isSolidCollisionAt(player.x - r, ny - r) && !isSolidCollisionAt(player.x + r, ny + r)) player.y = ny;

    player.hunger = Math.max(0, player.hunger - (moving ? 0.008 : 0.003));
    player.thirst = Math.max(0, player.thirst - (moving ? 0.012 : 0.005));

    // Health drain when starving/dehydrated OR standing in an active Density Fog district outside a safe warm cave
    if (player.hunger === 0 || player.thirst === 0) {
        player.health = Math.max(0, player.health - 2.6 * dtSec);
        player.speed = 2.0;
    } else {
        player.speed = player.baseSpeed;
    }

    const dist = getDistrictAt(player.x, player.y);
    const zone = getCurrentZoneType();
    if (weatherState.activeType === 'DENSITY' && dist.name === weatherState.targetDistrictName && zone !== 'warm_cave') {
        player.health = Math.max(0, player.health - 3.2 * dtSec);
    }

    if (player.health <= 0) {
        const cause = (weatherState.activeType === 'DENSITY' && dist.name === weatherState.targetDistrictName && zone !== 'warm_cave')
            ? 'Engulfed by Density Fog'
            : 'Starvation & Dehydration';
        handlePlayerDeath(cause);
        return;
    }

    if (player.swingTimer > 0) player.swingTimer--;
    if (player.fireCooldown > 0) player.fireCooldown--;

    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx; b.y += b.vy; b.life--;
        if (b.life <= 0 || isWallAt(b.x, b.y)) bullets.splice(i, 1);
    }

    updateHUD();
}

function castVisionPolygon(camX, camY, zone, district) {
    const isWarm = zone === 'warm_cave';
    const fov = isWarm ? Math.PI * 0.72 : Math.PI * 0.58;
    const maxDist = isWarm ? district.caveVision : (zone === 'aging_cave' ? 235 : district.streetVision);
    const pts = [{ x: player.x - camX, y: player.y - camY }];
    for (let i = 0; i <= 90; i++) {
        const a = player.angle - fov / 2 + (fov * i) / 90;
        const cos = Math.cos(a), sin = Math.sin(a);
        let d = 0;
        while (d < maxDist) {
            d += 6;
            if (isWallAt(player.x + cos * d, player.y + sin * d)) { d += 8; break; }
        }
        pts.push({ x: player.x + cos * d - camX, y: player.y + sin * d - camY });
    }
    return pts;
}

function drawPlacedPropSprite(prop, sx, sy, now) {
    const cx = sx + TILE_SIZE / 2, cy = sy + TILE_SIZE / 2;
    if (prop.key === 'worn_rug') {
        wCtx.fillStyle = '#59332b'; wCtx.fillRect(sx + 4, sy + 7, TILE_SIZE - 8, TILE_SIZE - 14);
    } else if (prop.key === 'scrap_table') {
        wCtx.fillStyle = '#52493f'; wCtx.strokeStyle = '#877969'; wCtx.lineWidth = 2;
        wCtx.fillRect(sx + 5, sy + 8, TILE_SIZE - 10, TILE_SIZE - 16); wCtx.strokeRect(sx + 5, sy + 8, TILE_SIZE - 10, TILE_SIZE - 16);
    } else if (prop.key === 'slum_chair') {
        wCtx.fillStyle = '#474c52'; wCtx.fillRect(cx - 8, cy - 8, 16, 16);
    } else if (prop.key === 'storage_crate') {
        wCtx.fillStyle = '#634729'; wCtx.strokeStyle = '#9e7649'; wCtx.lineWidth = 2;
        wCtx.fillRect(sx + 6, sy + 6, TILE_SIZE - 12, TILE_SIZE - 12); wCtx.strokeRect(sx + 6, sy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
    } else if (prop.key === 'oil_lamp') {
        wCtx.fillStyle = '#ffd97d'; wCtx.beginPath(); wCtx.arc(cx, cy - 1, 4, 0, Math.PI * 2); wCtx.fill();
    } else if (prop.key === 'flickering_candle') {
        const fl = Math.sin(now * 0.025 + prop.id) * 0.8;
        wCtx.fillStyle = '#ffae34'; wCtx.beginPath(); wCtx.arc(cx + fl * 0.4, cy - 3, 2.5 + fl * 0.4, 0, Math.PI * 2); wCtx.fill();
    } else if (prop.key === 'potted_weed') {
        wCtx.fillStyle = '#6b7075'; wCtx.fillRect(cx - 5, cy, 10, 8);
        wCtx.strokeStyle = '#678c62'; wCtx.lineWidth = 2;
        wCtx.beginPath(); wCtx.moveTo(cx, cy); wCtx.lineTo(cx - 6, cy - 7); wCtx.moveTo(cx, cy); wCtx.lineTo(cx + 6, cy - 6); wCtx.stroke();
    }
}

function renderWorld(now) {
    if (!gameActive) return;
    if (worldCanvas.width !== window.innerWidth || worldCanvas.height !== window.innerHeight) {
        worldCanvas.width = window.innerWidth; worldCanvas.height = window.innerHeight;
    }
    const w = worldCanvas.width, h = worldCanvas.height;
    const tNow = now || performance.now();
    const dtSec = Math.min(0.25, (tNow - lastWeatherTick) / 1000);
    lastWeatherTick = tNow;

    updateWeatherAndDeals(dtSec);
    updatePlayer(dtSec);
    updateNPCs();
    updateBirds(tNow, w, h);

    const camX = player.x - w / 2, camY = player.y - h / 2;
    const zone = getCurrentZoneType();
    const district = getDistrictAt(player.x, player.y);

    wCtx.fillStyle = zone === 'warm_cave' ? '#181411' : (zone === 'aging_cave' ? '#151719' : `rgb(${district.fogRgb})`);
    wCtx.fillRect(0, 0, w, h);

    const visPoly = castVisionPolygon(camX, camY, zone, district);
    wCtx.save();
    wCtx.beginPath();
    wCtx.moveTo(visPoly[0].x, visPoly[0].y);
    for (let i = 1; i < visPoly.length; i++) wCtx.lineTo(visPoly[i].x, visPoly[i].y);
    wCtx.closePath();
    wCtx.clip();

    const sc = Math.max(0, Math.floor(camX / TILE_SIZE)), ec = Math.min(MAP_SIZE - 1, Math.ceil((camX + w) / TILE_SIZE));
    const sr = Math.max(0, Math.floor(camY / TILE_SIZE)), er = Math.min(MAP_SIZE - 1, Math.ceil((camY + h) / TILE_SIZE));

    for (let r = sr; r <= er; r++) {
        for (let c = sc; c <= ec; c++) {
            const sx = c * TILE_SIZE - camX, sy = r * TILE_SIZE - camY, tile = worldGrid[r][c];
            if (tile === 5 || tile === 3 || tile === 7) {
                wCtx.fillStyle = '#2d231b'; wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
            } else if (tile === 8 || tile === 9) {
                wCtx.fillStyle = '#1f2326'; wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
            } else {
                wCtx.fillStyle = '#18191b'; wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
            }

            if (tile === 1) { wCtx.fillStyle = '#332f2a'; wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE); }
            else if (tile === 2) { wCtx.fillStyle = '#3a3428'; wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE); wCtx.fillStyle = '#8fa372'; wCtx.fillRect(sx + 10, sy + 10, 9, 9); }
            else if (tile === 3) { wCtx.fillStyle = '#5c3f28'; wCtx.fillRect(sx + 6, sy + 4, TILE_SIZE - 12, TILE_SIZE - 8); wCtx.fillStyle = '#a8967d'; wCtx.fillRect(sx + 9, sy + 7, TILE_SIZE - 18, 10); }
            else if (tile === 7) { wCtx.fillStyle = '#364d3c'; wCtx.fillRect(sx + 9, sy + 5, TILE_SIZE - 18, TILE_SIZE - 10); }
            else if (tile === 9) { wCtx.fillStyle = '#3d3a36'; wCtx.fillRect(sx + 6, sy + 4, TILE_SIZE - 12, TILE_SIZE - 8); wCtx.fillStyle = '#5e5b56'; wCtx.fillRect(sx + 9, sy + 7, TILE_SIZE - 18, 10); }
            else if (tile === 4) {
                const cx = sx + TILE_SIZE / 2, cy = sy + TILE_SIZE / 2;
                wCtx.fillStyle = '#4a4435'; wCtx.beginPath(); wCtx.arc(cx - 4, cy + 3, 9, 0, Math.PI * 2); wCtx.arc(cx + 5, cy + 2, 8, 0, Math.PI * 2); wCtx.fill();
            } else if (tile === 6) {
                wCtx.fillStyle = '#1d3240'; wCtx.fillRect(sx + 5, sy + 6, TILE_SIZE - 10, TILE_SIZE - 12);
                wCtx.fillStyle = '#bfe6ff'; wCtx.font = 'bold 9px monospace'; wCtx.textAlign = 'center';
                wCtx.fillText('BOARD', sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 3);
            }
        }
    }

    placedProps.forEach(p => {
        const sx = p.tx * TILE_SIZE - camX, sy = p.ty * TILE_SIZE - camY;
        if (sx >= -60 && sy >= -60 && sx <= w + 60 && sy <= h + 60) drawPlacedPropSprite(p, sx, sy, tNow);
    });

    placedProps.forEach(p => {
        if (!p.lightRadius) return;
        const lx = (p.tx + 0.5) * TILE_SIZE - camX, ly = (p.ty + 0.5) * TILE_SIZE - camY;
        const rad = p.lightRadius * (p.lightStyle === 'candle' ? 1 + Math.sin(tNow * 0.02 + p.id) * 0.12 : 1);
        const g = wCtx.createRadialGradient(lx, ly, 4, lx, ly, rad);
        g.addColorStop(0, 'rgba(255, 195, 95, 0.32)'); g.addColorStop(1, 'rgba(255, 150, 50, 0)');
        wCtx.fillStyle = g; wCtx.beginPath(); wCtx.arc(lx, ly, rad, 0, Math.PI * 2); wCtx.fill();
    });

    npcs.forEach(npc => {
        const nx = npc.x - camX, ny = npc.y - camY;
        if (nx < -50 || ny < -50 || nx > w + 50 || ny > h + 50) return;
        drawCircleCharacter(nx, ny, 14, npc.angle, npc.color, false);
        wCtx.fillStyle = '#e2e2e2'; wCtx.font = 'bold 11px "Courier New", monospace'; wCtx.textAlign = 'center';
        wCtx.fillText(npc.name, nx, ny - 22);
    });

    wCtx.fillStyle = '#ffdf73';
    bullets.forEach(b => { wCtx.beginPath(); wCtx.arc(b.x - camX, b.y - camY, 2.5, 0, Math.PI * 2); wCtx.fill(); });

    if (zone === 'warm_cave') {
        const wg = wCtx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, district.caveVision);
        wg.addColorStop(0, 'rgba(255, 185, 110, 0.11)'); wg.addColorStop(1, 'rgba(24, 20, 17, 0.85)');
        wCtx.fillStyle = wg; wCtx.fillRect(0, 0, w, h);
    } else if (zone === 'aging_cave') {
        const ag = wCtx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 235);
        ag.addColorStop(0, 'rgba(130, 145, 160, 0.08)'); ag.addColorStop(1, 'rgba(18, 21, 24, 0.90)');
        wCtx.fillStyle = ag; wCtx.fillRect(0, 0, w, h);
    } else {
        const isDensityHere = weatherState.activeType === 'DENSITY' && district.name === weatherState.targetDistrictName;
        const sg = wCtx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, district.streetVision);
        sg.addColorStop(0, isDensityHere ? 'rgba(140, 45, 35, 0.18)' : `rgba(${district.fogRgb}, 0.06)`);
        sg.addColorStop(1, isDensityHere ? 'rgba(95, 30, 25, 0.98)' : `rgba(${district.fogRgb}, 0.97)`);
        wCtx.fillStyle = sg; wCtx.fillRect(0, 0, w, h);
    }

    wCtx.restore();

    drawCircleCharacter(w / 2, h / 2, player.radius, player.angle, '#dedede', true);

    if (zone === 'street') {
        birds.forEach(b => drawBird(b.sx, b.sy, b.angle, b.flapPhase, b.scale));
        if (weatherState.activeType === 'RAIN' && district.name === weatherState.targetDistrictName) {
            wCtx.strokeStyle = 'rgba(140, 185, 220, 0.45)';
            wCtx.lineWidth = 1.5;
            for (let i = 0; i < 45; i++) {
                const rx = (Math.random() * w), ry = (Math.random() * h);
                wCtx.beginPath(); wCtx.moveTo(rx, ry); wCtx.lineTo(rx - 4, ry + 14); wCtx.stroke();
            }
        }
    }

    gameAnimId = requestAnimationFrame(renderWorld);
}

function drawCircleCharacter(x, y, radius, angle, bodyColor, isPlayer) {
    wCtx.save();
    wCtx.translate(x, y);
    wCtx.rotate(angle);
    const swing = (isPlayer && player.swingTimer > 0) ? Math.sin(player.swingTimer * 0.6) * 7 : 0;
    wCtx.fillStyle = bodyColor; wCtx.strokeStyle = '#111'; wCtx.lineWidth = 2;
    wCtx.beginPath(); wCtx.arc(6, -radius - 3, 4.5, 0, Math.PI * 2); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(6 + swing, radius + 3, 4.5, 0, Math.PI * 2); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(0, 0, radius, 0, Math.PI * 2); wCtx.fill(); wCtx.stroke();
    wCtx.restore();
}

function launchSandbox(loadFromSave) {
    AudioSystem.stopAll();
    menuLayer.style.display = 'none';
    gameLayer.style.display = 'block';
    document.getElementById('mobile-controls').style.display = selectedUIMode === 'MOBILE UI' ? 'block' : 'none';

    if (loadFromSave && loadSavedProgress()) {
        showToast("Woke up from saved sleep!");
    } else {
        generateSlumWorld();
        showToast("Reach 50,000 Ɍ¥ & find a Communication Board! Sleep [E] in a bed to save.");
    }

    lastWeatherTick = performance.now();
    gameActive = true;
    checkKienAge();
    cancelAnimationFrame(gameAnimId);
    gameAnimId = requestAnimationFrame(renderWorld);
}

btnOffline.addEventListener('click', () => launchSandbox(false));
btnContinue.addEventListener('click', () => launchSandbox(true));

document.getElementById('btn-back-menu').addEventListener('click', () => {
    gameActive = false; AudioSystem.setWalking(false); cancelAnimationFrame(gameAnimId);
    gameLayer.style.display = 'none'; menuLayer.style.display = 'block';
    refreshContinueButton(); AudioSystem.playTrack('menu');
});
