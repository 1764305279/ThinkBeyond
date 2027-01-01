use super::{MAX_BYTES, Model, render::Frame};
use serde_json::{Value, json};
use std::f32::consts::{FRAC_PI_2, PI};

// The same double-sided triangle at two depths lets us test both winding
// and visibility without requiring generated files in a clean checkout.
fn fixture(edit: impl FnOnce(&mut Value, &mut Vec<u8>)) -> Vec<u8> {
    let mut doc = json!({
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0, 1]}],
        "nodes": [{"name": "ground", "mesh": 0}, {"name": "tree-1", "mesh": 1}],
        "materials": [{"pbrMetallicRoughness": {"metallicFactor": 0}}],
        "meshes": [null, null], "accessors": [], "bufferViews": [], "buffers": [{}]
    });
    let mut binary = Vec::new();
    for (i, z) in [1_f32, -1.].into_iter().enumerate() {
        let a = [-1., -1., z];
        let b = [1., -1., z];
        let c = [0., 1., z];
        let front = [0., 0., 1.];
        let back = [0., 0., -1.];
        let attrs = json!({"POSITION": i*3, "NORMAL": i*3+1, "COLOR_0": i*3+2});
        doc["meshes"][i] = json!({"primitives": [{"material": 0, "attributes": attrs}]});
        for stream in [
            [a, b, c, c, b, a],
            [front, front, front, back, back, back],
            [[1.; 3]; 6],
        ] {
            let offset = binary.len();
            binary.extend(stream.into_iter().flatten().flat_map(f32::to_le_bytes));
            let view = doc["bufferViews"].as_array().unwrap().len();
            doc["bufferViews"].as_array_mut().unwrap().push(json!({
                "buffer": 0, "byteOffset": offset, "byteLength": binary.len() - offset
            }));
            doc["accessors"].as_array_mut().unwrap().push(json!({
                "bufferView": view, "componentType": 5126, "count": 6, "type": "VEC3"
            }));
        }
        doc["accessors"][i * 3]["min"] = json!(a);
        doc["accessors"][i * 3]["max"] = json!([1., 1., z]);
    }
    edit(&mut doc, &mut binary);
    doc["buffers"][0]["byteLength"] = json!(binary.len());
    let mut json = serde_json::to_vec(&doc).unwrap();
    json.resize(json.len().next_multiple_of(4), b' ');
    let mut bytes = b"glTF\x02\0\0\0".to_vec();
    bytes.extend(((28 + json.len() + binary.len()) as u32).to_le_bytes());
    for (tag, chunk) in [(b"JSON", json), (b"BIN\0", binary)] {
        bytes.extend((chunk.len() as u32).to_le_bytes());
        bytes.extend(tag);
        bytes.extend(chunk);
    }
    bytes
}

#[test]
fn gpu_buffer_matches_validated_triangles() {
    let model = Model::from_glb(&fixture(|_, _| {})).unwrap();
    assert_eq!(model.vertex_buffer("unknown"), None);
    let vertices = model.vertex_buffer("tree-1").unwrap();
    assert_eq!(vertices.len(), 6 * 9);
    assert_eq!(&vertices[..9], &[-1., -1., -1., 0., 0., 1., 1., 1., 1.]);
    assert_eq!(vertices[3 * 9 + 5], -1.);
}

#[test]
fn rejects_damaged_or_unsupported_assets() {
    let mut bytes = fixture(|_, _| {});
    bytes.pop();
    assert!(Model::from_glb(&bytes).is_err());
    let oversized = fixture(|_, bin| bin.resize(MAX_BYTES, 0));
    assert!(Model::from_glb(&oversized).is_err());
    let missing = fixture(|doc, _| doc["nodes"][1]["mesh"] = json!(2));
    assert!(matches!(Model::from_glb(&missing), Err(e) if e == "tree-1 · 网格缺失"));
    for bytes in [
        fixture(|_, bin| bin.push(0)),
        fixture(|_, bin| bin[..4].copy_from_slice(&f32::NAN.to_le_bytes())),
        fixture(|doc, _| doc["buffers"][0]["uri"] = json!("outside.bin")),
        fixture(|doc, _| doc["accessors"][0]["count"] = json!(384003)),
        fixture(|doc, _| doc["bufferViews"][1]["byteOffset"] = json!(4294967292_u32)),
        fixture(|doc, _| doc["nodes"][1]["name"] = json!("ground")),
        fixture(|doc, _| doc["accessors"][0]["max"] = json!([1., 1., 0.])),
    ] {
        assert!(Model::from_glb(&bytes).is_err());
    }
}

#[test]
fn picking_follows_visible_surface_from_both_sides() {
    let model = Model::from_glb(&fixture(|_, _| {})).unwrap();
    assert_eq!(model.node_names(), ["ground", "tree-1"]);
    assert_eq!(model.triangle_count(), 4);
    assert_eq!(model.dimensions(), [2.; 3]);
    let mut frame = Frame::default();
    for (yaw, visible) in [(0., 1), (PI, 2)] {
        let pixels = frame
            .render(&model, [100, 100], [yaw, 0., 1.], visible)
            .unwrap();
        assert_eq!(pixels[(50 * 100 + 50) * 4 + 3], 255);
        assert!(pixels.as_chunks::<4>().0.contains(&[147, 239, 255, 255]));
        assert_eq!(frame.pick(50, 50), visible);
        assert_eq!(frame.pick(0, 0), 0);
        assert_eq!(frame.pick(100, 0), 0);
        assert_eq!(frame.ground_delta(10., 10.), [0.; 2]);
    }
}

#[test]
fn individual_assets_render_as_thumbnails() {
    for name in ["character", "prop"] {
        let bytes = fixture(|doc, _| {
            doc["scenes"][0]["nodes"] = json!([0]);
            doc["nodes"] = json!([{"name": name, "mesh": 0}]);
        });
        let model = Model::from_glb(&bytes).unwrap();
        let mut frame = Frame::default();
        frame.render(&model, [64, 64], [0., 0.2, 1.], 0).unwrap();
        assert_eq!(frame.pick(32, 32), 1);
    }
}

#[test]
fn ground_drag_follows_rotated_zoomed_camera() {
    let model = Model::from_glb(&fixture(|_, _| {})).unwrap();
    let mut frame = Frame::default();
    for (yaw, zoom, expected) in [(0., 1., [1., 0.5]), (FRAC_PI_2, 2., [0.25, -0.5])] {
        frame
            .render(&model, [100, 200], [yaw, PI / 6., zoom], 0)
            .unwrap();
        // 2 m at 88% of 100 px, with depth foreshortened by sin(30°).
        let [x, z] = frame.ground_delta(44., 11.);
        assert!((x - expected[0]).abs() < 1e-5 && (z - expected[1]).abs() < 1e-5);
    }
}

#[test]
fn failed_render_does_not_leave_a_partially_pickable_frame() {
    let mut model = Model::from_glb(&fixture(|_, _| {})).unwrap();
    model.objects[0] = model.objects[0].repeat(128);
    let mut frame = Frame::default();
    assert!(frame.render(&model, [512, 512], [0., 0.1, 1.], 0).is_err());
    assert_eq!(frame.pick(256, 256), 0);
    assert_eq!(frame.ground_delta(5., 6.), [0.; 2]);
}
