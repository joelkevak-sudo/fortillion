// Picks an item-slot icon for an answer: first from words in the answer
// itself ("Pump Shotgun" -> shotgun), then from what the prompt asked for
// ("Name a Fortnite skin" -> outfit). Icons live in /sprites/items.png.
import ITEMS from "./items.json";

const BY_ANSWER: [RegExp, string][] = [
  [/shotgun|\bpump\b|\bshotty\b|charge sg|\bsg\b|drum gun/, "shotgun"],
  [/sniper|hunting rifle|\bdmr\b|marksman|\bbolt.?action/, "sniper"],
  [/\bsmg\b|submachine|tommy|\bp90\b|\buzi\b|stinger|\bmp\b/, "smg"],
  [/pistol|revolver|deagle|desert eagle|hand ?cannon|six.?shooter|sidearm/, "pistol"],
  [/rocket|\brpg\b|launcher|guided missile|quad launcher|bazooka/, "rocket"],
  [/\bar\b|assault|rifle|\bscar\b|minigun|\blmg\b|machine gun|burst|famas|\bm4\b|\bak\b|blaster|gun/, "ar"],
  [/grenade|c4|boogie|impulse|clinger|stink|dynamite|firefly|snowball|bomb|shockwave|throw/, "grenade"],
  [/med ?kit|medkit|med mist|first aid/, "medkit"],
  [/bandage/, "bandage"],
  [/slurp|splash/, "slurp"],
  [/small shield|mini ?shield|\bminis?\b|small pot/, "minipot"],
  [/shield|potion|big pot|chug|jug|\bpot\b/, "bigpot"],
  [/\bapple|banana|mushroom|shroom|coconut|pepper|meat|cabbage|corn|pizza|burger|food|fruit|cake|sandwich|cheese|juice|candy/, "food"],
  [/fish|flopper|snapper|jelly|shark|carp|trout|bass|eel/, "fish"],
  [/\bufo\b|saucer/, "ufo"],
  [/choppa|helicopter|heli\b/, "heli"],
  [/plane|stormwing|jet|glider|\bbus\b|battle bus|blimp/, "plane"],
  [/boat|ship|yacht|kayak|raft|\bsub\b/, "boat"],
  [/\bcar\b|truck|whiplash|prevalent|victory motors|mudflap|bear|\batk\b|kart|quad|crasher|bike|motorcycle|dirt bike|tank|cart|baller|\bvan\b|sedan|taxi|cruiser/, "car"],
  [/chest|vault|loot/, "chest"],
  [/crown/, "crown"],
];

const BY_PROMPT: [RegExp, string][] = [
  [/isn't a weapon|not a weapon/, "box"],
  [/emote|dance/, "note"],
  [/musician|concert|singer|rapper|band/, "mic"],
  [/streamer|youtuber|creator/, "screen"],
  [/franchise|collab|movie|show/, "star"],
  [/skin|outfit|character/, "outfit"],
  [/location|\bpoi\b|map|place|landmark/, "pin"],
  [/mode/, "pad"],
  [/event/, "bolt"],
  [/boss|villain/, "crown"],
  [/animal|wildlife|creature/, "paw"],
  [/fish/, "fish"],
  [/throw/, "grenade"],
  [/heal|shield/, "medkit"],
  [/vehicle|drive/, "car"],
  [/weapon|gun/, "ar"],
  [/chest/, "chest"],
];

export function itemIcon(answer: string, prompt: string): string {
  const p = prompt.toLowerCase();
  const a = answer.toLowerCase();
  // People and places would be mislabelled by object words ("Shotgun Sally").
  const people = /skin|outfit|character|streamer|youtuber|musician|location|map|mode|event|emote|franchise|boss/.test(p);
  if (/fish/.test(p)) return "fish";
  if (/animal|wildlife|creature/.test(p)) return /fish|shark|jelly/.test(a) ? "fish" : "paw";
  if (!people) for (const [re, icon] of BY_ANSWER) if (re.test(a)) return icon;
  for (const [re, icon] of BY_PROMPT) if (re.test(p)) return icon;
  return "box";
}

/** Inline style that shows `icon` at `size` px. */
export function itemStyle(icon: string, size = 64): string {
  const i = Math.max(0, ITEMS.indexOf(icon));
  return `width:${size}px;height:${size}px;background:url(/sprites/items.png) ${-i * size}px 0 / ${ITEMS.length * size}px ${size}px no-repeat;image-rendering:pixelated`;
}
