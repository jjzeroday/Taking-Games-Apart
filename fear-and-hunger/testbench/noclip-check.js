// The check of no-clip and fast walk (blog post 3).
// It runs the game's real movement and save code through game.js (the real
// engine and every plugin the game has switched on) against the real maps.
//
// Maps are loaded with their tiles only. The few events the tests need are
// made by hand, so each test controls exactly what is standing where. The one
// exception is the last part: the doors that are "locked from the other side"
// are the maps' own door events.
//
// Keys are not pressed here, because the page is a stand-in. FHX.noclip() with
// no value is the same call the Insert key makes.
//
// Usage: node noclip-check.js "<path to the game>\www"      (takes about ten seconds)
'use strict';
const fs = require('fs');
const path = require('path');
const { sandbox: S, run, failed } = require('./game.js');
const FHX = S.FHX;
const www = process.argv[2];

console.log('plugins crashed while loading: ' + (failed.join(' | ') || 'none'));

// The game sets up its keyboard when it opens its window, which never happens
// here. Movement asks "is Ctrl held?", so give it the game's own empty keyboard.
S.Input.clear();

// Helpers defined inside the game, so the arrays they make are the game's own.
run(`
function __useMap(id, mapData) {
    $dataMap = mapData;
    $gameMap._mapId = id;
    $gameMap._tilesetId = mapData.tilesetId;
    $gameMap._events = [];
    $gameMap.refreshTileEvents();
}
// A bare event with a chosen trigger and priority. start() only counts calls.
function __testEvent(x, y, trigger, priority) {
    var ev = Object.create(Game_Event.prototype);
    Game_Character.prototype.initialize.call(ev);
    ev._mapId = $gameMap._mapId; ev._eventId = 1; ev._pageIndex = 0; ev._erased = false;
    ev._trigger = trigger; ev._priorityType = priority; ev._through = false;
    ev.started = 0;
    ev.start = function () { this.started++; };
    ev.setPosition(x, y);
    $gameMap._events = [null, ev];
    $gameMap.refreshTileEvents();
    return ev;
}
function __list() { return Array.prototype.slice.call(arguments); }
`);
const useMap = run('__useMap'), testEvent = run('__testEvent'), list = run('__list');
const parse = run('JSON.parse');
const data = name => parse(fs.readFileSync(path.join(www, 'data', name), 'utf8'));
const P = () => S.$gamePlayer;

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}

// --- 1. every one-tile step on every map, with no-clip off and on -----------------
const mapFiles = fs.readdirSync(path.join(www, 'data')).filter(f => /^Map\d+\.json$/.test(f));
let steps = 0, offMap = 0, blockedNormal = 0, blockedNoclip = 0, offMapAllowed = 0;
let spot = null;   // two floor tiles next to a wall, for the event tests
for (const file of mapFiles) {
    const id = Number(file.match(/\d+/)[0]);
    const map = data(file);
    if (!map || !map.width) continue;
    useMap(id, map);
    const player = P(), gm = S.$gameMap;
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            for (const d of [2, 4, 6, 8]) {
                const x2 = gm.roundXWithDirection(x, d), y2 = gm.roundYWithDirection(y, d);
                FHX.state.noclip = false;
                const normal = player.canPass(x, y, d);
                FHX.state.noclip = true;
                const noclip = player.canPass(x, y, d);
                if (!gm.isValid(x2, y2)) {
                    offMap++;
                    if (normal || noclip) offMapAllowed++;
                } else {
                    steps++;
                    if (!normal) blockedNormal++;
                    if (!noclip) blockedNoclip++;
                }
            }
            FHX.state.noclip = false;
            if (!spot && x + 2 < map.width) {
                if (player.canPass(x, y, 6) && player.canPass(x + 1, y, 4) && !player.canPass(x + 1, y, 6)) {
                    spot = { file, id, map, ax: x, bx: x + 1, cx: x + 2, y };
                }
            }
        }
    }
}
FHX.state.noclip = false;
console.log('maps scanned: ' + mapFiles.length);
console.log('one-tile steps that stay on the map: ' + steps + ', steps that would leave the map: ' + offMap);
console.log('blocked with no-clip off: ' + blockedNormal + ' (' + (100 * blockedNormal / steps).toFixed(1) + '%)');
check('steps on the map still blocked with no-clip on', blockedNoclip, 0);
check('steps off the map allowed (either mode)', offMapAllowed, 0);
check("the game's own flag after all of that", P()._through, false);

// --- 2. the switch ----------------------------------------------------------------
check('at start: answer / game flag', [P().isThrough(), P()._through], [false, false]);
FHX.noclip();
check('Insert call: switch / answer / game flag', [FHX.state.noclip, P().isThrough(), P()._through], [true, true, false]);
P().setThrough(true); P().setThrough(false);     // what the Caverns do: flag on, three steps, flag off
check("the game's own flag on then off while no-clip is on: answer / game flag", [P().isThrough(), P()._through], [true, false]);
run('$gamePlayer = new Game_Player();');         // what starting or loading a game does
check('a fresh player object: answer / game flag', [P().isThrough(), P()._through], [true, false]);
FHX.noclip();
check('Insert call again: switch / answer / game flag', [FHX.state.noclip, P().isThrough(), P()._through], [false, false, false]);
P().setThrough(true);
check('no-clip off, the game turns its own flag on: answer', P().isThrough(), true);
FHX.noclip(); FHX.noclip();
check('no-clip switched on and off meanwhile: answer / game flag (left alone)', [P().isThrough(), P()._through], [true, true]);
P().setThrough(false);
check('the game turns its own flag off: answer', P().isThrough(), false);

// --- 3. the save ------------------------------------------------------------------
const tidy = text => text.replace(/"@c":\d+,?/g, '');     // object ids that change on every save
const savedOff = S.JsonEx.stringify(P());
FHX.noclip();                                             // on
const savedOn = S.JsonEx.stringify(P());
// The player's own flag is the top-level one. Followers inside it are always through.
check("the player's own flag in a save made with no-clip on", JSON.parse(savedOn)._through, false);
check('the saved player is identical with no-clip on and off', tidy(savedOn) === tidy(savedOff), true);
FHX.noclip();                                             // off
S.$gamePlayer = S.JsonEx.parse(savedOn);                  // load the save made with it on
check('load that save with no-clip off: answer / game flag / is a player',
    [P().isThrough(), P()._through, P() instanceof S.Game_Player], [false, false, true]);
FHX.noclip();
S.$gamePlayer = S.JsonEx.parse(savedOn);
check('load it with no-clip on: answer / game flag', [P().isThrough(), P()._through], [true, false]);
FHX.noclip();

// --- 4. what it does to events ----------------------------------------------------
if (!spot) throw new Error('no floor-next-to-wall spot found');
console.log('event tests on ' + spot.file + ' "' + ((S.$dataMapInfos[spot.id] || {}).name || '?') + '": floor ' +
    JSON.stringify([spot.ax, spot.y]) + ', floor ' + JSON.stringify([spot.bx, spot.y]) + ', wall ' + JSON.stringify([spot.cx, spot.y]));
useMap(spot.id, spot.map);
const place = (x, noclip) => { P().setPosition(x, spot.y); P().setDirection(6); FHX.state.noclip = noclip; };
const ACTION = 0, TOUCH_PLAYER = 1, TOUCH_EVENT = 2, BELOW = 0, SAME = 1;

for (const noclip of [false, true]) {
    const tag = noclip ? '[no-clip ON ] ' : '[no-clip off] ';

    let ev = testEvent(spot.ax, spot.y, TOUCH_EVENT, SAME);
    place(spot.bx, noclip);
    ev.moveStraight(6);
    check(tag + 'an enemy steps into you on open floor: it moved / fight started',
        [ev.isMovementSucceeded(), ev.started], noclip ? [true, 0] : [false, 1]);

    ev = testEvent(spot.bx, spot.y, TOUCH_PLAYER, SAME);
    place(spot.ax, noclip);
    P().moveStraight(6);
    P().checkEventTriggerHere(list(TOUCH_PLAYER, TOUCH_EVENT));
    check(tag + 'you walk into a same-level touch event: you moved / it started',
        [P().x === spot.bx, ev.started], noclip ? [true, 0] : [false, 1]);

    ev = testEvent(spot.bx, spot.y, TOUCH_PLAYER, BELOW);
    place(spot.ax, noclip);
    P().moveStraight(6);
    P().checkEventTriggerHere(list(TOUCH_PLAYER, TOUCH_EVENT));
    check(tag + 'you step onto a floor-level touch event: you moved / it started', [P().x === spot.bx, ev.started], [true, 1]);

    ev = testEvent(spot.bx, spot.y, TOUCH_PLAYER, SAME);
    place(spot.ax, noclip);
    P().checkEventTriggerThere(list(ACTION, TOUCH_PLAYER, TOUCH_EVENT));
    check(tag + 'action button facing a same-level touch event: it started', ev.started, 1);
}

let ev = testEvent(spot.bx, spot.y, TOUCH_EVENT, SAME);
place(spot.cx, true);
ev.moveStraight(6);
check('[no-clip ON ] you stand inside a wall and an enemy steps at it: it moved / fight started',
    [ev.isMovementSucceeded(), ev.started], [false, 1]);
S.$gameMap._events = [];
S.$gameMap.refreshTileEvents();

P().moveStraight(4);                                      // walk out of the wall, no-clip still on
check('[no-clip ON ] step out of the wall onto floor', [P().x, P().y], [spot.bx, spot.y]);
place(spot.cx, false);
check('[no-clip off] standing inside a wall: directions you can step', [2, 4, 6, 8].filter(d => P().canPass(spot.cx, spot.y, d)), []);
check("the game's own flag at the end", P()._through, false);

// --- 5. fast walk -----------------------------------------------------------------
const walk = P().distancePerFrame();
FHX.fast(true);
const fast = P().distancePerFrame();
FHX.fast(false);
check('fast walk: tiles per frame off / on / ratio', [walk, fast, fast / walk], [1 / 16, 1 / 8, 2]);

// --- 6. the doors that are "locked from the other side" ---------------------------
// Each door's first command asks which way the player is facing:
// 111 [6, -1, d] means "IF the player is facing d".
run(`
function __realEvent(mapId, eventId) {
    var ev = new Game_Event(mapId, eventId);
    $gameMap._events = [];
    $gameMap._events[eventId] = ev;
    $gameMap.refreshTileEvents();
    return ev;
}
`);
const realEvent = run('__realEvent');
const LOCKED = 'The door is locked from the other side.';

// Plays a page until its first text box and returns the text.
function firstText(page, eventId) {
    S.$gameMessage.clear();
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(page.list, eventId);
    for (let i = 0; i < 1000 && interpreter.isRunning() && !S.$gameMessage.isBusy(); i++) interpreter.update();
    const text = S.$gameMessage.allText();
    S.$gameMessage.clear();
    return text;
}

const doors = { found: 0, mapAllows: 0, blocked: 0, saysLocked: 0, walked: 0, pressed: 0, saysUnlocked: 0, forced: 0 };
for (const file of mapFiles) {
    const id = Number(file.match(/\d+/)[0]);
    const map = data(file);
    for (const e of (map.events || [])) {
        if (!e || !e.pages[0].list.some(c => c.code === 401 && c.parameters[0] === LOCKED)) continue;
        const page = e.pages[0], ask = page.list[0];
        if (ask.code !== 111 || ask.parameters[0] !== 6 || ask.parameters[1] !== -1) continue;
        doors.found++;
        if (page.list.some(c => c.code === 102 && c.parameters[0][0] === 'Force the door open')) doors.forced++;

        useMap(id, map);
        const door = realEvent(id, e.id), gm = S.$gameMap;
        const open = ask.parameters[2], shut = 10 - open;     // facing "open" unlocks it
        const nearX = gm.roundXWithDirection(e.x, open), nearY = gm.roundYWithDirection(e.y, open);   // the locked side
        const farX = gm.roundXWithDirection(e.x, shut), farY = gm.roundYWithDirection(e.y, shut);     // the other side

        FHX.state.noclip = false;
        if (P().isMapPassable(nearX, nearY, shut)) doors.mapAllows++;
        if (!P().canPass(nearX, nearY, shut)) doors.blocked++;
        P().setPosition(nearX, nearY); P().setDirection(shut);
        if (firstText(page, e.id) === LOCKED) doors.saysLocked++;

        FHX.state.noclip = true;
        if (P().canPass(nearX, nearY, shut)) doors.walked++;
        P().setPosition(farX, farY); P().setDirection(open);  // through it, and turned round
        P().checkEventTriggerThere(list(ACTION, TOUCH_PLAYER, TOUCH_EVENT));
        if (door.isStarting()) doors.pressed++;
        door.clearStartingFlag();
        if (firstText(page, e.id) === 'You unlocked the door.') doors.saysUnlocked++;
        FHX.state.noclip = false;
    }
}
S.$gameMap._events = [];
S.$gameMap.refreshTileEvents();
check('doors that say "' + LOCKED + '"', doors.found, 10);
check('[no-clip off] from the locked side: the map allows the step / the door blocks it / it says so',
    [doors.mapAllows, doors.blocked, doors.saysLocked], [10, 10, 10]);
check('[no-clip ON ] you walk through / the action button starts it from the far side / it says "You unlocked the door."',
    [doors.walked, doors.pressed, doors.saysUnlocked], [10, 10, 10]);
check('doors that offer "Force the door open"', doors.forced, 5);

console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
