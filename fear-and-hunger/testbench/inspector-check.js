// The check of the inspector's numbers: hunger, the Body that poison and
// bleeding take, the infection count, and the gods (levels, prayers, ritual
// circles). Each is compared with what the game's own code does, through
// game.js.
//
// The panel is not drawn here, because the page is a stand-in. FHX.dump() is
// the same data as text, so that is what gets read.
//
// Usage: node inspector-check.js "<path to the game>\www"
'use strict';
const fs = require('fs');
const path = require('path');
const { sandbox: S, run, failed } = require('./game.js');
const FHX = S.FHX;

console.log('plugins crashed while loading: ' + (failed.join(' | ') || 'none'));

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}

// FHX.dump() also prints. Keep it quiet and hand back one member's lines.
function card(actor) {
    const log = console.log;
    console.log = function () {};
    let text;
    try { text = FHX.dump(); } finally { console.log = log; }
    const lines = text.split('\n');
    const start = lines.findIndex(line => line.indexOf('actor ' + actor.actorId() + ',') >= 0);
    const rest = lines.slice(start + 1);
    const end = rest.findIndex(line => line.indexOf('  ') !== 0);
    return [lines[start]].concat(end < 0 ? rest : rest.slice(0, end)).map(line => line.trim());
}
const lineOf = (actor, word) => card(actor).find(line => line.indexOf(word) === 0) || null;

// Plays a list of event commands to the end. Text boxes are closed as they open.
function play(list) {
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(list, 0);
    for (let frames = 0; frames < 5000 && interpreter.isRunning(); frames++) {
        interpreter.update();
        if (S.$gameMessage.isBusy()) S.$gameMessage.clear();
    }
    if (interpreter.isRunning()) throw new Error('the event did not finish');
}
S.SceneManager._scene = {};   // pop-up lines ask the screen for a window; an empty screen has none

// Swaps who is in the party. The game's list is emptied and refilled in place:
// a new list made out here would lack the methods the game adds to its own.
function partyOf(actorId) {
    const list = S.$gameParty._actors;
    list.length = 0;
    list.push(actorId);
}

const BLEEDING = 5, POISONED = 17, LEG = 55, ARM = 56, TOXIC = 90;
const INFECTION_EVENT = 192, GAME_OVER_EVENT = 47, MERCENARY_SELECT = 246;
const actor = S.$gameParty.members()[0];
S.$gameSwitches.setValue(MERCENARY_SELECT, true);   // the character we play

function fresh(body) {
    FHX.state.god = false;
    actor.recoverAll();
    actor.changeExp(140, false);
    if (body !== undefined) actor.setHp(body);
}

console.log('test actor: ' + actor.name() + ' (actor ' + actor.actorId() + ')');

//--- A healthy member ---------------------------------------------------------
fresh();
check('healthy: the whole card', card(actor), [
    'Mercenary  (Mercenary, actor 1, EXP 140, Lv 2)',
    'Body    100 / 100',
    'Mind    100 / 100',
    'Hunger  17 / 100'
]);
check('hunger is the number the game\'s menu draws, at EXP 156, 128, 88, 57',
    [156, 128, 88, 57].map(function (exp) {
        actor.changeExp(exp, false);
        return [lineOf(actor, 'Hunger'), 'menu ' + actor.nextRequiredExp()];
    }),
    [['Hunger  1 / 100', 'menu 1'], ['Hunger  29 / 100', 'menu 29'], ['Hunger  69 / 100', 'menu 69'], ['Hunger  100 / 100', 'menu 100']]);

//--- Poison and bleeding ------------------------------------------------------
// onTurnEnd is what the engine runs on every 20th step and at the end of a
// battle turn. The card has to name the Body it is about to take.
function drain(states, body, setup) {
    fresh(body);
    states.forEach(id => actor.addState(id));
    if (setup) setup();
    const line = lineOf(actor, 'Losing');
    const before = actor.hp;
    actor.clearDamagePopup();   // in a battle the loss also queues a pop-up number; start its list
    actor.onTurnEnd();
    return [line, 'took ' + (before - actor.hp)];
}
check('steps between two turns on the map', actor.stepsForTurn(), 20);
check('bleeding', drain([BLEEDING]), ['Losing 3 Body every 20 steps', 'took 3']);
check('poisoned', drain([POISONED]), ['Losing 10 Body every 20 steps', 'took 10']);
check('toxic', drain([TOXIC]), ['Losing 20 Body every 20 steps', 'took 20']);
check('bleeding and poisoned', drain([BLEEDING, POISONED]), ['Losing 13 Body every 20 steps', 'took 13']);
check('bleeding and poisoned at 5 Body', drain([BLEEDING, POISONED], 5), ['Losing 4 Body every 20 steps', 'took 4']);
check('bleeding and poisoned at 1 Body: no line, nothing taken', drain([BLEEDING, POISONED], 1), [null, 'took 0']);
check('bleeding and poisoned with god mode on: no line, nothing taken',
    drain([BLEEDING, POISONED], 50, () => { FHX.state.god = true; }), [null, 'took 0']);
FHX.state.god = false;
S.$gameParty.onBattleStart();
check('bleeding and poisoned in a battle', drain([BLEEDING, POISONED]), ['Losing 13 Body every turn', 'took 13']);
S.$gameParty.onBattleEnd();

//--- The infection count ------------------------------------------------------
// The table the game uses, read out of its own infection event: "if this actor
// has this state, add 1 to this variable".
const infection = S.$dataCommonEvents[INFECTION_EVENT].list;
const fromGame = [];
infection.forEach(function (command, i) {
    const p = command.parameters;
    if (command.code === 111 && p[0] === 4 && p[2] === 6 && (p[3] === LEG || p[3] === ARM)) {
        fromGame.push({ actorId: p[1], stateId: p[3], variableId: infection[i + 1].parameters[0] });
    }
});
check('counters in the game\'s infection event', fromGame.length, 20);

// Put a different number in every counter, then ask the inspector for each one.
fromGame.forEach(entry => S.$gameVariables.setValue(entry.variableId, entry.variableId % 7));
const wrong = fromGame.filter(function (entry) {
    const member = S.$gameActors.actor(entry.actorId);
    partyOf(entry.actorId);
    member.recoverAll();
    member.addState(entry.stateId);
    const name = S.$dataStates[entry.stateId].name;
    const shown = lineOf(member, 'States');
    member.recoverAll();
    return shown !== 'States  ' + entry.stateId + ' ' + name + ' (' + (entry.variableId % 7) + ' of 7)';
});
check('counters the inspector reads from the wrong place', wrong.length, 0);
fromGame.forEach(entry => S.$gameVariables.setValue(entry.variableId, 0));

// Where the game ends it: every counter is tested against the same three numbers.
const tested = {};
infection.forEach(function (command) {
    const p = command.parameters;
    if (command.code === 111 && p[0] === 1 && p[4] === 0 && fromGame.some(entry => entry.variableId === p[1])) {
        (tested[p[1]] = tested[p[1]] || []).push(p[3]);
    }
});
check('numbers each counter is tested against (warning, warning, death)',
    Object.keys(tested).map(id => tested[id].join(',')).filter((v, i, all) => all.indexOf(v) === i), ['3,6,7']);

// Count up through the game's own event. Game over is noted, not played.
let gameOver = 0;
const callCommonEvent = S.Game_Interpreter.prototype.command117;
S.Game_Interpreter.prototype.command117 = function () {
    if (this._params[0] === GAME_OVER_EVENT) { gameOver++; return true; }
    return callCommonEvent.call(this);
};
partyOf(actor.actorId());
fresh();
actor.addState(LEG);
check('just infected, before any room change', lineOf(actor, 'States'), 'States  55 Infection leg (0 of 7)');
const seen = [];
for (let room = 1; room <= 7; room++) {
    play(infection);
    seen.push(/\((\d+) of 7\)/.exec(lineOf(actor, 'States'))[1] + (gameOver ? ' game over' : ''));
}
check('the count after each of seven room changes', seen, ['1', '2', '3', '4', '5', '6', '7 game over']);

// Cured: the state goes, and the game zeroes the counter on the next room change.
fresh();
actor.addState(LEG);
S.$gameVariables.setValue(241, 0);
for (let room = 1; room <= 4; room++) play(infection);
const before = lineOf(actor, 'States');
FHX.heal();
play(infection);
actor.clearResult();   // the engine refuses to re-add a state it has only just removed
actor.addState(LEG);
check('heal now at 4, a room change, then infected again', [before, lineOf(actor, 'States')],
    ['States  55 Infection leg (4 of 7)', 'States  55 Infection leg (0 of 7)']);

// The game keeps no count for the Blood golem (actor 10), so none is shown.
const golem = S.$gameActors.actor(10);
partyOf(10);
golem.recoverAll();
golem.addState(LEG);
check('a character the game does not count for', lineOf(golem, 'States'), 'States  55 Infection leg');

S.Game_Interpreter.prototype.command117 = callCommonEvent;
partyOf(actor.actorId());
golem.recoverAll();
fresh();

//--- The gods -----------------------------------------------------------------
// The Gods block of FHX.dump(), as { first words of a line: the rest of it }.
function gods() {
    const log = console.log;
    console.log = function () {};
    let text;
    try { text = FHX.dump(); } finally { console.log = log; }
    const lines = text.split('\n');
    const block = {};
    const start = lines.indexOf('Gods');
    if (start >= 0) lines.slice(start + 1).forEach(function (line) {
        const m = /^  (.+?)  (.*)$/.exec(line);
        if (m) block[m[1]] = m[2];
    });
    return block;
}
if (!gods().Circles) {
    console.log('FAIL the plugin in the game folder has no Gods block. Run the install script again, then this check.');
    process.exit(1);
}

// Plays a list of event commands to the end. Each question the event asks is
// answered with the next label in `answers`.
function answer(list, answers) {
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(list, 0);
    let next = 0;
    for (let frames = 0; frames < 20000 && interpreter.isRunning(); frames++) {
        interpreter.update();
        const message = S.$gameMessage;
        if (message.isChoice()) {
            const options = Array.prototype.slice.call(message._choices);
            const n = options.indexOf(answers[next]);
            if (n < 0) throw new Error('no answer "' + answers[next] + '" among: ' + options.join(' / '));
            next++;
            message.onChoice(n);
        }
        if (message.isBusy()) message.clear();
    }
    if (interpreter.isRunning()) throw new Error('the event did not finish');
}
// A sound and a flash on the map are all these two do. There is no map here.
const P = S.Game_Interpreter.prototype;
[212, 250].forEach(code => { P['command' + code] = () => true; });

const commonEvents = Array.prototype.filter.call(S.$dataCommonEvents, Boolean);
const variableNamed = name => Array.prototype.indexOf.call(S.$dataSystem.variables, name);
const GOD_NAMES = ['Gro-goroth', 'Sylvian', 'Alll-mer', 'God of the Depths'];
const LEVEL = {   // the game's own names for the four level variables
    'Gro-goroth': variableNamed('Affinity_Gro-goroth'),
    'Sylvian': variableNamed('Affinity_Sylvian'),
    'Alll-mer': variableNamed('Affinity_Alll-mer'),
    'God of the Depths': variableNamed('Affinity_depths')
};
check('the four level variables, by the game\'s names', GOD_NAMES.map(god => LEVEL[god]), [162, 163, 164, 165]);

// The five ritual circles, read out of their own events: under "Pray", each
// god's answer adds 1 to a counter and turns on a switch that marks the circle.
const circles = commonEvents.filter(event => /^RITUAL CIRCLE/.test(event.name)).map(function (event) {
    const byGod = {};
    let praying = false, god = null;
    Array.prototype.forEach.call(event.list, function (command) {
        const p = command.parameters;
        if (command.code === 402 && command.indent === 0) praying = p[1] === 'Pray';
        if (!praying) return;
        if (command.code === 402 && command.indent === 1) god = p[1] === 'Leave' ? null : p[1];
        if (!god) return;
        byGod[god] = byGod[god] || {};
        if (command.code === 121 && p[2] === 0) byGod[god].marks = p[0];
        if (command.code === 122 && p[2] === 1) byGod[god].counter = p[0];
    });
    return { event: event, byGod: byGod };
});
check('ritual circles in the game, and the gods each one lets you pray to',
    circles.map(circle => Object.keys(circle.byGod).join(' ')),
    ['Gro-goroth Sylvian Alll-mer', 'Gro-goroth Sylvian Alll-mer', 'Gro-goroth Sylvian Alll-mer',
        'Gro-goroth Sylvian Alll-mer', 'Gro-goroth Sylvian Alll-mer']);
const COUNTER = {};
circles.forEach(circle => Object.keys(circle.byGod).forEach(god => { COUNTER[god] = circle.byGod[god].counter; }));

// The pay-out, read out of the game's prayer event: "if this counter is 3,
// add 1 to this level and turn on this switch".
const prayerEvent = commonEvents.find(event => event.name === 'God_prayers');
const payout = {};
let asked = null;
Array.prototype.forEach.call(prayerEvent.list, function (command) {
    const p = command.parameters;
    if (command.code === 111 && p[0] === 1 && p[2] === 0 && p[4] === 0) asked = { counter: p[1], at: p[3] };
    if (!asked) return;
    payout[asked.counter] = payout[asked.counter] || { at: asked.at };
    if (command.code === 122 && p[2] === 1) payout[asked.counter].level = p[0];
    if (command.code === 121 && p[2] === 0) payout[asked.counter].given = p[0];
});
check('prayers the game asks for, and the level each counter pays into',
    ['Gro-goroth', 'Sylvian', 'Alll-mer'].map(god => payout[COUNTER[god]].at + ' prayers -> ' + payout[COUNTER[god]].level),
    ['3 prayers -> ' + LEVEL['Gro-goroth'], '3 prayers -> ' + LEVEL['Sylvian'], '3 prayers -> ' + LEVEL['Alll-mer']]);

// Every map, to find the circles and statues that are placed on them.
const maps = [];
Array.prototype.forEach.call(S.$dataMapInfos, function (info) {
    const file = info && path.join(process.argv[2], 'data', 'Map' + String(info.id).padStart(3, '0') + '.json');
    if (file && fs.existsSync(file)) maps.push(JSON.parse(fs.readFileSync(file, 'utf8')));
});
const mapEvents = [];
maps.forEach(map => map.events.forEach(event => { if (event) mapEvents.push(event); }));

// A circle is five tiles on a map, each an event that opens the menu from its
// first page. A tile's other pages that wait for the action button and call
// nothing are its "already used" pages: the switch each one waits for closes
// that tile. The game does not give all five tiles the same pages.
const calls = (page, id) => page.list.some(c => c.code === 117 && (id === undefined || c.parameters[0] === id));
circles.forEach(function (circle) {
    circle.tiles = [];   // for each tile, the switches that close it
    maps.forEach(function (map) {
        const tiles = map.events.filter(event => event && calls(event.pages[0], circle.event.id)).map(event =>
            event.pages.slice(1).filter(page => page.trigger === 0 && page.conditions.switch1Valid && !calls(page))
                .map(page => page.conditions.switch1Id).sort((a, b) => a - b));
        if (!tiles.length) return;
        if (circle.tiles.length && JSON.stringify(circle.tiles) !== JSON.stringify(tiles)) circle.mapsDisagree = true;
        circle.tiles = tiles;
    });
    circle.closers = [];
    circle.tiles.forEach(tile => tile.forEach(id => { if (circle.closers.indexOf(id) < 0) circle.closers.push(id); }));
});
check('each circle on the maps: tiles, and switches that close at least one tile',
    circles.map(circle => circle.tiles.length + ' tiles, ' + circle.closers.length + ' switches' + (circle.mapsDisagree ? ', MAPS DISAGREE' : '')),
    ['5 tiles, 7 switches', '5 tiles, 7 switches', '5 tiles, 7 switches', '5 tiles, 7 switches', '5 tiles, 7 switches']);

// The other places that add 1 to a counter: an event on a map that does it
// under one of its answers, and then turns on a switch so it only works once.
const shrines = [];
mapEvents.forEach(function (event) {
    const list = event.pages[0].list;
    list.forEach(function (command, i) {
        const p = command.parameters;
        const god = Object.keys(COUNTER).find(name => COUNTER[name] === p[0]);
        if (command.code !== 122 || p[2] !== 1 || !god) return;
        const marks = list.slice(i, i + 3).find(c => c.code === 121 && c.parameters[2] === 0);
        let label = null;
        for (let j = i; j >= 0 && !label; j--) if (list[j].code === 402 && list[j].indent === 0) label = list[j].parameters[1];
        if (marks && !shrines.some(s => s.used === marks.parameters[0])) {
            shrines.push({ god: god, used: marks.parameters[0], answer: label, event: event });
        }
    });
});
shrines.sort((a, b) => a.used - b.used);
check('other places that count as a prayer, by the answer that does it',
    shrines.map(s => s.answer + ' -> ' + s.god),
    ['Pray Gro-goroth -> Gro-goroth', 'Pray Sylvian -> Sylvian', 'Sacrifice him -> Alll-mer', 'Pray Alll-mer -> Alll-mer']);

function resetGods() {
    GOD_NAMES.forEach(god => S.$gameVariables.setValue(LEVEL[god], 0));
    Object.keys(COUNTER).forEach(god => S.$gameVariables.setValue(COUNTER[god], 0));
    Object.keys(payout).forEach(counter => S.$gameSwitches.setValue(payout[counter].given, false));
    circles.forEach(function (circle) {
        Object.keys(circle.byGod).forEach(god => S.$gameSwitches.setValue(circle.byGod[god].marks, false));
        circle.closers.forEach(id => S.$gameSwitches.setValue(id, false));
    });
    shrines.forEach(s => S.$gameSwitches.setValue(s.used, false));
}
const pray = (circle, god) => answer(circle.event.list, ['Pray', god]);
const ALL_FREE = '1 free, 2 free, 3 free, 4 free, 5 free';

resetGods();
check('a new game: the whole Gods block', gods(), {
    'Gro-goroth': 'level 0; prayers 0 of 3; level 1 opens Blood golem, Pyromancy trick',
    'Sylvian': 'level 0; prayers 0 of 3; level 1 opens Pheromones, Loving whispers',
    'Alll-mer': 'level 0; prayers 0 of 3; level 1 opens Blood portal',
    'God of the Depths': 'level 0; level 1 opens Mastery over insects, Needle worms',
    'Circles': ALL_FREE,
    'Once each': 'Gro-goroth statue free, Sylvian statue free, Alll-mer statue free, Nailed man free'
});

// A different number in each level variable, then ask the inspector for each.
GOD_NAMES.forEach((god, i) => S.$gameVariables.setValue(LEVEL[god], 7 + i));
check('levels, read from the game\'s own variables', GOD_NAMES.map(god => gods()[god].split(';')[0]),
    ['level 7', 'level 8', 'level 9', 'level 10']);
resetGods();

// What each level opens. The Hexen table on the first map asks "Use Lesser
// soul to learn X?" inside a test of a god's level. The inspector names the
// next level's skills, so walk each god up one level at a time and compare.
const hexen = {};   // level variable -> level -> skills
maps[0].events.filter(Boolean).forEach(event => event.pages.forEach(page => page.list.forEach(function (command, i) {
    const m = command.code === 401 && /to learn \\c\[2\](.+?)\\c\[0\]/.exec(command.parameters[0]);
    if (!m) return;
    let indent = command.indent;
    for (let j = i - 1; j >= 0 && indent > 0; j--) {
        const c = page.list[j];
        if (c.indent >= indent) continue;
        indent = c.indent;   // the block this line sits in, then the block around that one
        if (c.code === 111 && c.parameters[0] === 1 && GOD_NAMES.some(god => LEVEL[god] === c.parameters[1])) {
            const levels = hexen[c.parameters[1]] = hexen[c.parameters[1]] || {};
            const skills = levels[c.parameters[3]] = levels[c.parameters[3]] || [];
            if (skills.indexOf(m[1]) < 0) skills.push(m[1]);
            return;
        }
    }
})));
const line = (level, skills) => level + ': ' + skills.slice().sort().join(', ');
const atTheTable = god => Object.keys(hexen[LEVEL[god]] || {}).sort().map(level => line(level, hexen[LEVEL[god]][level]));
const inTheInspector = function (god) {
    const found = [];
    for (let level = 0; level < 6; level++) {
        S.$gameVariables.setValue(LEVEL[god], level);
        const said = /level (\d+) opens (.*)$/.exec(gods()[god]);
        if (said) found.push(line(said[1], said[2].split(', ')));
    }
    S.$gameVariables.setValue(LEVEL[god], 0);
    return found;
};
check('levels the Hexen table asks for', GOD_NAMES.map(god => atTheTable(god).length), [3, 2, 1, 2]);
GOD_NAMES.forEach(god => check('what each level of ' + god + ' opens, against the Hexen table', inTheInspector(god), atTheTable(god)));

// One prayer at one circle, for every circle and god: that god's count goes to
// 1 and that circle, and no other, becomes that god's.
const badPrayers = [];
circles.forEach((circle, n) => Object.keys(circle.byGod).forEach(function (god) {
    resetGods();
    pray(circle, god);
    const block = gods();
    const want = ALL_FREE.split(', ').map((free, i) => i === n ? (n + 1) + ' ' + god : free).join(', ');
    const counts = Object.keys(COUNTER).map(name => /prayers (-?\d+) of 3/.exec(block[name])[1]).join(',');
    const wantCounts = Object.keys(COUNTER).map(name => name === god ? 1 : 0).join(',');
    if (block.Circles !== want || counts !== wantCounts) badPrayers.push((n + 1) + ' ' + god + ': ' + block.Circles + ' / ' + counts);
}));
check('one prayer at each circle to each god (15 cases) shown wrong', badPrayers, []);

// The same circle again, then the wrong god at it.
resetGods();
const counts = () => ['Gro-goroth', 'Sylvian', 'Alll-mer'].map(god => /prayers (-?\d+) of 3/.exec(gods()[god])[1]).join(',');
pray(circles[0], 'Gro-goroth');
pray(circles[0], 'Gro-goroth');
check('the same god twice at one circle counts once', [counts(), gods().Circles], ['1,0,0', '1 Gro-goroth, 2 free, 3 free, 4 free, 5 free']);
pray(circles[0], 'Sylvian');
check('another god at that circle takes 1 from both, and the circle stays', [counts(), gods().Circles],
    ['0,-1,0', '1 Gro-goroth, 2 free, 3 free, 4 free, 5 free']);
pray(circles[0], 'Sylvian');
check('and again, every time', counts(), '-1,-2,0');

// Three circles for one god, then the game's own prayer event pays out.
['Gro-goroth', 'Sylvian', 'Alll-mer'].forEach(function (god) {
    resetGods();
    const seen = [];
    circles.slice(0, 3).forEach(function (circle) {
        pray(circle, god);
        play(prayerEvent.list);
        seen.push(gods()[god].split('; ').slice(0, 2).join('; '));
    });
    pray(circles[3], god);
    play(prayerEvent.list);
    seen.push(gods()[god].split('; ').slice(0, 2).join('; '));
    check('three prayers to ' + god + ', then a fourth', seen,
        ['level 0; prayers 1 of 3', 'level 0; prayers 2 of 3', 'level 1; prayer level given', 'level 1; prayer level given']);
});

// Closed circles. Every closing switch is turned on alone, and then every pair
// of them on the same circle. What the inspector should say is worked out from
// the maps: the tiles that still have their menu.
resetGods();
const closedText = function (circle, on) {
    const shut = circle.tiles.filter(tile => tile.some(id => on.indexOf(id) >= 0)).length;
    return shut === circle.tiles.length ? ' (closed)' : shut ? ' (' + shut + ' of ' + circle.tiles.length + ' tiles closed)' : '';
};
const badClosed = [], said = {};
let closedCases = 0;
circles.forEach(function (circle, n) {
    const sets = [];
    circle.closers.forEach(function (a, i) {
        sets.push([a]);
        circle.closers.slice(i + 1).forEach(b => sets.push([a, b]));
    });
    sets.forEach(function (on) {
        on.forEach(id => S.$gameSwitches.setValue(id, true));
        const want = ALL_FREE.split(', ').map((free, i) => i === n ? free + closedText(circle, on) : free).join(', ');
        closedCases++;
        said[closedText(circle, on)] = (said[closedText(circle, on)] || 0) + 1;
        if (gods().Circles !== want) badClosed.push(on.join('+') + ': ' + gods().Circles);
        on.forEach(id => S.$gameSwitches.setValue(id, false));
    });
});
check('closing switches, alone and in pairs: cases tried', closedCases, 140);
console.log('     what the maps say for those cases: ' + JSON.stringify(said));
check('closing switches shown wrong', badClosed, []);

// The statues and the nailed man, through their own events on the maps. Every
// answer is tried on a fresh one, and again on the page the game shows once it
// has been used. Each result is the three counts, then what the inspector
// marks as used.
const parse = run('JSON.parse');
const used = () => gods()['Once each'].split(', ').filter(entry => / used$/.test(entry)).map(entry => entry.replace(/ used$/, '')).join('+') || 'none';
const tryAll = function (shrine, afterUse) {
    const page = shrine.event.pages[afterUse ? 1 : 0];
    const menu = page.list.find(command => command.code === 102);
    return (menu ? menu.parameters[0] : []).filter(label => label !== 'Leave').map(function (label) {
        resetGods();
        S.$gameSwitches.setValue(shrine.used, afterUse);
        answer(parse(JSON.stringify(page.list)), [label]);
        return label + ': ' + counts() + ' ' + used();
    });
};
check('Gro-goroth\'s statue, fresh', tryAll(shrines[0], false), ['Pray Gro-goroth: 1,0,0 Gro-goroth statue',
    'Pray Sylvian: 0,-1,0 none', 'Pray Alll-mer: 0,0,-1 none', 'Pray God of the depths: 0,0,0 none']);
check('Gro-goroth\'s statue, used', tryAll(shrines[0], true), ['Pray Gro-goroth: -1,0,0 Gro-goroth statue',
    'Pray Sylvian: 0,0,0 Gro-goroth statue', 'Pray Alll-mer: 0,0,0 Gro-goroth statue', 'Pray God of the depths: 0,0,0 Gro-goroth statue']);
check('Sylvian\'s statue, fresh', tryAll(shrines[1], false), ['Pray Gro-goroth: -1,0,0 none',
    'Pray Sylvian: 0,1,0 Sylvian statue', 'Pray Alll-mer: 0,0,-1 none']);
check('Sylvian\'s statue, used', tryAll(shrines[1], true), ['Pray Gro-goroth: -1,0,0 Sylvian statue',
    'Pray Sylvian: 0,-1,0 Sylvian statue', 'Pray Alll-mer: 0,0,-1 Sylvian statue']);
check('the nailed man, fresh', tryAll(shrines[2], false), ['Sacrifice him: 0,0,1 Nailed man']);
check('the nailed man, afterwards: nothing to answer', tryAll(shrines[2], true), []);
check('Alll-mer\'s statue, fresh', tryAll(shrines[3], false), ['Pray Gro-goroth: 0,0,0 none',
    'Pray Sylvian: 0,0,0 none', 'Pray Alll-mer: 0,0,1 Alll-mer statue']);
// This one has a single page, and tests its own switch inside it.
check('Alll-mer\'s statue, a second prayer', (function () {
    resetGods();
    const list = shrines[3].event.pages[0].list;
    answer(parse(JSON.stringify(list)), ['Pray Alll-mer']);
    answer(parse(JSON.stringify(list)), ['Pray Alll-mer']);
    return counts() + ' ' + used();
})(), '0,0,1 Alll-mer statue');

resetGods();
console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
