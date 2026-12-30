"""Bakes the web's cat GIFs for the app: the web paints them through a luminance mask, the phone tints by alpha.
So gray level becomes alpha, cropped to the cat's box (src/lib/motion/cat-animation.ts). Needs Pillow.
Run from mobile/: python3 scripts/bake-cats.py"""
from PIL import Image, ImageChops, ImageSequence

# canvas box (x, y, w, h) and where the still sits (x, y, w, h)
CATS = {
    "lift": ((68, 45, 235, 239), (91, 70, 195, 214)),
    "jump": ((106, 52, 310, 393), (0, 0, 480, 480)),
    "eat": ((108, 91, 232, 287), (0, 0, 480, 480)),
    "read": ((78, 94, 301, 286), (0, 0, 480, 480)),
    "sleep": ((99, 65, 341, 296), (0, 0, 480, 480)),
    "code": ((0, 76, 292, 176), (0, 0, 320, 320)),
    "plan": ((55, 90, 350, 312), (0, 0, 480, 480)),
}


def bake(img, box, at=(0, 0, None, None)):
    img = img.convert("RGBA")
    if at[2]:
        img = img.resize((at[2], at[3]))
    alpha = ImageChops.multiply(img.convert("L"), img.getchannel("A"))
    x, y, w, h = box
    out = Image.new("L", (w, h), 0)
    out.paste(alpha, (at[0] - x, at[1] - y))
    white = Image.new("L", (w, h), 255)
    return Image.merge("RGBA", (white, white, white, out))


for name, (box, still) in CATS.items():
    gif = Image.open(f"../public/brand/cat-{name}.gif")
    frames, times = [], []
    for f in ImageSequence.Iterator(gif):
        times.append(f.info.get("duration", 80))
        frames.append(bake(f, box))
    frames[0].save(f"assets/brand/cat-{name}.webp", save_all=True, append_images=frames[1:], duration=times, loop=0, quality=60, alpha_quality=70, method=4)
    bake(Image.open(f"../public/brand/cat-{name}-still.png"), box, still).save(f"assets/brand/cat-{name}-still.webp", quality=80)
