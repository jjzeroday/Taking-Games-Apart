// The check of the intro's choices (blog post 6).
// It plays the intro for all four characters, with every combination of
// answers, through the game's own event code (Game_Interpreter), and compares
// what each run ends with against the list in PICKS below.
//
// Nothing is drawn, so the commands that only make sense on a screen are
// skipped: moving, animations, sound, the video, the name box and the save
// screen. None of them change the party.
//
// Usage: node intro-check.js "<path to the game>\www"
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

// ---------------------------------------------------------------------------
// What we expect, written down from reading the event.
// ---------------------------------------------------------------------------
const SELECT = { Mercenary: 246, Knight: 242, 'Dark Priest': 243, Outlander: 244 };   // the "who did you pick" switches
const ACTOR = { Mercenary: 1, Knight: 3, 'Dark Priest': 4, Outlander: 5 };

// Before the first question. Everyone also carries 3 torches and 2 lucky coins.
const START = {
    Mercenary:     { skills: ['Run', 'Talk'], wearing: ['Scimitar', 'Leather vest'] },
    Knight:        { skills: ['Run', 'Talk', 'Defence stance', 'Fast attack'], wearing: ['Long sword', 'Eagle crest shield', 'Plate mail'] },
    'Dark Priest': { skills: ['Run', 'Talk', 'Counter-magic'], wearing: ['Short sword', "High priest's robe"] },
    Outlander:     { skills: ['Run', 'Talk', 'War cry'], wearing: ['Short bow', 'Fur armor'] }
};

// learn / forget: skills.  bag: items gained.  wearing: the full outfit afterwards.
// unlocksDash: the hidden switch.  dash: 'always', or 'if unlocked'.
const PICKS = {
    Mercenary: {
        'Become a pickpocket': { learn: ['Steal'] },
        'Become a burglar': { learn: ['Lockpicking'] },
        'Lead a honest life': { bag: { 'Silver coin': 30 } },
        'Abandon your comrades': { learn: ['Escape plan'] },
        'Fight to the last breath': { bag: { 'Silver coin': 30 } },
        'Go drinking and get laid at the brothel': { bag: { 'Wine vial': 1, 'Bottle of whiskey': 1, 'Ale': 1 } },
        'Stock up food for the mission': { bag: { 'Dried meat': 3, 'Moldy bread': 1, 'Cheese': 1 } },
        'Stock up healing items for the mission': { bag: { 'Blue vial': 1, 'Cloth fragment': 2 } },
        'Rush straight for your mission': { dash: 'always' }
    },
    Knight: {
        'Quickly stepped aside and dodged it': { forget: ['Defence stance'] },
        'Raised your buckler in defence': { forget: ['Fast attack'] },
        'Break ties with your family and run away.': { unlocksDash: true },
        'Listen to your family and stay as a holy knight.': { bag: { 'Silver coin': 20 } },
        'Take the rear and manage defences.': { wearing: ['Long sword', 'Eagle crest shield', 'Plate mail', 'Leg guards'] },
        'Spearhead the coming assault.': { wearing: ['Iron spear', 'Iron cuirass', 'Arm guards'] },
        'Stock up on equipment': { bag: { 'Tinderbox': 7, 'Quill': 1, 'Blue vial': 1 } },
        'Stock up on food': { bag: { 'Dried meat': 3, 'Moldy bread': 1, 'Cheese': 1 } },
        'Rush straight after him': { dash: 'if unlocked' }
    },
    'Dark Priest': {
        'Strike your dagger to her spine while she walks away': { learn: ['Necromancy'] },
        'Accept your defeat': { learn: ['Mastery over insects'] },
        'Set the temple on fire and leave': { learn: ['Pyromancy trick'] },
        'Quietly leave and run away without revenge': { bag: { 'Alchemillia vol. 1': 1 }, unlocksDash: true },
        'Pray for Gro-goroth': { affinity: ['Gro-goroth', 3] },
        'Pray for Sylvian': { affinity: ['Sylvian', 2] },
        'Pray for Alll-Mer': { affinity: ['Alll-Mer', 1] },
        'Pray for God of the Depths': { affinity: ['God of the Depths', 2] },
        'Stock up on magical items': { bag: { 'Soul stone': 1 } },
        'Stock up on intoxicants': { bag: { 'Pipe': 1, 'Opium powder': 1 } },
        'Stock up on healing items': { bag: { 'Blue vial': 1, 'Cloth fragment': 2 } },
        'Rush straight after him': { dash: 'if unlocked' }
    },
    Outlander: {
        'Choose bow & arrows': { bag: { 'Iron arrow': 5 } },
        'Choose an axe and shield': { wearing: ['Axe', 'Wooden buckler', 'Fur armor'] },
        'Devour your fallen comrades': { learn: ['Devour'] },
        "Don't give in": { learn: ['Bloodlust'] },
        'Take souveniers from Vinland': { bag: { 'Soul stone': 1 } },
        'HEADS': { coinCall: 1 },
        'TAILS': { coinCall: 2 },
        "Don't touch anything and flee back to your ship": { unlocksDash: true },
        'Stock up on equipment': { bag: { 'Iron arrow': 3, 'Bear trap': 1 } },
        'Stock up on food': { bag: { 'Dried meat': 1, 'Moldy bread': 1, 'Carrot': 3 } },
        'Stock up on healing items': { bag: { 'Blue herb': 4, 'White vial': 1, 'Cloth fragment': 2 } },
        'Rush straight after him': { dash: 'if unlocked' }
    }
};

// Saying no to "Play intro?" gives a fixed kit instead.
const SKIPPED = {
    Mercenary:     { skills: ['Run', 'Talk', 'Lockpicking', 'Escape plan'], wearing: START.Mercenary.wearing, bag: {} },
    Knight:        { skills: START.Knight.skills, wearing: START.Knight.wearing, bag: {} },
    'Dark Priest': { skills: ['Run', 'Talk', 'Counter-magic', 'Needle worm', 'Necromancy'], wearing: START['Dark Priest'].wearing, bag: {} },
    Outlander:     { skills: ['Run', 'Talk', 'War cry', 'Devour'], wearing: START.Outlander.wearing, bag: { 'Iron arrow': 5, 'Bear trap': 1 } }
};

// The skills the skill table (the Hexen) keeps a switch for.
const TABLE = { 1185: 'Lockpicking', 1187: 'Steal', 1188: 'Dash', 1189: 'Defence stance', 1211: 'Fast attack', 1192: 'Devour',
                1193: 'War cry', 1195: 'Counter-magic', 1199: 'Necromancy', 1200: 'Pyromancy trick', 1207: 'Mastery over insects' };
const GODS = { 'Gro-goroth': 162, 'Sylvian': 163, 'Alll-Mer': 164, 'God of the Depths': 165 };   // the affinity variables
const PHOBIAS = ['Zoophobia', 'Necrophobia', 'Phasmophobia', 'Rhabdophobia', 'Teratophobia', 'Erotophobia'];

function expected(who, picks, coin) {
    const e = { skills: START[who].skills.slice(), wearing: START[who].wearing.slice(), bag: { 'Torch': 3, 'Lucky coin': 2 },
                affinity: {}, panophobia: false };
    let unlocked = false;
    for (const label of picks) {
        const pick = PICKS[who][label];
        if (!pick) throw new Error(who + ': a choice the list does not know: ' + label);
        (pick.learn || []).forEach(s => e.skills.push(s));
        (pick.forget || []).forEach(s => e.skills.splice(e.skills.indexOf(s), 1));
        Object.keys(pick.bag || {}).forEach(k => { e.bag[k] = (e.bag[k] || 0) + pick.bag[k]; });
        if (pick.wearing) e.wearing = pick.wearing.slice();
        if (pick.affinity) e.affinity[pick.affinity[0]] = pick.affinity[1];
        if (pick.unlocksDash) unlocked = true;
        if (pick.dash === 'always' || (pick.dash === 'if unlocked' && unlocked)) e.skills.push('Dash');
        if (pick.coinCall && pick.coinCall !== coin) e.panophobia = true;
    }
    return e;
}

// ---------------------------------------------------------------------------
// Playing it.
// ---------------------------------------------------------------------------
const P = S.Game_Interpreter.prototype;
[205, 212, 241, 242, 245, 246, 249, 250, 251, 261, 303, 352].forEach(code => { P['command' + code] = () => true; });

// The dice: one fixed number for a whole run, so a run always ends the same way.
// 0.1 makes the coin land on 1 (heads), 0.9 on 2 (tails).
let dice = 0.1;
run('Math').random = () => dice;
const coinFace = () => dice < 0.5 ? 1 : 2;

const parse = run('JSON.parse');
const mapEvent = (mapId, eventId) => JSON.parse(fs.readFileSync(
    path.join(process.argv[2], 'data', 'Map' + String(mapId).padStart(3, '0') + '.json'), 'utf8')).events[eventId];
const startEvent = mapEvent(10, 1);    // pick a character, pick a mode, "Play intro?"
const introEvent = mapEvent(73, 4);    // the questions

// Runs one page of an event to its end, or until it sends the player to another map.
// Each question is answered from `answers`; `asked` collects what was asked.
function play(event, pageIndex, mapId, answers, asked) {
    S.$gameMap._mapId = mapId;
    const interpreter = new S.Game_Interpreter();
    interpreter.setup(parse(JSON.stringify(event.pages[pageIndex].list)), event.id);
    for (let steps = 0; interpreter.isRunning(); steps++) {
        if (steps > 200000) throw new Error('the event did not finish');
        interpreter.update();
        const message = S.$gameMessage;
        if (message.isChoice()) {
            const options = Array.prototype.slice.call(message._choices).map(t => t.replace(/\\c\[\d+\]/g, ''));
            const n = asked.length < answers.length ? answers[asked.length] : 0;
            asked.push({ options: options, picked: n });
            message.onChoice(n);
        }
        message.clear();                       // nobody is reading, so close the text box
        if (S.$gamePlayer.isTransferring()) {
            const to = S.$gamePlayer._newMapId;
            S.$gamePlayer.clearTransferInfo();
            return to;
        }
    }
    return 0;
}

function lookAt(who) {
    const actor = S.$gameActors.actor(ACTOR[who]);
    const names = list => Array.prototype.map.call(list, x => x && x.name).filter(Boolean);
    const bag = {};
    Array.prototype.forEach.call(S.$gameParty.allItems(), item => { bag[item.name] = S.$gameParty.numItems(item); });
    const affinity = {};
    Object.keys(GODS).forEach(god => { const v = S.$gameVariables.value(GODS[god]); if (v) affinity[god] = v; });
    const states = names(actor.states());
    return {
        skills: names(actor.skills()), wearing: names(actor.equips()), bag: bag, affinity: affinity,
        panophobia: states.indexOf('Panophobia') >= 0,
        phobias: states.filter(s => PHOBIAS.indexOf(s) >= 0),
        table: Object.keys(TABLE).filter(id => S.$gameSwitches.value(Number(id))).map(id => TABLE[id])
    };
}

// One whole run: a new game, pick the character, the first mode, then the intro or not.
function runOnce(who, answers, playIntro) {
    S.DataManager.createGameObjects();
    S.$gameParty.setupStartingMembers();
    S.$gameSwitches.setValue(SELECT[who], true);
    play(startEvent, 2, 10, [], []);                                   // names, torches, the party
    const to = play(startEvent, 4, 10, [0, playIntro ? 0 : 1], []);    // "Fear & Hunger", then "Play intro?"
    const asked = [];
    if (playIntro) {
        if (to !== 73) throw new Error('expected to arrive at the intro map, got map ' + to);
        play(introEvent, 0, 73, [], []);
        play(introEvent, 1, 73, answers, asked);
        if (play(introEvent, 2, 73, [1], []) !== 74) throw new Error('the intro did not end at the fortress');   // "Save?" No
    } else if (to !== 74) throw new Error('skipping the intro did not lead to the fortress');
    return { picks: asked.map(a => a.options[a.picked]), answers: asked.map(a => a.picked), sizes: asked.map(a => a.options.length), end: lookAt(who) };
}

// Every combination: answer "first option" to everything, then branch on each question that came up.
function everyRun(who) {
    const runs = [], seen = {};
    (function explore(answers) {
        const r = runOnce(who, answers, true);
        if (seen[r.answers.join()]) return;
        seen[r.answers.join()] = true;
        runs.push(r);
        for (let i = answers.length; i < r.sizes.length; i++) {
            for (let k = 1; k < r.sizes[i]; k++) explore(r.answers.slice(0, i).concat(k));
        }
    })([]);
    return runs;
}

const sorted = list => list.slice().sort();
const sortedBag = bag => sorted(Object.keys(bag)).map(k => k + ' x' + bag[k]);
function matches(who, r, coin) {
    const e = expected(who, r.picks, coin), a = r.end;
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const ok = same(sorted(a.skills), sorted(e.skills)) && same(sorted(a.wearing), sorted(e.wearing)) &&
        same(sortedBag(a.bag), sortedBag(e.bag)) && same(a.affinity, e.affinity) && a.panophobia === e.panophobia &&
        a.phobias.length === 1 &&                                                   // one random phobia, always
        same(sorted(a.table), sorted(a.skills.filter(s => Object.values(TABLE).indexOf(s) >= 0)));   // the table marks what you know
    if (!ok) console.log('     differs: ' + who + ' / ' + r.picks.join(' / ') + '\n       got      ' + JSON.stringify(a) + '\n       expected ' + JSON.stringify(e));
    return ok;
}

FHX.state.coin = false;
const allRuns = {};
let total = 0;
Object.keys(SELECT).forEach(function (who) {
    dice = 0.1;
    const runs = everyRun(who);
    allRuns[who] = runs;
    total += runs.length;
    check(who + ': combinations of answers / that end with exactly what the list says',
        [runs.length, runs.filter(r => matches(who, r, coinFace())).length],
        [{ Mercenary: 24, Knight: 24, 'Dark Priest': 48, Outlander: 48 }[who], runs.length]);
});
check('combinations in all', total, 144);

// "Rush" only gives Dash after the pick that unlocks it. The Mercenary always gets it.
Object.keys(SELECT).forEach(function (who) {
    const rush = allRuns[who].filter(r => /^Rush/.test(r.picks[r.picks.length - 1]));
    const unlocked = r => r.picks.some(label => PICKS[who][label].unlocksDash);
    const dash = r => r.end.skills.indexOf('Dash') >= 0;
    const always = who === 'Mercenary';
    check(who + ': Rush runs / Dash when it should be / nothing when it should not',
        [rush.length, rush.filter(r => (always || unlocked(r)) && dash(r)).length, rush.filter(r => !always && !unlocked(r) && !dash(r)).length],
        [rush.length, rush.filter(r => always || unlocked(r)).length, rush.filter(r => !always && !unlocked(r)).length]);
    check(who + ': Rush runs that got nothing at all', rush.filter(r => !dash(r)).length,
        { Mercenary: 0, Knight: 4, 'Dark Priest': 8, Outlander: 8 }[who]);
});

// The Outlander's coin, with the coin landing each way.
const flips = allRuns.Outlander.filter(r => r.picks.indexOf('HEADS') >= 0 || r.picks.indexOf('TAILS') >= 0);
function flipAll(face) {
    dice = face === 1 ? 0.1 : 0.9;
    const out = flips.map(r => runOnce('Outlander', r.answers, true));
    dice = 0.1;
    return out;
}
const called = r => r.picks.indexOf('HEADS') >= 0 ? 1 : 2;
const pano = r => r.end.panophobia;
const stone = r => r.end.bag['Soul stone'] === 1;
[1, 2].forEach(function (face) {
    const again = flipAll(face);
    check('coin lands ' + (face === 1 ? 'heads' : 'tails') + ': flips / all match the list / called right and clean / called wrong and Panophobia / got the Soul stone',
        [again.length, again.filter(r => matches('Outlander', r, face)).length, again.filter(r => called(r) === face && !pano(r)).length,
         again.filter(r => called(r) !== face && pano(r)).length, again.filter(stone).length],
        [32, 32, 16, 16, 32]);
});

// The plugin's "Win coin flips" switch (the Delete key) covers this flip too.
FHX.state.coin = true;
check('Win coin flips on: flips / clean', [64, flipAll(1).concat(flipAll(2)).filter(r => !pano(r)).length], [64, 64]);
FHX.state.coin = false;

// Saying no to the intro.
Object.keys(SELECT).forEach(function (who) {
    const end = runOnce(who, [], false).end, want = SKIPPED[who];
    const bag = Object.assign({ 'Torch': 3, 'Lucky coin': 2 }, want.bag);
    check(who + ': intro skipped: skills / wearing / bag / affinity',
        [sorted(end.skills), sorted(end.wearing), sortedBag(end.bag), end.affinity],
        [sorted(want.skills), sorted(want.wearing), sortedBag(bag), {}]);
});

console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
