// The check of full light (the plugin's F11 switch).
// It has the game's own lighting plugin draw its mask on every map, and counts
// the dark sprite that plugin puts on screen: one on a dark map, none while
// full light is on. Then it plays the game's "lose Mind in the dark" event, to
// show that the rule and the picture are two separate things. Last, it lights
// a torch and times it.
//
// Nothing is drawn here, because the graphics are stand-ins. So this checks
// that the dark sprite is not added. Seeing a lit screen takes the real game.
//
// Usage: node light-check.js "<path to the game>\www"
'use strict';
const fs = require('fs');
const path = require('path');
const { sandbox: S, run, failed } = require('./game.js');
const FHX = S.FHX;
const www = process.argv[2];

console.log('plugins crashed while loading: ' + (failed.join(' | ') || 'none'));
if (!FHX || !FHX.light) {
    console.log('The plugin in the game folder has no full light switch yet. Run Install-FHExplore.ps1, then this again.');
    process.exit(1);
}

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}

// Helpers defined inside the game, so the objects they make are the game's own.
run(`
// The engine's Sprite needs real graphics. This check only counts sprites, so a bare one will do.
Sprite = function () {};
function __makeMask() {
    var screen = { addChild: function () {} };          // stands in for the map's sprites
    Spriteset_Map.prototype.createLightmask.call(screen);
    var mask = screen._lightmask;
    mask.addChild = function () {};                     // putting a sprite on screen
    mask.removeChild = function () {};                  // and taking it off again
    return mask;
}
function __useMap(id, mapData) {
    $dataMap = mapData;
    $gameMap._mapId = id;
    $gameMap._tilesetId = mapData.tilesetId;
    $gameMap._events = [];
}
`);
const parse = run('JSON.parse');
const data = name => parse(fs.readFileSync(path.join(www, 'data', name), 'utf8'));
const useMap = run('__useMap');

// --- 1. the dark sprite, on every map ---------------------------------------------
const mask = run('__makeMask')();
const mapFiles = fs.readdirSync(path.join(www, 'data')).filter(f => /^Map\d+\.json$/.test(f));
const LIGHT_WORDS = ['light', 'fire', 'daynight', 'flashlight'];   // event notes the lighting plugin reads

function pass(fullLight) {
    FHX.state.light = fullLight;
    let dark = 0, lit = 0;
    for (const file of mapFiles) {
        const map = data(file);
        if (!map || !map.width) continue;
        useMap(Number(file.match(/\d+/)[0]), map);
        mask._updateMask();                               // one frame of the lighting plugin
        if (mask._sprites.length > 0) dark++; else lit++;
    }
    FHX.state.light = false;
    return [dark, lit];
}

let withLightSource = 0, maps = 0;
for (const file of mapFiles) {
    const map = data(file);
    if (!map || !map.width) continue;
    maps++;
    if ((map.events || []).some(e => e && LIGHT_WORDS.indexOf(e.note.split(' ')[0].toLowerCase()) >= 0)) withLightSource++;
}
console.log('maps: ' + maps + ', with at least one light source: ' + withLightSource);

// Everything the game would write to a save file, as text. Two things are taken
// out: the ids the engine numbers objects with, and the lighting plugin's own
// clock, which ticks with real time whether full light is on or not.
const saveFile = () => S.JsonEx.stringify(S.DataManager.makeSaveContents())
    .replace(/"@c":\d+,?/g, '')
    .replace(/"_Terrax_Lighting_DayNight\w*":[^,}]*,?/g, '');

check('full light off: maps drawn dark / maps left alone', pass(false), [withLightSource, maps - withLightSource]);
const before = saveFile();
check('full light ON:  maps drawn dark / maps left alone', pass(true), [0, maps]);
const after = saveFile();
check('off again:      maps drawn dark / maps left alone', pass(false), [withLightSource, maps - withLightSource]);
check('a save made after full light is the same as one made before (' + before.length + ' characters)', after === before, true);

// --- 2. the rule: losing Mind in the dark -----------------------------------------
const TORCH_LIT = 3151, LOSE_SANITY_DARK = 292;          // a switch, and a common event
const hero = S.$gameParty.members()[0];

// Plays the game's "lose Mind in the dark" event a number of times and returns the Mind lost.
function mindLost(times, torch) {
    hero.setMp(hero.mmp);
    S.$gameSwitches.setValue(TORCH_LIT, torch);
    for (let n = 0; n < times; n++) {
        const interpreter = new S.Game_Interpreter();
        interpreter.setup(S.$dataCommonEvents[LOSE_SANITY_DARK].list, 0);
        for (let i = 0; i < 1000 && interpreter.isRunning(); i++) interpreter.update();
    }
    S.$gameSwitches.setValue(TORCH_LIT, false);
    return hero.mmp - hero.mp;
}

check('10 ticks in the dark, no torch: Mind lost', mindLost(10, false), 10);
check('10 ticks in the dark, torch lit: Mind lost', mindLost(10, true), 5);
FHX.state.light = true;
check('full light ON, no torch: Mind lost (the rule never looks at the screen)', mindLost(10, false), 10);
FHX.state.light = false;
FHX.state.fear = true;
check('fear lock ON, no torch: Mind lost', mindLost(10, false), 0);
FHX.state.fear = false;

// --- 3. the torch: how big my own light is, and for how long ----------------------
const HARD_LIGHT = 3153;                                  // the switch Terror & Starvation and Hard mode turn on
const LIGHT_TORCH = 1, TORCH_BURNS = 288, TORCH_LIGHT_CHECK = 312;   // common events
const radius = () => S.$gameVariables.valueRadiusSave();  // the radius the game last asked the lighting plugin for
S.SceneManager._scene = {};

// Plays one common event from start to end, clicking through any text.
function play(id) {
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(S.$dataCommonEvents[id].list, 0);
    for (let i = 0; i < 5000 && interpreter.isRunning(); i++) {
        interpreter.update();
        S.$gameMessage.clear();
    }
}

play(TORCH_LIGHT_CHECK);
check('no torch: the radius of my light, in pixels', radius(), 240);
play(LIGHT_TORCH);
check('torch lit: the radius of my light', radius(), 300);

// The torch burns down in an event that runs alongside the game. Count its frames.
const burning = run('new Game_CommonEvent(' + TORCH_BURNS + ')');
burning.refresh();
let frames = 0;
while (S.$gameSwitches.value(TORCH_LIT) && frames < 100000) {
    burning.update();
    frames++;
}
S.$gameMessage.clear();
check('frames a torch lasts, at 60 a second', frames, 10950);
check('after it dies: the radius of my light', radius(), 240);

S.$gameSwitches.setValue(HARD_LIGHT, true);
play(TORCH_LIGHT_CHECK);
check('Terror & Starvation or Hard mode, no torch: the radius of my light', radius(), 0);
S.$gameSwitches.setValue(HARD_LIGHT, false);

console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
