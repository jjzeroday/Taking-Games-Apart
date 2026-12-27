// The check of the hunger lock and the fear lock (blog post 1).
// It plays the game's own events through game.js: the hunger tick, a small
// meal, the darkness tick, a bottle of ale and an enemy's fear attack.
//
// Keys are not pressed here, because the page is a stand-in. FHX.hunger() with
// no value is the same call the F7 key makes, and FHX.fear() the F10 key.
//
// Usage: node locks-check.js "<path to the game>\www"
'use strict';
const { sandbox: S, failed } = require('./game.js');
const FHX = S.FHX;

console.log('plugins crashed while loading: ' + (failed.join(' | ') || 'none'));

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}

// Plays a list of event commands to the end, waits included.
function play(list) {
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(list, 0);
    for (let frames = 0; frames < 5000 && interpreter.isRunning(); frames++) interpreter.update();
    if (interpreter.isRunning()) throw new Error('the event did not finish');
}
// The meal ends with a pop-up line ("feels a little less hungry"), and the game
// asks the current screen for its pop-up window. An empty screen has none.
S.SceneManager._scene = {};
const event = id => S.$dataCommonEvents[id].list;
const named = id => id + ' ' + S.$dataCommonEvents[id].name;

const actor = S.$gameParty.members()[0];
const HUNGER_TICK = 126, SMALL_MEAL = 31, DARKNESS = 292, GIVE_ALE = 297;
const FOOD_SMALL = 51;       // the state a small meal leaves until event 31 turns it into EXP
const PURE_FEAR = 251, HURTING = 12;

// A healthy actor with both locks off, at a chosen Mind and EXP. The numbers
// are picked to sit between the points where the game prints a warning.
function reset(mind, exp) {
    FHX.state.hunger = false; FHX.state.fear = false;
    actor.recoverAll();
    actor.setMp(mind);
    actor.changeExp(exp, false);
}
const hunger = () => actor.nextRequiredExp();   // the number the game's menu shows

console.log('test actor: ' + actor.name() + ', Mind ' + actor.mp + ' of ' + actor.mmp);
console.log('events used: ' + [HUNGER_TICK, SMALL_MEAL, DARKNESS, GIVE_ALE].map(named).join(', '));
console.log('skills used: ' + [PURE_FEAR, HURTING].map(id => id + ' ' + S.$dataSkills[id].name).join(', '));

//--- Hunger -------------------------------------------------------------------
reset(100, 140);
play(event(HUNGER_TICK));
check('[lock off] one hunger tick: EXP / hunger in the menu', [actor.currentExp(), hunger()], [139, 18]);

reset(100, 140);
FHX.hunger();
play(event(HUNGER_TICK));
check('[hunger lock] one hunger tick: lock on / EXP / hunger', [FHX.state.hunger, actor.currentExp(), hunger()], [true, 140, 17]);
actor.addState(FOOD_SMALL);
play(event(SMALL_MEAL));
check('[hunger lock] a small meal still feeds you: EXP / hunger', [actor.currentExp(), hunger()], [147, 10]);
FHX.hunger();
play(event(HUNGER_TICK));
check('[lock off again] one hunger tick: lock on / EXP', [FHX.state.hunger, actor.currentExp()], [false, 146]);

//--- Fear ---------------------------------------------------------------------
reset(60, 140);
play(event(DARKNESS));
check('[lock off] one tick of darkness: Mind', actor.mp, 59);

reset(60, 140);
FHX.fear();
play(event(DARKNESS));
check('[fear lock] one tick of darkness: lock on / Mind', [FHX.state.fear, actor.mp], [true, 60]);

// The command the ale event runs once you hand the bottle over.
const ale = event(GIVE_ALE).find(command => command.code === 312);
play([{ code: 312, indent: 0, parameters: ale.parameters }, { code: 0, indent: 0, parameters: [] }]);
check('[fear lock] a bottle of ale still calms you: Mind gained by the command / Mind', [ale.parameters[4], actor.mp], [35, 95]);

// An enemy's fear attack, through the game's battle code.
const enemy = new S.Game_Enemy(1, 0, 0);
S.$gameTroop._enemies.push(enemy);
S.$gameParty.onBattleStart();
S.$gameTroop.onBattleStart();
function scare() {
    const before = actor.mp;
    actor.clearDamagePopup();
    const action = new S.Game_Action(enemy);
    action.setSkill(PURE_FEAR);
    action.apply(actor);
    return before - actor.mp;
}
check('[fear lock] an enemy uses Pure fear: Mind lost', scare(), 0);

actor.useItem(S.$dataSkills[HURTING]);
check('[fear lock] casting Hurting still costs Mind: cost / Mind', [S.$dataSkills[HURTING].mpCost, actor.mp], [40, 55]);

FHX.heal();
check('[fear lock] heal now (Home) fills Mind: Mind', actor.mp, 100);
actor.setMp(55);
check('[fear lock] the lock holds against a plain "set Mind to 55" too: Mind', actor.mp, 100);

FHX.fear();
actor.setMp(55);
check('[lock off again] an enemy uses Pure fear: lock on / Mind lost at all', [FHX.state.fear, scare() > 0], [false, true]);
actor.setMp(55);
play(event(DARKNESS));
check('[lock off again] one tick of darkness: Mind', actor.mp, 54);

// No enemy check here: none of the game's 600 enemies has any Mind to lose.

reset(100, 140);
console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
