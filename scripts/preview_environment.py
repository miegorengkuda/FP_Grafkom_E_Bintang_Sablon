"""Blender CLI contact sheet of the delivered environment modules."""
import bpy
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def load(path, position):
    bpy.ops.import_scene.gltf(filepath=str(root / 'frontend/public' / path))
    for obj in list(bpy.context.selected_objects):
        if obj.parent is None:
            # glTF +Y up becomes Blender +Z up.
            obj.location += Vector((position[0], -position[2], position[1]))


load('mannequin/bust.glb', (-2, 1.12, 0))
load('mannequin/stand.glb', (-2, 1.12, 0))
load('wardrobe/rack.glb', (.6, 0, 0))
for y in (.12, 2.04):
    load('wardrobe/shelf.glb', (.6, y, 0))
for x in (-.8, -.4, 0, .4, .8):
    load('wardrobe/hanger.glb', (.6+x, 1.72, 0))
bpy.ops.object.camera_add(location=(3.6, -8, 3.2))
cam = bpy.context.object
cam.rotation_euler = (Vector((-.4, 0, 1))-cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 5.5
scene = bpy.context.scene
scene.camera = cam
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_cavity = True
scene.render.resolution_x = 1400
scene.render.resolution_y = 850
scene.render.resolution_percentage = 100
out = root / 'frontend/test-results'
out.mkdir(exist_ok=True)
scene.render.filepath = str(out / 'environment-preview.png')
bpy.ops.render.render(write_still=True)
