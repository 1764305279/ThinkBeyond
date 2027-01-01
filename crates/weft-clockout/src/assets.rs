//! Only accept the exact single-buffer, vertex-coloured asset validated by models.mjs.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

pub const LIMIT: usize = 4 * 1024 * 1024;
pub type Models = BTreeMap<String, [f32; 5]>;
pub fn load(bytes: &[u8]) -> Option<Models> {
    let info: Value =
        serde_json::from_str(include_str!("../../../work/clockout/catalog.json")).ok()?;
    let word = |i: usize| Some(u32::from_le_bytes(bytes.get(i..i + 4)?.try_into().ok()?) as usize);
    if bytes.len() > LIMIT
        || bytes.get(..4)? != b"glTF"
        || word(4)? != 2
        || word(8)? != bytes.len()
        || bytes.get(16..20)? != b"JSON"
        || info["version"] != 1
    {
        return None;
    }
    let hash = Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    if hash != info["sha256"].as_str()? {
        return None;
    }
    let end = 20 + word(12)?;
    let base = end + 8;
    let doc: Value = serde_json::from_slice(bytes.get(20..end)?).ok()?;
    if word(end)? + base != bytes.len()
        || bytes.get(end + 4..base)? != b"BIN\0"
        || doc["buffers"].as_array()?.len() != 1
        || !doc["buffers"][0]["uri"].is_null()
        || !doc["images"].is_null()
        || !doc["animations"].is_null()
        || !doc["extensionsRequired"].is_null()
    {
        return None;
    }
    let mut result = Models::new();
    for node in doc["nodes"].as_array()? {
        let name = node["name"].as_str()?;
        let primitives = doc["meshes"][node["mesh"].as_u64()? as usize]["primitives"].as_array()?;
        if primitives.len() != 1 {
            return None;
        }
        let p = &primitives[0];
        let a = &p["attributes"];
        let mut row = [0.; 5];
        let mut counts = [0; 4];
        for (i, (id, ty, component, stride)) in [
            (&a["POSITION"], "VEC3", 5126, 12),
            (&a["NORMAL"], "VEC3", 5126, 12),
            (&a["COLOR_0"], "VEC4", 5121, 4),
            (&p["indices"], "SCALAR", 5123, 2),
        ]
        .into_iter()
        .enumerate()
        {
            let acc = &doc["accessors"][id.as_u64()? as usize];
            let view = &doc["bufferViews"][acc["bufferView"].as_u64()? as usize];
            let at = base + view["byteOffset"].as_u64().unwrap_or(0) as usize;
            let size = view["byteLength"].as_u64()? as usize;
            counts[i] = acc["count"].as_u64()? as usize;
            if acc["type"] != ty
                || acc["componentType"] != component
                || acc["byteOffset"].as_u64().unwrap_or(0) != 0
                || view["buffer"] != 0
                || size != counts[i] * stride
                || at + size > bytes.len()
                || i == 2 && acc["normalized"] != true
            {
                return None;
            }
            row[i] = at as f32;
        }
        if counts[0] != counts[1]
            || counts[1] != counts[2]
            || p["mode"] != 4
            || counts[3] as u64 != info["models"][name]["triangles"].as_u64()? * 3
        {
            return None;
        }
        row[4] = counts[3] as f32;
        if result.insert(name.to_owned(), row).is_some() {
            return None;
        }
    }
    (result.len() == 14 && result.len() == info["models"].as_object()?.len()).then_some(result)
}
#[test]
fn missing_corrupt_oversized_and_real_assets() {
    assert!(load(&[]).is_none());
    assert!(load(&vec![0; LIMIT + 1]).is_none());
    let path =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../outputs/clockout-v1.glb");
    // An isolated cargo checkout does not contain generated GLBs.
    if let Ok(mut bytes) = std::fs::read(path) {
        let models = load(&bytes).expect("invalid clockout GLB");
        assert!(models["duck"][4] > 1000.);
        bytes[400] ^= 1;
        assert!(load(&bytes).is_none());
        bytes[4] = 1;
        assert!(load(&bytes).is_none());
    }
}
