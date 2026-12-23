// 0. BIRTHDAY FORM & AGE CHECKER
const birthFormLayer = document.getElementById('birth-form-layer'), bdayMonthSelect = document.getElementById('bday-month');
const bdayDaySelect = document.getElementById('bday-day'), submitBdayBtn = document.getElementById('submit-bday-btn');
const BDAY_LOCK_KEY = 'capitalismis_locked_bday_v1';
let userBirthMonth = 12, userBirthDay = 27, kienBaseAge = 15, birthdayCelebratedThisSession = false;

function loadLockedBirthday() {
    try { const p = JSON.parse(localStorage.getItem(BDAY_LOCK_KEY)); if (p && p.month && p.day) { userBirthMonth = +p.month; userBirthDay = +p.day; return true; } } catch (e) {}
    return false;
}
function checkKienAge() {
    const now = new Date(), isBday = (now.getMonth() + 1 === userBirthMonth) && (now.getDate() === userBirthDay);
    const age = isBday ? kienBaseAge + 1 : kienBaseAge;
    document.getElementById('hud-age').textContent = age;
    document.getElementById('hud-bday-badge').textContent = isBday ? '[BIRTHDAY! +1 AGE]' : '';
    if (isBday && !birthdayCelebratedThisSession && typeof gameActive !== 'undefined' && gameActive) { birthdayCelebratedThisSession = true; showToast(`HAPPY BIRTHDAY! Kien aged up to ${age}!`); }
}
setInterval(checkKienAge, 15000);
submitBdayBtn.addEventListener('click', e => {
    e.preventDefault(); userBirthMonth = +bdayMonthSelect.value || 12; userBirthDay = +bdayDaySelect.value || 27;
    try { localStorage.setItem(BDAY_LOCK_KEY, JSON.stringify({ month: userBirthMonth, day: userBirthDay })); } catch (err) {}
    bdayMonthSelect.disabled = true; bdayDaySelect.disabled = true; birthFormLayer.style.display = 'none'; checkKienAge(); startCutscene();
});

// 1. MULTI-FORMAT AUDIO SYSTEM
const AudioSystem = {
    tracks: {}, sfx: {}, currentEnv: null, walkingActive: false,
    makeAudio(n, l) { const ex = ['mp3','wav','ogg','flac','m4a'], a = new Audio(); a.loop = l; let i = 0; const nx = () => { if (i < ex.length) a.src = `SOUNDS/${n}.${ex[i++]}`; }; a.addEventListener('error', nx); nx(); return a; },
    init() {
        [['intro','INTRO',0],['menu','MAINMENU',1],['outside','OUTSIDE',1],['inside','INSIDE',1],['aging','AGINGAMBIENCE',1],['walking','WALKING',1]].forEach(([k,n,l]) => this.tracks[k] = this.makeAudio(n, !!l));
        [['digging','DIGGING'],['digTrash','DIGGINGTRASHPILE'],['money','MONEY'],['sleep','SLEEP'],['rare','RARE']].forEach(([k,n]) => this.sfx[k] = this.makeAudio(n, false));
    },
    playTrack(k) { Object.entries(this.tracks).forEach(([id, a]) => { if (id !== k && id !== 'walking' && a) a.pause(); }); const t = this.tracks[k]; if (t && t.src) { if (k === 'intro' || k === 'menu') t.currentTime = 0; t.play().catch(() => {}); } },
    playSFX(k) { const s = this.sfx[k]; if (s && s.src) { s.currentTime = 0; s.play().catch(() => {}); } },
    setWalking(m) { const w = this.tracks.walking; if (!w || !w.src) return; if (m && !this.walkingActive) { this.walkingActive = true; w.play().catch(() => {}); } else if (!m && this.walkingActive) { this.walkingActive = false; w.pause(); } },
    syncZone(z) { const e = z === 'warm_cave' ? 'inside' : (z === 'aging_cave' ? 'aging' : 'outside'); if (this.currentEnv !== e) { this.currentEnv = e; this.playTrack(e); } },
    stopAll() { this.currentEnv = null; this.walkingActive = false; Object.values(this.tracks).forEach(a => a && a.pause()); }
};
AudioSystem.init();

// 2. CUTSCENE & MAIN MENU
const cutsceneLayer = document.getElementById('cutscene-layer'), menuLayer = document.getElementById('menu-layer'), gameLayer = document.getElementById('game-layer');
const visualFrame = document.getElementById('visual-frame'), sceneCanvas = document.getElementById('scene-canvas'), sCtx = sceneCanvas.getContext('2d');
const captionBox = document.getElementById('caption-box'), toast = document.getElementById('status-toast');
const btnOffline = document.getElementById('btn-offline'), btnContinue = document.getElementById('btn-continue');
const btnMobileUI = document.getElementById('ui-mobile'), btnPcUI = document.getElementById('ui-pc');
let selectedUIMode = 'PC UI', currentScene = 0, sceneTimer = null, sceneAnimId = null, cutsceneActive = false;
const SAVE_STORAGE_KEY = 'capitalismis_save_v16';

function refreshContinueButton() { let ok = false; try { ok = !!localStorage.getItem(SAVE_STORAGE_KEY); } catch (e) {} btnContinue.style.display = ok ? 'block' : 'none'; }
const scenes = [
    { text: "The world was consumed by capitalism..", duration: 3600, hasImage: true },
    { text: "Then, One day, it all fell..", duration: 3600, hasImage: true },
    { text: "And so, most of the rich people were set to be in the slums.", duration: 4000, hasImage: true },
    { text: "Vision down here is reduced to pure gray fog, and those who could afford it and keep it up, built higher.", duration: 4800, hasImage: true },
    { text: "Atleast, that's what I was told..", duration: 1200, hasImage: false, shake: true }
];
const particles = Array.from({ length: 30 }, () => ({ x: 170, y: 240, vx: (Math.random() - 0.5) * 1.5, vy: -2 - Math.random() * 2, size: 8 + Math.random() * 10, life: Math.random() }));

function sceneRenderLoop(now) {
    if (!cutsceneActive) return;
    const w = sceneCanvas.width, h = sceneCanvas.height;
    if (currentScene <= 1) {
        const fire = currentScene === 1, ang = (now * 0.0025) % 6.283;
        sCtx.fillStyle = fire ? '#160909' : '#0d110e'; sCtx.fillRect(0, 0, w, h);
        sCtx.save(); sCtx.translate(w / 2, h / 2 + (fire ? 15 : 0)); sCtx.rotate(fire ? 0.25 : 0);
        for (let i = 10; i >= 0; i--) {
            sCtx.save(); sCtx.translate((i - 5) * 2.2 * Math.sin(ang), i * 0.8); sCtx.scale(Math.max(0.12, Math.abs(Math.cos(ang))), 1);
            sCtx.font = 'bold 175px "Courier New", monospace'; sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle';
            sCtx.fillStyle = i === 0 ? (fire ? '#ff6a00' : '#43c962') : (fire ? '#5c1900' : '#184d25'); sCtx.fillText('$', 0, 0); sCtx.restore();
        }
        sCtx.restore();
        if (fire) particles.forEach(p => { p.x += p.vx; p.y += p.vy; p.life -= 0.025; if (p.life <= 0) { p.x = w / 2 + (Math.random() - 0.5) * 100; p.y = h / 2 + 70; p.life = 1; } sCtx.fillStyle = `rgba(255,${p.life > 0.5 ? 180 : 50},15,${p.life})`; sCtx.fillRect(p.x, p.y, p.size * p.life, p.size * p.life); });
    } else if (currentScene === 2) {
        const digY = Math.sin(now * 0.008) * 6;
        sCtx.fillStyle = '#121212'; sCtx.fillRect(0, 0, w, h); sCtx.fillStyle = '#242a25'; sCtx.strokeStyle = '#4e544f'; sCtx.lineWidth = 3; sCtx.fillRect(85, 130, 170, 125); sCtx.strokeRect(85, 130, 170, 125);
        sCtx.fillStyle = '#262626'; sCtx.strokeStyle = '#9e9e9e'; sCtx.fillRect(145, 152, 48, 70); sCtx.strokeRect(145, 152, 48, 70); sCtx.fillRect(148, 222, 16, 62); sCtx.fillRect(174, 222, 16, 62);
        sCtx.beginPath(); sCtx.arc(169, 136 + digY * 0.4, 15, 0, 6.283); sCtx.fill(); sCtx.stroke();
    } else if (currentScene === 3) {
        const half = w / 2; sCtx.fillStyle = '#121820'; sCtx.fillRect(0, 0, half, h); sCtx.fillStyle = '#15191f'; sCtx.strokeStyle = '#6c7a89'; sCtx.fillRect(42, 45, 86, 295); sCtx.strokeRect(42, 45, 86, 295);
        sCtx.fillStyle = '#5a5a5a'; sCtx.fillRect(half, 0, half, h);
        for (let y = 0; y < h; y += 8) for (let x = half; x < w; x += 8) { const s = 75 + Math.floor(Math.random() * 65); sCtx.fillStyle = `rgb(${s},${s},${s})`; sCtx.fillRect(x, y, 8, 8); }
    }
    sceneAnimId = requestAnimationFrame(sceneRenderLoop);
}
function playScene(idx) {
    if (idx >= scenes.length) { endCutscene(); return; }
    currentScene = idx; const sc = scenes[idx]; visualFrame.style.display = sc.hasImage ? 'flex' : 'none'; captionBox.innerHTML = '';
    if (sc.shake) sc.text.split('').forEach((ch, i) => { const sp = document.createElement('span'); sp.textContent = ch === ' ' ? '\u00A0' : ch; sp.className = 'shake-char'; sp.style.animationDelay = `${(i % 5) * 0.03}s`; captionBox.appendChild(sp); });
    else captionBox.textContent = sc.text;
    clearTimeout(sceneTimer); sceneTimer = setTimeout(() => playScene(idx + 1), sc.duration);
}
function endCutscene() { cutsceneActive = false; clearTimeout(sceneTimer); cancelAnimationFrame(sceneAnimId); cutsceneLayer.style.display = 'none'; menuLayer.style.display = 'block'; refreshContinueButton(); AudioSystem.playTrack('menu'); }
function startCutscene() { cutsceneActive = true; gameActive = false; gameLayer.style.display = 'none'; menuLayer.style.display = 'none'; cutsceneLayer.style.display = 'flex'; AudioSystem.playTrack('intro'); playScene(0); sceneAnimId = requestAnimationFrame(sceneRenderLoop); }
function showToast(msg) { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => toast.classList.remove('show'), 2900); }

document.getElementById('skip-btn').addEventListener('click', endCutscene);
document.getElementById('replay-btn').addEventListener('click', startCutscene);
btnMobileUI.addEventListener('click', () => { selectedUIMode = 'MOBILE UI'; btnMobileUI.classList.add('active'); btnPcUI.classList.remove('active'); });
btnPcUI.addEventListener('click', () => { selectedUIMode = 'PC UI'; btnPcUI.classList.add('active'); btnMobileUI.classList.remove('active'); });
if (window.innerWidth <= 720) btnMobileUI.click();
if (loadLockedBirthday()) { birthFormLayer.style.display = 'none'; menuLayer.style.display = 'block'; refreshContinueButton(); checkKienAge(); }

const shoneTabsEl = document.querySelector('.shone-tabs');
if (shoneTabsEl && !shoneTabsEl.querySelector('[data-tab="maps"]')) {
    const b = document.createElement('button'); b.className = 'action-mini-btn shone-tab'; b.dataset.tab = 'maps'; b.textContent = 'SLUMBERMAPS'; shoneTabsEl.appendChild(b);
}

// 3. INFINITE CHUNK STREAMING WORLD (32x32 SECTORS)
const worldCanvas = document.getElementById('world-canvas'), wCtx = worldCanvas.getContext('2d');
const TILE_SIZE = 44, CHUNK_SIZE = 32, MAX_SLOTS = 18, BOTTLE_CAPACITY = 5, DROPPED_TTL_SEC = 250;
let chunks = {}, wallHP = {}, placedProps = [], droppedItems = [], activeCrateProp = null;
let npcs = [], bullets = [], birds = [], lastBirdCheckTime = 0, gameActive = false, gameAnimId = null;
let currentSectorKey = '', activeDelivery = null, availableContracts = [], worldSeed = 1;

const DISTRICT_ADJ = ["Foggy", "Outer", "Ash", "Hollow", "Bleak", "Soot", "Grim", "Lower", "Rusty", "Pale", "Silent", "Damp", "Iron", "Dead"];
const DISTRICT_CITY = ["Lin", "Tigrad", "Vorsk", "Kholm", "Mire", "Grad", "Belk", "Zarya", "Narrows", "Basin", "Trench", "Gora", "Sector", "Yar"];
const NPC_FIRST = ["Vanya", "Miro", "Sora", "Kael", "Dima", "Zed", "Talia", "Bram", "Niko", "Luka", "Rina", "Oleg"];
const NPC_LAST = ["Ash", "Grime", "Rust", "Fogwalker", "Cinder", "Scrap", "Haze", "Vein", "Dust", "Soot"];
const WANDERER_LINES = [
    "Keep walking in any direction—the slums stretch infinitely past the fog.",
    "Careful digging tunnels: connecting two street openings turns your cave into a foggy street.",
    "Save up 50,000 Rubleans and reach any Communication Board to escape the slums.",
    "Don't start fights in neutral districts—witnesses will turn the whole sector hostile!"
];

let weatherState = { countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0, targetSectorKey: '', targetDistrictName: '', nextType: 'DENSITY', nextSectorKey: '', nextDistrictName: '', convertedCaveCoords: [] };
let lastWeatherTick = performance.now();

function seededRand(seed) { let x = Math.sin(seed) * 10000; return x - Math.floor(x); }
const sectorKey = (cx, cy) => `${cx},${cy}`;
const worldToTile = p => Math.floor(p / TILE_SIZE);
const tileToChunk = t => Math.floor(t / CHUNK_SIZE);

function getChunk(cx, cy) {
    const k = sectorKey(cx, cy);
    if (!chunks[k]) generateChunk(cx, cy);
    return chunks[k];
}
function getTile(tx, ty) {
    const cx = tileToChunk(tx), cy = tileToChunk(ty), lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE, ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return getChunk(cx, cy).grid[ly][lx];
}
function setTile(tx, ty, val) {
    const cx = tileToChunk(tx), cy = tileToChunk(ty), lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE, ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    getChunk(cx, cy).grid[ly][lx] = val;
}
function getDistrictAt(px, py) { return getChunk(tileToChunk(worldToTile(px)), tileToChunk(worldToTile(py))); }

function carveLocal(grid, cx, cy, hw, hh, door, fl = 5) {
    for (let y = cy - hh; y <= cy + hh; y++) for (let x = cx - hw; x <= cx + hw; x++) if (y > 1 && y < CHUNK_SIZE - 2 && x > 1 && x < CHUNK_SIZE - 2) grid[y][x] = fl;
    if (door === 'right') grid[cy][cx + hw + 1] = fl; else if (door === 'left') grid[cy][cx - hw - 1] = fl;
    else if (door === 'down') grid[cy + hh + 1][cx] = fl; else if (door === 'up') grid[cy - hh - 1][cx] = fl;
}

function generateChunk(cx, cy) {
    const k = sectorKey(cx, cy), h = worldSeed + cx * 73856093 + cy * 19349663;
    const adj = DISTRICT_ADJ[Math.abs(Math.floor(seededRand(h + 1) * DISTRICT_ADJ.length)) % DISTRICT_ADJ.length];
    const city = DISTRICT_CITY[Math.abs(Math.floor(seededRand(h + 2) * DISTRICT_CITY.length)) % DISTRICT_CITY.length];
    const isOrigin = (cx === 0 && cy === 0);
    const hostile = isOrigin ? false : seededRand(h + 3) < 0.35;
    const grid = Array.from({ length: CHUNK_SIZE }, () => Array(CHUNK_SIZE).fill(1));

    // Seamless cross-chunk street arteries at local indices 10..11 and 24..25
    [10, 24].forEach(c => { for (let y = 0; y < CHUNK_SIZE; y++) { grid[y][c] = 0; grid[y][c + 1] = 0; } });
    [10, 24].forEach(r => { for (let x = 0; x < CHUNK_SIZE; x++) { grid[r][x] = 0; grid[r + 1][x] = 0; } });

    const ox = cx * CHUNK_SIZE, oy = cy * CHUNK_SIZE;
    if (isOrigin) {
        carveLocal(grid, 6, 10, 2, 2, 'right', 5); grid[9][5] = 3; grid[10][9] = 4;
    }

    // Communication board in every chunk
    grid[9][14] = 6;

    // Caves / Shops
    const slots = [{ x: 17, y: 6, d: 'down' }, { x: 17, y: 18, d: 'up' }, { x: 28, y: 18, d: 'left' }];
    const brokerRarePool = ['shone_crafted', 'scrap_pistol', 'solid_pistol', 'scrap_shotty', 'solid_armor', 'watch', 'circuit'];

    slots.forEach((sl, idx) => {
        const r = seededRand(h + 20 + idx * 7);
        if (r < 0.28) {
            // Aging Cave with cozy abandoned furniture
            carveLocal(grid, sl.x, sl.y, 2, 1, sl.d, 8); grid[sl.y - 1][sl.x - 2] = 9;
            const fKeys = ['scrap_table', 'slum_chair', 'worn_rug', 'storage_crate'];
            const fTpl = ITEM_TEMPLATES.find(t => t.key === fKeys[(Math.abs(cx + cy + idx)) % fKeys.length]);
            placedProps.push({ id: uidCounter++, tx: ox + sl.x + 1, ty: oy + sl.y, key: fTpl.key, name: fTpl.name, slots: fTpl.slots, solidBlock: !!fTpl.solidBlock, isStorage: !!fTpl.isStorage, storedItems: [] });
        } else if (r < 0.72 || isOrigin) {
            carveLocal(grid, sl.x, sl.y, 2, 1, sl.d, 5);
            const types = ['broker', 'univershop', 'gunshop'];
            const type = isOrigin ? types[idx % 3] : types[Math.floor(seededRand(h + 40 + idx) * 3)];
            const name = `${NPC_FIRST[Math.floor(seededRand(h + 50 + idx) * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(seededRand(h + 60 + idx) * NPC_LAST.length)]}`;
            const hx = (ox + sl.x + 0.5) * TILE_SIZE, hy = (oy + sl.y + 0.5) * TILE_SIZE;
            let rareOffers = [];
            if (type === 'broker' && seededRand(h + 70 + idx) < (1 / 7)) rareOffers = [...brokerRarePool].sort(() => Math.random() - 0.5).slice(0, 3);
            npcs.push({
                id: `${k}_${type}_${idx}`, name, role: type === 'broker' ? 'EXCHANGE BROKER' : (type === 'gunshop' ? 'GUN SHOP' : 'UNIVERSHOP'),
                npcType: type, caveBounds: { minX: ox + sl.x - 2, maxX: ox + sl.x + 2, minY: oy + sl.y - 1, maxY: oy + sl.y + 1 },
                rareOffers, hasRareScrapGun: seededRand(h + 80 + idx) < 0.35, rareGunKey: seededRand(h + 85 + idx) < 0.65 ? 'scrap_pistol' : 'scrap_shotty',
                homeX: hx, homeY: hy, x: hx, y: hy, angle: seededRand(h + 90 + idx) * 6.283, moveTimer: 40, isMoving: false, hp: 120, hostile: false,
                color: type === 'broker' ? '#e0a952' : (type === 'gunshop' ? '#c95b5b' : '#6ec49c')
            });
        }
    });

    // Trash piles & street scavengers
    for (let y = 1; y < CHUNK_SIZE - 1; y++) for (let x = 1; x < CHUNK_SIZE - 1; x++) {
        if (grid[y][x] === 1 && seededRand(h + x * 31 + y * 17) < 0.14) grid[y][x] = 2;
        else if (grid[y][x] === 0 && !(isOrigin && Math.hypot(x - 10, y - 10) < 3)) {
            const sr = seededRand(h + x * 97 + y * 53);
            if (sr < 0.055) grid[y][x] = 4;
            else if (sr < 0.068) {
                const hx = (ox + x + 0.5) * TILE_SIZE, hy = (oy + y + 0.5) * TILE_SIZE;
                const isH = hostile && seededRand(h + x + y) < 0.65;
                npcs.push({
                    id: `${k}_w_${x}_${y}`, name: `${NPC_FIRST[Math.floor(seededRand(h + x * 13) * NPC_FIRST.length)]} ${NPC_LAST[Math.floor(seededRand(h + y * 19) * NPC_LAST.length)]}`,
                    role: isH ? 'HOSTILE SCAVENGER' : 'SLUM SCAVENGER', npcType: 'wanderer',
                    homeX: hx, homeY: hy, x: hx, y: hy, angle: seededRand(h + x) * 6.283, moveTimer: 30, isMoving: true,
                    hp: 85, hostile: isH, attackCd: 0, color: isH ? '#d9534f' : '#7da2b8'
                });
            }
        }
    }

    chunks[k] = {
        cx, cy, key: k, name: `${adj} ${city}`, hostile,
        streetVision: 185 + Math.floor(seededRand(h + 5) * 110),
        caveVision: 315 + Math.floor(seededRand(h + 6) * 45),
        fogRgb: `${32 + Math.floor(seededRand(h + 7) * 14)}, ${34 + Math.floor(seededRand(h + 8) * 14)}, ${37 + Math.floor(seededRand(h + 9) * 14)}`,
        grid
    };
    return chunks[k];
}

function ensureSurroundingChunks() {
    const pcx = tileToChunk(worldToTile(player.x)), pcy = tileToChunk(worldToTile(player.y));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) getChunk(pcx + dx, pcy + dy);
}

function getLocal4Sectors() {
    const pcx = tileToChunk(worldToTile(player.x)), pcy = tileToChunk(worldToTile(player.y));
    return [getChunk(pcx, pcy), getChunk(pcx + 1, pcy), getChunk(pcx, pcy + 1), getChunk(pcx + 1, pcy + 1)];
}

function scheduleNextWeather() {
    const local = getLocal4Sectors();
    const pick = local[Math.floor(Math.random() * local.length)];
    weatherState.nextSectorKey = pick.key; weatherState.nextDistrictName = pick.name;
    weatherState.nextType = Math.random() < 0.65 ? 'DENSITY' : 'RAIN';
}

function triggerWeatherEvent() {
    weatherState.activeType = weatherState.nextType; weatherState.targetSectorKey = weatherState.nextSectorKey;
    weatherState.targetDistrictName = weatherState.nextDistrictName; weatherState.activeRemainingSec = 60;
    weatherState.seepProgress = 0; weatherState.convertedCaveCoords = [];
    const targetChunk = chunks[weatherState.targetSectorKey];
    if (weatherState.activeType === 'DENSITY' && targetChunk) {
        const ox = targetChunk.cx * CHUNK_SIZE, oy = targetChunk.cy * CHUNK_SIZE;
        for (let y = 1; y < CHUNK_SIZE - 1; y++) for (let x = 1; x < CHUNK_SIZE - 1; x++) {
            if (targetChunk.grid[y][x] === 5 && Math.random() < 0.90) { targetChunk.grid[y][x] = 8; weatherState.convertedCaveCoords.push({ tx: ox + x, ty: oy + y }); }
        }
        if (getDistrictAt(player.x, player.y).key === weatherState.targetSectorKey) {
            showToast(`DENSITY FOG IS SEEPING INTO ${weatherState.targetDistrictName.toUpperCase()} — GET OUT!!`);
        }
    }
    scheduleNextWeather();
}

function endWeatherEvent() {
    weatherState.convertedCaveCoords.forEach(({ tx, ty }) => { if (getTile(tx, ty) === 8) setTile(tx, ty, 5); });
    weatherState.convertedCaveCoords = []; weatherState.activeType = null; weatherState.activeRemainingSec = 0;
    weatherState.seepProgress = 0; weatherState.countdownSec = 300;
}

// 4. PLAYER, ARMOR, TEMPLATES & ITEMS
const player = { x: 0, y: 0, radius: 14, angle: 0, baseSpeed: 3.7, speed: 3.7, rubleans: 0, health: 100, armor: 0, maxArmor: 0, hunger: 100, thirst: 100, equippedId: null, armorUid: null, swingTimer: 0, fireCooldown: 0 };
let inventory = [], selectedItemUid = null, uidCounter = 1, craftSlotA = null, craftSlotB = null, activeShoneTab = 'weather', localTrades = [], myPostedDeals = [];

const ITEM_TEMPLATES = [
    { key: 'pickaxe', name: 'Rusty Pickaxe', slots: 4, category: 'tool', value: 45, shopPrice: 80, desc: 'Digs slum walls 3x faster & harvests Slum Scrap/Alloy.' },
    { key: 'scrap_knife', name: 'Scrap Knife', slots: 1, category: 'melee', damage: 42, value: 40, shopPrice: 65, desc: 'Jagged blade for close-quarters defense.' },
    { key: 'scrap_shield', name: 'Scrap Shield', slots: 3, category: 'shield', value: 65, shopPrice: 105, desc: 'Blocks front attacks—or combine with Scrap/Alloy to forge Templates!' },
    { key: 'scrap_template', name: 'Scrap Template', slots: 2, category: 'template', value: 85, desc: 'Forged frame. Combine with Scrap (Armor), Circuit (Pistol), or Alloy (Shotty).' },
    { key: 'solid_template', name: 'Solid Template', slots: 2, category: 'template', value: 170, desc: 'Heavy machined frame. Combine with Alloy (Armor), Scrap Pistol (Solid Pistol), or Circuit (Rifle).' },
    { key: 'scrap_armor', name: 'Scrap Armor', slots: 4, category: 'armor', maxArmor: 60, absorb: 0.45, value: 130, shopPrice: 210, desc: 'Riveted plate vest (+60 Armor, absorbs 45% incoming damage).' },
    { key: 'solid_armor', name: 'Solid Armor', slots: 5, category: 'armor', maxArmor: 120, absorb: 0.70, value: 360, shopPrice: 540, desc: 'Pre-fall ballistic rig (+120 Armor, absorbs 70% incoming damage).' },
    { key: 'wall_kit', name: 'Slum Wall Kit', slots: 2, category: 'wall_builder', value: 24, shopPrice: 40, desc: 'Hold & click to build solid slum walls.' },
    { key: 'courier_parcel', name: 'Sealed Courier Parcel', slots: 2, category: 'parcel', value: 260, desc: 'Locked delivery cargo. Deliver to target—or break open/sell to turn sector hostile.' },
    { key: 'bottle5l', name: '5L Water Bottle', slots: 3, category: 'container', value: 25, shopPrice: 45, desc: 'Empty 5L jug. Holds up to 5 Solids OR 5 Liquids.' },
    { key: 'sleeping_bag', name: 'Sleeping Bag', slots: 3, category: 'bed', tileType: 7, value: 55, shopPrice: 95, desc: 'Equip & click to roll out. Sleep [E] to save.' },
    { key: 'bare_bed', name: 'Barebones Bed', slots: 5, category: 'bed', tileType: 3, value: 110, shopPrice: 180, desc: 'Equip & click to place bed. Sleep [E] to save.' },
    { key: 'shone_crafted', name: 'Jury-Rigged Shone', slots: 1, category: 'phone', value: 200, desc: 'Offbrand slum phone [P].' },
    { key: 'shone_original', name: 'Original Shone', slots: 1, category: 'phone', value: 950, shopPrice: 1200, desc: 'Factory pre-collapse Shone [P].' },
    { key: 'scrap_table', name: 'Scrap Table', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, value: 60, desc: 'Welded-sheet table.' },
    { key: 'slum_chair', name: 'Slum Chair', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 30, desc: 'Metal folding chair.' },
    { key: 'worn_rug', name: 'Worn Rug', slots: 2, category: 'prop', propSource: 'scavenge', solidBlock: false, value: 35, desc: 'Frayed floor rug.' },
    { key: 'storage_crate', name: 'Wooden Storage Crate', slots: 4, category: 'prop', propSource: 'scavenge', solidBlock: true, isStorage: true, value: 75, desc: 'Stashes up to 12 items.' },
    { key: 'oil_lamp', name: 'Oil Lamp', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 145, lightStyle: 'oil', value: 40, shopPrice: 65, desc: 'Steady warm cave light.' },
    { key: 'flickering_candle', name: 'Flickering Candle', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, lightRadius: 95, lightStyle: 'candle', value: 18, shopPrice: 30, desc: 'Flickering warm light.' },
    { key: 'potted_weed', name: 'Potted Slum Weed', slots: 1, category: 'prop', propSource: 'shop', solidBlock: false, value: 25, shopPrice: 45, desc: 'Hardy weed in a tin can.' },
    { key: 'water', name: 'Murky Water (1L)', slots: 1, category: 'liquid', thirstRestore: 32, hungerRestore: 0, value: 8, shopPrice: 15, desc: '+32 Thirst.' },
    { key: 'tea', name: 'Cold Slum Tea', slots: 1, category: 'liquid', thirstRestore: 45, hungerRestore: 5, value: 16, shopPrice: 28, desc: '+45 Thirst, +5 Hunger.' },
    { key: 'shake', name: 'Protein Shake', slots: 2, category: 'liquid', thirstRestore: 55, hungerRestore: 40, value: 65, shopPrice: 110, desc: '+55 Thirst, +40 Hunger.' },
    { key: 'ration', name: 'Stale Ration', slots: 1, category: 'solid', hungerRestore: 35, thirstRestore: -4, value: 12, shopPrice: 22, desc: '+35 Hunger, -4 Thirst.' },
    { key: 'tincan', name: 'Canned Beans', slots: 1, category: 'solid', hungerRestore: 48, thirstRestore: 8, value: 22, shopPrice: 38, desc: '+48 Hunger, +8 Thirst.' },
    { key: 'jerky', name: 'Mystery Jerky', slots: 1, category: 'solid', hungerRestore: 28, thirstRestore: -6, value: 15, shopPrice: 26, desc: '+28 Hunger, -6 Thirst.' },
    { key: 'scrap', name: 'Slum Scrap', slots: 2, category: 'solid', value: 14, desc: 'Salvaged metal & wiring.' },
    { key: 'ore', name: 'Compressed Alloy', slots: 2, category: 'solid', value: 34, desc: 'Dense alloy mined from slum walls.' },
    { key: 'watch', name: 'Broken Gold Watch', slots: 1, category: 'solid', value: 130, desc: 'Pre-fall luxury relic.' },
    { key: 'circuit', name: 'Old Circuit Board', slots: 2, category: 'solid', value: 95, desc: 'Salvaged electronics.' },
    { key: 'scrap_pistol', name: 'Scrap Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_pistol', pellets: 1, damage: 38, spread: 0.04, cooldown: 18, value: 160, shopPrice: 240, desc: 'Uses Pistol Rounds.' },
    { key: 'solid_pistol', name: 'Solid Pistol', slots: 2, category: 'gun', ammoKey: 'ammo_pistol', pellets: 1, damage: 55, spread: 0.02, cooldown: 14, value: 320, shopPrice: 480, desc: 'Uses Pistol Rounds.' },
    { key: 'scrap_shotty', name: 'Scrap Shotty', slots: 4, category: 'gun', ammoKey: 'ammo_shotty', pellets: 5, damage: 24, spread: 0.24, cooldown: 34, value: 450, shopPrice: 680, desc: 'Uses Shotty Shells.' },
    { key: 'solid_rifle', name: 'Solid Automatic Rifle', slots: 5, category: 'gun', ammoKey: 'ammo_rifle', pellets: 1, damage: 46, spread: 0.05, cooldown: 7, value: 850, shopPrice: 1250, desc: 'Uses Rifle Rounds.' },
    { key: 'ammo_pistol', name: 'Pistol Rounds', slots: 1, category: 'ammo', count: 15, value: 20, shopPrice: 32, desc: '15 rounds for Scrap & Solid Pistols.' },
    { key: 'ammo_shotty', name: 'Shotty Shells', slots: 1, category: 'ammo', count: 8, value: 35, shopPrice: 55, desc: '8 shells for Scrap Shotty.' },
    { key: 'ammo_rifle', name: 'Rifle Rounds', slots: 2, category: 'ammo', count: 30, value: 60, shopPrice: 95, desc: '30 rounds for Solid Rifle.' }
];

const getUsedSlots = () => inventory.reduce((s, i) => s + i.slots, 0);
function addItemToBag(key, extra = {}) {
    const tpl = ITEM_TEMPLATES.find(t => t.key === key); if (!tpl) return false;
    if (getUsedSlots() + tpl.slots > MAX_SLOTS) { showToast(`Bag full! Need ${tpl.slots} slots (${getUsedSlots()}/${MAX_SLOTS}).`); return false; }
    inventory.push({ uid: uidCounter++, ...JSON.parse(JSON.stringify(tpl)), storedMode: null, storedItems: [], ...extra });
    updateHUD(); return true;
}

function generateLocalTrades() {
    localTrades = [
        { offerKey: 'watch', price: 110, seller: 'Miro Ash' }, { offerKey: 'circuit', price: 80, seller: 'Sora Vein' },
        { offerKey: 'scrap_shield', price: 90, seller: 'Talia Soot' }, { offerKey: 'scrap_armor', price: 185, seller: 'Dima Rust' },
        { offerKey: 'wall_kit', price: 32, seller: 'Oleg Haze' }
    ].sort(() => Math.random() - 0.5).slice(0, 3).map((t, i) => ({ id: i + 1, ...t }));
}

function generateContracts() {
    const recs = npcs.filter(n => n.npcType !== 'wanderer' && Math.hypot(n.x - player.x, n.y - player.y) < TILE_SIZE * 48);
    if (!recs.length) return;
    availableContracts = recs.sort(() => Math.random() - 0.5).slice(0, 3).map(target => {
        const dist = getDistrictAt(target.x, target.y);
        return { id: uidCounter++, targetNpcId: target.id, targetName: target.name, targetRole: target.role, targetDistrict: dist.name, throughHostile: dist.hostile, x: target.x, y: target.y, reward: dist.hostile ? 520 : 290 };
    });
}

function triggerDeliveryBetrayal(msg) {
    if (!activeDelivery) return;
    const targetDist = Object.values(chunks).find(c => c.name === activeDelivery.targetDistrict) || getDistrictAt(activeDelivery.x, activeDelivery.y);
    if (targetDist) { targetDist.hostile = true; makeDistrictHostile(targetDist.key); }
    showToast(`CONSEQUENCE: ${msg} ${targetDist ? targetDist.name.toUpperCase() : 'SECTOR'} IS NOW HOSTILE!`);
    activeDelivery = null;
}

function makeDistrictHostile(sKey) {
    const ch = chunks[sKey]; if (ch) ch.hostile = true;
    npcs.forEach(n => {
        if (n.npcType === 'wanderer' && getDistrictAt(n.x, n.y).key === sKey) { n.hostile = true; n.role = 'HOSTILE SCAVENGER'; n.color = '#d9534f'; }
    });
}

function alertWitnessesOfAssault(victim) {
    const dist = getDistrictAt(victim.x, victim.y);
    let witnesses = 0;
    npcs.forEach(n => {
        if (n.id !== victim.id && Math.hypot(n.x - victim.x, n.y - victim.y) < TILE_SIZE * 9) {
            witnesses++;
            if (n.npcType === 'wanderer') { n.hostile = true; n.role = 'HOSTILE SCAVENGER'; n.color = '#d9534f'; }
        }
    });
    if (witnesses > 0 || victim.hp <= 0) {
        makeDistrictHostile(dist.key);
        showToast(victim.hp <= 0 ? `MURDER WITNESSED! ${dist.name.toUpperCase()} turned HOSTILE!` : `Witnesses saw your attack! ${dist.name.toUpperCase()} turned HOSTILE!`);
    }
}

function checkCaveStreetBreach(startTx, startTy) {
    if (![5, 8].includes(getTile(startTx, startTy))) return;
    const vis = new Set([`${startTx},${startTy}`]), q = [{ x: startTx, y: startTy }], cells = [], contacts = new Set();
    while (q.length > 0 && cells.length < 180) {
        const cur = q.shift(); cells.push(cur);
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx, dy]) => {
            const nx = cur.x + dx, ny = cur.y + dy, t = getTile(nx, ny);
            if (t === 0 || t === 4 || t === 6) contacts.add(`${nx},${ny}`);
            else if ([3, 5, 7, 8, 9].includes(t)) { const k = `${nx},${ny}`; if (!vis.has(k)) { vis.add(k); q.push({ x: nx, y: ny }); } }
        });
    }
    if (contacts.size >= 2) {
        cells.forEach(({ x, y }) => { const t = getTile(x, y); if (t === 5 || t === 8) setTile(x, y, 0); });
        showToast("TUNNEL BREACHED TO STREET! Fog pours in—cave warmth lost.");
    }
}

function initNewInfiniteWorld() {
    worldSeed = 100 + Math.floor(Math.random() * 90000);
    chunks = {}; wallHP = {}; placedProps = []; droppedItems = []; activeCrateProp = null; npcs = []; bullets = []; birds = []; myPostedDeals = []; activeDelivery = null;
    player.x = 6.5 * TILE_SIZE; player.y = 10.5 * TILE_SIZE; player.angle = 0;
    player.rubleans = 0; player.health = 100; player.armor = 0; player.maxArmor = 0; player.hunger = 100; player.thirst = 100; player.equippedId = null; player.armorUid = null; currentSectorKey = '';
    ensureSurroundingChunks(); generateLocalTrades(); generateContracts();
    weatherState = { countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0, targetSectorKey: '', targetDistrictName: '', nextType: 'DENSITY', nextSectorKey: '', nextDistrictName: '', convertedCaveCoords: [] };
    scheduleNextWeather(); inventory = []; selectedItemUid = null; saveGameProgress(); checkKienAge(); updateHUD();
}

// 5. SAVE / LOAD & DEATH PENALTY
function saveGameProgress() {
    try {
        const savedChunks = {};
        Object.entries(chunks).forEach(([k, ch]) => {
            const gCopy = ch.grid.map(r => [...r]);
            savedChunks[k] = { ...ch, grid: gCopy };
        });
        weatherState.convertedCaveCoords.forEach(({ tx, ty }) => {
            const k = sectorKey(tileToChunk(tx), tileToChunk(ty)), lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE, ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
            if (savedChunks[k] && savedChunks[k].grid[ly][lx] === 8) savedChunks[k].grid[ly][lx] = 5;
        });
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({
            worldSeed, chunks: savedChunks, placedProps, droppedItems, npcs, localTrades, myPostedDeals, activeDelivery, availableContracts,
            player: { x: player.x, y: player.y, angle: player.angle, rubleans: player.rubleans, health: player.health, armor: player.armor, maxArmor: player.maxArmor, hunger: player.hunger, thirst: player.thirst, equippedId: player.equippedId, armorUid: player.armorUid },
            inventory, uidCounter, userBirthMonth, userBirthDay
        }));
        refreshContinueButton(); return true;
    } catch (e) { return false; }
}

function loadSavedProgress() {
    try {
        const d = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY)); if (!d || !d.chunks || !d.player) return false;
        worldSeed = d.worldSeed || 101; chunks = d.chunks; placedProps = d.placedProps || []; droppedItems = d.droppedItems || []; activeCrateProp = null;
        npcs = d.npcs || []; localTrades = d.localTrades || []; myPostedDeals = d.myPostedDeals || []; activeDelivery = d.activeDelivery || null; availableContracts = d.availableContracts || [];
        Object.assign(player, d.player); inventory = d.inventory || []; uidCounter = d.uidCounter || 1; wallHP = {}; bullets = []; birds = []; currentSectorKey = '';
        ensureSurroundingChunks(); if (!availableContracts.length) generateContracts();
        weatherState = { countdownSec: 300, activeType: null, activeRemainingSec: 0, seepProgress: 0, targetSectorKey: '', targetDistrictName: '', nextType: 'DENSITY', nextSectorKey: '', nextDistrictName: '', convertedCaveCoords: [] };
        scheduleNextWeather(); checkKienAge(); updateHUD(); return true;
    } catch (e) { return false; }
}

function handlePlayerDeath(cause) {
    let rx = 6.5 * TILE_SIZE, ry = 10.5 * TILE_SIZE;
    try { const s = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY)); if (s && s.player) { rx = s.player.x; ry = s.player.y; } } catch (e) {}
    endWeatherEvent(); player.x = rx; player.y = ry; player.health = 75; player.hunger = 65; player.thirst = 65; ensureSurroundingChunks();
    let pen = 'Woke up with nothing left to take.';
    if (player.rubleans >= 100) { player.rubleans -= 100; pen = 'Lost 100 Rubleans while unconscious.'; }
    else if (inventory.length > 0) {
        let bi = 0; for (let i = 1; i < inventory.length; i++) if (inventory[i].value > inventory[bi].value) bi = i;
        const lost = inventory.splice(bi, 1)[0]; if (player.equippedId === lost.uid) player.equippedId = null; if (player.armorUid === lost.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; }
        pen = `Couldn't pay 100 Ɍ¥—scavengers took your ${lost.name}.`;
    }
    saveGameProgress(); updateHUD(); showToast(`YOU PASSED OUT (${cause})! Back at last sleep. ${pen}`);
}

function getCurrentZoneType() {
    const t = getTile(worldToTile(player.x), worldToTile(player.y));
    return (t === 5 || t === 3 || t === 7) ? 'warm_cave' : ((t === 8 || t === 9) ? 'aging_cave' : 'street');
}
const hasShonePhone = () => inventory.some(i => i.key === 'shone_crafted' || i.key === 'shone_original');

function updateHUD() {
    const zone = getCurrentZoneType(); AudioSystem.syncZone(zone);
    const dist = getDistrictAt(player.x, player.y);
    if (dist.key !== currentSectorKey) {
        currentSectorKey = dist.key; ensureSurroundingChunks();
        if (gameActive) showToast(`Entered Sector: ${dist.name.toUpperCase()}${dist.hostile ? ' [HOSTILE]' : ''}`);
    }
    document.getElementById('hud-district').textContent = `DISTRICT: ${dist.name.toUpperCase()}${dist.hostile ? ' [HOSTILE]' : ''}`;
    const zoneEl = document.getElementById('hud-zone');
    zoneEl.textContent = zone === 'warm_cave' ? 'INDOOR: SLUM CAVE (WARM)' : (zone === 'aging_cave' ? 'INDOOR: AGING CAVE (COLD / WEIRD)' : 'OUTSIDE: FOGGY STREET');
    zoneEl.className = 'hud-zone ' + (zone === 'warm_cave' ? 'zone-cave' : (zone === 'aging_cave' ? 'zone-aging' : 'zone-street'));
    document.getElementById('hud-weather-alert').style.display = 'none';
    document.getElementById('hud-rubleans').textContent = player.rubleans.toLocaleString();
    document.getElementById('hud-slots').textContent = `${getUsedSlots()}/${MAX_SLOTS}`;
    document.getElementById('bar-health').style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    document.getElementById('bar-armor').style.width = player.maxArmor > 0 ? `${Math.max(0, Math.min(100, (player.armor / player.maxArmor) * 100))}%` : '0%';
    document.getElementById('bar-hunger').style.width = `${Math.max(0, Math.min(100, player.hunger))}%`;
    document.getElementById('bar-thirst').style.width = `${Math.max(0, Math.min(100, player.thirst))}%`;
    document.getElementById('btn-open-shone').style.display = hasShonePhone() ? 'inline-block' : 'none';

    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') {
        const ammo = inventory.filter(a => a.key === eq.ammoKey).reduce((s, a) => s + (a.count || 0), 0);
        document.getElementById('hud-hand-item').textContent = `${eq.name} [${ammo}]`;
    } else document.getElementById('hud-hand-item').textContent = eq ? eq.name : 'Bare Hands';

    const arm = inventory.find(i => i.uid === player.armorUid);
    document.getElementById('hud-armor-item').textContent = arm ? `${arm.name} (${Math.ceil(player.armor)}/${player.maxArmor})` : 'No Armor';
}

// 6. COMBAT, GUNSMITH RETALIATION, WALLS & INTERACTIONS
function npcRetaliate(npc, hitDmg) {
    npc.hp -= hitDmg;
    if (npc.npcType === 'gunshop') {
        npc.hostile = true;
        showToast(`${npc.name} (GUN SHOP) BLASTED BACK WITH A SHOTTY!`);
        for (let p = -2; p <= 2; p++) {
            const a = Math.atan2(player.y - npc.y, player.x - npc.x) + p * 0.11;
            bullets.push({ x: npc.x + Math.cos(a) * 18, y: npc.y + Math.sin(a) * 18, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, damage: 26, fromPlayer: false, life: 26 });
        }
    } else if (!npc.hostile) {
        npc.hostile = true;
        if (npc.npcType === 'wanderer') { npc.role = 'HOSTILE SCAVENGER'; npc.color = '#d9534f'; }
        alertWitnessesOfAssault(npc);
    }
    if (npc.hp <= 0) {
        const idx = npcs.indexOf(npc); if (idx !== -1) npcs.splice(idx, 1);
        droppedItems.push({ id: uidCounter++, x: npc.x, y: npc.y, item: { uid: uidCounter++, ...ITEM_TEMPLATES.find(t => t.key === 'scrap'), storedMode: null, storedItems: [] }, ttlSec: DROPPED_TTL_SEC });
        showToast(`Killed ${npc.name}!`);
    }
}

function primaryHandAction() {
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'gun') fireEquippedGun(eq);
    else if (eq && eq.category === 'melee') swingMeleeWeapon(eq);
    else if (eq && eq.category === 'shield') { player.swingTimer = 8; showToast("Scrap Shield raised!"); }
    else if (eq && eq.category === 'wall_builder') buildSlumWall(eq);
    else if (eq && eq.category === 'bed') placeEquippedBed(eq);
    else if (eq && eq.category === 'prop') placeEquippedProp(eq);
    else if (eq && eq.category === 'phone') openShonePhone();
    else digWallInFront();
}

function swingMeleeWeapon(knife) {
    player.swingTimer = 10;
    const hx = player.x + Math.cos(player.angle) * 34, hy = player.y + Math.sin(player.angle) * 34;
    for (let i = npcs.length - 1; i >= 0; i--) if (Math.hypot(npcs[i].x - hx, npcs[i].y - hy) < 34) { npcRetaliate(npcs[i], knife.damage); return; }
    digWallInFront();
}

function buildSlumWall(kit) {
    const tx = worldToTile(player.x + Math.cos(player.angle) * 38), ty = worldToTile(player.y + Math.sin(player.angle) * 38);
    if (![0, 5, 8].includes(getTile(tx, ty))) { showToast("Clear floor required to build wall!"); return; }
    if (tx === worldToTile(player.x) && ty === worldToTile(player.y)) return;
    setTile(tx, ty, 1); inventory = inventory.filter(i => i.uid !== kit.uid); player.equippedId = null; updateHUD(); showToast("Built Slum Wall!");
}

function placeEquippedBed(bed) {
    const tx = worldToTile(player.x + Math.cos(player.angle) * 37), ty = worldToTile(player.y + Math.sin(player.angle) * 37);
    if (![0, 5, 8].includes(getTile(tx, ty))) { showToast("Clear floor required!"); return; }
    setTile(tx, ty, bed.tileType); inventory = inventory.filter(i => i.uid !== bed.uid); player.equippedId = null; updateHUD(); showToast(`Placed ${bed.name}! Press [E] to sleep & save.`);
}

function placeEquippedProp(prop) {
    const tx = worldToTile(player.x + Math.cos(player.angle) * 37), ty = worldToTile(player.y + Math.sin(player.angle) * 37);
    if (![0, 5, 8].includes(getTile(tx, ty))) { showToast("Clear floor required!"); return; }
    const ex = placedProps.filter(p => p.tx === tx && p.ty === ty);
    if (ex.length > 0 && !(ex.some(p => p.key === 'scrap_table' || p.key === 'worn_rug') && prop.slots === 1 && ex.length === 1)) { showToast("Tile occupied!"); return; }
    placedProps.push({ id: uidCounter++, tx, ty, key: prop.key, name: prop.name, slots: prop.slots, solidBlock: !!prop.solidBlock, isStorage: !!prop.isStorage, lightRadius: prop.lightRadius || 0, lightStyle: prop.lightStyle || null, storedItems: prop.storedItems || [] });
    inventory = inventory.filter(i => i.uid !== prop.uid); player.equippedId = null; updateHUD(); showToast(`Placed ${prop.name}!`);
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
    const tx = worldToTile(player.x + Math.cos(player.angle) * 41), ty = worldToTile(player.y + Math.sin(player.angle) * 41), tile = getTile(tx, ty);
    if (tile !== 1 && tile !== 2) return;
    AudioSystem.playSFX('digging'); const k = `${tx},${ty}`; if (!wallHP[k]) wallHP[k] = tile === 2 ? 120 : 90;
    const eq = inventory.find(i => i.uid === player.equippedId), hasPick = eq && eq.key === 'pickaxe';
    wallHP[k] -= hasPick ? 45 : 15;
    if (wallHP[k] <= 0) {
        setTile(tx, ty, 5); delete wallHP[k]; checkCaveStreetBreach(tx, ty);
        if (hasPick) { const d = tile === 2 ? 'ore' : 'scrap'; addItemToBag(d) && showToast(`Carved space & harvested ${d.toUpperCase()}!`); }
        else showToast("Carved Slum Cave space!");
    }
}

function interactNearby() {
    for (const npc of npcs) {
        if (!npc.hostile && Math.hypot(npc.x - player.x, npc.y - player.y) < TILE_SIZE * 1.45) {
            if (activeDelivery && activeDelivery.targetNpcId === npc.id) {
                const pi = inventory.findIndex(i => i.key === 'courier_parcel');
                if (pi !== -1) {
                    inventory.splice(pi, 1); player.rubleans += activeDelivery.reward; AudioSystem.playSFX('money');
                    showToast(`DELIVERY COMPLETE! +${activeDelivery.reward} Rubleans!`); activeDelivery = null; generateContracts(); updateHUD(); return;
                }
            }
            openNPCDialogue(npc); return;
        }
    }
    for (let i = droppedItems.length - 1; i >= 0; i--) {
        const d = droppedItems[i];
        if (Math.hypot(d.x - player.x, d.y - player.y) < TILE_SIZE * 1.1) {
            if (getUsedSlots() + d.item.slots > MAX_SLOTS) { showToast(`Need ${d.item.slots} bag slots!`); return; }
            inventory.push({ ...d.item, uid: uidCounter++ }); droppedItems.splice(i, 1); updateHUD(); showToast(`Picked up ${d.item.name}.`); return;
        }
    }
    const ptx = worldToTile(player.x), pty = worldToTile(player.y);
    for (let i = placedProps.length - 1; i >= 0; i--) {
        const p = placedProps[i]; if (p.shopOwned) continue;
        if (Math.abs(p.tx - ptx) <= 1 && Math.abs(p.ty - pty) <= 1) {
            if (p.isStorage) { openCrateStorage(p); return; }
            if (addItemToBag(p.key)) { placedProps.splice(i, 1); showToast(`Picked up ${p.name}.`); } return;
        }
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = ptx + dx, cy = pty + dy, tile = getTile(cx, cy);
        if (tile === 6) { openCommunicationBoard(); return; }
        if (tile === 4) {
            if (getUsedSlots() >= MAX_SLOTS) { showToast(`Bag full (${getUsedSlots()}/${MAX_SLOTS})! Clear space first.`); return; }
            setTile(cx, cy, 0); AudioSystem.playSFX('digTrash'); digTrashPile(); return;
        }
        if (tile === 9) { showToast("Too old, dusty, and rotted to sleep in..."); return; }
        if (tile === 3 || tile === 7) { AudioSystem.playSFX('sleep'); player.health = Math.min(100, player.health + 35); saveGameProgress(); updateHUD(); showToast("Slept & saved progress!"); return; }
    }
    primaryHandAction();
}

function digTrashPile() {
    const r = Math.random();
    if (r < 0.16) { const c = 15 + Math.floor(Math.random() * 86); player.rubleans += c; AudioSystem.playSFX('money'); updateHUD(); showToast(`TRASH PILE: Found ${c} Rubleans!`); }
    else if (r < 0.26) addItemToBag('bottle5l') && showToast("TRASH PILE: Found a 5L Water Bottle!");
    else if (r < 0.35) addItemToBag('pickaxe') && showToast("TRASH PILE: Found a Rusty Pickaxe!");
    else if (r < 0.43) addItemToBag('scrap_shield') && showToast("TRASH PILE: Found a Scrap Shield!");
    else if (r < 0.50) addItemToBag('sleeping_bag') && showToast("TRASH PILE: Found a Sleeping Bag!");
    else if (r < 0.59) addItemToBag('water') && showToast("TRASH PILE: Found Murky Water (1L)!");
    else if (r < 0.66) addItemToBag('tea') && showToast("TRASH PILE: Found Cold Slum Tea!");
    else if (r < 0.74) addItemToBag('tincan') && showToast("TRASH PILE: Found Canned Beans!");
    else if (r < 0.80) addItemToBag('jerky') && showToast("TRASH PILE: Found Mystery Jerky!");
    else if (r < 0.87) addItemToBag('scrap') && showToast("TRASH PILE: Found Slum Scrap!");
    else if (r < 0.93) addItemToBag('scrap_table') && showToast("TRASH PILE: Salvaged a Scrap Table!");
    else if (r < 0.96) addItemToBag('storage_crate') && showToast("TRASH PILE: Salvaged a Storage Crate!");
    else if (r < 0.985) { if (addItemToBag('circuit')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Old Circuit Board!"); } }
    else { if (addItemToBag('watch')) { AudioSystem.playSFX('rare'); showToast("TRASH PILE: RARE! Broken Gold Watch!"); } }
}

// 7. INVENTORY, ARMOR EQUIPPING & SCRAP/SOLID TEMPLATE CRAFTING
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
        const eqMark = (player.equippedId === item.uid || player.armorUid === item.uid) ? '★ ' : '';
        rect.innerHTML = `<span class="slot-badge">${item.slots}s</span><strong>${eqMark}${item.name}${aTag}${sTag}</strong>`;
        rect.addEventListener('click', () => { selectedItemUid = item.uid; renderInventoryUI(); });
        invGridEl.appendChild(rect);
    });
    for (let e = used; e < MAX_SLOTS; e++) { const c = document.createElement('div'); c.className = 'grid-cell'; c.innerHTML = `<span style="color:#333;">·</span>`; invGridEl.appendChild(c); }

    inspectorActions.innerHTML = '';
    const sel = inventory.find(i => i.uid === selectedItemUid);
    if (!sel) { inspectorDesc.textContent = `Slots used: ${used}/${MAX_SLOTS}. Tap a rectangle to inspect, wear, equip, bottle, or drop.`; return; }
    inspectorDesc.textContent = `${sel.name} (${sel.slots} slots | Est. ${sel.value} Ɍ¥) — ${sel.desc}`;
    const addBtn = (label, fn) => { const b = document.createElement('button'); b.className = 'action-mini-btn'; b.textContent = label; b.onclick = fn; inspectorActions.appendChild(b); };

    if (sel.category === 'armor') addBtn(player.armorUid === sel.uid ? 'TAKE OFF ARMOR' : 'WEAR ARMOR', () => {
        if (player.armorUid === sel.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; }
        else { player.armorUid = sel.uid; player.maxArmor = sel.maxArmor; if (sel.curArmor === undefined) sel.curArmor = sel.maxArmor; player.armor = sel.curArmor; }
        updateHUD(); renderInventoryUI();
    });
    if (sel.key === 'courier_parcel') addBtn('KEEP / BREAK OPEN PARCEL', () => {
        inventory = inventory.filter(i => i.uid !== sel.uid); selectedItemUid = null; addItemToBag('watch'); triggerDeliveryBetrayal('You broke open the courier parcel!'); updateHUD(); renderInventoryUI();
    });
    if (sel.hungerRestore || sel.thirstRestore) addBtn(sel.category === 'liquid' ? 'DRINK' : 'EAT', () => {
        player.hunger = Math.max(0, Math.min(100, player.hunger + (sel.hungerRestore || 0))); player.thirst = Math.max(0, Math.min(100, player.thirst + (sel.thirstRestore || 0)));
        inventory = inventory.filter(i => i.uid !== sel.uid); if (player.equippedId === sel.uid) player.equippedId = null; selectedItemUid = null; updateHUD(); renderInventoryUI();
    });
    if (sel.category === 'phone') addBtn('OPEN SHONE', () => { closeInventory(); openShonePhone(); });
    if (!['ammo', 'parcel', 'armor', 'template'].includes(sel.category)) addBtn(player.equippedId === sel.uid ? 'UNEQUIP' : 'HOLD IN HANDS', () => {
        player.equippedId = (player.equippedId === sel.uid) ? null : sel.uid; updateHUD(); renderInventoryUI();
    });
    if (sel.category === 'solid' || sel.category === 'liquid') {
        const bot = inventory.find(b => b.key === 'bottle5l' && b.storedItems.length < BOTTLE_CAPACITY && (b.storedMode === null || b.storedMode === sel.category));
        if (bot) addBtn(`PUT IN 5L BOTTLE (${bot.storedItems.length}/${BOTTLE_CAPACITY})`, () => {
            bot.storedMode = sel.category; bot.storedItems.push({ ...sel }); inventory = inventory.filter(i => i.uid !== sel.uid); if (player.equippedId === sel.uid) player.equippedId = null; selectedItemUid = bot.uid; updateHUD(); renderInventoryUI();
        });
    }
    if (sel.key === 'bottle5l' && sel.storedItems.length > 0) addBtn('UNPACK 1 ITEM', () => {
        const nxt = sel.storedItems[sel.storedItems.length - 1]; if (getUsedSlots() + nxt.slots > MAX_SLOTS) return;
        sel.storedItems.pop(); if (!sel.storedItems.length) sel.storedMode = null; inventory.push(nxt); updateHUD(); renderInventoryUI();
    });
    addBtn('DROP', () => {
        droppedItems.push({ id: uidCounter++, x: player.x + (Math.random() - 0.5) * 18, y: player.y + (Math.random() - 0.5) * 18, item: { ...sel }, ttlSec: DROPPED_TTL_SEC });
        inventory = inventory.filter(i => i.uid !== sel.uid);
        if (player.equippedId === sel.uid) player.equippedId = null;
        if (player.armorUid === sel.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; }
        selectedItemUid = null; updateHUD(); renderInventoryUI(); showToast(`Dropped ${sel.name} (despawns in 250s).`);
    });
}
document.getElementById('btn-open-inv').addEventListener('click', openInventory);
document.getElementById('close-inv-btn').addEventListener('click', closeInventory);

const craftModal = document.getElementById('craft-modal');
const CRAFT_RECIPES = [
    // Scrap & Solid Templates + Mix & Match Tree
    { a: 'scrap', b: 'scrap_shield', resultKey: 'scrap_template', note: 'Scrap Template — Base chassis for Scrap Armor, Scrap Pistol, or Scrap Shotty' },
    { a: 'scrap_template', b: 'scrap', resultKey: 'scrap_armor', note: 'Scrap Armor — Layered scrap plate protection (+60 Armor)' },
    { a: 'scrap_template', b: 'circuit', resultKey: 'scrap_pistol', note: 'Scrap Pistol — Wired scrap frame firing Pistol Rounds' },
    { a: 'scrap_template', b: 'ore', resultKey: 'scrap_shotty', note: 'Scrap Shotty — Heavy alloy-reinforced pipe shotgun' },
    { a: 'scrap_shield', b: 'ore', resultKey: 'solid_template', note: 'Solid Template — Machined frame for Solid Armor, Solid Pistol, or Solid Rifle' },
    { a: 'solid_template', b: 'ore', resultKey: 'solid_armor', note: 'Solid Armor — Heavy pre-fall ballistic armor (+120 Armor)' },
    { a: 'solid_template', b: 'scrap_pistol', resultKey: 'solid_pistol', note: 'Solid Pistol — Precision-upgraded sidearm' },
    { a: 'solid_template', b: 'circuit', resultKey: 'solid_rifle', note: 'Solid Automatic Rifle — High-rate pre-fall rifle' },
    // Tools, Ammo & Shone
    { a: 'scrap', b: 'scrap', resultKey: 'scrap_knife', note: 'Scrap Knife — Jagged blade for melee defense' },
    { a: 'scrap', b: 'ore', resultKey: 'scrap_shield', note: 'Scrap Shield — Blocks front strikes & crafts Templates' },
    { a: 'ore', b: 'ore', resultKey: 'wall_kit', note: 'Slum Wall Kit — Build solid slum walls' },
    { a: 'scrap', b: 'ration', resultKey: 'ammo_pistol', note: 'Pistol Rounds (x15) — Pressed from Slum Scrap & dry binder' },
    { a: 'scrap', b: 'jerky', resultKey: 'ammo_shotty', note: 'Shotty Shells (x8) — Packed with greased wadding' },
    { a: 'scrap', b: 'tea', resultKey: 'ammo_rifle', note: 'Rifle Rounds (x30) — High-pressure propellant charge' },
    { a: 'circuit', b: 'bottle5l', resultKey: 'shone_crafted', note: 'Jury-Rigged Shone (Worth 200 Ɍ¥)' },
    { a: 'tea', b: 'bottle5l', resultKey: 'water', note: 'Murky Water (1L) — Filtered tea through a 5L bottle' }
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
        const loaded = item.uid === craftSlotA || item.uid === craftSlotB, row = document.createElement('div'); row.className = 'exchange-row';
        row.innerHTML = `<span>${item.name} (${item.slots}s)</span><button class="action-mini-btn">${loaded ? 'LOADED' : 'SELECT'}</button>`;
        row.querySelector('button').onclick = () => { if (!loaded) { if (!craftSlotA) craftSlotA = item.uid; else craftSlotB = item.uid; renderCraftingUI(); } };
        list.appendChild(row);
    });
}
document.getElementById('btn-do-craft').addEventListener('click', () => {
    const a = inventory.find(i => i.uid === craftSlotA), b = inventory.find(i => i.uid === craftSlotB), m = findRecipeMatch(a, b);
    if (!m) { showToast("Pick a valid 2-item combination!"); return; }
    inventory = inventory.filter(i => i.uid !== a.uid && i.uid !== b.uid);
    if (player.equippedId === a.uid || player.equippedId === b.uid) player.equippedId = null;
    if (player.armorUid === a.uid || player.armorUid === b.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; }
    craftSlotA = null; craftSlotB = null; addItemToBag(m.resultKey); updateHUD(); renderCraftingUI();
    showToast(`Crafted ${ITEM_TEMPLATES.find(t => t.key === m.resultKey).name}!`);
});
document.getElementById('btn-clear-craft').addEventListener('click', () => { craftSlotA = null; craftSlotB = null; renderCraftingUI(); });
document.getElementById('btn-open-craft').addEventListener('click', openCrafting);
document.getElementById('close-craft-btn').addEventListener('click', () => craftModal.style.display = 'none');

// 8. SHONE PHONE (DYNAMIC 4-SECTOR SLUMBERMAPS, WEATHER, TRADES, DEALS)
const shoneModal = document.getElementById('shone-modal'), shoneBody = document.getElementById('shone-body');
function openShonePhone() {
    if (!hasShonePhone()) { showToast("You need a Shone phone!"); return; }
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
        const local4 = getLocal4Sectors();
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">SLUMBERMAPS // LOCAL 4 SECTORS (${local4[0].cx},${local4[0].cy})</div>`;
        const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;';
        local4.forEach(d => {
            const here = getDistrictAt(player.x, player.y).key === d.key, box = document.createElement('div');
            box.style.cssText = `padding:7px;border:1px solid ${d.hostile ? '#a84444' : '#4a6b52'};background:${d.hostile ? '#261414' : '#141e17'};font-size:0.74rem;`;
            box.innerHTML = `<strong>${d.name}</strong>${here ? ' [YOU]' : ''}<br><span style="color:${d.hostile ? '#ff8a80' : '#80e27e'};">${d.hostile ? 'HOSTILE SECTOR' : 'NEUTRAL'}</span>`;
            grid.appendChild(box);
        });
        shoneBody.appendChild(grid);
        if (activeDelivery) {
            const box = document.createElement('div'); box.style.cssText = 'padding:8px;border:1px dashed #6ec6ff;background:#131b22;font-size:0.78rem;';
            box.innerHTML = `<strong>ACTIVE ROUTE:</strong> Deliver to <strong>${activeDelivery.targetName}</strong> in <strong>${activeDelivery.targetDistrict}</strong> (${activeDelivery.reward} Ɍ¥).`;
            shoneBody.appendChild(box);
        } else {
            generateContracts();
            const list = document.createElement('div'); list.className = 'exchange-list';
            availableContracts.forEach(c => {
                const r = document.createElement('div'); r.className = 'exchange-row';
                r.innerHTML = `<span><strong>${c.targetName}</strong> (${c.targetDistrict}${c.throughHostile ? ' ⚠' : ''})</span><button class="action-mini-btn">ACCEPT (${c.reward} Ɍ¥)</button>`;
                r.querySelector('button').onclick = () => { if (addItemToBag('courier_parcel')) { activeDelivery = { ...c }; renderShoneTab(); showToast(`Accepted delivery to ${c.targetName}!`); } };
                list.appendChild(r);
            });
            shoneBody.appendChild(list);
        }
    } else if (activeShoneTab === 'trades') {
        shoneBody.innerHTML = `<div style="font-size:0.78rem;color:#888;margin-bottom:6px;">LOCAL SLUM LISTINGS:</div>`;
        const list = document.createElement('div'); list.className = 'exchange-list';
        localTrades.forEach(tr => {
            const tpl = ITEM_TEMPLATES.find(t => t.key === tr.offerKey), row = document.createElement('div'); row.className = 'exchange-row';
            row.innerHTML = `<span><strong>${tpl.name}</strong> — <em>${tr.seller}</em></span><button class="action-mini-btn">BUY ${tr.price} Ɍ¥</button>`;
            row.querySelector('button').onclick = () => { if (player.rubleans < tr.price) return; if (addItemToBag(tr.offerKey)) { player.rubleans -= tr.price; AudioSystem.playSFX('money'); localTrades = localTrades.filter(x => x.id !== tr.id); updateHUD(); renderShoneTab(); } };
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
                if (item.key === 'courier_parcel') triggerDeliveryBetrayal('You auctioned off a courier parcel!');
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

// 9. NPC DIALOGUE & SHOPS
const talkModal = document.getElementById('talk-modal'), talkNpcName = document.getElementById('talk-npc-name'), talkDialogue = document.getElementById('talk-dialogue');
const exchangeSection = document.getElementById('exchange-section'), exchangeSubtitle = document.getElementById('exchange-subtitle'), exchangeList = document.getElementById('exchange-list');

function openCrateStorage(crate) {
    activeCrateProp = crate; talkDialogue.textContent = "Store extra items safely inside your cave.";
    exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'CRATE STASH:'; renderCrateUI(); talkModal.style.display = 'flex';
}
function renderCrateUI() {
    if (!activeCrateProp) return;
    talkNpcName.textContent = `WOODEN STORAGE CRATE (${activeCrateProp.storedItems.length}/12)`; exchangeList.innerHTML = '';
    const pr = document.createElement('div'); pr.className = 'exchange-row'; pr.innerHTML = `<span>Pack Crate into Bag</span><button class="action-mini-btn">PICK UP</button>`;
    pr.querySelector('button').onclick = () => { if (!activeCrateProp.storedItems.length && addItemToBag('storage_crate')) { placedProps = placedProps.filter(p => p.id !== activeCrateProp.id); activeCrateProp = null; talkModal.style.display = 'none'; } };
    exchangeList.appendChild(pr);
    activeCrateProp.storedItems.forEach((it, idx) => { const r = document.createElement('div'); r.className = 'exchange-row'; r.innerHTML = `<span>${it.name}</span><button class="action-mini-btn">TAKE</button>`; r.querySelector('button').onclick = () => { if (getUsedSlots() + it.slots <= MAX_SLOTS) { activeCrateProp.storedItems.splice(idx, 1); inventory.push(it); updateHUD(); renderCrateUI(); } }; exchangeList.appendChild(r); });
    inventory.forEach(it => { const r = document.createElement('div'); r.className = 'exchange-row'; r.innerHTML = `<span>${it.name}</span><button class="action-mini-btn">STASH</button>`; r.querySelector('button').onclick = () => { if (activeCrateProp.storedItems.length < 12) { activeCrateProp.storedItems.push(it); inventory = inventory.filter(i => i.uid !== it.uid); if (player.equippedId === it.uid) player.equippedId = null; if (player.armorUid === it.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; } updateHUD(); renderCrateUI(); } }; exchangeList.appendChild(r); });
}

function brokerPlaceSoldFurniture(npc, item) {
    if (!npc.caveBounds || Math.random() >= 0.45) return;
    const cands = [];
    for (let y = npc.caveBounds.minY; y <= npc.caveBounds.maxY; y++) for (let x = npc.caveBounds.minX; x <= npc.caveBounds.maxX; x++) if (!placedProps.some(p => p.tx === x && p.ty === y)) cands.push({ x, y });
    if (!cands.length) return;
    const s = cands[Math.floor(Math.random() * cands.length)];
    placedProps.push({ id: uidCounter++, tx: s.x, ty: s.y, key: item.key, name: item.name, slots: item.slots, solidBlock: !!item.solidBlock, isStorage: false, lightRadius: item.lightRadius || 0, lightStyle: item.lightStyle || null, storedItems: [], shopOwned: true });
    npc.x = (s.x + 0.5) * TILE_SIZE; npc.y = (s.y + 0.5) * TILE_SIZE; showToast(`${npc.name} placed that ${item.name} in their cave!`);
}

function openNPCDialogue(npc) {
    activeCrateProp = null; talkNpcName.textContent = `${npc.name} [${npc.role}]`;
    if (npc.npcType === 'broker') { talkDialogue.textContent = `"Put your salvage on the counter."`; exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'EXCHANGE COUNTER:'; renderExchangeList(npc); }
    else if (npc.npcType === 'gunshop') { talkDialogue.textContent = `"Don't aim anything funny in here. Solid Armor, guns, and 3-caliber ammo on the rack."`; exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'GUN SHOP:'; renderShopCatalog(['solid_armor', 'scrap_knife', 'scrap_shield', 'scrap_pistol', 'solid_pistol', 'scrap_shotty', 'solid_rifle', 'ammo_pistol', 'ammo_shotty', 'ammo_rifle']); }
    else if (npc.npcType === 'univershop') {
        talkDialogue.textContent = `"Original Shone, Scrap Armor, lamps, candles, food, beds & rounds."`; exchangeSection.style.display = 'block'; exchangeSubtitle.textContent = 'UNIVERSHOP:';
        const k = ['shone_original', 'scrap_armor', 'wall_kit', 'scrap_knife', 'scrap_shield', 'oil_lamp', 'flickering_candle', 'potted_weed', 'water', 'tea', 'ration', 'tincan', 'jerky', 'bottle5l', 'pickaxe', 'sleeping_bag', 'bare_bed', 'ammo_pistol', 'ammo_shotty', 'ammo_rifle'];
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
            const pr = Math.max(25, Math.round((tpl.shopPrice || tpl.value * 1.15) * 0.85)), r = document.createElement('div'); r.className = 'exchange-row';
            r.innerHTML = `<span><strong>${tpl.name}</strong> (${tpl.slots}s)</span><button class="action-mini-btn">BUY ${pr} Ɍ¥</button>`;
            r.querySelector('button').onclick = () => { if (player.rubleans >= pr && addItemToBag(tpl.key)) { player.rubleans -= pr; AudioSystem.playSFX('money'); npc.rareOffers.splice(idx, 1); updateHUD(); renderExchangeList(npc); } };
            exchangeList.appendChild(r);
        });
    }
    inventory.forEach(item => {
        const bonus = item.storedItems ? item.storedItems.reduce((s, x) => s + x.value, 0) : 0, tot = item.value + bonus, r = document.createElement('div'); r.className = 'exchange-row';
        r.innerHTML = `<span>${item.name}${bonus ? ' (+Contents)' : ''}</span><button class="action-mini-btn">SELL ${tot} Ɍ¥</button>`;
        r.querySelector('button').onclick = () => {
            player.rubleans += tot; AudioSystem.playSFX('money'); inventory = inventory.filter(i => i.uid !== item.uid);
            if (player.equippedId === item.uid) player.equippedId = null; if (player.armorUid === item.uid) { player.armorUid = null; player.armor = 0; player.maxArmor = 0; }
            if (item.key === 'courier_parcel') triggerDeliveryBetrayal('You sold a courier parcel to a broker!');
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
        r.querySelector('button').onclick = () => { if (player.rubleans >= tpl.shopPrice && addItemToBag(tpl.key)) { player.rubleans -= tpl.shopPrice; AudioSystem.playSFX('money'); updateHUD(); showToast(`Purchased ${tpl.name}!`); } else if (player.rubleans < tpl.shopPrice) showToast(`Need ${tpl.shopPrice} Ɍ¥!`); };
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
        r.querySelector('button').onclick = () => { talkModal.style.display = 'none'; gameActive = false; cancelAnimationFrame(gameAnimId); gameLayer.style.display = 'none'; menuLayer.style.display = 'block'; AudioSystem.playTrack('menu'); showToast(`VICTORY! Kien paid 50,000 Rubleans and escaped the slums!`); };
        exchangeList.appendChild(r);
    } else talkDialogue.textContent = `"UPLINK LOCKED: ${player.rubleans.toLocaleString()} / 50,000 Rubleans."`;
    talkModal.style.display = 'flex';
}
document.getElementById('close-talk-btn').addEventListener('click', () => { activeCrateProp = null; talkModal.style.display = 'none'; });

// 10. SIMULATION & RENDERING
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
worldCanvas.addEventListener('mousemove', e => { if (gameActive && selectedUIMode === 'PC UI') { const r = worldCanvas.getBoundingClientRect(); player.angle = Math.atan2((e.clientY - r.top) - worldCanvas.height / 2, (e.clientX - r.left) - worldCanvas.width / 2); } });
worldCanvas.addEventListener('mousedown', () => { if (gameActive && selectedUIMode === 'PC UI' && ![invModal, talkModal, craftModal, shoneModal].some(m => m.style.display === 'flex')) primaryHandAction(); });

const joyZone = document.getElementById('joystick-zone'), joyKnob = document.getElementById('joystick-knob'); let joyId = null;
joyZone.addEventListener('touchstart', e => { e.preventDefault(); joyId = e.changedTouches[0].identifier; });
joyZone.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyId) { const r = joyZone.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy); if (d > 38) { dx = (dx / d) * 38; dy = (dy / d) * 38; } joyKnob.style.transform = `translate(${dx}px,${dy}px)`; joyVec = { x: dx / 38, y: dy / 38 }; if (d > 6) player.angle = Math.atan2(dy, dx); } });
const resetJoy = () => { joyId = null; joyVec = { x: 0, y: 0 }; joyKnob.style.transform = 'translate(0,0)'; };
joyZone.addEventListener('touchend', resetJoy); joyZone.addEventListener('touchcancel', resetJoy);
document.getElementById('mob-btn-interact').addEventListener('click', interactNearby);
document.getElementById('mob-btn-dig').addEventListener('click', primaryHandAction);

const isWallAt = (px, py) => { const t = getTile(worldToTile(px), worldToTile(py)); return t === 1 || t === 2; };
const isSolidCollisionAt = (px, py) => isWallAt(px, py) || placedProps.some(p => p.solidBlock && p.tx === worldToTile(px) && p.ty === worldToTile(py));

function damagePlayer(amount, sourceAngle) {
    let dmg = amount;
    const eq = inventory.find(i => i.uid === player.equippedId);
    if (eq && eq.category === 'shield' && sourceAngle !== undefined) {
        const diff = Math.abs(Math.atan2(Math.sin(sourceAngle - player.angle), Math.cos(sourceAngle - player.angle)));
        if (diff > Math.PI * 0.45) { dmg *= 0.15; showToast("Scrap Shield deflected the strike!"); }
    }
    const arm = inventory.find(i => i.uid === player.armorUid);
    if (arm && player.armor > 0) {
        const absorbed = Math.min(player.armor, dmg * (arm.absorb || 0.45));
        player.armor -= absorbed; arm.curArmor = player.armor; dmg -= absorbed;
        if (player.armor <= 0) { showToast(`${arm.name} broke!`); inventory = inventory.filter(i => i.uid !== arm.uid); player.armorUid = null; player.maxArmor = 0; }
    }
    player.health = Math.max(0, player.health - dmg);
}

function renderWorld(now) {
    if (!gameActive) return;
    if (worldCanvas.width !== window.innerWidth || worldCanvas.height !== window.innerHeight) { worldCanvas.width = window.innerWidth; worldCanvas.height = window.innerHeight; }
    const w = worldCanvas.width, h = worldCanvas.height, tNow = now || performance.now(), dt = Math.min(0.25, (tNow - lastWeatherTick) / 1000);
    lastWeatherTick = tNow;

    if (!weatherState.activeType) { if ((weatherState.countdownSec -= dt) <= 0) triggerWeatherEvent(); }
    else { weatherState.activeRemainingSec -= dt; weatherState.seepProgress = Math.min(1, weatherState.seepProgress + dt / 18); if (weatherState.activeRemainingSec <= 0) endWeatherEvent(); }
    for (let i = droppedItems.length - 1; i >= 0; i--) if ((droppedItems[i].ttlSec -= dt) <= 0) droppedItems.splice(i, 1);
    for (let i = myPostedDeals.length - 1; i >= 0; i--) if ((myPostedDeals[i].timerSec -= dt) <= 0) { const d = myPostedDeals.splice(i, 1)[0]; player.rubleans += d.price; AudioSystem.playSFX('money'); showToast(`SHONE DEAL SOLD! +${d.price} Ɍ¥!`); }

    if (![invModal, talkModal, craftModal, shoneModal].some(m => m.style.display === 'flex')) {
        let vx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0), vy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
        if (Math.abs(joyVec.x) > 0.1 || Math.abs(joyVec.y) > 0.1) { vx = joyVec.x; vy = joyVec.y; } else if (vx || vy) { const l = Math.hypot(vx, vy); vx /= l; vy /= l; }
        const moving = !!(vx || vy); AudioSystem.setWalking(moving);
        const nx = player.x + vx * player.speed, ny = player.y + vy * player.speed, r = player.radius - 2;
        if (!isSolidCollisionAt(nx - r, player.y - r) && !isSolidCollisionAt(nx + r, player.y + r)) player.x = nx;
        if (!isSolidCollisionAt(player.x - r, ny - r) && !isSolidCollisionAt(player.x + r, ny + r)) player.y = ny;

        player.hunger = Math.max(0, player.hunger - (moving ? 0.008 : 0.003)); player.thirst = Math.max(0, player.thirst - (moving ? 0.012 : 0.005));
        player.speed = (player.hunger === 0 || player.thirst === 0) ? 2.0 : player.baseSpeed;
        if (player.hunger === 0 || player.thirst === 0) player.health = Math.max(0, player.health - 2.6 * dt);

        const dist = getDistrictAt(player.x, player.y), zone = getCurrentZoneType();
        const inActiveDensity = weatherState.activeType === 'DENSITY' && dist.key === weatherState.targetSectorKey && zone !== 'warm_cave';
        if (inActiveDensity && weatherState.seepProgress > 0.25) player.health = Math.max(0, player.health - (3.4 * weatherState.seepProgress) * dt);
        if (player.swingTimer > 0) player.swingTimer--; if (player.fireCooldown > 0) player.fireCooldown--;

        for (let i = bullets.length - 1; i >= 0; i--) {
            const b = bullets[i]; b.x += b.vx; b.y += b.vy; let hit = false;
            if (b.fromPlayer) {
                for (let j = npcs.length - 1; j >= 0; j--) if (Math.hypot(npcs[j].x - b.x, npcs[j].y - b.y) < 16) { npcRetaliate(npcs[j], b.damage || 35); hit = true; break; }
            } else if (Math.hypot(player.x - b.x, player.y - b.y) < player.radius) { damagePlayer(b.damage || 14, Math.atan2(b.vy, b.vx)); hit = true; }
            if (hit || --b.life <= 0 || isWallAt(b.x, b.y)) bullets.splice(i, 1);
        }

        npcs.forEach(npc => {
            const dToP = Math.hypot(player.x - npc.x, player.y - npc.y);
            if (dToP > TILE_SIZE * 42) return;
            if (npc.hostile && dToP < 260) {
                npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x);
                if (dToP > 28) {
                    const cx = npc.x + Math.cos(npc.angle) * 2.15, cy = npc.y + Math.sin(npc.angle) * 2.15;
                    if (!isSolidCollisionAt(cx - 12, cy - 12) && !isSolidCollisionAt(cx + 12, cy + 12)) { npc.x = cx; npc.y = cy; }
                } else if (--npc.attackCd <= 0) { npc.attackCd = 45; damagePlayer(14, npc.angle); }
                return;
            }
            if (dToP < TILE_SIZE * 1.15) { npc.angle = Math.atan2(player.y - npc.y, player.x - npc.x); return; }
            if (--npc.moveTimer <= 0) { npc.isMoving = npc.npcType === 'wanderer' ? Math.random() < 0.78 : Math.random() < 0.45; npc.moveTimer = 60 + Math.floor(Math.random() * 90); npc.angle = Math.random() * 6.283; }
            if (!npc.isMoving) return;
            const spd = npc.npcType === 'wanderer' ? 1.15 : 0.65, tx = npc.x + Math.cos(npc.angle) * spd, ty = npc.y + Math.sin(npc.angle) * spd;
            const gt = getTile(worldToTile(tx), worldToTile(ty));
            if ((npc.npcType === 'wanderer' ? gt === 0 : (gt === 5 || gt === 8)) && !isSolidCollisionAt(tx - 12, ty - 12) && !isSolidCollisionAt(tx + 12, ty + 12)) { npc.x = tx; npc.y = ty; }
            else { npc.angle += 1.57; npc.moveTimer = 25; }
        });

        if (player.health <= 0) { handlePlayerDeath(inActiveDensity ? 'Engulfed by Density Fog' : 'Slum Hazards'); return; }
    } else AudioSystem.setWalking(false);

    if (tNow - lastBirdCheckTime >= 1000) {
        lastBirdCheckTime = tNow;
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

    const camX = player.x - w / 2, camY = player.y - h / 2, zone = getCurrentZoneType(), dist = getDistrictAt(player.x, player.y);
    const seep = (weatherState.activeType === 'DENSITY' && dist.key === weatherState.targetSectorKey) ? weatherState.seepProgress : 0;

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

    const sc = Math.floor(camX / TILE_SIZE), ec = Math.ceil((camX + w) / TILE_SIZE);
    const sr = Math.floor(camY / TILE_SIZE), er = Math.ceil((camY + h) / TILE_SIZE);
    for (let r = sr; r <= er; r++) for (let c = sc; c <= ec; c++) {
        const sx = c * TILE_SIZE - camX, sy = r * TILE_SIZE - camY, tile = getTile(c, r);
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
        if (p.tx < sc || p.tx > ec || p.ty < sr || p.ty > er) return;
        const sx = p.tx * TILE_SIZE - camX, sy = p.ty * TILE_SIZE - camY, cx = sx + 22, cy = sy + 22;
        if (p.key === 'worn_rug') { wCtx.fillStyle = '#59332b'; wCtx.fillRect(sx + 4, sy + 7, 36, 30); }
        else if (p.key === 'scrap_table') { wCtx.fillStyle = '#52493f'; wCtx.fillRect(sx + 5, sy + 8, 34, 28); }
        else if (p.key === 'slum_chair') { wCtx.fillStyle = '#474c52'; wCtx.fillRect(cx - 8, cy - 8, 16, 16); }
        else if (p.key === 'storage_crate') { wCtx.fillStyle = '#634729'; wCtx.fillRect(sx + 6, sy + 6, 32, 32); }
        else if (p.key === 'oil_lamp') { wCtx.fillStyle = '#ffd97d'; wCtx.beginPath(); wCtx.arc(cx, cy - 1, 4, 0, 6.283); wCtx.fill(); }
        else if (p.key === 'flickering_candle') { wCtx.fillStyle = '#ffae34'; wCtx.beginPath(); wCtx.arc(cx, cy - 3, 2.8, 0, 6.283); wCtx.fill(); }
        else if (p.key === 'potted_weed') { wCtx.fillStyle = '#6b7075'; wCtx.fillRect(cx - 5, cy, 10, 8); wCtx.strokeStyle = '#678c62'; wCtx.beginPath(); wCtx.moveTo(cx, cy); wCtx.lineTo(cx - 5, cy - 7); wCtx.moveTo(cx, cy); wCtx.lineTo(cx + 5, cy - 6); wCtx.stroke(); }
        if (p.lightRadius) { const g = wCtx.createRadialGradient(cx, cy, 4, cx, cy, p.lightRadius); g.addColorStop(0, 'rgba(255,195,95,0.32)'); g.addColorStop(1, 'rgba(255,150,50,0)'); wCtx.fillStyle = g; wCtx.beginPath(); wCtx.arc(cx, cy, p.lightRadius, 0, 6.283); wCtx.fill(); }
    });

    droppedItems.forEach(d => {
        const dx = d.x - camX, dy = d.y - camY; if (dx < -40 || dx > w + 40 || dy < -40 || dy > h + 40) return;
        wCtx.fillStyle = '#d4b46a'; wCtx.strokeStyle = '#111'; wCtx.lineWidth = 1.5; wCtx.fillRect(dx - 6, dy - 6, 12, 12); wCtx.strokeRect(dx - 6, dy - 6, 12, 12);
        if (Math.hypot(d.x - player.x, d.y - player.y) < TILE_SIZE * 1.2) { wCtx.fillStyle = '#fff'; wCtx.font = '10px "Courier New", monospace'; wCtx.textAlign = 'center'; wCtx.fillText(`[E] ${d.item.name}`, dx, dy - 11); }
    });

    npcs.forEach(npc => {
        const nx = npc.x - camX, ny = npc.y - camY; if (nx < -60 || nx > w + 60 || ny < -60 || ny > h + 60) return;
        drawCircleChar(nx, ny, 14, npc.angle, npc.color, false);
        wCtx.fillStyle = npc.hostile ? '#ff8a80' : '#e2e2e2'; wCtx.font = 'bold 11px "Courier New", monospace'; wCtx.textAlign = 'center'; wCtx.fillText(npc.name, nx, ny - 22);
    });

    wCtx.fillStyle = '#ffdf73'; bullets.forEach(b => { wCtx.beginPath(); wCtx.arc(b.x - camX, b.y - camY, 2.5, 0, 6.283); wCtx.fill(); });

    const grad = wCtx.createRadialGradient(w / 2, h / 2, 25, w / 2, h / 2, maxDist);
    if (isWarm) { grad.addColorStop(0, 'rgba(255,185,110,0.11)'); grad.addColorStop(1, 'rgba(24,20,17,0.85)'); }
    else if (seep > 0) { grad.addColorStop(0, `rgba(135,45,35,${0.08 + seep * 0.35})`); grad.addColorStop(1, `rgba(95,30,25,0.98)`); }
    else { grad.addColorStop(0, `rgba(${dist.fogRgb},0.06)`); grad.addColorStop(1, `rgba(${dist.fogRgb},0.97)`); }
    wCtx.fillStyle = grad; wCtx.fillRect(0, 0, w, h); wCtx.restore();

    if (activeDelivery) {
        const tx = activeDelivery.x - camX, ty = activeDelivery.y - camY, ang = Math.atan2(ty - h / 2, tx - w / 2);
        wCtx.save(); wCtx.strokeStyle = 'rgba(110, 198, 255, 0.65)'; wCtx.lineWidth = 2; wCtx.setLineDash([6, 8]);
        wCtx.beginPath(); wCtx.moveTo(w / 2, h / 2); wCtx.lineTo(tx, ty); wCtx.stroke(); wCtx.setLineDash([]);
        wCtx.translate(w / 2 + Math.cos(ang) * 44, h / 2 + Math.sin(ang) * 44); wCtx.rotate(ang); wCtx.fillStyle = '#6ec6ff';
        wCtx.beginPath(); wCtx.moveTo(8, 0); wCtx.lineTo(-6, -5); wCtx.lineTo(-6, 5); wCtx.closePath(); wCtx.fill(); wCtx.restore();
    }

    drawCircleChar(w / 2, h / 2, player.radius, player.angle, '#dedede', true);

    if (zone === 'street') {
        birds.forEach(b => {
            const reach = 28 * b.scale, back = (-8 - Math.sin(b.flap) * 9) * b.scale;
            wCtx.save(); wCtx.translate(b.sx, b.sy); wCtx.rotate(b.angle); wCtx.scale(b.scale, b.scale);
            wCtx.fillStyle = '#141619'; wCtx.strokeStyle = '#7e8790'; wCtx.lineWidth = 1.4;
            wCtx.beginPath(); wCtx.moveTo(16, 0); wCtx.quadraticCurveTo(5, -4, back, -reach); wCtx.lineTo(-11, -3); wCtx.lineTo(-22, -7); wCtx.lineTo(-19, 0); wCtx.lineTo(-22, 7); wCtx.lineTo(-11, 3); wCtx.quadraticCurveTo(5, 4, back, reach); wCtx.closePath(); wCtx.fill(); wCtx.stroke(); wCtx.restore();
        });
        if (weatherState.activeType === 'RAIN' && dist.key === weatherState.targetSectorKey) {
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
    const arm = isP ? inventory.find(i => i.uid === player.armorUid) : null;
    if (eq && eq.category === 'shield') { wCtx.strokeStyle = '#9aa5b1'; wCtx.lineWidth = 4; wCtx.beginPath(); wCtx.arc(4, 0, rad + 6, -0.95, 0.95); wCtx.stroke(); }
    if (eq && eq.category === 'melee') { wCtx.fillStyle = '#cfd8dc'; wCtx.fillRect(rad + 2 + sw, 4, 12, 3); }
    wCtx.fillStyle = col; wCtx.strokeStyle = '#111'; wCtx.lineWidth = 2;
    wCtx.beginPath(); wCtx.arc(6, -rad - 3, 4.5, 0, 6.283); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(6 + sw, rad + 3, 4.5, 0, 6.283); wCtx.fill(); wCtx.stroke();
    wCtx.beginPath(); wCtx.arc(0, 0, rad, 0, 6.283); wCtx.fill(); wCtx.stroke();
    if (arm) { wCtx.strokeStyle = arm.key === 'solid_armor' ? '#6ec6ff' : '#9aa5b1'; wCtx.lineWidth = 3; wCtx.beginPath(); wCtx.arc(0, 0, rad - 3, 0, 6.283); wCtx.stroke(); }
    wCtx.restore();
}

function launchSandbox(fromSave) {
    AudioSystem.stopAll(); menuLayer.style.display = 'none'; gameLayer.style.display = 'block';
    document.getElementById('mobile-controls').style.display = selectedUIMode === 'MOBILE UI' ? 'block' : 'none';
    if (fromSave && loadSavedProgress()) showToast("Woke up from saved sleep!");
    else { initNewInfiniteWorld(); showToast("Infinite Slums loaded! Forge Scrap/Solid Templates, reach 50,000 Ɍ¥ & ascend."); }
    lastWeatherTick = performance.now(); gameActive = true; checkKienAge();
    cancelAnimationFrame(gameAnimId); gameAnimId = requestAnimationFrame(renderWorld);
}

btnOffline.addEventListener('click', () => launchSandbox(false));
btnContinue.addEventListener('click', () => launchSandbox(true));
document.getElementById('btn-back-menu').addEventListener('click', () => { gameActive = false; AudioSystem.setWalking(false); cancelAnimationFrame(gameAnimId); gameLayer.style.display = 'none'; menuLayer.style.display = 'block'; refreshContinueButton(); AudioSystem.playTrack('menu'); });
