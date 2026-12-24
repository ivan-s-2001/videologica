import bpy, math, random, os
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False
scene.render.resolution_x=1440;scene.render.resolution_y=810;scene.render.resolution_percentage=100
scene.world.use_nodes=True;scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.004,.008,.02,1);scene.world.node_tree.nodes["Background"].inputs[1].default_value=.5
def mat(name,c,rough=.45,metal=0,emit=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 if emit:p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=emit
 return m
navy=mat('midnight velvet',(.018,.035,.073),.72)
metal=mat('anodized stage',(.035,.075,.12),.29,.75)
gold=mat('champagne brass',(.66,.36,.065),.24,.8)
warm=mat('warm marquee bulbs',(1,.66,.20),.22,.1,3)
red=mat('ruby tubes',(.73,.04,.055),.3,.15,3)
teal=mat('ice blue tubes',(.10,.57,.72),.2,.1,4)
screen=mat('black blue LED screen',(.013,.035,.060),.48,.1)
floor=mat('polished studio floor',(.025,.037,.060),.22,.55)
green=mat('fir',(.025,.18,.10),.5)
def box(n,pos,size,m,bev=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.name=n;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 if bev:mod=o.modifiers.new('machined rounded edges','BEVEL');mod.width=bev;mod.segments=3;mod=o.modifiers.new('weighted normals','WEIGHTED_NORMAL')
 return o
def sphere(n,pos,r,m):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=r,location=pos);o=bpy.context.object;o.name=n;o.data.materials.append(m)
 return o
def rod(a,b,r,m,n='tube'):
 vec=Vector(b)-Vector(a);bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=r,depth=vec.length,location=(Vector(a)+Vector(b))/2);o=bpy.context.object;o.name=n;o.rotation_euler=vec.to_track_quat('Z','Y').to_euler();o.data.materials.append(m);return o
def cylinder(n,loc,r,depth,m,scale_y=1):
 bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=r,depth=depth,location=loc);o=bpy.context.object;o.name=n;o.scale.y=scale_y;o.data.materials.append(m)
 return o
def light(name,typ,loc,energy,color,target,size=4):
 data=bpy.data.lights.new(name,typ);data.energy=energy;data.color=color
 if typ=='AREA':data.shape='DISK';data.size=size
 if typ=='SPOT':data.spot_size=math.radians(42);data.spot_blend=.7
 ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
box('floor',(0,1,-.28),(38,27,.56),floor)
box('backdrop',(0,5,5.4),(45,.55,16),navy)
# Massive central black glass wall behind the game, physically mounted
box('LED frame outer',(0,4.35,4.6),(18.3,.4,7.5),gold,.14)
box('LED frame inset',(0,4.02,4.6),(18.0,.38,7.22),metal,.11)
box('LED matte panel',(0,3.8,4.6),(17.65,.18,6.91),screen,.08)
# RGB strips around screen / recessed rails
for x in (-9.12,9.12):
 box('cool rail',(x,3.74,4.6),(.07,.08,7.1),teal,.02)
for z in (1.01,8.19):
 box('marquee top/bottom',(0,3.74,z),(18.1,.07,.07),warm,.02)
# Flanking carved art-deco towers and LED strips
for side in (-1,1):
 for j in range(5):
  x=side*(9.6+j*.76);h=7.6-abs(j-1)*.52
  box('flanking pilaster',(x,3.72,h/2+.5),(.48,.6,h),metal,.08)
  box('ice light',(x,3.34,h/2+.5),(.085,.06,h-.32),teal if j%2==0 else warm,.025)
  for z in (1.0,2.4,4.0,5.7):
   sphere('show bulb',(x,3.27,z),.07,warm)
 # decorative arc like theatre overhead arches
 coords=[(side*(9.4+3.1*math.sin(math.pi*i/32)),3.2,1.3+6.6*i/32) for i in range(33)]
 for a,b in zip(coords,coords[1:]):rod(a,b,.055,red)
 if os.environ.get('STAGE_THEME','newyear')=='newyear':
  x=side*12.2;y=1.6
  for i in range(5):
   z=.5+i*.53; r=1.1*(1-i*.17)
   bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r,radius2=.12,depth=1.0,location=(x,y,z+.45));o=bpy.context.object;o.data.materials.append(green)
   for j in range(9):
    t=2*math.pi*j/9+i*.6;sphere('tree fairy light',(x+r*.86*math.cos(t),y+r*.86*math.sin(t),z+.18),.055,warm if j%3 else red)
  sphere('tree topper',(x,y,3.25),.14,warm)
 else:
  x=side*12.2;y=1.6
  cylinder('side pedestal',(x,y,.6),.72,1.2,metal)
  sphere('side glowing globe',(x,y,1.5),.44,teal if side<0 else warm)
# circular podium filmed from front, scenic luminous edge
for z,r,d,m in [(.02,12.5,.25,metal),(.17,12.35,.055,warm),(.24,12.15,.12,floor)]:
 cylinder('stage deck',(0,-.7,z),r,d,m,.40)
# overhead trusses and hanging star lights
box('overhead truss',(0,2.45,8.8),(26,.4,.4),metal,.05)
for i in range(13):
 x=-12+i*2
 box('spot housing',(x,2.35,8.51),(.50,.45,.45),metal,.10)
 sphere('spot lens',(x,2.09,8.45),.15,teal if i%2 else warm)
# subtle ceiling decor, scattered stars only sides; not clutter over puzzle
random.seed(17)
for side in (-1,1):
 for i in range(30):
  x=side*random.uniform(9.5,13.4); z=random.uniform(4.0,8.7)
  sphere('ambient point',(x,3.22,z),random.choice([.025,.035,.048]),warm)
light('key', 'AREA',(0,-5,9),2200,(.72,.84,1),(0,3,3),9)
light('left rim','AREA',(-10,0,6),1400,(.10,.66,1),(-7,3,3),5)
light('right rim','AREA',(10,0,6),1250,(1,.19,.15),(7,3,3),5)
light('gold floor','AREA',(0,0,7),850,(1,.68,.26),(0,-2,0),6)
bpy.ops.object.camera_add(location=(0,-24,5.4));cam=bpy.context.object;cam.rotation_euler=(Vector((0,3.3,4.5))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='PERSP';cam.data.lens=34;scene.camera=cam
scene.render.image_settings.file_format='PNG';scene.render.filepath=os.environ.get('STAGE_OUTPUT','/tmp/logic-stage.png');scene.view_settings.view_transform='AgX';bpy.ops.render.render(write_still=True)
