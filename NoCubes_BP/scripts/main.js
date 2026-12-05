import { world, system } from "@minecraft/server";

// NoCubes Bedrock port.
// The Java mod renders blocky terrain as smooth curved surfaces. Bedrock add-ons
// cannot change the terrain mesh, so this port recreates the feel instead:
// the Smoothing Wand selects a terrain area and the smoother rounds its blocky
// surface into gentle curved slopes by averaging the heightmap.

const WAND_ID = "nocubes:smooth_wand";
const MAX_AREA = 48; // maximum selection width/depth in blocks
const MAX_HEIGHT = 64; // maximum selection height in blocks
const BLUR_PASSES = 2;

// player id -> array of selected Vector3 corners
const selections = new Map();
// player id -> last selection used with the scriptevent command
const lastSelections = new Map();

function isAir(block) {
  return block === undefined || block.isAir || block.isLiquid;
}

function clearSelection(player) {
  selections.delete(player.id);
}

function getSelection(player) {
  return selections.get(player.id);
}

function clampBox(a, b) {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function boxSize(box) {
  return {
    width: box.maxX - box.minX + 1,
    height: box.maxY - box.minY + 1,
    depth: box.maxZ - box.minZ + 1
  };
}

// Scan one column from the top of the box down and return the first solid block.
function columnTop(dimension, x, y, z) {
  for (let cy = y; cy >= y - MAX_HEIGHT; cy--) {
    try {
      const block = dimension.getBlock({ x, y: cy, z });
      if (block && !isAir(block)) {
        return { y: cy, block };
      }
    } catch {
      return null; // unloaded chunk
    }
  }
  return null;
}

// Turn the selected box into a smoothed surface.
function smoothArea(player, a, b) {
  const dimension = player.dimension;
  const box = clampBox(a, b);
  const size = boxSize(box);

  if (size.width > MAX_AREA || size.depth > MAX_AREA) {
    player.sendMessage(`§cSelection too large: ${size.width}x${size.depth}. Maximum is ${MAX_AREA}x${MAX_AREA} blocks.`);
    return;
  }
  if (size.height > MAX_HEIGHT) {
    player.sendMessage(`§cSelection too tall: ${size.height}. Maximum is ${MAX_HEIGHT} blocks.`);
    return;
  }

  // Pass 1: read the heightmap and the surface material of every column.
  const heights = [];
  const surfaces = [];
  for (let x = box.minX; x <= box.maxX; x++) {
    const heightRow = [];
    const surfaceRow = [];
    for (let z = box.minZ; z <= box.maxZ; z++) {
      const top = columnTop(dimension, x, box.maxY, z);
      heightRow.push(top ? top.y : box.minY - 1);
      surfaceRow.push(top ? top.block : null);
    }
    heights.push(heightRow);
    surfaces.push(surfaceRow);
  }

  // Pass 2: box blur the heightmap so sharp steps become smooth slopes.
  let smoothed = heights;
  for (let pass = 0; pass < BLUR_PASSES; pass++) {
    const next = smoothed.map(row => row.slice());
    for (let ix = 0; ix < smoothed.length; ix++) {
      for (let iz = 0; iz < smoothed[ix].length; iz++) {
        let sum = 0;
        let count = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const nx = ix + dx;
            const nz = iz + dz;
            if (nx < 0 || nz < 0 || nx >= smoothed.length || nz >= smoothed[ix].length) continue;
            sum += smoothed[nx][nz];
            count++;
          }
        }
        next[ix][iz] = Math.round(sum / count);
      }
    }
    smoothed = next;
  }

  // Pass 3: rebuild every column to its new smoothed height.
  let changed = 0;
  for (let ix = 0; ix < smoothed.length; ix++) {
    for (let iz = 0; iz < smoothed[ix].length; iz++) {
      const x = box.minX + ix;
      const z = box.minZ + iz;
      const oldH = heights[ix][iz];
      const newH = Math.max(box.minY - 1, Math.min(box.maxY, smoothed[ix][iz]));
      const surface = surfaces[ix][iz];
      let surfaceType = "minecraft:dirt";
      let fillerType = "minecraft:dirt";
      if (surface) {
        surfaceType = surface.typeId;
        try {
          const below = dimension.getBlock({ x, y: oldH - 1, z });
          if (below && !isAir(below)) fillerType = below.typeId;
        } catch {
          // keep dirt fallback
        }
      }
      for (let y = box.minY; y <= box.maxY; y++) {
        try {
          const block = dimension.getBlock({ x, y, z });
          if (!block) continue;
          const wanted = y < newH ? fillerType : y === newH ? surfaceType : "minecraft:air";
          if (block.typeId !== wanted) {
            block.setType(wanted);
            changed++;
          }
        } catch {
          // unloaded chunk column, skip
        }
      }
    }
  }

  player.sendMessage(`§aNoCubes smoothed §f${size.width}x${size.depth}§a terrain: §f${changed}§a blocks reshaped.`);
}

function selectionFromBox(player, box) {
  return {
    a: { x: box.minX, y: box.minY, z: box.minZ },
    b: { x: box.maxX, y: box.maxY, z: box.maxZ }
  };
}

// Wand use: first use sets corner 1, second use sets corner 2 and smooths.
world.afterEvents.itemUse.subscribe(event => {
  const player = event.source;
  if (!player || event.itemStack?.typeId !== WAND_ID) return;

  let hit;
  try {
    hit = player.getBlockFromViewDirection({ maxDistance: 100 });
  } catch {
    hit = undefined;
  }
  if (!hit) {
    player.sendMessage("§7Look at a block within 100 blocks to select a corner.");
    return;
  }

  const pos = hit.block.location;
  const current = getSelection(player);
  if (!current) {
    selections.set(player.id, [pos]);
    player.sendMessage(`§bNoCubes corner 1 set at §f${pos.x}, ${pos.y}, ${pos.z}§b. Use the wand again on the opposite corner.`);
    return;
  }

  const box = clampBox(current[0], pos);
  const size = boxSize(box);
  lastSelections.set(player.id, selectionFromBox(player, box));
  clearSelection(player);
  player.sendMessage(`§bCorner 2 set at §f${pos.x}, ${pos.y}, ${pos.z}§b. Area: §f${size.width}x${size.height}x${size.depth}§b. Smoothing...`);
  system.run(() => smoothArea(player, lastSelections.get(player.id).a, lastSelections.get(player.id).b));
});

// Repeat or script-driven smoothing: /scriptevent nocubes:smooth
system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "nocubes:smooth") return;
  const player = event.sourceEntity;
  if (!player) return;

  const last = lastSelections.get(player.id);
  if (last) {
    player.sendMessage("§bNoCubes: re-smoothing your last selection...");
    system.run(() => smoothArea(player, last.a, last.b));
    return;
  }
  player.sendMessage("§7No previous selection. Use the Smoothing Wand on two opposite corners first.");
});

// Selection reset: /scriptevent nocubes:reset
system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "nocubes:reset") return;
  const player = event.sourceEntity;
  if (!player) return;
  clearSelection(player);
  player.sendMessage("§bNoCubes selection cleared.");
});

world.afterEvents.playerLeave.subscribe(event => {
  selections.delete(event.playerId);
  lastSelections.delete(event.playerId);
});

world.sendMessage("§bNoCubes Bedrock loaded. Craft or give yourself the Smoothing Wand to round blocky terrain.");
