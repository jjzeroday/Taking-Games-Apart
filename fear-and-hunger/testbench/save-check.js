// Reads a save file as plain text, without loading it, and lists the steps in it
// that are not the game's own. Run: node save-check.js <www folder> <save file>
const fs = require('fs');
const path = require('path');
const www = process.argv[2];
const LZString = require(path.join(www, 'js/libs/lz-string.js'));

// A save is text, compressed. Read as plain data, nothing in it can run.
const save = JSON.parse(LZString.decompressFromBase64(fs.readFileSync(process.argv[3], 'utf8')));

// The game numbers every object ("@c"), wraps every list ("@a"), and writes an
// object it has already written as a pointer ("@r"). plain() undoes all three.
const byNumber = {};
(function index(v) {
    if (!v || typeof v !== 'object') return;
    if (v['@c']) byNumber[v['@c']] = v;
    Object.keys(v).forEach(k => index(v[k]));
})(save);
function plain(v) {
    if (!v || typeof v !== 'object') return v;
    if (v['@r']) return plain(byNumber[v['@r']]);
    if (v['@a'] || Array.isArray(v)) return (v['@a'] || v).map(plain);
    const out = {};
    Object.keys(v).filter(k => k[0] !== '@').forEach(k => { out[k] = plain(v[k]); });
    return out;
}

// Everything in the save that holds steps: an event that was running, and a
// route a character was walking. Also the kind each object claims to be.
const held = [], maps = new Set([save.map._mapId]), kinds = new Set();
(function find(v, where) {
    if (!v || typeof v !== 'object') return;
    if (v['@']) kinds.add(v['@']);
    if (v._list) { held.push({ where: where, steps: plain(v._list) }); maps.add(v._mapId); }
    ['_moveRoute', '_originalMoveRoute'].forEach(function (k) {
        if (v[k]) held.push({ where: where + '.' + k, steps: plain(v[k]).list });
    });
    Object.keys(v).forEach(k => find(v[k], k[0] === '@' ? where : (where ? where + '.' : '') + k));
})(save, '');

// The same things in the game's own data: the events of the maps the save names,
// and the common events. A whole list is known, and so is each step in it.
const lists = new Set(), steps = new Set();
function learn(list) {
    lists.add(JSON.stringify(list));
    list.forEach(function (step) {
        steps.add(JSON.stringify(step));
        if (step.code === 205) learn(step.parameters[1].list);
    });
}
const data = file => JSON.parse(fs.readFileSync(path.join(www, 'data', file), 'utf8'));
data('CommonEvents.json').filter(Boolean).forEach(event => learn(event.list));
maps.forEach(function (id) {
    if (!id) return;
    data('Map' + String(id).padStart(3, '0') + '.json').events.filter(Boolean).forEach(function (event) {
        event.pages.forEach(function (page) { learn(page.list); learn(page.moveRoute.list); });
    });
});

// Compare. A list the game doesn't have is printed with the steps that are new.
let odd = 0;
const count = held.reduce((sum, h) => sum + h.steps.length, 0);
console.log(held.length + ' lists of steps, ' + count + ' steps in all');
held.forEach(function (h) {
    if (lists.has(JSON.stringify(h.steps))) return;
    odd++;
    console.log(h.where + ': ' + h.steps.length + ' steps, not a list the game has');
    h.steps.forEach(function (step, i) {
        if (!steps.has(JSON.stringify(step))) console.log('    step ' + i + ' is new: ' + step.code + ' ' + JSON.stringify(step.parameters).slice(0, 110));
    });
});

// Two settings that the message plugin runs as code, and kinds the game doesn't save.
['_messageRows', '_messageWidth'].forEach(function (k) {
    const v = save.system[k];
    if (v !== undefined && !/^\d+$/.test(v)) { odd++; console.log('system.' + k + ' is not a number: ' + JSON.stringify(v).slice(0, 110)); }
});
kinds.forEach(function (kind) {
    if (!/^Game_/.test(kind)) { odd++; console.log('an object claims to be a ' + kind); }
});
console.log(odd ? 'To look at before you load this save: ' + odd : 'Every list is the game\'s own. Nothing odd found.');
