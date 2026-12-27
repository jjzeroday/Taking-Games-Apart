// The check of the plugin's map.
// It goes to every level through game.js (the real engine and every plugin
// the game has switched on) and compares the plugin's map with what the game
// itself does there:
//
//   1. Floor. From every spot the game can put the player on a level, it
//      takes every step the game's own movement test allows. Each tile it
//      gets to must be floor on the map. Then every tile of every level is
//      put to the game's own "can a step start here?" test, and the map must
//      agree on each one.
//   2. Reach. It stands the player on the floor around every event and asks
//      the game's own button and touch code what starts. An event the player
//      can start must not be left off the map.
//   3. Marks. It plays every event through the game's own interpreter and
//      watches what happens: the player is sent somewhere, a fight starts, an
//      item is handed over. The mark on that event must say so, by name.
//   4. Closed ways out. For every page that would send the player somewhere
//      but is not the page its event is on, it meets that page's conditions
//      (turns the switch on, hands over the key) and lets the game pick the
//      page again. The map must have shown it closed before and open after.
//   5. Change. It empties a chest and moves an enemy, and the map must follow.
//
// The page is a stand-in here, so nothing is drawn. FHX.map() returns the
// data the drawing is made from.
//
// Usage: node map-check.js "<path to the game>\www"      (takes about half a minute)
'use strict';
const fs = require('fs');
const path = require('path');
const { sandbox: S, run, failed } = require('./game.js');
const FHX = S.FHX;
const www = process.argv[2];

console.log('plugins crashed while loading: ' + (failed.join(' | ') || 'none'));
if (typeof FHX.map !== 'function') {
    console.log('FAIL the plugin in the game folder has no map. Run the install script again, then this check.');
    process.exit(1);
}

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}
// A list that should be empty. A long one is cut short when printed.
function none(label, list) {
    check(label, list.length > 6 ? list.slice(0, 6).concat('and ' + (list.length - 6) + ' more') : list, []);
}

// The game sets up its keyboard when it opens its window, which never happens
// here. Movement asks "is Ctrl held?", so give it the game's own empty keyboard.
S.Input.clear();

// --- the game's data, read the plain way ---------------------------------------
const read = name => JSON.parse(fs.readFileSync(path.join(www, 'data', name), 'utf8'));
const parse = run('JSON.parse');   // the game's own arrays, for what the game is handed
const mapFile = id => 'Map' + String(id).padStart(3, '0') + '.json';
const mapInfos = read('MapInfos.json');
const commonEvents = read('CommonEvents.json');
const mapIds = mapInfos.filter(m => m && fs.existsSync(path.join(www, 'data', mapFile(m.id)))).map(m => m.id);
const maps = {};
mapIds.forEach(id => { maps[id] = read(mapFile(id)); });
const mapName = id => mapInfos[id] && mapInfos[id].name ? mapInfos[id].name : 'map ' + id;

const COMMON_EVENT = 117, TRANSFER = 201, EQUIP = 319, SAVE_SCREEN = 352, GAME_OVER = 353;
const isGain = c => [126, 127, 128].includes(c.code) && c.parameters[1] === 0;

// Every spot the game can put the player: where a new game starts, and where
// every "transfer player" step in the game leads. map id: list of [x, y].
const arrivals = {};
function arrival(id, x, y) { (arrivals[id] = arrivals[id] || []).push([x, y]); }
function arrivalsIn(list) {
    list.forEach(c => {
        if (c.code === TRANSFER && c.parameters[0] === 0) arrival(c.parameters[1], c.parameters[2], c.parameters[3]);
    });
}
const system = read('System.json');
arrival(system.startMapId, system.startX, system.startY);
mapIds.forEach(id => maps[id].events.forEach(e => e && e.pages.forEach(p => arrivalsIn(p.list))));
commonEvents.forEach(ce => ce && arrivalsIn(ce.list));
read('Troops.json').forEach(t => t && t.pages.forEach(p => arrivalsIn(p.list)));

// --- helpers that run inside the game -------------------------------------------
run(`
// A new game, then the game's own "arrive on a map" code.
function __enter(id, mapData, x, y) {
    DataManager.createGameObjects();
    $gameParty.setupStartingMembers();
    $dataMap = mapData;
    $gamePlayer.reserveTransfer(id, x, y, 2, 0);
    $gamePlayer.performTransfer();
}
// A new party and the numbers as they were, between two events.
function __restore(switches, variables) {
    $gameSwitches._data = switches.slice();
    $gameVariables._data = variables.slice();
    $gameSelfSwitches._data = {};
    $gameActors = new Game_Actors();
    $gameParty = new Game_Party();
    $gameParty.setupStartingMembers();
    $gameMessage.clear();
}
// Is the event on a page the player starts, by pressing or by touch? The list
// is made in here, because the game adds its own methods to its arrays.
function __pressable(event) { return event.isTriggerIn([0, 1, 2]); }
// Stands the player on a tile, facing a way, and runs the game's own code for
// "the button was pressed" or "the player has just arrived". Returns the ids
// of the events that the game started.
function __press(x, y, direction, here) {
    $gamePlayer.locate(x, y);
    $gamePlayer.setDirection(direction);
    if (here) $gamePlayer.checkEventTriggerHere([0, 1, 2]);
    else $gamePlayer.checkEventTriggerThere([0, 1, 2]);
    var started = $gameMap.events().filter(function (e) { return e.isStarting(); });
    started.forEach(function (e) { e.clearStartingFlag(); e.unlock(); });
    return started.map(function (e) { return e.eventId(); });
}
// Makes a page's conditions true, the way the game's own steps would.
function __meet(c, mapId, eventId) {
    if (c.switch1Valid) $gameSwitches.setValue(c.switch1Id, true);
    if (c.switch2Valid) $gameSwitches.setValue(c.switch2Id, true);
    if (c.variableValid) $gameVariables.setValue(c.variableId, c.variableValue);
    if (c.selfSwitchValid) $gameSelfSwitches.setValue([mapId, eventId, c.selfSwitchCh], true);
    if (c.itemValid) $gameParty.gainItem($dataItems[c.itemId], 1);
    if (c.actorValid) $gameParty.addActor(c.actorId);
}
`);
const enter = run('__enter'), restore = run('__restore'), pressable = run('__pressable'), press = run('__press'),
    meet = run('__meet');

// --- playing an event ---------------------------------------------------------
// Only the steps that decide something are run: text and choices, the IFs,
// switches and numbers, items, the party, common events, scripts. A step that
// shows a picture, plays a sound, waits or moves a character is skipped.
const RUN = [101, 102, 103, 104, 105, 108, 111, 112, 113, 115, 117, 118, 119, 121, 122, 123, 125, 126, 127, 128, 129,
    201, 301, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 326, 352, 353, 354, 355, 356,
    401, 402, 403, 404, 405, 408, 411, 412, 413, 601, 602, 603, 604, 655];
const TOO_LONG = 20000;        // steps: an event that loops for ever
const STOP = { stop: true };   // thrown to end a play: the player has left, or the game is over
let log = null;                // what the event being played has done
let current = null;            // the interpreter that is running a step right now
let battleResult = 0;          // 0 won, 1 ran away, 2 lost

const I = S.Game_Interpreter.prototype;
const executeCommand = I.executeCommand;
I.executeCommand = function () {
    const command = this.currentCommand();
    if (command) {
        if (++log.steps > TOO_LONG) throw STOP;
        if (!RUN.includes(command.code)) { this._index++; return true; }
        current = this;
    }
    try {
        return executeCommand.call(this);
    } catch (e) {
        if (e === STOP) throw e;
        log.crashed.push(command.code);        // usually a script that wants the real page
        this._index++;
        return true;
    }
};
// A common event called from the page is marked with its id, and so is
// anything that one calls in turn.
const command117 = I.command117;
I.command117 = function () {
    const result = command117.call(this);
    if (this._childInterpreter) this._childInterpreter.calledFrom = this.calledFrom || this._params[0];
    return result;
};
I.command201 = function () {
    const p = this._params;
    log.transfers.push({ map: p[0] === 0 ? p[1] : S.$gameVariables.value(p[1]), calledFrom: this.calledFrom });
    throw STOP;
};
I.command301 = function () {
    const p = this._params;
    const troop = p[0] === 0 ? p[1] : p[0] === 1 ? S.$gameVariables.value(p[1]) : -1;
    if (troop < 0 || S.$dataTroops[troop]) {
        log.fights.push({ troop, calledFrom: this.calledFrom });
        this._branch[this._indent] = battleResult;   // what the game is told when the fight ends
    }
    return true;
};
I.command352 = function () { log.saves++; return true; };
I.command353 = I.command354 = function () { log.over = true; throw STOP; };
const gainItem = S.Game_Party.prototype.gainItem;
S.Game_Party.prototype.gainItem = function (item, amount) {
    // Changing a weapon puts the old one in the bag. That is not a find.
    const equipping = current && current.currentCommand() && current.currentCommand().code === EQUIP;
    if (log && item && amount > 0 && !equipping) log.gains.push({ name: item.name, calledFrom: current && current.calledFrom });
    return gainItem.apply(this, arguments);
};
S.SceneManager.push = S.SceneManager.goto = function () {};   // no screens here

// Plays a list of steps. Every question is answered with the same choice
// number (or the last choice, when there are fewer).
function play(list, eventId, choice) {
    log = { transfers: [], fights: [], gains: [], saves: 0, over: false, asked: 0, steps: 0, crashed: [] };
    S.$gameMessage.clear();
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(list, eventId);
    try {
        for (let i = 0; i < 2000 && interpreter.isRunning(); i++) {
            interpreter.update();
            if (S.$gameMessage.isChoice()) {
                log.asked++;
                S.$gameMessage.onChoice(Math.min(choice, S.$gameMessage.choices().length - 1));
            }
            S.$gameMessage.clear();
            for (let x = interpreter; x; x = x._childInterpreter) { x._waitMode = ''; x._waitCount = 0; }
        }
    } catch (e) {
        if (e !== STOP) throw e;
    }
    return log;
}

const lootName = ce => ce.name.replace(/_/g, ' ').toLowerCase();
// A common event that moves the player or ends the game is a death, not a find.
const isDeath = ce => ce.list.some(c => c.code === TRANSFER || c.code === GAME_OVER);
const withoutCount = name => name.replace(/ x\d+$/, '');   // "Eggs x3" -> "Eggs"

// --- every level -----------------------------------------------------------------
const DIRECTIONS = [2, 4, 6, 8];
const total = {
    maps: 0, wrongSize: [], wrongPlayer: [], floor: 0, walked: 0, notFloor: [], arrivals: 0, stuck: 0,
    tiles: 0, floorDiffers: [],
    events: 0, played: 0, plays: 0, crashed: 0, tooLong: 0, deaths: 0,
    marks: { fight: 0, exit: 0, closed: 0, item: 0, circle: 0, save: 0 },
    wentSomewhere: 0, fought: 0, gave: 0,
    notOnMap: [], notSaid: [], wrongKind: [], cannotStart: [], leftOut: 0, leftOutExamples: [], insideWalls: 0,
    wrongCircle: [], wrongSave: [], sharedWithoutItem: [],
    otherPages: 0, tookAnotherPage: 0, opened: 0, notShownClosed: [], notOpened: [], closedWrong: []
};
const started = Date.now();

for (const id of mapIds) {
    const raw = maps[id];
    const where = mapName(id);
    const spots = (arrivals[id] || []).filter(([x, y]) => x >= 0 && y >= 0 && x < raw.width && y < raw.height);
    const first = spots[0] || [0, 0];
    enter(id, parse(JSON.stringify(raw)), first[0], first[1]);
    const map = FHX.map();
    total.maps++;
    if (!map || map.id !== id || map.name !== where || map.width !== raw.width || map.height !== raw.height ||
        map.floor.length !== raw.height || map.floor.some(row => row.length !== raw.width)) {
        total.wrongSize.push(where);
        continue;
    }
    if (map.player.x !== first[0] || map.player.y !== first[1]) total.wrongPlayer.push(where);
    const player = S.$gamePlayer, gm = S.$gameMap;
    const isFloor = (x, y) => gm.isValid(x, y) && map.floor[y][x] === '1';
    total.floor += map.floor.join('').split('1').length - 1;

    // 1. floor: walk from every arrival spot with the game's own "can the player step?" test
    const seen = new Set(), queue = [];
    spots.forEach(([x, y]) => {
        total.arrivals++;
        if (!DIRECTIONS.some(d => player.canPass(x, y, d))) { total.stuck++; return; }   // a spot for a scene, with no step out
        if (!seen.has(x + ',' + y)) { seen.add(x + ',' + y); queue.push([x, y]); }
    });
    while (queue.length) {
        const [x, y] = queue.pop();
        if (!isFloor(x, y)) total.notFloor.push(where + ' ' + x + ',' + y);
        DIRECTIONS.forEach(d => {
            if (!player.canPass(x, y, d)) return;
            const x2 = gm.roundXWithDirection(x, d), y2 = gm.roundYWithDirection(y, d);
            if (!seen.has(x2 + ',' + y2)) { seen.add(x2 + ',' + y2); queue.push([x2, y2]); }
        });
    }
    total.walked += seen.size;
    // and tile by tile: floor is a tile where the game lets some step start,
    // leaving aside whoever is standing in the way
    for (let y = 0; y < raw.height; y++) {
        for (let x = 0; x < raw.width; x++) {
            total.tiles++;
            const step = DIRECTIONS.some(d => gm.isValid(gm.roundXWithDirection(x, d), gm.roundYWithDirection(y, d)) &&
                player.isMapPassable(x, y, d));
            if (step !== isFloor(x, y)) total.floorDiffers.push(where + ' ' + x + ',' + y);
        }
    }

    // The events on a page the player starts, as they are in a new game.
    const markOf = {};
    map.marks.forEach(m => { markOf[m.id] = m; total.marks[m.kind]++; });
    const events = gm.events().filter(e => pressable(e) && e.list().length > 1)
        .map(e => ({ id: e.eventId(), x: e.x, y: e.y, trigger: e.page().trigger, list: e.list() }));
    total.events += events.length;

    // 2. reach: can the player start it? Stand on its tile, then one and two
    //    tiles back from it on each side (two is for a counter), and ask the game.
    function canStart(eventId, ex, ey) {
        let yes = isFloor(ex, ey) && press(ex, ey, 2, true).includes(eventId);
        DIRECTIONS.forEach(d => {
            let x = ex, y = ey;
            for (let back = 1; back <= 2 && !yes; back++) {
                x = gm.roundXWithDirection(x, 10 - d);
                y = gm.roundYWithDirection(y, 10 - d);
                yes = isFloor(x, y) && press(x, y, d, false).includes(eventId);
            }
        });
        return yes;
    }
    events.forEach(ev => { ev.canStart = canStart(ev.id, ev.x, ev.y); });
    const STEP_ON = 1;   // the trigger of a page that starts when the player walks onto it
    map.marks.forEach(m => {
        const spot = gm.event(m.id);
        if (m.kind === 'closed') {
            // a closed way out says where it leads and nothing else; part 4 opens it
            if (!m.exits.length || m.fights.length || m.gives.length || m.circle || m.save ||
                m.x !== spot.x || m.y !== spot.y) total.wrongKind.push(where + ' event ' + m.id);
            return;
        }
        const ev = events.filter(e => e.id === m.id)[0];
        // every other mark is an event the player can start, or a way out that starts when stepped on
        if (!ev || !(ev.canStart || (ev.trigger === STEP_ON && m.exits.length))) total.cannotStart.push(where + ' event ' + m.id);
        else if (!ev.canStart) total.insideWalls++;
        // the colour follows what the mark says
        const kind = m.fights.length ? 'fight' : m.exits.length ? 'exit' : m.circle ? 'circle' : m.save ? 'save' : 'item';
        if (m.kind !== kind || (kind === 'item' && !m.gives.length) || m.x !== spot.x || m.y !== spot.y) {
            total.wrongKind.push(where + ' event ' + m.id);
        }
    });
    const startPage = {};   // event id: the number of the page it is on in a new game, -1 for none
    gm.events().forEach(e => { startPage[e.eventId()] = e.event().pages.indexOf(e.page()); });

    // 3. marks: play every event, with every answer to its questions and every
    //    way a fight can end
    const switches = S.$gameSwitches._data.slice(), variables = S.$gameVariables._data.slice();
    for (const ev of events) {
        total.played++;
        const did = { maps: new Set(), troops: new Set(), items: new Set(), shared: new Set() };
        let again = true;
        for (let choice = 0; choice < 4 && again; choice++) {
            again = false;
            for (battleResult = 0; battleResult < 3; battleResult++) {
                restore(switches, variables);
                const result = play(ev.list, ev.id, choice === 3 ? 99 : choice);
                total.plays++;
                if (result.crashed.length) total.crashed++;
                if (result.steps > TOO_LONG) total.tooLong++;
                if (result.asked) again = true;
                result.transfers.forEach(t => { if (t.calledFrom) total.deaths++; else did.maps.add(t.map); });
                result.fights.forEach(f => { if (!f.calledFrom) did.troops.add(f.troop); });
                result.gains.forEach(g => { if (g.calledFrom) did.shared.add(g.calledFrom); else did.items.add(g.name); });
                if (!result.fights.length) break;   // no fight: its ending changes nothing
            }
        }

        const label = where + ' event ' + ev.id;
        const expected = [];   // [which list of the mark, name] for everything the plays did
        did.maps.forEach(m => expected.push(['exits', m === id ? 'another part of this level' : mapName(m)]));
        did.troops.forEach(t => expected.push(['fights', t < 0 ? 'a group picked as you play' : S.$dataTroops[t].name]));
        did.items.forEach(name => expected.push(['gives', name]));
        did.shared.forEach(ce => {
            if (isDeath(commonEvents[ce])) return;
            if (!commonEvents[ce].list.some(isGain)) total.sharedWithoutItem.push(ce + ' ' + commonEvents[ce].name);
            expected.push(['gives', lootName(commonEvents[ce])]);
        });
        if (!expected.length) continue;
        if (did.maps.size) total.wentSomewhere++;
        if (did.troops.size) total.fought++;
        if (did.items.size || did.shared.size) total.gave++;
        const mark = markOf[ev.id];
        if (!mark) {
            // a way out that starts when stepped on is shown even inside a wall: doors walk the player onto those
            if (ev.canStart || (ev.trigger === STEP_ON && did.maps.size)) total.notOnMap.push(label);
            else {
                total.leftOut++;   // out in the walls, where the player cannot start it
                if (total.leftOutExamples.length < 5) total.leftOutExamples.push(label);
            }
            continue;
        }
        expected.forEach(([list, name]) => {
            if (!mark[list].map(withoutCount).includes(name)) total.notSaid.push(label + ': ' + list + ' ' + name);
        });
    }

    // ritual circles and save points, from the data: a page that calls a
    // RITUAL CIRCLE common event, or opens the save screen
    events.filter(ev => ev.canStart).forEach(ev => {
        const mark = markOf[ev.id] || {};
        const circle = ev.list.map(c => c.code === COMMON_EVENT && commonEvents[c.parameters[0]] &&
            /^RITUAL CIRCLE(\d*)$/.exec(commonEvents[c.parameters[0]].name)).filter(Boolean)[0];
        if (circle && mark.circle !== Number(circle[1] || 1)) total.wrongCircle.push(where + ' event ' + ev.id);
        if (ev.list.some(c => c.code === SAVE_SCREEN) && mark.save !== true) total.wrongSave.push(where + ' event ' + ev.id);
    });

    // 4. closed ways out: a page the player starts by pressing or stepping on,
    //    with a transfer and no fight, that is not the page its event is on
    const canOpen = new Set();   // the events that have such a page
    for (const ev of raw.events.filter(Boolean)) {
        ev.pages.forEach((page, index) => {
            const leadsTo = page.list.filter(c => c.code === TRANSFER)
                .map(c => c.parameters[0] !== 0 ? 'a place picked as you play' :
                    c.parameters[1] === id ? 'another part of this level' : mapName(c.parameters[1]));
            if (!leadsTo.length || page.trigger > STEP_ON || page.list.some(c => c.code === 301)) return;
            if (startPage[ev.id] === index) return;
            total.otherPages++;
            canOpen.add(ev.id);
            const label = where + ' event ' + ev.id + ' page ' + (index + 1);
            const before = markOf[ev.id];
            if (before && before.kind === 'closed' && !leadsTo.every(name => before.exits.includes(name))) {
                total.closedWrong.push(label);
            }
            restore(switches, variables);
            meet(page.conditions, id, ev.id);
            gm.refresh();   // the game picks every event's page again
            const live = gm.event(ev.id);
            if (live.event().pages.indexOf(live.page()) !== index) { total.tookAnotherPage++; return; }
            if (!canStart(ev.id, live.x, live.y) && page.trigger !== STEP_ON) return;   // open, but out in the walls
            const after = FHX.map().marks.filter(m => m.id === ev.id)[0];
            if (!before) total.notShownClosed.push(label);
            if (!after || after.kind === 'closed' || !leadsTo.every(name => after.exits.includes(name))) total.notOpened.push(label);
            else total.opened++;
        });
    }
    map.marks.forEach(m => {
        if (m.kind === 'closed' && !canOpen.has(m.id)) total.closedWrong.push(where + ' event ' + m.id + ' has no such page');
    });
}

console.log('levels: ' + total.maps + ', events the player starts: ' + total.events + ', plays: ' + total.plays +
    ' (' + Math.round((Date.now() - started) / 1000) + ' s)');
console.log('plays that skipped a step the stand-in page could not run: ' + total.crashed +
    ', plays stopped as endless: ' + total.tooLong + ', plays that ended in a common event that moves the player: ' + total.deaths);
console.log('marks on all the maps: ' + JSON.stringify(total.marks));

check('levels in the game, and levels the map was made for', [mapIds.length, total.maps], [169, 169]);
none('levels where the map has the wrong name or size', total.wrongSize);
none('levels where the map has the player in the wrong place', total.wrongPlayer);
console.log('spots the game can put the player: ' + total.arrivals + ' (' + total.stuck + ' with no step out), tiles walked: ' +
    total.walked + ', floor tiles on the maps: ' + total.floor);
none('tiles the player can walk to that the map does not show as floor', total.notFloor);
console.log('tiles on all the levels: ' + total.tiles);
none('tiles where the map and the game disagree about floor', total.floorDiffers);
console.log('events that sent the player somewhere: ' + total.wentSomewhere + ', started a fight: ' + total.fought +
    ', handed over an item: ' + total.gave);
none('events the player can start that did one of those, and are not on the map', total.notOnMap);
none('things an event did that its mark does not say', total.notSaid);
none('marks whose kind or place does not fit', total.wrongKind);
none('marks on events the player cannot start (other than ways out that start when stepped on)', total.cannotStart);
none('common events that handed over an item without an item step of their own', total.sharedWithoutItem);
none('ritual circle tiles without their circle\'s number', total.wrongCircle);
none('save points the map does not name', total.wrongSave);
console.log('left off the map, out in the walls where the player cannot start them: ' + total.leftOut +
    ' events that did something  (e.g. ' + total.leftOutExamples.join(', ') + ')');
console.log('ways out on the map although inside a wall, because they start when stepped on: ' + total.insideWalls);
console.log('pages that lead somewhere but are not the page their event starts on: ' + total.otherPages +
    ' (' + total.tookAnotherPage + ' where the game picked a different page once the conditions were met)');
console.log('closed ways out on all the maps: ' + total.marks.closed + ', pages that opened as a way out when their conditions were met: ' + total.opened);
check('there are closed ways out, and at least as many pages opened', total.marks.closed > 0 && total.opened >= total.marks.closed, true);
none('ways out that can open, and were not on the map before they did', total.notShownClosed);
none('ways out that opened, and the map did not show them open', total.notOpened);
none('closed ways out that do not fit a page of their event', total.closedWrong);

// --- 5. the map follows the game ---------------------------------------------
// The kitchen table on the first level hands over food once, then turns a
// switch on, and the game moves the event to an empty page. The table is two
// tiles wide and each tile is an event, so two marks share that switch.
const LEVEL = mapIds.filter(id => mapName(id) === 'level1_A')[0];
const spot = arrivals[LEVEL][0];
enter(LEVEL, parse(JSON.stringify(maps[LEVEL])), spot[0], spot[1]);
let before = FHX.map();
const TABLE = ['Wheat flour', 'Dried meat', 'Egg x3'];
const tiles = before.marks.filter(m => m.kind === 'item' && JSON.stringify(m.gives) === JSON.stringify(TABLE));
check('marks on level1_A that can give what the kitchen table gives', tiles.length, 2);
if (tiles.length) {
    const table = tiles[0];
    const result = play(S.$gameMap.event(table.id).list(), table.id, 0);
    S.$gameMap.refresh();   // the game does this itself on the next frame after a switch changes
    check('searching one tile handed over one of those', result.gains.length === 1 &&
        TABLE.map(withoutCount).includes(result.gains[0].name), true);
    const after = FHX.map().marks.map(m => m.id);
    check('and the marks that are off the map afterwards are those two',
        before.marks.filter(m => !after.includes(m.id)).map(m => m.id), tiles.map(m => m.id));
    check('with every other mark still there', after.length, before.marks.length - tiles.length);
}

// An enemy that walks is drawn where it stands. Move one with the same call
// the game's "set event location" step makes.
before = FHX.map();
const enemy = before.marks.filter(m => m.kind === 'fight' && S.$gameMap.isValid(m.x + 1, m.y) &&
    before.floor[m.y][m.x + 1] === '1')[0];
check('a fight mark with floor to its right was found on level1_A', !!enemy, true);
if (enemy) {
    S.$gameMap.event(enemy.id).locate(enemy.x + 1, enemy.y);
    const after = FHX.map().marks.filter(m => m.id === enemy.id)[0];
    check('after the enemy is moved one tile right, so is its mark', after && [after.x, after.y], [enemy.x + 1, enemy.y]);
}

// The player's own spot.
S.$gamePlayer.locate(spot[0] + 1, spot[1]);
check('and the player\'s spot follows the player', [FHX.map().player.x, FHX.map().player.y], [spot[0] + 1, spot[1]]);

console.log(failures ? failures + ' CHECK(S) FAILED' : 'ALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
