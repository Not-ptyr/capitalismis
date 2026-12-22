// =========================================================================
// 0. BIRTHDAY FORM (LOCKED ONCE SUBMITTED) & REAL-TIME AGE CHECKER
// =========================================================================
const BDAY_LOCK_KEY = 'capitalismis_locked_bday_v1';
let userBirthMonth = 12;
let userBirthDay = 27;
let kienBaseAge = 15;
let birthdayCelebratedThisSession = false;

function initBirthdayForm() {
    const birthFormLayer = document.getElementById('birth-form-layer');
    const bdayMonthSelect = document.getElementById('bday-month');
    const bdayDaySelect = document.getElementById('bday-day');
    const submitBdayBtn = document.getElementById('submit-bday-btn');

    if (!birthFormLayer || !bdayMonthSelect || !bdayDaySelect || !submitBdayBtn) return;

    bdayDaySelect.innerHTML = '';
    for (let d = 1; d <= 31; d++) {
        const opt = document.createElement('option');
        opt.value = String(d);
        opt.textContent = String(d);
        if (d === 27) opt.selected = true;
        bdayDaySelect.appendChild(opt);
    }

    const card = birthFormLayer.querySelector('.slum-form-card');
    if (card && !card.querySelector('.bday-lock-warning')) {
        const warn = document.createElement('div');
        warn.className = 'bday-lock-warning';
        warn.style.cssText = 'color:#ff4d4d; font-weight:bold; text-decoration:underline; font-size:0.86rem; margin-bottom:12px; letter-spacing:0.6px;';
        warn.textContent = 'THIS CANNOT BE CHANGED.';
        const formRow = card.querySelector('.form-row');
        if (formRow) card.insertBefore(warn, formRow);
    }

    const lockedRaw = localStorage.getItem(BDAY_LOCK_KEY);
    if (lockedRaw) {
        try {
            const parsed = JSON.parse(lockedRaw);
            userBirthMonth = parseInt(parsed.month, 10) || 12;
            userBirthDay = parseInt(parsed.day, 10) || 27;
            bdayMonthSelect.value = String(userBirthMonth);
            bdayDaySelect.value = String(userBirthDay);
            bdayMonthSelect.disabled = true;
            bdayDaySelect.disabled = true;
            birthFormLayer.style.display = 'none';
            checkKienAge();
            startCutscene();
            return;
        } catch (e) {
            localStorage.removeItem(BDAY_LOCK_KEY);
        }
    }

    submitBdayBtn.onclick = () => {
        userBirthMonth = parseInt(bdayMonthSelect.value, 10) || 12;
        userBirthDay = parseInt(bdayDaySelect.value, 10) || 27;
        localStorage.setItem(BDAY_LOCK_KEY, JSON.stringify({ month: userBirthMonth, day: userBirthDay }));
        bdayMonthSelect.disabled = true;
        bdayDaySelect.disabled = true;
        birthFormLayer.style.display = 'none';
        checkKienAge();
        startCutscene();
    };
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
        showToast(`HAPPY BIRTHDAY! Today matches your locked birthday—Kien aged up to ${currentAge}!`);
    }
}

setInterval(checkKienAge, 15000);

// =========================================================================
// 1. SOUNDS FOLDER AUDIO SYSTEM (.mp3, .wav, .ogg, .flac, .m4a + silent fallback)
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

    syncEnvironment(insideWarmCave) {
        const desired = insideWarmCave ? 'inside' : 'outside';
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
// 3. DISTRICTS, AGING CAVES, WEATHER EVENTS & SURVIVAL SANDBOX ENGINE
// =========================================================================
const worldCanvas = document.getElementById('world-canvas');
const wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44;
const MAP_SIZE = 64;
// Tile types:
// 0 = OUTSIDE Street
// 1 = Diggable Slum Mass / Wall
// 2 = Resource Vein Wall (harvestable with Pickaxe)
// 3 = Barebones Bed (Sleep to save progress)
// 4 = Trash Pile (Disappears once dug through)
// 5 = WARM SLUM CAVE Interior Floor
// 6 = COMMUNICATION BOARD (50,000 Rubleans Goal)
// 7 = Sleeping Bag (Placeable & Sleepable to save progress)
// 8 = AGING SLUM CAVE Floor (Abandoned, cold, no warmth)
// 9 = Dusty Unfunctional Bed (Too old & dusty to sleep in)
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

// Weather & Density Fog Event Scheduler (Every 300s / 5 minutes -> 60s event)
let weatherState = {
    nextEventAt: 0,
    nextType: 'DENSITY', // 'DENSITY' or 'RAIN'
    nextDistrictIndex: 0,
    activeEvent: null, // { type, districtIndex, endsAt }
    savedCaveSnapshot: []
};

function scheduleNextWeatherEvent(fromTime) {
    weatherState.nextEventAt = fromTime + 300000; // 300s (5 minutes)
    weatherState.nextType = Math.random() < 0.65 ? 'DENSITY' : 'RAIN';
    weatherState.nextDistrictIndex = Math.floor(Math.random() * districts.length);
}

function triggerScheduledWeatherEvent(now) {
    const ev = {
        type: weatherState.nextType,
        districtIndex: weatherState.nextDistrictIndex,
        endsAt: now + 60000 // Lasts 1 minute (60s)
    };
    weatherState.activeEvent = ev;
    const targetDist = districts[ev.districtIndex];

    if (ev.type === 'DENSITY') {
        // 90% of warm slum caves (tile 5) temporarily become Aging Slum Caves (tile 8) during the Fog attack
        weatherState.savedCaveSnapshot = [];
        for (let y = 0; y < MAP_SIZE; y++) {
            for (let x = 0; x < MAP_SIZE; x++) {
                if (worldGrid[y][x] === 5 && Math.random() < 0.90) {
                    weatherState.savedCaveSnapshot.push({ x, y });
                    worldGrid[y][x] = 8;
                }
            }
        }
        showToast(`DENSITY FOG ENGULFS ${targetDist.name.toUpperCase()}! 90% of caves turned cold & aging!`);
    } else {
        showToast(`ACID RAIN FALLS OVER ${targetDist.name.toUpperCase()}!`);
    }

    scheduleNextWeatherEvent(now);
}

function endActiveWeatherEvent() {
    if (!weatherState.activeEvent) return;
    if (weatherState.activeEvent.type === 'DENSITY' && weatherState.savedCaveSnapshot.length > 0) {
        weatherState.savedCaveSnapshot.forEach(pos => {
            if (worldGrid[pos.y] && worldGrid[pos.y][pos.x] === 8) {
                worldGrid[pos.y][pos.x] = 5;
            }
        });
        weatherState.savedCaveSnapshot = [];
    }
    showToast(`Weather cleared in ${districts[weatherState.activeEvent.districtIndex].name.toUpperCase()}.`);
    weatherState.activeEvent = null;
}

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
        { idx: 0, qx: 0, qy: 0, name: makeName(), streetVision: 235, caveVision: 335, fogRgb: '36, 38, 41' },
        { idx: 1, qx: 1, qy: 0, name: makeName(), streetVision: 170, caveVision: 310, fogRgb: '44, 46, 50' },
        { idx: 2, qx: 0, qy: 1, name: makeName(), streetVision: 295, caveVision: 360, fogRgb: '30, 33, 36' },
        { idx: 3, qx: 1, qy: 1, name: makeName(), streetVision: 205, caveVision: 325, fogRgb: '40, 39, 37' }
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

// Local Shone Trades & Player Deals
let localShoneTrades = [];
let playerShoneDeals = [];
let activeShoneTab = 'weather';

const ITEM_TEMPLATES = [
    // Tools, Beds & Containers
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds EITHER solids OR liquids (never both).' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out on the floor. Sleep [E] to save progress.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to set up a frame bed. Sleep [E] to save & rest.' },

    // Shone Slum Phone (Original vs Crafted Knockoff)
    { key: 'shone_original', name: 'Shone (Original)', slots: 1, category: 'phone', isOriginalPhone: true, value: 950, shopPrice: 1200, desc: 'Factory slum phone (UniverShop: 1200 Ɍ¥, sells for 950 Ɍ¥). Press [P] for Weather, Local Trades & Deals.' },
    { key: 'shone_knockoff', name: 'Jury-Rigged Shone', slots: 1, category: 'phone', isOriginalPhone: false, value: 200, desc: 'Crafted from Old Circuit Board + 5L Bottle (Worth 200 Ɍ¥). Runs Weather, Local Trades & Deals [P].' },

    // Scavenge-Only Furniture Props
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Heavy welded-sheet table (Scavenge only). Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Salvaged metal folding chair (Scavenge only). Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed woven floor rug (Scavenge only). Makes a cave feel cozy.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Reinforced crate (Scavenge only). Place & press [E] to stash 12 items.' },

    // UniverShop-Exclusive Small Decorative Props
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Brass oil lamp (UniverShop). Casts a steady warm amber glow in caves.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Stubby tallow candle (UniverShop). Casts a soft flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy gray-green weed in a tin can (UniverShop). A touch of life.' },

    // Liquids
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
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged tower electronics. Combine with a 5L Bottle at Workbench!' },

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
    "Step inside a warm slum cave if the gray street fog gets too heavy—just avoid the cold Aging Caves.",
    "Save up 50,000 Rubleans and hit a Communication Board. That's the only ticket out of these slums.",
    "Every 5 minutes the Density Fog engulfs a district for a full minute. A Shone phone warns you which district gets hit next.",
    "UniverShops sell original Shone phones for 1200 Rubleans, or you can jury-rig one at a workbench with an Old Circuit Board and a 5L Bottle.",
    "Always sleep in a bed to lock in your save. If you starve or die in the fog, you wake up at your last save minus 100 Rubleans."
];

const BROKER_DIALOGUES = [
    "Got scrap, liquid, furniture, or pre-fall tech? Put it on the scale. No credit, only Rubleans.",
    "Fog's shifting between districts today. Trade fast before the next shift.",
    "Everything from the trash ends up back here eventually. Show me what you dug up."
];

const GUNSMITH_DIALOGUES = [
    "Scrap pistols to pre-fall automatic rifles. Bring Rubleans and matching ammo.",
    "Down here, a jam costs your life. Buy factory Solid ammo if you can afford it.",
    "Four guns on the rack, four ammo types in the crate. Pick your iron."
];

const UNIVERSHOP_DIALOGUES = [
    "Food, water, pickaxes, sleeping bags, oil lamps, candles, weeds, and Original Shone phones—if it keeps you alive, I stock it.",
    "Need warm light in your dug-out cave? Grab an Oil Lamp or a couple Flickering Candles.",
    "UniverShop rules: pay in Rubleans, pack your 5L bottle, and check your Shone before crossing districts."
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

function hasShoneInBag() {
    return inventory.some(i => i.category === 'phone');
}

function carveCaveRoom(cx, cy, halfW, halfH, doorDir, floorTile = 5) {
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
}

function refreshLocalShoneTrades() {
    const tradePool = ['pickaxe', 'bottle5l', 'sleeping_bag', 'tincan', 'tea', 'shake', 'watch', 'circuit', 'ammo_scrap_pistol', 'ammo_solid_pistol', 'oil_lamp'];
    localShoneTrades = [];
    for (let i = 0; i < 4; i++) {
        const key = tradePool[Math.floor(Math.random() * tradePool.length)];
        const tpl = ITEM_TEMPLATES.find(t => t.key === key);
        const seller = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const dist = districts[Math.floor(Math.random() * districts.length)];
        const price = Math.max(10, Math.round((tpl.shopPrice || tpl.value * 1.4) * (0.8 + Math.random() * 0.35)));
        localShoneTrades.push({
            id: uidCounter++,
            seller,
            districtName: dist ? dist.name : 'Outer Lin',
            itemKey: tpl.key,
            itemName: tpl.name,
            slots: tpl.slots,
            price
        });
    }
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
    rainDrops = Array.from({ length: 90 }, () => ({
        x: Math.random() * 1400,
        y: Math.random() * 900,
        len: 10 + Math.random() * 10,
        speed: 9 + Math.random() * 5
    }));

    // 1. Kien's starting warm Slum Cave at (8, 8)
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right', 5);
    worldGrid[startY - 1][startX - 1] = 3; // Barebones Bed

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.health = 100;
    player.hunger = 100;
    player.thirst = 100;
    player.equippedId = null;
    currentDistrictKey = '';

    // 2. Carve OUTSIDE Streets across all 4 Districts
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

    worldGrid[startY + 1][12] = 4;

    // Communication Boards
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
            // Rare occasion: Exchange Broker offers up to 3 discounted random items
            const rareOffers = [];
            if (Math.random() < 0.42) {
                const count = 1 + Math.floor(Math.random() * 3);
                const pool = ['pickaxe', 'bottle5l', 'sleeping_bag', 'tincan', 'water', 'tea', 'scrap_pistol', 'ammo_scrap_pistol', 'circuit'];
                for (let r = 0; r < count; r++) {
                    const rk = pool[Math.floor(Math.random() * pool.length)];
                    const tpl = ITEM_TEMPLATES.find(t => t.key === rk);
                    rareOffers.push({
                        key: tpl.key,
                        name: tpl.name,
                        slots: tpl.slots,
                        desc: tpl.desc,
                        cheapPrice: Math.max(8, Math.floor((tpl.shopPrice || tpl.value) * 0.6))
                    });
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

    // 4. Carve AGING SLUM CAVES (Abandoned, cold tile 8, dusty unfunctional bed tile 9, free props for the taking)
    const agingCaves = [
        { cx: 18, cy: 13, hw: 2, hh: 1, door: 'up' },
        { cx: 31, cy: 17, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 27, hw: 2, hh: 1, door: 'up' },
        { cx: 18, cy: 45, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 55, hw: 2, hh: 1, door: 'up' }
    ];
    const agingPropPool = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];

    agingCaves.forEach(ac => {
        carveCaveRoom(ac.cx, ac.cy, ac.hw, ac.hh, ac.door, 8);
        // Place old dusty unfunctional bed (tile 9)
        worldGrid[ac.cy - ac.hh][ac.cx - ac.hw] = 9;

        // Place 1-2 abandoned props right there for the taking
        const propKey = agingPropPool[Math.floor(Math.random() * agingPropPool.length)];
        const tpl = ITEM_TEMPLATES.find(t => t.key === propKey);
        placedProps.push({
            id: uidCounter++,
            tx: ac.cx + ac.hw,
            ty: ac.cy,
            key: tpl.key,
            name: tpl.name,
            slots: tpl.slots,
            solidBlock: !!tpl.solidBlock,
            isStorage: !!tpl.isStorage,
            lightRadius: 0,
            lightStyle: null,
            storedItems: []
        });
    });

    // 5. Scatter Trash Piles & Street Wanderers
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

    // 6. Seed Resource Veins
    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) {
                worldGrid[y][x] = 2;
            }
        }
    }

    inventory = [];
    selectedItemUid = null;
    playerShoneDeals = [];
    refreshLocalShoneTrades();
    weatherState.activeEvent = null;
    weatherState.savedCaveSnapshot = [];
    scheduleNextWeatherEvent(performance.now());

    // Save initial wake-up checkpoint so dying even before first manual sleep has a valid fallback
    saveGameProgress(true);
    checkKienAge();
    updateHUD();
}

// =========================================================================
// 4. SAVE, LOAD & DEATH PENALTY SYSTEM
// =========================================================================
function saveGameProgress(silent = false) {
    // Normalize any temporary Density-affected tiles back to warm cave (5) before saving
    const gridToSave = worldGrid.map(row => [...row]);
    if (weatherState.savedCaveSnapshot && weatherState.savedCaveSnapshot.length > 0) {
        weatherState.savedCaveSnapshot.forEach(pos => {
            if (gridToSave[pos.y] && gridToSave[pos.y][pos.x] === 8) {
                gridToSave[pos.y][pos.x] = 5;
            }
        });
    }

    const saveData = {
        worldGrid: gridToSave,
        placedProps,
        npcs,
        districts,
        player: {
            x: player.x,
            y: player.y,
            angle: player.angle,
            rubleans: player.rubleans,
            health: 100,
            hunger: Math.max(65, player.hunger),
            thirst: Math.max(65, player.thirst),
            equippedId: player.equippedId
        },
        inventory,
        uidCounter,
        playerShoneDeals
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
    if (!silent) refreshContinueButton();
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
        player.health = 100;
        inventory = data.inventory || [];
        uidCounter = data.uidCounter || 1;
        playerShoneDeals = data.playerShoneDeals || [];
        wallHP = {};
        bullets = [];
        birds = [];
        currentDistrictKey = '';
        weatherState.activeEvent = null;
        weatherState.savedCaveSnapshot = [];
        scheduleNextWeatherEvent(performance.now());
        refreshLocalShoneTrades();
        checkKienAge();
        updateHUD();
        return true;
    } catch (e) {
        return false;
    }
}

let deathProcessing = false;
function handlePlayerDeath(causeMsg) {
    if (deathProcessing) return;
    deathProcessing = true;

    AudioSystem.setWalking(false);
    invModal.style.display = 'none';
    craftModal.style.display = 'none';
    shoneModal.style.display = 'none';
    talkModal.style.display = 'none';

    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
        generateSlumWorld();
        deathProcessing = false;
        return;
    }

    const saved = JSON.parse(raw);
    worldGrid = saved.worldGrid;
    placedProps = saved.placedProps || [];
    npcs = (saved.npcs || []).map(n => ({
        homeX: n.x,
        homeY: n.y,
        moveTimer: Math.floor(Math.random() * 60),
        isMoving: n.npcType === 'wanderer',
        ...n
    }));
    districts = saved.districts;
    player.x = saved.player.x;
    player.y = saved.player.y;
    player.angle = saved.player.angle || 0;
    player.health = 100;
    player.hunger = Math.max(70, saved.player.hunger || 80);
    player.thirst = Math.max(70, saved.player.thirst || 80);
    player.equippedId = saved.player.equippedId;
    inventory = saved.inventory || [];
    player.rubleans = saved.player.rubleans || 0;
    weatherState.activeEvent = null;
    weatherState.savedCaveSnapshot = [];
    scheduleNextWeatherEvent(performance.now());

    // Penalty: 100 Rubleans, or if you don't have 100, lose the most valuable item in your inventory
    let penaltyNote = '';
    if (player.rubleans >= 100) {
        player.rubleans -= 100;
        penaltyNote = 'Lost 100 Rubleans.';
    } else if (inventory.length > 0) {
        let bestIdx = 0;
        let bestVal = -1;
        inventory.forEach((item, idx) => {
            const bonus = item.storedItems ? item.storedItems.reduce((s, x) => s + x.value, 0) : 0;
            const v = (item.value || 0) + bonus;
            if (v > bestVal) {
                bestVal = v;
                bestIdx = idx;
            }
        });
        const lostItem = inventory.splice(bestIdx, 1)[0];
        if (player.equippedId === lostItem.uid) player.equippedId = null;
        penaltyNote = `Couldn't pay 100 Ɍ¥—lost most valuable item: ${lostItem.name}!`;
    } else {
        player.rubleans = 0;
        penaltyNote = 'Woke up empty-handed at your last save.';
    }

    saveGameProgress(true);
    updateHUD();
    showToast(`YOU DIED (${causeMsg})! Returned to last sleep. ${penaltyNote}`);
    setTimeout(() => { deathProcessing = false; }, 600);
}

function getPlayerZoneType() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 'street';
    const t = worldGrid[ty][tx];
    if (t === 5 || t === 3 || t === 7) return 'warm_cave';
    if (t === 8 || t === 9) return 'aging_cave';
    return 'street';
}

function updateHUD() {
    const zoneType = getPlayerZoneType();
    AudioSystem.syncEnvironment(zoneType === 'warm_cave');

    const dist = getDistrictAt(player.x, player.y);
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) {
            showToast(`Entered District: ${dist.name.toUpperCase()}`);
        }
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (zoneType === 'warm_cave') {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else if (zoneType === 'aging_cave') {
        zoneEl.textContent = 'INDOOR: AGING CAVE (COLD / WEIRD)';
        zoneEl.className = 'hud-zone zone-aging';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    const alertEl = document.getElementById('hud-weather-alert');
    if (weatherState.activeEvent) {
        const evDist = districts[weatherState.activeEvent.districtIndex];
        const secsLeft = Math.max(0, Math.ceil((weatherState.activeEvent.endsAt - performance.now()) / 1000));
        alertEl.style.display = 'block';
        if (weatherState.activeEvent.type === 'DENSITY') {
            alertEl.style.borderColor = '#c94a4a';
            alertEl.style.color = '#ff9e8e';
            alertEl.textContent = `DENSITY FOG IN ${evDist.name.toUpperCase()} (${secsLeft}s)`;
        } else {
            alertEl.style.borderColor = '#4b8ec9';
            alertEl.style.color = '#bfe6ff';
            alertEl.textContent = `HEAVY RAIN IN ${evDist.name.toUpperCase()} (${secsLeft}s)`;
        }
    } else {
        alertEl.style.display = 'none';
    }

    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;

    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    document.getElementById('bar-hunger').style.width = `${Math.max(0, Math.min(100, player.hunger))}%`;
    document.getElementById('bar-thirst').style.width = `${Math.max(0, Math.min(100, player.thirst))}%`;

    const shoneBtn = document.getElementById('btn-open-shone');
    if (shoneBtn) {
        shoneBtn.style.display = hasShoneInBag() ? 'inline-block' : 'none';
    }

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
        showToast("Space already occupied! (Lamps, candles & weeds can sit on a Scrap Table or Worn Rug)");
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
    showToast(`Placed ${propItem.name}! Press [E] near it to ${propItem.isStorage ? 'open stash' : 'pick it back up'}.`);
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
                showToast("This old bed is covered in thick gray dust—completely unfunctional.");
                return;
            }
            if (tile === 3 || tile === 7) {
                AudioSystem.playSFX('sleep');
                player.health = 100;
                saveGameProgress();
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
    let slotsOccupied = 0;

    // Render each multi-slot item as ONE persistent rectangle spanning its slots!
    inventory.forEach(item => {
        const block = document.createElement('div');
        block.className = 'grid-cell occupied' + (item.uid === selectedItemUid ? ' selected' : '');
        block.style.gridColumn = `span ${Math.min(6, item.slots)}`;

        const storageTag = item.key === 'bottle5l' && item.storedMode
            ? ` [${item.storedMode.toUpperCase()}:${item.storedItems.length}]`
            : '';
        const ammoTag = item.category === 'ammo' ? ` (${item.count})` : '';
        const eqTag = player.equippedId === item.uid ? '★ ' : '';

        block.innerHTML = `<span class="slot-badge">${item.slots}s</span><strong>${eqTag}${item.name}${ammoTag}${storageTag}</strong>`;
        block.addEventListener('click', () => {
            selectedItemUid = item.uid;
            renderInventoryUI();
        });
        invGridEl.appendChild(block);
        slotsOccupied += item.slots;
    });

    for (let empty = slotsOccupied; empty < MAX_SLOTS; empty++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.innerHTML = `<span style="color:#333;">·</span>`;
        invGridEl.appendChild(cell);
    }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) {
        inspectorDesc.textContent = `Slots used: ${getUsedSlots()}/${MAX_SLOTS}. Tap an item block to use, equip, bottle, or drop.`;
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

    if (sel.category !== 'ammo' && sel.category !== 'phone') {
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
// 7. CRAFTING WORKBENCH (COMBINE 2 ASSETS INTO 1)
// =========================================================================
const craftModal = document.getElementById('craft-modal');
const craftSlotAEl = document.getElementById('craft-slot-a');
const craftSlotBEl = document.getElementById('craft-slot-b');
const craftPreviewEl = document.getElementById('craft-preview');
const craftBagListEl = document.getElementById('craft-bag-list');

let craftSlotA = null;
let craftSlotB = null;

const CRAFT_RECIPES = [
    {
        ingredients: ['circuit', 'bottle5l'],
        resultKey: 'shone_knockoff',
        label: 'Jury-Rigged Shone (Worth 200 Ɍ¥ — runs Weather, Local Trades & Deals)'
    },
    {
        ingredients: ['tea', 'bottle5l'],
        resultKey: 'water',
        label: 'Murky Water (1L) (Filtered through a 5L Bottle... what an exchange)'
    },
    {
        ingredients: ['scrap', 'ore'],
        resultKey: 'pickaxe',
        label: 'Rusty Pickaxe (Forged from Slum Scrap + Compressed Alloy)'
    },
    {
        ingredients: ['worn_rug', 'scrap'],
        resultKey: 'sleeping_bag',
        label: 'Sleeping Bag (Stitched from a Worn Rug + Slum Scrap)'
    },
    {
        ingredients: ['scrap_table', 'scrap'],
        resultKey: 'storage_crate',
        label: 'Wooden Storage Crate (Reinforced Scrap Table + Slum Scrap)'
    },
    {
        ingredients: ['water', 'jerky'],
        resultKey: 'tincan',
        label: 'Canned Beans (Rehydrated Mystery Jerky + Murky Water)'
    }
];

function findMatchingRecipe(itemA, itemB) {
    if (!itemA || !itemB) return null;
    const pair = [itemA.key, itemB.key].sort();
    return CRAFT_RECIPES.find(r => {
        const req = [...r.ingredients].sort();
        return req[0] === pair[0] && req[1] === pair[1];
    }) || null;
}

function openCraftingModal() {
    craftSlotA = null;
    craftSlotB = null;
    craftModal.style.display = 'flex';
    renderCraftingUI();
}

function renderCraftingUI() {
    craftSlotAEl.textContent = craftSlotA ? `SLOT A: ${craftSlotA.name}` : 'SLOT A: [Empty]';
    craftSlotAEl.className = 'craft-slot-box' + (craftSlotA ? ' filled' : '');

    craftSlotBEl.textContent = craftSlotB ? `SLOT B: ${craftSlotB.name}` : 'SLOT B: [Empty]';
    craftSlotBEl.className = 'craft-slot-box' + (craftSlotB ? ' filled' : '');

    const recipe = findMatchingRecipe(craftSlotA, craftSlotB);
    if (!craftSlotA || !craftSlotB) {
        craftPreviewEl.textContent = 'Select 2 items from your bag below to combine...';
    } else if (recipe) {
        craftPreviewEl.textContent = `VALID COMBINATION -> ${recipe.label}`;
    } else {
        craftPreviewEl.textContent = `No known combination for ${craftSlotA.name} + ${craftSlotB.name}.`;
    }

    craftBagListEl.innerHTML = '';
    if (inventory.length === 0) {
        craftBagListEl.innerHTML = `<div style="color:#666; font-size:0.8rem;">Bag is empty.</div>`;
        return;
    }

    inventory.forEach(item => {
        const isSelected = (craftSlotA && craftSlotA.uid === item.uid) || (craftSlotB && craftSlotB.uid === item.uid);
        const row = document.createElement('div');
        row.className = 'exchange-row';
        row.innerHTML = `
            <span>${item.name} (${item.slots}s)</span>
            <button class="action-mini-btn">${isSelected ? 'SELECTED' : 'LOAD'}</button>
        `;
        row.querySelector('button').disabled = isSelected;
        row.querySelector('button').onclick = () => {
            if (!craftSlotA) craftSlotA = item;
            else if (!craftSlotB) craftSlotB = item;
            else {
                craftSlotA = craftSlotB;
                craftSlotB = item;
            }
            renderCraftingUI();
        };
        craftBagListEl.appendChild(row);
    });
}

document.getElementById('btn-do-craft').addEventListener('click', () => {
    const recipe = findMatchingRecipe(craftSlotA, craftSlotB);
    if (!recipe) {
        showToast("Those two assets cannot be combined!");
        return;
    }
    const resultTpl = ITEM_TEMPLATES.find(t => t.key === recipe.resultKey);
    const freedSlots = craftSlotA.slots + craftSlotB.slots;
    if (getUsedSlots() - freedSlots + resultTpl.slots > MAX_SLOTS) {
        showToast("Not enough bag space for the crafted item!");
        return;
    }

    const uidA = craftSlotA.uid;
    const uidB = craftSlotB.uid;
    inventory = inventory.filter(i => i.uid !== uidA && i.uid !== uidB);
    if (player.equippedId === uidA || player.equippedId === uidB) player.equippedId = null;

    addItemToBag(recipe.resultKey);
    craftSlotA = null;
    craftSlotB = null;
    renderCraftingUI();
    showToast(`Crafted ${resultTpl.name}!`);
});

document.getElementById('btn-clear-craft').addEventListener('click', () => {
    craftSlotA = null;
    craftSlotB = null;
    renderCraftingUI();
});

document.getElementById('btn-open-craft').addEventListener('click', openCraftingModal);
document.getElementById('close-craft-btn').addEventListener('click', () => {
    craftModal.style.display = 'none';
});

// =========================================================================
// 8. SHONE SLUM PHONE (WEATHER APP, LOCAL TRADES & MY DEALS)
// =========================================================================
const shoneModal = document.getElementById('shone-modal');
const shoneBody = document.getElementById('shone-body');
const shoneTitle = document.getElementById('shone-title');

function openShonePhone() {
    if (!hasShoneInBag()) {
        showToast("You don't have a Shone phone! Buy an Original at a UniverShop or craft one.");
        return;
    }
    const hasOrig = inventory.some(i => i.key === 'shone_original');
    shoneTitle.textContent = hasOrig ? 'SHONE OS [ORIGINAL] // SLUM NETWORK' : 'SHONE OS [JURY-RIGGED] // SLUM NETWORK';
    shoneModal.style.display = 'flex';
    renderShoneTab();
}

function renderShoneTab() {
    document.querySelectorAll('.shone-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === activeShoneTab);
    });

    if (activeShoneTab === 'weather') {
        const nextDist = districts[weatherState.nextDistrictIndex] || districts[0];
        const secsToNext = Math.max(0, Math.ceil((weatherState.nextEventAt - performance.now()) / 1000));
        const mins = Math.floor(secsToNext / 60);
        const remSecs = String(secsToNext % 60).padStart(2, '0');

        let activeHtml = `<div style="color:#888; margin-bottom:10px;">Current Sky: Calm gray slum haze.</div>`;
        if (weatherState.activeEvent) {
            const actDist = districts[weatherState.activeEvent.districtIndex];
            const actLeft = Math.max(0, Math.ceil((weatherState.activeEvent.endsAt - performance.now()) / 1000));
            if (weatherState.activeEvent.type === 'DENSITY') {
                activeHtml = `<div style="color:#ff7b7b; font-weight:bold; margin-bottom:10px;">ACTIVE ALERT: DENSITY FOG attacking ${actDist.name.toUpperCase()} (${actLeft}s left)!</div>`;
            } else {
                activeHtml = `<div style="color:#7cc4ff; font-weight:bold; margin-bottom:10px;">ACTIVE ALERT: Heavy Rain over ${actDist.name.toUpperCase()} (${actLeft}s left).</div>`;
            }
        }

        const forecastLine = weatherState.nextType === 'DENSITY'
            ? `<div style="color:#ffb74d; font-weight:bold;">Next district to be Engulfed: ${nextDist.name.toUpperCase()}</div>
               <div style="color:#aaa; font-size:0.8rem; margin-top:4px;">Event Type: DENSITY FOG (Uninhabitable — 90% of slum caves turn cold & aging!)</div>`
            : `<div style="color:#81d4fa; font-weight:bold;">Watch out for rain in ${nextDist.name.toUpperCase()}</div>
               <div style="color:#aaa; font-size:0.8rem; margin-top:4px;">Event Type: Simple Slum Rain</div>`;

        shoneBody.innerHTML = `
            <div style="font-size:0.75rem; color:#6ec6ff; margin-bottom:6px;">[SLUM METEOROLOGY FEED]</div>
            ${activeHtml}
            <div style="background:#161b20; border:1px solid #3c4d5c; padding:10px;">
                ${forecastLine}
                <div style="color:#888; font-size:0.78rem; margin-top:8px;">ETA: ${mins}:${remSecs}</div>
            </div>
        `;
    } else if (activeShoneTab === 'trades') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem; color:#999; margin-bottom:8px;">LOCAL TRADES (Live listings across the slums):</div>`;
        const list = document.createElement('div');
        list.className = 'exchange-list';

        if (localShoneTrades.length === 0) {
            list.innerHTML = `<div style="color:#666;">No active trades right now.</div>`;
        } else {
            localShoneTrades.forEach(tr => {
                const row = document.createElement('div');
                row.className = 'exchange-row';
                row.innerHTML = `
                    <span><strong>${tr.itemName}</strong> (${tr.slots}s)<br><span style="color:#888;">${tr.seller} • ${tr.districtName}</span></span>
                    <button class="action-mini-btn">BUY (${tr.price} Ɍ¥)</button>
                `;
                row.querySelector('button').onclick = () => {
                    if (player.rubleans < tr.price) {
                        showToast(`Need ${tr.price} Rubleans for this trade!`);
                        return;
                    }
                    if (addItemToBag(tr.itemKey)) {
                        player.rubleans -= tr.price;
                        AudioSystem.playSFX('money');
                        localShoneTrades = localShoneTrades.filter(x => x.id !== tr.id);
                        updateHUD();
                        renderShoneTab();
                        showToast(`Bought ${tr.itemName} via Shone Local Trades!`);
                    }
                };
                list.appendChild(row);
            });
        }

        const refreshBtn = document.createElement('button');
        refreshBtn.className = 'action-mini-btn';
        refreshBtn.style.marginTop = '8px';
        refreshBtn.textContent = 'REFRESH LISTINGS';
        refreshBtn.onclick = () => {
            refreshLocalShoneTrades();
            renderShoneTab();
        };

        shoneBody.appendChild(list);
        shoneBody.appendChild(refreshBtn);
    } else if (activeShoneTab === 'deals') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem; color:#999; margin-bottom:8px;">POST A DEAL (List an item from your bag for slum buyers):</div>`;

        if (playerShoneDeals.length > 0) {
            const activeBox = document.createElement('div');
            activeBox.style.cssText = 'margin-bottom:10px; padding:8px; background:#151d16; border:1px solid #48694c;';
            activeBox.innerHTML = `<div style="font-size:0.75rem; color:#80e27e; margin-bottom:4px;">YOUR ACTIVE LISTINGS:</div>`;
            playerShoneDeals.forEach(d => {
                const line = document.createElement('div');
                line.style.cssText = 'display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; margin-top:4px;';
                line.innerHTML = `<span>${d.item.name} — <strong>${d.askPrice} Ɍ¥</strong></span><button class="action-mini-btn">CANCEL</button>`;
                line.querySelector('button').onclick = () => {
                    if (getUsedSlots() + d.item.slots > MAX_SLOTS) {
                        showToast("Not enough bag slots to take listing down!");
                        return;
                    }
                    inventory.push(d.item);
                    playerShoneDeals = playerShoneDeals.filter(x => x.id !== d.id);
                    updateHUD();
                    renderShoneTab();
                };
                activeBox.appendChild(line);
            });
            shoneBody.appendChild(activeBox);
        }

        const list = document.createElement('div');
        list.className = 'exchange-list';
        const sellable = inventory.filter(i => i.category !== 'phone');
        if (sellable.length === 0) {
            list.innerHTML = `<div style="color:#666;">No other items in bag to list.</div>`;
        } else {
            sellable.forEach(item => {
                const askPrice = Math.round(item.value * 1.35);
                const row = document.createElement('div');
                row.className = 'exchange-row';
                row.innerHTML = `
                    <span>${item.name} (Est. ${item.value} Ɍ¥)</span>
                    <button class="action-mini-btn">POST FOR ${askPrice} Ɍ¥</button>
                `;
                row.querySelector('button').onclick = () => {
                    playerShoneDeals.push({
                        id: uidCounter++,
                        item: { ...item },
                        askPrice,
                        expiresAt: performance.now() + 18000 + Math.random() * 20000
                    });
                    inventory = inventory.filter(i => i.uid !== item.uid);
                    if (player.equippedId === item.uid) player.equippedId = null;
                    updateHUD();
                    renderShoneTab();
                    showToast(`Posted ${item.name} on Shone Deals for ${askPrice} Ɍ¥!`);
                };
                list.appendChild(row);
            });
        }
        shoneBody.appendChild(list);
    }
}

document.querySelectorAll('.shone-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        activeShoneTab = btn.dataset.tab;
        renderShoneTab();
    });
});

document.getElementById('btn-open-shone').addEventListener('click', openShonePhone);
document.getElementById('close-shone-btn').addEventListener('click', () => {
    shoneModal.style.display = 'none';
});

// =========================================================================
// 9. NPC DIALOGUE, BROKER FURNITURE PLACEMENT, SHOPS, CRATE & BOARD
// =========================================================================
const talkModal = document.getElementById('talk-modal');
const talkNpcName = document.getElementById('talk-npc-name');
const talkDialogue = document.getElementById('talk-dialogue');
const exchangeSection = document.getElementById('exchange-section');
const exchangeSubtitle = document.getElementById('exchange-subtitle');
const exchangeList = document.getElementById('exchange-list');

let activeBrokerNPC = null;

function openCrateStorage(crateProp) {
    activeCrateProp = crateProp;
    activeBrokerNPC = null;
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

function triggerBrokerFurniturePlacement(brokerNpc, soldItem) {
    if (soldItem.category !== 'prop') return;
    if (Math.random() >= 0.45) return; // 45% chance

    const b = brokerNpc.caveBounds;
    if (!b) return;
    const candidates = [];
    for (let y = b.minY; y <= b.maxY; y++) {
        for (let x = b.minX; x <= b.maxX; x++) {
            const occupied = placedProps.some(p => p.tx === x && p.ty === y);
            const npcStanding = Math.floor(brokerNpc.x / TILE_SIZE) === x && Math.floor(brokerNpc.y / TILE_SIZE) === y;
            const playerStanding = Math.floor(player.x / TILE_SIZE) === x && Math.floor(player.y / TILE_SIZE) === y;
            if (!occupied && !npcStanding && !playerStanding) {
                candidates.push({ x, y });
            }
        }
    }
    if (candidates.length === 0) return;

    const spot = candidates[Math.floor(Math.random() * candidates.length)];
    brokerNpc.placeTask = {
        tx: spot.x,
        ty: spot.y,
        targetX: (spot.x + 0.5) * TILE_SIZE,
        targetY: (spot.y + 0.5) * TILE_SIZE,
        propTemplate: soldItem
    };
    showToast(`${brokerNpc.name} liked that ${soldItem.name} and went to set it up in their cave!`);
}

function openNPCDialogue(npc) {
    activeCrateProp = null;
    activeBrokerNPC = npc.npcType === 'broker' ? npc : null;
    talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') {
        const line = BROKER_DIALOGUES[Math.floor(Math.random() * 3)];
        talkDialogue.textContent = `"${line}"`;
        exchangeSection.style.display = 'block';
        exchangeSubtitle.textContent = 'EXCHANGE COUNTER (Sell goods or grab rare discounted broker finds):';
        renderExchangeList(npc);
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
        exchangeSubtitle.textContent = 'UNIVERSHOP (Original Shone 1200 Ɍ¥, decor, lamps, candles, gear & ammo):';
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

function renderExchangeList(brokerNpc) {
    exchangeList.innerHTML = '';

    // Rare Broker Cheap Offers (up to 3 random discounted items)
    if (brokerNpc && brokerNpc.rareOffers && brokerNpc.rareOffers.length > 0) {
        const rareHeader = document.createElement('div');
        rareHeader.style.cssText = 'color:#80e27e; font-size:0.75rem; margin-bottom:2px;';
        rareHeader.textContent = 'RARE BROKER BARGAINS (Discounted stock):';
        exchangeList.appendChild(rareHeader);

        brokerNpc.rareOffers.forEach((offer, idx) => {
            const row = document.createElement('div');
            row.className = 'exchange-row';
            row.innerHTML = `
                <span><strong>${offer.name}</strong> (${offer.slots}s)</span>
                <button class="action-mini-btn">BUY (${offer.cheapPrice} Ɍ¥)</button>
            `;
            row.querySelector('button').onclick = () => {
                if (player.rubleans < offer.cheapPrice) {
                    showToast(`Need ${offer.cheapPrice} Rubleans!`);
                    return;
                }
                if (addItemToBag(offer.key)) {
                    player.rubleans -= offer.cheapPrice;
                    AudioSystem.playSFX('money');
                    brokerNpc.rareOffers.splice(idx, 1);
                    updateHUD();
                    renderExchangeList(brokerNpc);
                    showToast(`Bought bargain ${offer.name} for ${offer.cheapPrice} Ɍ¥!`);
                }
            };
            exchangeList.appendChild(row);
        });
    }

    const sellHeader = document.createElement('div');
    sellHeader.style.cssText = 'color:#ffd54f; font-size:0.75rem; margin-top:4px;';
    sellHeader.textContent = 'SELL YOUR ITEMS:';
    exchangeList.appendChild(sellHeader);

    if (inventory.length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.style.cssText = 'color:#666; font-size:0.8rem;';
        emptyMsg.textContent = 'Your bag is empty. Dig trash piles or mine slum walls first!';
        exchangeList.appendChild(emptyMsg);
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
            if (brokerNpc) triggerBrokerFurniturePlacement(brokerNpc, item);
            renderExchangeList(brokerNpc);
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
    activeBrokerNPC = null;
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
    activeBrokerNPC = null;
    talkModal.style.display = 'none';
});

// =========================================================================
// 10. INPUT HANDLING, NPC WANDERING, BIRDS, WEATHER & RAYCAST RENDERER
// =========================================================================
const keys = {};
let joyVec = { x: 0, y: 0 };

function isAnyModalOpen() {
    return invModal.style.display === 'flex' ||
        talkModal.style.display === 'flex' ||
        craftModal.style.display === 'flex' ||
        shoneModal.style.display === 'flex';
}

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (!gameActive) return;
    const k = e.key.toLowerCase();
    if (k === 'i') {
        invModal.style.display === 'flex' ? closeInventory() : openInventory();
    } else if (k === 'c') {
        craftModal.style.display === 'flex' ? (craftModal.style.display = 'none') : openCraftingModal();
    } else if (k === 'p') {
        shoneModal.style.display === 'flex' ? (shoneModal.style.display = 'none') : openShonePhone();
    } else if (k === 'e') {
        if (talkModal.style.display === 'flex') {
            activeCrateProp = null;
            activeBrokerNPC = null;
            talkModal.style.display = 'none';
        } else if (!isAnyModalOpen()) {
            interactNearby();
        }
    } else if (e.key === ' ' && !isAnyModalOpen()) {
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
    if (!gameActive || selectedUIMode !== 'PC UI' || isAnyModalOpen()) return;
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
        // Broker walking over to place sold furniture in their cave (45% trigger)
        if (npc.placeTask) {
            const dx = npc.placeTask.targetX - npc.x;
            const dy = npc.placeTask.targetY - npc.y;
            const dist = Math.hypot(dx, dy);
            npc.angle = Math.atan2(dy, dx);
            if (dist > 6) {
                npc.x += Math.cos(npc.angle) * 1.45;
                npc.y += Math.sin(npc.angle) * 1.45;
            } else {
                const tpl = npc.placeTask.propTemplate;
                placedProps.push({
                    id: uidCounter++,
                    tx: npc.placeTask.tx,
                    ty: npc.placeTask.ty,
                    key: tpl.key,
                    name: tpl.name,
                    slots: tpl.slots,
                    solidBlock: !!tpl.solidBlock,
                    isStorage: false,
                    lightRadius: tpl.lightRadius || 0,
                    lightStyle: tpl.lightStyle || null,
                    storedItems: [],
                    brokerOwned: true
                });
                npc.placeTask = null;
            }
            return;
        }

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

        const allowedTile = npc.npcType === 'wanderer' ? (targetTile === 0) : (targetTile === 5 || targetTile === 8);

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
                sx = -margin; sy = Math.random() * screenH;
                ex = screenW + margin; ey = Math.random() * screenH;
            } else if (side === 1) {
                sx = screenW + margin; sy = Math.random() * screenH;
                ex = -margin; ey = Math.random() * screenH;
            } else if (side === 2) {
                sx = Math.random() * screenW; sy = -margin;
                ex = Math.random() * screenW; ey = screenH + margin;
            } else {
                sx = Math.random() * screenW; sy = screenH + margin;
                ex = Math.random() * screenW; ey = -margin;
            }

            const flyAngle = Math.atan// =========================================================================
// 0. BIRTHDAY FORM (LOCKED ONCE SUBMITTED) & REAL-TIME AGE CHECKER
// =========================================================================
const BDAY_LOCK_KEY = 'capitalismis_locked_bday_v1';
let userBirthMonth = 12;
let userBirthDay = 27;
let kienBaseAge = 15;
let birthdayCelebratedThisSession = false;

function initBirthdayForm() {
    const birthFormLayer = document.getElementById('birth-form-layer');
    const bdayMonthSelect = document.getElementById('bday-month');
    const bdayDaySelect = document.getElementById('bday-day');
    const submitBdayBtn = document.getElementById('submit-bday-btn');

    if (!birthFormLayer || !bdayMonthSelect || !bdayDaySelect || !submitBdayBtn) return;

    // Populate days 1..31 cleanly
    bdayDaySelect.replaceChildren();
    for (let d = 1; d <= 31; d += 1) {
        const opt = document.createElement('option');
        opt.value = String(d);
        opt.textContent = String(d);
        if (d === 27) opt.selected = true;
        bdayDaySelect.appendChild(opt);
    }

    // Inject permanent red underlined warning if not already present
    const formSub = birthFormLayer.querySelector('.form-sub');
    if (formSub && !document.getElementById('bday-lock-warning')) {
        const warn = document.createElement('div');
        warn.id = 'bday-lock-warning';
        warn.style.cssText = 'color:#ff4d4d; font-weight:bold; text-decoration:underline; margin-top:8px; letter-spacing:0.5px;';
        warn.textContent = 'THIS CANNOT BE CHANGED.';
        formSub.appendChild(warn);
    }

    // Check if birthday was already locked permanently
    const lockedRaw = localStorage.getItem(BDAY_LOCK_KEY);
    if (lockedRaw) {
        try {
            const parsed = JSON.parse(lockedRaw);
            userBirthMonth = parseInt(parsed.month, 10) || 12;
            userBirthDay = parseInt(parsed.day, 10) || 27;
            birthFormLayer.style.display = 'none';
            checkKienAge();
            startCutscene();
            return;
        } catch (e) {
            localStorage.removeItem(BDAY_LOCK_KEY);
        }
    }

    submitBdayBtn.addEventListener('click', () => {
        userBirthMonth = parseInt(bdayMonthSelect.value, 10) || 12;
        userBirthDay = parseInt(bdayDaySelect.value, 10) || 27;
        localStorage.setItem(BDAY_LOCK_KEY, JSON.stringify({
            month: userBirthMonth,
            day: userBirthDay
        }));
        birthFormLayer.style.display = 'none';
        checkKienAge();
        startCutscene();
    });
}

function checkKienAge() {
    const now = new Date();
    const isTodayBirthday = (now.getMonth() + 1 === userBirthMonth) && (now.getDate() === userBirthDay);
    const currentAge = isTodayBirthday ? kienBaseAge + 1 : kienBaseAge;

    const ageEl = document.getElementById('hud-age');
    const badgeEl = document.getElementById('hud-bday-badge');
    if (ageEl) ageEl.textContent = String(currentAge);
    if (badgeEl) badgeEl.textContent = isTodayBirthday ? '[BIRTHDAY! +1 AGE]' : '';

    if (isTodayBirthday && !birthdayCelebratedThisSession && gameActive) {
        birthdayCelebratedThisSession = true;
        showToast(`HAPPY BIRTHDAY! Today matches your locked birthday—Kien aged up to ${currentAge}!`);
    }
}

setInterval(checkKienAge, 15000);

// =========================================================================
// 1. SOUNDS FOLDER AUDIO SYSTEM (Auto-detects .mp3, .wav, .ogg, .flac, .m4a)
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
        let extIndex = 0;

        const tryNextFormat = () => {
            if (extIndex >= extensions.length) return;
            const ext = extensions[extIndex++];
            aud.src = `SOUNDS/${baseName}.${ext}`;
        };

        aud.addEventListener('error', tryNextFormat);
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
            if (k !== key && k !== 'walking' && aud) aud.pause();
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

    syncEnvironment(insideWarmCave) {
        const desired = insideWarmCave ? 'inside' : 'outside';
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
    if (btnContinue) btnContinue.style.display = saved ? 'block' : 'none';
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
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3000);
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
// 3. WORLD, DISTRICTS, AGING CAVES & WEATHER / DENSITY EVENTS
// =========================================================================
const worldCanvas = document.getElementById('world-canvas');
const wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44;
const MAP_SIZE = 64;

// Tile types:
// 0 = OUTSIDE Street
// 1 = Diggable Slum Wall
// 2 = Resource Vein Wall
// 3 = Barebones Bed (Functional - Save/Sleep)
// 4 = Trash Pile
// 5 = SLUM CAVE Floor (Warm)
// 6 = COMMUNICATION BOARD (50,000 Rubleans Goal)
// 7 = Sleeping Bag (Functional - Save/Sleep)
// 8 = AGING CAVE Floor (Cold, abandoned, weird)
// 9 = Broken Dusty Bed (Unfunctional - too old to sleep in)
let worldGrid = [];
let wallHP = {};
let placedProps = [];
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

// Weather & 5-Minute Density Fog Event State
let weatherState = {
    countdownSec: 300, // 5 minutes until next event
    activeType: 'CLEAR', // 'CLEAR' | 'DENSITY' | 'RAIN'
    activeRemainingSec: 0,
    targetDistrictIndex: 0,
    nextForecastType: 'DENSITY',
    nextForecastDistrictIndex: 1,
    convertedAgingTiles: []
};
let lastWeatherTickMs = 0;
let localTrades = [];
let playerDeals = [];
let activeShoneTab = 'weather';

function rollNextForecast() {
    weatherState.nextForecastType = Math.random() < 0.65 ? 'DENSITY' : 'RAIN';
    weatherState.nextForecastDistrictIndex = Math.floor(Math.random() * districts.length);
}

function triggerWeatherEvent() {
    weatherState.activeType = weatherState.nextForecastType;
    weatherState.targetDistrictIndex = weatherState.nextForecastDistrictIndex;
    weatherState.activeRemainingSec = 60; // Lasts 1 minute
    const targetDist = districts[weatherState.targetDistrictIndex] || districts[0];

    if (weatherState.activeType === 'DENSITY') {
        weatherState.convertedAgingTiles = [];
        for (let y = 3; y < MAP_SIZE - 3; y++) {
            for (let x = 3; x < MAP_SIZE - 3; x++) {
                // Keep Kien's immediate 5x5 starting home safe; convert 90% of other warm slum caves to Aging Caves during Density!
                const inStarterHome = (x >= 6 && x <= 10 && y >= 6 && y <= 10);
                if (!inStarterHome && worldGrid[y][x] === 5 && Math.random() < 0.90) {
                    worldGrid[y][x] = 8;
                    weatherState.convertedAgingTiles.push({ x, y });
                }
            }
        }
        showToast(`DENSITY ALERT: ${targetDist.name.toUpperCase()} is engulfed for 60s! 90% of slum caves turned cold & aging!`);
    } else {
        showToast(`WEATHER ALERT: Acidic Slum Rain pouring in ${targetDist.name.toUpperCase()} for 60s!`);
    }
    rollNextForecast();
}

function endWeatherEvent() {
    if (weatherState.activeType === 'DENSITY' && weatherState.convertedAgingTiles.length > 0) {
        weatherState.convertedAgingTiles.forEach(pos => {
            if (worldGrid[pos.y] && worldGrid[pos.y][pos.x] === 8) {
                worldGrid[pos.y][pos.x] = 5;
            }
        });
        weatherState.convertedAgingTiles = [];
        showToast("Density Fog subsided. Slum caves warmed back up.");
    } else if (weatherState.activeType === 'RAIN') {
        showToast("The rain has stopped.");
    }
    weatherState.activeType = 'CLEAR';
    weatherState.activeRemainingSec = 0;
    weatherState.countdownSec = 300;
}

function updateWeatherAndDeals(now) {
    if (!lastWeatherTickMs) lastWeatherTickMs = now;
    if (now - lastWeatherTickMs >= 1000) {
        const elapsedSec = Math.floor((now - lastWeatherTickMs) / 1000);
        lastWeatherTickMs += elapsedSec * 1000;

        if (weatherState.activeType === 'CLEAR') {
            weatherState.countdownSec -= elapsedSec;
            if (weatherState.countdownSec <= 0) {
                triggerWeatherEvent();
            }
        } else {
            weatherState.activeRemainingSec -= elapsedSec;
            if (weatherState.activeRemainingSec <= 0) {
                endWeatherEvent();
            }
        }

        // Random chance for NPC buyers on the Shone network to buy player's listed deals
        if (playerDeals.length > 0 && Math.random() < 0.08) {
            const dealIdx = Math.floor(Math.random() * playerDeals.length);
            const bought = playerDeals.splice(dealIdx, 1)[0];
            player.rubleans += bought.price;
            AudioSystem.playSFX('money');
            showToast(`SHONE DEAL SOLD: "${bought.item.name}" bought for +${bought.price} Ɍ¥!`);
        }
    }

    // Apply Density Fog damage if player is outside in the engulfed district (or inside an Aging Cave during Density)
    const distIdx = getDistrictIndexAt(player.x, player.y);
    const tile = getTileUnderPlayer();
    const inWarmSafeCave = (tile === 5 || tile === 3 || tile === 7);

    if (weatherState.activeType === 'DENSITY' && distIdx === weatherState.targetDistrictIndex && !inWarmSafeCave) {
        player.health = Math.max(0, player.health - 0.14); // Lethal over ~12 seconds if exposed
        if (player.health <= 0) {
            handlePlayerDeath("Suffocated inside the Density Fog.");
        }
    }
}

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

function getDistrictIndexAt(px, py) {
    const qx = px >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    const qy = py >= (MAP_SIZE / 2) * TILE_SIZE ? 1 : 0;
    const idx = districts.findIndex(d => d.qx === qx && d.qy === qy);
    return idx >= 0 ? idx : 0;
}

function getDistrictAt(px, py) {
    return districts[getDistrictIndexAt(px, py)] || districts[0];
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

    // Shone Slum Phones (Original vs Crafted Knockoff)
    { key: 'shone_original', name: 'Shone (Original)', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Genuine pre-fall Slum Phone. Opens Weather, Local Trades & Deals.' },
    { key: 'shone_crafted', name: 'Jury-Rigged Shone', slots: 2, category: 'phone', value: 200, desc: 'Combined Circuit Board + 5L Bottle. Fully functional Shone phone (worth 200 Ɍ¥).' },

    // Scavenge-Only Furniture Props
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Heavy welded-sheet table (Scavenge only). Hold & click to place.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Salvaged metal folding chair (Scavenge only). Hold & click to place.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed woven floor rug (Scavenge only). Makes a cave feel cozy.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Reinforced crate (Scavenge only). Place down & press [E] to stash up to 12 items.' },

    // UniverShop-Exclusive Small Decorative Props
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Brass oil lamp (UniverShop). Casts a steady warm amber glow in caves.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Stubby tallow candle (UniverShop). Casts a soft flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy gray-green weed in a tin can (UniverShop). A rare touch of life.' },

    // Liquids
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
    "Watch out for Aging Caves—cold, dusty, broken beds, and zero warmth. Great for looting abandoned furniture though.",
    "Save up 50,000 Rubleans and hit a Communication Board. That's the only ticket out of these slums.",
    "Get yourself a Shone phone. Its Weather App warns you before Density Fog engulfs an entire district.",
    "Always sleep in a functional bed to save. If you starve or dehydrate out here, you wake back at your last bed minus 100 Rubleans.",
    "UniverShops sell genuine Shone phones for 1200 Ɍ¥—or you can craft a knockoff from an Old Circuit Board and a 5L Bottle."
];

const BROKER_DIALOGUES = [
    "Got scrap, furniture, or pre-fall tech? Put it on the scale. Sometimes I even keep good pieces for my own cave.",
    "Fog's shifting between districts today. Trade fast before the next Density wave.",
    "I've got a few discounted items on the back shelf today if you're looking to buy cheap."
];

const GUNSMITH_DIALOGUES = [
    "Scrap pistols to pre-fall automatic rifles. Bring Rubleans and matching ammo.",
    "Down here, a jam costs your life. Buy factory Solid ammo if you can afford it.",
    "Four guns on the rack, four ammo types in the crate. Pick your iron."
];

const UNIVERSHOP_DIALOGUES = [
    "Genuine Shone phones, oil lamps, candles, potted slum weeds, rations, and ammo—if it keeps you alive, I stock it.",
    "A real Shone costs 1200 Ɍ¥, and brokers buy 'em back for 950. Beats those 200-ruble DIY bottle knockoffs.",
    "UniverShop rules: pay in Rubleans, pack your 5L bottle, and check your forecast before crossing districts."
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

function carveCaveRoom(cx, cy, halfW, halfH, doorDir, floorTile = 5) {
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
}

function refreshLocalTrades() {
    const tradePool = [
        { itemKey: 'water', price: 11 },
        { itemKey: 'tea', price: 21 },
        { itemKey: 'ration', price: 16 },
        { itemKey: 'tincan', price: 28 },
        { itemKey: 'bottle5l', price: 35 },
        { itemKey: 'pickaxe', price: 65 },
        { itemKey: 'circuit', price: 115 },
        { itemKey: 'ammo_scrap_pistol', price: 19 },
        { itemKey: 'ammo_solid_pistol', price: 36 },
        { itemKey: 'oil_lamp', price: 52 }
    ];
    localTrades = [];
    for (let i = 0; i < 4; i++) {
        const pick = tradePool[Math.floor(Math.random() * tradePool.length)];
        const tpl = ITEM_TEMPLATES.find(t => t.key === pick.itemKey);
        const seller = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const dist = districts[Math.floor(Math.random() * districts.length)];
        localTrades.push({
            id: uidCounter++,
            seller,
            districtName: dist ? dist.name : 'Slums',
            itemKey: tpl.key,
            itemName: tpl.name,
            slots: tpl.slots,
            price: pick.price
        });
    }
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

    weatherState = {
        countdownSec: 300,
        activeType: 'CLEAR',
        activeRemainingSec: 0,
        targetDistrictIndex: 0,
        nextForecastType: 'DENSITY',
        nextForecastDistrictIndex: 1,
        convertedAgingTiles: []
    };
    rollNextForecast();
    refreshLocalTrades();
    playerDeals = [];

    // 1. Kien's starting warm Slum Cave at (8, 8) with 1-tile doorway
    const startX = 8, startY = 8;
    carveCaveRoom(startX, startY, 2, 2, 'right', 5);
    worldGrid[startY - 1][startX - 1] = 3; // Functional Barebones Bed

    player.x = (startX + 0.5) * TILE_SIZE;
    player.y = (startY + 0.5) * TILE_SIZE;
    player.angle = 0;
    player.rubleans = 0;
    player.health = 100;
    player.hunger = 100;
    player.thirst = 100;
    player.equippedId = null;
    currentDistrictKey = '';

    // 2. Carve narrow OUTSIDE Streets across all 4 Districts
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

    worldGrid[startY + 1][12] = 4;

    // Communication Boards (tile 6)
    worldGrid[7][15] = 6;
    worldGrid[21][41] = 6;
    worldGrid[35][15] = 6;
    worldGrid[49][41] = 6;

    // 3. Carve Active Shop/Broker Caves & Abandoned Aging Caves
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

    const agingCaves = [
        { cx: 18, cy: 11, hw: 2, hh: 1, door: 'up' },
        { cx: 31, cy: 19, hw: 2, hh: 1, door: 'down' },
        { cx: 44, cy: 25, hw: 2, hh: 1, door: 'up' },
        { cx: 18, cy: 33, hw: 2, hh: 1, door: 'down' },
        { cx: 31, cy: 39, hw: 2, hh: 1, door: 'up' },
        { cx: 44, cy: 39, hw: 2, hh: 1, door: 'up' }
    ];

    // Generate Abandoned Aging Caves with unfunctional dusty beds & free-to-take props!
    agingCaves.forEach(ac => {
        carveCaveRoom(ac.cx, ac.cy, ac.hw, ac.hh, ac.door, 8);
        // Unfunctional dusty bed (tile 9)
        worldGrid[ac.cy - ac.hh][ac.cx - ac.hw] = 9;

        // Spawn 1-2 abandoned props inside ready for the taking
        const abandonedPool = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];
        const propKey1 = abandonedPool[Math.floor(Math.random() * abandonedPool.length)];
        const tpl1 = ITEM_TEMPLATES.find(t => t.key === propKey1);
        placedProps.push({
            id: uidCounter++,
            tx: ac.cx + 1,
            ty: ac.cy,
            key: tpl1.key,
            name: tpl1.name,
            slots: tpl1.slots,
            solidBlock: !!tpl1.solidBlock,
            isStorage: !!tpl1.isStorage,
            storedItems: []
        });

        if (Math.random() < 0.6) {
            const propKey2 = Math.random() < 0.5 ? 'slum_chair' : 'worn_rug';
            const tpl2 = ITEM_TEMPLATES.find(t => t.key === propKey2);
            placedProps.push({
                id: uidCounter++,
                tx: ac.cx,
                ty: ac.cy + 1,
                key: tpl2.key,
                name: tpl2.name,
                slots: tpl2.slots,
                solidBlock: false,
                isStorage: false,
                storedItems: []
            });
        }
    });

    presetCaves.forEach((cave, idx) => {
        carveCaveRoom(cave.cx, cave.cy, cave.hw, cave.hh, cave.door, 5);
        const npcName = `${NPC_FIRST_NAMES[Math.floor(Math.random() * NPC_FIRST_NAMES.length)]} ${NPC_LAST_NAMES[Math.floor(Math.random() * NPC_LAST_NAMES.length)]}`;
        const homeX = (cave.cx + 0.5) * TILE_SIZE;
        const homeY = (cave.cy + 0.5) * TILE_SIZE;
        if (cave.type === 'broker') {
            // Rare occasion: broker offers up to 3 discounted items
            const rareOffers = [];
            if (Math.random() < 0.45) {
                const cheapPool = ['water', 'ration', 'tincan', 'bottle5l', 'pickaxe', 'ammo_scrap_pistol', 'circuit'];
                const count = 1 + Math.floor(Math.random() * 3);
                for (let r = 0; r < count; r++) {
                    const k = cheapPool[Math.floor(Math.random() * cheapPool.length)];
                    const tpl = ITEM_TEMPLATES.find(t => t.key === k);
                    rareOffers.push({
                        key: tpl.key,
                        name: tpl.name,
                        slots: tpl.slots,
                        price: Math.max(5, Math.floor((tpl.shopPrice || tpl.value) * 0.7))
                    });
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

    // 4. Scatter Trash Piles & Street Wanderers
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

    // 5. Seed Resource Veins
    for (let y = 3; y < MAP_SIZE - 3; y++) {
        for (let x = 3; x < MAP_SIZE - 3; x++) {
            if (worldGrid[y][x] === 1 && Math.random() < 0.14) {
                worldGrid[y][x] = 2;
            }
        }
    }

    inventory = [];
    selectedItemUid = null;
    saveGameProgress(); // Initial spawn checkpoint at Kien's starting bed
    checkKienAge();
    updateHUD();
}

// =========================================================================
// 4. SAVE, LOAD & DEATH / RESPAWN AT LAST BED (-100 Ɍ¥ OR MOST VALUABLE ITEM)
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
        player.health = 100;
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

function handlePlayerDeath(causeText) {
    // Close any open modals
    invModal.style.display = 'none';
    talkModal.style.display = 'none';
    craftModal.style.display = 'none';
    shoneModal.style.display = 'none';

    let checkpointX = (8 + 0.5) * TILE_SIZE;
    let checkpointY = (8 + 0.5) * TILE_SIZE;
    let savedInv = [...inventory];
    let savedCash = player.rubleans;

    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            checkpointX = parsed.player.x;
            checkpointY = parsed.player.y;
            savedInv = parsed.inventory || [...inventory];
            savedCash = parsed.player.rubleans ?? player.rubleans;
        } catch (e) {}
    }

    let penaltyMsg = '';
    if (savedCash >= 100) {
        savedCash -= 100;
        penaltyMsg = 'Lost 100 Rubleans.';
    } else if (savedInv.length > 0) {
        // Confiscate the single most valuable item in inventory
        let maxIdx = 0;
        for (let i = 1; i < savedInv.length; i++) {
            if ((savedInv[i].value || 0) > (savedInv[maxIdx].value || 0)) {
                maxIdx = i;
            }
        }
        const lostItem = savedInv.splice(maxIdx, 1)[0];
        penaltyMsg = `Couldn't pay 100 Ɍ¥—lost "${lostItem.name}"!`;
    } else {
        savedCash = 0;
        penaltyMsg = 'Nothing left to take.';
    }

    player.x = checkpointX;
    player.y = checkpointY;
    player.rubleans = savedCash;
    player.health = 100;
    player.hunger = 65;
    player.thirst = 65;
    inventory = savedInv;
    if (!inventory.some(i => i.uid === player.equippedId)) {
        player.equippedId = null;
    }

    saveGameProgress();
    updateHUD();
    showToast(`YOU DIED (${causeText}) Woke at last bed. ${penaltyMsg}`);
}

function getTileUnderPlayer() {
    const tx = Math.floor(player.x / TILE_SIZE);
    const ty = Math.floor(player.y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) return 0;
    return worldGrid[ty][tx];
}

function isPlayerInsideWarmCave() {
    const t = getTileUnderPlayer();
    return t === 5 || t === 3 || t === 7;
}

function isPlayerInsideAgingCave() {
    const t = getTileUnderPlayer();
    return t === 8 || t === 9;
}

function updateHUD() {
    const insideWarm = isPlayerInsideWarmCave();
    const insideAging = isPlayerInsideAgingCave();
    AudioSystem.syncEnvironment(insideWarm);

    const distIdx = getDistrictIndexAt(player.x, player.y);
    const dist = districts[distIdx] || districts[0];
    if (dist.name !== currentDistrictKey) {
        currentDistrictKey = dist.name;
        if (gameActive) {
            showToast(`Entered District: ${dist.name.toUpperCase()}`);
        }
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}`;

    const zoneEl = document.getElementById('hud-zone');
    if (insideWarm) {
        zoneEl.textContent = 'INDOOR: SLUM CAVE (WARM)';
        zoneEl.className = 'hud-zone zone-cave';
    } else if (insideAging) {
        zoneEl.textContent = 'INDOOR: AGING CAVE (COLD / WEIRD)';
        zoneEl.className = 'hud-zone zone-aging';
    } else {
        zoneEl.textContent = 'OUTSIDE: FOGGY STREET';
        zoneEl.className = 'hud-zone zone-street';
    }

    const alertEl = document.getElementById('hud-weather-alert');
    if (weatherState.activeType === 'DENSITY') {
        const tDist = districts[weatherState.targetDistrictIndex] || districts[0];
        alertEl.style.display = 'block';
        alertEl.textContent = `DENSITY FOG: ${tDist.name.toUpperCase()} (${weatherState.activeRemainingSec}s)`;
    } else if (weatherState.activeType === 'RAIN') {
        const tDist = districts[weatherState.targetDistrictIndex] || districts[0];
        alertEl.style.display = 'block';
        alertEl.textContent = `SLUM RAIN: ${tDist.name.toUpperCase()} (${weatherState.activeRemainingSec}s)`;
    } else {
        alertEl.style.display = 'none';
    }

    // Show Shone phone button only when Kien owns a Shone
    const shoneBtn = document.getElementById('btn-open-shone');
    if (shoneBtn) {
        shoneBtn.style.display = hasShonePhone() ? 'inline-block' : 'none';
    }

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
    } else if (eq && eq.category === 'phone') {
        openShonePhone();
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
        showToast("Space occupied! (Small decor can sit on a Scrap Table or Worn Rug)");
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
    showToast(`Placed ${propItem.name}! Press [E] near it to interact or pick back up.`);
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
