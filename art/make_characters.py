"""Four original player characters, 16x20 pixel art from text grids.

Run: python3 art/make_characters.py -> public/sprites/characters.png (one row, 16px each)
Each character = its own head grid + the shared body grid with palette swaps.
Body slots: 1 shirt, 2 detail/belt, 3 legs, 4 boots, h hands.
"""
from PIL import Image
import os

BASE = {
 'k': "1a0f2e", 'w': "f4f0ff", 'y': "ffd84a", 'o': "ff9a3c", 'r': "e0434f", 'p': "ff7ae6",
 'v': "7b3fe0", 'c': "7ff0ff", 'b': "2a4f99", 'g': "4fbf5a", 'G': "2f7d3a", 'n': "8a5a34",
 'm': "5a3a22", 's': "b9c2d4", 'S': "565e72", 'f': "f2c29a", 'd': "b8835a", 'u': "3a5fb0", 'K': "2b1d1a", 'Y': "d9a520", 't': "2fb5a5", 'T': "1d7a70", 'O': "c9602a", 'L': "c9b8f0",
}

BODY = [
 "...k11111111k...",
 "..kh11111111hk..",
 "..kh12111121hk..",
 "..kh11111111hk..",
 "..kkk222222kkk..",
 "....k33kk33k....",
 "....k33kk33k....",
 "....k33kk33k....",
 "...k444kk444k...",
 "...kkkk..kkkk...",
]

CHARS = {
 "Dusty": dict(head=[
  "................",
  ".....kkkkkk.....",
  "....kttttttk....",
  "...kttttttttk...",
  "...kTTTTTTTTk...",
  "...kOffffffOk...",
  "....kfkffkfk....",
  "....kffffffk....",
  "....kfffrffk....",
  ".....kkkkkk.....",
 ], slots={'1':'Y','2':'n','3':'S','4':'m','h':'f'}),
 "Rook": dict(head=[
  "................",
  "....kyk.kyk.....",
  "...kyyykyyyk....",
  "...kyyyyyyyyk...",
  "...kkckkkkckk...",
  "....kffffffk....",
  "....kfkffkfk....",
  "....kffffffk....",
  "....kffrrffk....",
  ".....kkkkkk.....",
 ], slots={'1':'v','2':'y','3':'b','4':'S','h':'f'}),
 "Orbit": dict(head=[
  "...k.kkkkkk.k...",
  "...kkLLLLLLkk...",
  "..kLLkkkkkkLLk..",
  "..kLkcwcccckLk..",
  "..kLkcccccckLk..",
  "..kLkccccbbkLk..",
  "..kLkbbbbbbkLk..",
  "..kLLkkkkkkLLk..",
  "...kLLLLLLLLk...",
  "....kkkkkkkk....",
 ], slots={'1':'L','2':'c','3':'L','4':'v','h':'L'}),
 "Glitch": dict(head=[
  ".......rr.......",
  ".......kk.......",
  "...kkkkkkkkkk...",
  "...kssssssssk...",
  "...ksbbbbbbsk...",
  "...ksbcbbcbsk...",
  "...ksbbbbbbsk...",
  "...kssSSSSssk...",
  "...kkkkkkkkkk...",
  ".....kSSSSk.....",
 ], slots={'1':'s','2':'c','3':'S','4':'k','h':'S'}),
}

W, H = 16, 20
sheet = Image.new("RGBA", (W*len(CHARS), H), (0,0,0,0))
for i, (name, ch) in enumerate(CHARS.items()):
    rows = ch["head"] + BODY
    assert len(rows) == H, name
    for y, row in enumerate(rows):
        assert len(row) == W, (name, y, row, len(row))
        for x, c in enumerate(row):
            if c == '.': continue
            c = ch["slots"].get(c, c)
            h = BASE[c]
            sheet.putpixel((i*W+x, y), (int(h[:2],16), int(h[2:4],16), int(h[4:],16), 255))
out = os.path.join(os.path.dirname(__file__), "..", "public", "sprites", "characters.png")
sheet.save(out); print("wrote", out, list(CHARS))
