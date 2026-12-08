import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from blender_common import *

ROOT=Path(__file__).resolve().parents[1]
scene=reset()
stone=material('LIMESTONE',(.43,.40,.35,1),0,.92)
plaster=material('LIME_PLASTER',(.76,.67,.51,1),0,.86)
wood=material('AGED_OAK',(.15,.075,.032,1),0,.78)
roofmat=material('TERRACOTTA',(.43,.11,.07,1),0,.72)
tileline=material('TILE_EDGES',(.60,.21,.12,1),0,.68)
glass=material('WARM_GLASS',(1.0,.58,.18,1),.05,.2,2.2)
doorMat=material('DOOR_WALNUT',(.10,.045,.018,1),0,.82)
gold=material('GUILD_BRASS',(.68,.43,.12,1),.72,.3)
parts=[]
def add(o): parts.append((o,'static')); return o
def leaf(o): parts.append((o,'door')); return o
add(cube('Foundation',(0,0,.34),(8.5,7.5,.68),stone,.06))
add(cube('Main plaster',(0,.14,2.7),(8,6.72,4.1),plaster,.035))
for side in (-1,1):
    add(cube('Door jamb plaster',(side*2.41,-3.36,2.7),(3.18,.28,4.1),plaster,.015))
add(cube('Door header plaster',(0,-3.36,3.68),(1.64,.28,2.14),plaster,.015))
add(cube('Door recess',(0,-3.24,1.65),(1.64,.05,2.07),wood,.01))
# Individual stone courses make the base readable at gameplay size.
for z in (.18,.46):
    for x in [i*.82-3.7 for i in range(10)]:
        add(cube('Front stone',(x,-3.78,z),(.76,.16,.25),stone,.025))
for x in (-3.85,3.85): add(cube('Front timber',(x,-3.57,2.75),(.20,.20,4.25),wood,.015))
for x in (-3.85,3.85):
    for y in (-3.35,0,3.35): add(cube('Side timber',(x,y,2.75),(.20,.20,4.25),wood,.015))
for z in (.75,2.65,4.65):
    if z < 2.65:
        for side in (-1,1): add(cube('Front beam',(side*2.45,-3.57,z),(3.25,.22,.20),wood,.015))
    else:
        add(cube('Front beam',(0,-3.57,z),(8.15,.22,.20),wood,.015))
    add(cube('Back beam',(0,3.57,z),(8.15,.22,.20),wood,.015))
    add(cube('Left beam',(-3.97,0,z),(.20,7.1,.20),wood,.015))
    add(cube('Right beam',(3.97,0,z),(.20,7.1,.20),wood,.015))
# Braces on the front facade.
for side in (-1,1):
    brace=add(cube('Diagonal brace',(side*2.9,-3.60,3.65),(.16,.16,1.7),wood,.012)); brace.rotation_euler.y=side*.65
# Door and steps.
leaf(cube('Door',(0,-3.63,1.35),(1.55,.18,2.45),doorMat,.07))
for x in (-.48,0,.48): leaf(cube('Door plank',(x,-3.74,1.35),(.045,.035,2.25),wood,.008))
leaf(cube('Door brace',(0,-3.76,1.25),(1.35,.045,.12),gold,.01))
leaf(sphere('Door handle',(.48,-3.79,1.25),(.055,.035,.055),gold,12,8))
add(cube('Step low',(0,-4.2,.12),(2.35,1.15,.24),stone,.035))
add(cube('Step high',(0,-3.9,.29),(1.95,.70,.20),stone,.03))
# Warm windows with actual frame geometry and shutters.
def window_front(x,z):
    add(cube('Window glass',(x,-3.64,z),(.92,.07,.96),glass,.018))
    for dx in (-.5,0,.5): add(cube('Window mullion',(x+dx,-3.70,z),(.065,.065,1.06),wood,.008))
    for dz in (-.5,0,.5): add(cube('Window crossbar',(x,-3.70,z+dz),(1.06,.065,.065),wood,.008))
    for side in (-1,1): add(cube('Shutter',(x+side*.68,-3.66,z),(.30,.10,1.05),wood,.015))
for x in (-2.45,2.45):
    window_front(x,1.65); window_front(x,3.55)
for side in (-1,1):
    for y in (-1.75,1.25):
        add(cube('Side glass',(side*4.04,y,3.25),(.06,1.0,1.05),glass,.015))
        for dy in (-.55,0,.55): add(cube('Side mullion',(side*4.09,y+dy,3.25),(.065,.065,1.14),wood,.008))
        for dz in (-.55,0,.55): add(cube('Side crossbar',(side*4.09,y,3.25+dz),(.065,1.14,.065),wood,.008))
# Guild sign: no text, a brass sword emblem.
add(cube('Sign board',(0,-3.75,3.0),(1.35,.16,.58),doorMat,.04))
add(cube('Sign sword',(0,-3.85,3.0),(.08,.035,.42),gold,.01))
add(cube('Sign guard',(0,-3.86,2.92),(.36,.035,.065),gold,.01))
# Roof, tiles and chimney.
add(roof('Gabled roof',9.0,8.0,4.85,2.65,roofmat))
for i in range(-7,8):
    x=i*.53; z=4.85+2.65*(1-abs(x)/4.5)+.055
    add(cylinder('Tile course',(x,0,z),.035,8.05,tileline,8,(math.pi/2,0,0)))
add(cylinder('Roof ridge',(0,0,7.55),.11,8.15,tileline,12,(math.pi/2,0,0)))
add(cube('Chimney',(2.1,1.4,6.25),(.85,.85,2.65),stone,.04))
add(cube('Chimney crown',(2.1,1.4,7.65),(1.08,1.08,.24),stone,.035))
add(cube('Chimney soot',(2.1,1.4,7.79),(.66,.66,.06),doorMat,.01))

# Join per material: six draw calls rather than hundreds.
joined=join_groups(parts)
hinge=bpy.data.objects.new('GuildDoorHinge',None)
scene.collection.objects.link(hinge)
hinge.location=(-.775,-3.63,.125)
bpy.context.view_layer.update()
for obj,part in joined:
    if part == 'door':
        world=obj.matrix_world.copy()
        obj.parent=hinge
        obj.matrix_world=world
if '--export-only' in sys.argv:
    export_glb(ROOT/'exports'/'AR_GuildHouse.glb')
    manifest(ROOT/'exports'/'asset-manifest.json','AR_GuildHouse',19000,[],['rear windows','interior plan','roof back','sign ornament'])
    sys.exit(0)
review=ROOT/'review'; review.mkdir(exist_ok=True)
lighting()
print('HOUSE: rendering',flush=True)
render(review/'02_blockout_threequarter.png',(11,-15,10),(0,0,3.3),14.8,True)
render(review/'05_material_front.png',(0,-16,6.0),(0,0,3.4),12.8,True)
render(review/'05_material_threequarter.png',(11,-15,10),(0,0,3.3),14.8,True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'AR_GuildHouse_master.blend'))
export_glb(ROOT/'exports'/'AR_GuildHouse.glb')
print('HOUSE_TRIS',tri_count([o for o in scene.objects if o.type=='MESH']))
manifest(ROOT/'exports'/'asset-manifest.json','AR_GuildHouse',19000,[],['rear windows','interior plan','roof back','sign ornament'])
