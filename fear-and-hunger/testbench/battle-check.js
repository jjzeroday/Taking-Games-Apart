// The full check of "Always hit" and "Damage x10" (the numbers in blog post 4).
// It runs the game's real battle code through game.js: the real engine, every
// plugin the game has switched on, the real actors, enemies, skills and items.
//
// Each attempt is one real Game_Action.apply(target) call, the function where
// the game rolls hit, dodge and damage. The dice are fixed, so an attempt with a
// cheat on is compared with the very same attempt with it off.
//
// Usage: node battle-check.js "<path to the game>\www"      (takes about half a minute)
'use strict';
const { sandbox: S, run, failed } = require('./game.js');
const FHX = S.FHX;

const switchedOn = S.$plugins.filter(p => p.status).length;
console.log('plugins switched on: ' + switchedOn + ', crashed while loading: ' + (failed.join(' | ') || 'none'));

// Fixed dice and two helpers, defined inside the game so they use its own objects.
run(`
var __seed = 1;
Math.random = function () {
    __seed |= 0; __seed = (__seed + 0x6D2B79F5) | 0;
    var t = Math.imul(__seed ^ (__seed >>> 15), 1 | __seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function __attempt(subject, isItem, id, target, seed) {
    target.recoverAll();
    subject.recoverAll();
    // In the game each battler's picture empties this list every frame; no pictures run here.
    target.clearDamagePopup();
    subject.clearDamagePopup();
    __seed = seed;
    var action = new Game_Action(subject);
    if (isItem) action.setItem(id); else action.setSkill(id);
    action.apply(target);
    var r = target.result();
    return { used: r.used, missed: r.missed, evaded: r.evaded, hit: r.isHit(), hp: r.hpDamage, mp: r.mpDamage };
}
function __enemy(id) {
    $gameTroop.clear();
    $gameTroop._troopId = 1;
    var e = new Game_Enemy(id, 0, 0);
    $gameTroop._enemies = [e];
    e.onBattleStart();
    return e;
}
$gameParty.onBattleStart();
`);

const attempt = run('__attempt');
const makeEnemy = run('__enemy');
const setSwitches = (hit, damage) => { FHX.state.hit = hit; FHX.state.damage = damage; };

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log((ok ? 'ok   ' : 'FAIL ') + label + '  ->  ' + JSON.stringify(actual) +
        (ok ? '' : '   (expected ' + JSON.stringify(expected) + ')'));
}
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + '%' : 'n/a';

const hero = S.$gameParty.members()[0];
const attackId = hero.attackSkillId();
console.log('attacker: ' + hero.name() + ' (hit rate ' + Math.round(hero.hit * 100) + '%), basic attack is skill ' +
    attackId + ' ' + JSON.stringify(S.$dataSkills[attackId].name));

const enemyIds = [];
S.$dataEnemies.forEach((e, id) => { if (e && e.name) enemyIds.push(id); });
const enemyScope = it => it && it.name && it.scope >= 1 && it.scope <= 6;
const skillIds = [], itemIds = [];
S.$dataSkills.forEach((s, id) => { if (enemyScope(s)) skillIds.push(id); });
S.$dataItems.forEach((s, id) => { if (enemyScope(s)) itemIds.push(id); });

// One comparison of the same attempts under different switch settings.
function sweep(label, jobs, trials) {
    const t = { attempts: 0, base: { miss: 0, dodge: 0, hit: 0, unused: 0 },
        hitOn: { miss: 0, dodge: 0, hit: 0, differentDamage: 0, rescued: 0 },
        dmgOn: { differentOutcome: 0, x10: 0, capped: 0, zero: 0, healSame: 0, other: 0 },
        examples: [], errors: [] };
    for (const job of jobs) {
        const target = makeEnemy(job.enemy);
        for (let i = 0; i < trials; i++) {
            const seed = (job.enemy * 7919 + job.id * 104729 + i * 31 + (job.item ? 5 : 0)) | 0;
            let b, h, d;
            try {
                setSwitches(false, false); b = attempt(hero, job.item, job.id, target, seed);
                setSwitches(true, false);  h = attempt(hero, job.item, job.id, target, seed);
                setSwitches(false, true);  d = attempt(hero, job.item, job.id, target, seed);
            } catch (e) {
                if (t.errors.length < 5) t.errors.push((job.item ? 'item ' : 'skill ') + job.id + ' vs enemy ' + job.enemy + ': ' + e.message);
                setSwitches(false, false);
                continue;
            }
            t.attempts++;
            if (!b.used) { t.base.unused++; continue; }
            if (b.missed) t.base.miss++; else if (b.evaded) t.base.dodge++; else t.base.hit++;

            if (h.missed) t.hitOn.miss++; else if (h.evaded) t.hitOn.dodge++; else t.hitOn.hit++;
            if (b.hit) { if (h.hp !== b.hp || h.mp !== b.mp) t.hitOn.differentDamage++; }
            else if (h.hit) t.hitOn.rescued++;

            if (d.missed !== b.missed || d.evaded !== b.evaded) t.dmgOn.differentOutcome++;
            if (b.hit && d.hit) {
                if (b.hp > 0) {
                    if (d.hp === b.hp * 10) t.dmgOn.x10++;
                    else if (d.hp === 9999 && b.hp * 10 > 9999) t.dmgOn.capped++;
                    else { t.dmgOn.other++; if (t.examples.length < 8) t.examples.push({ job, base: b.hp, on: d.hp }); }
                } else if (b.hp === 0) { if (d.hp === 0) t.dmgOn.zero++; else t.dmgOn.other++; }
                else { if (d.hp === b.hp) t.dmgOn.healSame++; else t.dmgOn.other++; }
            }
        }
    }
    setSwitches(false, false);
    const used = t.attempts - t.base.unused;
    console.log('--- ' + label + ' ---');
    console.log('attempts: ' + t.attempts + (t.base.unused ? ' (' + t.base.unused + ' had no effect on that target and are left out)' : ''));
    console.log('cheats off:  missed ' + t.base.miss + ' (' + pct(t.base.miss, used) + '), dodged ' + t.base.dodge +
        ' (' + pct(t.base.dodge, used) + '), landed ' + t.base.hit + ' (' + pct(t.base.hit, used) + ')');
    console.log('Always hit:  missed ' + t.hitOn.miss + ', dodged ' + t.hitOn.dodge + ', landed ' + t.hitOn.hit +
        '; turned ' + t.hitOn.rescued + ' misses and dodges into hits');
    console.log('Damage x10:  exactly x10 on ' + t.dmgOn.x10 + ', held at the 9999 cap on ' + t.dmgOn.capped +
        ', zero stayed zero on ' + t.dmgOn.zero + ', healing unchanged on ' + t.dmgOn.healSame + ', anything else ' + t.dmgOn.other);
    check(label + ': with Always hit, misses + dodges', t.hitOn.miss + t.hitOn.dodge, 0);
    check(label + ': Always hit changed the damage of an attack that would have landed anyway', t.hitOn.differentDamage, 0);
    check(label + ': Damage x10 changed whether an attack landed', t.dmgOn.differentOutcome, 0);
    check(label + ': Damage x10 results that are neither x10 nor capped', t.dmgOn.other, 0);
    check(label + ': attempts that crashed', t.errors.length, 0);
    t.examples.forEach(x => console.log('    example: ' + JSON.stringify(x)));
    t.errors.forEach(x => console.log('    error: ' + x));
}

// A. the basic attack against every enemy in the game
sweep('basic attack vs all ' + enemyIds.length + ' enemies',
    enemyIds.map(enemy => ({ enemy, id: attackId, item: false })), 30);

// B. every skill and item that targets enemies, against a spread of enemies:
//    the 15 hardest to hit, plus every 20th enemy in the list
const byDodge = enemyIds.slice().sort((a, b) => makeEnemy(b).eva - makeEnemy(a).eva);
const sample = byDodge.slice(0, 15).concat(enemyIds.filter((id, i) => i % 20 === 0));
const jobs = [];
for (const enemy of sample) {
    skillIds.forEach(id => jobs.push({ enemy, id, item: false }));
    itemIds.forEach(id => jobs.push({ enemy, id, item: true }));
}
sweep(skillIds.length + ' skills and ' + itemIds.length + ' items that target enemies vs ' + sample.length + ' enemies', jobs, 4);

// C. enemies attacking you must be untouched by both cheats
(function () {
    let n = 0, same = 0, errors = 0;
    for (const enemyId of enemyIds.filter((id, i) => i % 5 === 0)) {
        const enemy = makeEnemy(enemyId);
        const actions = (S.$dataEnemies[enemyId].actions || []).map(a => a.skillId)
            .filter((id, i, arr) => arr.indexOf(id) === i && S.$dataSkills[id] && S.$dataSkills[id].scope >= 1 && S.$dataSkills[id].scope <= 6);
        for (const skillId of actions) {
            for (let i = 0; i < 6; i++) {
                const seed = (enemyId * 131 + skillId * 17 + i) | 0;
                try {
                    setSwitches(false, false); const off = attempt(enemy, false, skillId, hero, seed);
                    setSwitches(true, true);   const on = attempt(enemy, false, skillId, hero, seed);
                    n++;
                    if (JSON.stringify(off) === JSON.stringify(on)) same++;
                } catch (e) { errors++; }
            }
        }
    }
    setSwitches(false, false);
    console.log('--- enemies attacking you ---');
    check('enemy attacks on you: some ran / identical with both cheats on / crashed', [n > 0, same === n, errors], [true, true, 0]);
    console.log('    (' + n + ' attempts)');
})();

// D. your own party attacking each other must be untouched too
(function () {
    const ally = S.$gameActors.actor(S.$dataActors.findIndex((a, id) => a && id !== hero.actorId()));
    let same = 0;
    for (let i = 0; i < 200; i++) {
        setSwitches(false, false); const off = attempt(hero, false, attackId, ally, 9000 + i);
        setSwitches(true, true);   const on = attempt(hero, false, attackId, ally, 9000 + i);
        if (JSON.stringify(off) === JSON.stringify(on)) same++;
    }
    setSwitches(false, false);
    console.log('--- your party attacking each other ---');
    check('party member hitting a party member: identical with both cheats on, out of 200', same, 200);
})();

console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
