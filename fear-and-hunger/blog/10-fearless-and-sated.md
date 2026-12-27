# Fearless & Sated: turning the lights on in Fear & Hunger

Most of Fear & Hunger looks like this.

![My Knight in a small circle of light, with the rest of the screen black](../screenshots/darkness.png)

A torch makes the circle bigger, so I wondered if we could make it the whole screen. We can. The plugin from post 1 has a new switch for it. Press F11.

![The same spot with the whole room lit, and a guard standing up the corridor on the right](../screenshots/fearless.png)

Same spot. Now I can see what the dark was hiding: a guard, up the corridor on the right.

## What the dark is

The game doesn't draw dark rooms. It draws the room fully lit, then lays a black sheet over the top. A lighting plugin called TerraxLighting does that, and every light cuts a soft hole in the sheet.

The sheet only goes on when the map has a light somewhere. The plugin's own comment says it best:

```js
this._addSprite(0,0,this._maskBitmap); // light event? yes.. then turn off the lights
```

132 of the game's 169 maps have a light, so 132 maps are dark.

## What a torch does

Your own light is one of the holes. Using a torch runs this:

```text
401 ["You light the torch."]
356 ["Fire radius 300 #FFFFFF"]      a command for the lighting plugin: my light, 300 pixels
122 [398,398,0,0,40]                 TORCH_TIMER = 40
121 [3151,3151,0]                    switch TORCH_TIMER on
```

Without one the radius is 240. So a torch buys 60 pixels, which is a tile and a quarter, and it burns for about three minutes.

The screen is 816 by 624. Even with a torch, the light stops short of every edge.

## Why not a bigger circle

The obvious move is to send that same command with a bigger number. Two things are wrong with that.

The game takes it back. This event runs all the time. Here are the lines that count:

```text
230 [1]                                wait one frame
111 [0,3153,0]                         IF switch STARVATION_MODE is on
  111 [1,398,0,0,2]                      IF TORCH_TIMER <= 0
    356 ["Fire radius 0 #FFFFFF"]
411                                    ELSE
  111 [1,398,0,0,2]                      IF TORCH_TIMER <= 0
    356 ["Fire radius 240 #FFFFFF"]
```

No torch, and you're back to 240 on the next frame.

Look at the first branch too. Terror & Starvation and Hard mode both turn that switch on. In those modes you have no light of your own at all.

The second problem is that the command saves. It writes the radius into the game's variables, and those go into the save file. The first no-clip in post 3 made that mistake.

## Taking the sheet away

The sheet is one sprite. The lighting plugin removes it and adds it again on every frame. So we wrap the function that adds it:

```js
var _addSprite = mask._addSprite;
mask._addSprite = function () {
    if (S.light) return;
    _addSprite.apply(this, arguments);
};
```

One catch. TerraxLighting keeps its mask inside a private function, so there's no name for us to wrap. But the game makes a mask for every map through `createLightmask`, and that one we can reach. We wrap it, and take what we need from the mask it has just made:

```js
var mask = Object.getPrototypeOf(this._lightmask);
```

Nothing is written anywhere. Switch it off and the dark is back on the next frame.

The black that's left in my second picture isn't darkness. It's where the map has nothing.

## The dark still counts

Post 1 found the event that takes Mind in the dark. What decides when it runs never looks at the screen. This is from the map the game calls `level1_A`:

```text
230 [200]                         wait 200 frames
230 [800]                         and 800 more
111 [0,183,0]                     IF switch area1_1 is on
  111 [0,9,1]                       IF switch light1 is off
    111 [0,10,1]                      IF switch light2 is off
      117 [292]                         call LOSE_SANITY_DARK
```

`light1` and `light2` are two candles in that part of the map. You light one with a Tinderbox. While neither is lit, the whole party loses 1 Mind about every 17 seconds. With a torch burning it's every second time.

84 maps have an event like that one.

So Full light changes the picture and not the rule. Stand in an unlit area with F11 on and Mind still drains. The fear lock from post 1 is what stops that.

## Fearless & Sated

The game is called Fear & Hunger. Three keys undo the name:

- F10, the fear lock. The dark can't take Mind.
- F7, the hunger lock. Hunger can't get worse.
- F11, Full light. There's no dark.

Fearless & Sated. Nobody has told the guard.

## Checking it

The test bench from post 5 has no screen, so it can't see a lit room. It counts the black sheet instead. `light-check.js` has the lighting plugin draw every map, switch off and then on:

```text
node light-check.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

Off, 132 maps get the sheet. On, none do. A save made afterwards is the same as one made before.

It also lights a torch and counts 10,950 frames before it dies. And it plays the Mind rule ten times: 10 points lost, 5 with a torch, still 10 with Full light on, and 0 with the fear lock.

The lit room itself we checked the only way there is. Both pictures at the top are from the real game.
