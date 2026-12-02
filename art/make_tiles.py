"""Generates Fortillion's build tiles and tier caps as 16x16 pixel art.

Run: python3 art/make_tiles.py  -> public/sprites/tiles.png (+ preview in art/)
Palette is hand-picked to sit on the purple/green climbing backdrop.
"""
from PIL import Image
import random, os

T = 16
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sprites")
os.makedirs(OUT, exist_ok=True)

def hexc(h, a=255):
    h = h.lstrip("#"); return (int(h[0:2],16), int(h[2:4],16), int(h[4:6],16), a)

INK = hexc("1a0f2e")

def tile():
    return Image.new("RGBA", (T, T), (0,0,0,0))

def outline(im):
    px = im.load()
    for x in range(T):
        px[x,0]=INK; px[x,T-1]=INK
    for y in range(T):
        px[0,y]=INK; px[T-1,y]=INK
    return im

def wood():
    im = tile(); px = im.load()
    base, light, dark, grain = hexc("b8763e"), hexc("d9995a"), hexc("7a4522"), hexc("965a2c")
    for y in range(T):
        for x in range(T):
            px[x,y] = base
    # three horizontal planks with seams
    for seam in (5, 10):
        for x in range(T): px[x,seam] = dark
    for top in (1, 6, 11):
        for x in range(1, T-1): px[x,top] = light
    rnd = random.Random(3)
    for _ in range(9):
        y = rnd.choice([2,3,4,7,8,9,12,13,14]); x = rnd.randint(2, 11)
        for i in range(rnd.randint(2,4)): px[min(x+i,14),y] = grain
    # nails
    for (x,y) in [(2,3),(13,3),(2,8),(13,8),(2,13),(13,13)]: px[x,y] = hexc("4a2a14")
    return outline(im)

def brick():
    im = tile(); px = im.load()
    mortar, b, bl, bd = hexc("6e5f73"), hexc("b5473a"), hexc("d9685a"), hexc("7d2a22")
    for y in range(T):
        for x in range(T): px[x,y] = mortar
    rows = [(1,4,0),(5,8,4),(9,12,0),(13,15,4)]
    for (y0,y1,off) in rows:
        x = -off
        while x < T:
            for yy in range(y0, y1):
                for xx in range(max(x+1,1), min(x+8, T-1)):
                    px[xx,yy] = b
            for xx in range(max(x+1,1), min(x+8,T-1)): px[xx,y0] = bl
            for yy in range(y0, y1):
                if 1 <= x+7 < T-1: px[x+7,yy] = bd
            x += 8
    return outline(im)

def metal():
    im = tile(); px = im.load()
    base, light, dark, shine = hexc("8a93a8"), hexc("b9c2d4"), hexc("565e72"), hexc("e8eef8")
    for y in range(T):
        for x in range(T): px[x,y] = base
    for i in range(1, T-1):
        px[i,1] = light; px[1,i] = light; px[i,T-2] = dark; px[T-2,i] = dark
    # diagonal shine
    for i in range(4):
        for j in range(2):
            x, y = 4+i+j, 9-i
            px[x,y] = shine
    # rivets
    for (x,y) in [(3,3),(12,3),(3,12),(12,12)]:
        px[x,y] = dark; px[x-1,y-1] = shine
    # cross brace
    pass  # no brace: keeps the shine readable
    return outline(im)

def cap_roof(c1, c2, c3):
    """Pointed roof cap used on the wood tier."""
    im = tile(); px = im.load()
    for y in range(4, T):
        half = (y-3)
        for x in range(8-half, 8+half):
            if 0 <= x < T: px[x,y] = c1 if x < 8 else c2
    for y in range(4, T):
        half = y-3
        for x in (8-half, 8+half-1):
            if 0 <= x < T: px[x,y] = INK
    for x in range(T): px[x,T-1] = INK
    px[7,2]=c3; px[7,3]=c3; px[8,3]=c3  # little flag pole tip
    px[8,2]=hexc("ffd84a"); px[9,2]=hexc("ffd84a")
    return im

def cap_battlement(fill, light, dark):
    im = tile(); px = im.load()
    for y in range(6, T):
        for x in range(1, T-1): px[x,y] = fill
    for x in range(1, T-1): px[x,6] = light
    for (x0,x1) in [(1,4),(6,10),(12,15)]:
        for y in range(2, 6):
            for x in range(x0, x1): px[x,y] = fill
        for x in range(x0, x1): px[x,2] = light; px[x,1] = INK
        for y in range(1, 6): px[x0-1 if x0>1 else 0,y] = INK; px[x1 if x1<T else T-1,y] = INK
    for y in range(6, T): px[0,y] = INK; px[T-1,y] = INK
    for x in range(T): px[x,T-1] = INK
    for x in range(2, T-2, 3): px[x,10] = dark
    return im

def cap_antenna():
    im = cap_battlement(hexc("8a93a8"), hexc("b9c2d4"), hexc("565e72"))
    px = im.load()
    for y in range(0, 6): px[7,y] = hexc("565e72")
    px[7,0] = hexc("ff4d6d"); px[6,0]=hexc("ff9aae"); px[8,0]=hexc("ff9aae")
    return im

def cap_cloud():
    im = tile(); px = im.load()
    white, shade, edge = hexc("f2ecff"), hexc("c9b8f0"), hexc("8a6cc9")
    blobs = [(4,10,4),(8,8,5),(12,10,4),(8,12,5)]
    for y in range(T):
        for x in range(T):
            for (cx,cy,r) in blobs:
                if (x-cx)**2 + (y-cy)**2 <= r*r:
                    px[x,y] = shade if y > 11 else white
    # outline
    src = im.copy().load()
    for y in range(T):
        for x in range(T):
            if src[x,y][3] == 0:
                for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx,ny = x+dx,y+dy
                    if 0<=nx<T and 0<=ny<T and src[nx,ny][3]:
                        px[x,y] = edge; break
    return im

def cap_storm_eye():
    im = tile(); px = im.load()
    core, mid, outer, glow = hexc("fff2ff"), hexc("ff7ae6"), hexc("b23cff"), hexc("5a1fa8")
    for y in range(T):
        for x in range(T):
            d = abs(x-7.5) + abs(y-8)*0.9  # diamond crystal
            if d <= 2.2: px[x,y] = core
            elif d <= 4.2: px[x,y] = mid
            elif d <= 6.0: px[x,y] = outer
            elif d <= 7.0: px[x,y] = glow
    for (x,y) in [(2,2),(13,3),(1,12),(14,13)]: px[x,y] = hexc("ffd84a")
    return im

def sky_block():
    """Sky tier tile: glassy blue block."""
    im = tile(); px = im.load()
    base, light, dark, shine = hexc("4f8de0"), hexc("8fc0ff"), hexc("2a4f99"), hexc("e6f3ff")
    for y in range(T):
        for x in range(T): px[x,y] = base
    for i in range(1,T-1):
        px[i,1]=light; px[1,i]=light; px[i,T-2]=dark; px[T-2,i]=dark
    for i in range(3): px[3+i,4]=shine; px[3,4+i]=shine
    for i in range(6): px[5+i, 11-i] = light
    return outline(im)

def storm_block():
    im = tile(); px = im.load()
    base, light, dark, bolt = hexc("6a2bb8"), hexc("9a5cf0"), hexc("3a1270"), hexc("ffe86b")
    for y in range(T):
        for x in range(T): px[x,y] = base
    for i in range(1,T-1):
        px[i,1]=light; px[1,i]=light; px[i,T-2]=dark; px[T-2,i]=dark
    for (x,y) in [(9,3),(8,4),(7,5),(8,6),(9,6),(8,7),(7,8),(6,9),(7,10),(6,11),(5,12)]:
        px[x,y] = bolt
    return outline(im)

def platform():
    """Starting platform: grass-topped earth block the builder stands on at height 0."""
    im = tile(); px = im.load()
    dirt, dirt_d, dirt_l = hexc("8a5a34"), hexc("5a3a22"), hexc("a8734a")
    grass, grass_l, grass_d = hexc("4fbf5a"), hexc("7fe07a"), hexc("2f7d3a")
    for y in range(T):
        for x in range(T): px[x,y] = dirt
    rnd = random.Random(7)
    for _ in range(14):
        x, y = rnd.randint(1,14), rnd.randint(6,14)
        px[x,y] = rnd.choice([dirt_d, dirt_l])
    for y in range(1,5):
        for x in range(1,T-1): px[x,y] = grass
    for x in range(1,T-1): px[x,1] = grass_l
    for x in range(1,T-1,2): px[x,5] = grass_d   # ragged grass edge
    for x in range(2,T-1,3): px[x,6] = grass_d
    return outline(im)

tiers = [
    ("wood",  wood(),        cap_roof(hexc("b8763e"), hexc("7a4522"), hexc("4a2a14"))),
    ("brick", brick(),       cap_battlement(hexc("b5473a"), hexc("d9685a"), hexc("7d2a22"))),
    ("metal", metal(),       cap_antenna()),
    ("sky",   sky_block(),   cap_cloud()),
    ("storm", storm_block(), cap_storm_eye()),
]

def shade(c, k):
    return (int(c[0]*k), int(c[1]*k), int(c[2]*k), c[3])

def ramp(blk):
    """A ramp rising left to right ("/"), cut from the material's own texture.
    The game mirrors it on alternate floors so the tower climbs in 90s."""
    im = tile(); px = im.load(); src = blk.load()
    for y in range(T):
        for x in range(T):
            d = x + y - (T - 1)          # 0 on the diagonal from bottom-left to top-right
            if abs(d) <= 3:
                c = src[min(max(x,2),T-3), min(max(y,2),T-3)]
                if (x - y) % 4 == 0 and abs(d) <= 2: c = shade(c, 0.72)   # treads
                if d == -3: c = tuple(min(255, int(v*1.25)) for v in c[:3]) + (255,)
                px[x,y] = c
            elif abs(d) == 4:
                px[x,y] = INK
    return im

def back_wall(blk):
    """The wall behind each floor: the material, darkened, with a floor edge."""
    im = blk.copy(); px = im.load()
    for y in range(T):
        for x in range(T):
            c = px[x,y]
            if c != INK: px[x,y] = (int(c[0]*0.5+13*0.5*0.4), int(c[1]*0.5), int(c[2]*0.5+24*0.2), 255)
    for x in range(T): px[x,T-1] = INK
    return im

sheet = Image.new("RGBA", (T*(len(tiers)+1), T*4), (0,0,0,0))
for i,(name,blk,cap) in enumerate(tiers):
    sheet.paste(blk, (i*T, T)); sheet.alpha_composite(cap, (i*T, 0))
    sheet.alpha_composite(ramp(blk), (i*T, 2*T))      # row 2: ramps
    sheet.paste(back_wall(blk), (i*T, 3*T))           # row 3: back walls
sheet.paste(platform(), (len(tiers)*T, T))  # column 5, row 1
sheet.save(os.path.join(OUT, "tiles.png"))
print("wrote", os.path.join(OUT, "tiles.png"), sheet.size)

# ---- Wide 90s pieces (2 tiles wide, 1 tall) and a 3-wide starting platform ----
W2 = 2 * T

def ramp_wide(blk):
    """Ramp across a 2-wide floor, rising left to right; mirrored in-game on alternate floors."""
    im = Image.new("RGBA", (W2, T), (0,0,0,0)); px = im.load(); src = blk.load()
    for y in range(T):
        for x in range(W2):
            line = (T - 1) - x * (T - 1) / (W2 - 1)
            d = y - line
            if abs(d) <= 2.6:
                c = src[min(max(x % T, 2), T-3), min(max(y, 2), T-3)]
                if x % 4 == 0 and abs(d) <= 1.8: c = shade(c, 0.72)
                if d < -1.6: c = tuple(min(255, int(v*1.25)) for v in c[:3]) + (255,)
                px[x,y] = c
            elif abs(d) <= 3.6:
                px[x,y] = INK
    return im

def wall_wide(blk):
    im = Image.new("RGBA", (W2, T), (0,0,0,0))
    w = back_wall(blk)
    im.paste(w, (0,0)); im.paste(w, (T,0))
    return im

def platform_wide(n=3):
    im = Image.new("RGBA", (T*n, T), (0,0,0,0)); px = im.load()
    dirt, dirt_d, dirt_l = hexc("8a5a34"), hexc("5a3a22"), hexc("a8734a")
    grass, grass_l, grass_d = hexc("4fbf5a"), hexc("7fe07a"), hexc("2f7d3a")
    Wd = T*n
    for y in range(T):
        for x in range(Wd): px[x,y] = dirt
    rnd = random.Random(11)
    for _ in range(14*n):
        x, y = rnd.randint(1,Wd-2), rnd.randint(6,14)
        px[x,y] = rnd.choice([dirt_d, dirt_l])
    for y in range(1,5):
        for x in range(1,Wd-1): px[x,y] = grass
    for x in range(1,Wd-1): px[x,1] = grass_l
    for x in range(1,Wd-1,2): px[x,5] = grass_d
    for x in range(2,Wd-1,3): px[x,6] = grass_d
    for x in range(Wd): px[x,0] = INK; px[x,T-1] = INK
    for y in range(T): px[0,y] = INK; px[Wd-1,y] = INK
    return im

wide = Image.new("RGBA", (W2*len(tiers), T*3), (0,0,0,0))
for i,(name,blk,cap) in enumerate(tiers):
    wide.alpha_composite(ramp_wide(blk), (i*W2, 0))   # row 0: ramps
    wide.paste(wall_wide(blk), (i*W2, T))              # row 1: walls
wide.paste(platform_wide(3), (0, 2*T))                 # row 2: 3-wide platform
wide.save(os.path.join(OUT, "build90.png"))
print("wrote", os.path.join(OUT, "build90.png"), wide.size)
