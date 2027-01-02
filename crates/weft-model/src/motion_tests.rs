//! Read the embedded authoring assets without widening the runtime's static GLB profile.
//! A motion can keep an old multi-frame grid even when every joint is stationary.
use super::chunk;
use serde_json::Value;
use std::{fs, path::Path};

fn index(value: &Value) -> usize {
    value.as_u64().unwrap().try_into().unwrap()
}

fn stream(doc: &Value, bin: &[u8], id: &Value, kind: &str, width: usize) -> Vec<f32> {
    let a = &doc["accessors"][index(id)];
    let view = &doc["bufferViews"][index(&a["bufferView"])];
    assert_eq!(view["buffer"], 0);
    assert_eq!(a["type"], kind);
    assert_eq!(a["componentType"], 5126);
    assert!(view["byteStride"].is_null() && a["sparse"].is_null());
    let start = view["byteOffset"].as_u64().unwrap_or_default() as usize;
    let data = &bin[start..][..index(&view["byteLength"])];
    let offset = a["byteOffset"].as_u64().unwrap_or_default() as usize;
    let count = index(&a["count"]);
    assert!(count > 0);
    data[offset..][..count * width * 4]
        .as_chunks::<4>()
        .0
        .iter()
        .map(|bytes| f32::from_le_bytes(*bytes))
        .inspect(|value| assert!(value.is_finite()))
        .collect()
}

fn has_motion(doc: &Value, bin: &[u8], clip: &Value) -> bool {
    let mut animated = false;
    let channels = clip["channels"].as_array().unwrap();
    assert!(!channels.is_empty());
    for channel in channels {
        let target = &channel["target"];
        assert!(doc["nodes"][index(&target["node"])].is_object());
        let sampler = &clip["samplers"][index(&channel["sampler"])];
        assert_eq!(sampler["interpolation"], "LINEAR");
        let times = stream(doc, bin, &sampler["input"], "SCALAR", 1);
        assert!(times[0] >= 0. && times.windows(2).all(|t| t[0] < t[1]));
        let (kind, width) = match target["path"].as_str().unwrap() {
            "rotation" => ("VEC4", 4),
            "scale" | "translation" => ("VEC3", 3),
            path => panic!("unexpected animation path {path}"),
        };
        let values = stream(doc, bin, &sampler["output"], kind, width);
        assert_eq!(values.len(), times.len() * width);
        animated |= values
            .iter()
            .enumerate()
            .any(|(i, v)| (v - values[i % width]).abs() >= 1e-6);
    }
    animated
}

#[test]
fn motion_tracks_match_offline_atlases() {
    for folder in ["motions", "actors"] {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../work/media")
            .join(folder);
        let read = |name: &str| -> Vec<Value> {
            serde_json::from_slice(&fs::read(dir.join(name)).unwrap()).unwrap()
        };
        let mut catalog = read("catalog.json");
        assert!(!catalog.is_empty());
        for source in read("sources.json") {
            let file = source["glb"].as_str().unwrap();
            let data = fs::read(dir.join(file)).unwrap();
            assert_eq!(&data[..8], b"glTF\x02\0\0\0");
            assert_eq!(&data[8..12], &(data.len() as u32).to_le_bytes());
            let mut bytes = &data[12..];
            let doc: Value = serde_json::from_slice(chunk(&mut bytes, b"JSON").unwrap()).unwrap();
            let bin = chunk(&mut bytes, b"BIN\0").unwrap();
            assert!(bytes.is_empty() && doc["buffers"][0]["uri"].is_null());
            assert!(!doc["skins"].as_array().unwrap().is_empty());
            let clips = doc["animations"].as_array().unwrap();
            assert_eq!(clips.len(), index(&source["clips"]));
            for clip in clips {
                let pos = catalog
                    .iter()
                    .position(|e| e["glb"] == file && e["clip"] == clip["name"])
                    .unwrap_or_else(|| panic!("{file} has no atlas for {}", clip["name"]));
                let entry = catalog.swap_remove(pos);
                let moving = entry["frames"] != 1 && entry["pose"] != true;
                assert_eq!(has_motion(&doc, bin, clip), moving, "{}", entry["id"]);
            }
        }
        assert!(
            catalog.is_empty(),
            "atlas has no source clip: {}",
            catalog[0]["id"]
        );
    }
}
