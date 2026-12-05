# NoCubes Bedrock — Minecraft Bedrock Add-On

NoCubes Bedrock is a Minecraft Bedrock Edition add-on (behavior pack plus resource pack) that ports the idea of the Java mod NoCubes: rounding blocky terrain into smooth, curved slopes. Since Bedrock add-ons cannot change how terrain meshes are rendered, this add-on recreates the effect in gameplay — a magical Smoothing Wand lets you select a terrain area with two corners, and a script-driven heightmap blur reshapes the blocky surface into gentle, natural-looking curved hills, with commands to repeat or reset selections.

## Install

1. Get the `NoCubes_BP` (behavior pack) and `NoCubes_RP` (resource pack) folders.
2. Open Minecraft Bedrock Edition and import both packs (open the `.mcaddon` file, or copy the folders into your `development_behavior_packs` and `development_resource_packs` directories).
3. Create or edit a world, enable the **Beta APIs** experiment, and activate both the NoCubes behavior pack and resource pack on that world.
4. Add a wand texture PNG at `NoCubes_RP/textures/items/nocubes_wand.png` (any 16x16 image works) so the item displays properly.

## Use

1. In the world, give yourself the wand: `/give @s nocubes:smooth_wand`
2. Look at a block within 100 blocks and use the wand (right click / long press) to set the first corner.
3. Use the wand again on the opposite corner. The selected area is smoothed automatically: the heightmap is averaged over two blur passes and every column is rebuilt into gentle slopes, preserving the surface material.
4. Re-smooth the same area any time with `/scriptevent nocubes:smooth`.
5. Clear an unfinished corner selection with `/scriptevent nocubes:reset`.

Selections are limited to 48x48 blocks horizontally and 64 blocks in height so smoothing stays fast. Unloaded chunks are skipped safely, and only blocks inside the selection are modified.

---

More Minecraft Bedrock add-on projects by EnderDevelopment: https://github.com/EnderDevelopment

Project page: https://dash.enderdevelopment.com/community/c2ee3bf5-b906-4428-98f7-7f07b8add0d3?utm_source=github&utm_medium=readme&utm_campaign=auto_publish&utm_content=c2ee3bf5-b906-4428-98f7-7f07b8add0d3
