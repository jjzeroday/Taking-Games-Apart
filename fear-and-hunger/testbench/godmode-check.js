// The check of god mode and the injury guard (blog post 1).
// It runs the game's real fighter code through game.js: the real engine and
// every plugin the game has switched on.
//
// Keys are not pressed here, because the page is a stand-in. FHX.god() with no
// value is the same call the F6 key makes, and FHX.injury() the F8 key.
//
// Usage: node godmode-check.js "<path to the game>\www"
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

const actor = S.$gameParty.members()[0];
const KNOCKOUT = 1, GUARD = 2, ARM = 3, BLEEDING = 5, LEG = 14, FRACTURE = 19, HEADLESS = 31;
const stateName = id => S.$dataStates[id].name;
const lost = () => actor.mhp - actor.hp;
const has = id => actor.isStateAffected(id);

// Both switches off, a healthy actor, then the switches as asked.
function reset(god, injury) {
    FHX.state.god = false; FHX.state.injury = false;
    actor.recoverAll();
    FHX.state.god = god; FHX.state.injury = injury;
}

console.log('test actor: ' + actor.name() + ', max health ' + actor.mhp);
console.log('states used: ' + [KNOCKOUT, GUARD, ARM, BLEEDING, LEG, FRACTURE, HEADLESS].map(id => id + ' ' + stateName(id)).join(', '));

reset(false, false);
actor.gainHp(-10);
check('[both off] 10 damage: health lost', lost(), 10);
actor.addState(ARM);
check('[both off] arm cut lands', has(ARM), true);
actor.addState(KNOCKOUT);
check('[both off] knockout applied directly: dead / health', [actor.isDead(), actor.hp], [true, 0]);

reset(true, false);
actor.gainHp(-10); actor.setHp(1);
check('[god only] 10 damage, then health set to 1: health lost', lost(), 0);
actor.addState(ARM);
check('[god only] arm cut lands while health is full: has arm cut / health lost', [has(ARM), lost()], [true, 0]);
actor.addState(LEG); actor.addState(HEADLESS); actor.addState(BLEEDING);
check('[god only] leg cut / headless / bleeding land', [has(LEG), has(HEADLESS), has(BLEEDING)], [true, true, true]);
actor.addState(KNOCKOUT);
check('[god only] knockout applied directly: dead', actor.isDead(), false);

reset(false, true);
actor.addState(ARM); actor.addState(LEG); actor.addState(HEADLESS); actor.addState(BLEEDING);
check('[injury only] arm cut / leg cut / headless / bleeding land',
    [has(ARM), has(LEG), has(HEADLESS), has(BLEEDING)], [false, false, false, false]);
actor.gainHp(-10);
check('[injury only] 10 damage: health lost', lost(), 10);
actor.setHp(0);
check('[injury only] health reaches 0: dead / has knockout', [actor.isDead(), has(KNOCKOUT)], [true, true]);

reset(false, true);
actor.addState(KNOCKOUT);
check('[injury only] knockout applied directly: dead', actor.isDead(), true);

reset(true, true);
actor.gainHp(-10); actor.addState(ARM); actor.addState(KNOCKOUT);
check('[both on] damage / arm cut / knockout: health lost, has arm cut, dead', [lost(), has(ARM), actor.isDead()], [0, false, false]);
actor.addState(GUARD);
check('[both on] a state that is not on the protected list still lands', has(GUARD), true);

// Enemies are never protected.
(function () {
    const enemy = new S.Game_Enemy(1, 0, 0);
    const before = enemy.hp;
    enemy.gainHp(-10);
    enemy.addState(ARM);
    const hurt = [before - enemy.hp, enemy.isStateAffected(ARM)];
    enemy.addState(KNOCKOUT);
    check('[both on] an enemy: health lost / has arm cut / dead', hurt.concat(enemy.isDead()), [10, true, true]);
})();

// The switches themselves, flipped the way the keys flip them.
reset(false, false);
actor.gainHp(-10); actor.addState(ARM);
FHX.god();
check('F6 call while hurt and missing an arm: god on / health lost / still has arm cut', [FHX.state.god, lost(), has(ARM)], [true, 0, true]);
FHX.injury();
check('F8 call: injury guard on / has arm cut', [FHX.state.injury, has(ARM)], [true, false]);
FHX.injury(); FHX.god();
check('both calls again: god / injury guard', [FHX.state.god, FHX.state.injury], [false, false]);

reset(false, false);
actor.addState(KNOCKOUT);
FHX.god(true);
check('god mode switched on while knocked out: dead / health lost', [actor.isDead(), lost()], [false, 0]);

reset(false, false);
actor.gainHp(-10); actor.addState(ARM); actor.addState(LEG); actor.setMp(40);
FHX.heal();
check('heal now (Home) with both switches off: health lost / arm cut / leg cut', [lost(), has(ARM), has(LEG)], [0, false, false]);
check('heal now (Home) fills Mind too: Mind / most it can be', [actor.mp, actor.mmp], [100, 100]);

// A fracture lowers the most health you can have, so it has to go before the refill.
reset(false, false);
actor.addState(FRACTURE);
const cappedAt = actor.mhp;
actor.setHp(1);
FHX.heal();
check('heal now (Home) after a fracture: most health with it / has fracture / health', [cappedAt, has(FRACTURE), actor.hp], [80, false, 100]);

// God mode is health only: switching it on leaves Mind where it was.
reset(false, false);
actor.setMp(40);
FHX.god(true);
check('god mode switched on with Mind at 40: Mind', actor.mp, 40);
reset(false, false);

console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
