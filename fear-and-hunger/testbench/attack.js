// One fighter, one enemy, and the game's own attack code.
// Usage: node attack.js "<path to the game>\www"
'use strict';
const { sandbox, run, failed } = require('./game.js');
const { $gameParty, $gameTroop, Game_Enemy, Game_Action, FHX } = sandbox;

console.log('plugins that crashed while loading:', failed);

const hero = $gameParty.members()[0];
const enemy = new Game_Enemy(1, 0, 0);   // enemy 1 in the data: Guard [torso]
$gameTroop._enemies.push(enemy);
$gameParty.onBattleStart();
$gameTroop.onBattleStart();

function attack() {
    enemy.recoverAll();
    enemy.clearDamagePopup();   // in the game, the enemy's picture empties this every frame
    const action = new Game_Action(hero);
    action.setAttack();
    action.apply(enemy);
    return enemy.result();
}

console.log(hero.name() + ' attacks ' + enemy.name() + ' (' + enemy.mhp + ' health)');
for (let i = 0; i < 10; i++) {
    const r = attack();
    console.log(r.missed ? 'miss' : r.evaded ? 'dodge' : 'hit for ' + r.hpDamage);
}

// Fixed dice: the same start number always gives the same rolls.
let seed = 1;
run('Math').random = function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

// Every attack happens twice with the same rolls: switch off, then switch on.
let off = 0, on = 0;
for (let i = 0; i < 10000; i++) {
    const start = seed;   // remember where the dice are

    FHX.state.hit = false;
    if (attack().isHit()) off++;

    seed = start;         // rewind them
    FHX.state.hit = true;
    if (attack().isHit()) on++;
}
console.log('Always hit off:', off, 'of 10000 landed');
console.log('Always hit on: ', on, 'of 10000 landed');
