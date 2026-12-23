// =========================================================================
// 0. BIRTHDAY FORM (LOCKED ONCE SUBMITTED) & AGE CHECKER
// =========================================================================
const birthFormLayer = document.getElementById('birth-form-layer');
const bdayMonthSelect = document.getElementById('bday-month');
const bdayDaySelect = document.getElementById('bday-day');
const submitBdayBtn = document.getElementById('submit-bday-btn');
const BDAY_LOCK_KEY = 'capitalismis_locked_bday_v1';

let userBirthMonth = 12, userBirthDay = 27, kienBaseAge = 15, birthdayCelebratedThisSession = false;

function loadLockedBirthday() {
    try {
        const p = JSON.parse(localStorage.getItem(BDAY_LOCK_KEY));
        if (p && p.month && p.day) { userBirthMonth = +p.month; userBirthDay = +p.day; return true; }
    } catch (e) {}
    return false;
}

function checkKienAge() {
    const now = new Date();
    const isBday = (now.getMonth() + 1 === userBirthMonth) && (now.getDate() === userBirthDay);
    const age = isBday ? kienBaseAge + 1 : kienBaseAge;
    document.getElementById('hud-age').textContent = age;
    document.getElementById('hud-bday-badge').textContent = isBday ? '[BIRTHDAY! +1 AGE]' : '';
    if (isBday && !birthdayCelebratedThisSession && typeof gameActive !== 'undefined' && gameActive) {
        birthdayCelebratedThisSession = true;
        showToast(`HAPPY BIRTHDAY! Kien aged up to ${age}!`);
    }
}
setInterval(checkKienAge, 15000);

submitBdayBtn.addEventListener('click', e => {
    e.preventDefault();
    userBirthMonth = +bdayMonthSelect.value || 12;
    userBirthDay = +bdayDaySelect.value || 27;
    try { localStorage.setItem(BDAY_LOCK_KEY, JSON.stringify({ month: userBirthMonth, day: userBirthDay })); } catch (err) {}
    bdayMonthSelect.disabled = true; bdayDaySelect.disabled = true;
    birthFormLayer.style.display = 'none';
    checkKienAge(); startCutscene();
});

// =========================================================================
// 1. MULTI-FORMAT AUDIO SYSTEM (INCLUDES AGINGAMBIENCE)
// =========================================================================
const AudioSystem = {
    tracks: {}, sfx: {}, currentEnv: null, walkingActive: false,
    makeAudio(name, loop) {
        const exts = ['mp3', 'wav', 'ogg', 'flac', 'm4a'], a = new Audio();
        a.loop = loop; let i = 0;
        const next = () => { if (i < exts.length) a.src = `SOUNDS/${name}.${exts[i++]}`; };
        a.addEventListener('error', next); next(); return a;
    },
    init() {
        [['intro','INTRO',0],['menu','MAINMENU',1],['outside','OUTSIDE',1],['inside','INSIDE',1],['aging','AGINGAMBIENCE',1],['walking','WALKING',1]]
            .forEach(([k,n,l]) => this.tracks[k] = this.makeAudio(n, !!l));
        [['digging','DIGGING'],['digTrash','DIGGINGTRASHPILE'],['money','MONEY'],['sleep','SLEEP'],['rare','RARE']]
            .forEach(([k,n]) => this.sfx[k] = this.makeAudio(n, false));
    },
    playTrack(k) {
        Object.entries(this.tracks).forEach(([id, a]) => { if (id !== k && id !== 'walking' && a) a.pause(); });
        const t = this.tracks[k];
        if (t && t.src) { if (k === 'intro' || k === 'menu') t.currentTime = 0; t.play().catch(() => {}); }
    },
    playSFX(k) { const s = this.sfx[k]; if (s && s.src) { s.currentTime = 0; s.play().catch(() => {}); } },
    setWalking(m) {
        const w = this.tracks.walking; if (!w || !w.src) return;
        if (m && !this.walkingActive) { this.walkingActive = true; w.play().catch(() => {}); }
        else if (!m && this.walkingActive) { this.walkingActive = false; w.pause(); }
    },
    syncZone(zone) {
        const env = zone === 'warm_cave' ? 'inside' : (zone === 'aging_cave' ? 'aging' : 'outside');
        if (this.currentEnv !== env) { this.currentEnv = env; this.playTrack(env); }
    },
    stopAll() { this.currentEnv = null; this.walkingActive = false; Object.values(this.tracks).forEach(a => a && a.pause()); }
};
AudioSystem.init();

// =========================================================================
// 2. CUTSCENE & MAIN MENU
// =========================================================================
const cutsceneLayer = document.getElementById('cutscene-layer'), menuLayer = document.getElementById('menu-layer'), gameLayer = document.getElementById('game-layer');
const visualFrame = document.getElementById('visual-frame'), sceneCanvas = document.getElementById('scene-canvas'), sCtx = sceneCanvas.getContext('2d');
const captionBox = document.getElementById('caption-box'), toast = document.getElementById('status-toast');
const btnOffline = document.getElementById('btn-offline'), btnContinue = document.getElementById('btn-continue');
const btnMobileUI = document.getElementById('ui-mobile'), btnPcUI = document.getElementById('ui-pc');

let selectedUIMode = 'PC UI', currentScene = 0, sceneTimer = null, sceneAnimId = null, cutsceneActive = false;
const SAVE_STORAGE_KEY = 'capitalismis_save_v1';

function refreshContinueButton() {
    let ok = false; try { ok = !!localStorage.getItem(SAVE_STORAGE_KEY); } catch (e) {}
    btnContinue.style.display = ok ? 'block' : 'none';
}

const scenes = [
    { text: "The world was consumed by capitalism..", duration: 3600, hasImage: true },
    { text: "Then, One day, it all fell..", duration: 3600, hasImage: true },
    { text: "And so, most of the rich people were set to be in the slums.", duration: 4000, hasImage: true },
    { text: "Vision down here is reduced to pure gray fog, and those who could afford it and keep it up, built higher.", duration: 4800, hasImage: true },
    { text: "Atleast, that's what I was told..", duration: 1200, hasImage: false, shake: true }
];
const particles = Array.from({ length: 35 }, () => ({ x: 170, y: 240, vx: (Math.random() - 0.5) * 1.5, vy: -2 - Math.random() * 2, size: 8 + Math.random() * 10, life: Math.random() }));

function drawSpinningDollar(time, fire) {
    const w = sceneCanvas.width, h = sceneCanvas.height, ang = (time * 0.0025) % 6.283;
    sCtx.fillStyle = fire ? '#160909' : '#0d110e'; sCtx.fillRect(0, 0, w, h);
    sCtx.save(); sCtx.translate(w / 2, h / 2 + (fire ? 15 : 0)); sCtx.rotate(fire ? 0.25 : 0);
    for (let i = 10; i >= 0; i--) {
        sCtx.save(); sCtx.translate((i - 5) * 2.2 * Math.sin(ang), i * 0.8); sCtx.scale(Math.max(0.12, Math.abs(Math.cos(ang))), 1);
        sCtx.font = 'bold 175px "Courier New", monospace'; sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle';
        sCtx.fillStyle = i === 0 ? (fire ? '#ff6a00' : '#43c962') : (fire ? '#5c1900' : '#184d25');
        sCtx.fillText('$', 0, 0); sCtx.restore();
    }
    sCtx.restore();
    if (fire) particles.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.life -= 0.025;
        if (p.life <= 0) { p.x = w / 2 + (Math.random() - 0.5) * 100; p.y = h / 2 + 70; p.life = 1; }
        sCtx.fillStyle = `rgba(255,${p.life > 0.5 ? 180 : 50},15,${p.life})`; sCtx.fillRect(p.x, p.y, p.size * p.life, p.size * p.life);
    });
}

function drawSlumTrashScene(time) {
    const w = sceneCanvas.width, h = sceneCanvas.height, digY = Math.sin(time * 0.008) * 6;
    sCtx.fillStyle = '#121212'; sCtx.fillRect(0, 0, w, h);
    sCtx.fillStyle = '#242a25'; sCtx.strokeStyle = '#4e544f'; sCtx.lineWidth = 3; sCtx.fillRect(85, 130, 170, 125); sCtx.strokeRect(85, 130, 170, 125);
    sCtx.fillStyle = '#262626'; sCtx.strokeStyle = '#9e9e9e'; sCtx.fillRect(145, 152, 48, 70); sCtx.strokeRect(145, 152, 48, 70);
    sCtx.fillRect(148, 222, 16, 62); sCtx.fillRect(174, 222, 16, 62);
    sCtx.beginPath(); sCtx.arc(169, 136 + digY * 0.4, 15, 0, 6.283); sCtx.fill(); sCtx.stroke();
}

function drawSplitSkyscraperFog() {
    const w = sceneCanvas.width, h = sceneCanvas.height, half = w / 2;
    sCtx.fillStyle = '#121820'; sCtx.fillRect(0, 0, half, h);
    sCtx.fillStyle = '#15191f'; sCtx.strokeStyle = '#6c7a89'; sCtx.fillRect(42, 45, 86, 295); sCtx.strokeRect(42, 45, 86, 295);
    sCtx.fillStyle = '#5a5a5a'; sCtx.fillRect(half, 0, half, h);
    for (let y = 0; y < h; y += 8) for (let x = half; x < w; x += 8) {
        const s = 75 + Math.floor(Math.random() * 65); sCtx.fillStyle = `rgb(${s},${s},${s})`; sCtx.fillRect(x, y, 8, 8);
    }
}

function sceneRenderLoop(now) {
    if (!cutsceneActive) return;
    if (currentScene === 0) drawSpinningDollar(now, false);
    else if (currentScene === 1) drawSpinningDollar(now, true);
    else if (currentScene === 2) drawSlumTrashScene(now);
    else if (currentScene === 3) drawSplitSkyscraperFog();
    sceneAnimId = requestAnimationFrame(sceneRenderLoop);
}

function playScene(idx) {
    if (idx >= scenes.length) { endCutscene(); return; }
    currentScene = idx; const sc = scenes[idx];
    visualFrame.style.display = sc.hasImage ? 'flex' : 'none'; captionBox.innerHTML = '';
    if (sc.shake) sc.text.split('').forEach((ch, i) => {
        const sp = document.createElement('span'); sp.textContent = ch === ' ' ? '\u00A0' : ch;
        sp.className = 'shake-char'; sp.style.animationDelay = `${(i % 5) * 0.03}s`; captionBox.appendChild(sp);
    }); else captionBox.textContent = sc.text;
    clearTimeout(sceneTimer); sceneTimer = setTimeout(() => playScene(idx + 1), sc.duration);
}

function endCutscene() {
    cutsceneActive = false; clearTimeout(sceneTimer); cancelAnimationFrame(sceneAnimId);
    cutsceneLayer.style.display = 'none'; menuLayer.style.display = 'block';
    refreshContinueButton(); AudioSystem.playTrack('menu');
}

function startCutscene() {
    cutsceneActive = true; gameActive = false;
    gameLayer.style.display = 'none'; menuLayer.style.display = 'none'; cutsceneLayer.style.display = 'flex';
    AudioSystem.playTrack('intro'); playScene(0); sceneAnimId = requestAnimationFrame(sceneRenderLoop);
}

function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(toast._timer); toast._timer = setTimeout(() => toast.classList.remove('show'), 2900);
}

document.getElementById('skip-btn').addEventListener('click', endCutscene);
document.getElementById('replay-btn').addEventListener('click', startCutscene);
btnMobileUI.addEventListener('click', () => { selectedUIMode = 'MOBILE UI'; btnMobileUI.classList.add('active'); btnPcUI.classList.remove('active'); });
btnPcUI.addEventListener('click', () => { selectedUIMode = 'PC UI'; btnPcUI.classList.add('active'); btnMobileUI.classList.remove('active'); });
if (window.innerWidth <= 720) btnMobileUI.click();

if (loadLockedBirthday()) {
    birthFormLayer.style.display = 'none'; menuLayer.style.display = 'block';
    refreshContinueButton(); checkKienAge();
}

// Inject SlumberMaps tab into Shone modal dynamically (keeps index.html 100% compatible)
const shoneTabsEl = document.querySelector('.shone-tabs');
if (shoneTabsEl && !shoneTabsEl.querySelector('[data-tab="maps"]')) {
    const mapTabBtn = document.createElement('button');
    mapTabBtn.className = 'action-mini-btn shone-tab';
    mapTabBtn.dataset.tab = 'maps';
    mapTabBtn.textContent = 'SLUMBERMAPS';
    shoneTabsEl.appendChild(mapTabBtn);
}

// =========================================================================
// 3. DISTRICTS, HOSTILITY, DELIVERIES, BREACHING & WORLD STATE
// =========================================================================
const worldCanvas = document.getElementById('world-canvas'), wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44, MAP_SIZE = 64, MAX_SLOTS = 18, BOTTLE_CAPACITY = 5, DROPPED_TTL_SEC = 250;

let worldGrid = [], wallHP = {}, placedProps = [], droppedItems = [], activeCrateProp = null;
let npcs = [], bullets = [], birds = [], lastBirdCheckTime = 0, gameActive = false, gameAnimId = null;
let districts = [], currentDistrictKey = '', activeDelivery = null, availableContracts = [];

const DISTRICT_ADJ = ["Foggy", "Outer", "Ash", "Hollow", "Bleak", "Soot", "Grim", "Lower", "Rusty", "Pale", "Silent", "Damp"];
const DISTRICT_CITY = ["Lin", "Tigrad", "Vorsk", "Kholm", "Mire", "Grad", "Belk", "Zarya", "Narrows", "Basin", "Trench", "Gora"];

let weatherState = {
    countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0,
    targetDistrictName: '', nextType: 'DENSITY', nextDistrictName: '', convertedCaveCoords: []
};
let lastWeatherTick = performance.now();

function getDistrictAt(px, py) {
    const qx = px >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0, qy = py >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    return districts.find(d => d.qx === qx && d.qy === qy) || districts[0];
}

function scheduleNextWeather() {
    if (!districts.length) return;
    weatherState.nextDistrictName = districts[Math.floor(Math.random() * districts.length)].name;
    weatherState.nextType = Math.random() < 0.65 ? 'DENSITY' : 'RAIN';
}

function triggerWeatherEvent() {
    weatherState.activeType = weatherState.nextType;
    weatherState.targetDistrictName = weatherState.nextDistrictName;
    weatherState.activeRemainingSec = 60;
    weatherState.seepProgress = 0;
    weatherState.convertedCaveCoords = [];

    if (weatherState.activeType === 'DENSITY') {
        for (let y = 2; y < MAP_SIZE - 2; y++) for (let x = 2; x < MAP_SIZE - 2; x++) {
            if (worldGrid[y][x] === 5 && Math.random() < 0.90) { worldGrid[y][x] = 8; weatherState.convertedCaveCoords.push({ x, y }); }
        }
        if (getDistrictAt(player.x, player.y).name === weatherState.targetDistrictName) {
            showToast(`DENSITY FOG IS SEEPING INTO ${weatherState.targetDistrictName.toUpperCase()} — GET OUT!!`);
        }
    }
    scheduleNextWeather();
}

function endWeatherEvent() {
    weatherState.convertedCaveCoords.forEach(({ x, y }) => { if (worldGrid[y][x] === 8) worldGrid[y][x] = 5; });
    weatherState.convertedCaveCoords = []; weatherState.activeType = null; weatherState.activeRemainingSec = 0;
    weatherState.seepProgress = 0; weatherState.countdownSec = 300;
}

function generateDistricts() {
    const used = new Set();
    const makeName = () => {
        let c = '';
        do { c = `${DISTRICT_ADJ[Math.floor(Math.random() * DISTRICT_ADJ.length)]} ${DISTRICT_CITY[Math.floor(Math.random() * DISTRICT_CITY.length)]}`; } while (used.has(c));
        used.add(c); return c;
    };
    districts = [
        { qx: 0, qy: 0, name: makeName(), streetVision: 235, caveVision: 335, fogRgb: '36, 38, 41', hostile: false },
        { qx: 1, qy: 0, name: makeName(), streetVision: 170, caveVision: 310, fogRgb: '44, 46, 50', hostile: Math.random() < 0.45 },
        { qx: 0, qy: 1, name: makeName(), streetVision: 295, caveVision: 360, fogRgb: '30, 33, 36', hostile: Math.random() < 0.45 },
        { qx: 1, qy: 1, name: makeName(), streetVision: 205, caveVision: 325, fogRgb: '40, 39, 37', hostile: true }
    ];
}

const player = { x: 0, y: 0, radius: 14, angle: 0, baseSpeed: 3.65, speed: 3.65, rubleans: 0, health: 100, hunger: 100, thirst: 100, equippedId: null, swingTimer: 0, fireCooldown: 0 };
let inventory = [], selectedItemUid = null, uidCounter = 1, craftSlotA = null, craftSlotB = null, activeShoneTab = 'weather', localTrades = [], myPostedDeals = [];

const ITEM_TEMPLATES = [
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'scrap_knife', name: 'Scrap Knife', slots: 1, category: 'melee', damage: 42, value: 40, shopPrice: 65, desc: 'Sharp jagged blade for silent close-quarters defense.' },
    { key: 'scrap_shield', name: 'Scrap Shield', slots: 3, category: 'shield', value: 65, shopPrice: 105, desc: 'Riveted sheet-metal shield. Hold to block front attacks & gunfire.' },
    { key: 'wall_kit', name: 'Slum Wall Kit', slots: 2, category: 'wall_builder', value: 24, shopPrice: 40, desc: 'Reinforced rubble & rebar. Hold & click to build solid slum walls.' },
    { key: 'courier_parcel', name: 'Sealed Courier Parcel', slots: 2, category: 'parcel', value: 260, desc: 'Locked contract cargo. Deliver to target NPC—or break open/sell to betray them.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds up to 5 Solids OR 5 Liquids (never both).' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out. Sleep [E] to save progress.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to place bed. Sleep [E] to save & restore health.' },
    { key: 'shone_crafted', name: 'Jury-Rigged Shone', slots: 1, category: 'phone', value: 200, desc: 'Offbrand slum phone. Opens Weather, SlumberMaps, Local Trades & Deals [P].' },
    { key: 'shone_original', name: 'Original Shone', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Factory pre-collapse Shone handset. Opens Weather, SlumberMaps, Trades & Deals [P].' },
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Welded-sheet table. Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Metal folding chair. Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed floor rug. Hold & click to place.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Storage crate. Place & press [E] to stash up to 12 items.' },
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Brass oil lamp (UniverShop). Steady warm light in caves.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Tallow candle (UniverShop). Soft flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy gray-green weed in a tin can (UniverShop).' },
    { key: 'water', name: 'Murky Water (1L)', slots: 1, category: 'liquid', thirstRestore: 32, hungerRestore: 0, value: 8, shopPrice: 15, desc: 'Drinkable water (+32 Thirst).' },
    { key: 'tea', name: 'Cold Slum Tea', slots: 1, category: 'liquid', thirstRestore: 45, hungerRestore: 5, value: 16, shopPrice: 28, desc: 'Bitter brewed herbs (+45 Thirst, +5 Hunger).' },
    { key: 'shake', name: 'Protein Shake', slots: 2, category: 'liquid', thirstRestore: 55, hungerRestore: 40, value: 65, shopPrice: 110, desc: 'Pre-fall nutrition shake (+55 Thirst, +40 Hunger).' },
    { key: 'ration', name: 'Stale Ration', slots: 1, category: 'solid', hungerRestore: 35, thirstRestore: -4, value: 12, shopPrice: 22, desc: 'Dry survival brick (+35 Hunger, -4 Thirst).' },
    { key: 'tincan', name: 'Canned Beans', slots: 1, category: 'solid', hungerRestore: 48, thirstRestore: 8, value: 22, shopPrice: 38, desc: 'Pre-collapse tin (+48 Hunger, +8 Thirst).' },
    { key: 'jerky', name: 'Mystery Jerky', slots: 1, category: 'solid', hungerRestore: 28, thirstRestore: -6, value: 15, shopPrice: 26, desc: 'Salted dried meat (+28 Hunger, -6 Thirst).' },
    { key: 'scrap', name: 'Slum Scrap', slots: 2, category: 'solid', value: 14, desc: 'Salvaged metal & wiring.' },
    { key: 'ore', name: 'Compressed Alloy', slots: 2, category: 'solid', value: 34, desc: 'Dense alloy mined from slum walls.' },
    { key: 'watch', name: 'Broken Gold Watch', slots: 1, category: 'solid', value: 130, desc: 'Pre-fall luxury relic.' },
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics. Combines with a 5L Bottle.' },
    { key: 'scrap_pistol', name: 'Scrap Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_scrap_pistol', pellets: 1, damage: 38, spread: 0.04, cooldown: 18, value: 160, shopPrice: 240, desc: 'Handmade single-shot pistol.' },
    { key: 'solid_pistol', name: 'Solid Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_solid_pistol', pellets: 1, damage: 52, spread: 0.02, cooldown: 14, value: 320, shopPrice: 480, desc: 'Pre-fall machined sidearm.' },
    { key: 'scrap_shotty', name: 'Scrap Shotty', slots: 4, category: 'gun', ammoKey: 'ammo_scrap_shotty', pellets: 5, damage: 24, spread: 0.24, cooldown: 34, value: 450, shopPrice: 680, desc: 'Crude pipe shotgun firing 5-pellet spreads.' },
    { key: 'solid_rifle', name: 'Solid Automatic Rifle', slots: 5, category: 'gun', ammoKey: 'ammo_solid_rifle', pellets: 1, damage: 45, spread: 0.05, cooldown: 7, value: 850, shopPrice: 1250, desc: 'Heavy pre-collapse auto-rifle.' },
    { key: 'ammo_scrap_pistol', name: 'Scrap Pistol Ammo', slots: 1, category: 'ammo', count: 12, value: 15, shopPrice: 25, desc: '12 crude rounds for Scrap Pistol.' },
    { key: 'ammo_solid_pistol', name: 'Solid Pistol Ammo', slots: 1, category: 'ammo', count: 15, value: 28, shopPrice: 45, desc: '15 factory rounds for Solid Pistol.' },
    { key: 'ammo_scrap_shotty', name: 'Scrap Shotty Shells', slots: 1, category: 'ammo', count: 8, value: 35, shopPrice: 55, desc: '8 scrap shells for Scrap Shotty.' },
    { key: 'ammo_solid_rifle', name: 'Solid Rifle Rounds', slots: 2, category: 'ammo', count: 30, value: 60, shopPrice: 95, desc: '30 high-velocity rounds for Solid Rifle.' }
];

const NPC_FIRST = ["Vanya", "Miro", "Sora", "Kael", "Dima", "Zed", "Talia", "Bram", "Niko", "Luka", "Rina", "Oleg"];
const NPC_LAST = ["Ash", "Grime", "Rust", "Fogwalker", "Cinder", "Scrap", "Haze", "Vein", "Dust", "Soot"];
const WANDERER_LINES = [
    "Check SlumberMaps on your Shone before crossing into another district—some sectors turned hostile.",
    "Careful digging tunnels: if a cave connects two street openings, fog pours in and it becomes a street.",
    "Save up 50,000 Rubleans and reach a Communication Board to leave the slums.",
    "Never steal a courier parcel unless you're ready for an entire district to hunt you down."
];

const getUsedSlots = () => inventory.reduce((s, i) => s + i.slots, 0);

function addItemToBag(key, extra = {}) {
    const tpl = ITEM_TEMPLATES.find(t => t.key === key);
    if (!tpl) return false;
    if (getUsedSlots() + tpl.slots > MAX_SLOTS) { showToast(`Bag full! Need ${tpl.slots} slots (${getUsedSlots()}/${MAX_SLOTS}).`); return false; }
    inventory.push({ uid: uidCounter++, ...JSON.parse(JSON.stringify(tpl)), storedMode: null, storedItems: [], ...extra });
    updateHUD(); return true;
}

function carveCaveRoom(cx, cy, hw, hh, door, floor = 5) {
    for (let y = cy - hh; y <= cy + hh; y++) for (let x = cx - hw; x <= cx + hw; x++) if (y > 2 && y < MAP_SIZE - 3 && x > 2 && x < MAP_SIZE - 3) worldGrid[y][x] = floor;
    if (door === 'right') worldGrid[cy][cx + hw + 1] = floor;
    else if (door === 'left') worldGrid[cy][cx - hw - 1] = floor;
    else if (door === 'down') worldGrid[cy + hh + 1][cx] = floor;
    else if (door === 'up') worldGrid[cy - hh - 1][cx] = floor;
}

function generateLocalTrades() {
    const pool = [
        { offerKey: 'watch', price: 110, seller: 'Miro Ash' }, { offerKey: 'circuit', price: 80, seller: 'Sora Vein' },
        { offerKey: 'pickaxe', price: 65, seller: 'Dima Rust' }, { offerKey: 'scrap_shield', price: 90, seller: 'Talia Soot' },
        { offerKey: 'scrap_knife', price: 55, seller: 'Zed Grime' }, { offerKey: 'wall_kit', price: 32, seller: 'Oleg Haze' }
    ].sort(() => Math.random() - 0.5);
    localTrades = pool.slice(0, 3).map((t, i) => ({ id: i + 1, ...t }));
}

function generateContracts() {
    const recipients = npcs.filter(n => n.npcType !== 'wanderer');
    if (recipients.length < 2) return;
    availableContracts = [];
    for (let i = 0; i < 3; i++) {
        const target = recipients[(i * 3 + Math.floor(Math.random() * 2)) % recipients.length];
        const dist = getDistrictAt(target.x, target.y);
        const reward = dist.hostile ? 480 + Math.floor(Math.random() * 240) : 260 + Math.floor(Math.random() * 140);
        availableContracts.push({
            id: uidCounter++,
            targetNpcId: target.id,
            targetName: target.name,
            targetRole: target.role,
            targetDistrict: dist.name,
            throughHostile: dist.hostile || districts.some(d => d.hostile),
            x: target.x,
            y: target.y,
            reward
        });
    }
}

function triggerDeliveryBetrayal(reasonMsg) {
    if (!activeDelivery) return;
    const targetDist = districts.find(d => d.name === activeDelivery.targetDistrict) || getDistrictAt(activeDelivery.x, activeDelivery.y);
    if (targetDist) targetDist.hostile = true;
    npcs.forEach(n => {
        if (n.npcType === 'wanderer' && getDistrictAt(n.x, n.y).name === targetDist.name) {
            n.hostile = true;
            n.role = 'HOSTILE SCAVENGER';
            n.color = '#d9534f';
        }
    });
    showToast(`CONSEQUENCE: ${reasonMsg} ${targetDist.name.toUpperCase()} IS NOW HOSTILE!`);
    activeDelivery = null;
}

// Cave-to-Street Breaching: if a cave connects to >=2 separate street openings, it becomes a street
function checkCaveStreetBreach(startTx, startTy) {
    if (![5, 8].includes(worldGrid[startTy][startTx])) return;
    const visited = new Set([`${startTx},${startTy}`]);
    const queue = [{ x: startTx, y: startTy }];
    const caveCells = [];
    const streetContacts = new Set();

    while (queue.length > 0) {
        const cur = queue.shift();
        caveCells.push(cur);
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx, dy]) => {
            const nx = cur.x + dx, ny = cur.y + dy;
            if (nx < 0 || ny < 0 || nx >= MAP_SIZE || ny >= MAP_SIZE) return;
            const t = worldGrid[ny][nx];
            if (t === 0 || t === 4 || t === 6) streetContacts.add(`${nx},${ny}`);
            else if ([3, 5, 7, 8, 9].includes(t)) {
                const k = `${nx},${ny}`;
                if (!visited.has(k)) { visited.add(k); queue.push({ x: nx, y: ny }); }
            }
        });
    }

    if (streetContacts.size >= 2) {
        caveCells.forEach(({ x, y }) => {
            if (worldGrid[y][x] === 5 || worldGrid[y][x] === 8) worldGrid[y][x] = 0;
        });
        showToast("TUNNEL BREACHED TO STREET! Fog pours in—cave warmth lost.");
    }
}

function generateSlumWorld() {
    generateDistricts();
    worldGrid = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill(1));
    wallHP = {}; placedProps = []; droppedItems = []; activeCrateProp = null; npcs = []; bullets = []; birds = []; myPostedDeals = []; activeDelivery = null;
    generateLocalTrades();
    weatherState = { countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0, targetDistrictName: '', nextType: 'DENSITY', nextDistrictName: '', convertedCaveCoords: [] };
    scheduleNextWeather();

    const sx = 8, sy = 8;
    carveCaveRoom(sx, sy, 2, 2, 'right', 5); worldGrid[sy - 1][sx - 1] = 3;
    player.x = (sx + 0.5) * TILE_SIZE; player.y = (sy + 0.5) * TILE_SIZE; player.angle = 0;
    player.rubleans = 0; player.health = 100; player.hunger = 100; player.thirst = 100; player.equippedId = null; currentDistrictKey = '';

    [12, 24, 38, 50].forEach(c => { for (let y = 5; y <= 56; y++) { worldGrid[y][c] = 0; worldGrid[y][c + 1] = 0; } });
    [8, 22, 36, 50].forEach(r => { for (let x = 12; x <= 55; x++) { worldGrid[r][x] = 0; worldGrid[r + 1][x] = 0; } });
    worldGrid[sy + 1][12] = 4;
    worldGrid[7][15] = 6; worldGrid[21][41] = 6; worldGrid[35][15] = 6; worldGrid[49][41] = 6;

    const caves = [
        { cx: 18, cy: 5, hw: 2, hh: 1, door: 'down', type: 'broker' }, { cx: 31, cy: 5, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 44, cy: 11, hw: 2, hh: 1, door: 'up', type: 'gunshop' }, { cx: 18, cy: 19, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 31, cy: 25, hw: 2, hh: 1, door: 'up', type: 'broker' }, { cx: 44, cy: 33, hw: 2, hh: 1, door: 'down', type: 'gunshop' },
        { cx: 18, cy: 39, hw: 2, hh: 1, door: 'up', type: 'broker' }, { cx: 31, cy: 47, hw: 2, hh: 1, door: 'down', type: 'univershop' },
        { cx: 44, cy: 47, hw: 2, hh: 1, door: 'down', type: 'broker' }
    ];
    const brokerRarePool = ['shone_crafted', 'scrap_pistol', 'solid_pistol', 'scrap_shotty', 'watch', 'circuit'];

    caves.forEach((c, i) => {
        carveCaveRoom(c.cx, c.cy, c.hw, c.hh, c.door, 5);
        const name = `${NPC_FIRST[Math.floor(Math.random() * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(Math.random() * NPC_LAST.length)]}`;
        const hx = (c.cx + 0.5) * TILE_SIZE, hy = (c.cy + 0.5) * TILE_SIZE;
        let rareOffers = [];
        if (c.type === 'broker' && Math.random() < (1 / 7)) rareOffers = [...brokerRarePool].sort(() => Math.random() - 0.5).slice(0, 3);
        npcs.push({
            id: `${c.type}_${i}`, name, role: c.type === 'broker' ? 'EXCHANGE BROKER' : (c.type === 'gunshop' ? 'GUN SHOP' : 'UNIVERSHOP'),
            npcType: c.type, caveBounds: { minX: c.cx - c.hw, maxX: c.cx + c.hw, minY: c.cy - c.hh, maxY: c.cy + c.hh },
            rareOffers, hasRareScrapGun: Math.random() < 0.35, rareGunKey: Math.random() < 0.65 ? 'scrap_pistol' : 'scrap_shotty',
            homeX: hx, homeY: hy, x: hx, y: hy, angle: Math.random() * 6.283, moveTimer: 40, isMoving: false, hp: 100, hostile: false,
            color: c.type === 'broker' ? '#e0a952' : (c.type === 'gunshop' ? '#c95b5b' : '#6ec49c')
        });
    });

    const agingCaves = [{ cx: 18, cy: 13, door: 'up' }, { cx: 31, cy: 17, door: 'down' }, { cx: 44, cy: 27, door: 'up' }, { cx: 18, cy: 45, door: 'down' }, { cx: 44, cy: 41, door: 'up' }];
    const freeFurn = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];
    agingCaves.forEach((ac, i) => {
        carveCaveRoom(ac.cx, ac.cy, 2, 1, ac.door, 8); worldGrid[ac.cy - 1][ac.cx - 2] = 9;
        const fTpl = ITEM_TEMPLATES.find(t => t.key === freeFurn[i % freeFurn.length]);
        placedProps.push({ id: uidCounter++, tx: ac.cx + 1, ty: ac.cy, key: fTpl.key, name: fTpl.name, slots: fTpl.slots, solidBlock: !!fTpl.solidBlock, isStorage: !!fTpl.isStorage, storedItems: [] });
    });

    const streetTiles = [];
    for (let y = 5; y <= 56; y++) for (let x = 12; x <= 55; x++) if (worldGrid[y][x] === 0 && Math.hypot(x - 12, y - 8) > 3) streetTiles.push({ x, y });
    streetTiles.sort(() => Math.random() - 0.5);
    for (let i = 0; i < Math.min(36, streetTiles.length); i++) worldGrid[streetTiles[i].y][streetTiles[i].x] = 4;
    for (let i = 36; i < Math.min(50, streetTiles.length); i++) {
        const t = streetTiles[i], hx = (t.x + 0.5) * TILE_SIZE, hy = (t.y + 0.5) * TILE_SIZE;
        const dist = getDistrictAt(hx, hy);
        const isHostile = dist.hostile && Math.random() < 0.65;
        npcs.push({
            id: `w_${i}`, name: `${NPC_FIRST[Math.floor(Math.random() * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(Math.random() * NPC_LAST.length)]}`,
            role: isHostile ? 'HOSTILE SCAVENGER' : 'SLUM SCAVENGER', npcType: 'wanderer',
            homeX: hx, homeY: hy, x: hx, y: hy, angle: Math.random() * 6.283, moveTimer: 30, isMoving: true,
            hp: isHostile ? 85 : 100, hostile: isHostile, attackCd: 0,
            color: isHostile ? '#d9534f' : '#7da2b8'
        });
    }
    for (let y = 3; y < MAP_SIZE - 3; y++) for (let x = 3; x < MAP_SIZE - 3; x++) if (worldGrid[y][x] === 1 && Math.random() < 0.14) worldGrid[y][x] = 2;

    generateContracts();
    inventory = []; selectedItemUid = null; saveGameProgress(); checkKienAge(); updateHUD();
}

// =========================================================================
// 4. SAVE / LOAD & DEATH PENALTY
// =========================================================================
function saveGameProgress() {
    try {
        const gridSnap = worldGrid.map(r => [...r]);
        weatherState.convertedCaveCoords.forEach(({ x, y }) => { if (gridSnap[y] && gridSnap[y][x] === 8) gridSnap[y][x] = 5; });
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({
            worldGrid: gridSnap, placedProps, droppedItems, npcs, districts, localTrades, myPostedDeals, activeDelivery, availableContracts,
            player: { x: player.x, y: player.y, angle: player.angle, rubleans: player.rubleans, health: player.health, hunger: player.hunger, thirst: player.thirst, equippedId: player.equippedId },
            inventory, uidCounter, userBirthMonth, userBirthDay
        }));
        refreshContinueButton(); return true;
    } catch (e) { return false; }
}

function loadSavedProgress() {
    try {
        const d = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY));
        if (!d || !d.worldGrid || !d.player) return false;
        worldGrid = d.worldGrid; placedProps = d.placedProps || []; droppedItems = d.droppedItems || []; activeCrateProp = null;
        npcs = (d.npcs || []).map(n => ({ homeX: n.x, homeY: n.y, moveTimer: 40, isMoving: n.npcType === 'wanderer', hp: 100, hostile: false, attackCd: 0, ...n }));
        districts = d.districts || []; if (!districts.length) generateDistricts();
        localTrades = d.localTrades || []; myPostedDeals = d.myPostedDeals || [];
        activeDelivery = d.activeDelivery || null; availableContracts = d.availableContracts || [];
        if (!availableContracts.length) generateContracts();
        Object.assign(player, d.player); if (player.health === undefined) player.health = 100;
        inventory = d.inventory || []; uidCounter = d.uidCounter || 1; wallHP = {}; bullets = []; birds = []; currentDistrictKey = '';
        weatherState = { countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0, targetDistrictName: '', nextType: 'DENSITY', nextDistrictName: '', convertedCaveCoords: [] };
        scheduleNextWeather(); checkKienAge(); updateHUD(); return true;
    } catch (e) { return false; }
}

function handlePlayerDeath(cause) {
    let rx = 8.5 * TILE_SIZE, ry = 8.5 * TILE_SIZE;
    try { const s = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY)); if (s && s.player) { rx = s.player.x; ry = s.player.y; } } catch (e) {}
    endWeatherEvent(); player.x = rx; player.y = ry; player.health = 75; player.hunger = 65; player.thirst = 65;
    let pen = 'Woke up with nothing left to take.';
    if (player.rubleans >= 100) { player.rubleans -= 100; pen = 'Lost 100 Rubleans while unconscious.'; }
    else if (inventory.length > 0) {
        let bi = 0; for (let i = 1; i < inventory.length; i++) if (inventory[i].value > inventory[bi].value) bi = i;
        const lost = inventory.splice(bi, 1)[0]; if (player.equippedId === lost.uid) player.equippedId = null;
        pen = `Couldn't pay 100 Ɍ¥—scavengers took your ${lost.name}.`;
    }
    saveGameProgress(); updateHUD(); showToast(`YOU PASSED OUT (${cause})! Back at last sleep. ${pen}`);
}

function getCurrentZoneType() {
    const tx = Math.floor(player.x / TILE_SIZE), ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 'street';
    const t = worldGrid[ty][tx];
    return (t === 5 || t === 3 || t === 7) ? 'warm_cave' : ((t === 8 || t === 9) ? 'aging_cave' : 'street');
}

const hasShonePhone = () => inventory.some(i => i.key === 'shone_crafted' || i.key === 'shone_original');

function updateHUD() {
    const zone = getCurrentZoneType();
    AudioSystem.syncZone(zone);
    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) showToast(`Entered District: ${dist.name.toUpperCase()}${dist.hostile ? ' [HOSTILE SECTOR]' : ''}`);
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}${dist.hostile ? ' [HOSTILE]' : ''}`;

    const zoneEl = document.getElementById('hud-zone');
    zoneEl.textContent = zone === 'warm_cave' ? 'INDOOR: SLUM CAVE (WARM)' : (zone === 'aging_cave' ? 'INDOOR: AGING CAVE (COLD / WEIRD)' : 'OUTSIDE: FOGGY STREET');
    zoneEl.className = 'hud-zone ' + (zone === 'warm_cave' ? 'zone-cave' : (zone === 'aging_cave' ? 'zone-aging' : 'zone-street'));
    document.getElementById('hud-weather-alert').style.display = 'none';

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;
    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    document.getElementById('bar-hunger').style.width = `${Math.max(0, Math.min(100, player.hunger))}%`;
    document.getElementById('bar-thirst').style.width = `${Math.max(0, Math.min(100, player.thirst))}%`;
    document.getElementById('btn-open-shone').style.display = hasShonePhone() ? 'inline-block' : 'none';

    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') {
        const ammo = inventory.filter(a => a.key === eq.ammoKey).reduce((s, a) => s + (a.count || 0), 0);
        document.getElementById('hud-hand-item').textContent = `${eq.name} [${ammo}]`;
    } else document.getElementById('hud-hand-item').textContent = eq ? eq.name : 'Bare Hands';
}

// =========================================================================
// 5. ACTIONS: DIGGING, WALL BUILDING, KNIFE/SHIELD, GUNS & PROPS
// =========================================================================
function primaryHandAction() {
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') fireEquippedGun(eq);
    else if (eq && eq.category === 'melee') swingMeleeWeapon(eq);
    else if (eq && eq.category === 'shield') { player.swingTimer = 8; showToast("Scrap Shield raised—blocking front attacks!"); }
    else if (eq && eq.category === 'wall_builder') buildSlumWall(eq);
    else if (eq && eq.category === 'bed') placeEquippedBed(eq);
    else if (eq && eq.category === 'prop') placeEquippedProp(eq);
    else if (eq && eq.category === 'phone') openShonePhone();
    else digWallInFront();
}

function swingMeleeWeapon(knife) {
    player.swingTimer = 10;
    const hitX = player.x + Math.cos(player.angle) * 34, hitY = player.y + Math.sin(player.angle) * 34;
    for (let i = npcs.length - 1; i >= 0; i--) {
        const n = npcs[i];
        if (Math.hypot(n.x - hitX, n.y - hitY) < 34) {
            n.hp -= knife.damage;
            if (!n.hostile) { n.hostile = true; n.role = 'HOSTILE SCAVENGER'; n.color = '#d9534f'; }
            if (n.hp <= 0) {
                npcs.splice(i, 1);
                droppedItems.push({ id: uidCounter++, x: n.x, y: n.y, item: { uid: uidCounter++, ...ITEM_TEMPLATES.find(t => t.key === 'scrap'), storedMode: null, storedItems: [] }, ttlSec: DROPPED_TTL_SEC });
                showToast(`Defeated ${n.name} with Scrap Knife!`);
            } else showToast(`Slashed ${n.name} (${n.hp} HP left)!`);
            return;
        }
    }
    digWallInFront();
}

function buildSlumWall(kit) {
    const tx = Math.floor((player.x + Math.cos(player.angle) * 38) / TILE_SIZE), ty = Math.floor((player.y + Math.sin(player.angle) * 38) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    if (![0, 5, 8].includes(worldGrid[ty][tx])) { showToast("Can only build walls on open floor tiles!"); return; }
    if (tx === Math.floor(player.x / TILE_SIZE) && ty === Math.floor(player.y / TILE_SIZE)) { showToast("Step back before building a wall here!"); return; }
    worldGrid[ty][tx] = 1;
    inventory = inventory.filter(i => i.uid !== kit.uid);
    player.equippedId = null;
    updateHUD();
    showToast("Built reinforced Slum Wall!");
}

function placeEquippedBed(bed) {
    const tx = Math.floor((player.x + Math.cos(player.angle) * 37) / TILE_SIZE), ty = Math.floor((player.y + Math.sin(player.angle) * 37) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    if (![0, 5, 8].includes(worldGrid[ty][tx])) { showToast("Clear floor space required to place a bed!"); return; }
    worldGrid[ty][tx] = bed.tileType;
    inventory = inventory.filter(i => i.uid !== bed.uid); player.equippedId = null; updateHUD();
    showToast(`Placed ${bed.name}! Press [E] near it to sleep & save.`);
}

function placeEquippedProp(prop) {
    const tx = Math.floor((player.x + Math.cos(player.angle) * 37) / TILE_SIZE), ty = Math.floor((player.y + Math.sin(player.angle) * 37) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    if (![0, 5, 8].includes(worldGrid[ty][tx])) { showToast("Clear floor space required!"); return; }
    const ex = placedProps.filter(p => p.tx === tx && p.ty === ty);
    const hasSurf = ex.some(p => p.key === 'scrap_table' || p.key === 'worn_rug');
    if (ex.length > 0 && !(hasSurf && prop.slots === 1 && ex.length === 1)) { showToast("Tile occupied!"); return; }
    placedProps.push({ id: uidCounter++, tx, ty, key: prop.key, name: prop.name, slots: prop.slots, solidBlock: !!prop.solidBlock, isStorage: !!prop.isStorage, lightRadius: prop.lightRadius || 0, lightStyle: prop.lightStyle || null, storedItems: prop.storedItems || [] });
    inventory = inventory.filter(i => i.uid !== prop.uid); player.equippedId = null; updateHUD();
    showToast(`Placed ${prop.name}! Press [E] near it to interact or pick up.`);
}

function fireEquippedGun(gun) {
    if (player.fireCooldown > 0) return;
    const ammo = inventory.find(a => a.key === gun.ammoKey && a.count > 0);
    if (!ammo) { showToast("Out of ammo!"); return; }
    ammo.count--; if (ammo.count <= 0) inventory = inventory.filter(i => i.uid !== ammo.uid);
    player.fireCooldown = gun.cooldown; player.swingTimer = 6;
    for (let p = 0; p < gun.pellets; p++) {
        const a = player.angle + (Math.random() - 0.5) * gun.spread;
        bullets.push({ x: player.x + Math.cos(player.angle) * 18, y: player.y + Math.sin(player.angle) * 18, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, damage: gun.damage || 35, fromPlayer: true, life: 32 });
    }
    updateHUD();
}

function digWallInFront() {
    player.swingTimer = 10;
    const tx = Math.floor((player.x + Math.cos(player.angle) * 41) / TILE_SIZE), ty = Math.floor((player.y + Math.sin(player.angle) * 41) / TILE_SIZE);
    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx]; if (tile !== 1 && tile !== 2) return;
    AudioSystem.playSFX('digging');
    const k = `${tx},${ty}`; if (!wallHP[k]) wallHP[k] = tile === 2 ? 120 : 90;
    const eq = inventory.find(i => i.uid === player.equippedId), hasPick = eq && eq.key === 'pickaxe';
    wallHP[k] -= hasPick ? 45 : 15;
    if (wallHP[k] <= 0) {
        worldGrid[ty][tx] = 5; delete wallHP[k];
        checkCaveStreetBreach(tx, ty);
        if (hasPick) { const d = tile === 2 ? 'ore' : 'scrap'; addItemToBag(d) && showToast(`Carved space & harvested ${d.toUpperCase()}!`); }
        else showToast("Carved Slum Cave space!");
    }
}

function interactNearby() {
    for (const npc of npcs) {
        if (!npc.hostile && Math.hypot(npc.x - player.x, npc.y - player.y) < TILE_SIZE * 1.45) {
            if (activeDelivery && activeDelivery.targetNpcId === npc.id) {
                const parcelIdx = inventory.findIndex(i => i.key === 'courier_parcel');
                if (parcelIdx !== -1) {
                    inventory.splice(parcelIdx, 1);
                    player.rubleans += activeDelivery.reward;
                    AudioSystem.playSFX('money');
                    showToast(`DELIVERY COMPLETE! ${npc.name} paid +${activeDelivery.reward} Rubleans!`);
                    activeDelivery = null;
                    generateContracts();
                    updateHUD();
                    return;
                }
            }
            openNPCDialogue(npc);
            return;
        }
    }

    for (let i = droppedItems.length - 1; i >= 0; i--) {
        const d = droppedItems[i];
        if (Math.hypot(d.x - player.x, d.y - player.y) < TILE_SIZE * 1.1) {
            if (getUsedSlots() + d.item.slots > MAX_SLOTS) { showToast(`Need ${d.item.slots} bag slots to pick up ${d.item.name}!`); return; }
            inventory.push({ ...d.item, uid: uidCounter++ });
            droppedItems.splice(i, 1);
            updateHUD(); showToast(`Picked up ${d.item.name} from the ground.`); return;
        }
    }

    const ptx = Math.floor(player.x / TILE_SIZE), pty = Math.floor(player.y / TILE_SIZE);
    for (let i = placedProps.length - 1; i >= 0; i--) {
        const prop = placedProps[i]; if (prop.shopOwned) continue;
        if (Math.abs(prop.tx - ptx) <= 1 && Math.abs(prop.ty - pty) <= 1) {
            if (prop.isStorage) { openCrateStorage(prop); return; }
            if (addItemToBag(prop.key)) { placedProps.splice(i, 1); showToast(`Picked up ${prop.name} into bag.`); }
            return;
        }
    }

    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = ptx + dx, cy = pty + dy;
        if (cy < 0 || cx < 0 || cy >= MAP_SIZE || cx >= MAP_SIZE) continue;
        const tile = worldGrid[cy][cx];
        if (tile === 6) { openCommunicationBoard(); return; }
        if (tile === 4) {
            if (getUsedSlots() >= MAX_SLOTS) { showToast(`Bag full (${getUsedSlots()}/${MAX_SLOTS})! Clear space before digging in trash.`); return; }
            worldGrid[cy][cx] = 0; AudioSystem.playSFX('digTrash'); digTrashPile(); return;
        }
        if (tile === 9) { showToast("This abandoned bed is too old, dusty, and rotted to sleep in..."); return; }
        if (tile === 3 || tile === 7) {
            AudioSystem.playSFX('sleep'); player.health = Math.min(100, player.health + 35);
            const ok = saveGameProgress(); updateHUD();
            showToast(ok ? `Slept in ${tile === 3 ? 'Barebones Bed' : 'Sleeping Bag'}. Progress saved & health rested!` : 'Slept & rested health.');
            return;
        }
    }
    primaryHandAction();
}

function digTrashPile() {
    const r = Math.random();
    if (r < 0.15) { const c = 15 + Math.floor(Math.random() * 86); player.rubleans += c; AudioSystem.playSFX('money'); updateHUD(); showToast(`TRASH PILE: Found ${c} Rubleans!`); }
    else if (r < 0.25) addItemToBag('bottle5l') && showToast("TRASH PILE: Found a 5L Water Bottle!");
    else if (r < 0.34) addItemToBag('pickaxe') && showToast("TRASH PILE: Found a Rusty Pickaxe!");
    else if (r < 0.41) addItemToBag('scrap_knife') && showToast("TRASH PILE: Found a Scrap Knife!");
    else if (r < 0.48) addItemToBag('sleeping_bag') && showToast("TRASH PILE: Found a Sleeping Bag!");
    else if (r < 0.57) addItemToBag('water') && showToast("TRASH PILE: Found Murky Water (1L)!");
    else if (r < 0.64) addItemToBag('tea') && showToast("TRASH PILE: Found Cold Slum Tea!");
    else if (r < 0.72) addItemToBag('tincan') && showToast("TRASH PILE: Found Canned Beans!");
    else if (r < 0.78) addItemToBag('jerky') && showToast("TRASH PILE: Found Mystery Jerky!");
    else if (r < 0.84) addItemToBag('slum_chair') && showToast("TRASH PILE: Salvaged a Slum Chair!");
    else if (r < 0.89) addItemToBag('worn_rug') && showToast("TRASH PILE: Salvaged a Worn Rug!");
    else if (r < 0.93) addItemToBag('scrap_table') && showToast("TRASH PILE: Salvaged a Scrap Table!");
    else if (r < 0.96) addItemToBag('storage_crate') && showToast("TRASH PILE: Salvaged a Wooden Storage Crate!");
    else if (r < 0.985) { if (addItemToBag('circuit')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Old Circuit Board!"); } }
    else { if (addItemToBag('watch')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Broken Gold Watch!"); } }
}

// =========================================================================
// 6. STALKER INVENTORY (CONTINUOUS RECTANGLES & GROUND DROP)
// =========================================================================
const invModal = document.getElementById('inv-modal'), invGridEl = document.getElementById('inv-grid');
const inspectorDesc = document.getElementById('inspector-desc'), inspectorActions = document.getElementById('inspector-actions');
const openInventory = () => { invModal.style.display = 'flex'; renderInventoryUI(); };
const closeInventory = () => { invModal.style.display = 'none'; };

function renderInventoryUI() {
    invGridEl.innerHTML = ''; const used = getUsedSlots();
    inventory.forEach(item => {
        const rect = document.createElement('div');
        rect.className = 'grid-cell occupied' + (item.uid === selectedItemUid ? ' selected' : '');
        rect.style.gridColumn = `span ${Math.min(6, item.slots)}`;
        const sTag = item.key === 'bottle5l' && item.storedMode ? ` [${item.storedMode.toUpperCase()}:${item.storedItems.length}/${BOTTLE_CAPACITY}]` : '';
        const aTag = item.category === 'ammo' ? ` (${item.count})` : '';
        rect.innerHTML = `<span class="slot-badge">${item.slots}s</span><strong>${player.equippedId === item.uid ? '★ ' : ''}${item.name}${aTag}${sTag}</strong>`;
        rect.addEventListener('click', () => { selectedItemUid = item.uid; renderInventoryUI(); });
        invGridEl.appendChild(rect);
    });
    for (let e = used; e < MAX_SLOTS; e++) {
        const c = document.createElement('div'); c.className = 'grid-cell'; c.innerHTML = `<span style="color:#333;">·</span>`; invGridEl.appendChild(c);
    }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) { inspectorDesc.textContent = `Slots used: ${used}/${MAX_SLOTS}. Tap a rectangle to inspect, use, equip, bottle, or drop.`; return; }

    let extra = sel.key === 'bottle5l' ? (!sel.storedMode ? ` [EMPTY - holds up to ${BOTTLE_CAPACITY} Solids OR ${BOTTLE_CAPACITY} Liquids]` : ` [${sel.storedItems.length}/${BOTTLE_CAPACITY} ${sel.storedMode.toUpperCase()}S]`) : '';
    inspectorDesc.textContent = `${sel.name} (${sel.slots} slots | Est. ${sel.value} Ɍ¥) — ${sel.desc}${extra}`;

    const addBtn = (label, fn) => { const b = document.createElement('button'); b.className = 'action-mini-btn'; b.textContent = label; b.onclick = fn; inspectorActions.appendChild(b); };

    if (sel.key === 'courier_parcel') addBtn('KEEP / BREAK OPEN PARCEL', () => {
        inventory = inventory.filter(i => i.uid !== sel.uid);
        selectedItemUid = null;
        addItemToBag('watch');
        triggerDeliveryBetrayal('You broke open the courier parcel!');
        updateHUD(); renderInventoryUI();
    });

    if (sel.hungerRestore || sel.thirstRestore) addBtn(sel.category === 'liquid' ? 'DRINK' : 'EAT', () => {
        player.hunger = Math.max(0, Math.min(100, player.hunger + (sel.hungerRestore || 0)));
        player.thirst = Math.max(0, Math.min(100, player.thirst + (sel.thirstRestore || 0)));
        inventory = inventory.filter(i => i.uid !== sel.uid); if (player.equippedId === sel.uid) player.equippedId = null;
        selectedItemUid = null; updateHUD(); renderInventoryUI();
    });

    if (sel.category === 'phone') addBtn('OPEN SHONE', () => { closeInventory(); openShonePhone(); });

    if (sel.category !== 'ammo' && sel.category !== 'parcel') addBtn(player.equippedId === sel.uid ? 'UNEQUIP' : 'HOLD IN HANDS', () => {
        player.equippedId = (player.equippedId === sel.uid) ? null : sel.uid; updateHUD(); renderInventoryUI();
    });

    if (sel.category === 'solid' || sel.category === 'liquid') {
        const bot = inventory.find(b => b.key === 'bottle5l' && b.storedItems.length < BOTTLE_CAPACITY && (b.storedMode === null || b.storedMode === sel.category));
        if (bot) addBtn(`PUT IN 5L BOTTLE (${bot.storedItems.length}/${BOTTLE_CAPACITY})`, () => {
            bot.storedMode = sel.category; bot.storedItems.push({ ...sel });
            inventory = inventory.filter(i => i.uid !== sel.uid); if (player.equippedId === sel.uid) player.equippedId = null;
            selectedItemUid = bot.uid; updateHUD(); renderInventoryUI();
        });
    }

    if (sel.key === 'bottle5l' && sel.storedItems.length > 0) addBtn('UNPACK 1 ITEM', () => {
        const nxt = sel.storedItems[sel.storedItems.length - 1];
        if (getUsedSlots() + nxt.slots > MAX_SLOTS) { showToast("Not enough bag slots!"); return; }
        sel.storedItems.pop(); if (sel.storedItems.length === 0) sel.storedMode = null;
        inventory.push(nxt); updateHUD(); renderInventoryUI();
    });

    addBtn('DROP', () => {
        droppedItems.push({ id: uidCounter++, x: player.x + (Math.random() - 0.5) * 18, y: player.y + (Math.random() - 0.5) * 18, item: { ...sel }, ttlSec: DROPPED_TTL_SEC });
        inventory = inventory.filter(i => i.uid !== sel.uid);
        if (player.equippedId === sel.uid) player.equippedId = null;
        selectedItemUid = null; updateHUD(); renderInventoryUI();
        showToast(`Dropped ${sel.name} on the ground (despawns in 250s).`);
    });
}

document.getElementById('btn-open-inv').addEventListener('click', openInventory);
document.getElementById('close-inv-btn').addEventListener('click', closeInventory);

// =========================================================================
// 7. CRAFTING & SHONE PHONE (WEATHER, SLUMBERMAPS, TRADES, DEALS)
// =========================================================================
const craftModal = document.getElementById('craft-modal');
const CRAFT_RECIPES = [
    { a: 'circuit', b: 'bottle5l', resultKey: 'shone_crafted', note: 'Jury-Rigged Shone (Worth 200 Ɍ¥ | Unlocks Weather, SlumberMaps, Trades & Deals)' },
    { a: 'tea', b: 'bottle5l', resultKey: 'water', note: 'Murky Water (1L) — Filtered cold slum tea through a 5L bottle... what a trade.' },
    { a: 'scrap', b: 'scrap', resultKey: 'scrap_knife', note: 'Scrap Knife — Ground jagged blade for close defense' },
    { a: 'scrap', b: 'ore', resultKey: 'scrap_shield', note: 'Scrap Shield — Heavy riveted shield that blocks front damage' },
    { a: 'ore', b: 'ore', resultKey: 'wall_kit', note: 'Slum Wall Kit — Build solid slum walls to seal tunnels' }
];
const findRecipeMatch = (a, b) => (a && b) ? (CRAFT_RECIPES.find(r => (r.a === a.key && r.b === b.key) || (r.a === b.key && r.b === a.key)) || null) : null;

function openCrafting() { craftSlotA = null; craftSlotB = null; craftModal.style.display = 'flex'; renderCraftingUI(); }
function renderCraftingUI() {
    const a = inventory.find(i => i.uid === craftSlotA), b = inventory.find(i => i.uid === craftSlotB);
    const elA = document.getElementById('craft-slot-a'), elB = document.getElementById('craft-slot-b');
    elA.textContent = a ? `SLOT A: ${a.name}` : 'SLOT A: [Empty]'; elA.className = 'craft-slot-box' + (a ? ' filled' : '');
    elB.textContent = b ? `SLOT B: ${b.name}` : 'SLOT B: [Empty]'; elB.className = 'craft-slot-box' + (b ? ' filled' : '');
    const m = findRecipeMatch(a, b);
    document.getElementById('craft-preview').textContent = (a && b) ? (m ? `RESULT: ${m.note}` : 'No known blueprint for combining these two items.') : 'Select 2 items below to combine them...';
    const list = document.getElementById('craft-bag-list'); list.innerHTML = '';
    inventory.forEach(item => {
        const loaded = item.uid === craftSlotA || item.uid === craftSlotB;
        const row = document.createElement('div'); row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name} (${item.slots}s)</span><button class="action-mini-btn">${loaded ? 'LOADED' : 'SELECT'}</button>`;
        row.querySelector('button').onclick = () => { if (!loaded) { if (!craftSlotA) craftSlotA = item.uid; else craftSlotB = item.uid; renderCraftingUI(); } };
        list.appendChild(row);
    });
}
document.getElementById('btn-do-craft').addEventListener('click', () => {
    const a = inventory.find(i => i.uid === craftSlotA), b = inventory.find(i => i.uid === craftSlotB), m = findRecipeMatch(a, b);
    if (!m) { showToast("Pick a valid 2-item combination first!"); return; }
    inventory = inventory.filter(i => i.uid !== a.uid && i.uid !== b.uid);
    if (player.equippedId === a.uid || player.equippedId === b.uid) player.equippedId = null;
    craftSlotA = null; craftSlotB = null; addItemToBag(m.resultKey); updateHUD(); renderCraftingUI();
    showToast(`Crafted ${ITEM_TEMPLATES.find(t => t.key === m.resultKey).name}!`);
});
document.getElementById('btn-clear-craft').addEventListener('click', () => { craftSlotA = null; craftSlotB = null; renderCraftingUI(); });
document.getElementById('btn-open-craft').addEventListener('click', openCrafting);
document.getElementById('close-craft-btn').addEventListener('click', () => craftModal.style.display = 'none');

const shoneModal = document.getElementById('shone-modal'), shoneBody = document.getElementById('shone-body');
function openShonePhone() {
    if (!hasShonePhone()) { showToast("You need a Shone phone! Craft one or buy an Original at UniverShop."); return; }
    document.getElementById('shone-title').textContent = inventory.some(i => i.key === 'shone_original') ? 'ORIGINAL SHONE // SLUM OS' : 'JURY-RIGGED SHONE // SLUM OS';
    shoneModal.style.display = 'flex'; renderShoneTab();
}
function renderShoneTab() {
    document.querySelectorAll('.shone-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === activeShoneTab));
    if (activeShoneTab === 'weather') {
        const act = weatherState.activeType ? `<div style="color:#ff8a80;font-weight:bold;margin-bottom:8px;">ACTIVE: ${weatherState.activeType} IN ${weatherState.targetDistrictName.toUpperCase()} (${Math.ceil(weatherState.activeRemainingSec)}s left)</div>`
            : `<div style="color:#80e27e;margin-bottom:8px;">SKIES CLEAR — Next weather event in ${Math.ceil(weatherState.countdownSec)}s</div>`;
        const fc = weatherState.nextType === 'DENSITY' ? `Next district to be Engulfed: <strong style="color:#ff9e8e;">${weatherState.nextDistrictName}</strong> (DENSITY FOG)` : `Watch out for rain in <strong style="color:#7cc4fa;">${weatherState.nextDistrictName}</strong>`;
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">SLUM ATMOSPHERIC RADAR</div>${act}<div style="padding:10px;border:1px dashed #555;background:#14181c;">${fc}</div>`;
    } else if (activeShoneTab === 'maps') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">SLUMBERMAPS // SECTOR HOSTILITY & COURIER ROUTES</div>`;
        const grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;';
        districts.forEach(d => {
            const here = getDistrictAt(player.x, player.y).name === d.name;
            const box = document.createElement('div');
            box.style.cssText = `padding:7px;border:1px solid ${d.hostile ? '#a84444' : '#4a6b52'};background:${d.hostile ? '#261414' : '#141e17'};font-size:0.74rem;`;
            box.innerHTML = `<strong>${d.name}</strong>${here ? ' [YOU]' : ''}<br><span style="color:${d.hostile ? '#ff8a80' : '#80e27e'};">${d.hostile ? 'HOSTILE SECTOR' : 'NEUTRAL'}</span>`;
            grid.appendChild(box);
        });
        shoneBody.appendChild(grid);

        if (activeDelivery) {
            const box = document.createElement('div');
            box.style.cssText = 'padding:8px;border:1px dashed #6ec6ff;background:#131b22;font-size:0.78rem;';
            box.innerHTML = `<strong>ACTIVE ROUTE:</strong> Deliver to <strong>${activeDelivery.targetName}</strong> (${activeDelivery.targetRole}) in <strong>${activeDelivery.targetDistrict}</strong> for <strong>${activeDelivery.reward} Ɍ¥</strong>.<br><span style="color:#888;">Dotted line & arrow active on HUD.</span>`;
            shoneBody.appendChild(box);
        } else {
            const list = document.createElement('div'); list.className = 'exchange-list';
            availableContracts.forEach(c => {
                const r = document.createElement('div'); r.className = 'exchange-row';
                r.innerHTML = `<span><strong>${c.targetName}</strong> (${c.targetDistrict}${c.throughHostile ? ' ⚠' : ''})</span><button class="action-mini-btn">ACCEPT (${c.reward} Ɍ¥)</button>`;
                r.querySelector('button').onclick = () => {
                    if (addItemToBag('courier_parcel')) {
                        activeDelivery = { ...c };
                        renderShoneTab();
                        showToast(`Accepted delivery to ${c.targetName}! Follow the dotted route.`);
                    }
                };
                list.appendChild(r);
            });
            shoneBody.appendChild(list);
        }
    } else if (activeShoneTab === 'trades') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">LOCAL SLUM LISTINGS:</div>`;
        const list = document.createElement('div'); list.className = 'exchange-list';
        localTrades.forEach(tr => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === tr.offerKey), row = document.createElement('div'); row.className = 'exchange-row';
            row.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s) — <em>${tr.seller}</em></span><button class="action-mini-btn">BUY ${tr.price} Ɍ¥</button>`;
            row.querySelector('button').onclick = () => {
                if (player.rubleans < tr.price) { showToast(`Need ${tr.price} Ɍ¥!`); return; }
                if (addItemToBag(tr.offerKey)) { player.rubleans -= tr.price; AudioSystem.playSFX('money'); localTrades = localTrades.filter(x => x.id !== tr.id); updateHUD(); renderShoneTab(); }
            };
            list.appendChild(row);
        });
        shoneBody.appendChild(list);
    } else {
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">PUT UP DEALS:</div>`;
        const list = document.createElement('div'); list.className = 'exchange-list';
        inventory.filter(i => i.category !== 'phone').forEach(item => {
            const dp = Math.round(item.value * 1.25), row = document.createElement('div'); row.className = 'exchange-row';
            row.innerHTML = `<span>${item.name}</span><button class="action-mini-btn">POST (${dp} Ɍ¥)</button>`;
            row.querySelector('button').onclick = () => {
                inventory = inventory.filter(i => i.uid !== item.uid); if (player.equippedId === item.uid) player.equippedId = null;
                if (item.key === 'courier_parcel') triggerDeliveryBetrayal('You auctioned off a client\'s courier parcel!');
                myPostedDeals.push({ id: uidCounter++, name: item.name, price: dp, timerSec: 25 }); updateHUD(); renderShoneTab();
            };
            list.appendChild(row);
        });
        myPostedDeals.forEach(d => { const r = document.createElement('div'); r.className = 'exchange-row'; r.innerHTML = `<span style="color:#ffd54f;">${d.name} (${d.price} Ɍ¥)</span><span>~${Math.ceil(d.timerSec)}s</span>`; list.appendChild(r); });
        shoneBody.appendChild(list);
    }
}
document.querySelectorAll('.shone-tab').forEach(b => b.addEventListener('click', () => { activeShoneTab = b.dataset.tab; renderShoneTab(); }));
document.getElementById('btn-open-shone').addEventListener('click', openShonePhone);
document.getElementById('close-shone-btn').addEventListener('click', () => shoneModal.style.display = 'none');

// =========================================================================
// 8. NPC DIALOGUE, BROKER RARE OFFERS (1:7) & SHOPS
// =========================================================================
const talkModal = document.getElementById('talk-modal'), talkNpcName = document.getElementById('talk-npc-name'), talkDialogue = document.getElementById('talk-dialogue');
const exchangeSection = document.getElementById('exchange-section'), exchangeSubtitle = document.getElementById('exchange-subtitle'), exchangeList = document.getElementById('exchange-list');

function openCrateStorage(crate) {
    activeCrateProp = crate; talkDialogue.textContent = "Store extra items safely inside your cave.";
    exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'CRATE STASH:'; renderCrateUI(); talkModal.style.display = 'flex';
}
function renderCrateUI() {
    if (!activeCrateProp) return;
    talkNpcName.textContent = `WOODEN STORAGE CRATE (${activeCrateProp.storedItems.length}/12)`; exchangeList.innerHTML = '';
    const pr = document.createElement('div'); pr.className = 'exchange-row'; pr.innerHTML = `<span>Pack Crate back into Bag</span><button class="action-mini-btn">PICK UP</button>`;
    pr.querySelector('button').onclick = () => { if (activeCrateProp.storedItems.length) { showToast("Empty crate first!"); return; } if (addItemToBag('storage_crate')) { placedProps = placedProps.filter(p => p.id !== activeCrateProp.id); activeCrateProp = null; talkModal.style.display = 'none'; } };
    exchangeList.appendChild(pr);
    activeCrateProp.storedItems.forEach((it, idx) => {
        const r = document.createElement('div'); r.className = 'exchange-row'; r.innerHTML = `<span>${it.name}</span><button class="action-mini-btn">TAKE</button>`;
        r.querySelector('button').onclick = () => { if (getUsedSlots() + it.slots > MAX_SLOTS) return; activeCrateProp.storedItems.splice(idx, 1); inventory.push(it); updateHUD(); renderCrateUI(); };
        exchangeList.appendChild(r);
    });
    inventory.forEach(it => {
        const r = document.createElement('div'); r.className = 'exchange-row'; r.innerHTML = `<span>${it.name}</span><button class="action-mini-btn">STASH</button>`;
        r.querySelector('button').onclick = () => { if (activeCrateProp.storedItems.length >= 12) return; activeCrateProp.storedItems.push(it); inventory = inventory.filter(i => i.uid !== it.uid); if (player.equippedId === it.uid) player.equippedId = null; updateHUD(); renderCrateUI(); };
        exchangeList.appendChild(r);
    });
}

function brokerPlaceSoldFurniture(npc, item) {
    if (!npc.caveBounds || Math.random() >= 0.45) return;
    const cands = [];
    for (let y = npc.caveBounds.minY; y <= npc.caveBounds.maxY; y++) for (let x = npc.caveBounds.minX; x <= npc.caveBounds.maxX; x++) {
        if (!placedProps.some(p => p.tx === x && p.ty === y)) cands.push({ x, y });
    }
    if (!cands.length) return;
    const s = cands[Math.floor(Math.random() * cands.length)];
    placedProps.push({ id: uidCounter++, tx: s.x, ty: s.y, key: item.key, name: item.name, slots: item.slots, solidBlock: !!item.solidBlock, isStorage: false, lightRadius: item.lightRadius || 0, lightStyle: item.lightStyle || null, storedItems: [], shopOwned: true });
    npc.x = (s.x + 0.5) * TILE_SIZE; npc.y = (s.y + 0.5) * TILE_SIZE;
    showToast(`${npc.name} placed that ${item.name} inside their cave!`);
}

function openNPCDialogue(npc) {
    activeCrateProp = null; talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') {
        talkDialogue.textContent = `"Put your salvage on the counter."`; exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'EXCHANGE COUNTER:'; renderExchangeList(npc);
    } else if (npc.npcType === 'gunshop') {
        talkDialogue.textContent = `"Knives, shields, four guns on the rack, four ammo types in the crate."`; exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'GUN SHOP:'; renderShopCatalog(['scrap_knife', 'scrap_shield', 'scrap_pistol', 'ammo_scrap_pistol', 'solid_pistol', 'ammo_solid_pistol', 'scrap_shotty', 'ammo_scrap_shotty', 'solid_rifle', 'ammo_solid_rifle']);
    } else if (npc.npcType === 'univershop') {
        talkDialogue.textContent = `"Original Shone handsets, wall kits, knives, lamps, candles, food, beds & ammo."`; exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'UNIVERSHOP:';
        const k = ['shone_original', 'wall_kit', 'scrap_knife', 'scrap_shield', 'oil_lamp', 'flickering_candle', 'potted_weed', 'water', 'tea', 'ration', 'tincan', 'jerky', 'bottle5l', 'pickaxe', 'sleeping_bag', 'bare_bed', 'ammo_scrap_pistol', 'ammo_solid_pistol', 'ammo_scrap_shotty', 'ammo_solid_rifle'];
        if (npc.hasRareScrapGun) k.push(npc.rareGunKey); renderShopCatalog(k);
    } else { talkDialogue.textContent = `"${WANDERER_LINES[Math.floor(Math.random() * WANDERER_LINES.length)]}"`; exchangeSection.style.display = 'none'; }
    talkModal.style.display = 'flex';
}

function renderExchangeList(npc) {
    exchangeList.innerHTML = '';
    if (npc.rareOffers && npc.rareOffers.length > 0) {
        const hdr = document.createElement('div'); hdr.style.cssText = 'color:#6ec6ff;font-size:0.75rem;margin-bottom:4px;'; hdr.textContent = 'RARE BROKER FINDS FOR RESALE:'; exchangeList.appendChild(hdr);
        npc.rareOffers.forEach((rk, idx) => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === rk); if (!tpl) return;
            const pr = Math.max(25, Math.round((tpl.shopPrice || tpl.value * 1.15) * 0.85));
            const r = document.createElement('div'); r.className = 'exchange-row';
            r.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s)</span><button class="action-mini-btn">BUY ${pr} Ɍ¥</button>`;
            r.querySelector('button').onclick = () => {
                if (player.rubleans < pr) { showToast(`Need ${pr} Ɍ¥!`); return; }
                if (addItemToBag(tpl.key)) { player.rubleans -= pr; AudioSystem.playSFX('money'); npc.rareOffers.splice(idx, 1); updateHUD(); renderExchangeList(npc); }
            };
            exchangeList.appendChild(r);
        });
    }
    inventory.forEach(item => {
        const bonus = item.storedItems ? item.storedItems.reduce((s, x) => s + x.value, 0) : 0, tot = item.value + bonus;
        const r = document.createElement('div'); r.className = 'exchange-row';
        r.innerHTML = `<span>${item.name}${bonus ? ' (+Contents)' : ''}</span><button class="action-mini-btn">SELL ${tot} Ɍ¥</button>`;
        r.querySelector('button').onclick = () => {
            player.rubleans += tot; AudioSystem.playSFX('money'); inventory = inventory.filter(i => i.uid !== item.uid);
            if (player.equippedId === item.uid) player.equippedId = null;
            if (item.key === 'courier_parcel') triggerDeliveryBetrayal('You sold a client\'s courier parcel to a broker!');
            if (item.category === 'prop') brokerPlaceSoldFurniture(npc, item);
            updateHUD(); renderExchangeList(npc); showToast(`Exchanged ${item.name} for +${tot} Rubleans!`);
        };
        exchangeList.appendChild(r);
    });
}

function renderShopCatalog(keys) {
    exchangeList.innerHTML = '';
    keys.forEach(k => {
        const tpl = ITEM_TEMPLATES.find(t => t.key === k); if (!tpl) return;
        const r = document.createElement('div'); r.className = 'exchange-row';
        r.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s)</span><button class="action-mini-btn">BUY (${tpl.shopPrice} Ɍ¥)</button>`;
        r.querySelector('button').onclick = () => {
            if (player.rubleans < tpl.shopPrice) { showToast(`Need ${tpl.shopPrice} Ɍ¥!`); return; }
            if (addItemToBag(tpl.key)) { player.rubleans -= tpl.shopPrice; AudioSystem.playSFX('money'); updateHUD(); showToast(`Purchased ${tpl.name}!`); }
        };
        exchangeList.appendChild(r);
    });
}

function openCommunicationBoard() {
    activeCrateProp = null; talkNpcName.textContent = 'SLUM COMMUNICATION BOARD // TOWER UPLINK';
    exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'TERMINAL:'; exchangeList.innerHTML = '';
    if (player.rubleans >= 50000) {
        talkDialogue.textContent = `"TRANSMISSION VERIFIED: ${player.rubleans.toLocaleString()} Rubleans confirmed."`;
        const r = document.createElement('div'); r.className = 'exchange-row';
        r.innerHTML = `<span style="color:#76d482;"><strong>ASCEND OUT OF THE SLUMS (50,000 Ɍ¥)</strong></span><button class="action-mini-btn">ASCEND</button>`;
        r.querySelector('button').onclick = () => {
            talkModal.style.display = 'none'; gameActive = false; cancelAnimationFrame(gameAnimId);
            gameLayer.style.display = 'none'; menuLayer.style.display = 'block'; AudioSystem.playTrack('menu');
            showToast(`VICTORY! Kien paid 50,000 Rubleans and escaped the slums!`);
        };
        exchangeList.appendChild(r);
    } else talkDialogue.textContent = `"UPLINK LOCKED: ${player.rubleans.toLocaleString()} / 50,000 Rubleans."`;
    talkModal.style.display = 'flex';
}
document.getElementById('close-talk-btn').addEventListener('click', () => { activeCrateProp = null; talkModal.style.display = 'none'; });

// =========================================================================
// 9. LOOP, HOSTILE SCAVENGERS, SHIELD BLOCKING, DOTTED ROUTE & RENDERING
// =========================================================================
const keys = {}; let joyVec = { x: 0, y: 0 };
window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); keys[k] = true; if (!gameActive) return;
    if (k === 'i') invModal.style.display === 'flex' ? closeInventory() : openInventory();
    else if (k === 'c') craftModal.style.display === 'flex' ? (craftModal.style.display = 'none') : openCrafting();
    else if (k === 'p') shoneModal.style.display === 'flex' ? (shoneModal.style.display = 'none') : openShonePhone();
    else if (k === 'e') { if (talkModal.style.display === 'flex') { activeCrateProp = null; talkModal.style.display = 'none'; } else interactNearby(); }
    else if (e.key === ' ') primaryHandAction();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
worldCanvas.addEventListener('mousemove', e => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    const r = worldCanvas.getBoundingClientRect();
    player.angle = Math.atan2((e.clientY - r.top) - worldCanvas.height / 2, (e.clientX - r.left) - worldCanvas.width / 2);
});
worldCanvas.addEventListener('mousedown', () => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    if ([invModal, talkModal, craftModal, shoneModal].some(m => m.style.display === 'flex')) return;
    primaryHandAction();
});

const joyZone = document.getElementById('joystick-zone'), joyKnob = document.getElementById('joystick-knob'); let joyId = null;
joyZone.addEventListener('touchstart', e => { e.preventDefault(); joyId = e.changedTouches[0].identifier; });
joyZone.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyId) {
        const r = joyZone.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy);
        if (d > 38) { dx = (dx / d) * 38; dy = (dy / d) * 38; }
        joyKnob.style.transform = `translate(${dx}px,${dy}px)`; joyVec = { x: dx / 38, y: dy / 38 };
        if (d > 6) player.angle = Math.atan2(dy, dx);
    }
});
const resetJoy = () => { joyId = null; joyVec = { x: 0, y: 0 }; joyKnob.style.transform = 'translate(0,0)'; };
joyZone.addEventListener('touchend', resetJoy); joyZone.addEventListener('touchcancel', resetJoy);
document.getElementById('mob-btn-interact').addEventListener('click', interactNearby);
document.getElementById('mob-btn-dig').addEventListener('click', primaryHandAction);

const isWallAt = (px, py) => { const tx = Math.floor(px / TILE_SIZE), ty = Math.floor(py / TILE_SIZE); return (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) ? true : (worldGrid[ty][tx] === 1 || worldGrid[ty][tx] === 2); };
const isSolidCollisionAt = (px, py) => isWallAt(px, py) || placedProps.some(p => p.solidBlock && p.tx === Math.floor(px / TILE_SIZE) && p.ty === Math.floor(py / TILE_SIZE));

function damagePlayer(amount, sourceAngle) {
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'shield' && sourceAngle !== undefined) {
        const diff = Math.abs(Math.atan2(Math.sin(sourceAngle - player.angle), Math.cos(sourceAngle - player.angle)));
        if (diff > Math.PI * 0.45) {
            player.health = Math.max(0, player.health - amount * 0.15);
            showToast("Scrap Shield deflected the blow!");
            return;
        }
    }
    player.health = Math.max(0, player.health - amount);
}

function updateTimersAndWorld(dt) {
    if (!weatherState.activeType) {
        weatherState.countdownSec -= dt;
        if (weatherState.countdownSec <= 0) triggerWeatherEvent();
    } else {
        weatherState.activeRemainingSec -= dt;
        weatherState.seepProgress = Math.min(1, weatherState.seepProgress + dt / 18);
        if (weatherState.activeRemainingSec <= 0) endWeatherEvent();
    }

    for (let i = droppedItems.length - 1; i >= 0; i--) {
        droppedItems[i].ttlSec -= dt;
        if (droppedItems[i].ttlSec <= 0) droppedItems.splice(i, 1);
    }

    for (let i = myPostedDeals.length - 1; i >= 0; i--) {
        myPostedDeals[i].timerSec -= dt;
        if (myPostedDeals[i].timerSec <= 0) {
            const d = myPostedDeals.splice(i, 1)[0]; player.rubleans += d.price; AudioSystem.playSFX('money');
            showToast(`SHONE DEAL SOLD! Buyer paid +${d.price} Ɍ¥ for ${d.name}!`);
        }
    }
    if (shoneModal.style.display === 'flex' && (activeShoneTab === 'weather' || activeShoneTab === 'deals')) renderShoneTab();
}

function updatePlayerAndEntities(dt, now, w, h) {
    if ([invModal, talkModal, craftModal, shoneModal].some(m => m.style.display === 'flex')) { AudioSystem.setWalking(false); return; }
    let vx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    let vy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    if (Math.abs(joyVec.x) > 0.1 || Math.abs(joyVec.y) > 0.1) { vx = joyVec.x; vy = joyVec.y; }
    else if (vx || vy) { const l = Math.hypot(vx, vy); vx /= l; vy /= l; }

    const moving = !!(vx || vy); AudioSystem.setWalking(moving);
    const nx = player.x + vx * player.speed, ny = player.y + vy * player.speed, r = player.radius - 2;
    if (!isSolidCollisionAt(nx - r, player.y - r) && !isSolidCollisionAt(nx + r, player.y + r)) player.x = nx;
    if (!isSolidCollisionAt(player.x - r, ny - r) && !isSolidCollisionAt(player.x + r, ny + r)) player.y = ny;

    player.hunger = Math.max(0, player.hunger - (moving ? 0.008 : 0.003));
    player.thirst = Math.max(0, player.thirst - (moving ? 0.012 : 0.005));
    player.speed = (player.hunger === 0 || player.thirst === 0) ? 2.0 : player.baseSpeed;
    if (player.hunger === 0 || player.thirst === 0) player.health = Math.max(0, player.health - 2.6 * dt);

    const dist = getDistrictAt(player.x, player.y), zone = getCurrentZoneType();
    const inActiveDensity = weatherState.activeType === 'DENSITY' && dist.name === weatherState.targetDistrictName && zone !== 'warm_cave';
    if (inActiveDensity && weatherState.seepProgress > 0.25) {
        player.health = Math.max(0, player.health - (3.4 * weatherState.seepProgress) * dt);
    }

    if (player.swingTimer > 0) player.swingTimer--;
    if (player.fireCooldown > 0) player.fireCooldown--;

    // Bullet collisions with hostile NPCs or player
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i]; b.x += b.vx; b.y += b.vy;
        let hit = false;
        if (b.fromPlayer) {
            for (let j = npcs.length - 1; j >= 0; j--) {
                const n = npcs[j];
                if (Math.hypot(n.x - b.x, n.y - b.y) < 16) {
                    n.hp -= (b.damage || 35);
                    if (!n.hostile) { n.hostile = true; n.role = 'HOSTILE SCAVENGER'; n.color = '#d9534f'; }
                    if (n.hp <= 0) {
                        npcs.splice(j, 1);
                        droppedItems.push({ id: uidCounter++, x: n.x, y: n.y, item: { uid: uidCounter++, ...ITEM_TEMPLATES.find(t => t.key === 'scrap'), storedMode: null, storedItems: [] }, ttlSec: DROPPED_TTL_SEC });
                        showToast(`Shot ${n.name}!`);
                    }
                    hit = true; break;
                }
            }
        } else if (Math.hypot(player.x - b.x, player.y - b.y) < player.radius) {
            damagePlayer(14, Math.atan2(b.vy, b.vx));
            hit = true;
        }
        if (hit || --b.life <= 0 || isWallAt(b.x, b.y)) bullets.splice(i, 1);
    }

    // NPC AI: Hostile scavengers chase & strike Kien when in range
    npcs.forEach(npc => {
        const dToPlayer = Math.hypot(player.x - npc.x, player.y - npc.y);
        const npcDist = getDistrictAt(npc.x, npc.y);
        if (npc.npcType === 'wanderer' && npcDist.hostile && !npc.hostile) {
            npc.hostile = true; npc.role = 'HOSTILE SCAVENGER'; npc.color = '#d9534f';
        }

        if (npc.hostile && dToPlayer < 260 && zone === 'street') {
            npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x);
            if (dToPlayer > 28) {
                const cx = npc.x + Math.cos(npc.angle) * 2.15, cy = npc.y + Math.sin(npc.angle) * 2.15;
                if (!isSolidCollisionAt(cx - 12, cy - 12) && !isSolidCollisionAt(cx + 12, cy + 12)) { npc.x = cx; npc.y = cy; }
            } else {
                npc.attackCd = (npc.attackCd || 0) - 1;
                if (npc.attackCd <= 0) {
                    npc.attackCd = 45;
                    damagePlayer(14, npc.angle);
                }
            }
            return;
        }

        if (dToPlayer < TILE_SIZE * 1.15) { npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x); return; }
        if (--npc.moveTimer <= 0) { npc.isMoving = npc.npcType === 'wanderer' ? Math.random() < 0.78 : Math.random() < 0.45; npc.moveTimer = 60 + Math.floor(Math.random() * 90); npc.angle = Math.random() * 6.283; }
        if (!npc.isMoving) return;
        const spd = npc.npcType === 'wanderer' ? 1.15 : 0.65, tx = npc.x + Math.cos(npc.angle) * spd, ty = npc.y + Math.sin(npc.angle) * spd;
        const gx = Math.floor(tx / TILE_SIZE), gy = Math.floor(ty / TILE_SIZE), gt = worldGrid[gy] && worldGrid[gy][gx];
        if ((npc.npcType === 'wanderer' ? gt === 0 : (gt === 5 || gt === 8)) && !isSolidCollisionAt(tx - 12, ty - 12) && !isSolidCollisionAt(tx + 12, ty + 12)) { npc.x = tx; npc.y = ty; }
        else { npc.angle += 1.57; npc.moveTimer = 25; }
    });

    if (player.health <= 0) { handlePlayerDeath(inActiveDensity ? 'Engulfed by Density Fog' : 'Slum Hazards'); return; }

    if (now - lastBirdCheckTime >= 1000) {
        lastBirdCheckTime = now;
        if (Math.random() < 0.25 && birds.length < 2) {
            const m = 140, side = Math.floor(Math.random() * 4);
            let sx = side === 0 ? -m : (side === 1 ? w + m : Math.random() * w), sy = side === 2 ? -m : (side === 3 ? h + m : Math.random() * h);
            let ex = side === 0 ? w + m : (side === 1 ? -m : Math.random() * w), ey = side === 2 ? h + m : (side === 3 ? -m : Math.random() * h);
            const ang = Math.atan2(ey - sy, ex - sx), spd = 16 + Math.random() * 5;
            birds.push({ sx, sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, angle: ang, scale: 2.2, flap: 0 });
        }
    }
    for (let i = birds.length - 1; i >= 0; i--) { const b = birds[i]; b.sx += b.vx; b.sy += b.vy; b.flap += 0.34; if (b.sx < -220 || b.sx > w + 220 || b.sy < -220 || b.sy > h + 220) birds.splice(i, 1); }
    updateHUD();
}

function renderWorld(now) {
    if (!gameActive) return;
    if (worldCanvas.width !== window.innerWidth || worldCanvas.height !== window.innerHeight) { worldCanvas.width = window.innerWidth; worldCanvas.height = window.innerHeight; }
    const w = worldCanvas.width, h = worldCanvas.height, tNow = now || performance.now(), dt = Math.min(0.25, (tNow - lastWeatherTick) / 1000);
    lastWeatherTick = tNow;

    updateTimersAndWorld(dt);
    updatePlayerAndEntities(dt, tNow, w, h);

    const camX = player.x - w / 2, camY = player.y - h / 2, zone = getCurrentZoneType(), dist = getDistrictAt(player.x, player.y);
    const seep = (weatherState.activeType === 'DENSITY' && dist.name === weatherState.targetDistrictName) ? weatherState.seepProgress : 0;

    wCtx.fillStyle = zone === 'warm_cave' ? '#181411' : (zone === 'aging_cave' ? '#151719' : `rgb(${dist.fogRgb})`);
    wCtx.fillRect(0, 0, w, h);

    const isWarm = zone === 'warm_cave', fov = isWarm ? Math.PI * 0.72 : Math.PI * 0.58;
    const baseVis = isWarm ? dist.caveVision : (zone === 'aging_cave' ? 235 : dist.streetVision);
    const maxDist = isWarm ? baseVis : Math.max(75, baseVis * (1 - seep * 0.68));

    wCtx.save(); wCtx.beginPath(); wCtx.moveTo(w / 2, h / 2);
    for (let i = 0; i <= 90; i++) {
        const a = player.angle - fov / 2 + (fov * i) / 90, cos = Math.cos(a), sin = Math.sin(a); let d = 0;
        while (d < maxDist) { d += 6; if (isWallAt(player.x + cos * d, player.y + sin * d)) { d += 8; break; } }
        wCtx.lineTo(player.x + cos * d - camX, player.y + sin * d - camY);
    }
    wCtx.closePath(); wCtx.clip();

    const sc = Math.max(0, Math.floor(camX / TILE_SIZE)), ec = Math.min(MAP_SIZE - 1, Math.ceil((camX + w) / TILE_SIZE));
    const sr = Math.max(0, Math.floor(camY / TILE_SIZE)), er = Math.min(MAP_SIZE - 1, Math.ceil((camY + h) / TILE_SIZE));
    for (let r = sr; r <= er; r++) for (let c = sc; c <= ec; c++) {
        const sx = c * TILE_SIZE - camX, sy = r * TILE_SIZE - camY, tile = worldGrid[r][c];
        wCtx.fillStyle = [3, 5, 7].includes(tile) ? '#2d231b' : ([8, 9].includes(tile) ? '#1f2326' : '#18191b');
        wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
        if (tile === 1) { wCtx.fillStyle = '#332f2a'; wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE); }
        else if (tile === 2) { wCtx.fillStyle = '#3a3428'; wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE); wCtx.fillStyle = '#8fa372'; wCtx.fillRect(sx + 10, sy + 10, 9, 9); }
        else if (tile === 3) { wCtx.fillStyle = '#5c3f28'; wCtx.fillRect(sx + 6, sy + 4, TILE_SIZE - 12, TILE_SIZE - 8); wCtx.fillStyle = '#a8967d'; wCtx.fillRect(sx + 9, sy + 7, TILE_SIZE - 18, 10); }
        else if (tile === 7) { wCtx.fillStyle = '#364d3c'; wCtx.fillRect(sx + 9, sy + 5, TILE_SIZE - 18, TILE_SIZE - 10); }
        else if (tile === 9) { wCtx.fillStyle = '#3d3a36'; wCtx.fillRect(sx + 6, sy + 4, TILE_SIZE - 12, TILE_SIZE - 8); wCtx.fillStyle = '#5e5b56'; wCtx.fillRect(sx + 9, sy + 7, TILE_SIZE - 18, 10); }
        else if (tile === 4) { wCtx.fillStyle = '#4a4435'; wCtx.beginPath(); wCtx.arc(sx + 18, sy + 25, 9, 0, 6.283); wCtx.arc(sx + 27, sy + 24, 8, 0, 6.283); wCtx.fill(); }
        else if (tile === 6) { wCtx.fillStyle = '#1d3240'; wCtx.fillRect(sx + 5, sy + 6, TILE_SIZE - 10, TILE_SIZE - 12); wCtx.fillStyle = '#bfe6ff'; wCtx.font = 'bold 9px monospace'; wCtx.textAlign = 'center'; wCtx.fillText('BOARD', sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 3); }
    }

    placedProps.forEach(p => {
        const sx = p.tx * TILE_SIZE - camX, sy = p.ty * TILE_SIZE - camY, cx = sx + 22, cy = sy + 22;
        if (p.key === 'worn_rug') { wCtx.fillStyle = '#59332b'; wCtx.fillRect(sx + 4, sy + 7, 36, 30); }
        else if (p.key === 'scrap_table') { wCtx.fillStyle = '#52493f'; wCtx.fillRect(sx + 5, sy + 8, 34, 28); }
        else if (p.key === 'slum_chair') { wCtx.fillStyle = '#474c52'; wCtx.fillRect(cx - 8, cy - 8, 16, 16); }
        else if (p.key === 'storage_crate') { wCtx.fillStyle = '#634729'; wCtx.fillRect(sx + 6, sy + 6, 32, 32); }
        else if (p.key === 'oil_lamp') { wCtx.fillStyle = '#ffd97d'; wCtx.beginPath(); wCtx.arc(cx, cy - 1, 4, 0, 6.283); wCtx.fill(); }
        else if (p.key === 'flickering_candle') { wCtx.fillStyle = '#ffae34'; wCtx.beginPath(); wCtx.arc(cx, cy - 3, 2.8, 0, 6.283); wCtx.fill(); }
        else if (p.key === 'potted_weed') { wCtx.fillStyle = '#6b7075'; wCtx.fillRect(cx - 5, cy, 10, 8); wCtx.strokeStyle = '#678c62'; wCtx.beginPath(); wCtx.moveTo(cx, cy); wCtx.lineTo(cx - 5, cy - 7); wCtx.moveTo(cx, cy); wCtx.lineTo(cx + 5, cy - 6); wCtx.stroke(); }
        if (p.lightRadius) {
            const g = wCtx.createRadialGradient(cx, cy, 4, cx, cy, p.lightRadius);
            g.addColorStop(0, 'rgba(255,195,95,0.32)'); g.addColorStop(1, 'rgba(255,150,50,0)');
            wCtx.fillStyle = g; wCtx.beginPath(); wCtx.arc(cx, cy, p.lightRadius, 0, 6.283); wCtx.fill();
        }
    });

    droppedItems.forEach(d => {
        const dx = d.x - camX, dy = d.y - camY;
        wCtx.fillStyle = '#d4b46a'; wCtx.strokeStyle = '#111'; wCtx.lineWidth = 1.5;
        wCtx.fillRect(dx - 6, dy - 6, 12, 12); wCtx.strokeRect(dx - 6, dy - 6, 12, 12);
        if (Math.hypot(d.x - player.x, d.y - player.y) < TILE_SIZE * 1.2) {
            wCtx.fillStyle = '#fff'; wCtx.font = '10px "Courier New", monospace'; wCtx.textAlign = 'center';
            wCtx.fillText(`[E] ${d.item.name}`, dx, dy - 11);
        }
    });

    npcs.forEach(npc => {
        const nx = npc.x - camX, ny = npc.y - camY;
        drawCircleChar(nx, ny, 14, npc.angle, npc.color, false);
        wCtx.fillStyle = npc.hostile ? '#ff8a80' : '#e2e2e2'; wCtx.font = 'bold 11px "Courier New", monospace'; wCtx.textAlign = 'center';
        wCtx.fillText(npc.name, nx, ny - 22);
    });

    wCtx.fillStyle = '#ffdf73'; bullets.forEach(b => { wCtx.beginPath(); wCtx.arc(b.x - camX, b.y - camY, 2.5, 0, 6.283); wCtx.fill(); });

    const grad = wCtx.createRadialGradient(w / 2, h / 2, 25, w / 2, h / 2, maxDist);
    if (isWarm) { grad.addColorStop(0, 'rgba(255,185,110,0.11)'); grad.addColorStop(1, 'rgba(24,20,17,0.85)'); }
    else if (seep > 0) { grad.addColorStop(0, `rgba(135,45,35,${0.08 + seep * 0.35})`); grad.addColorStop(1, `rgba(95,30,25,0.98)`); }
    else { grad.addColorStop(0, `rgba(${dist.fogRgb},0.06)`); grad.addColorStop(1, `rgba(${dist.fogRgb},0.97)`); }
    wCtx.fillStyle = grad; wCtx.fillRect(0, 0, w, h);
    wCtx.restore();

    // Dotted route line & directional arrow for active SlumberMaps delivery
    if (activeDelivery) {
        const tx = activeDelivery.x - camX, ty = activeDelivery.y - camY;
        const ang = Math.atan2(ty - h / 2, tx - w / 2);
        wCtx.save();
        wCtx.strokeStyle = 'rgba(110, 198, 255, 0.65)';
        wCtx.lineWidth = 2;
        wCtx.setLineDash([6, 8]);
        wCtx.beginPath(); wCtx.moveTo(w / 2, h / 2); wCtx.lineTo(tx, ty); wCtx.stroke();
        wCtx.setLineDash([]);
        const ax = w / 2 + Math.cos(ang) * 44, ay = h / 2 + Math.sin(ang) * 44;
        wCtx.translate(ax, ay); wCtx.rotate(ang);
        wCtx.fillStyle = '#6ec6ff';
        wCtx.beginPath(); wCtx.moveTo(8, 0); wCtx.lineTo(-6, -5); wCtx.lineTo(-6, 5); wCtx.closePath(); wCtx.fill();
        wCtx.restore();
    }

    drawCircleChar(w / 2, h / 2, player.radius, player.angle, '#dedede', true);

    if (zone === 'street') {
        birds.forEach(b => {
            const reach = 28 * b.scale, back = (-8 - Math.sin(b.flap) * 9) * b.scale;
            wCtx.save(); wCtx.translate(b.sx, b.sy); wCtx.rotate(b.angle); wCtx.scale(b.scale, b.scale);
            wCtx.fillStyle = '#141619'; wCtx.strokeStyle = '#7e8790'; wCtx.lineWidth = 1.4;
            wCtx.beginPath(); wCtx.moveTo(16, 0); wCtx.quadraticCurveTo(5, -4, back, -reach); wCtx.lineTo(-11, -3); wCtx.lineTo(-22, -7); wCtx.lineTo(-19, 0); wCtx.lineTo(-22, 7); wCtx.lineTo(-11, 3); wCtx.quadraticCurveTo(5, 4, back, reach); wCtx.closePath(); wCtx.fill(); wCtx.stroke(); wCtx.restore();
        });
        if (weatherState.activeType === 'RAIN' && dist.name === weatherState.targetDistrictName) {
            wCtx.strokeStyle = 'rgba(140,185,220,0.45)'; wCtx.lineWidth = 1.5;
            for (let i = 0; i < 45; i++) { const rx = Math.random() * w, ry = Math.random() * h; wCtx.beginPath(); wCtx.moveTo(rx, ry); wCtx.lineTo(rx - 4, ry + 14); wCtx.stroke(); }
        }
    }
    gameAnimId = requestAnimationFrame(renderWorld);
}

function drawCircleChar(x, y, rad, ang, col, isP) {
    wCtx.save(); wCtx.translate(x, y); wCtx.rotate(ang);
    const sw = (isP && player.swingTimer > 0) ? Math.sin(player.swingTimer * 0.6) * 7 : 0;
    const eq = isP ? inventory.find(i => i.uid === player.equippedId) : null;

    // Draw Scrap Shield in front if equipped
    if (eq && eq.category === 'shield') {
        wCtx.strokeStyle = '#9aa5b1'; wCtx.lineWidth = 4;
        wCtx.beginPath(); wCtx.arc(4, 0, rad + 6, -0.95, 0.95); wCtx.stroke();
    }
    // Draw Scrap Knife blade if equipped
    if (eq && eq.category === 'melee') {
        wCtx.fillStyle = '#cfd8dc';
        wCtx.fillRect(rad + 2 + sw, 4, 12, 3);
    }

    wCtx.fillStyle = col; wCtx.strokeStyle = '#111'; wCtx.lineWidth = 2;
    wCtx.beginPath(); wCtx.arc(6, -rad - 3, 4.5, 0, 6.283); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(6 + sw, radius + 3, 4.5, 0, 6.283); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(0, 0, rad, 0, 6.283); wCtx.fill(); wCtx.stroke();
    wCtx.restore();
}

function launchSandbox(fromSave) {
    AudioSystem.stopAll(); menuLayer.style.display = 'none'; gameLayer.style.display = 'block';
    document.getElementById('mobile-controls').style.display = selectedUIMode === 'MOBILE UI' ? 'block' : 'none';
    if (fromSave && loadSavedProgress()) showToast("Woke up from saved sleep!");
    else { generateSlumWorld(); showToast("Reach 50,000 Ɍ¥ & find a Communication Board! Sleep [E] in a bed to save."); }
    lastWeatherTick = performance.now(); gameActive = true; checkKienAge();
    cancelAnimationFrame(gameAnimId); gameAnimId = requestAnimationFrame(renderWorld);
}

btnOffline.addEventListener('click', () => launchSandbox(false));
btnContinue.addEventListener('click', () => launchSandbox(true));
document.getElementById('btn-back-menu').addEventListener('click', () => {
    gameActive = false; AudioSystem.setWalking(false); cancelAnimationFrame(gameAnimId);
    gameLayer.style.display = 'none'; menuLayer.style.display = 'block'; refreshContinueButton(); AudioSystem.playTrack('menu');
});
