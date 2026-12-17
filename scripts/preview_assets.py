"""Optional Blender CLI contact sheet of S and XXL, no saved scene required."""
import bpy
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for row, size in enumerate(("S", "XXL")):
    for col, product in enumerate(("tshirt", "jersey", "polo", "crew-neck", "hoodie", "coach-jacket")):
        bpy.ops.import_scene.gltf(filepath=str(root / f"frontend/public/models/{product}_{size}.glb"))
        for obj in list(bpy.context.selected_objects):
            if obj.parent is None:
                obj.location += Vector((col*1.9, 0, -row*1.5))
            if obj.type == "MESH":
                obj.color = (0.38, 0.55, 0.72, 1) if row == 0 else (0.75, 0.78, 0.82, 1)
        bpy.ops.object.text_add(location=(col*1.9-0.55, -0.1, -row*1.5-0.75), rotation=(1.5707963, 0, 0))
        bpy.context.object.data.body = f"{product} {size}"
        bpy.context.object.data.size = 0.09

bpy.ops.object.camera_add(location=(4.75, -12, -0.35))
cam = bpy.context.object
cam.rotation_euler = (Vector((4.75, 0, -0.35))-cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = "ORTHO"
cam.data.ortho_scale = 11.8
scene = bpy.context.scene
scene.camera = cam
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.render.resolution_x = 1800
scene.render.resolution_y = 650
scene.render.resolution_percentage = 100
out = root / "frontend/test-results"
out.mkdir(exist_ok=True)
scene.render.filepath = str(out / "asset-preview.png")
bpy.ops.render.render(write_still=True)
