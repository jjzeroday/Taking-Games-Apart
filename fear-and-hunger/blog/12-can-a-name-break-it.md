# Can a name break Fear & Hunger?

Every cheat in this series needed a file: a plugin dropped into the game's folder. So I asked a different question. What can I do to this game with the keyboard alone?

A little. I named my character `\v[121]`, won a fight, and got this:

![After a won fight, the message box reads "2 was victorious!"](../screenshots/2_was_victorious.png)

The game was meant to print my name there. It printed a number it never shows anyone: which of its four first levels it rolled for this run.

A second name, six letters long, stopped the game with an error.

The FHX tab in the corner is our plugin. It was installed, but it has no part in that line. All the code quoted in this post is the game's own.

## The rule

Cheating in my own game isn't a security hole. They're my files on my PC, and of course I can change them. A hole is something the game lets any player do that it never meant to allow.

So the rule here is play only: keys, menus, the mouse. No file is added or changed.

We sort what we find by how far it reaches. A glitch breaks the game's own rules. Worse is text that the game shows as HTML. Worse again is text that it runs as code. Worst is code that reaches the PC outside the game.

That last step is a short one here. The game's code is allowed to read and write files, which is how it saves. And the engine runs text as code in five places of its own, while the game's data holds 4,227 steps that are small scripts. If something I typed ever reached one of those, my name would be a program.

A player only types one thing freely: a name. The data asks for one in 120 places. So we followed it.

## Typing it

Names are typed on the keyboard, through a plugin called `DK_Name_Input`. For each key press it keeps the character:

```js
NameInputManager.input_text += String.fromCharCode(event.charCode);
```

There is no list of allowed letters. A backslash goes in, and so do brackets.

## Where a name goes

Menus and the status screen draw it as it is. 399 branches in the data compare a name with a fixed one, and post 8's three secret names are among them. Neither does anything with what is inside the name.

That leaves messages. Text in this engine can hold codes: `\N[1]` means the name of character 1, and `\V[121]` means the value of variable 121. Before a message is drawn, the engine swaps them in. It starts like this:

```js
    text = text.replace(/\\/g, '\x1b');
    text = text.replace(/\x1b\x1b/g, '\\');
    text = text.replace(/\x1bV\[(\d+)\]/gi, function() {
        return $gameVariables.value(parseInt(arguments[1]));
    }.bind(this));
```

And a few lines later:

```js
    text = text.replace(/\x1bN\[(\d+)\]/gi, function() {
        return this.actorName(parseInt(arguments[1]));
    }.bind(this));
```

First every backslash becomes a marker. Then a marker with `V[...]` becomes a variable's value. Then a marker with `N[...]` becomes a name.

8,870 lines of dialogue print a name with `\N`. By the time the name is dropped in, the backslash step is over. A backslash inside my name stays a backslash, and the code in it is never read.

## The line that is different

Battle messages are built the other way round:

```js
BattleManager.displayVictoryMessage = function() {
    $gameMessage.add(TextManager.victory.format($gameParty.name()));
};
```

`TextManager.victory` is `%1 was victorious!`, and `format` puts the party's name where the `%1` is. With one fighter, that's the leader's name. The finished line then goes to the message window, which runs the same swaps on all of it. My name is part of the text now, backslash included. The window finds `\v[121]` and does what it says.

Five battle lines are built this way: winning, losing, running away, striking first and being ambushed. A sixth is in the battle log, for a counter-attack.

## What 121 is

Post 11 found that the game rolls its layouts before it even asks for a mode. Variable 121 is `RanLevel1_1`, and the way into the dungeon reads it: 1 sends you to `level1_A`, 2 to `level1_B`, 3 to `level1_C` and anything else to `level1_D`. So my 2 means `level1_B`.

## The cap has a gap

Post 8 said ten letters is all the name screen allows. `\v[121]` is seven, so it fits. But the count is looser than it looks. The engine's name box counts one for each thing it is handed:

```js
Window_NameEdit.prototype.add = function(ch) {
    if (this._index < this._maxLength) {
        this._name += ch;
        this._index++;
```

And the plugin hands it everything typed since the last frame, in one piece:

```js
if (this._editWindow.add(NameInputManager.getInputText()))
```

So two keys inside one frame count as one letter. A frame is a sixtieth of a second.

## Six letters that stop the game

The message plugin adds codes of its own. `\NI[5]` means the name of item 5:

```js
    text = text.replace(/\x1bNI\[(\d+)\]/gi, function() {
        return $dataItems[parseInt(arguments[1])].name;
    }.bind(this));
```

It never checks that the item exists. The item list has 220 entries, numbered from 1, and slot 0 is empty. So I named myself `\ni[0]` and got into a fight. This is where it ended:

![The game's error screen over a blurred battle: "TypeError. Cannot read property 'name' of null"](../screenshots/name_error.png)

The code asked nothing for its name, JavaScript threw an error, and the engine stopped the game.

The name is saved with the character, and the win, lose and run-away lines all carry it. So a save made under that name should end every fight on this screen. We haven't tried that with a real save.

Seven other codes failed the same way in our script when given a number that doesn't exist, `\af[0]` and `\ii[0]` among them.

## How far it gets

Not far. A code in a name can show a variable, another character's name, an icon, a colour or a bigger font, and the wrong number in one can stop the game. We read every code the game knows, the engine's own and the ones its message and battle plugins add. None of them runs anything, or opens a file that isn't the game's own.

HTML gets nowhere either. The game draws its text on a canvas, so `<b>` in a name is drawn as `<b>`. The one place that does build HTML is the engine's error screen. It is handed file addresses, which the engine encodes first, and error messages, and we found none that carries a name. The picture above shows it: the screen names the error, not me.

So this is a glitch, the first of those four steps. A typed name can make the game show numbers it hides, or stop it dead. We found no way for it to run code, and it only touches the game of the person typing.

## Checking it

This builds on `game.js` from post 5. Next to it, a file called `name-code.js`. It gives the party leader a name, as the name screen would:

```js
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
```

Then it builds one line of dialogue and three battle lines, the way the game does, and shows each before and after the window has read it:

```js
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
```

Last, it types on the name screen without a screen. Each string is what arrives in one frame:

```js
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
```

```
node name-code.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

```
dialogue   Hello \N[1]!  ->  Hello \v[121]!
win        \v[121] was victorious!  ->  2 was victorious!
lose       \v[121] was defeated.  ->  2 was defeated.
run        \v[121] tries to escape...  ->  2 tries to escape...
one key a frame, 12 keys    abcdefghij (10 letters)
two keys a frame, 24 keys   abcdefghijklmnopqrst (20 letters)
```

Dialogue leaves the name alone. The three battle lines read it. And at two keys a frame, a ten-letter cap lets twenty letters through.

The win line is the one in the picture at the top, and that one came from the real game.

Give it the other name and the error shows too:

```
node name-code.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www" "\ni[0]"
```

```
dialogue   Hello \N[1]!  ->  Hello \ni[0]!
win        \ni[0] was victorious!  ->  the game stops: Cannot read properties of null (reading 'name')
lose       \ni[0] was defeated.  ->  the game stops: Cannot read properties of null (reading 'name')
run        \ni[0] tries to escape...  ->  the game stops: Cannot read properties of null (reading 'name')
one key a frame, 12 keys    abcdefghij (10 letters)
two keys a frame, 24 keys   abcdefghijklmnopqrst (20 letters)
```

Node words the error a little differently from the game's older browser. It is the same error, on all three battle lines.

## What it can't tell you

- That there is no way through. We followed one input through the code we could read. "We found none" is as far as that goes.
- Whether two fingers can beat the cap. The script delivers two keys inside one frame. I haven't done it on a real keyboard.
- Whether this is new. We looked for an earlier write-up and didn't find one. The cause is in the engine that every RPG Maker MV game shares, so I doubt we're the first to see it.
- Anything about save files. A save that someone else sends you is a different way in, and a different post.

## Your turn

- Run the script with `"\n[3]"` as the name. The win line becomes `Knight was victorious!`. That's character 3's name, not yours.
- Run it with `"\af[0]"`. It stops as well, on a different error: this code wants the face of a character who isn't there.
- In `type`, change `_maxLength: 10` to `16`, the cap that four of the characters get. All twelve keys now fit, and two keys a frame gives 24 letters.
- In the game, name yourself `\v[121]`, win a fight, then open the map from post 11 on the first level. Its title should name the level the number promised.
