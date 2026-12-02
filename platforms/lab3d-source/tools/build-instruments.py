import bpy,os,math
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(name,c,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
 b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=.32
 return m
white=mat('instrument polymer',(.76,.81,.80));dark=mat('ventilation graphite',(.08,.13,.13));steel=mat('stainless steel',(.5,.58,.57),.7);blue=mat('control surround',(.12,.30,.32))
def parent(name):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);return o
def box(name,loc,size,m,p):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o.parent=p
 b=o.modifiers.new('rounded manufactured edge','BEVEL');b.width=.006;b.segments=3;o.modifiers.new('normals','WEIGHTED_NORMAL')
 return o
def cyl(name,loc,r,h,m,p):
 bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=h,location=loc);o=bpy.context.object;o.name=name;o.data.materials.append(m);o.parent=p
 b=o.modifiers.new('edge','BEVEL');b.width=.004;b.segments=3;o.modifiers.new('normals','WEIGHTED_NORMAL')
 return o
p=parent('centrifuge-body')
box('centrifuge-footprint',(0,0,.05),(.34,.25,.10),dark,p)
cyl('rounded-rotor-housing',(0,0,.09),.16,.11,white,p)
box('front-control-fascia',(0,-.115,.075),(.29,.035,.09),white,p)
for x in [-.12,-.10,-.08,.08,.10,.12]:box('air-vent',(x,.136,.075),(.008,.003,.055),dark,p)
p=parent('vortex-body')
cyl('vortex-weighted-base',(0,0,.027),.095,.054,dark,p)
cyl('vortex-motor-housing',(0,0,.075),.079,.10,white,p)
cyl('vortex-neck',(0,0,.135),.032,.045,dark,p)
p=parent('lcms-body')
box('mass-analyser-enclosure',(0,.12,.21),(.44,.19,.42),white,p)
box('service-front',(0,.017,.23),(.40,.015,.32),blue,p)
box('ion-source-cover',(.13,-.015,.19),(.10,.08,.13),steel,p)
for i in range(12):box('cooling-vent',(-.13+i*.022,.223,.17),(.009,.003,.18),dark,p)
box('status-light',(-.13,.006,.34),(.055,.004,.008),mat('green indicator',(.2,.7,.45)),p)
p=parent('balance-body')
box('balance-rounded-base',(0,0,.06),(.27,.24,.12),white,p)
box('balance-front-bezel',(0,-.123,.055),(.22,.009,.067),blue,p)
for x in [-.1,.1]:
 for y in [-.08,.08]:cyl('levelling-foot',(x,y,.009),.018,.018,dark,p)
os.makedirs('assets-source',exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('assets-source/bench-instruments.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/bench-instruments.glb'),export_format='GLB',export_apply=True)
