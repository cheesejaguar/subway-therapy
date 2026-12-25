"""Models the 14th Street passageway and its furniture, bakes the bounced light in
Cycles, and writes public/tunnel/{tunnel,set}.glb plus lightmaps.

  python tools/assets/tunnel.py [module|set|all] [samples-scale]

Needs `pip install bpy numpy pillow`. Dimensions come from src/tunnel/dims.json."""
import sys, os, json, math, random, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, bpy
from mathutils import Matrix, Vector
from PIL import Image
from kit import *

D = json.load(open(HERE + '/../../src/tunnel/dims.json'))
OUT = os.path.abspath(HERE + '/../../public/tunnel'); os.makedirs(OUT, exist_ok=True)
what = sys.argv[1] if len(sys.argv) > 1 else 'all'
Q = float(sys.argv[2]) if len(sys.argv) > 2 else 1
W, L, BAY = D['width'], D['module'], D['bay']
CURB, TOP, BB, SLAB = D['curb'], D['wallTop'], D['beamBottom'], D['slab']
LUM = 10.0      # Radiance of the lens
SCALE = 3.0     # Stored value = sqrt(irradiance / pi / SCALE)
rnd = random.Random(14)

def mats():
    return dict(
        tile=material('tile', (.70, .69, .65), .12), concrete=material('concrete', (.22, .205, .185), .85),
        floor=material('floor', (.105, .095, .083), .6), cream=material('cream', (.50, .465, .37), .5),
        pipe=material('pipe', (.36, .345, .31), .4), dark=material('dark', (.045, .045, .046), .4),
        lens=material('lens', (.9, .9, .9), .3, ((1, .985, .95), LUM)), steel=material('steel', (.5, .5, .5), .3),
        alu=material('alu', (.52, .53, .54), .4), wood=material('wood', (.17, .075, .03), .4),
        oxblood=material('oxblood', (.085, .018, .02), .45), black=material('black', (.02, .02, .021), .35),
        paper=material('paper', (.8, .79, .74), .8), poster=material('poster', (.25, .22, .22), .4))

# ---- The tunnel, one module of four bays -------------------------------------------
def beams(M):
    m, v = Mesh('beams', M['cream']), Mesh('rivets', M['cream'])
    for k in range(4):
        c = BAY * (k + .5)
        m.box((c - .14, BB, -.05), (c + .14, BB + .018, W + .05), .004, 1, (3, 1, 40))
        m.box((c - .007, BB + .018, -.05), (c + .007, SLAB, W + .05), 0, 1, (1, 4, 28))
        for s in (-1, 1):
            m.box((c + s * .007, BB + .018, -.05), (c + s * .095, BB + .03, W + .05), .002, 1, (1, 1, 28))
            m.box((c + s * .007, BB + .03, -.05), (c + s * .018, BB + .115, W + .05), .002, 1, (1, 1, 28))
        for i in range(int(W / .2) + 1):
            z = .08 + i * .2
            for s in (-1, 1):
                if not (D['light']['z'] - .3 < z < D['light']['z'] + .28):
                    v.dome((c + s * .085 + rnd.uniform(-.004, .004), BB, z + (.04 if s > 0 else 0) + rnd.uniform(-.006, .006)), .022 * rnd.uniform(.93, 1.06), .019, (0, -1, 0))
                v.dome((c + s * .018, BB + .075, z + .1), .017, .013, (s, 0, 0), 6, 2)
    return m, v

def slab(M):
    m = Mesh('slab', M['cream'])
    m.quad((0, SLAB, 0), (L, SLAB, 0), (L, SLAB, W), (0, SLAB, W), 24, 18)
    m.quad((0, TOP, 0), (L, TOP, 0), (L, SLAB, 0), (0, SLAB, 0), 24, 3)
    m.quad((L, TOP, W), (0, TOP, W), (0, SLAB, W), (L, SLAB, W), 24, 3)
    return m

def rail(M):
    a = Mesh('raceway', M['dark'])
    z = D['light']['z']
    a.box((0, 2.225, z - .28), (L, 2.33, z - .15), .004, 1, (24, 1, 1))
    for k in range(4):
        c = BAY * (k + .5)
        a.box((c - .025, 2.28, z - .3), (c + .025, 2.335, z - .275), .003, 1)
    b = Mesh('housing', M['cream'])
    b.box((0, 2.292, z - .15), (L, 2.328, z + .27), .003, 1, (24, 1, 3))
    for k in range(6):
        x = k * D['light']['fixture']
        for dx in ((0, .012) if k == 0 else (-.012, 0) if k == 5 else (-.012, .012)),:
            b.box((x + dx[0], 2.186, z - .15), (x + dx[1], 2.3, z + .265), .003, 1, (1, 2, 3))
    return a, b

def lens(M):
    m = Mesh('lens', M['lens'])
    F, z = D['light']['fixture'], D['light']['z']
    prof = [(-.148, 2.295), (-.143, 2.225), (-.118, 2.198), (.0, 2.19), (.232, 2.198), (.257, 2.225), (.262, 2.295)]
    for k in range(5):
        x0, x1 = k * F + .0125, (k + 1) * F - .0125
        for (a, y0), (b, y1) in zip(prof, prof[1:]):
            m.quad((x0, y0, z + a), (x1, y0, z + a), (x1, y1, z + b), (x0, y1, z + b), 4, 1)
    return m

def pipes(M):
    a = Mesh('conduit', M['pipe'])
    def run(y, z, r, joints, wob=0.0):
        n = 24
        pts = [(L * i / n, y + wob * math.sin(2 * math.pi * i / n * 2 + z * 9), z + wob * math.sin(2 * math.pi * i / n * 3 + z * 5)) for i in range(n + 1)]
        a.tube(pts, r, 12, caps=False)
        for x in joints:
            a.tube([(x - .035, y, z), (x + .035, y, z)], r * 1.28, 12)
            a.tube([(x - .042, y, z), (x - .03, y, z)], r * 1.42, 6, smooth=False)
    run(2.245, .045, .021, (1.1, 4.2))
    run(2.262, .15, .030, (2.6,))
    run(2.258, .262, .036, (.9, 5.1))
    run(2.272, .352, .021, (3.3,))
    for k in range(4):       # Strut under each beam, straps over the pipes
        c = BAY * (k + .5)
        a.box((c - .021, 2.292, .01), (c + .021, 2.331, .62), .002, 1, (1, 1, 6))
        for z, y, r in ((.045, 2.245, .021), (.15, 2.262, .030), (.262, 2.258, .036), (.352, 2.272, .021)):
            a.sweep([(c, y + (r + .003) * math.cos(t), z + (r + .003) * math.sin(t)) for t in np.linspace(math.pi / 2, 3 * math.pi / 2, 8)], rounded(.024, .003, .001, 1), up=(1, 0, 0))
    a.box((3.62, 2.14, .30), (3.86, 2.292, .47), .006, 2, (3, 2, 2))
    a.box((3.64, 2.132, .315), (3.84, 2.14, .455), .002, 1)
    a.box((.42, 2.2, .1), (.54, 2.292, .2), .005, 2)
    f = Mesh('flex', M['steel'])   # The loose armoured cable
    P = [(0, 2.255, .47), (.5, 2.225, .49), (1.0, 2.262, .455), (1.7, 2.215, .5), (2.4, 2.255, .46), (3.0, 2.235, .43), (3.62, 2.22, .40)]
    f.tube(P, .0135, 9, caps=False, step=.05)
    P = [(3.86, 2.22, .40), (4.3, 2.215, .5), (4.9, 2.26, .47), (5.5, 2.23, .505), (L, 2.255, .47)]
    f.tube(P, .0135, 9, caps=False, step=.05)
    d = Mesh('mainpipe', M['dark'])
    n = 24
    d.tube([(L * i / n, 2.12, 3.72) for i in range(n + 1)], .057, 20, caps=False)
    for x in (1.35, 4.4):
        d.tube([(x - .06, 2.12, 3.72), (x + .06, 2.12, 3.72)], .069, 20)
        for s in (-1, 1): d.box((x - .06, 2.108, 3.72 + s * .068 - .018), (x + .06, 2.132, 3.72 + s * .068 + .018), .003, 1)
    for k in range(4):
        c = BAY * (k + .5)
        d.sweep([(c, 2.12 + .062 * math.sin(t), 3.72 + .062 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 21)], rounded(.03, .005, .002, 1), up=(1, 0, 0), caps=False)
        d.tube([(c, 2.18, 3.72), (c, BB, 3.72)], .006, 6)
    return a, f, d

def shell(M):
    a = Mesh('wallN', M['tile']).quad((0, CURB, 0), (L, CURB, 0), (L, TOP, 0), (0, TOP, 0))
    b = Mesh('wallS', M['tile']).quad((L, CURB, W), (0, CURB, W), (0, TOP, W), (L, TOP, W))
    c = Mesh('floor', M['floor']).quad((0, 0, W), (L, 0, W), (L, 0, 0), (0, 0, 0))
    out = [m.done(False) for m in (a, b, c)]
    k = Mesh('curb', M['concrete'])
    for s, z in ((1, 0), (-1, W)):
        prof = [(.034, 0), (.03, CURB - .022), (.02, CURB - .008), (0, CURB)]
        for (z0, y0), (z1, y1) in zip(prof, prof[1:]):
            p = [(0, y0, z + s * z0), (L, y0, z + s * z0), (L, y1, z + s * z1), (0, y1, z + s * z1)]
            if s < 0: p = [p[1], p[0], p[3], p[2]]
            k.quad(*p, 32, 2 if y1 - y0 > .1 else 1)
    out.append(k.done(False))
    for o in out[:3]:
        uv = o.data.uv_layers.new(name='uv').data
        for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv[i].uv = c
    return out

# ---- Things that stand in particular places ----------------------------------------
def door(M):
    """Cream steel service door, hinge side at x = 0, leaf 0.92 x 2.04."""
    m = Mesh('door', M['cream'])
    m.box((-.06, 0, -.01), (0, 2.1, .045), .006, 2, (1, 12, 1)); m.box((.92, 0, -.01), (.98, 2.1, .045), .006, 2, (1, 12, 1))
    m.box((-.06, 2.04, -.01), (.98, 2.1, .045), .006, 2, (8, 1, 1)); m.box((.004, .012, 0), (.916, 2.036, .028), .003, 1, (8, 16, 1))
    for y in (.25, 1.05, 1.8): m.tube([(.0, y - .05, .034), (.0, y + .05, .034)], .011, 8)
    m.box((.80, .93, .028), (.88, 1.13, .036), .004, 1)
    s = Mesh('doorknob', M['steel'])
    s.tube([(.84, 1.06, .036), (.84, 1.06, .075)], .011, 10); s.sweep([(.845, 1.06, .075), (.75, 1.055, .08)], rounded(.018, .012, .004, 2))
    s.tube([(.84, .98, .036), (.84, .98, .046)], .017, 12)
    return m, s

def grille(M):
    m = Mesh('grille', M['cream'])
    w, h = .62, .72
    for lo, hi in (((0, 0, 0), (.07, h, .05)), ((w - .07, 0, 0), (w, h, .05)), ((0, 0, 0), (w, .07, .05)), ((0, h - .07, 0), (w, h, .05))):
        m.box(lo, hi, .005, 2, (3, 3, 1))
    g = Mesh('mesh', M['dark'])
    g.quad((.07, .07, .008), (w - .07, .07, .008), (w - .07, h - .07, .008), (.07, h - .07, .008), 4, 4)
    return m, g

def frame(M):
    """Poster case, 30 x 46 in sheet, lower left at the origin, facing +z."""
    m = Mesh('frame', M['black']); w, h, b = .762, 1.168, .026
    for lo, hi in (((-b, -b, 0), (0, h + b, .03)), ((w, -b, 0), (w + b, h + b, .03)), ((-b, -b, 0), (w + b, 0, .03)), ((-b, h, 0), (w + b, h + b, .03))):
        m.box(lo, hi, .003, 1, (4, 4, 1))
    p = Mesh('sheet', M['poster'])
    p.quad((0, 0, .012), (w, 0, .012), (w, h, .012), (0, h, .012), 6, 8)
    return m, p

def table(M):
    T = D['table']; w, d, h = T['w'], T['d'], T['h']
    a = Mesh('tabletop', M['alu']); n = 10; s = d / n
    for i in range(n):
        z = -d / 2 + i * s
        a.box((-w / 2, h - .013, z + .0012), (w / 2, h, z + s - .0012), .0028, 2, (14, 1, 2))
    a2 = Mesh('tableframe', M['alu'])
    for x in (-w / 2 + .05, w / 2 - .05): a2.box((x - .011, h - .036, -d / 2 + .01), (x + .011, h - .014, d / 2 - .01), .003, 1, (1, 1, 6))
    lx, lz = w / 2 - .045, d / 2 - .035
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * lx, sz * lz
            a2.tube([(x, h - .04 - .3 * k / 5, z) for k in range(6)], .0118, 14)
            a2.tube([(x, .345 - .33 * k / 5, z) for k in range(6)], .0098, 14)
    def bar(p, q, off):
        p, q = Vector(p) + Vector(off), Vector(q) + Vector(off)
        a2.sweep([p.lerp(q, k / 8) for k in range(9)], rounded(.015, .0035, .0015, 2), up=(0, 0, 1) if abs((q - p).z) < .01 else (1, 0, 0))
    for sz in (-1, 1):
        for k, (y0, y1) in enumerate(((h - .06, .36), (.36, h - .06))):
            bar((-lx, y0, sz * lz), (lx, y1, sz * lz), (0, 0, sz * (.013 + .004 * k)))
    for sx in (-1, 1):
        for k, (y0, y1) in enumerate(((h - .06, .36), (.36, h - .06))):
            bar((sx * lx, y0, -lz), (sx * lx, y1, lz), (sx * (.013 + .004 * k), 0, 0))
    b = Mesh('tableblack', M['black'])
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * lx, sz * lz
            b.box((x - .017, h - .062, z - .017), (x + .017, h - .034, z + .017), .004, 2)
            b.tube([(x, .333, z), (x, .368, z)], .0165, 14); b.tube([(x, 0, z), (x, .022, z)], .014, 12)
            for y in (h - .06, .36): b.dome((x, y, z + sz * .0185), .005, .003, (0, 0, sz), 8, 2)
        b.dome((0, (h + .30) / 2, sx * (lz + .019)), .005, .003, (0, 0, sx), 8, 2)
    return a, a2, b

def chair(M):
    """Wooden folding chair, front towards +x, standing at the origin."""
    w = Mesh('chairwood', M['wood']); hw = .205
    def rail(pts, z, a, b): w.sweep(resample([Vector((x, y, z)) for x, y in pts], .03), rounded(a, b, .007, 3), up=(1, 0, 0))
    long = [(.255, .012), (.13, .235), (.02, .43), (-.08, .60), (-.165, .735), (-.20, .80)]
    short = [(-.245, .012), (-.15, .17), (-.04, .335), (.05, .435)]
    for s in (-1, 1):
        rail(long, s * hw, .023, .044); rail(short, s * (hw - .026), .021, .036)
    for x, y, z in ((.185, .137, hw), (.105, .283, hw), (-.185, .115, hw - .03), (-.10, .245, hw - .03)):
        w.sweep([(x, y, -z), (x, y, 0), (x, y, z)], rounded(.012, .028, .004, 2), up=(0, 1, 0))
    # Seat ring
    def outline(sx, sz, r, front, n=8):
        pts = []
        for cx, cz, a0, rr in ((sx - front, sz - front, 0, front), (-sx + r, sz - r, 90, r), (-sx + r, -sz + r, 180, r), (sx - front, -sz + front, 270, front)):
            for k in range(n + 1):
                a = math.radians(a0 + 90 * k / n); pts.append((cx + rr * math.cos(a), cz + rr * math.sin(a)))
        return pts
    cx, y = .035, .445; o, i = outline(.2, .18, .03, .11), outline(.165, .145, .02, .085)
    prof = [(o, y - .012, 0), (o, y + .006, 0), (o, y + .012, .005), (i, y + .012, 0), (i, y + .004, -.002)]
    bm = w.bm; rings = []
    for ol, yy, inset in prof:
        k = 1 - inset / .2; rings.append([bm.verts.new(B((cx + x * k, yy, z * k))) for x, z in ol])
    rings.append([bm.verts.new(B((cx + x, y - .012, z))) for x, z in i])
    n = len(o)
    for a, b in list(zip(rings, rings[1:])) + [(rings[-1], rings[0])]:
        for k in range(n):
            f = bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])); f.smooth = True
    # Curved back with the oval hand hole
    def back(u, v, t):
        x = -.128 - .155 * v / .175 * .6 - .035 * (1 - u * u) - .012 * t
        return (x, .635 + .175 * v / .175 * 1.0, u * (hw - .008))
    nu, nv = 48, 24
    def crown(u): return 1 - .16 * abs(u) ** 3
    grid = {}
    for t in (0, 1):
        for j in range(nv + 1):
            for iu in range(nu + 1):
                u = -1 + 2 * iu / nu; vv = (j / nv) * .175 * crown(u)
                hx, hy = u / .30, (vv - .112) / .021; r = math.hypot(hx, hy)
                if 0 < r < 1.0: u2, vv2 = u / r, .112 + (vv - .112) / r
                else: u2, vv2 = u, vv
                p = back(u2, vv2, t); grid[t, j, iu] = (bm.verts.new(B(p)), r)
    def inside(j, iu): return all(grid[0, a, b][1] < .999 for a in (j, j + 1) for b in (iu, iu + 1))
    for j in range(nv):
        for iu in range(nu):
            if inside(j, iu): continue
            for t in (0, 1):
                q = [grid[t, a, b][0] for a, b in ((j, iu), (j, iu + 1), (j + 1, iu + 1), (j + 1, iu))]
                f = bm.faces.new(q if t else q[::-1]); f.smooth = True
            for (a, b, da, db) in ((j, iu, -1, 0), (j + 1, iu, 0, 0)):
                nb = (j - 1, iu) if a == j else (j + 1, iu)
                if not (0 <= nb[0] < nv) or inside(*nb):
                    q = [grid[0, a, iu][0], grid[0, a, iu + 1][0], grid[1, a, iu + 1][0], grid[1, a, iu][0]]
                    if len(set(q)) == 4: bm.faces.new(q)
            for a, nb in ((iu, (j, iu - 1)), (iu + 1, (j, iu + 1))):
                if not (0 <= nb[1] < nu) or inside(*nb):
                    q = [grid[0, j, a][0], grid[0, j + 1, a][0], grid[1, j + 1, a][0], grid[1, j, a][0]]
                    if len(set(q)) == 4: bm.faces.new(q)
    p = Mesh('chairseat', M['oxblood']); rr = []
    for k in range(9):
        t = 1 - k / 9; rr.append([p.bm.verts.new(B((cx + x * t, y + .004 + .011 * (1 - t ** 6), z * t))) for x, z in i])
    c0 = p.bm.verts.new(B((cx, y + .015, 0)))
    for a, b in zip(rr, rr[1:]):
        for k in range(n):
            f = p.bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])); f.smooth = True
    for k in range(n): p.bm.faces.new((rr[-1][k], rr[-1][(k + 1) % n], c0)).smooth = True
    s = Mesh('chairmetal', M['steel'])
    for z in (-1, 1):
        for x, yy in ((-.012, .487), (.018, .39), (.09, .30)): s.dome((x, yy, z * (hw + .0105)), .0065, .003, (0, 0, z), 10, 2)
    return w, p, s

def easel(M):
    """The small framed sign, leaning back, foot at the origin, facing +z."""
    m = Mesh('signframe', M['black']); w, h, b = .19, .24, .016
    for lo, hi in (((-w / 2, 0, 0), (-w / 2 + b, h, .014)), ((w / 2 - b, 0, 0), (w / 2, h, .014)), ((-w / 2, 0, 0), (w / 2, b, .014)), ((-w / 2, h - b, 0), (w / 2, h, .014))):
        m.box(lo, hi, .003, 2, (3, 3, 1))
    m.box((-w / 2 + .004, .004, -.004), (w / 2 - .004, h - .004, .001), 0, 1, (3, 3, 1))
    p = Mesh('signpaper', M['paper']).quad((-w / 2 + b, b, .005), (w / 2 - b, b, .005), (w / 2 - b, h - b, .005), (-w / 2 + b, h - b, .005), 5, 6)
    return m, p

# ---- Baking ------------------------------------------------------------------------
def vertex_bake(objs, spp, wrap=False):
    s = bpy.context.scene; s.cycles.samples = max(16, int(spp * Q)); s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 8
    s.cycles.sample_clamp_indirect = 6; s.cycles.use_adaptive_sampling = False
    b = s.render.bake; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False; b.target = 'VERTEX_COLORS'; b.margin = 0
    for o in objs:
        me = o.data; at = me.color_attributes.new('E', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = at
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        t = time.time(); bpy.ops.object.bake(type='DIFFUSE')
        n = len(me.loops); a = np.empty(n * 4, np.float32); at.data.foreach_get('color', a); a = a.reshape(n, 4)[:, :3]
        vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
        no = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = np.round(no.reshape(n, 3) * 40).astype(np.int64)
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
        if wrap: co[0::3][np.abs(co[0::3] - L) < 1e-3] = 0   # Both ends of the module meet the next one, so they share their light.
        ck = np.round(co.reshape(-1, 3)[vi] * 5000).astype(np.int64)
        _, inv = np.unique(np.c_[ck, no], axis=0, return_inverse=True); inv = inv.ravel()
        cnt = np.bincount(inv); a = np.stack([np.bincount(inv, a[:, k]) / cnt for k in range(3)], 1)[inv]
        print('SHOT', o.name, n, 'corners', round(time.time() - t, 1), 's  mean', a.mean(0).round(3), 'max', a.max().round(2), flush=True)
        e = np.sqrt(np.clip(a / SCALE, 0, 1)); at.data.foreach_set('color', np.c_[e, np.ones(n)].astype(np.float32).ravel())

def image_bake(o, w, h, spp):
    s = bpy.context.scene; s.cycles.samples = max(16, int(spp * Q)); s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 8; s.cycles.use_adaptive_sampling = False
    s.cycles.sample_clamp_indirect = 6
    im = bpy.data.images.new(o.name + '_l', w, h, float_buffer=True); m = o.data.materials[0] = o.data.materials[0].copy()
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    b = s.render.bake; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False; b.target = 'IMAGE_TEXTURES'; b.margin = 0
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    t = time.time(); bpy.ops.object.bake(type='DIFFUSE')
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3]
    print('SHOT', o.name, w, h, round(time.time() - t, 1), 's mean', a.mean((0, 1)).round(3), 'max', a.max().round(2), flush=True)
    return a

def blur(a, s, wrap=True):
    from scipy.ndimage import gaussian_filter
    return np.stack([gaussian_filter(a[..., k], s, mode=('nearest', 'wrap' if wrap else 'nearest')) for k in range(3)], -1)

def save(a, name, gain=SCALE):
    v = np.sqrt(np.clip(a / gain, 0, 1)) * 255 + np.random.default_rng(1).uniform(-.5, .5, a.shape)
    Image.fromarray(np.clip(np.round(v), 0, 255).astype(np.uint8)[::-1]).save(f'{OUT}/{name}.webp', lossless=True, quality=100, method=6)

def export(objs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=False, export_materials='NONE',
                              export_normals=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False)
    import gzip; open(path + '.gz', 'wb').write(gzip.compress(open(path, 'rb').read(), 9, mtime=0))
    print('SHOT wrote', path, os.path.getsize(path) // 1024, 'KB,', os.path.getsize(path + '.gz') // 1024, 'KB compressed', flush=True)

def copies(objs, span):
    for k in range(-span, span + 1):
        if k == 0: continue
        for o in objs:
            c = bpy.data.objects.new(f'{o.name}.{k}', o.data); c.location = (k * L, 0, 0); bpy.context.scene.collection.objects.link(c)

def place(meshes, x, y, z, yaw=0, pitch=0):
    out = []
    for m in meshes:
        o = m.done(); o.matrix_world = Matrix.Translation(B((x, y, z))) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'X'); out.append(o)
    return out

def context():
    reset(); M = mats(); sh = shell(M)
    ob = [m.done() for m in beams(M)] + [slab(M).done(False)] + [m.done() for m in rail(M)] + [lens(M).done(False)] + [m.done() for m in pipes(M)]
    return M, sh, ob

if what in ('module', 'all'):
    M, sh, ob = context(); copies(sh + ob, 3)
    im = {o.name: image_bake(o, *r) for o, r in zip(sh[:3], ((192, 72, 1024), (192, 72, 1024), (192, 128, 1024)))}
    for n, a in im.items(): save(blur(a, 1.6), 'floorL' if n == 'floor' else n)
    todo = [sh[3]] + [o for o in ob if o.name != 'lens']
    vertex_bake(todo, 384, True)
    export(todo + [o for o in ob if o.name == 'lens'], OUT + '/tunnel.glb')

if what in ('set', 'all'):
    M, sh, ob = context(); copies(sh + ob, 3)
    T = D['table']
    def patches():
        f = Mesh('tableFloor', M['floor']).quad((1.4, .002, 2.0), (4.6, .002, 2.0), (4.6, .002, 0), (1.4, .002, 0)).done(False)
        w = Mesh('tableWall', M['tile']).quad((1.4, CURB, .001), (4.6, CURB, .001), (4.6, 1.8, .001), (1.4, 1.8, .001)).done(False)
        for o in (f, w):
            uv = o.data.uv_layers.new(name='uv').data
            for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv[i].uv = c
        return f, w
    f, w = patches()
    clean = [image_bake(f, 96, 60, 512), image_bake(w, 96, 48, 512)]
    for o in (f, w): bpy.data.objects.remove(o)
    X = 3.0    # Middle of the module; the engine subtracts it
    tb = place(table(M), X, 0, T['z'])
    c1 = place(chair(M), X + .66, 0, .44, math.pi + .62)
    c2 = place(chair(M), X - .70, 0, .40, -.16)
    sg = place(easel(M), X - .02, T['h'] + .001, .125, math.radians(28), 0)
    for o in c2: o.name = o.name.split('.')[0] + '2'
    f, w = patches()
    lit = [image_bake(f, 384, 240, 512), image_bake(w, 384, 192, 512)]
    from PIL import Image as I
    for a, c, n in zip(lit, clean, ('tableFloor', 'tableWall')):
        h, ww = a.shape[:2]; c = blur(c, 3, False)
        c = np.stack([np.asarray(I.fromarray(c[..., k]).resize((ww, h), 3)) for k in range(3)], -1)
        save(np.clip(blur(a, 1.3, False) / np.maximum(c, 1e-3), 0, 1), n, 1.0)
    for o in (f, w): bpy.data.objects.remove(o)
    dr = place(door(M), .7, 0, 0); gr = place(grille(M), 4.7, 1.46, 0); fr = place(frame(M), 3.0, .86, W, math.pi)
    todo = tb + c1 + c2 + sg + dr + gr + fr
    vertex_bake(todo, 384)
    for o in todo:   # Fixtures go back to their own origin; the table set keeps its arrangement around x = 0
        if o in dr + gr + fr: o.matrix_world = Matrix.Identity(4)
        else: o.location.x -= X
    export(todo, OUT + '/set.glb')

if what == 'view':
    # A Cycles picture of the models from the solved camera, to check shapes: tunnel.py view <scale> out.png [photo|chair|near]
    M, sh, ob = context(); copies(sh + ob, 5); T = D['table']
    place(table(M), 0, 0, T['z']); place(chair(M), .66, 0, .44, math.pi + .62); place(chair(M), -.70, 0, .40, -.16); place(easel(M), -.02, T['h'] + .001, .125, math.radians(28))
    place(door(M), -13, 0, 0); place(grille(M), -5.4, 1.46, 0)
    for k in range(-14, 4): place(frame(M), k * 1.4, .86, W, math.pi)
    s = bpy.context.scene; cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co
    v = sys.argv[4] if len(sys.argv) > 4 else 'photo'
    if v == 'photo':
        cam.lens = 64.57; R = [[-0.01750, 0.0, 0.0]]
        rv = np.array([2.2805, .0633, -2.2356]); from mathutils import Quaternion
        q = Quaternion(Vector(rv).normalized(), float(np.linalg.norm(rv))).to_matrix().transposed()   # camera (x right, y down, z forward) to engine
        r, d, f = (q @ Vector(a) for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
        m = Matrix((B(r), B(-d), B(-f))).transposed().to_4x4(); m.translation = B((5.37, 1.45, .526)); co.matrix_world = m
    else:
        a, b, cam.lens = {'chair': ((1.9, 1.35, 1.6), (.2, .5, .35), 35), 'near': ((.9, 1.25, 1.1), (0, .7, .3), 40), 'up': ((2, 1.5, 1.4), (-2, 2.4, 2), 24)}[v]
        co.location = B(a); co.rotation_euler = (B(b) - B(a)).to_track_quat('-Z', 'Y').to_euler()
    s.render.resolution_x, s.render.resolution_y = int(1250 * Q), int(834 * Q); s.cycles.samples = 48; s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = .3; s.render.filepath = os.path.abspath(sys.argv[3]); bpy.ops.render.render(write_still=True)
