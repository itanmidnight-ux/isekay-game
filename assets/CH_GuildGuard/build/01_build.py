import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from blender_common import *

ROOT=Path(__file__).resolve().parents[1]
scene=reset()
print('GUARD: reset', flush=True)
steel=material('BRUSHED_STEEL',(.56,.65,.76,1),.75,.32)
blue=material('GUILD_BLUE',(.08,.17,.29,1),.35,.46)
gold=material('OLD_GOLD',(.78,.56,.19,1),.8,.28)
leather=material('WORN_LEATHER',(.12,.065,.035,1),0,.82)
skin=material('SKIN',(.72,.43,.29,1),0,.62)
dark=material('VISOR_DARK',(.015,.025,.045,1),.2,.5)
red=material('PLUME_RED',(.42,.025,.055,1),0,.65)
ivory=material('EYE_WHITE',(.8,.82,.78,1),0,.5)
parts=[]
def add(obj,bone): parts.append((obj,bone)); return obj

# Phase 2-3: measured forms and fitted armor, front = -Y.
add(cube('Cuirass',(0,0,1.16),(.42,.25,.52),blue,.055),'spine')
add(cube('Breastplate',(0,-.145,1.22),(.32,.055,.38),steel,.035),'spine')
add(cube('Gold ridge',(0,-.18,1.23),(.035,.025,.40),gold,.01),'spine')
for z in (1.09,1.22,1.35): add(sphere('Rivet',(0,-.198,z),(.018,.012,.018),gold,12,8),'spine')
add(cube('Belt',(0,0,.88),(.43,.28,.09),leather,.018),'spine')
add(cube('Buckle',(0,-.17,.88),(.09,.025,.075),gold,.01),'spine')
add(cone('Armored skirt',(0,0,.73),.29,.23,.27,blue,16),'spine')
add(sphere('Head',(0,-.005,1.54),(.135,.12,.16),skin,20,12),'head')
add(sphere('Helmet',(0,.015,1.61),(.16,.145,.145),steel,20,12),'head')
add(cube('Visor',(0,-.126,1.59),(.27,.035,.065),dark,.012),'head')
add(cube('Face opening',(0,-.132,1.51),(.16,.018,.07),skin,.01),'head')
for x in (-.045,.045):
    add(sphere('Eye white',(x,-.146,1.535),(.022,.008,.011),ivory,12,8),'head')
    add(sphere('Eye iris',(x,-.153,1.535),(.008,.005,.009),dark,10,6),'head')
add(cone('Helmet plume',(0,.02,1.82),.045,0,.22,red,12),'head')
add(cylinder('Neck',(0,0,1.39),.065,.12,skin,12),'head')

for side,label in [(-1,'L'),(1,'R')]:
    x=side*.30
    add(sphere('Pauldron',(x,0,1.35),(.14,.16,.105),steel,16,10),f'upper_arm.{label}')
    add(cylinder('Upper sleeve',(side*.34,0,1.19),.075,.30,blue,12),f'upper_arm.{label}')
    add(cylinder('Vambrace',(side*.36,-.01,.96),.068,.23,steel,12),f'forearm.{label}')
    add(cube('Gauntlet',(side*.36,-.01,.82),(.12,.13,.11),leather,.025),f'hand.{label}')
    add(cylinder('Thigh',(side*.13,0,.62),.095,.38,blue,12),f'thigh.{label}')
    add(cylinder('Greave',(side*.14,0,.32),.082,.30,steel,12),f'shin.{label}')
    add(cube('Boot',(side*.14,-.045,.09),(.18,.29,.16),leather,.03),f'foot.{label}')
    add(cube('Boot sole',(side*.14,-.055,.025),(.19,.30,.035),dark,.008),f'foot.{label}')

# Kite shield: real thickness, not a flat card.
verts=[(-.18,-.03,.28),(.18,-.03,.28),(.20,-.03,-.12),(0,-.03,-.36),(-.20,-.03,-.12),(-.18,.03,.28),(.18,.03,.28),(.20,.03,-.12),(0,.03,-.36),(-.20,.03,-.12)]
faces=[(0,1,2,3,4),(5,9,8,7,6),(0,5,6,1),(1,6,7,2),(2,7,8,3),(3,8,9,4),(4,9,5,0)]
mesh=bpy.data.meshes.new('KiteShieldMesh'); mesh.from_pydata(verts,[],faces); mesh.update()
shield=bpy.data.objects.new('Kite shield',mesh); bpy.context.collection.objects.link(shield); shield.location=(-.43,-.17,1.03)
add(finish(shield,'Kite shield',blue,.02),'forearm.L')
add(cube('Shield boss',(-.43,-.205,1.04),(.11,.035,.19),gold,.025),'forearm.L')
add(cylinder('Spear shaft',(.45,-.08,1.13),.025,2.05,leather,12),'hand.R')
add(cone('Spear point',(.45,-.08,2.23),.075,0,.30,steel,12),'hand.R')
add(cube('Spear collar',(.45,-.08,2.06),(.15,.06,.045),gold,.008),'hand.R')

print('GUARD: meshes', len(parts), flush=True)
rig=armature('CH_GuildGuard',{
 'root':((0,0,0),(0,0,.15),None),'spine':((0,0,.72),(0,0,1.38),'root'),'head':((0,0,1.38),(0,0,1.65),'spine'),
 'upper_arm.L':((-.26,0,1.34),(-.34,0,1.08),'spine'),'forearm.L':((-.34,0,1.08),(-.36,0,.86),'upper_arm.L'),'hand.L':((-.36,0,.86),(-.36,0,.76),'forearm.L'),
 'upper_arm.R':((.26,0,1.34),(.34,0,1.08),'spine'),'forearm.R':((.34,0,1.08),(.36,0,.86),'upper_arm.R'),'hand.R':((.36,0,.86),(.36,0,.76),'forearm.R'),
 'thigh.L':((-.13,0,.78),(-.14,0,.47),'root'),'shin.L':((-.14,0,.47),(-.14,0,.17),'thigh.L'),'foot.L':((-.14,0,.17),(-.14,-.18,.07),'shin.L'),
 'thigh.R':((.13,0,.78),(.14,0,.47),'root'),'shin.R':((.14,0,.47),(.14,0,.17),'thigh.R'),'foot.R':((.14,0,.17),(.14,-.18,.07),'shin.R')})
bind(join_groups(parts),rig)

# Phase 8: clips are NLA-stashed for GLTF export.
frames=list(range(1,65,4))
idle={f:{'spine':(.018*math.sin(f/64*math.tau),0,.012*math.sin(f/64*math.tau)),'head':(0,.035*math.sin(f/64*math.tau),0)} for f in frames}
walk={f:{**{b:(.52*math.sin(f/64*math.tau)*(1 if b.endswith('L') else -1),0,0) for b in ['thigh.L','thigh.R','upper_arm.L','upper_arm.R']}} for f in frames}
for f in frames: walk[f]['shin.L']=(-.35*max(0,math.sin(f/64*math.tau)),0,0); walk[f]['shin.R']=(.35*min(0,math.sin(f/64*math.tau)),0,0)
action(rig,'Idle',frames,idle); action(rig,'Walk',frames,walk)
attack_frames=[1,8,16,24,32,40]
attack={1:{'upper_arm.R':(.4,0,-.2)},8:{'upper_arm.R':(-1.2,0,-.45),'spine':(0,0,-.18)},16:{'upper_arm.R':(-2.1,0,.2),'spine':(0,0,.25)},24:{'upper_arm.R':(-.4,0,.1),'spine':(0,0,0)},32:{'upper_arm.R':(0,0,0)},40:{'upper_arm.R':(0,0,0)}}
action(rig,'Attack',attack_frames,attack)
print('GUARD: rig and clips ready', flush=True)

# Gate evidence and manifest.
review=ROOT/'review'; review.mkdir(exist_ok=True)
lighting()
print('GUARD: rendering', flush=True)
render(review/'02_blockout_threequarter.png',(3,-5,2.7),(0,0,1.0),2.45,True)
render(review/'05_material_front.png',(0,-5,1.25),(0,0,1.0),2.25,True)
render(review/'05_material_threequarter.png',(3,-5,2.7),(0,0,1.0),2.45,True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'CH_GuildGuard_master.blend'))
export_glb(ROOT/'exports'/'CH_GuildGuard.glb',rig)
print('GUARD_TRIS',tri_count([o for o in scene.objects if o.type=='MESH']))
manifest(ROOT/'exports'/'asset-manifest.json','CH_GuildGuard',18000,['Idle','Walk','Attack'],['back armor','side proportions','boot soles','face below visor'])
