import bpy, sys, json
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
file=Path(args[0]); out=Path(args[1]); height=float(args[2]) if len(args)>2 else 2.0
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(file))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
tris=0
mins=Vector((1e9,1e9,1e9)); maxs=Vector((-1e9,-1e9,-1e9))
for obj in meshes:
    obj.data.calc_loop_triangles(); tris+=len(obj.data.loop_triangles)
    for corner in obj.bound_box:
        p=obj.matrix_world@Vector(corner)
        for i in range(3): mins[i]=min(mins[i],p[i]); maxs[i]=max(maxs[i],p[i])
actions=[a.name for a in bpy.data.actions]
report={'file':file.name,'meshes':len(meshes),'triangles':tris,'actions':actions,'height':maxs.z-mins.z,'expected_height':height}
(out/'roundtrip.json').write_text(json.dumps(report,indent=2))
print('ROUNDTRIP',json.dumps(report),flush=True)
# Fixed material render after clean reimport.
bpy.ops.object.camera_add(location=(height*1.8,-height*3,height*1.6))
cam=bpy.context.object; cam.data.type='ORTHO'; cam.data.ortho_scale=height*1.45
cam.rotation_euler=(Vector((0,0,height*.5))-cam.location).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=cam
for loc,energy,size in [((2,-4,6),700,5),((-4,-1,3),350,4),((2,4,4),550,3)]:
    bpy.ops.object.light_add(type='AREA',location=loc); light=bpy.context.object; light.data.energy=energy; light.data.size=size
    light.rotation_euler=(Vector((0,0,height*.5))-light.location).to_track_quat('-Z','Y').to_euler()
scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=8; scene.cycles.use_denoising=True
scene.render.resolution_x=640; scene.render.resolution_y=640; scene.render.resolution_percentage=100
scene.render.filepath=str(out/'roundtrip.png'); bpy.ops.render.render(write_still=True)
if not meshes: raise SystemExit(1)
