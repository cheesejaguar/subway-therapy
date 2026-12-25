"""Small modelling kit for bpy. Everything is written in engine space (x along the
tunnel, y up, z away from the notes wall) and mapped to Blender's z-up on creation."""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix

def B(p):
    return Vector((p[0], -p[2], p[1]))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    return s

def material(name, rgb, rough=0.6, emit=None, metal=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    b = n.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit[0], 1)
        b.inputs['Emission Strength'].default_value = emit[1]
    return m

class Mesh:
    """Collects geometry for one exported object with one material."""
    def __init__(self, name, mat):
        self.name, self.mat, self.bm = name, mat, bmesh.new()

    def quad(self, a, b, c, d, nu=1, nv=1):
        a, b, c, d = map(Vector, (a, b, c, d))
        g = [[self.bm.verts.new(B(a.lerp(b, i / nu).lerp(d.lerp(c, i / nu), j / nv))) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                self.bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
        return self

    def box(self, lo, hi, bevel=0.0, seg=2, cuts=None, M=None, smooth=True):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        c = [(l + h) / 2 for l, h in zip(lo, hi)]
        s = [abs(h - l) for l, h in zip(lo, hi)]
        for v in t.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        if cuts:
            for ax, n in enumerate(cuts):
                for k in range(1, n):
                    co = Vector((0, 0, 0)); co[ax] = -s[ax] / 2 + s[ax] * k / n
                    no = Vector((0, 0, 0)); no[ax] = 1
                    bmesh.ops.bisect_plane(t, geom=t.verts[:] + t.edges[:] + t.faces[:], plane_co=co, plane_no=no)
        if bevel:
            sharp = [e for e in t.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1]
            bmesh.ops.bevel(t, geom=sharp, offset=bevel, segments=seg, profile=0.6, affect='EDGES')
        return self._take(t, Matrix.Translation(c), M, smooth)

    def tube(self, pts, r, n=12, caps=True, step=None, smooth=True):
        """Round tube through a list of points; `step` resamples it as a smooth curve."""
        P = [Vector(p) for p in pts]
        if step: P = resample(P, step)
        return self.sweep(P, [(math.cos(2 * math.pi * k / n) * r, math.sin(2 * math.pi * k / n) * r) for k in range(n)], caps, smooth)

    def sweep(self, P, prof, caps=True, smooth=True, up=(0, 1, 0), scale=None):
        P = [Vector(p) for p in P]
        rings = []
        N = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if N is None:
                u = Vector(up)
                if abs(u.dot(t)) > 0.95: u = Vector((0, 0, 1))
                N = (u - t * u.dot(t)).normalized()
            else:
                N = (N - t * N.dot(t)).normalized()
            W = t.cross(N)
            k = scale(i / (len(P) - 1)) if scale else 1
            rings.append([self.bm.verts.new(B(p + N * (b * k) + W * (a * k))) for a, b in prof])
        n = len(prof)
        for a, b in zip(rings, rings[1:]):
            for k in range(n):
                f = self.bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])); f.smooth = smooth
        if caps:
            self.bm.faces.new(rings[0][::-1]); self.bm.faces.new(rings[-1])
        return self

    def dome(self, c, r, h, axis, n=8, rings=3):
        ax = Vector(axis).normalized()
        u = ax.orthogonal().normalized(); w = ax.cross(u)
        c = Vector(c); prev = None
        for j in range(rings):
            a = (math.pi / 2) * j / rings
            ring = [self.bm.verts.new(B(c + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r * math.cos(a) + ax * h * math.sin(a))) for k in range(n)]
            if prev:
                for k in range(n):
                    f = self.bm.faces.new((prev[k], prev[(k + 1) % n], ring[(k + 1) % n], ring[k])); f.smooth = True
            prev = ring
        top = self.bm.verts.new(B(c + ax * h))
        for k in range(n):
            f = self.bm.faces.new((prev[k], prev[(k + 1) % n], top)); f.smooth = True
        return self

    def _take(self, t, T, M, smooth):
        if M is not None: T = T @ M if False else Matrix(M) @ T
        idx = {}
        for v in t.verts: idx[v] = self.bm.verts.new(B(T @ v.co))
        for f in t.faces:
            q = self.bm.faces.new([idx[v] for v in f.verts]); q.smooth = smooth
        t.free()
        return self

    def join(self, other, M):
        """Copy another Mesh in under an engine-space matrix."""
        idx = {}
        for v in other.bm.verts:
            e = Vector((v.co.x, v.co.z, -v.co.y)); idx[v] = self.bm.verts.new(B(M @ e))
        for f in other.bm.faces:
            q = self.bm.faces.new([idx[v] for v in f.verts]); q.smooth = f.smooth
        return self

    def done(self, recalc=True, autosmooth=0.7):
        if recalc: bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        me.materials.append(self.mat)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        me.set_sharp_from_angle(angle=autosmooth)
        return o

def resample(P, step):
    """Catmull-Rom through the points at about `step` spacing."""
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        n = max(1, int((p2 - p1).length / step))
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(P[-1])
    return out

def rounded(w, h, r, n=4):
    """Rounded-rectangle profile, counter-clockwise, w along the sweep's side axis."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts
