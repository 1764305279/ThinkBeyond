//! Only the baked, versioned, indexed RGB(A) meshes in the local catalog are
//! supported. The GPU receives offsets into the verified binary chunk.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

#[derive(Clone, Copy)]
pub struct Mesh {
    pub attrs: [u32; 4],
    pub count: u32,
}

pub type Models = BTreeMap<String, Mesh>;

fn word(bytes: &[u8], base: usize) -> Option<usize> {
    Some(u32::from_le_bytes(bytes.get(base..base + 4)?.try_into().ok()?) as usize)
}

pub fn parse(bytes: &[u8]) -> Option<Models> {
    let catalog: Value =
        serde_json::from_str(include_str!("../../../work/rabbit/catalog.json")).ok()?;
    if bytes.len() > 4 * 1024 * 1024
        || !bytes.starts_with(b"glTF")
        || word(bytes, 4)? != 2
        || word(bytes, 8)? != bytes.len()
        || bytes.get(16..20)? != b"JSON"
        || Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
            != catalog["sha256"].as_str()?
    {
        return None;
    }
    let end = 20 + word(bytes, 12)?;
    let gltf: Value = serde_json::from_slice(bytes.get(20..end)?).ok()?;
    let base = end + 8;
    if bytes.get(end + 4..base)? != b"BIN\0"
        || word(bytes, end)? + base != bytes.len()
        || gltf["buffers"].as_array()?.len() != 1
        || !gltf["buffers"][0]["uri"].is_null()
        || !gltf["images"].is_null()
        || !gltf["extensionsRequired"].is_null()
    {
        return None;
    }
    let mut map = Models::new();
    for node in gltf["nodes"].as_array()? {
        let name = node["name"].as_str()?;
        let prim = &gltf["meshes"][node["mesh"].as_u64()? as usize]["primitives"][0];
        let attr = &prim["attributes"];
        let descriptors = [
            (&attr["POSITION"], 5126, "VEC3", 12),
            (&attr["NORMAL"], 5126, "VEC3", 12),
            (&attr["COLOR_0"], 5121, "VEC4", 4),
            (&prim["indices"], 5123, "SCALAR", 2),
        ];
        let mut offsets = [0; 4];
        let mut sizes = [0; 4];
        for (i, (id, component, kind, stride)) in descriptors.iter().enumerate() {
            let acc = &gltf["accessors"][id.as_u64()? as usize];
            let view = &gltf["bufferViews"][acc["bufferView"].as_u64()? as usize];
            let start = view["byteOffset"].as_u64()? as usize + base;
            let length = view["byteLength"].as_u64()? as usize;
            sizes[i] = acc["count"].as_u64()? as usize;
            if view["buffer"] != 0
                || start + length > bytes.len()
                || sizes[i] * stride != length
                || acc["componentType"] != *component
                || acc["type"] != *kind
                || acc["byteOffset"].as_u64().unwrap_or_default() != 0
            {
                return None;
            }
            offsets[i] = start as u32;
        }
        if sizes[0] != sizes[1]
            || sizes[0] != sizes[2]
            || prim["mode"] != 4
            || catalog["parts"][name]["triangles"].as_u64()? * 3 != sizes[3] as u64
        {
            return None;
        }
        map.insert(
            name.to_owned(),
            Mesh {
                attrs: offsets,
                count: sizes[3] as u32,
            },
        );
    }
    (map.len() == catalog["parts"].as_object()?.len()).then_some(map)
}
