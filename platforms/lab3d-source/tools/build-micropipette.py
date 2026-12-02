"""Dimensioned micropipette body, local Z up, shaft origin at nozzle end."""
import bpy, math, os
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def mat(name,color,metal=0,rough=.35):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
 return m
ivory=mat('autoclavable ivory polymer',(.78,.83,.81));rubber=mat('charcoal grip',(.055,.09,.085));metal=mat('brushed ejector steel',(.5,.55,.54),.7)
def lathe(name,profile,material):
 n=48;verts=[(r*math.cos(i*2*math.pi/n),r*math.sin(i*2*math.pi/n),z) for r,z in profile for i in range(n)]
 faces=[]
 for j in range(len(profile)-1):
  for i in range(n):a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
 faces.extend([tuple(range(n-1,-1,-1)),tuple((len(profile)-1)*n+i for i in range(n))])
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(material)
 for p in mesh.polygons:p.use_smooth=True
 return obj
lathe('body',[(.003,0),(.004,.025),(.006,.045),(.009,.059),(.012,.078),(.013,.13),(.011,.155),(.008,.164)],ivory)
lathe('lower_grip',[(.009,.058),(.010,.06),(.011,.079),(.010,.081)],rubber)
lathe('nozzle',[(.0027,-.003),(.0035,.012)],metal)
# Finger hook and display surround are independent manufactured parts.
def cube(name,loc,dim,material):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.data.materials.append(material);mod=o.modifiers.new('moulded edge','BEVEL');mod.width=.0015;mod.segments=3;o.modifiers.new('normals','WEIGHTED_NORMAL');return o
cube('finger_hook',(-.014,0,.145),(.021,.018,.009),ivory)
cube('display_surround',(0,-.012,.113),(.023,.005,.023),rubber)
cube('ejector_link',(.010,0,.066),(.003,.005,.085),metal)
os.makedirs('assets-source',exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('assets-source/micropipette.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/micropipette.glb'),export_format='GLB',export_apply=True)
