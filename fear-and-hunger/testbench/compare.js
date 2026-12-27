// Compares the four characters in their starting gear (blog post 7).
// Each one swings at the first guard's torso, and takes the guard's cleaver,
// through the game's real battle code and with the same dice.
//
// Usage: node compare.js "<path to the game>\www"
'use strict';
const { sandbox, run } = require('./game.js');
const { $gameActors, $gameParty, $gameTroop, $dataWeapons, $dataArmors, Game_Enemy, Game_Action } = sandbox;

// name, actor number, then what they wear: weapon, shield, head, body, accessory
const LOADOUTS = [
    ['Mercenary',         1, ['Scimitar', null, null, 'Leather vest', null]],
    ['Knight, rear',      3, ['Long sword', 'Eagle crest shield', null, 'Plate mail', 'Leg guards']],
    ['Knight, spearhead', 3, ['Iron spear', null, null, 'Iron cuirass', 'Arm guards']],
    ['Dark Priest',       4, ['Short sword', null, null, "High priest's robe", null]],
    ['Outlander, bow',    5, ['Short bow', null, null, 'Fur armor', null]],
    ['Outlander, axe',    5, ['Axe', 'Wooden buckler', null, 'Fur armor', null]]
];

function dress(actorId, gear) {
    const actor = $gameActors.actor(actorId);
    actor.clearEquipments();
    gear.forEach(function (name, slot) {
        const list = slot === 0 ? $dataWeapons : $dataArmors;
        if (name) actor.forceChangeEquip(slot, list.find(item => item && item.name === name));
    });
    return actor;
}

let seed = 1;
run('Math').random = function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

const torso = new Game_Enemy(1, 0, 0);     // Guard [torso]
const cleaver = new Game_Enemy(4, 0, 0);   // Guard [left arm], the one holding the cleaver
$gameTroop._enemies.push(torso, cleaver);
$gameParty.onBattleStart();
$gameTroop.onBattleStart();

const SWINGS = 5000;
function measure(attacker, target, skillId) {
    let total = 0, landed = 0;
    seed = 1;                                // the same dice for everyone
    for (let i = 0; i < SWINGS; i++) {
        target.recoverAll();
        target.clearDamagePopup();
        const action = new Game_Action(attacker);
        if (skillId) action.setSkill(skillId); else action.setAttack();
        action.apply(target);
        if (target.result().isHit()) { landed++; total += target.result().hpDamage; }
    }
    return { perHit: total / landed, perSwing: total / SWINGS };
}

for (const [name, actorId, gear] of LOADOUTS) {
    const hero = dress(actorId, gear);
    const dealt = measure(hero, torso, 0);
    const taken = measure(cleaver, hero, 3);   // skill 3 is Hack
    console.log(name.padEnd(18) +
        ' hits for ' + dealt.perHit.toFixed(0) +
        ', kills in ' + (torso.mhp / dealt.perSwing).toFixed(1) + ' swings' +
        ', takes ' + taken.perHit.toFixed(0));
}
