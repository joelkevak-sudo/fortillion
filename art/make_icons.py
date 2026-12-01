"""Category icons for prompts, 12x12 pixel art from text grids.

Run: python3 art/make_icons.py -> public/sprites/icons.png (one row, 12px each)
Legend chars map to palette entries; '.' is transparent.
"""
from PIL import Image
import os

PAL = {
 'k': "1a0f2e", 'w': "f4f0ff", 'y': "ffd84a", 'o': "ff9a3c", 'r': "e0434f", 'p': "ff7ae6",
 'v': "9a5cf0", 'b': "4f8de0", 'c': "8fc0ff", 'g': "4fbf5a", 'G': "2f7d3a", 'n': "8a5a34",
 's': "b9c2d4", 'S': "565e72", 'm': "7a4522",
}
ICONS = {
 # The island (game lore / POIs): a tiny floating island
 "island": [
  "............",
  "....kkkk....",
  "...kggggk...",
  "..kgGggGgk..",
  ".kggggggggk.",
  "kGgggggggGgk",
  "knnnnnnnnnnk",
  ".knnmnnmnnk.",
  "..knnnnnnk..",
  "...kknnkk...",
  ".....kk.....",
  "............"],
 "food": [
  "............",
  "....kkkk....",
  "..kkooookk..",
  ".koyoyoyook.",
  ".kooooooook.",
  "kkkkkkkkkkkk",
  "kGgGgGgGgGgk",
  "krrrrrrrrrrk",
  "kkkkkkkkkkkk",
  ".knnnnnnnnk.",
  "..kkkkkkkk..",
  "............"],
 "animal": [
  "............",
  ".kk......kk.",
  "kwwk....kwwk",
  "kwwwkkkkwwwk",
  ".kwwwwwwwwk.",
  ".kwkwwwwkwk.",
  ".kwwwwwwwwk.",
  ".kwwwppwwwk.",
  "..kwwkkwwk..",
  "...kwwwwk...",
  "....kkkk....",
  "............"],
 "place": [
  "............",
  "....kkkk....",
  "...krrrrk...",
  "..krrwwrrk..",
  "..krwkkwrk..",
  "..krrwwrrk..",
  "...krrrrk...",
  "...krrrrk...",
  "....krrk....",
  "....krrk....",
  ".....kk.....",
  "............"],
 "sport": [
  "............",
  "....kkkk....",
  "..kkwwwwkk..",
  ".kwwkkwwwwk.",
  ".kwkkkkwwwk.",
  "kwwwkkwwkkwk",
  "kwwwwwwkkkwk",
  ".kkwwwwwkwk.",
  ".kkkwwwwwwk.",
  "..kkwwwwkk..",
  "....kkkk....",
  "............"],
 "music": [
  "............",
  ".....kkkkkk.",
  ".....kvvvvk.",
  ".....kkkkvk.",
  ".....k..kvk.",
  ".....k..kvk.",
  ".....k..kvk.",
  "..kkkk.kkvk.",
  ".kvvvk.kvvk.",
  ".kvvvkkvvvk.",
  "..kkk..kkk..",
  "............"],
 "screen": [
  "............",
  "kkkkkkkkkkkk",
  "kbbbbbbbbbbk",
  "kbccbbbbbbbk",
  "kbcbbbbbbbbk",
  "kbbbbbbwbbbk",
  "kbbbbbwwbbbk",
  "kbbbbbbwbbbk",
  "kkkkkkkkkkkk",
  "....kSSk....",
  "..kkkkkkkk..",
  "............"],
 "science": [
  "............",
  "....kkkk....",
  ".....kk.....",
  ".....kk.....",
  "....kwwk....",
  "....kwwk....",
  "...kwwwwk...",
  "..kggggggk..",
  ".kgggwgggGk.",
  ".kggggggggk.",
  "..kkkkkkkk..",
  "............"],
}

S = 12
names = list(ICONS)
sheet = Image.new("RGBA", (S*len(names), S), (0,0,0,0))
for i, n in enumerate(names):
    rows = ICONS[n]; assert len(rows) == S and all(len(r) == S for r in rows), n
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                h = PAL[ch]; sheet.putpixel((i*S+x, y), (int(h[:2],16), int(h[2:4],16), int(h[4:],16), 255))
out = os.path.join(os.path.dirname(__file__), "..", "public", "sprites", "icons.png")
sheet.save(out); print("wrote", out, names)
