// =========================================================================
// 0. BIRTHDAY FORM & REAL-TIME AGE-UP CHECKER
// =========================================================================
const birthFormLayer = document.getElementById('birth-form-layer');
const bdayMonthSelect = document.getElementById('bday-month');
const bdayDaySelect = document.getElementById('bday-day');
const submitBdayBtn = document.getElementById('submit-bday-btn');

for (let d = 1; d <= 31; d++) {
    const opt = document.createElement('option');
    opt.value = d;
    opt.textContent = d;
    if (d === 27) opt.selected = true;
    bdayDaySelect.appendChild(opt);
}

let userBirthMonth = 12;
let userBirthDay = 27;
let kienBaseAge = 15;
let birthdayCelebratedThisSession = false;

function checkKienAge() {
    const now = new Date();
    const isTodayBirthday = (now.getMonth() + 1 === userBirthMonth) && (now.getDate() === userBirthDay);
    const currentAge = isTodayBirthday ? kienBaseAge + 1 : kienBaseAge;

    const ageEl = document.getElementById('hud-age');
    const badgeEl = document.getElementById('hud-bday-badge');
    if (ageEl) ageEl.textContent = currentAge;
    if (badgeEl) badgeEl.textContent = isTodayBirthday ? '[BIRTHDAY! +1 AGE]' : '';

    if (isTodayBirthday && !birthdayCelebratedThisSession && gameActive) {
        birthdayCelebratedThisSession = true;
        showToast(`HAPPY BIRTHDAY! Today matches your birthday—Kien aged up to ${currentAge}!`);
    }
}

setInterval(checkKienAge, 15000);

submitBdayBtn.addEventListener('click', () => {
    userBirthMonth = parseInt(bdayMonthSelect.value, 10);
    userBirthDay = parseInt(bdayDaySelect.value, 10);
    birthFormLayer.style.display = 'none';
    checkKienAge();
    startCutscene();
});

// =========================================================================
// 1. SOUNDS FOLDER AUDIO SYSTEM (Auto-detects .mp3, .wav, .ogg, .flac, .m4a + silent fallback)
// =========================================================================
const AudioSystem = {
    tracks: {},
    sfx: {},
    currentEnv: null,
    walkingActive: false,

    createMultiFormatAudio(baseName, loop) {
        const extensions = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
        const aud = new Audio();
        aud.loop = loop;
        aud._available = false;
        let extIndex = 0;

        const tryNextFormat = () => {
            if (extIndex >= extensions.length) {
                aud._available = false;
                return;
            }
            const ext = extensions[extIndex++];
            aud.src = `SOUNDS/${baseName}.${ext}`;
        };

        aud.addEventListener('canplaythrough', () => {
            aud._available = true;
        }, { once: true });

        aud.addEventListener('error', () => {
            tryNextFormat();
        });

        tryNextFormat();
        return aud;
    },

    init() {
        const musicFiles = {
            intro: { base: 'INTRO', loop: false },
            menu: { base: 'MAINMENU', loop: true },
            outside: { base: 'OUTSIDE', loop: true },
            inside: { base: 'INSIDE', loop: true },
            walking: { base: 'WALKING', loop: true }
        };

        const sfxFiles = {
            digging: 'DIGGING',
            digTrash: 'DIGGINGTRASHPILE',
            money: 'MONEY',
            sleep: 'SLEEP',
            rare: 'RARE'
        };

        Object.entries(musicFiles).forEach(([key, cfg]) => {
            this.tracks[key] = this.createMultiFormatAudio(cfg.base, cfg.loop);
        });

        Object.entries(sfxFiles).forEach(([key, base]) => {
            this.sfx[key] = this.createMultiFormatAudio(base, false);
        });
    },

    playTrack(key) {
        Object.entries(this.tracks).forEach(([k, aud]) => {
            if (k !== key && k !== 'walking' && aud) {
                aud.pause();
            }
        });
        const target = this.tracks[key];
        if (target && target.src) {
            if (key === 'intro' || key === 'menu') target.currentTime = 0;
            target.play().catch(() => {});
        }
    },

    playSFX(key) {
        const sound = this.sfx[key];
        if (sound && sound.src) {
            sound.currentTime = 0;
            sound.play().catch(() => {});
        }
    },

    setWalking(isMoving) {
        const walkAud = this.tracks.walking;
        if (!walkAud || !walkAud.src) return;
        if (isMoving && !this.walkingActive) {
            this.walkingActive = true;
            walkAud.play().catch(() => {});
        } else if (!isMoving && this.walkingActive) {
            this.walkingActive = false;
            walkAud.pause();
        }
    },

    syncEnvironment(insideCave) {
        const desired = insideCave ? 'inside' : 'outside';
        if (this.currentEnv === desired) return;
        this.currentEnv = desired;
        this.playTrack(desired);
    },

    stopAll() {
        this.currentEnv = null;
        this.walkingActive = false;
        Object.values(this.tracks).forEach(aud => { if (aud) aud.pause(); });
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
    const saved = localStorage.getItem(SAVE_STORAGE_KEY);
    btnContinue.style.display = saved ? 'block' : 'none';
}

const scenes = [
    { text: "The world was consumed by capitalism..", duration: 3800, hasImage: true, shake: false },
    { text: "Then, One day, it all fell..", duration: 3800, hasImage: true, shake: false },
    { text: "And so, most of the rich people were set to be in the slums.", duration: 4200, hasImage: true, shake: false },
    { text: "Vision down here is reduced to pure gray fog, and those who could afford it and keep it up, built higher.", duration: 5000, hasImage: true, shake: false },
    { text: "Atleast, that's what I was told..", duration: 1200, hasImage: false, shake: true }
];

const particles = Array.from({ length: 45 }, () => ({
    x: 170 + (Math.random() - 0.5) * 90,
    y: 230 + Math.random() * 40,
    vx: (Math.random() - 0.5) * 1.5,
    vy: -1.5 - Math.random() * 2.5,
    size: 6 + Math.random() * 14,
    life: Math.random()
}));

function drawSpinningDollar(time, onFire) {
    const w = sceneCanvas.width, h = sceneCanvas.height;
    sCtx.fillStyle = onFire ? '#160909' : '#0d110e';
    sCtx.fillRect(0, 0, w, h);

    const angle = (time * 0.0025) % (Math.PI * 2);
    const scaleX = Math.cos(angle);
    const tilt = onFire ? 0.25 : 0;

    sCtx.save();
    sCtx.translate(w / 2, h / 2 + (onFire ? 15 : 0));
    sCtx.rotate(tilt);

    const layers = 10;
    for (let i = layers; i >= 0; i--) {
        sCtx.save();
        const offset = (i - layers / 2) * 2.2 * Math.sin(angle);
        sCtx.translate(offset, i * 0.8);
        sCtx.scale(Math.max(0.12, Math.abs(scaleX)), 1);

        sCtx.font = 'bold 175px "Courier New", monospace';
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';

        if (i === 0) {
            sCtx.fillStyle = onFire ? '#ff6a00' : '#43c962';
            sCtx.fillText('$', 0, 0);
            sCtx.strokeStyle = onFire ? '#ffd000' : '#a8ffbc';
            sCtx.lineWidth = 3;
            sCtx.strokeText('$', 0, 0);
        } else {
            sCtx.fillStyle = onFire ? '#5c1900' : '#184d25';
            sCtx.fillText('$', 0, 0);
        }
        sCtx.restore();
    }
    sCtx.restore();

    if (onFire) {
        particles.forEach(p => {
            p.x += p.vx + Math.sin(time * 0.01 + p.y) * 0.6;
            p.y += p.vy;
            p.life -= 0.022;
            if (p.life <= 0) {
                p.x = w / 2 + (Math.random() - 0.5) * 110;
                p.y = h / 2 + 75;
                p.life = 1;
            }
            sCtx.fillStyle = p.life > 0.5 ? `rgba(255, 190, 20, ${p.life})` : `rgba(220, 40, 10, ${p.life})`;
            sCtx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size * p.life, p.size * p.life);
        });
    }
}

function drawSlumTrashScene(time) {
    const w = sceneCanvas.width, h = sceneCanvas.height;
    sCtx.fillStyle = '#121212';
    sCtx.fillRect(0, 0, w, h);

    sCtx.strokeStyle = '#242424';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.moveTo(0, 255);
    sCtx.lineTo(w, 255);
    sCtx.stroke();

    sCtx.fillStyle = '#242a25';
    sCtx.strokeStyle = '#4e544f';
    sCtx.lineWidth = 3;
    sCtx.fillRect(85, 130, 170, 125);
    sCtx.strokeRect(85, 130, 170, 125);

    sCtx.strokeStyle = '#333b35';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.moveTo(95, 165); sCtx.lineTo(245, 165);
    sCtx.moveTo(95, 205); sCtx.lineTo(245, 205);
    sCtx.stroke();

    sCtx.fillStyle = '#1c211d';
    sCtx.strokeStyle = '#484f49';
    sCtx.beginPath();
    sCtx.moveTo(85, 130); sCtx.lineTo(75, 95); sCtx.lineTo(165, 95); sCtx.lineTo(170, 130);
    sCtx.closePath();
    sCtx.fill(); sCtx.stroke();

    sCtx.fillStyle = '#3a372e';
    sCtx.beginPath();
    sCtx.arc(130, 128, 22, Math.PI, 0);
    sCtx.arc(215, 128, 26, Math.PI, 0);
    sCtx.fill();

    const digY = Math.sin(time * 0.008) * 6;
    const shoulderShift = Math.cos(time * 0.008) * 3;

    sCtx.fillStyle = '#1b1b1b';
    sCtx.strokeStyle = '#7a7a7a';
    sCtx.lineWidth = 2.5;
    sCtx.fillRect(148, 218, 16, 68); sCtx.strokeRect(148, 218, 16, 68);
    sCtx.fillRect(174, 218, 16, 68); sCtx.strokeRect(174, 218, 16, 68);

    sCtx.fillStyle = '#262626';
    sCtx.strokeStyle = '#9e9e9e';
    sCtx.beginPath();
    sCtx.moveTo(142, 152 + shoulderShift);
    sCtx.lineTo(196, 152 - shoulderShift);
    sCtx.lineTo(191, 222);
    sCtx.lineTo(147, 222);
    sCtx.closePath();
    sCtx.fill(); sCtx.stroke();

    sCtx.strokeStyle = '#555';
    sCtx.lineWidth = 1.5;
    sCtx.beginPath();
    sCtx.moveTo(169, 155); sCtx.lineTo(169, 220);
    sCtx.stroke();

    sCtx.strokeStyle = '#9e9e9e';
    sCtx.lineWidth = 7;
    sCtx.lineCap = 'round';
    sCtx.beginPath();
    sCtx.moveTo(144, 158 + shoulderShift); sCtx.lineTo(138, 128 + digY);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(194, 158 - shoulderShift); sCtx.lineTo(202, 126 - digY);
    sCtx.stroke();

    sCtx.fillStyle = '#1e1e1e';
    sCtx.strokeStyle = '#b0b0b0';
    sCtx.lineWidth = 2.5;
    sCtx.beginPath();
    sCtx.arc(169, 136 + digY * 0.4, 15, 0, Math.PI * 2);
    sCtx.fill(); sCtx.stroke();

    sCtx.strokeStyle = '#777';
    sCtx.lineWidth = 1.5;
    sCtx.beginPath();
    sCtx.moveTo(162, 123 + digY * 0.4); sCtx.lineTo(159, 118 + digY * 0.4);
    sCtx.moveTo(170, 121 + digY * 0.4); sCtx.lineTo(171, 116 + digY * 0.4);
    sCtx.moveTo(177, 124 + digY * 0.4); sCtx.lineTo(181, 119 + digY * 0.4);
    sCtx.stroke();

    sCtx.fillStyle = '#888';
    for (let i = 0; i < 4; i++) {
        const fx = 170 + Math.cos(time * 0.006 + i * 1.7) * 55;
        const fy = 102 + Math.sin(time * 0.009 + i) * 12;
        sCtx.fillRect(fx, fy, 3, 3);
    }
}

function drawSplitSkyscraperFog(time) {
    const w = sceneCanvas.width, h = sceneCanvas.height, half = w / 2;
    sCtx.save();
    sCtx.beginPath(); sCtx.rect(0, 0, half, h); sCtx.clip();
    const grad = sCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e2631'); grad.addColorStop(1, '#0b0d10');
    sCtx.fillStyle = grad; sCtx.fillRect(0, 0, half, h);

    sCtx.fillStyle = '#15191f'; sCtx.strokeStyle = '#6c7a89'; sCtx.lineWidth = 2;
    sCtx.fillRect(42, 45, 86, 295); sCtx.strokeRect(42, 45, 86, 295);
    sCtx.beginPath(); sCtx.moveTo(85, 10); sCtx.lineTo(85, 45); sCtx.stroke();

    for (let row = 60; row < 320; row += 18) {
        for (let col = 52; col < 118; col += 16) {
            const lit = ((row * 7 + col * 13) % 5) !== 0;
            sCtx.fillStyle = lit ? '#f5d76e' : '#222831';
            sCtx.fillRect(col, row, 9, 10);
        }
    }
    sCtx.restore();

    sCtx.save();
    sCtx.beginPath(); sCtx.rect(half, 0, half, h); sCtx.clip();
    sCtx.fillStyle = '#5a5a5a'; sCtx.fillRect(half, 0, half, h);
    const blockSize = 6;
    for (let y = 0; y < h; y += blockSize) {
        for (let x = half; x < w; x += blockSize) {
            const shade = 75 + Math.floor(Math.random() * 65);
            sCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
            sCtx.fillRect(x, y, blockSize, blockSize);
        }
    }
    sCtx.restore();

    sCtx.strokeStyle = '#e0e0e0'; sCtx.lineWidth = 3;
    sCtx.beginPath(); sCtx.moveTo(half, 0);
    for (let y = 0; y <= h; y += 20) {
        sCtx.lineTo(half + Math.sin(y + time * 0.02) * 2, y);
    }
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
    if (index >= scenes.length) {
        endCutscene();
        return;
    }
    currentScene = index;
    const scene = scenes[index];
    visualFrame.style.display = scene.hasImage ? 'flex' : 'none';

    captionBox.innerHTML = '';
    if (scene.shake) {
        scene.text.split('').forEach((char, idx) => {
            const span = document.createElement('span');
            span.textContent = char === ' ' ? '\u00A0' : char;
            span.className = 'shake-char';
            span.style.animationDelay = `${(idx % 5) * 0.03}s`;
            captionBox.appendChild(span);
        });
    } else {
        captionBox.textContent = scene.text;
    }

    clearTimeout(sceneTimer);
    sceneTimer = setTimeout(() => playScene(index + 1), scene.duration);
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
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2700);
}

skipBtn.addEventListener('click', endCutscene);
replayBtn.addEventListener('click', startCutscene);

btnMobileUI.addEventListener('click', () => {
    selectedUIMode = 'MOBILE UI';
    btnMobileUI.classList.add('active');
    btnPcUI.classList.remove('active');
    showToast('UI Layout set to: MOBILE UI');
});

btnPcUI.addEventListener('click', () => {
    selectedUIMode = 'PC UI';
    btnPcUI.classList.add('active');
    btnMobileUI.classList.remove('active');
    showToast('UI Layout set to: PC UI');
});

if (window.innerWidth <= 720) {
    btnMobileUI.click();
}

// =========================================================================
// 3. RANDOMIZED DISTRICTS & SURVIVAL SANDBOX ENGINE ("CAPITALISMIS" v1.3)
// =========================================================================
const worldCanvas = document.getElementById('world-canvas');
const wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44;
const MAP_SIZE = 64;
// Tile types:
// 0 = OUTSIDE Street
// 1 = Diggable Slum Mass / Wall
// 2 = Resource Vein Wall (harvestable with Pickaxe)
// 3 = Barebones Bed (Sleep to save progress!)
// 4 = Trash Pile (Disappears once dug through!)
// 5 = SLUM CAVE Interior Floor (warm, clear of street fog)
// 6 = COMMUNICATION BOARD (50,000 Rubleans Goal)
// 7 = Sleeping Bag (Placeable & Sleepable to save progress!)
let worldGrid = [];
let wallHP = {};
let placedProps = []; // Decorators' Edition props placed on tiles: { id, tx, ty, key, name, slots, storedItems: [] }
let activeCrateProp = null;
let npcs = [];
let bullets = [];
let birds = [];
let lastBirdCheckTime = 0;
let gameActive = false;
let gameAnimId = null;

const DISTRICT_ADJ = ["Foggy", "Outer", "Ash", "Hollow", "Bleak", "Soot", "Grim", "Lower", "Rusty", "Pale", "Silent", "Damp"];
const DISTRICT_CITY = ["Lin", "Tigrad", "Vorsk", "Kholm", "Mire", "Grad", "Belk", "Zarya", "Narrows", "Basin", "Trench", "Gora"];

let districts = [];
let currentDistrictKey = '';

function generateDistricts() {
    const usedNames = new Set();
    const makeName = () => {
        let candidate = '';
        do {
            const a = DISTRICT_ADJ[Math.floor(Math.random() * DISTRICT_ADJ.length)];
            const b = DISTRICT_CITY[Math.floor(Math.random() * DISTRICT_CITY.length)];
            candidate = `${a} ${b}`;
        } while (usedNames.has(candidate));
        usedNames.add(candidate);
        return candidate;
    };

    districts = [
        { qx: 0, qy: 0, name: makeName(), streetVision: 235, caveVision: 335, fogRgb: '36, 38, 41' },
        { qx: 1, qy: 0, name: makeName(), streetVision: 170, caveVision: 310, fogRgb: '44, 46, 50' },
        { qx: 0, qy: 1, name: makeName(), streetVision: 295, caveVision: 360, fogRgb: '30, 33, 36' },
        { qx: 1, qy: 1, name: makeName(), streetVision: 205, caveVision: 325, fogRgb: '40, 39, 37' }
    ];
}

function getDistrictAt(px, py) {
    const qx = px >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    const qy = py >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    return districts.find(d => d.qx === qx && d.qy === qy) || districts[0];
}

// Player: Kien
const player = {
    x: 0,
    y: 0,
    radius: 14,
    angle: 0,
    baseSpeed: 3.65,
    speed: 3.65,
    rubleans: 0,
    hunger: 100,
    thirst: 100,
    equippedId: null,
    swingTimer: 0,
    fireCooldown: 0
};

const MAX_SLOTS = 18;
let inventory = [];
let selectedItemUid = null;
let uidCounter = 1;

const ITEM_TEMPLATES = [
    // Tools, Beds & Containers
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds EITHER solids OR liquids (never both).' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out on the floor. Sleep [E] to save progress.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to set up a frame bed. Sleep [E] to save & rest.' },

    // Scavenge-Only Furniture Props (Cannot be bought at shops!)
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Heavy welded-sheet table (Scavenge only). Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Salvaged metal folding chair (Scavenge only). Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed woven floor rug (Scavenge only). Makes a cave feel cozy.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Reinforced crate (Scavenge only). Place down & press [E] to stash up to 12 items.' },

    // UniverShop-Exclusive Small Decorative Props (Cannot be found in trash!)
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Brass oil lamp (UniverShop). Casts a steady warm amber glow in caves.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Stubby tallow candle (UniverShop). Casts a soft flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy gray-green weed in a tin can (UniverShop). A rare touch of life.' },

    // Liquids (Restores Thirst)
    { key: 'water', name: 'Murky Water (1L)', slots: 1, category: 'liquid', thirstRestore: 32, hungerRestore: 0, value: 8, shopPrice: 15, desc: 'Drinkable water (+32 Thirst). Can be stored in a 5L Bottle.' },
    { key: 'tea', name: 'Cold Slum Tea', slots: 1, category: 'liquid', thirstRestore: 45, hungerRestore: 5, value: 16, shopPrice: 28, desc: 'Bitter brewed herbs (+45 Thirst, +5 Hunger).' },
    { key: 'shake', name: 'Protein Shake', slots: 2, category: 'liquid', thirstRestore: 55, hungerRestore: 40, value: 65, shopPrice: 110, desc: 'Rare pre-fall liquid (+55 Thirst, +40 Hunger).' },

    // Solids: Food & Salvage
    { key: 'ration', name: 'Stale Ration', slots: 1, category: 'solid', hungerRestore: 35, thirstRestore: -4, value: 12, shopPrice: 22, desc: 'Dry survival brick (+35 Hunger, -4 Thirst).' },
    { key: 'tincan', name: 'Canned Beans', slots: 1, category: 'solid', hungerRestore: 48, thirstRestore: 8, value: 22, shopPrice: 38, desc: 'Pre-collapse tin (+48 Hunger, +8 Thirst).' },
    { key: 'jerky', name: 'Mystery Jerky', slots: 1, category: 'solid', hungerRestore: 28, thirstRestore: -6, value: 15, shopPrice: 26, desc: 'Salted dried meat (+28 Hunger, -6 Thirst).' },
    { key: 'scrap', name: 'Slum Scrap', slots: 2, category: 'solid', value: 14, desc: 'Salvaged metal & wiring for Exchange Brokers.' },
    { key: 'ore', name: 'Compressed Alloy', slots: 2, category: 'solid', value: 34, desc: 'Dense alloy mined from slum walls with a pickaxe.' },
    { key: 'watch', name: 'Broken Gold Watch', slots: 1, category: 'solid', value: 130, desc: 'Pre-fall luxury relic. High exchange value.' },
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics.' },

    // 4 Guns
    { key: 'scrap_pistol', name: 'Scrap Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_scrap_pistol', pellets: 1, spread: 0.04, cooldown: 18, value: 160, shopPrice: 240, desc: 'Handmade single-shot pistol. Uses Scrap Pistol Ammo.' },
    { key: 'solid_pistol', name: 'Solid Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_solid_pistol', pellets: 1, spread: 0.02, cooldown: 14, value: 320, shopPrice: 480, desc: 'Pre-fall machined sidearm. Uses Solid Pistol Ammo.' },
    { key: 'scrap_shotty', name: 'Scrap Shotty', slots: 4, category: 'gun', ammoKey: 'ammo_scrap_shotty', pellets: 5, spread: 0.24, cooldown: 34, value: 450, shopPrice: 680, desc: 'Crude pipe shotgun firing 5-pellet spreads. Uses Scrap Shotty Shells.' },
    { key: 'solid_rifle', name: 'Solid Automatic Rifle', slots: 5, category: 'gun', ammoKey: 'ammo_solid_rifle', pellets: 1, spread: 0.05, cooldown: 7, value: 850, shopPrice: 1250, desc: 'Heavy pre-collapse auto-rifle. Uses Solid Rifle Rounds.' },

    // Corresponding Ammo
    { key: 'ammo_scrap_pistol', name: 'Scrap Pistol Ammo', slots: 1, category: 'ammo', count: 12, value: 15, shopPrice: 25, desc: '12 crude rounds for the Scrap Pistol.' },
    { key: 'ammo_solid_pistol', name: 'Solid Pistol Ammo', slots: 1, category: 'ammo', count: 15, value: 28, shopPrice: 45, desc: '15 factory 9mm rounds for the Solid Pistol.' },
    { key: 'ammo_scrap_shotty', name: 'Scrap Shotty Shells', slots: 1, category: 'ammo', count: 8, value: 35, shopPrice: 55, desc: '8 scrap-packed shells for the Scrap Shotty.' },
    { key: 'ammo_solid_rifle', name: 'Solid Rifle Rounds', slots: 2, category: 'ammo', count: 30, value: 60, shopPrice: 95, desc: '30 high-velocity rounds for the Solid Automatic Rifle.' }
];

const NPC_FIRST_NAMES = ["Vanya", "Miro", "Sora", "Kael", "Dima", "Zed", "Talia", "Bram", "Niko", "Luka", "Rina", "Oleg"];
const NPC_LAST_NAMES = ["Ash", "Grime", "Rust", "Fogwalker", "Cinder", "Scrap", "Haze", "Vein", "Dust", "Soot"];

const WANDERER_DIALOGUES = [
    "Step inside a slum cave if the gray street fog gets too heavy—it's warmer inside.",
    "Save up 50,000 Rubleans and hit a Communication Board. That's the only ticket out of these slums.",
    "Always carry a Sleeping Bag or find a Barebones Bed. Sleeping is the only way to lock in your progress.",
    "UniverShops carry oil lamps, candles, and potted slum weeds—though tables, chairs, and crates have to be scavenged from trash.",
    "Keep water and rations in your bag. Starving in the fog happens faster than you think."
];

const BROKER_DIALOGUES = [
    "Got scrap, liquid, or pre-fall tech? Put it on the scale. No credit, only Rubleans.",
    "Fog's shifting between districts today. Trade fast before the next shift.",
    "Everything from the trash ends up back here eventually. Show me what you dug up."
];

const GUNSMITH_DIALOGUES = [
    "Scrap pistols to pre-fall automatic rifles. Bring Rubleans and matching ammo.",
    "Down here, a jam costs your life. Buy factory Solid ammo if you can afford it.",
    "Four guns on the rack, four ammo types in the crate. Pick your iron."
];

const UNIVERSHOP_DIALOGUES = [
    "Food, water, pickaxes, sleeping bags, oil lamps, flickering candles, potted slum weeds—if it keeps your cave livable, I stock it.",
    "Need warm light in your dug-out cave? Grab an Oil Lamp or a couple Flickering Candles.",
    "UniverShop rules: pay in Rubleans, pack your 5L bottle, and don't die in the alley."
];

function getUsedSlots() {
    return inventory.reduce((sum, item) => sum + item.slots, 0);
}

function addItemToBag(templateKey, customProps = {}) {
    const tpl = ITEM_TEMPLATES.find(t => t.key === templateKey);
    if (!tpl) return false;
    if (getUsedSlots() + tpl.slots > MAX_SLOTS) {
        showToast(`Bag full! Need ${tpl.slots} slots (${getUsedSlots()}/${MAX_SLOTS} used).`);
        return false;
    }
    const newItem = {
        uid: uidCounter++,
        ...JSON.parse(JSON.stringify(tpl)),
        storedMode: null,
        storedItems: [],
        ...customProps
    };
    inventory.push(newItem);
    updateHUD();
    return true;
}

function carveCaveRoom(cx, cy, halfW, halfH, doorDir) {
    for (let y = cy - halfH; y <= cy + halfH; y++) {
        for (let x = cx - halfW; x <= cx + halfW; x++) {
            if (y > 2 && y < MAP_SIZE - 3 && x > 2 && x < MAP_SIZE - 3) {
                worldGrid[y][x] = 5;
            }
        }
    }
    if (doorDir === 'right') worldGrid[cy][cx + halfW + 1] = 5;
    else if (doorDir === 'left') worldGrid[cy][cx - halfW - 1] = 5;
    else if (doorDir === 'down') worldGrid[cy + halfH + 1][cx] = 5;
    else if (doorDir === 'up') worldGrid[cy - halfH - 1][cx] = 5;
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

    // 1. Kien's starting warm Slum Cave at (8, 8) with 1-tile doorway
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right');
    worldGrid[startY - 1][startX - 1] = 3; // Starting Barebones Bed

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.hunger = 100;
    player.thirst = 100;
    player.equippedId = null;
    currentDistrictKey = '';

    // 2. Carve narrow OUTSIDE Streets (2 tiles wide) across all 4 Districts
    const streetCols = [12, 24, 38, 50];
    const streetRows = [8, 22, 36, 50];

    streetCols.forEach(col => {
        for (let y = 5; y <= 56; y++) {
            worldGrid[y][col] = 0;
            worldGrid[y][col + 1] = 0;
        }
    });

    streetRows.forEach(row => {
        for (let x = 12; x <= 55; x++) {
            worldGrid[row][x] = 0;
            worldGrid[row + 1][x] = 0;
        }
    });

    // Starter trash pile right outside Kien's 1-tile entrance
    worldGrid[startY + 1][12] = 4;

    // Place Communication Boards (tile 6) on main street intersections
    worldGrid[7][15] = 6;
    worldGrid[21][41] = 6;
    worldGrid[35][15] = 6;
    worldGrid[49][41] = 6;

    // 3. Carve Slum Caves (Exchange Brokers, UniverShops, Gun Shops)
    const presetCaves = [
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

    presetCaves.forEach((cave, idx) => {
        carveCaveRoom(cave.cx, cave.cy, cave.hw, cave.hh, cave.door);
        const npcName = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const homeX = (cave.cx + 0.5) * TILE_SIZE;
        const homeY = (cave.cy + 0.5) * TILE_SIZE;
        if (cave.type === 'broker') {
            npcs.push({
                id: `broker_${idx}`,
                name: npcName,
                role: 'EXCHANGE BROKER',
                npcType: 'broker',
                homeX,
                homeY,
                x: homeX,
                y: homeY,
                angle: Math.random() * Math.PI * 2,
                moveTimer: Math.floor(Math.random() * 90),
                isMoving: false,
                color: '#e0a952'
            });
        } else if (cave.type === 'gunshop') {
            npcs.push({
                id: `gunshop_${idx}`,
                name: npcName,
                role: 'GUN SHOP',
                npcType: 'gunshop',
                homeX,
                homeY,
                x: homeX,
                y: homeY,
                angle: Math.random() * Math.PI * 2,
                moveTimer: Math.floor(Math.random() * 90),
                isMoving: false,
                color: '#c95b5b'
            });
        } else if (cave.type === 'univershop') {
            // Place a display oil lamp in UniverShops
            placedProps.push({
                id: uidCounter++,
                tx: cave.cx - cave.hw,
                ty: cave.cy - cave.hh,
                key: 'oil_lamp',
                name: 'Oil Lamp',
                slots: 1,
                solidBlock: false,
                lightRadius: 145,
                lightStyle: 'oil',
                storedItems: [],
                shopOwned: true
            });
            npcs.push({
                id: `univer_${idx}`,
                name: npcName,
                role: 'UNIVERSHOP',
                npcType: 'univershop',
                hasRareScrapGun: Math.random() < 0.35,
                rareGunKey: Math.random() < 0.65 ? 'scrap_pistol' : 'scrap_shotty',
                homeX,
                homeY,
                x: homeX,
                y: homeY,
                angle: Math.random() * Math.PI * 2,
                moveTimer: Math.floor(Math.random() * 90),
                isMoving: false,
                color: '#6ec49c'
            });
        }
    });

    // 4. Scatter Trash Piles & Street Wanderers along the outside streets
    const streetTiles = [];
    for (let y = 5; y <= 56; y++) {
        for (let x = 12; x <= 55; x++) {
            if (worldGrid[y][x] === 0 && Math.hypot(x - 12, y - 8) > 3) {
                streetTiles.push({ x, y });
            }
        }
    }
    streetTiles.sort(() => Math.random() - 0.5);

    for (let i = 0; i < Math.min(36, streetTiles.length); i++) {
        const t = streetTiles[i];
        worldGrid[t.y][t.x] = 4;
    }

    for (let i = 36; i < Math.min(46, streetTiles.length); i++) {
        const t = streetTiles[i];
        const homeX = (t.x + 0.5) * TILE_SIZE;
        const homeY = (t.y + 0.5) * TILE_SIZE;
        npcs.push({
            id: `wanderer_${i}`,
            name: `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`,
            role: 'SLUM SCAVENGER',
            npcType: 'wanderer',
            homeX,
            homeY,
            x: homeX,
            y: homeY,
            angle: Math.random() * Math.PI * 2,
            moveTimer: Math.floor(Math.random() * 60),
            isMoving: true,
            color: '#7da2b8'
        });
    }

    // 5. Seed Resource Veins inside diggable slum walls
    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) {
                worldGrid[y][x] = 2;
            }
        }
    }

    inventory = [];
    selectedItemUid = null;
    checkKienAge();
    updateHUD();
}

// =========================================================================
// 4. SAVE & LOAD PROGRESS (TRIGGERED BY SLEEPING IN BED / SLEEPING BAG)
// =========================================================================
function saveGameProgress() {
    const saveData = {
        worldGrid,
        placedProps,
        npcs,
        districts,
        player: {
            x: player.x,
            y: player.y,
            angle: player.angle,
            rubleans: player.rubleans,
            hunger: player.hunger,
            thirst: player.thirst,
            equippedId: player.equippedId
        },
        inventory,
        uidCounter,
        userBirthMonth,
        userBirthDay
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
    refreshContinueButton();
}

function loadSavedProgress() {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return false;
    try {
        const data = JSON.parse(raw);
        worldGrid = data.worldGrid;
        placedProps = data.placedProps || [];
        activeCrateProp = null;
        npcs = (data.npcs || []).map(n => ({
            homeX: n.x,
            homeY: n.y,
            moveTimer: Math.floor(Math.random() * 60),
            isMoving: n.npcType === 'wanderer',
            ...n
        }));
        districts = data.districts;
        Object.assign(player, data.player);
        inventory = data.inventory || [];
        uidCounter = data.uidCounter || 1;
        userBirthMonth = data.userBirthMonth || 12;
        userBirthDay = data.userBirthDay || 27;
        wallHP = {};
        bullets = [];
        birds = [];
        currentDistrictKey = '';
        checkKienAge();
        updateHUD();
        return true;
    } catch (e) {
        return false;
    }
}

function isPlayerInsideCave() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return false;
    const t = worldGrid[ty][tx];
    return t === 5 || t === 3 || t === 7;
}

function updateHUD() {
    const inside = isPlayerInsideCave();
    AudioSystem.syncEnvironment(inside);

    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) {
            showToast(`Entered District: ${dist.name.toUpperCase()}`);
        }
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (inside) {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;

    document.getElementById('bar-hunger').style.width = `${Math.max(0, Math.min(100, player.hunger))}%`;
    document.getElementById('bar-thirst').style.width = `${Math.max(0, Math.min(100, player.thirst))}%`;

    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') {
        const totalAmmo = inventory
            .filter(a => a.key === eq.ammoKey)
            .reduce((sum, a) => sum + (a.count || 0), 0);
        document.getElementById('hud-hand-item').textContent = `${eq.name} [${totalAmmo} ammo]`;
    } else {
        document.getElementById('hud-hand-item').textContent = eq ? eq.name : 'Bare Hands';
    }
}

// =========================================================================
// 5. DIGGING, PLACING BEDS & PROPS, SLEEPING, TRASH PILES & GUNFIRE
// =========================================================================
function primaryHandAction() {
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') {
        fireEquippedGun(eq);
    } else if (eq && eq.category === 'bed') {
        placeEquippedBed(eq);
    } else if (eq && eq.category === 'prop') {
        placeEquippedProp(eq);
    } else {
        digWallInFront();
    }
}

function placeEquippedBed(bedItem) {
    const reach = TILE_SIZE * 0.85;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);

    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx];

    if (tile !== 5 && tile !== 0) {
        showToast("Clear floor space required to set down a bed!");
        return;
    }

    worldGrid[ty][tx] = bedItem.tileType;
    inventory = inventory.filter(i => i.uid !== bedItem.uid);
    player.equippedId = null;
    updateHUD();
    showToast(`Placed ${bedItem.name}! Press [E] near it to sleep & save progress.`);
}

function placeEquippedProp(propItem) {
    const reach = TILE_SIZE * 0.85;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);

    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) return;
    const tile = worldGrid[ty][tx];

    if (tile !== 5 && tile !== 0) {
        showToast("Clear floor space required to place furniture/decor!");
        return;
    }

    // Allow placing small decor (like oil lamps/candles/weeds) onto a Scrap Table or Worn Rug, otherwise require empty tile
    const existingHere = placedProps.filter(p => p.tx === tx && p.ty === ty);
    const hasTableOrRug = existingHere.some(p => p.key === 'scrap_table' || p.key === 'worn_rug');
    const isSmallDecor = (propItem.slots === 1);

    if (existingHere.length > 0 && !(hasTableOrRug && isSmallDecor && existingHere.length === 1)) {
        showToast("Space already occupied! (You can set lamps, candles & weeds on a Scrap Table or Worn Rug)");
        return;
    }

    placedProps.push({
        id: uidCounter++,
        tx,
        ty,
        key: propItem.key,
        name: propItem.name,
        slots: propItem.slots,
        solidBlock: !!propItem.solidBlock,
        isStorage: !!propItem.isStorage,
        lightRadius: propItem.lightRadius || 0,
        lightStyle: propItem.lightStyle || null,
        storedItems: propItem.storedItems || []
    });

    inventory = inventory.filter(i => i.uid !== propItem.uid);
    player.equippedId = null;
    updateHUD();
    const hint = propItem.isStorage
        ? 'Press [E] to stash items inside, or [X] to pack it back up.'
        : 'Press [E] near it to pick it back up into your bag.';
    showToast(`Placed ${propItem.name}! ${hint}`);
}

function fireEquippedGun(gun) {
    if (player.fireCooldown > 0) return;
    const ammoStack = inventory.find(a => a.key === gun.ammoKey && a.count > 0);
    if (!ammoStack) {
        showToast(`Out of ${gun.ammoKey.replace('ammo_', '').replace('_', ' ').toUpperCase()}!`);
        return;
    }

    ammoStack.count -= 1;
    if (ammoStack.count <= 0) {
        inventory = inventory.filter(i => i.uid !== ammoStack.uid);
    }

    player.fireCooldown = gun.cooldown;
    player.swingTimer = 6;

    for (let p = 0; p < gun.pellets; p++) {
        const ang = player.angle + (Math.random() - 0.5) * gun.spread;
        bullets.push({
            x: player.x + Math.cos(player.angle) * 18,
            y: player.y + Math.sin(player.angle) * 18,
            vx: Math.cos(ang) * 12,
            vy: Math.sin(ang) * 12,
            life: 32
        });
    }
    updateHUD();
}

function digWallInFront() {
    player.swingTimer = 10;
    const reach = TILE_SIZE * 0.95;
    const tx = Math.floor((player.x + Math.cos(player.angle) * reach) / TILE_SIZE);
    const ty = Math.floor((player.y + Math.sin(player.angle) * reach) / TILE_SIZE);

    if (tx <= 1 || ty <= 1 || tx >= MAP_SIZE - 2 || ty >= MAP_SIZE - 2) {
        showToast("Bedrock perimeter—cannot dig deeper here.");
        return;
    }

    const tile = worldGrid[ty][tx];
    if (tile !== 1 && tile !== 2) {
        showToast("Nothing to dig directly in front of you.");
        return;
    }

    AudioSystem.playSFX('digging');

    const key = `${tx},${ty}`;
    if (!wallHP[key]) wallHP[key] = tile === 2 ? 120 : 90;

    const eq = inventory.find(i => i.uid === player.equippedId);
    const hasPickaxe = eq && eq.key === 'pickaxe';
    const dmg = hasPickaxe ? 45 : 15;

    wallHP[key] -= dmg;
    if (wallHP[key] <= 0) {
        worldGrid[ty][tx] = 5;
        delete wallHP[key];
        if (hasPickaxe) {
            const dropKey = tile === 2 ? 'ore' : 'scrap';
            const added = addItemToBag(dropKey);
            showToast(added ? `Carved Slum Cave & harvested ${dropKey.toUpperCase()}!` : `Carved Slum Cave! (Bag full)`);
        } else {
            showToast("Carved Slum Cave space! (Equip a Pickaxe to harvest resources & dig faster)");
        }
    } else {
        showToast(`Digging slum cave... (${Math.max(0, Math.ceil((wallHP[key] / (tile === 2 ? 120 : 90)) * 100))}% left)`);
    }
}

function pickUpProp(prop) {
    if (prop.isStorage && prop.storedItems && prop.storedItems.length > 0) {
        showToast("Empty the Wooden Storage Crate first before picking it up!");
        return;
    }
    if (addItemToBag(prop.key)) {
        placedProps = placedProps.filter(p => p.id !== prop.id);
        showToast(`Picked up ${prop.name} into bag.`);
    }
}

function interactNearby() {
    for (const npc of npcs) {
        if (Math.hypot(npc.x - player.x, npc.y - player.y) < TILE_SIZE * 1.45) {
            openNPCDialogue(npc);
            return;
        }
    }

    const ptx = Math.floor(player.x / TILE_SIZE);
    const pty = Math.floor(player.y / TILE_SIZE);

    // Check adjacent placed props (Storage Crates or picking up furniture/decor)
    for (let i = placedProps.length - 1; i >= 0; i--) {
        const prop = placedProps[i];
        if (prop.shopOwned) continue;
        if (Math.abs(prop.tx - ptx) <= 1 && Math.abs(prop.ty - pty) <= 1) {
            if (prop.isStorage) {
                openCrateStorage(prop);
                return;
            } else {
                pickUpProp(prop);
                return;
            }
        }
    }

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = ptx + dx, cy = pty + dy;
            if (cy < 0 || cx < 0 || cy >= MAP_SIZE || cx >= MAP_SIZE) continue;
            const tile = worldGrid[cy][cx];

            if (tile === 6) {
                openCommunicationBoard();
                return;
            }
            if (tile === 4) {
                worldGrid[cy][cx] = 0;
                AudioSystem.playSFX('digTrash');
                digTrashPile();
                return;
            }
            if (tile === 3 || tile === 7) {
                AudioSystem.playSFX('sleep');
                saveGameProgress();
                const bedLabel = tile === 3 ? 'Barebones Bed' : 'Sleeping Bag';
                showToast(`Slept in ${bedLabel}. Progress saved!`);
                return;
            }
        }
    }

    primaryHandAction();
}

function digTrashPile() {
    const roll = Math.random();
    if (roll < 0.16) {
        const cash = 15 + Math.floor(Math.random() * 86);
        player.rubleans += cash;
        AudioSystem.playSFX('money');
        updateHUD();
        showToast(`TRASH PILE: Found ${cash} Rubleans!`);
    } else if (roll < 0.27) {
        addItemToBag('bottle5l') && showToast("TRASH PILE: Found a 5L Water Bottle!");
    } else if (roll < 0.37) {
        addItemToBag('pickaxe') && showToast("TRASH PILE: Found a Rusty Pickaxe!");
    } else if (roll < 0.45) {
        addItemToBag('sleeping_bag') && showToast("TRASH PILE: Found a rolled-up Sleeping Bag!");
    } else if (roll < 0.55) {
        addItemToBag('water') && showToast("TRASH PILE: Found Murky Water (1L)!");
    } else if (roll < 0.62) {
        addItemToBag('tea') && showToast("TRASH PILE: Found Cold Slum Tea!");
    } else if (roll < 0.70) {
        addItemToBag('tincan') && showToast("TRASH PILE: Found Canned Beans!");
    } else if (roll < 0.76) {
        addItemToBag('jerky') && showToast("TRASH PILE: Found Mystery Jerky!");
    } else if (roll < 0.82) {
        addItemToBag('slum_chair') && showToast("TRASH PILE: Salvaged a Slum Chair!");
    } else if (roll < 0.87) {
        addItemToBag('worn_rug') && showToast("TRASH PILE: Salvaged a Worn Rug!");
    } else if (roll < 0.91) {
        addItemToBag('scrap_table') && showToast("TRASH PILE: Salvaged a Scrap Table!");
    } else if (roll < 0.95) {
        addItemToBag('storage_crate') && showToast("TRASH PILE: Salvaged a Wooden Storage Crate!");
    } else if (roll < 0.98) {
        if (addItemToBag('circuit')) {
            AudioSystem.playSFX('rare');
            showToast("TRASH PILE: RARE FIND! Old Circuit Board!");
        }
    } else {
        if (addItemToBag('watch')) {
            AudioSystem.playSFX('rare');
            showToast("TRASH PILE: RARE FIND! Broken Gold Watch!");
        }
    }
}

// =========================================================================
// 6. STALKER GRID INVENTORY, CONSUMABLES, 5L BOTTLE & CRATE STORAGE
// =========================================================================
const invModal = document.getElementById('inv-modal');
const invGridEl = document.getElementById('inv-grid');
const inspectorDesc = document.getElementById('inspector-desc');
const inspectorActions = document.getElementById('inspector-actions');

function openInventory() {
    invModal.style.display = 'flex';
    renderInventoryUI();
}

function closeInventory() {
    invModal.style.display = 'none';
}

function renderInventoryUI() {
    invGridEl.innerHTML = '';
    let cellsFilled = 0;

    inventory.forEach(item => {
        for (let s = 0; s < item.slots; s++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell occupied' + (item.uid === selectedItemUid ? ' selected' : '');
            if (s === 0) {
                const storageTag = item.key === 'bottle5l' && item.storedMode
                    ? ` [${item.storedMode.toUpperCase()}:${item.storedItems.length}]`
                    : '';
                const ammoTag = item.category === 'ammo' ? ` (${item.count})` : '';
                const eqTag = player.equippedId === item.uid ? '★ ' : '';
                cell.innerHTML = `<span class="slot-badge">${item.slots}s</span><strong>${eqTag}${item.name}${ammoTag}${storageTag}</strong>`;
            } else {
                cell.innerHTML = `<span style="color:#6d8a70; font-size:0.6rem;">║</span>`;
            }
            cell.addEventListener('click', () => {
                selectedItemUid = item.uid;
                renderInventoryUI();
            });
            invGridEl.appendChild(cell);
            cellsFilled++;
        }
    });

    for (let empty = cellsFilled; empty < MAX_SLOTS; empty++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.innerHTML = `<span style="color:#333;">·</span>`;
        invGridEl.appendChild(cell);
    }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) {
        inspectorDesc.textContent = `Slots used: ${getUsedSlots()}/${MAX_SLOTS}. Tap an item to use, equip, pack into a 5L Bottle, or drop.`;
        return;
    }

    let extraInfo = '';
    if (sel.key === 'bottle5l') {
        if (!sel.storedMode) {
            extraInfo = ' [Currently EMPTY - accepts Solids OR Liquids]';
        } else {
            extraInfo = ` [Holding ${sel.storedItems.length}/4 ${sel.storedMode.toUpperCase()}S: ${sel.storedItems.map(x => x.name).join(', ')}]`;
        }
    }
    inspectorDesc.textContent = `${sel.name} (${sel.slots} slots | ${sel.category.toUpperCase()} | Est. ${sel.value} Ɍ¥) — ${sel.desc}${extraInfo}`;

    if (sel.hungerRestore || sel.thirstRestore) {
        const useBtn = document.createElement('button');
        useBtn.className = 'action-mini-btn';
        useBtn.textContent = sel.category === 'liquid' ? 'DRINK' : 'EAT';
        useBtn.onclick = () => {
            player.hunger = Math.max(0, Math.min(100, player.hunger + (sel.hungerRestore || 0)));
            player.thirst = Math.max(0, Math.min(100, player.thirst + (sel.thirstRestore || 0)));
            inventory = inventory.filter(i => i.uid !== sel.uid);
            if (player.equippedId === sel.uid) player.equippedId = null;
            selectedItemUid = null;
            updateHUD();
            renderInventoryUI();
            showToast(`Consumed ${sel.name}!`);
        };
        inspectorActions.appendChild(useBtn);
    }

    if (sel.category !== 'ammo') {
        const eqBtn = document.createElement('button');
        eqBtn.className = 'action-mini-btn';
        eqBtn.textContent = player.equippedId === sel.uid ? 'UNEQUIP' : 'HOLD IN HANDS';
        eqBtn.onclick = () => {
            player.equippedId = (player.equippedId === sel.uid) ? null : sel.uid;
            updateHUD();
            renderInventoryUI();
        };
        inspectorActions.appendChild(eqBtn);
    }

    if (sel.category === 'solid' || sel.category === 'liquid') {
        const compatibleBottle = inventory.find(b =>
            b.key === 'bottle5l' &&
            b.storedItems.length < 4 &&
            (b.storedMode === null || b.storedMode === sel.category)
        );
        if (compatibleBottle) {
            const packBtn = document.createElement('button');
            packBtn.className = 'action-mini-btn';
            packBtn.textContent = `PUT IN 5L BOTTLE (${sel.category.toUpperCase()})`;
            packBtn.onclick = () => {
                compatibleBottle.storedMode = sel.category;
                compatibleBottle.storedItems.push({ ...sel });
                inventory = inventory.filter(i => i.uid !== sel.uid);
                if (player.equippedId === sel.uid) player.equippedId = null;
                selectedItemUid = compatibleBottle.uid;
                updateHUD();
                renderInventoryUI();
                showToast(`Stored ${sel.name} inside 5L Bottle! (Locked to ${sel.category}s)`);
            };
            inspectorActions.appendChild(packBtn);
        }
    }

    if (sel.key === 'bottle5l' && sel.storedItems.length > 0) {
        const unpackBtn = document.createElement('button');
        unpackBtn.className = 'action-mini-btn';
        unpackBtn.textContent = 'UNPACK 1 ITEM';
        unpackBtn.onclick = () => {
            const nextItem = sel.storedItems[sel.storedItems.length - 1];
            if (getUsedSlots() + nextItem.slots > MAX_SLOTS) {
                showToast("Not enough free bag slots to unpack!");
                return;
            }
            sel.storedItems.pop();
            if (sel.storedItems.length === 0) sel.storedMode = null;
            inventory.push(nextItem);
            updateHUD();
            renderInventoryUI();
            showToast(`Unpacked ${nextItem.name} from 5L Bottle.`);
        };
        inspectorActions.appendChild(unpackBtn);
    }

    const dropBtn = document.createElement('button');
    dropBtn.className = 'action-mini-btn';
    dropBtn.textContent = 'DROP';
    dropBtn.onclick = () => {
        inventory = inventory.filter(i => i.uid !== sel.uid);
        if (player.equippedId === sel.uid) player.equippedId = null;
        selectedItemUid = null;
        updateHUD();
        renderInventoryUI();
        showToast(`Dropped ${sel.name}.`);
    };
    inspectorActions.appendChild(dropBtn);
}

document.getElementById('btn-open-inv').addEventListener('click', openInventory);
document.getElementById('close-inv-btn').addEventListener('click', closeInventory);

// =========================================================================
// 7. NPC DIALOGUE, EXCHANGE BROKER, GUN SHOP, UNIVERSHOP, CRATE & BOARD
// =========================================================================
const talkModal = document.getElementById('talk-modal');
const talkNpcName = document.getElementById('talk-npc-name');
const talkDialogue = document.getElementById('talk-dialogue');
const exchangeSection = document.getElementById('exchange-section');
const exchangeSubtitle = document.getElementById('exchange-subtitle');
const exchangeList = document.getElementById('exchange-list');

function openCrateStorage(crateProp) {
    activeCrateProp = crateProp;
    talkNpcName.textContent = `WOODEN STORAGE CRATE (${crateProp.storedItems.length}/12 ITEMS)`;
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

    // Option to pack up empty crate
    const packRow = document.createElement('div');
    packRow.className = 'exchange-row';
    packRow.innerHTML = `
        <span style="color:#aaa;">Pack Crate back into Inventory</span>
        <button class="action-mini-btn">PICK UP CRATE</button>
    `;
    packRow.querySelector('button').onclick = () => {
        if (activeCrateProp.storedItems.length > 0) {
            showToast("Take all items out of the crate before picking it up!");
            return;
        }
        if (addItemToBag('storage_crate')) {
            placedProps = placedProps.filter(p => p.id !== activeCrateProp.id);
            activeCrateProp = null;
            talkModal.style.display = 'none';
            showToast("Packed Wooden Storage Crate back into your bag.");
        }
    };
    exchangeList.appendChild(packRow);

    // Items currently inside crate
    if (activeCrateProp.storedItems.length > 0) {
        const headerIn = document.createElement('div');
        headerIn.style.cssText = 'color:#80e27e; font-size:0.75rem; margin-top:6px;';
        headerIn.textContent = 'INSIDE CRATE (Click to take):';
        exchangeList.appendChild(headerIn);

        activeCrateProp.storedItems.forEach((item, idx) => {
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.innerHTML = `
                <span>${item.name} (${item.slots}s)</span>
                <button class="action-mini-btn">TAKE</button>
            `;
            row.querySelector('button').onclick = () => {
                if (getUsedSlots() + item.slots > MAX_SLOTS) {
                    showToast(`Bag full! Need ${item.slots} slots.`);
                    return;
                }
                activeCrateProp.storedItems.splice(idx, 1);
                inventory.push(item);
                updateHUD();
                renderCrateUI();
            };
            exchangeList.appendChild(row);
        });
    }

    // Items in player's bag that can be stashed
    if (inventory.length > 0) {
        const headerBag = document.createElement('div');
        headerBag.style.cssText = 'color:#ffd54f; font-size:0.75rem; margin-top:6px;';
        headerBag.textContent = 'YOUR BAG (Click to stash):';
        exchangeList.appendChild(headerBag);

        inventory.forEach(item => {
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.innerHTML = `
                <span>${item.name} (${item.slots}s)</span>
                <button class="action-mini-btn">STASH</button>
            `;
            row.querySelector('button').onclick = () => {
                if (activeCrateProp.storedItems.length >= 12) {
                    showToast("Crate is full (12/12 items)!");
                    return;
                }
                activeCrateProp.storedItems.push(item);
                inventory = inventory.filter(i => i.uid !== item.uid);
                if (player.equippedId === item.uid) player.equippedId = null;
                updateHUD();
                renderCrateUI();
            };
            exchangeList.appendChild(row);
        });
    }
}

function openNPCDialogue(npc) {
    activeCrateProp = null;
    talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') {
        const line = BROKER_DIALOGUES[Math.floor(Math.random() * 3)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'EXCHANGE COUNTER (Sell scavenged goods, furniture & mined slum ore for Rubleans):';
        renderExchangeList();
    } else if (npc.npcType === 'gunshop') {
        const line = GUNSMITH_DIALOGUES[Math.floor(Math.random() * 3)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'GUN SHOP CATALOG (Firearms & matching ammunition):';
        renderShopCatalog([
            'scrap_pistol', 'ammo_scrap_pistol',
            'solid_pistol', 'ammo_solid_pistol',
            'scrap_shotty', 'ammo_scrap_shotty',
            'solid_rifle', 'ammo_solid_rifle'
        ]);
    } else if (npc.npcType === 'univershop') {
        const line = UNIVERSHOP_DIALOGUES[Math.floor(Math.random() * 3)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'UNIVERSHOP (Supplies, small cave decor, lamps, candles, ammo & rare scrap weapons):';
        const univerKeys = [
            'oil_lamp', 'flickering_candle', 'potted_weed',
            'water', 'tea', 'ration', 'tincan', 'jerky',
            'bottle5l', 'pickaxe', 'sleeping_bag', 'bare_bed',
            'ammo_scrap_pistol', 'ammo_solid_pistol', 'ammo_scrap_shotty', 'ammo_solid_rifle'
        ];
        if (npc.hasRareScrapGun) {
            univerKeys.push(npc.rareGunKey);
        }
        renderShopCatalog(univerKeys);
    } else {
        const line = WANDERER_DIALOGUES[Math.floor(Math.random() * WANDERER_DIALOGUES.length)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'none';
    }
    talkModal.style.display = 'flex';
}

function renderExchangeList() {
    exchangeList.innerHTML = '';
    if (inventory.length === 0) {
        exchangeList.innerHTML = `<div style="color:#666; font-size:0.8rem;">Your bag is empty. Dig trash piles or mine slum walls first!</div>`;
        return;
    }
    inventory.forEach(item => {
        const bonus = item.storedItems ? item.storedItems.reduce((s, x) => s + x.value, 0) : 0;
        const totalVal = item.value + bonus;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `
            <span>${item.name}${bonus > 0 ? ' (+Contents)' : ''}</span>
            <button class="action-mini-btn">SELL FOR ${totalVal} Ɍ¥</button>
        `;
        row.querySelector('button').onclick = () => {
            player.rubleans += totalVal;
            AudioSystem.playSFX('money');
            inventory = inventory.filter(i => i.uid !== item.uid);
            if (player.equippedId === item.uid) player.equippedId = null;
            updateHUD();
            renderExchangeList();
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
        row.innerHTML = `
            <span><strong>${tpl.name}</strong> (${tpl.slots}s) — <span style="color:#888;">${tpl.desc}</span></span>
            <button class="action-mini-btn">BUY (${tpl.shopPrice} Ɍ¥)</button>
        `;
        row.querySelector('button').onclick = () => {
            if (player.rubleans < tpl.shopPrice) {
                showToast(`Not enough Rubleans! Need ${tpl.shopPrice} Ɍ¥.`);
                return;
            }
            if (addItemToBag(tpl.key)) {
                player.rubleans -= tpl.shopPrice;
                AudioSystem.playSFX('money');
                updateHUD();
                showToast(`Purchased ${tpl.name} for ${tpl.shopPrice} Rubleans!`);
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
        talkDialogue.textContent = `"TRANSMISSION VERIFIED: ${player.rubleans.toLocaleString()} Rubleans confirmed. Upper-tier residency transfer approved. You no longer have to live in the slums."`;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `
            <span style="color:#76d482;"><strong>ASCEND OUT OF THE SLUMS (50,000 Ɍ¥)</strong></span>
            <button class="action-mini-btn">ASCEND NOW</button>
        `;
        row.querySelector('button').onclick = () => {
            talkModal.style.display = 'none';
            gameActive = false;
            cancelAnimationFrame(gameAnimId);
            gameLayer.style.display = 'none';
            menuLayer.style.display = 'block';
            AudioSystem.playTrack('menu');
            showToast(`VICTORY! Kien paid 50,000 Rubleans and escaped the slums!`);
        };
        exchangeList.appendChild(row);
    } else {
        const remaining = GOAL - player.rubleans;
        talkDialogue.textContent = `"UPLINK LOCKED: You currently hold ${player.rubleans.toLocaleString()} / 50,000 Rubleans. Gather ${remaining.toLocaleString()} more Rubleans to communicate a level-up out of the slums."`;
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `<span style="color:#888;">Keep scavenging trash piles, mining alloy veins, and trading at Exchange Brokers.</span>`;
        exchangeList.appendChild(row);
    }
    talkModal.style.display = 'flex';
}

document.getElementById('close-talk-btn').addEventListener('click', () => {
    activeCrateProp = null;
    talkModal.style.display = 'none';
});

// =========================================================================
// 8. INPUT HANDLING, NPC WANDERING, AMBIENT BIRDS & RAYCAST VISION RENDERER
// =========================================================================
const keys = {};
let joyVec = { x: 0, y: 0 };

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (!gameActive) return;
    if (e.key.toLowerCase() === 'i') {
        invModal.style.display === 'flex' ? closeInventory() : openInventory();
    } else if (e.key.toLowerCase() === 'e') {
        if (talkModal.style.display === 'flex') {
            activeCrateProp = null;
            talkModal.style.display = 'none';
        } else {
            interactNearby();
        }
    } else if (e.key === ' ') {
        primaryHandAction();
    }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

worldCanvas.addEventListener('mousemove', e => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    const rect = worldCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    player.angle = Math.atan2(my - worldCanvas.height / 2, mx - worldCanvas.width / 2);
});

worldCanvas.addEventListener('mousedown', () => {
    if (!gameActive || selectedUIMode !== 'PC UI') return;
    if (invModal.style.display === 'flex' || talkModal.style.display === 'flex') return;
    primaryHandAction();
});

const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
let joyTouchId = null;

joyZone.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystick(t.clientX, t.clientY);
});

joyZone.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
    }
});

const resetJoystick = () => {
    joyTouchId = null;
    joyVec = { x: 0, y: 0 };
    joyKnob.style.transform = 'translate(0px, 0px)';
};
joyZone.addEventListener('touchend', resetJoystick);
joyZone.addEventListener('touchcancel', resetJoystick);

function updateJoystick(clientX, clientY) {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const maxR = 38;
    if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec.x = dx / maxR;
    joyVec.y = dy / maxR;
    if (dist > 6) {
        player.angle = Math.atan2(dy, dx);
    }
}

document.getElementById('mob-btn-interact').addEventListener('click', interactNearby);
document.getElementById('mob-btn-dig').addEventListener('click', primaryHandAction);

function isWallAt(px, py) {
    const tx = Math.floor(px / TILE_SIZE);
    const ty = Math.floor(py / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return true;
    return worldGrid[ty][tx] === 1 || worldGrid[ty][tx] === 2;
}

function isSolidCollisionAt(px, py) {
    if (isWallAt(px, py)) return true;
    const tx = Math.floor(px / TILE_SIZE);
    const ty = Math.floor(py / TILE_SIZE);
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
            if (npc.npcType === 'wanderer') {
                npc.isMoving = Math.random() < 0.78;
                npc.moveTimer = 50 + Math.floor(Math.random() * 110);
                const cardinals = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
                npc.angle = Math.random() < 0.65
                    ? cardinals[Math.floor(Math.random() * cardinals.length)]
                    : Math.random() * Math.PI * 2;
            } else {
                npc.isMoving = Math.random() < 0.45;
                npc.moveTimer = 70 + Math.floor(Math.random() * 120);
                const distFromHome = Math.hypot((npc.homeX || npc.x) - npc.x, (npc.homeY || npc.y) - npc.y);
                if (distFromHome > TILE_SIZE * 1.1 && npc.homeX !== undefined) {
                    npc.angle = Math.atan2(npc.homeY - npc.y, npc.homeX - npc.x);
                    npc.isMoving = true;
                } else {
                    npc.angle = Math.random() * Math.PI * 2;
                }
            }
        }

        if (!npc.isMoving) return;

        const speed = npc.npcType === 'wanderer' ? 1.15 : 0.65;
        const nx = npc.x + Math.cos(npc.angle) * speed;
        const ny = npc.y + Math.sin(npc.angle) * speed;
        const r = 12;

        const targetTileX = Math.floor(nx / TILE_SIZE);
        const targetTileY = Math.floor(ny / TILE_SIZE);
        const targetTile = (worldGrid[targetTileY] && worldGrid[targetTileY][targetTileX] !== undefined)
            ? worldGrid[targetTileY][targetTileX]
            : 1;

        const allowedTile = npc.npcType === 'wanderer' ? (targetTile === 0) : (targetTile === 5);

        if (allowedTile &&
            !isSolidCollisionAt(nx - r, ny - r) && !isSolidCollisionAt(nx + r, ny - r) &&
            !isSolidCollisionAt(nx - r, ny + r) && !isSolidCollisionAt(nx + r, ny + r)) {
            npc.x = nx;
            npc.y = ny;
        } else {
            npc.angle += Math.PI * 0.5 + (Math.random() - 0.5) * 0.6;
            npc.moveTimer = 25;
        }
    });
}

function updateBirds(now, screenW, screenH) {
    if (now - lastBirdCheckTime >= 1000) {
        lastBirdCheckTime = now;
        if (Math.random() < 0.25 && birds.length < 2) {
            const margin = 140;
            const side = Math.floor(Math.random() * 4);
            let sx, sy, ex, ey;

            if (side === 0) {
                sx = -margin;
                sy = Math.random() * screenH;
                ex = screenW + margin;
                ey = Math.random() * screenH;
            } else if (side === 1) {
                sx = screenW + margin;
                sy = Math.random() * screenH;
                ex = -margin;
                ey = Math.random() * screenH;
            } else if (side === 2) {
                sx = Math.random() * screenW;
                sy = -margin;
                ex = Math.random() * screenW;
                ey = screenH + margin;
            } else {
                sx = Math.random() * screenW;
                sy = screenH + margin;
                ex = Math.random() * screenW;
                ey = -margin;
            }

            const flyAngle = Math.atan2(ey - sy, ex - sx);
            const speed = 15 + Math.random() * 6;

            birds.push({
                sx,
                sy,
                vx: Math.cos(flyAngle) * speed,
                vy: Math.sin(flyAngle) * speed,
                angle: flyAngle,
                scale: 2.1 + Math.random() * 0.65,
                flapPhase: Math.random() * Math.PI * 2
            });
        }
    }

    const bound = 220;
    for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.sx += b.vx;
        b.sy += b.vy;
        b.flapPhase += 0.34;
        if (b.sx < -bound || b.sx > screenW + bound || b.sy < -bound || b.sy > screenH + bound) {
            birds.splice(i, 1);
        }
    }
}

function drawBird(bx, by, angle, flapPhase, scale) {
    const flap = Math.sin(flapPhase);
    const wingReach = 28 * scale;
    const sweepBack = (-8 - flap * 9) * scale;

    wCtx.save();
    wCtx.translate(bx + 42, by + 56);
    wCtx.rotate(angle);
    wCtx.scale(scale * 0.55, scale * 0.55);
    wCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    drawBirdSilhouettePath(wingReach, sweepBack);
    wCtx.fill();
    wCtx.restore();

    wCtx.save();
    wCtx.translate(bx, by);
    wCtx.rotate(angle);
    wCtx.scale(scale, scale);

    wCtx.fillStyle = '#141619';
    wCtx.strokeStyle = '#7e8790';
    wCtx.lineWidth = 1.4;
    drawBirdSilhouettePath(wingReach, sweepBack);
    wCtx.fill();
    wCtx.stroke();

    wCtx.fillStyle = '#b89458';
    wCtx.beginPath();
    wCtx.moveTo(16, -2);
    wCtx.lineTo(22, 0);
    wCtx.lineTo(16, 2);
    wCtx.closePath();
    wCtx.fill();

    wCtx.restore();
}

function drawBirdSilhouettePath(wingReach, sweepBack) {
    wCtx.beginPath();
    wCtx.moveTo(16, 0);
    wCtx.quadraticCurveTo(11, -4, 5, -4);
    wCtx.quadraticCurveTo(2, -wingReach * 0.55, sweepBack, -wingReach);
    wCtx.lineTo(sweepBack - 5, -wingReach * 0.72);
    wCtx.lineTo(sweepBack - 2, -wingReach * 0.45);
    wCtx.quadraticCurveTo(-5, -8, -11, -3);
    wCtx.lineTo(-22, -7);
    wCtx.lineTo(-19, 0);
    wCtx.lineTo(-22, 7);
    wCtx.lineTo(-11, 3);
    wCtx.quadraticCurveTo(-5, 8, sweepBack - 2, wingReach * 0.45);
    wCtx.lineTo(sweepBack - 5, wingReach * 0.72);
    wCtx.lineTo(sweepBack, wingReach);
    wCtx.quadraticCurveTo(2, wingReach * 0.55, 5, 4);
    wCtx.quadraticCurveTo(11, 4, 16, 0);
    wCtx.closePath();
}

function updatePlayer() {
    if (invModal.style.display === 'flex' || talkModal.style.display === 'flex') {
        AudioSystem.setWalking(false);
        return;
    }

    let vx = 0, vy = 0;
    if (keys['w'] || keys['arrowup']) vy -= 1;
    if (keys['s'] || keys['arrowdown']) vy += 1;
    if (keys['a'] || keys['arrowleft']) vx -= 1;
    if (keys['d'] || keys['arrowright']) vx += 1;

    if (Math.abs(joyVec.x) > 0.1 || Math.abs(joyVec.y) > 0.1) {
        vx = joyVec.x;
        vy = joyVec.y;
    } else if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        vx /= len;
        vy /= len;
    }

    const moving = (vx !== 0 || vy !== 0);
    AudioSystem.setWalking(moving);

    const nx = player.x + vx * player.speed;
    const ny = player.y + vy * player.speed;
    const r = player.radius - 2;

    if (!isSolidCollisionAt(nx - r, player.y - r) && !isSolidCollisionAt(nx + r, player.y - r) &&
        !isSolidCollisionAt(nx - r, player.y + r) && !isSolidCollisionAt(nx + r, player.y + r)) {
        player.x = nx;
    }
    if (!isSolidCollisionAt(player.x - r, ny - r) && !isSolidCollisionAt(player.x + r, ny - r) &&
        !isSolidCollisionAt(player.x - r, ny + r) && !isSolidCollisionAt(player.x + r, ny + r)) {
        player.y = ny;
    }

    player.hunger = Math.max(0, player.hunger - (moving ? 0.008 : 0.003));
    player.thirst = Math.max(0, player.thirst - (moving ? 0.012 : 0.005));

    if (player.hunger === 0 || player.thirst === 0) {
        player.speed = 2.0;
    } else {
        player.speed = player.baseSpeed;
    }

    if (player.swingTimer > 0) player.swingTimer--;
    if (player.fireCooldown > 0) player.fireCooldown--;

    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        if (b.life <= 0 || isWallAt(b.x, b.y)) {
            bullets.splice(i, 1);
        }
    }

    updateHUD();
}

function castVisionPolygon(camX, camY, insideCave, district) {
    const fov = insideCave ? Math.PI * 0.72 : Math.PI * 0.58;
    const maxDist = insideCave ? district.caveVision : district.streetVision;
    const rayCount = 100;
    const points = [{ x: player.x - camX, y: player.y - camY }];

    for (let i = 0; i <= rayCount; i++) {
        const rayAngle = player.angle - fov / 2 + (fov * i) / rayCount;
        const cos = Math.cos(rayAngle);
        const sin = Math.sin(rayAngle);
        let dist = 0;
        const step = 6;

        while (dist < maxDist) {
            dist += step;
            const rx = player.x + cos * dist;
            const ry = player.y + sin * dist;
            if (isWallAt(rx, ry)) {
                dist += 8;
                break;
            }
        }
        points.push({
            x: player.x + cos * dist - camX,
            y: player.y + sin * dist - camY
        });
    }
    return points;
}

function drawTrashPileSprite(sx, sy) {
    const cx = sx + TILE_SIZE / 2;
    const cy = sy + TILE_SIZE / 2;

    wCtx.fillStyle = '#3b372c';
    wCtx.beginPath();
    wCtx.arc(cx - 5, cy + 4, 10, 0, Math.PI * 2);
    wCtx.arc(cx + 6, cy + 3, 9, 0, Math.PI * 2);
    wCtx.arc(cx, cy - 4, 9, 0, Math.PI * 2);
    wCtx.fill();

    wCtx.fillStyle = '#5c5543';
    wCtx.beginPath();
    wCtx.moveTo(cx - 9, cy + 2);
    wCtx.lineTo(cx - 2, cy - 9);
    wCtx.lineTo(cx + 7, cy - 1);
    wCtx.lineTo(cx + 2, cy + 7);
    wCtx.closePath();
    wCtx.fill();

    wCtx.strokeStyle = '#9c947c';
    wCtx.lineWidth = 2;
    wCtx.beginPath();
    wCtx.moveTo(cx + 3, cy - 3);
    wCtx.lineTo(cx + 12, cy - 10);
    wCtx.stroke();

    wCtx.fillStyle = '#7c8580';
    wCtx.fillRect(cx - 8, cy + 3, 6, 4);
}

function drawPlacedPropSprite(prop, sx, sy, now) {
    const cx = sx + TILE_SIZE / 2;
    const cy = sy + TILE_SIZE / 2;

    if (prop.key === 'worn_rug') {
        wCtx.fillStyle = '#59332b';
        wCtx.fillRect(sx + 4, sy + 7, TILE_SIZE - 8, TILE_SIZE - 14);
        wCtx.strokeStyle = '#8f5d4e';
        wCtx.lineWidth = 1.5;
        wCtx.strokeRect(sx + 7, sy + 10, TILE_SIZE - 14, TILE_SIZE - 20);
    } else if (prop.key === 'scrap_table') {
        wCtx.fillStyle = '#52493f';
        wCtx.strokeStyle = '#877969';
        wCtx.lineWidth = 2;
        wCtx.fillRect(sx + 5, sy + 8, TILE_SIZE - 10, TILE_SIZE - 16);
        wCtx.strokeRect(sx + 5, sy + 8, TILE_SIZE - 10, TILE_SIZE - 16);
        wCtx.beginPath();
        wCtx.moveTo(sx + 10, sy + 14);
        wCtx.lineTo(sx + TILE_SIZE - 10, sy + TILE_SIZE - 14);
        wCtx.stroke();
    } else if (prop.key === 'slum_chair') {
        wCtx.fillStyle = '#474c52';
        wCtx.strokeStyle = '#7c848d';
        wCtx.lineWidth = 1.5;
        wCtx.fillRect(cx - 8, cy - 8, 16, 16);
        wCtx.strokeRect(cx - 8, cy - 8, 16, 16);
        wCtx.fillStyle = '#687078';
        wCtx.fillRect(cx - 8, cy - 11, 16, 4);
    } else if (prop.key === 'storage_crate') {
        wCtx.fillStyle = '#634729';
        wCtx.strokeStyle = '#9e7649';
        wCtx.lineWidth = 2;
        wCtx.fillRect(sx + 6, sy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
        wCtx.strokeRect(sx + 6, sy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
        wCtx.beginPath();
        wCtx.moveTo(sx + 6, sy + 6);
        wCtx.lineTo(sx + TILE_SIZE - 6, sy + TILE_SIZE - 6);
        wCtx.moveTo(sx + TILE_SIZE - 6, sy + 6);
        wCtx.lineTo(sx + 6, sy + TILE_SIZE - 6);
        wCtx.stroke();
    } else if (prop.key === 'oil_lamp') {
        // Brass base + glass chimney + steady flame
        wCtx.fillStyle = '#b58938';
        wCtx.beginPath();
        wCtx.arc(cx, cy + 2, 6, 0, Math.PI * 2);
        wCtx.fill();
        wCtx.fillStyle = '#ffd97d';
        wCtx.beginPath();
        wCtx.arc(cx, cy - 1, 3.2, 0, Math.PI * 2);
        wCtx.fill();
    } else if (prop.key === 'flickering_candle') {
        const flicker = Math.sin(now * 0.025 + prop.id) * 0.9;
        wCtx.fillStyle = '#d9d2c5';
        wCtx.fillRect(cx - 2.5, cy - 1, 5, 7);
        wCtx.fillStyle = '#ffae34';
        wCtx.beginPath();
        wCtx.arc(cx + flicker * 0.4, cy - 4, 2.5 + flicker * 0.4, 0, Math.PI * 2);
        wCtx.fill();
    } else if (prop.key === 'potted_weed') {
        // Tin can pot
        wCtx.fillStyle = '#6b7075';
        wCtx.fillRect(cx - 5, cy, 10, 8);
        // Hardy gray-green weed leaves
        wCtx.strokeStyle = '#678c62';
        wCtx.lineWidth = 2;
        wCtx.beginPath();
        wCtx.moveTo(cx, cy); wCtx.lineTo(cx - 7, cy - 7);
        wCtx.moveTo(cx, cy); wCtx.lineTo(cx, cy - 10);
        wCtx.moveTo(cx, cy); wCtx.lineTo(cx + 7, cy - 6);
        wCtx.stroke();
    }
}

function renderWorld(now) {
    if (!gameActive) return;

    if (worldCanvas.width !== window.innerWidth || worldCanvas.height !== window.innerHeight) {
        worldCanvas.width = window.innerWidth;
        worldCanvas.height = window.innerHeight;
    }

    const w = worldCanvas.width;
    const h = worldCanvas.height;
    const tNow = now || performance.now();

    updatePlayer();
    updateNPCs();
    updateBirds(tNow, w, h);

    const camX = player.x - w / 2;
    const camY = player.y - h / 2;
    const insideCave = isPlayerInsideCave();
    const district = getDistrictAt(player.x, player.y);

    wCtx.fillStyle = insideCave ? '#181411' : `rgb(${district.fogRgb})`;
    wCtx.fillRect(0, 0, w, h);

    const visPoly = castVisionPolygon(camX, camY, insideCave, district);

    wCtx.save();
    wCtx.beginPath();
    wCtx.moveTo(visPoly[0].x, visPoly[0].y);
    for (let i = 1; i < visPoly.length; i++) {
        wCtx.lineTo(visPoly[i].x, visPoly[i].y);
    }
    wCtx.closePath();
    wCtx.clip();

    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const endCol = Math.min(MAP_SIZE - 1, Math.ceil((camX + w) / TILE_SIZE));
    const startRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const endRow = Math.min(MAP_SIZE - 1, Math.ceil((camY + h) / TILE_SIZE));

    for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
            const sx = c * TILE_SIZE - camX;
            const sy = r * TILE_SIZE - camY;
            const tile = worldGrid[r][c];

            if (tile === 5 || tile === 3 || tile === 7) {
                wCtx.fillStyle = '#2d231b';
                wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
                wCtx.strokeStyle = '#3b2e24';
                wCtx.lineWidth = 1;
                wCtx.strokeRect(sx, sy, TILE_SIZE, TILE_SIZE);
            } else {
                wCtx.fillStyle = '#18191b';
                wCtx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
                wCtx.strokeStyle = '#222426';
                wCtx.lineWidth = 1;
                wCtx.strokeRect(sx, sy, TILE_SIZE, TILE_SIZE);
            }

            if (tile === 1) {
                wCtx.fillStyle = '#332f2a';
                wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
                wCtx.strokeStyle = '#4a443d';
                wCtx.strokeRect(sx + 2, sy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            } else if (tile === 2) {
                wCtx.fillStyle = '#3a3428';
                wCtx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
                wCtx.fillStyle = '#8fa372';
                wCtx.fillRect(sx + 10, sy + 10, 9, 9);
                wCtx.fillRect(sx + 24, sy + 22, 8, 8);
            } else if (tile === 3) {
                wCtx.fillStyle = '#5c3f28';
                wCtx.fillRect(sx + 6, sy + 4, TILE_SIZE - 12, TILE_SIZE - 8);
                wCtx.fillStyle = '#a8967d';
                wCtx.fillRect(sx + 9, sy + 7, TILE_SIZE - 18, 10);
            } else if (tile === 7) {
                wCtx.fillStyle = '#364d3c';
                wCtx.fillRect(sx + 9, sy + 5, TILE_SIZE - 18, TILE_SIZE - 10);
                wCtx.strokeStyle = '#6d9477';
                wCtx.strokeRect(sx + 9, sy + 5, TILE_SIZE - 18, TILE_SIZE - 10);
                wCtx.fillStyle = '#8eb899';
                wCtx.fillRect(sx + 12, sy + 8, TILE_SIZE - 24, 8);
            } else if (tile === 4) {
                drawTrashPileSprite(sx, sy);
            } else if (tile === 6) {
                wCtx.fillStyle = '#1d3240';
                wCtx.fillRect(sx + 5, sy + 6, TILE_SIZE - 10, TILE_SIZE - 12);
                wCtx.strokeStyle = '#6ec6ff';
                wCtx.lineWidth = 2;
                wCtx.strokeRect(sx + 5, sy + 6, TILE_SIZE - 10, TILE_SIZE - 12);
                wCtx.fillStyle = '#bfe6ff';
                wCtx.font = 'bold 9px monospace';
                wCtx.textAlign = 'center';
                wCtx.fillText('BOARD', sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 3);
            }
        }
    }

    // Draw Placed Furniture & Decorative Props (Rugs/Tables first, then Chairs/Crates, then Small Tabletop Decor)
    const layerOrder = { worn_rug: 0, scrap_table: 1, slum_chair: 2, storage_crate: 2, oil_lamp: 3, flickering_candle: 3, potted_weed: 3 };
    const sortedProps = [...placedProps].sort((a, b) => (layerOrder[a.key] || 1) - (layerOrder[b.key] || 1));

    sortedProps.forEach(prop => {
        const sx = prop.tx * TILE_SIZE - camX;
        const sy = prop.ty * TILE_SIZE - camY;
        if (sx < -60 || sy < -60 || sx > w + 60 || sy > h + 60) return;
        drawPlacedPropSprite(prop, sx, sy, tNow);
    });

    // Warm light pools from Oil Lamps & Flickering Candles
    sortedProps.forEach(prop => {
        if (!prop.lightRadius) return;
        const lx = (prop.tx + 0.5) * TILE_SIZE - camX;
        const ly = (prop.ty + 0.5) * TILE_SIZE - camY;
        if (lx < -200 || ly < -200 || lx > w + 200 || ly > h + 200) return;

        const flickerMod = prop.lightStyle === 'candle'
            ? (1 + Math.sin(tNow * 0.022 + prop.id * 3.1) * 0.12)
            : (1 + Math.sin(tNow * 0.006 + prop.id) * 0.03);
        const rad = prop.lightRadius * flickerMod;

        const glow = wCtx.createRadialGradient(lx, ly, 4, lx, ly, rad);
        if (prop.lightStyle === 'oil') {
            glow.addColorStop(0, 'rgba(255, 200, 105, 0.34)');
            glow.addColorStop(0.55, 'rgba(255, 165, 70, 0.14)');
            glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
        } else {
            glow.addColorStop(0, 'rgba(255, 175, 75, 0.30)');
            glow.addColorStop(0.6, 'rgba(235, 130, 45, 0.11)');
            glow.addColorStop(1, 'rgba(220, 110, 30, 0)');
        }
        wCtx.fillStyle = glow;
        wCtx.beginPath();
        wCtx.arc(lx, ly, rad, 0, Math.PI * 2);
        wCtx.fill();
    });

    // Draw NPCs
    npcs.forEach(npc => {
        const nx = npc.x - camX;
        const ny = npc.y - camY;
        if (nx < -50 || ny < -50 || nx > w + 50 || ny > h + 50) return;

        drawCircleCharacter(nx, ny, 14, npc.angle, npc.color, false);

        let nameColor = '#cde4f2';
        if (npc.npcType === 'broker') nameColor = '#ffd54f';
        else if (npc.npcType === 'gunshop') nameColor = '#ff8a80';
        else if (npc.npcType === 'univershop') nameColor = '#80e27e';

        wCtx.fillStyle = nameColor;
        wCtx.font = 'bold 11px "Courier New", monospace';
        wCtx.textAlign = 'center';
        wCtx.fillText(npc.name, nx, ny - 22);
        if (npc.npcType !== 'wanderer') {
            wCtx.font = '9px "Courier New", monospace';
            wCtx.fillText(`[${npc.role}]`, nx, ny - 33);
        }
    });

    // Draw Bullets
    wCtx.fillStyle = '#ffdf73';
    bullets.forEach(b => {
        wCtx.beginPath();
        wCtx.arc(b.x - camX, b.y - camY, 2.5, 0, Math.PI * 2);
        wCtx.fill();
    });

    if (insideCave) {
        const warmGrad = wCtx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, district.caveVision);
        warmGrad.addColorStop(0, 'rgba(255, 185, 110, 0.11)');
        warmGrad.addColorStop(0.7, 'rgba(255, 160, 80, 0.04)');
        warmGrad.addColorStop(1, 'rgba(24, 20, 17, 0.85)');
        wCtx.fillStyle = warmGrad;
        wCtx.fillRect(0, 0, w, h);
    } else {
        const streetFogGrad = wCtx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, district.streetVision);
        streetFogGrad.addColorStop(0, `rgba(${district.fogRgb}, 0.06)`);
        streetFogGrad.addColorStop(0.55, `rgba(${district.fogRgb}, 0.54)`);
        streetFogGrad.addColorStop(1, `rgba(${district.fogRgb}, 0.97)`);
        wCtx.fillStyle = streetFogGrad;
        wCtx.fillRect(0, 0, w, h);
    }

    wCtx.restore();

    drawCircleCharacter(w / 2, h / 2, player.radius, player.angle, '#dedede', true);

    if (!insideCave) {
        birds.forEach(b => {
            drawBird(b.sx, b.sy, b.angle, b.flapPhase, b.scale);
        });
    }

    gameAnimId = requestAnimationFrame(renderWorld);
}

function drawCircleCharacter(x, y, radius, angle, bodyColor, isPlayer) {
    wCtx.save();
    wCtx.translate(x, y);
    wCtx.rotate(angle);

    const swingOffset = (isPlayer && player.swingTimer > 0) ? Math.sin(player.swingTimer * 0.6) * 7 : 0;

    wCtx.fillStyle = bodyColor;
    wCtx.strokeStyle = '#111';
    wCtx.lineWidth = 2;

    // Left hand
    wCtx.beginPath();
    wCtx.arc(6, -radius - 3, 4.5, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.stroke();

    // Right hand
    wCtx.beginPath();
    wCtx.arc(6 + swingOffset, radius + 3, 4.5, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.stroke();

    // Equipped Item Visual
    if (isPlayer) {
        const eq = inventory.find(i => i.uid === player.equippedId);
        if (eq && eq.key === 'pickaxe') {
            wCtx.strokeStyle = '#b59b6d';
            wCtx.lineWidth = 3;
            wCtx.beginPath();
            wCtx.moveTo(6 + swingOffset, radius + 3);
            wCtx.lineTo(22 + swingOffset, radius - 4);
            wCtx.stroke();
        } else if (eq && eq.category === 'gun') {
            wCtx.strokeStyle = '#7c858e';
            wCtx.lineWidth = 4;
            wCtx.beginPath();
            wCtx.moveTo(6, radius + 2);
            wCtx.lineTo(24, radius + 2);
            wCtx.stroke();
        } else if (eq && eq.category === 'bed') {
            wCtx.fillStyle = eq.key === 'sleeping_bag' ? '#4a6b53' : '#755338';
            wCtx.fillRect(10, -8, 8, 16);
        } else if (eq && eq.category === 'prop') {
            if (eq.key === 'oil_lamp') {
                wCtx.fillStyle = '#ffd97d';
                wCtx.beginPath();
                wCtx.arc(14, radius + 2, 4, 0, Math.PI * 2);
                wCtx.fill();
            } else if (eq.key === 'flickering_candle') {
                wCtx.fillStyle = '#ffae34';
                wCtx.beginPath();
                wCtx.arc(14, radius + 2, 3, 0, Math.PI * 2);
                wCtx.fill();
            } else if (eq.key === 'potted_weed') {
                wCtx.fillStyle = '#678c62';
                wCtx.beginPath();
                wCtx.arc(14, radius + 2, 4.5, 0, Math.PI * 2);
                wCtx.fill();
            } else {
                wCtx.fillStyle = '#7a6348';
                wCtx.fillRect(10, -7, 8, 14);
            }
        }
    }

    // Main Body Circle
    wCtx.fillStyle = bodyColor;
    wCtx.beginPath();
    wCtx.arc(0, 0, radius, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.stroke();

    wCtx.restore();
}

function launchSandbox(loadFromSave) {
    AudioSystem.stopAll();
    menuLayer.style.display = 'none';
    gameLayer.style.display = 'block';

    const mobileControls = document.getElementById('mobile-controls');
    mobileControls.style.display = selectedUIMode === 'MOBILE UI' ? 'block' : 'none';

    if (loadFromSave && loadSavedProgress()) {
        showToast("Woke up from saved sleep!");
    } else {
        generateSlumWorld();
        showToast("Goal: Reach 50,000 Rubleans & find a Communication Board! Sleep [E] in a bed to save.");
    }

    gameActive = true;
    checkKienAge();
    cancelAnimationFrame(gameAnimId);
    gameAnimId = requestAnimationFrame(renderWorld);
}

btnOffline.addEventListener('click', () => launchSandbox(false));
btnContinue.addEventListener('click', () => launchSandbox(true));

document.getElementById('btn-back-menu').addEventListener('click', () => {
    gameActive = false;
    AudioSystem.setWalking(false);
    cancelAnimationFrame(gameAnimId);
    gameLayer.style.display = 'none';
    menuLayer.style.display = 'block';
    refreshContinueButton();
    AudioSystem.playTrack('menu');
});
