# The equal-mass wedge with the starting triangles drawn along its edges.
#   python escape-engine/experiments/figure_wedge_guide.py [labels] [picture under pictures/]
#   -> output/escape-engine/pictures/wedge-guide-plain.png   only the configurations (the default)
#      output/escape-engine/pictures/wedge-guide.png         with a caption under each (argument `labels`)
# Each small drawing is the start map's triangle at the marked point of the disk (same formulas as
# src/startmap.jl, equal masses), exact in shape, in the frame of the Agekyan-Anosova picture: body 1 at the left
# end and body 2 at the right end of the same segment in every drawing, body 3 where it then sits. Nothing is moved
# to make it visible: collinear shapes are on the line, and where 3 coincides with 2 one marker is drawn, split in
# the two colours.
import sys, os, math
from PIL import Image, ImageDraw, ImageFont
from palette import BODY
Image.MAX_IMAGE_PIXELS = None
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "pictures")
args = sys.argv[1:]; labels = "labels" in args; args = [a for a in args if a != "labels"]
src = args[0] if args else "adaptive-wedge14f-dim-8000.png"
W = 1700
img = Image.open(os.path.join(root, src)).convert("RGB"); img = img.resize((W, round(W * img.height / img.width)), Image.LANCZOS)
ML, MT, MR, MB = 430, (360 if labels else 250), 330, (200 if labels else 110)
canvas = Image.new("RGB", (ML + W + MR, MT + img.height + MB), (255, 255, 255)); canvas.paste(img, (ML, MT)); d = ImageDraw.Draw(canvas)
def font(n):
    try: return ImageFont.truetype("arial.ttf", n)
    except Exception: return ImageFont.load_default()
FS, FB = font(18), font(28)

def triangle(u, v):
    "positions of bodies 1, 2, 3 (equal masses) for the disk point (u, v), as complex numbers"
    rho2 = u * u + v * v; phi = math.sqrt(max(0.0, 1 - rho2 / 4))
    s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt((1 + s1) / 2); Z2 = complex(s2, -s3) / (2 * Z1)
    dd = Z1 / math.sqrt(0.5); e = Z2 / math.sqrt(2 / 3); c = -e / 3
    return c + dd / 2, c - dd / 2, c + e

def point(frac, theta):                       # frac = distance from the centre as a share of the radius; theta in degrees
    r = frac * math.sqrt(2)
    return r * math.cos(math.radians(theta)), r * math.sin(math.radians(theta))
def pixel(u, v): return ML + u / math.sqrt(2) * W, MT - v / math.sqrt(2) * W

def glyph(u, v, cx, cy, title, size=62):
    q1, q2, q3 = triangle(u, v)
    w = (q3 - (q1 + q2) / 2) / (q1 - q2)                 # body 3 with body 1 at +1/2 and body 2 at -1/2
    x, y = -w.real, abs(w.imag)                           # turned round: 1 at -1/2, 2 at +1/2, 3 above the line
    if y < 1e-9: y = 0.0
    unit = 2 * size * 0.80; base = cy + size * 0.55
    P1 = (cx - unit / 2, base); P2 = (cx + unit / 2, base); P3 = (cx + x * unit, base - y * unit)
    px, py = pixel(u, v)
    d.line([(px, py), (cx, cy)], fill=(120, 120, 120), width=2)
    d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(255, 255, 255), outline=(0, 0, 0), width=2)
    d.rounded_rectangle([cx - size - 14, cy - size - 14, cx + size + 14, cy + size + 14], radius=10, fill=(255, 255, 255), outline=(150, 150, 150), width=2)
    d.line([P1, P2, P3, P1], fill=(90, 90, 90), width=2)
    R = 11
    def dot(P, k):
        d.ellipse([P[0] - R, P[1] - R, P[0] + R, P[1] + R], fill=BODY[k], outline=(0, 0, 0))
        d.text(P, str(k), fill=(255, 255, 255), font=FS, anchor="mm")
    dot(P1, 1)
    if math.hypot(P3[0] - P2[0], P3[1] - P2[1]) < 1.0:   # bodies 2 and 3 at the same place: one marker, two colours
        box = [P2[0] - R - 3, P2[1] - R - 3, P2[0] + R + 3, P2[1] + R + 3]
        d.pieslice(box, 90, 270, fill=BODY[2], outline=(0, 0, 0)); d.pieslice(box, 270, 90, fill=BODY[3], outline=(0, 0, 0))
    else:
        dot(P2, 2); dot(P3, 3)
    if labels:
        for n, line in enumerate(title.split("\n")):
            d.text((cx, cy + size + 22 + 22 * n), line, fill=(0, 0, 0), font=FS, anchor="ma")

top_y = 190 if labels else 110
for frac, title in ((0.0, "Lagrange (equilateral)"), (0.3, "isosceles,\n3 at the apex"), (0.6, "isosceles,\n3 at the apex"), (0.85, "isosceles,\n3 at the apex")):
    u, v = point(frac, 0.0)
    glyph(u, v, pixel(u, v)[0], top_y, title)
u, v = point(1.0, 0.0); glyph(u, v, ML + W + 170, top_y, "Euler: on a line,\n3 midway")
for theta in (-15, -30, -45):
    u, v = point(1.0, theta); px, py = pixel(u, v)
    glyph(u, v, min(px + 190, ML + W + 190), py + 60, "on a line")
u, v = point(1.0, -60.0); px, py = pixel(u, v); glyph(u, v, px + 330, py - 10, "collision of 2 and 3")
for frac in (0.3, 0.6, 0.85):
    u, v = point(frac, -60.0); px, py = pixel(u, v)
    glyph(u, v, px - 300, py + 30, "isosceles,\n1 at the apex")
if labels:
    d.text((ML, 18), "Equal masses: the starting triangle at points of the wedge's edges", fill=(0, 0, 0), font=FB)
    d.text((ML, 54), "Exact shapes. Bodies 1 and 2 are put at the same two spots in every drawing; body 3 is where it then sits.", fill=(60, 60, 60), font=FS)
canvas.save(os.path.join(root, "wedge-guide.png" if labels else "wedge-guide-plain.png")); print(canvas.size)
