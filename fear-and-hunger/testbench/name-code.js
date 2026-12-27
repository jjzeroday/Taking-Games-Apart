// Gives the party leader a name, as if typed on the name screen, and prints what
// the game's windows make of it. Run: node name-code.js <www folder> [name]
const { sandbox, run } = require('./game.js');
const { $gameParty, $gameVariables, $gameMessage, BattleManager } = sandbox;

// The name, and the layout roll from my run.
const name = process.argv[3] || '\\v[121]';
$gameParty.leader().setName(name);
$gameVariables.setValue(121, 2);

// A message window with no screen behind it. It can still turn codes into text.
// In the game, an error here is the end: the engine stops and shows it.
const box = Object.create(sandbox.Window_Message.prototype);
function shown(text) {
    try { return box.convertEscapeCharacters(text); } catch (e) { return 'the game stops: ' + e.message; }
}

// Dialogue asks for the name with a code of its own.
console.log('dialogue   Hello \\N[1]!  ->  ' + shown('Hello \\N[1]!'));

// The battle screen puts the name into the line first, then hands the line over.
[['win', 'displayVictoryMessage'], ['lose', 'displayDefeatMessage'], ['run', 'displayEscapeSuccessMessage']].forEach(function (line) {
    $gameMessage.clear();
    BattleManager[line[1]]();
    const text = $gameMessage.allText();
    console.log(line[0].padEnd(11) + text + '  ->  ' + shown(text));
});
$gameMessage.clear();

// The name screen with no screen. Each string is the keys that arrive in one frame.
const keyboard = run('NameInputManager');
function type(frames) {
    const edit = Object.create(sandbox.Window_NameEdit.prototype);
    Object.assign(edit, { _name: '', _index: 0, _maxLength: 10, refresh: function () {} });
    const keys = Object.create(sandbox.Window_NameInput.prototype);
    Object.assign(keys, { _editWindow: edit, active: true, isOpen: () => true });
    frames.forEach(function (frame) {
        frame.split('').forEach(ch => keyboard.onKeyPress({ keyCode: ch.charCodeAt(0), charCode: ch.charCodeAt(0) }));
        keys.processHandling();
    });
    return edit.name();
}
const slow = type('abcdefghijkl'.split(''));
const fast = type('ab cd ef gh ij kl mn op qr st uv wx'.split(' '));
console.log('one key a frame, 12 keys    ' + slow + ' (' + slow.length + ' letters)');
console.log('two keys a frame, 24 keys   ' + fast + ' (' + fast.length + ' letters)');
