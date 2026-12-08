import bpy, math, json
from pathlib import Path
from mathutils import Vector

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for data in list(bpy.data.armatures):
        if data.users == 0: bpy.data.armatures.remove(data)
    for c in list(bpy.data.collections):
        if c.name != 'Collection' and c.users == 0: bpy.data.collections.remove(c)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'; scene.unit_settings.scale_length = 1.0
    scene.render.resolution_x = 640; scene.render.resolution_y = 640; scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.fps = 30
    return scene

def material(name, color, metallic=0.0, roughness=0.7, emission=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    rgba = (*color[:3], color[3] if len(color) > 3 else 1.0)
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if emission:
        bsdf.inputs['Emission Color'].default_value = rgba
        bsdf.inputs['Emission Strength'].default_value = emission
    m.diffuse_color = rgba
    return m

def finish(obj, name, mat, bevel=0.0):
    obj.name = name
    if mat: obj.data.materials.append(mat)
    if bevel and obj.type == 'MESH':
        mod = obj.modifiers.new('Crafted edge bevel', 'BEVEL'); mod.width = bevel; mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if obj.type == 'MESH':
        for p in obj.data.polygons: p.use_smooth = True
        if not obj.data.uv_layers:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=1.15192, island_margin=0.02)
            bpy.ops.object.mode_set(mode='OBJECT')
    return obj

def cube(name, loc, scale, mat, bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object; obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel)

def sphere(name, loc, scale, mat, segments=16, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=loc)
    obj = bpy.context.object; obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat)

def cylinder(name, loc, radius, depth, mat, vertices=16, rotation=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    if rotation: obj.rotation_euler = rotation
    return finish(obj, name, mat, 0.008)

def cone(name, loc, r1, r2, depth, mat, vertices=16, rotation=None):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    obj = bpy.context.object
    if rotation: obj.rotation_euler = rotation
    return finish(obj, name, mat)

def roof(name, width, depth, wall_z, rise, mat):
    x=width/2; y=depth/2
    verts=[(-x,-y,wall_z),(x,-y,wall_z),(0,-y,wall_z+rise),(-x,y,wall_z),(x,y,wall_z),(0,y,wall_z+rise)]
    faces=[(0,1,2),(3,5,4),(0,2,5,3),(1,4,5,2),(0,3,4,1)]
    mesh=bpy.data.meshes.new(name+'Mesh'); mesh.from_pydata(verts,[],faces); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    solid=obj.modifiers.new('Roof thickness','SOLIDIFY'); solid.thickness=.09
    bpy.context.view_layer.objects.active=obj; bpy.ops.object.modifier_apply(modifier=solid.name)
    return finish(obj,name,mat)

def join_groups(parts):
    """parts: (object, bone_name). Join per bone+material to keep draw calls low."""
    groups={}
    for obj,bone in parts:
        key=(bone, obj.data.materials[0].name if obj.data.materials else 'none')
        groups.setdefault(key,[]).append(obj)
    out=[]
    for (bone,matname),objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects: o.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1: bpy.ops.object.join()
        obj=bpy.context.object; obj.name=f'{bone}_{matname}_LOD0'
        out.append((obj,bone))
    return out

def armature(name, bones):
    data=bpy.data.armatures.new(name+'Rig')
    obj=bpy.data.objects.new(name+'_RIG',data); bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj; obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(head,tail,parent) in bones.items():
        bone=data.edit_bones.new(name); bone.head=head; bone.tail=tail
        if parent: bone.parent=data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.show_in_front=True
    return obj

def bind(parts, rig):
    for obj,bone in parts:
        group=obj.vertex_groups.new(name=bone); group.add(list(range(len(obj.data.vertices))),1.0,'REPLACE')
        mod=obj.modifiers.new('Rigid armor skin','ARMATURE'); mod.object=rig
        obj.parent=rig

def action(rig,name,frames,poses):
    """poses: frame -> {bone: Euler radians}; each clip is stashed as an NLA track."""
    rig.animation_data_create()
    act=bpy.data.actions.new(name); act.use_fake_user=True
    rig.animation_data.action=act
    for bone in rig.data.bones:
        pb=rig.pose.bones[bone.name]; pb.rotation_mode='XYZ'
        for frame in frames:
            pb.rotation_euler=poses.get(frame,{}).get(bone.name,(0,0,0))
            pb.keyframe_insert(data_path='rotation_euler',frame=frame,group=bone.name)
    track=rig.animation_data.nla_tracks.new(); track.name=name
    strip=track.strips.new(name,int(frames[0]),act); strip.name=name
    track.mute=True
    rig.animation_data.action=None
    return act

def point_camera(location,target,scale):
    bpy.ops.object.camera_add(location=location)
    cam=bpy.context.object; cam.name='REVIEW_CAMERA'; cam.data.type='ORTHO'; cam.data.ortho_scale=scale
    cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.camera=cam
    return cam

def lighting():
    bpy.ops.object.light_add(type='AREA', location=(2,-4,6)); key=bpy.context.object; key.data.energy=700; key.data.shape='DISK'; key.data.size=5
    key.rotation_euler=(Vector((0,0,1))-key.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.light_add(type='AREA', location=(-4,-1,3)); fill=bpy.context.object; fill.data.energy=350; fill.data.size=4
    fill.rotation_euler=(Vector((0,0,1))-fill.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.light_add(type='AREA', location=(2,4,4)); rim=bpy.context.object; rim.data.energy=550; rim.data.size=3
    rim.rotation_euler=(Vector((0,0,1))-rim.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.world.color=(.18,.18,.18)

def render(path,camera,target,scale,cycles=True):
    point_camera(camera,target,scale)
    scene=bpy.context.scene
    scene.render.engine='CYCLES' if cycles else 'BLENDER_WORKBENCH'
    if cycles: scene.cycles.samples=12; scene.cycles.use_denoising=True
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)

def tri_count(objects):
    total=0
    for obj in objects:
        if obj.type=='MESH':
            obj.data.calc_loop_triangles(); total+=len(obj.data.loop_triangles)
    return total

def export_glb(path,rig=None,objects=None):
    bpy.ops.object.select_all(action='DESELECT')
    if objects is None: objects=[o for o in bpy.context.scene.objects if o.type in {'MESH','ARMATURE','EMPTY'}]
    for obj in objects: obj.select_set(True)
    if rig and not rig.select_get(): rig.select_set(True)
    kwargs=dict(filepath=str(path),export_format='GLB',use_selection=True,export_animations=True,
                export_skins=True,export_yup=True,export_apply=False,export_texcoords=True,
                export_normals=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
    bpy.ops.export_scene.gltf(**kwargs)

def manifest(path,name,budget,clips,inferred):
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    data={'asset':name,'units':'metres','triangles':tri_count(meshes),'budget_triangles':budget,
          'animations':clips,'inferred':inferred,'materials':sorted({m.name for o in meshes for m in o.data.materials if m})}
    Path(path).write_text(json.dumps(data,indent=2))
    return data
