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
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2900);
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
// 3. RANDOMIZED DISTRICTS, AGING CAVES & WEATHER / DENSITY ENGINE (v 1.4)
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
// 8 = AGING SLUM CAVE Interior Floor (cold, abandoned, eerie)
// 9 = Dusty Unfunctional Bed (Too old and dusty to sleep in!)
let worldGrid = [];
let wallHP = {};
let placedProps = []; // { id, tx, ty, key, name, slots, solidBlock, isStorage, lightRadius, lightStyle, storedItems, shopOwned, brokerOwned }
let caveZones = []; // { id, minX, maxX, minY, maxY, isAging, tempCorrupted }
let activeCrateProp = null;
let npcs = [];
let bullets = [];
let birds = [];
let rainDrops = [];
let lastBirdCheckTime = 0;
let gameActive = false;
let gameAnimId = null;

// Weather / Density 300s (5-minute) Cycle State
const WeatherSystem = {
    cycleDurationSec: 300, // 5 minutes between events
    eventDurationSec: 60,  // 1 minute active event duration
    timerSec: 300,
    activeEvent: null,     // null | { type: 'density' | 'rain', districtIdx: number, remainingSec: number }
    nextEvent: null,       // { type: 'density' | 'rain', districtIdx: number }
    lastTickMs: 0,
    damageAccum: 0,

    pickRandomEvent() {
        const type = Math.random() < 0.55 ? 'density' : 'rain';
        const districtIdx = Math.floor(Math.random() * Math.max(1, districts.length));
        return { type, districtIdx };
    },

    reset() {
        this.timerSec = this.cycleDurationSec;
        this.activeEvent = null;
        this.nextEvent = this.pickRandomEvent();
        this.lastTickMs = performance.now();
        this.damageAccum = 0;
    },

    update(nowMs) {
        if (!this.lastTickMs) this.lastTickMs = nowMs;
        const dt = (nowMs - this.lastTickMs) / 1000;
        this.lastTickMs = nowMs;
        if (dt <= 0 || dt > 5) return;

        if (this.activeEvent) {
            this.activeEvent.remainingSec -= dt;
            if (this.activeEvent.remainingSec <= 0) {
                const endedType = this.activeEvent.type;
                const dName = districts[this.activeEvent.districtIdx]?.name || 'UNKNOWN';
                this.activeEvent = null;
                this.timerSec = this.cycleDurationSec;
                this.nextEvent = this.pickRandomEvent();
                if (endedType === 'density') {
                    restoreCavesAfterDensity();
                    showToast(`DENSITY FOG lifted from ${dName.toUpperCase()}. Caves stabilized.`);
                } else {
                    showToast(`Rain cleared over ${dName.toUpperCase()}.`);
                }
            }
        } else {
            this.timerSec -= dt;
            if (this.timerSec <= 0) {
                const ev = this.nextEvent || this.pickRandomEvent();
                this.activeEvent = {
                    type: ev.type,
                    districtIdx: ev.districtIdx,
                    remainingSec: this.eventDurationSec
                };
                this.nextEvent = this.pickRandomEvent();
                const dName = districts[ev.districtIdx]?.name || 'UNKNOWN';
                if (ev.type === 'density') {
                    corruptCavesForDensity(ev.districtIdx);
                    showToast(`DENSITY WARNING: ${dName.toUpperCase()} is uninhabitable for 60s! 90% of caves turned AGING!`);
                } else {
                    showToast(`WEATHER ALERT: Watch out for rain in ${dName}!`);
                }
            }
        }
    }
};

function corruptCavesForDensity(districtIdx) {
    const targetDist = districts[districtIdx];
    if (!targetDist) return;
    caveZones.forEach(cz => {
        if (cz.isAging) return; // Already permanently aging
        const midX = ((cz.minX + cz.maxX) / 2) * TILE_SIZE;
        const midY = ((cz.minY + cz.maxY) / 2) * TILE_SIZE;
        const d = getDistrictAt(midX, midY);
        if (d.name === targetDist.name && Math.random() < 0.90) {
            cz.tempCorrupted = true;
            for (let y = cz.minY; y <= cz.maxY; y++) {
                for (let x = cz.minX; x <= cz.maxX; x++) {
                    if (worldGrid[y] && worldGrid[y][x] === 5) {
                        worldGrid[y][x] = 8;
                    }
                }
            }
        }
    });
}

function restoreCavesAfterDensity() {
    caveZones.forEach(cz => {
        if (cz.tempCorrupted) {
            cz.tempCorrupted = false;
            for (let y = cz.minY; y <= cz.maxY; y++) {
                for (let x = cz.minX; x <= cz.maxX; x++) {
                    if (worldGrid[y] && worldGrid[y][x] === 8) {
                        worldGrid[y][x] = 5;
                    }
                }
            }
        }
    });
}

// Shone Phone Local Trades & Player Deals
let localTrades = [];
let playerDeals = [];
let activeShoneTab = 'weather';

function refreshLocalTrades() {
    const NPC_POOL = ["Vanya Ash", "Miro Grime", "Sora Rust", "Kael Fogwalker", "Dima Cinder", "Talia Haze", "Bram Vein", "Oleg Soot"];
    const POSSIBLE_TRADES = [
        { offerKey: 'water', wantKey: 'scrap', seller: NPC_POOL[0] },
        { offerKey: 'ration', wantKey: 'scrap', seller: NPC_POOL[1] },
        { offerKey: 'ammo_scrap_pistol', wantKey: 'tincan', seller: NPC_POOL[2] },
        { offerKey: 'tea', wantKey: 'jerky', seller: NPC_POOL[3] },
        { offerKey: 'pickaxe', wantKey: 'ore', seller: NPC_POOL[4] },
        { offerKey: 'sleeping_bag', wantKey: 'circuit', seller: NPC_POOL[5] },
        { offerKey: 'bottle5l', wantKey: 'water', seller: NPC_POOL[6] },
        { offerKey: 'shake', wantKey: 'watch', seller: NPC_POOL[7] }
    ];
    POSSIBLE_TRADES.sort(() => Math.random() - 0.5);
    localTrades = POSSIBLE_TRADES.slice(0, 4).map((t, i) => ({
        id: `trade_${Date.now()}_${i}`,
        ...t
    }));
}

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
    health: 100,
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

    // Shone Slum Phones (Original vs Crafted)
    { key: 'shone_original', name: 'Shone (Original)', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Pre-fall slum smartphone. Unlocks [P] Weather App, Local Trades & My Deals.' },
    { key: 'shone_crafted', name: 'Shone (Crafted)', slots: 1, category: 'phone', value: 200, desc: 'Jury-rigged 5L Bottle + Circuit Board phone. Unlocks [P] Weather, Trades & Deals.' },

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
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics. Combine with a 5L Bottle to craft a Shone!' },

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
    "Watch out for Density events every few minutes. When the fog thickens, even 90% of warm caves turn cold and aging.",
    "Aging Caves still have old furniture left behind by whoever vanished, though their dusty beds won't hold you.",
    "Get your hands on a Shone—either buy an Original at a UniverShop or combine a Circuit Board and a 5L Bottle at a workbench.",
    "Save up 50,000 Rubleans and hit a Communication Board. That's the only ticket out of these slums.",
    "Always sleep in a real bed or sleeping bag to lock in your progress—passing out in the fog costs Rubleans or your best gear."
];

const BROKER_DIALOGUES = [
    "Got scrap, furniture, or pre-fall tech? Put it on the scale. Sometimes I keep good chairs or tables for my own corner.",
    "Fog's shifting between districts today. Check my rare counter if you're lucky—sometimes I let goods go cheap.",
    "Everything from the trash ends up back here eventually. Show me what you dug up."
];

const GUNSMITH_DIALOGUES = [
    "Scrap pistols to pre-fall automatic rifles. Bring Rubleans and matching ammo.",
    "Down here, a jam costs your life. Buy factory Solid ammo if you can afford it.",
    "Four guns on the rack, four ammo types in the crate. Pick your iron."
];

const UNIVERSHOP_DIALOGUES = [
    "Original Shone phones, oil lamps, candles, potted slum weeds, beds, and rations—everything to survive the fog.",
    "An Original Shone runs 1,200 Rubleans, or you can try jury-rigging one at the Crafting bench if you're broke.",
    "UniverShop rules: pay in Rubleans, pack your 5L bottle, and stay out of Density zones."
];

function getUsedSlots() {
    return inventory.reduce((sum, item) => sum + item.slots, 0);
}

function hasShonePhone() {
    return inventory.some(i => i.key === 'shone_original' || i.key === 'shone_crafted');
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

function carveCaveRoom(cx, cy, halfW, halfH, doorDir, isAging = false) {
    const floorTile = isAging ? 8 : 5;
    for (let y = cy - halfH; y <= cy + halfH; y++) {
        for (let x = cx - halfW; x <= cx + halfW; x++) {
            if (y > 2 && y < MAP_SIZE - 3 && x > 2 && x < MAP_SIZE - 3) {
                worldGrid[y][x] = floorTile;
            }
        }
    }
    if (doorDir === 'right') worldGrid[cy][cx + halfW + 1] = floorTile;
    else if (doorDir === 'left') worldGrid[cy][cx - halfW - 1] = floorTile;
    else if (doorDir === 'down') worldGrid[cy + halfH + 1][cx] = floorTile;
    else if (doorDir === 'up') worldGrid[cy - halfH - 1][cx] = floorTile;

    caveZones.push({
        id: `cave_${cx}_${cy}`,
        minX: cx - halfW,
        maxX: cx + halfW,
        minY: cy - halfH,
        maxY: cy + halfH,
        isAging,
        tempCorrupted: false
    });
}

function generateSlumWorld() {
    generateDistricts();
    worldGrid = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill(1));
    wallHP = {};
    placedProps = [];
    caveZones = [];
    activeCrateProp = null;
    npcs = [];
    bullets = [];
    birds = [];
    rainDrops = [];
    playerDeals = [];

    // 1. Kien's starting warm Slum Cave at (8, 8) with 1-tile doorway
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right', false);
    worldGrid[startY - 1][startX - 1] = 3; // Starting Barebones Bed

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.health = 100;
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
        carveCaveRoom(cave.cx, cave.cy, cave.hw, cave.hh, cave.door, false);
        const npcName = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const homeX = (cave.cx + 0.5) * TILE_SIZE;
        const homeY = (cave.cy + 0.5) * TILE_SIZE;
        if (cave.type === 'broker') {
            // 30% chance a Broker offers up to 3 rare discounted items
            const rareOffers = [];
            if (Math.random() < 0.30) {
                const candidateKeys = ['shone_original', 'pickaxe', 'bottle5l', 'shake', 'watch', 'circuit', 'sleeping_bag', 'oil_lamp', 'ammo_solid_pistol'];
                candidateKeys.sort(() => Math.random() - 0.5);
                const count = 1 + Math.floor(Math.random() * 3);
                for (let r = 0; r < count; r++) {
                    const tpl = ITEM_TEMPLATES.find(t => t.key === candidateKeys[r]);
                    if (tpl) {
                        const baseP = tpl.shopPrice || tpl.value * 2;
                        rareOffers.push({
                            key: tpl.key,
                            price: Math.max(10, Math.floor(baseP * (0.55 + Math.random() * 0.2)))
                        });
                    }
                }
            }
            npcs.push({
                id: `broker_${idx}`,
                name: npcName,
                role: 'EXCHANGE BROKER',
                npcType: 'broker',
                caveBounds: { minX: cave.cx - cave.hw, maxX: cave.cx + cave.hw, minY: cave.cy - cave.hh, maxY: cave.cy + cave.hh },
                rareOffers,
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

    // 4. Carve AGING SLUM CAVES (Cold, abandoned, unfunctional dusty beds, free furniture props!)
    const agingCaveDefs = [
        { cx: 18, cy: 12, hw: 2, hh: 1, door: 'up' },
        { cx: 31, cy: 18, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 26, hw: 2, hh: 1, door: 'up' },
        { cx: 18, cy: 32, hw: 2, hh: 1, door: 'down' },
        { cx: 31, cy: 40, hw: 2, hh: 1, door: 'up' },
        { cx: 44, cy: 54, hw: 2, hh: 1, door: 'up' }
    ];

    agingCaveDefs.forEach(ac => {
        carveCaveRoom(ac.cx, ac.cy, ac.hw, ac.hh, ac.door, true);
        // Place an unfunctional old dusty bed (tile 9)
        worldGrid[ac.cy - ac.hh][ac.cx - ac.hw] = 9;

        // Place 1-2 abandoned furniture props right there for the taking!
        const lootProps = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];
        const pick1 = ITEM_TEMPLATES.find(t => t.key === lootProps[Math.floor(Math.random() * lootProps.length)]);
        if (pick1) {
            placedProps.push({
                id: uidCounter++,
                tx: ac.cx + ac.hw,
                ty: ac.cy - ac.hh,
                key: pick1.key,
                name: pick1.name,
                slots: pick1.slots,
                solidBlock: !!pick1.solidBlock,
                isStorage: !!pick1.isStorage,
                storedItems: []
            });
        }
        if (Math.random() < 0.65) {
            const pick2 = ITEM_TEMPLATES.find(t => t.key === 'slum_chair' || t.key === 'worn_rug');
            placedProps.push({
                id: uidCounter++,
                tx: ac.cx,
                ty: ac.cy + ac.hh,
                key: pick2.key,
                name: pick2.name,
                slots: pick2.slots,
                solidBlock: false,
                isStorage: false,
                storedItems: []
            });
        }
    });

    // 5. Scatter Trash Piles & Street Wanderers along the outside streets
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

    // 6. Seed Resource Veins inside diggable slum walls
    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) {
                worldGrid[y][x] = 2;
            }
        }
    }

    inventory = [];
    selectedItemUid = null;
    WeatherSystem.reset();
    refreshLocalTrades();
    // Automatically save initial wake-up checkpoint so death penalty always has a fallback
    saveGameProgress(true);
    checkKienAge();
    updateHUD();
}

// =========================================================================
// 4. SAVE, LOAD & DEATH PENALTY SYSTEM
// =========================================================================
function saveGameProgress(silent = false) {
    const saveData = {
        worldGrid,
        placedProps,
        caveZones,
        npcs,
        districts,
        player: {
            x: player.x,
            y: player.y,
            angle: player.angle,
            rubleans: player.rubleans,
            health: 100,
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
    if (!silent) {
        showToast("Slept soundly. Progress saved!");
    }
}

function loadSavedProgress() {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return false;
    try {
        const data = JSON.parse(raw);
        worldGrid = data.worldGrid;
        placedProps = data.placedProps || [];
        caveZones = data.caveZones || [];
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
        player.health = data.player.health || 100;
        inventory = data.inventory || [];
        uidCounter = data.uidCounter || 1;
        userBirthMonth = data.userBirthMonth || 12;
        userBirthDay = data.userBirthDay || 27;
        wallHP = {};
        bullets = [];
        birds = [];
        currentDistrictKey = '';
        WeatherSystem.reset();
        refreshLocalTrades();
        checkKienAge();
        updateHUD();
        return true;
    } catch (e) {
        return false;
    }
}

function triggerPlayerDeath(reason) {
    // Keep current inventory & rubleans, apply death penalty (100 Rubleans or most valuable item)
    const currentInventory = JSON.parse(JSON.stringify(inventory));
    let currentRubleans = player.rubleans;
    let penaltyMsg = '';

    if (currentRubleans >= 100) {
        currentRubleans -= 100;
        penaltyMsg = 'Lost 100 Rubleans.';
    } else if (currentInventory.length > 0) {
        let maxIdx = 0;
        let maxVal = -1;
        currentInventory.forEach((item, idx) => {
            const totalVal = (item.value || 0) + (item.storedItems ? item.storedItems.reduce((s, x) => s + (x.value || 0), 0) : 0);
            if (totalVal > maxVal) {
                maxVal = totalVal;
                maxIdx = idx;
            }
        });
        const lostItem = currentInventory.splice(maxIdx, 1)[0];
        penaltyMsg = `Lost most valuable item: ${lostItem.name}.`;
    } else {
        penaltyMsg = 'Had nothing left to lose.';
    }

    // Close any open modals
    invModal.style.display = 'none';
    craftModal.style.display = 'none';
    shoneModal.style.display = 'none';
    talkModal.style.display = 'none';

    // Restore spawn location & world from last saved sleep, but preserve penalized inventory & rubleans
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
        try {
            const data = JSON.parse(raw);
            worldGrid = data.worldGrid;
            placedProps = data.placedProps || [];
            caveZones = data.caveZones || [];
            player.x = data.player.x;
            player.y = data.player.y;
        } catch (e) {}
    }

    inventory = currentInventory;
    player.rubleans = currentRubleans;
    if (!inventory.some(i => i.uid === player.equippedId)) {
        player.equippedId = null;
    }
    player.health = 100;
    player.hunger = 65;
    player.thirst = 65;
    bullets = [];
    WeatherSystem.activeEvent = null;
    restoreCavesAfterDensity();

    updateHUD();
    showToast(`YOU DIED (${reason})! Woke at last sleep. ${penaltyMsg}`);
}

function getCaveTileAtPlayer() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 0;
    return worldGrid[ty][tx];
}

function isPlayerInsideWarmCave() {
    const t = getCaveTileAtPlayer();
    return t === 5 || t === 3 || t === 7;
}

function isPlayerInsideAgingCave() {
    const t = getCaveTileAtPlayer();
    return t === 8 || t === 9;
}

function isPlayerInsideAnyCave() {
    return isPlayerInsideWarmCave() || isPlayerInsideAgingCave();
}

function updateHUD() {
    const warmCave = isPlayerInsideWarmCave();
    const agingCave = isPlayerInsideAgingCave();
    AudioSystem.syncEnvironment(warmCave || agingCave);

    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) {
            showToast(`Entered District: ${dist.name.toUpperCase()}`);
        }
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (warmCave) {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else if (agingCave) {
        zoneEl.textContent = 'INDOOR: AGING CAVE (COLD / WEIRD)';
        zoneEl.className = 'hud-zone zone-aging';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    // Active Weather / Density HUD Alert
    const alertEl = document.getElementById('hud-weather-alert');
    if (WeatherSystem.activeEvent) {
        const evDist = districts[WeatherSystem.activeEvent.districtIdx];
        const secs = Math.max(0, Math.ceil(WeatherSystem.activeEvent.remainingSec));
        alertEl.style.display = 'block';
        if (WeatherSystem.activeEvent.type === 'density') {
            alertEl.style.borderColor = '#c94a4a';
            alertEl.style.color = '#ff9e8e';
            alertEl.textContent = `DENSITY FOG IN ${evDist.name.toUpperCase()} (${secs}s)`;
        } else {
            alertEl.style.borderColor = '#4b8ec9';
            alertEl.style.color = '#9ed0ff';
            alertEl.textContent = `WATCH OUT FOR RAIN IN ${evDist.name.toUpperCase()} (${secs}s)`;
        }
    } else {
        alertEl.style.display = 'none';
    }

    // Shone Phone HUD Button visibility
    document.getElementById('btn-open-shone').style.display = hasShonePhone() ? 'inline-block' : 'none';

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;

    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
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

    if (tile !== 5 && tile !== 8 && tile !== 0) {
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

    if (tile !== 5 && tile !== 8 && tile !== 0) {
        showToast("Clear floor space required to place furniture/decor!");
        return;
    }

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
        ? 'Press [E] to stash items inside, or pick up when empty.'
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

    // Check adjacent placed props (Storage Crates or picking up furniture/decor, including Aging Cave props!)
    for (let i = placedProps.length - 1; i >= 0; i--) {
        const prop = placedProps[i];
        if (prop.shopOwned || prop.brokerOwned) continue;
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
            if (tile === 9) {
                showToast("This bed is too old, dusty, and rotted to sleep in...");
                return;
            }
            if (tile === 3 || tile === 7) {
                AudioSystem.playSFX('sleep');
                player.health = Math.min(100, player.health + 25);
                saveGameProgress(false);
                updateHUD();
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
// 6. STALKER GRID INVENTORY (PERSISTENT MULTI-SLOT RECTANGLES)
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
    const usedSlots = getUsedSlots();

    // Render each item as ONE persistent rectangle spanning its slot size!
    inventory.forEach(item => {
        const block = document.createElement('div');
        block.className = 'grid-cell occupied' + (item.uid === selectedItemUid ? ' selected' : '');
        block.style.gridColumn = `span ${Math.min(6, item.slots)}`;

        const storageTag = item.key === 'bottle5l' && item.storedMode
            ? ` [${item.storedMode.toUpperCase()}:${item.storedItems.length}]`
            : '';
        const ammoTag = item.category === 'ammo' ? ` (${item.count})` : '';
        const eqTag = player.equippedId === item.uid ? '★ ' : '';

        block.innerHTML = `
            <span class="slot-badge">${item.slots}s</span>
            <strong>${eqTag}${item.name}${ammoTag}${storageTag}</strong>
        `;
        block.addEventListener('click', () => {
            selectedItemUid = item.uid;
            renderInventoryUI();
        });
        invGridEl.appendChild(block);
    });

    // Render remaining empty 1-slot cells
    for (let empty = usedSlots; empty < MAX_SLOTS; empty++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.innerHTML = `<span style="color:#333;">·</span>`;
        invGridEl.appendChild(cell);
    }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) {
        inspectorDesc.textContent = `Slots used: ${usedSlots}/${MAX_SLOTS}. Tap an item rectangle to use, equip, pack into a 5L Bottle, or drop.`;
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

    if (sel.category === 'phone') {
        const phoneBtn = document.createElement('button');
        phoneBtn.className = 'action-mini-btn';
        phoneBtn.textContent = 'OPEN SHONE [P]';
        phoneBtn.onclick = () => {
            closeInventory();
            openShonePhone();
        };
        inspectorActions.appendChild(phoneBtn);
    }

    if (sel.hungerRestore || sel.thirstRestore) {
        const useBtn = document.createElement('button');
        useBtn.className = 'action-mini-btn';
        useBtn.textContent = sel.category === 'liquid' ? 'DRINK' : 'EAT';
        useBtn.onclick = () => {
            player.hunger = Math.max(0, Math.min(100, player.hunger + (sel.hungerRestore || 0)));
            player.thirst = Math.max(0, Math.min(100, player.thirst + (sel.thirstRestore || 0)));
            player.health = Math.min(100, player.health + 6);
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
// 7. CRAFTING SYSTEM (COMBINE 2 ASSETS)
// =========================================================================
const craftModal = document.getElementById('craft-modal');
const craftSlotAEl = document.getElementById('craft-slot-a');
const craftSlotBEl = document.getElementById('craft-slot-b');
const craftPreviewEl = document.getElementById('craft-preview');
const craftBagListEl = document.getElementById('craft-bag-list');

let craftUidA = null;
let craftUidB = null;

const CRAFT_RECIPES = [
    {
        ingredients: ['circuit', 'bottle5l'],
        resultKey: 'shone_crafted',
        label: 'Shone (Crafted) [200 Ɍ¥ value] — Jury-rigged slum phone using a 5L bottle casing & circuit board.'
    },
    {
        ingredients: ['tea', 'bottle5l'],
        resultKey: 'water',
        label: 'Murky Water (1L) — Filtering Cold Slum Tea through a 5L bottle yields plain 1L murky water. What an exchange...'
    },
    {
        ingredients: ['scrap', 'ore'],
        resultKey: 'pickaxe',
        label: 'Rusty Pickaxe — Rivet Slum Scrap and Compressed Alloy into a mining tool.'
    },
    {
        ingredients: ['worn_rug', 'worn_rug'],
        resultKey: 'sleeping_bag',
        label: 'Sleeping Bag — Stitch two Worn Rugs together into a rollable bed.'
    },
    {
        ingredients: ['scrap_table', 'scrap'],
        resultKey: 'storage_crate',
        label: 'Wooden Storage Crate — Reinforce a Scrap Table with Slum Scrap into a 12-item stash crate.'
    },
    {
        ingredients: ['water', 'jerky'],
        resultKey: 'tincan',
        label: 'Canned Beans — Rehydrate Mystery Jerky into a hearty meal.'
    }
];

function findRecipeMatch(itemA, itemB) {
    if (!itemA || !itemB) return null;
    for (const r of CRAFT_RECIPES) {
        const [i1, i2] = r.ingredients;
        if ((itemA.key === i1 && itemB.key === i2) || (itemA.key === i2 && itemB.key === i1)) {
            return r;
        }
    }
    return null;
}

function openCrafting() {
    craftUidA = null;
    craftUidB = null;
    craftModal.style.display = 'flex';
    renderCraftingUI();
}

function closeCrafting() {
    craftModal.style.display = 'none';
}

function renderCraftingUI() {
    const itemA = inventory.find(i => i.uid === craftUidA);
    const itemB = inventory.find(i => i.uid === craftUidB);

    if (itemA) {
        craftSlotAEl.textContent = `SLOT A: ${itemA.name}`;
        craftSlotAEl.classList.add('filled');
    } else {
        craftSlotAEl.textContent = 'SLOT A: [Empty]';
        craftSlotAEl.classList.remove('filled');
    }

    if (itemB) {
        craftSlotBEl.textContent = `SLOT B: ${itemB.name}`;
        craftSlotBEl.classList.add('filled');
    } else {
        craftSlotBEl.textContent = 'SLOT B: [Empty]';
        craftSlotBEl.classList.remove('filled');
    }

    if (itemA && itemB) {
        const match = findRecipeMatch(itemA, itemB);
        if (match) {
            craftPreviewEl.style.color = '#80e27e';
            craftPreviewEl.textContent = `RESULT: ${match.label}`;
        } else {
            craftPreviewEl.style.color = '#e08275';
            craftPreviewEl.textContent = `NO VALID COMBINATION for ${itemA.name} + ${itemB.name}.`;
        }
    } else {
        craftPreviewEl.style.color = '#c9b87a';
        craftPreviewEl.textContent = 'Pick two items below to test a combination...';
    }

    craftBagListEl.innerHTML = '';
    if (inventory.length === 0) {
        craftBagListEl.innerHTML = `<div style="color:#666; font-size:0.8rem;">Your bag is empty.</div>`;
        return;
    }

    inventory.forEach(item => {
        const isSelected = (item.uid === craftUidA || item.uid === craftUidB);
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `
            <span>${item.name} (${item.slots}s)</span>
            <button class="action-mini-btn">${isSelected ? 'SELECTED' : 'SELECT'}</button>
        `;
        row.querySelector('button').onclick = () => {
            if (item.uid === craftUidA) {
                craftUidA = null;
            } else if (item.uid === craftUidB) {
                craftUidB = null;
            } else if (!craftUidA) {
                craftUidA = item.uid;
            } else if (!craftUidB) {
                craftUidB = item.uid;
            } else {
                craftUidB = item.uid;
            }
            renderCraftingUI();
        };
        craftBagListEl.appendChild(row);
    });
}

document.getElementById('btn-do-craft').addEventListener('click', () => {
    const itemA = inventory.find(i => i.uid === craftUidA);
    const itemB = inventory.find(i => i.uid === craftUidB);
    if (!itemA || !itemB) {
        showToast("Select 2 items first!");
        return;
    }
    const match = findRecipeMatch(itemA, itemB);
    if (!match) {
        showToast("Those two items cannot be combined.");
        return;
    }
    const resultTpl = ITEM_TEMPLATES.find(t => t.key === match.resultKey);
    const freedSlots = itemA.slots + itemB.slots;
    if (getUsedSlots() - freedSlots + resultTpl.slots > MAX_SLOTS) {
        showToast("Not enough bag space for crafted item!");
        return;
    }

    inventory = inventory.filter(i => i.uid !== itemA.uid && i.uid !== itemB.uid);
    if (player.equippedId === itemA.uid || player.equippedId === itemB.uid) {
        player.equippedId = null;
    }
    addItemToBag(resultTpl.key);
    craftUidA = null;
    craftUidB = null;
    updateHUD();
    renderCraftingUI();
    showToast(`Crafted ${resultTpl.name}!`);
});

document.getElementById('btn-clear-craft').addEventListener('click', () => {
    craftUidA = null;
    craftUidB = null;
    renderCraftingUI();
});

document.getElementById('btn-open-craft').addEventListener('click', openCrafting);
document.getElementById('close-craft-btn').addEventListener('click', closeCrafting);

// =========================================================================
// 8. SHONE SLUM PHONE (WEATHER APP, LOCAL TRADES & MY DEALS)
// =========================================================================
const shoneModal = document.getElementById('shone-modal');
const shoneBodyEl = document.getElementById('shone-body');
const shoneTitleEl = document.getElementById('shone-title');

function openShonePhone() {
    if (!hasShonePhone()) {
        showToast("You don't have a Shone! Buy an Original at a UniverShop or craft one (Circuit Board + 5L Bottle).");
        return;
    }
    const isOriginal = inventory.some(i => i.key === 'shone_original');
    shoneTitleEl.textContent = isOriginal ? 'SHONE OS (ORIGINAL) // SLUM NETWORK' : 'SHONE OS (CRAFTED) // SLUM NETWORK';
    shoneModal.style.display = 'flex';
    renderShoneTab();
}

function closeShonePhone() {
    shoneModal.style.display = 'none';
}

document.querySelectorAll('.shone-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.shone-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeShoneTab = btn.dataset.tab;
        renderShoneTab();
    });
});

function renderShoneTab() {
    shoneBodyEl.innerHTML = '';

    if (activeShoneTab === 'weather') {
        const nextEv = WeatherSystem.nextEvent || WeatherSystem.pickRandomEvent();
        const nextDist = districts[nextEv.districtIdx] || districts[0];
        const minsLeft = Math.floor(Math.max(0, WeatherSystem.timerSec) / 60);
        const secsLeft = Math.floor(Math.max(0, WeatherSystem.timerSec) % 60);

        let activeHtml = `<div style="color:#80e27e; margin-bottom:10px;">CURRENT STATUS: All districts breathable.</div>`;
        if (WeatherSystem.activeEvent) {
            const actDist = districts[WeatherSystem.activeEvent.districtIdx] || districts[0];
            const rem = Math.ceil(WeatherSystem.activeEvent.remainingSec);
            if (WeatherSystem.activeEvent.type === 'density') {
                activeHtml = `<div style="color:#ff8a80; border:1px solid #8f3d2e; padding:8px; margin-bottom:10px;">
                    <strong>ACTIVE DENSITY EVENT (${rem}s left):</strong><br>
                    ${actDist.name.toUpperCase()} is uninhabitable! 90% of caves inside have turned into cold Aging Caves.
                </div>`;
            } else {
                activeHtml = `<div style="color:#82b1ff; border:1px solid #3c6996; padding:8px; margin-bottom:10px;">
                    <strong>ACTIVE WEATHER (${rem}s left):</strong><br>
                    Watch out for rain in ${actDist.name}.
                </div>`;
            }
        }

        const forecastLabel = nextEv.type === 'density'
            ? `<span style="color:#ff8a80;">DENSITY FOG (Lethal 60s Event)</span>`
            : `<span style="color:#82b1ff;">Watch out for rain in ${nextDist.name}</span>`;

        shoneBodyEl.innerHTML = `
            ${activeHtml}
            <div style="border-top:1px dashed #3a3a3a; padding-top:8px;">
                <div style="color:#999; font-size:0.75rem;">SLUM METEOROLOGY FORECAST:</div>
                <div style="margin-top:4px;">Next Event Type: ${forecastLabel}</div>
                <div style="margin-top:4px; font-size:0.95rem; color:#ffd54f;">
                    Next district to be Engulfed: <strong>${nextDist.name}</strong>
                </div>
                <div style="margin-top:6px; color:#aaa; font-size:0.8rem;">
                    Time until next event: ${minsLeft}m ${secsLeft < 10 ? '0' : ''}${secsLeft}s
                </div>
            </div>
        `;
    } else if (activeShoneTab === 'trades') {
        const header = document.createElement('div');
        header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;';
        header.innerHTML = `<span style="font-size:0.78rem; color:#aaa;">LOCAL SLUM TRADES:</span>`;
        const refBtn = document.createElement('button');
        refBtn.className = 'action-mini-btn';
        refBtn.textContent = 'REFRESH SIGNAL';
        refBtn.onclick = () => {
            refreshLocalTrades();
            renderShoneTab();
        };
        header.appendChild(refBtn);
        shoneBodyEl.appendChild(header);

        localTrades.forEach(tr => {
            const offerTpl = ITEM_TEMPLATES.find(t => t.key === tr.offerKey);
            const wantTpl = ITEM_TEMPLATES.find(t => t.key === tr.wantKey);
            if (!offerTpl || !wantTpl) return;

            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.style.marginBottom = '6px';
            row.innerHTML = `
                <div>
                    <div style="color:#bfe6ff; font-size:0.75rem;">${tr.seller}</div>
                    <div>Gives: <strong>${offerTpl.name}</strong> | Wants: <span style="color:#ffd54f;">${wantTpl.name}</span></div>
                </div>
                <button class="action-mini-btn">TRADE</button>
            `;
            row.querySelector('button').onclick = () => {
                const matchingIdx = inventory.findIndex(i => i.key === tr.wantKey);
                if (matchingIdx === -1) {
                    showToast(`You need ${wantTpl.name} in your bag for this trade!`);
                    return;
                }
                const givenItem = inventory[matchingIdx];
                if (getUsedSlots() - givenItem.slots + offerTpl.slots > MAX_SLOTS) {
                    showToast("Not enough bag slots to receive traded item!");
                    return;
                }
                inventory.splice(matchingIdx, 1);
                if (player.equippedId === givenItem.uid) player.equippedId = null;
                addItemToBag(offerTpl.key);
                localTrades = localTrades.filter(x => x.id !== tr.id);
                updateHUD();
                renderShoneTab();
                showToast(`Traded ${wantTpl.name} for ${offerTpl.name} via Shone!`);
            };
            shoneBodyEl.appendChild(row);
        });
    } else if (activeShoneTab === 'deals') {
        const intro = document.createElement('div');
        intro.style.cssText = 'font-size:0.78rem; color:#aaa; margin-bottom:8px;';
        intro.textContent = 'POST A DEAL TO THE SLUM NETWORK (Scavengers will buy your listed items for Rubleans):';
        shoneBodyEl.appendChild(intro);

        if (playerDeals.length > 0) {
            const activeTitle = document.createElement('div');
            activeTitle.style.cssText = 'font-size:0.75rem; color:#80e27e; margin-bottom:4px;';
            activeTitle.textContent = 'YOUR ACTIVE LISTINGS:';
            shoneBodyEl.appendChild(activeTitle);

            playerDeals.forEach(deal => {
                const row = document.createElement('div');
                row.className = 'exchange-row';
                row.style.marginBottom = '6px';
                row.innerHTML = `
                    <span>${deal.item.name} — Listed for <strong>${deal.askPrice} Ɍ¥</strong></span>
                    <button class="action-mini-btn">CANCEL</button>
                `;
                row.querySelector('button').onclick = () => {
                    if (getUsedSlots() + deal.item.slots > MAX_SLOTS) {
                        showToast("Free up bag slots before cancelling listing!");
                        return;
                    }
                    inventory.push(deal.item);
                    playerDeals = playerDeals.filter(d => d.id !== deal.id);
                    updateHUD();
                    renderShoneTab();
                };
                shoneBodyEl.appendChild(row);
            });
        }

        const bagTitle = document.createElement('div');
        bagTitle.style.cssText = 'font-size:0.75rem; color:#ffd54f; margin-top:8px; margin-bottom:4px;';
        bagTitle.textContent = 'LIST AN ITEM FROM YOUR BAG (+35% NETWORK MARKUP):';
        shoneBodyEl.appendChild(bagTitle);

        const listable = inventory.filter(i => i.category !== 'phone');
        if (listable.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.style.cssText = 'color:#666; font-size:0.78rem;';
            emptyMsg.textContent = 'No spare items in bag to list.';
            shoneBodyEl.appendChild(emptyMsg);
        } else {
            listable.forEach(item => {
                const askPrice = Math.max(15, Math.round(item.value * 1.35));
                const row = document.createElement('div');
                row.className = 'exchange-row';
                row.style.marginBottom = '5px';
                row.innerHTML = `
                    <span>${item.name} (${item.slots}s)</span>
                    <button class="action-mini-btn">POST DEAL (${askPrice} Ɍ¥)</button>
                `;
                row.querySelector('button').onclick = () => {
                    inventory = inventory.filter(i => i.uid !== item.uid);
                    if (player.equippedId === item.uid) player.equippedId = null;
                    playerDeals.push({
                        id: `deal_${Date.now()}_${Math.random()}`,
                        item,
                        askPrice,
                        expiresIn: 25
                    });
                    updateHUD();
                    renderShoneTab();
                    showToast(`Posted deal: ${item.name} for ${askPrice} Rubleans!`);
                };
                shoneBodyEl.appendChild(row);
            });
        }
    }
}

// Periodically resolve Kien's posted Shone deals
setInterval(() => {
    if (!gameActive || playerDeals.length === 0) return;
    for (let i = playerDeals.length - 1; i >= 0; i--) {
        if (Math.random() < 0.25) {
            const sold = playerDeals.splice(i, 1)[0];
            player.rubleans += sold.askPrice;
            AudioSystem.playSFX('money');
            updateHUD();
            showToast(`SHONE DEAL SOLD: A scavenger bought ${sold.item.name} for +${sold.askPrice} Rubleans!`);
            if (shoneModal.style.display === 'flex' && activeShoneTab === 'deals') {
                renderShoneTab();
            }
        }
    }
}, 8000);

document.getElementById('btn-open-shone').addEventListener('click', openShonePhone);
document.getElementById('close-shone-btn').addEventListener('click', closeShonePhone);

// =========================================================================
// 9. NPC DIALOGUE, EXCHANGE BROKER (45% FURNITURE PLACEMENT + RARE WARES), SHOPS & BOARD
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

function brokerPlaceFurnitureInCave(brokerNpc, item) {
    if (!brokerNpc.caveBounds) return;
    const { minX, maxX, minY, maxY } = brokerNpc.caveBounds;
    const freeSpots = [];
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const occupied = placedProps.some(p => p.tx === x && p.ty === y);
            const npcOnTile = Math.floor(brokerNpc.x / TILE_SIZE) === x && Math.floor(brokerNpc.y / TILE_SIZE) === y;
            if (!occupied && !npcOnTile) {
                freeSpots.push({ x, y });
            }
        }
    }
    if (freeSpots.length === 0) return;
    const spot = freeSpots[Math.floor(Math.random() * freeSpots.length)];
    placedProps.push({
        id: uidCounter++,
        tx: spot.x,
        ty: spot.y,
        key: item.key,
        name: item.name,
        slots: item.slots,
        solidBlock: !!item.solidBlock,
        isStorage: !!item.isStorage,
        lightRadius: item.lightRadius || 0,
        lightStyle: item.lightStyle || null,
        storedItems: [],
        brokerOwned: true
    });
    showToast(`${brokerNpc.name} liked that ${item.name} and set it up in their cave!`);
}

function openNPCDialogue(npc) {
    activeCrateProp = null;
    talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') {
        const line = BROKER_DIALOGUES[Math.floor(Math.random() * 3)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'EXCHANGE COUNTER (Sell goods/furniture, or check rare discounted offers):';
        renderBrokerUI(npc);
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
        exchangeSubtitle.textContent = 'UNIVERSHOP (Shone Original, small cave decor, lamps, candles, ammo & rare scrap weapons):';
        const univerKeys = [
            'shone_original',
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

function renderBrokerUI(brokerNpc) {
    exchangeList.innerHTML = '';

    // Rare discounted offers from this Exchange Broker (if rolled)
    if (brokerNpc.rareOffers && brokerNpc.rareOffers.length > 0) {
        const rareHeader = document.createElement('div');
        rareHeader.style.cssText = 'color:#80e27e; font-size:0.75rem; margin-bottom:4px;';
        rareHeader.textContent = 'RARE BROKER OFFERS (Cheaper than shops!):';
        exchangeList.appendChild(rareHeader);

        brokerNpc.rareOffers.forEach((offer, idx) => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === offer.key);
            if (!tpl) return;
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.style.borderColor = '#4a6b53';
            row.innerHTML = `
                <span><strong>${tpl.name}</strong> (${tpl.slots}s) — <span style="color:#80e27e;">Discounted!</span></span>
                <button class="action-mini-btn">BUY (${offer.price} Ɍ¥)</button>
            `;
            row.querySelector('button').onclick = () => {
                if (player.rubleans < offer.price) {
                    showToast(`Need ${offer.price} Rubleans!`);
                    return;
                }
                if (addItemToBag(tpl.key)) {
                    player.rubleans -= offer.price;
                    AudioSystem.playSFX('money');
                    brokerNpc.rareOffers.splice(idx, 1);
                    updateHUD();
                    renderBrokerUI(brokerNpc);
                    showToast(`Bought ${tpl.name} for ${offer.price} Rubleans!`);
                }
            };
            exchangeList.appendChild(row);
        });
    }

    const sellHeader = document.createElement('div');
    sellHeader.style.cssText = 'color:#ffd54f; font-size:0.75rem; margin-top:6px;';
    sellHeader.textContent = 'SELL FROM YOUR BAG:';
    exchangeList.appendChild(sellHeader);

    if (inventory.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:#666; font-size:0.8rem;';
        empty.textContent = 'Your bag is empty. Dig trash piles or mine slum walls first!';
        exchangeList.appendChild(empty);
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

            // 45% chance Broker places sold furniture/prop right inside their cave!
            if (item.category === 'prop' && Math.random() < 0.45) {
                brokerPlaceFurnitureInCave(brokerNpc, item);
            } else {
                showToast(`Exchanged ${item.name} for +${totalVal} Rubleans!`);
            }

            updateHUD();
            renderBrokerUI(brokerNpc);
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
// 10. INPUT HANDLING, NPC WANDERING, AMBIENT BIRDS & RAYCAST VISION RENDERER
// =========================================================================
const keys = {};
let joyVec = { x: 0, y: 0 };

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (!gameActive) return;
    const k = e.key.toLowerCase();
    if (k === 'i') {
        invModal.style.display === 'flex' ? closeInventory() : openInventory();
    } else if (k === 'c') {
        craftModal.style.display === 'flex' ? closeCrafting() : openCrafting();
    } else if (k === 'p') {
        shoneModal.style.display === 'flex' ? closeShonePhone() : openShonePhone();
    } else if (k === 'e') {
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
    if (invModal.style.display === 'flex' || talkModal.style.display === 'flex' || craftModal.style.display === 'flex' || shoneModal.style.display === 'flex') return;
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

        const allowedTile = npc.npcType === 'wanderer' ? (targetTile === 0) : (targetTile === 5 || targetTile === // =========================================================================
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

const SAVE_STORAGE_KEY = 'capitalismis_save_v14';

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
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3100);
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

if (window.innerWidth <= 820) {
    btnMobileUI.click();
}

// =========================================================================
// 3. DISTRICTS, AGING CAVES, WEATHER / DENSITY EVENTS & WORLD STATE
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
// 8 = AGING SLUM CAVE Interior Floor (cold, abandoned, eerie)
// 9 = Dusty Unfunctional Bed (Too old and dusty to sleep in)
let worldGrid = [];
let wallHP = {};
let placedProps = [];
let activeCrateProp = null;
let npcs = [];
let bullets = [];
let birds = [];
let rainDrops = [];
let lastBirdCheckTime = 0;
let gameActive = false;
let gameAnimId = null;

const DISTRICT_ADJ = ["Foggy", "Outer", "Ash", "Hollow", "Bleak", "Soot", "Grim", "Lower", "Rusty", "Pale", "Silent", "Damp"];
const DISTRICT_CITY = ["Lin", "Tigrad", "Vorsk", "Kholm", "Mire", "Grad", "Belk", "Zarya", "Narrows", "Basin", "Trench", "Gora"];

let districts = [];
let currentDistrictKey = '';

// Weather & Density Fog System (Triggers every 300s / 5 minutes, lasts 60s)
const WeatherSystem = {
    countdownSec: 300,
    activeEvent: null, // null | { type: 'density' | 'rain', districtIndex: number, remainingSec: number, convertedTiles: [] }
    nextForecast: null,
    lastTickMs: 0,

    rollForecast() {
        const distIdx = Math.floor(Math.random() * 4);
        const type = Math.random() < 0.65 ? 'density' : 'rain';
        this.nextForecast = { type, districtIndex: distIdx };
    },

    reset() {
        this.countdownSec = 300;
        this.activeEvent = null;
        this.lastTickMs = performance.now();
        this.rollForecast();
    },

    tick(now) {
        if (now - this.lastTickMs < 1000) return;
        this.lastTickMs = now;

        if (!this.nextForecast) this.rollForecast();

        if (!this.activeEvent) {
            this.countdownSec--;
            if (this.countdownSec <= 0) {
                this.startEvent(this.nextForecast);
            }
        } else {
            this.activeEvent.remainingSec--;
            const pDist = getDistrictAt(player.x, player.y);
            const targetDist = districts[this.activeEvent.districtIndex];

            if (this.activeEvent.type === 'density' && targetDist && pDist.name === targetDist.name) {
                // Uninhabitable Density Fog slowly kills you while inside the targeted district!
                player.health = Math.max(0, player.health - 2.6);
            }

            if (this.activeEvent.remainingSec <= 0) {
                this.endEvent();
            }
        }
    },

    startEvent(forecast) {
        const targetDist = districts[forecast.districtIndex];
        const convertedTiles = [];

        if (forecast.type === 'density') {
            // 90% of warm slum cave tiles (tile 5) become cold Aging Slum Caves (tile 8) during the attack!
            for (let y = 2; y < MAP_SIZE - 2; y++) {
                for (let x = 2; x < MAP_SIZE - 2; x++) {
                    if (worldGrid[y][x] === 5 && Math.random() < 0.90) {
                        worldGrid[y][x] = 8;
                        convertedTiles.push({ x, y });
                    }
                }
            }
            showToast(`DENSITY ALERT! ${targetDist.name.toUpperCase()} is uninhabitable for 60s! 90% of caves turned into Aging Caves!`);
        } else {
            showToast(`WEATHER ALERT: Watch out for heavy rain in ${targetDist.name}!`);
        }

        this.activeEvent = {
            type: forecast.type,
            districtIndex: forecast.districtIndex,
            remainingSec: 60,
            convertedTiles
        };
        this.countdownSec = 300;
        this.rollForecast();
    },

    endEvent() {
        if (this.activeEvent && this.activeEvent.convertedTiles) {
            this.activeEvent.convertedTiles.forEach(pt => {
                if (worldGrid[pt.y] && worldGrid[pt.y][pt.x] === 8) {
                    worldGrid[pt.y][pt.x] = 5;
                }
            });
        }
        showToast("The weather anomaly has cleared. Caves are stabilizing.");
        this.activeEvent = null;
    }
};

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
    health: 100,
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

// Shone Phone State (Local Trades & Player Deals)
let localTrades = [];
let playerDeals = [];
let activeShoneTab = 'weather';

const ITEM_TEMPLATES = [
    // Tools, Beds & Containers
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds EITHER solids OR liquids (never both).' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out on the floor. Sleep [E] to save progress.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to set up a frame bed. Sleep [E] to save & rest.' },

    // Shone Slum Phones (Original vs Crafted)
    { key: 'shone_original', name: 'Original Shone', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Pre-fall Slum Phone [P]. Weather alerts, Local Trades & My Deals.' },
    { key: 'shone_crafted', name: 'Crafted Shone', slots: 1, category: 'phone', value: 200, desc: 'Jury-rigged Slum Phone [P] built from a Circuit Board + 5L Bottle.' },

    // Scavenge-Only Furniture Props
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Heavy welded-sheet table (Scavenge only). Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Salvaged metal folding chair (Scavenge only). Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed woven floor rug (Scavenge only). Makes a cave feel cozy.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Reinforced crate (Scavenge only). Place down & press [E] to stash up to 12 items.' },

    // UniverShop-Exclusive Small Decorative Props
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
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics. Combine with a 5L Bottle to craft a Shone!' },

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
    "Step inside a warm slum cave if the gray street fog gets too heavy—just watch out for cold Aging Caves.",
    "Save up 50,000 Rubleans and hit a Communication Board. That's the only ticket out of these slums.",
    "If you get your hands on a Shone phone, check the Weather App before Density Fog hits a district.",
    "Aging Caves have dusty old beds that won't let you sleep, though their abandoned furniture is free for the taking.",
    "Keep water and rations in your bag. Starving or dehydrating in the fog will drain your health fast."
];

const BROKER_DIALOGUES = [
    "Got scrap, furniture, or pre-fall tech? Put it on the scale. No credit, only Rubleans.",
    "Sometimes I get rare discount stock in the back—check my counter before it's gone.",
    "Bring me good furniture and I might even set it up right here in my cave."
];

const GUNSMITH_DIALOGUES = [
    "Scrap pistols to pre-fall automatic rifles. Bring Rubleans and matching ammo.",
    "Down here, a jam costs your life. Buy factory Solid ammo if you can afford it.",
    "Four guns on the rack, four ammo types in the crate. Pick your iron."
];

const UNIVERSHOP_DIALOGUES = [
    "Food, water, pickaxes, sleeping bags, oil lamps, candles, Original Shones—if it keeps you alive, I stock it.",
    "Need warm light in your dug-out cave? Grab an Oil Lamp or a couple Flickering Candles.",
    "UniverShop rules: pay in Rubleans, pack your 5L bottle, and check your Shone for Density alerts."
];

function getUsedSlots() {
    return inventory.reduce((sum, item) => sum + item.slots, 0);
}

function hasShonePhone() {
    return inventory.some(i => i.category === 'phone');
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

function carveCaveRoom(cx, cy, halfW, halfH, doorDir, tileCode = 5) {
    for (let y = cy - halfH; y <= cy + halfH; y++) {
        for (let x = cx - halfW; x <= cx + halfW; x++) {
            if (y > 2 && y < MAP_SIZE - 3 && x > 2 && x < MAP_SIZE - 3) {
                worldGrid[y][x] = tileCode;
            }
        }
    }
    if (doorDir === 'right') worldGrid[cy][cx + halfW + 1] = tileCode;
    else if (doorDir === 'left') worldGrid[cy][cx - halfW - 1] = tileCode;
    else if (doorDir === 'down') worldGrid[cy + halfH + 1][cx] = tileCode;
    else if (doorDir === 'up') worldGrid[cy - halfH - 1][cx] = tileCode;
}

function rollBrokerDiscountDeals(npc) {
    if (Math.random() < 0.38) {
        const pool = ['pickaxe', 'bottle5l', 'sleeping_bag', 'tincan', 'shake', 'circuit', 'scrap_pistol', 'ammo_solid_pistol', 'oil_lamp'];
        const count = 1 + Math.floor(Math.random() * 3);
        const picks = [];
        for (let i = 0; i < count; i++) {
            const k = pool[Math.floor(Math.random() * pool.length)];
            const tpl = ITEM_TEMPLATES.find(t => t.key === k);
            if (tpl && !picks.some(p => p.key === k)) {
                const base = tpl.shopPrice || Math.round(tpl.value * 1.4);
                const cheapPrice = Math.max(8, Math.round(base * (0.58 + Math.random() * 0.17)));
                picks.push({ key: k, price: cheapPrice });
            }
        }
        npc.rareDeals = picks;
    } else {
        npc.rareDeals = [];
    }
}

function generateLocalShoneTrades() {
    const tradePool = [
        { seller: "Miro Rust", key: "circuit", price: 75 },
        { seller: "Talia Haze", key: "bottle5l", price: 32 },
        { seller: "Kael Cinder", key: "pickaxe", price: 60 },
        { seller: "Sora Ash", key: "shake", price: 85 },
        { seller: "Dima Soot", key: "scrap_table", price: 50 },
        { seller: "Niko Vein", key: "storage_crate", price: 65 },
        { seller: "Rina Grime", key: "ammo_solid_pistol", price: 35 }
    ];
    tradePool.sort(() => Math.random() - 0.5);
    localTrades = tradePool.slice(0, 4).map((t, i) => ({
        id: `lt_${Date.now()}_${i}`,
        seller: t.seller,
        key: t.key,
        price: t.price
    }));
}

function generateSlumWorld() {
    generateDistricts();
    WeatherSystem.reset();
    worldGrid = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill(1));
    wallHP = {};
    placedProps = [];
    activeCrateProp = null;
    npcs = [];
    bullets = [];
    birds = [];
    rainDrops = Array.from({ length: 85 }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        len: 10 + Math.random() * 10,
        speed: 13 + Math.random() * 6
    }));

    // 1. Kien's starting warm Slum Cave at (8, 8) with 1-tile doorway
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right', 5);
    worldGrid[startY - 1][startX - 1] = 3; // Starting Barebones Bed

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.health = 100;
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

    // 3. Carve Active Slum Caves (Exchange Brokers, UniverShops, Gun Shops)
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
        carveCaveRoom(cave.cx, cave.cy, cave.hw, cave.hh, cave.door, 5);
        const npcName = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const homeX = (cave.cx + 0.5) * TILE_SIZE;
        const homeY = (cave.cy + 0.5) * TILE_SIZE;
        if (cave.type === 'broker') {
            const brokerNpc = {
                id: `broker_${idx}`,
                name: npcName,
                role: 'EXCHANGE BROKER',
                npcType: 'broker',
                caveBounds: { minX: cave.cx - cave.hw, maxX: cave.cx + cave.hw, minY: cave.cy - cave.hh, maxY: cave.cy + cave.hh },
                rareDeals: [],
                homeX,
                homeY,
                x: homeX,
                y: homeY,
                angle: Math.random() * Math.PI * 2,
                moveTimer: Math.floor(Math.random() * 90),
                isMoving: false,
                color: '#e0a952'
            };
            rollBrokerDiscountDeals(brokerNpc);
            npcs.push(brokerNpc);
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

    // 4. Carve Long-Abandoned AGING CAVES (Tile 8, cold, dusty unfunctional bed Tile 9, free scavenged props!)
    const agingCaves = [
        { cx: 18, cy: 12, hw: 2, hh: 1, door: 'up', props: ['scrap_table', 'slum_chair'] },
        { cx: 31, cy: 17, hw: 2, hh: 1, door: 'down', props: ['worn_rug', 'storage_crate'] },
        { cx: 44, cy: 26, hw: 2, hh: 1, door: 'up', props: ['slum_chair', 'worn_rug'] },
        { cx: 18, cy: 31, hw: 2, hh: 1, door: 'down', props: ['scrap_table', 'storage_crate'] },
        { cx: 44, cy: 40, hw: 2, hh: 1, door: 'up', props: ['worn_rug', 'slum_chair'] }
    ];

    agingCaves.forEach(ac => {
        carveCaveRoom(ac.cx, ac.cy, ac.hw, ac.hh, ac.door, 8);
        // Dusty unfunctional bed
        worldGrid[ac.cy - ac.hh][ac.cx - ac.hw] = 9;
        // Abandoned props free for the taking!
        ac.props.forEach((pKey, pIdx) => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === pKey);
            if (!tpl) return;
            placedProps.push({
                id: uidCounter++,
                tx: ac.cx + pIdx,
                ty: ac.cy + ac.hh,
                key: tpl.key,
                name: tpl.name,
                slots: tpl.slots,
                solidBlock: !!tpl.solidBlock,
                isStorage: !!tpl.isStorage,
                lightRadius: tpl.lightRadius || 0,
                lightStyle: tpl.lightStyle || null,
                storedItems: []
            });
        });
    });

    // 5. Scatter Trash Piles & Street Wanderers along the outside streets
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

    // 6. Seed Resource Veins inside diggable slum walls
    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) {
                worldGrid[y][x] = 2;
            }
        }
    }

    inventory = [];
    playerDeals = [];
    generateLocalShoneTrades();
    selectedItemUid = null;
    checkKienAge();
    saveGameProgress(); // Initial baseline save at Kien's starter bed
    updateHUD();
}

// =========================================================================
// 4. SAVE, LOAD & DEATH / RESPAWN PENALTY SYSTEM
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
            health: 100,
            hunger: player.hunger,
            thirst: player.thirst,
            equippedId: player.equippedId
        },
        inventory,
        playerDeals,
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
        player.health = data.player.health || 100;
        inventory = data.inventory || [];
        playerDeals = data.playerDeals || [];
        uidCounter = data.uidCounter || 1;
        userBirthMonth = data.userBirthMonth || 12;
        userBirthDay = data.userBirthDay || 27;
        wallHP = {};
        bullets = [];
        birds = [];
        currentDistrictKey = '';
        WeatherSystem.reset();
        generateLocalShoneTrades();
        checkKienAge();
        updateHUD();
        return true;
    } catch (e) {
        return false;
    }
}

function handlePlayerDeath() {
    gameActive = false;
    AudioSystem.setWalking(false);
    cancelAnimationFrame(gameAnimId);

    // Capture current inventory & rubleans before resetting position to last save
    const currentRubleans = player.rubleans;
    const currentInventory = JSON.parse(JSON.stringify(inventory));

    // Reload world & saved bed position
    loadSavedProgress();

    // Restore player's carried items & rubleans, then deduct the death penalty!
    player.rubleans = currentRubleans;
    inventory = currentInventory;
    player.health = 100;
    player.hunger = Math.max(45, player.hunger);
    player.thirst = Math.max(45, player.thirst);

    let penaltyText = '';
    if (player.rubleans >= 100) {
        player.rubleans -= 100;
        penaltyText = 'Lost 100 Rubleans in the fog.';
    } else if (inventory.length > 0) {
        // Take the most valuable item from inventory
        inventory.sort((a, b) => (b.value || 0) - (a.value || 0));
        const lostItem = inventory.shift();
        if (player.equippedId === lostItem.uid) player.equippedId = null;
        penaltyText = `Couldn't pay 100 Ɍ¥—lost your ${lostItem.name}!`;
    } else {
        player.rubleans = 0;
        penaltyText = 'Woke up empty-handed at your last saved bed.';
    }

    saveGameProgress();
    updateHUD();

    // Sudden black fade back to main menu / wake-up
    gameLayer.style.display = 'none';
    menuLayer.style.display = 'block';
    refreshContinueButton();
    AudioSystem.playTrack('menu');
    showToast(`YOU BLACKED OUT! ${penaltyText} Hit LOAD SAVED SLEEP to wake up.`);
}

function getCurrentCaveZoneType() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 'street';
    const t = worldGrid[ty][tx];
    if (t === 8 || t === 9) return 'aging';
    if (t === 5 || t === 3 || t === 7) return 'warm';
    return 'street';
}

function updateHUD() {
    const zoneType = getCurrentCaveZoneType();
    AudioSystem.syncEnvironment(zoneType !== 'street');

    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) {
            showToast(`Entered District: ${dist.name.toUpperCase()}`);
        }
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (zoneType === 'warm') {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else if (zoneType === 'aging') {
        zoneEl.textContent = 'INDOOR: AGING CAVE (COLD / EERIE)';
        zoneEl.className = 'hud-zone zone-aging';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    // Active Weather / Density HUD Alert
    const alertEl = document.getElementById('hud-weather-alert');
    if (WeatherSystem.activeEvent) {
        const evDist = districts[WeatherSystem.activeEvent.districtIndex];
        alertEl.style.display = 'block';
        if (WeatherSystem.activeEvent.type === 'density') {
            alertEl.textContent = `DENSITY FOG IN ${evDist.name.toUpperCase()} (${WeatherSystem.activeEvent.remainingSec}s)!`;
        } else {
            alertEl.textContent = `HEAVY RAIN IN ${evDist.name.toUpperCase()} (${WeatherSystem.activeEvent.remainingSec}s)`;
        }
    } else {
        alertEl.style.display = 'none';
    }

    // Show [P] SHONE button only if Kien owns a Shone phone
    document.getElementById('btn-open-shone').style.display = hasShonePhone() ? 'inline-block' : 'none';

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;

    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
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

    if (tile !== 5 && tile !== 0 && tile !== 8) {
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

    if (tile !== 5 && tile !== 0 && tile !== 8) {
        showToast("Clear floor space required to place furniture/decor!");
        return;
    }

    const existingHere = placedProps.filter(p => p.tx === tx && p.ty === ty);
    const hasTableOrRug = existingHere.some(p => p.key === 'scrap_table' || p.key === 'worn_rug');
    const isSmallDecor = (propItem.slots === 1);

    if (existingHere.length > 0 && !(hasTableOrRug && isSmallDecor && existingHere.length === 1)) {
        showToast("Space already occupied! (Set lamps, candles & weeds on a Scrap Table or Worn Rug)");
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
        ? 'Press [E] to stash items inside.'
        : 'Press [E] near it to pick it back up.';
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
            if (tile === 9) {
                showToast("This abandoned bed is too old and dusty to sleep in... it feels weird.");
                return;
            }
            if (tile === 3 || tile === 7) {
                AudioSystem.playSFX('sleep');
                player.health = Math.min(100, player.health + 35);
                saveGameProgress();
                updateHUD();
                const bedLabel = tile === 3 ? 'Barebones Bed' : 'Sleeping Bag';
                showToast(`Slept in ${bedLabel}. Health restored & progress saved!`);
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
// 6. STALKER GRID INVENTORY (CONTINUOUS MULTI-SLOT RECTANGLES!)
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
    const COLS = 6;
    const ROWS = 3;
    // Track occupied cells in a 3x6 matrix so multi-slot items form 1 continuous rectangle
