"""Build the permanent wash station and architectural detail on the remote server."""
import bpy, math, os
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def material(name,color,metal=0,rough=.4):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    return m
steel=material('brushed stainless steel',(.39,.48,.45),.8,.26)
enamel=material('sage cabinet enamel',(.45,.63,.56),.05,.38)
stone=material('worktop composite',(.13,.23,.23),.05,.48)
white=material('ceramic',(.85,.9,.85),0,.22)
dark=material('sink shadow',(.075,.13,.12),.1,.5)
def cube(name,loc,scale,mat,bevel=.008):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name
    o.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod=o.modifiers.new('manufactured rounded edges','BEVEL');mod.width=bevel;mod.segments=3
        o.modifiers.new('weighted surface normals','WEIGHTED_NORMAL')
    return o
def pipe(name,points,r=.009,mat=steel):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=4
    sp=c.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for p,co in zip(sp.bezier_points,points):p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(mat)
    return o
# Coordinates use Blender Z-up; glTF export converts to the laboratory's Y-up.
x=-1.72;y=0
cube('wash cabinet',(x,y,.37),(1.1,.72,.72),enamel)
cube('counter',(x,y,.77),(1.16,.80,.055),stone)
cube('sink recessed bottom',(x,y,.795),(.53,.38,.012),dark)
for dx in [-.285,.285]:cube('sink rim',(x+dx,y,.803),(.035,.46,.018),steel)
for dy in [-.22,.22]:cube('sink rim',(x,y+dy,.803),(.60,.035,.018),steel)
pipe('gooseneck faucet',[(x,y+.28,.8),(x,y+.28,1.04),(x,y+.13,1.10),(x,y+.06,1.02)],.012)
for dx in [-.40,.40]:
    pipe('faucet valve',[(x+dx,y+.27,.8),(x+dx,y+.27,.87)],.018)
    cube('valve handle',(x+dx,y+.27,.88),(.10,.018,.014),steel)
for dx in [-.27,.27]:
    cube('cabinet door',(x+dx,-.37,.39),(.50,.022,.62),enamel)
    cube('cabinet handle',(x+dx,-.39,.59),(.16,.022,.016),steel)
# A wall rack, utilities, and labelled-looking empty holders.
for z in [1.1,1.5]:
    cube('wall shelf',(3.9,1.65,z),(1.15,.38,.035),steel)
    for xx in [3.5,4.3]:pipe('shelf bracket',[(xx,1.83,z+.14),(xx,1.83,z-.12),(xx,1.48,z-.01)],.008)
for xx in [3.55,3.77,3.99,4.21]:
    cube('storage container',(xx,1.63,1.24),(.14,.16,.23),white)
    cube('storage label',(xx,1.54,1.24),(.09,.005,.06),enamel)
pipe('wall utility pipe',[(-2.5,1.91,.2),(-2.5,1.91,1.15),(-1.15,1.91,1.15)],.012)
out=os.path.abspath('public/models/laboratory-detail.glb');os.makedirs(os.path.dirname(out),exist_ok=True)
os.makedirs('assets-source',exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('assets-source/laboratory-detail.blend'))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_apply=True)
print('LAB_ASSET',out,os.path.getsize(out))
