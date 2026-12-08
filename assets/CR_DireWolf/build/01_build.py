import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from blender_common import *

ROOT=Path(__file__).resolve().parents[1]
scene=reset()
fur=material('WOLF_FUR',(.20,.25,.31,1),0,.92)
light=material('MUZZLE_FUR',(.43,.48,.52,1),0,.88)
dark=material('NOSE_CLAWS',(.025,.035,.045,1),0,.48)
amber=material('AMBER_EYES',(1.0,.55,.08,1),.1,.22,2.8)
rune=material('ARCANE_RUNES',(.08,.48,.85,1),.1,.35,1.1)
parts=[]
def add(o,b): parts.append((o,b)); return o
# Athletic torso, shoulders and haunches.
add(sphere('Torso',(0,0,.93),(.42,.82,.43),fur,24,14),'spine')
add(sphere('Shoulders',(0,-.52,.99),(.45,.43,.48),fur,20,12),'spine')
add(sphere('Haunch',(0,.55,.91),(.43,.45,.42),fur,20,12),'spine')
add(cylinder('Neck',(0,-.82,1.15),.28,.55,fur,16,(.55,0,0)),'neck')
add(sphere('Head',(0,-1.03,1.33),(.29,.38,.31),fur,20,12),'head')
add(sphere('Muzzle',(0,-1.32,1.20),(.22,.31,.18),light,18,10),'head')
add(sphere('Nose',(0,-1.58,1.23),(.13,.08,.09),dark,14,8),'head')
add(cube('Jaw',(0,-1.31,1.08),(.28,.30,.08),light,.035),'head')
for side in (-1,1):
    ear=add(cone('Ear',(side*.18,-.93,1.68),.14,0,.42,fur,12),'head'); ear.rotation_euler.y=side*.16
    add(sphere('Eye',(side*.20,-1.23,1.40),(.045,.045,.045),amber,12,8),'head')
    # Rune marks on both flanks, geometry not a flat texture.
    for y in (-.30,.05,.40): add(cone('Rune',(side*.405,y,1.13),.065,0,.15,rune,6),'spine')

for side,label in [(-1,'L'),(1,'R')]:
    for front in (True,False):
        y=-.55 if front else .58
        suffix=label+('F' if front else 'B')
        add(sphere('Leg muscle',(side*.30,y,.64),(.14,.17,.30),fur,14,10),f'upper.{suffix}')
        add(cylinder('Lower leg',(side*.30,y,.31),.075,.48,fur,12),f'lower.{suffix}')
        add(sphere('Paw',(side*.30,y-.055,.085),(.13,.20,.09),dark,14,8),f'foot.{suffix}')
        for dx in (-.05,.05): add(cone('Claw',(side*.30+dx,y-.22,.07),.022,0,.08,dark,8),'foot.'+suffix)
# Tail is a jointed curved silhouette.
tail1=add(cylinder('Tail base',(0,.93,1.04),.11,.62,fur,12,(.75,0,0)),'tail.001')
tail2=add(cylinder('Tail tip',(0,1.32,1.33),.13,.58,fur,12,(.35,0,0)),'tail.002')
add(sphere('Tail brush',(0,1.48,1.56),(.16,.25,.20),fur,14,10),'tail.002')

rig=armature('CR_DireWolf',{
 'root':((0,0,0),(0,0,.2),None),'spine':((0,0,.65),(0,0,1.15),'root'),
 'neck':((0,-.65,1.0),(0,-.95,1.30),'spine'),'head':((0,-.95,1.30),(0,-1.3,1.25),'neck'),
 'tail.001':((0,.72,1.0),(0,1.15,1.30),'spine'),'tail.002':((0,1.15,1.30),(0,1.50,1.62),'tail.001')})
for side,label in [(-1,'L'),(1,'R')]:
    for front in (True,False):
        y=-.55 if front else .58; suffix=label+('F' if front else 'B')
        rig.data.edit_bones if False else None
        # Add quadruped limb bones to the existing armature.
        bpy.context.view_layer.objects.active=rig; bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        upper=rig.data.edit_bones.new('upper.'+suffix); upper.head=(side*.30,y,.75); upper.tail=(side*.30,y,.40); upper.parent=rig.data.edit_bones['spine']
        lower=rig.data.edit_bones.new('lower.'+suffix); lower.head=(side*.30,y,.40); lower.tail=(side*.30,y,.12); lower.parent=upper
        foot=rig.data.edit_bones.new('foot.'+suffix); foot.head=(side*.30,y,.12); foot.tail=(side*.30,y-.20,.06); foot.parent=lower
        bpy.ops.object.mode_set(mode='OBJECT')
bind(join_groups(parts),rig)
frames=list(range(1,65,4))
idle={f:{'spine':(.02*math.sin(f/64*math.tau),0,0),'tail.001':(0,.18*math.sin(f/64*math.tau),0),'tail.002':(0,.28*math.sin(f/64*math.tau),0),'head':(0,0,.04*math.sin(f/64*math.tau))} for f in frames}
walk={}
for f in frames:
    pose={}
    for idx,suffix in enumerate(['LF','RB','RF','LB']):
        sign=1 if idx%2==0 else -1
        pose['upper.'+suffix]=(.48*math.sin(f/64*math.tau)*sign,0,0)
        pose['lower.'+suffix]=(-.30*max(0,math.sin(f/64*math.tau)*sign),0,0)
    pose['tail.001']=(0,.2*math.sin(f/64*math.tau),0)
    walk[f]=pose
action(rig,'Idle',frames,idle); action(rig,'Walk',frames,walk)
review=ROOT/'review'; review.mkdir(exist_ok=True)
lighting(); print('WOLF: rendering',flush=True)
render(review/'02_blockout_side.png',(4,0,1.6),(0,0,.9),3.8,True)
render(review/'05_material_threequarter.png',(4,-5,3),(0,0,.9),3.9,True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'CR_DireWolf_master.blend'))
export_glb(ROOT/'exports'/'CR_DireWolf.glb',rig)
print('WOLF_TRIS',tri_count([o for o in scene.objects if o.type=='MESH']))
manifest(ROOT/'exports'/'asset-manifest.json','CR_DireWolf',12000,['Idle','Walk'],['opposite side','front silhouette','paw pads','fur strand detail'])
