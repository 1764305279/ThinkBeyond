//! Deliberately narrow GLB profile for the versioned, baked Three.js meshes.
//! No URIs, indices, textures, node transforms or optional extensions.
use serde::Deserialize;
use std::sync::OnceLock;
use weft_spec::{AssetDimensions, AssetManifest, AssetRecord};
use weft_spec::{ModelRef, ModelView};

pub const MAX_MODEL: usize = 1024 * 1024;
pub type Vec3 = [f32; 3];

#[derive(Deserialize)]
struct Record {
    id: String,
    version: u32,
    sha256: String,
    license: String,
    file: String,
    size: Vec3,
    triangles: usize,
}

fn catalog() -> &'static [Record] {
    static CATALOG: OnceLock<Vec<Record>> = OnceLock::new();
    CATALOG.get_or_init(|| {
        serde_json::from_str(include_str!("../../../work/models/catalog.json"))
            .expect("verified catalog")
    })
}

pub fn manifest() -> &'static AssetManifest {
    static MANIFEST: OnceLock<AssetManifest> = OnceLock::new();
    MANIFEST.get_or_init(|| {
        let resources = catalog()
            .iter()
            .map(|r| {
                let [w, h, d] = r.size.map(|m| ((m * 1000.).round() as u32).max(1));
                AssetRecord::new(
                    &r.id,
                    r.version,
                    &r.sha256,
                    AssetDimensions::new(w, h, d),
                    &r.license,
                    &r.file,
                )
            })
            .collect();
        AssetManifest::with_resources(resources).expect("invalid built-in model manifest")
    })
}

fn record(key: &ModelRef) -> Result<&'static Record, String> {
    catalog()
        .iter()
        .find(|r| r.id == key.id && r.version == key.version)
        .ok_or_else(|| format!("资源 {} v{} 未登记。", key.id, key.version))
}

pub fn validate_view(view: &ModelView) -> Result<(), String> {
    if view.version != 1 {
        return Err("模型预览版本不支持。".into());
    }
    record(&view.model).map(drop)
}

pub(crate) fn validate_ref(key: &ModelRef) -> Result<(), String> {
    record(key).map(drop)
}

pub struct Model {
    pub(crate) surfaces: Vec<Surface>,
    pub size: Vec3,
    pub center: Vec3,
}
pub(crate) struct Surface {
    pub positions: Vec<Vec3>,
    pub normals: Vec<Vec3>,
    pub color: Vec3,
    pub metal: f32,
    pub rough: f32,
}

impl Model {
    pub fn load(key: &ModelRef, bytes: &[u8]) -> Result<Self, String> {
        let rec = record(key)?;
        let fail = |why: &str| format!("资源 {} v{}，{why}", key.id, key.version);
        if bytes.is_empty() || bytes.len() > MAX_MODEL {
            return Err(fail("文件缺失或超过 1 MiB。"));
        }
        if manifest().validate_content(key, bytes).is_err() {
            return Err(fail("文件损坏或版本不符。"));
        }
        let model = parse(bytes).ok_or_else(|| fail("不支持的 GLB 数据或外部依赖。"))?;
        if model
            .surfaces
            .iter()
            .map(|s| s.positions.len() / 3)
            .sum::<usize>()
            != rec.triangles
            || (0..3).any(|i| (model.size[i] - rec.size[i]).abs() > 1e-5)
        {
            return Err(fail("几何数据与清单不符。"));
        }
        Ok(model)
    }
}

macro_rules! schema {
    ($($name:ident { $($field:ident : $t:ty),* })*) => {$(
        #[derive(Deserialize)]
        #[serde(rename_all="camelCase", deny_unknown_fields)]
        struct $name { $($field:$t,)* }
    )*}
}
schema! {
    Document { asset:Asset, scene:usize, scenes:[Scene;1], nodes:Vec<Node>,
        meshes:Vec<Mesh>, materials:Vec<Material>, buffers:[Buffer;1],
        buffer_views:Vec<View>, accessors:Vec<Accessor> }
    Asset { version:String, generator:String }
    Scene { nodes:Vec<usize> }
    Node { name:String, mesh:usize }
    Mesh { primitives:[Primitive;1] }
    Primitive { mode:u8, attributes:Attributes, material:usize }
    Material { name:String, pbr_metallic_roughness:Pbr }
    Pbr { base_color_factor:[f32;4], metallic_factor:f32, roughness_factor:f32 }
    Buffer { byte_length:usize }
    View { buffer:usize, byte_offset:usize, byte_length:usize, target:u32, byte_stride:usize }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "UPPERCASE")]
struct Attributes {
    position: usize,
    normal: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Accessor {
    buffer_view: usize,
    component_type: u32,
    count: usize,
    #[serde(rename = "type")]
    kind: String,
    min: Vec3,
    max: Vec3,
}

fn chunk<'a>(rest: &mut &'a [u8], tag: &[u8; 4]) -> Option<&'a [u8]> {
    let size = u32::from_le_bytes(rest.get(..4)?.try_into().ok()?) as usize;
    if !size.is_multiple_of(4) || rest.get(4..8)? != tag {
        return None;
    }
    let (part, tail) = rest[8..].split_at_checked(size)?;
    *rest = tail;
    Some(part)
}

fn parse(bytes: &[u8]) -> Option<Model> {
    if bytes.get(..8)? != b"glTF\x02\0\0\0"
        || u32::from_le_bytes(bytes.get(8..12)?.try_into().ok()?) as usize != bytes.len()
    {
        return None;
    }
    let mut tail = &bytes[12..];
    let doc: Document = serde_json::from_slice(chunk(&mut tail, b"JSON")?).ok()?;
    let bin = chunk(&mut tail, b"BIN\0")?;
    if !tail.is_empty()
        || doc.buffers[0].byte_length != bin.len()
        || doc.asset.version != "2.0"
        || !doc.asset.generator.starts_with("THREE.GLTFExporter ")
        || doc.scene != 0
        || !(1..=32).contains(&doc.nodes.len())
        || !doc.scenes[0].nodes.iter().copied().eq(0..doc.nodes.len())
    {
        return None;
    }
    let read = |i: usize| -> Option<Vec<Vec3>> {
        let a = doc.accessors.get(i)?;
        let v = doc.buffer_views.get(a.buffer_view)?;
        if a.kind != "VEC3"
            || a.component_type != 5126
            || v.buffer != 0
            || v.target != 34962
            || v.byte_stride != 12
            || a.count == 0
            || !a.count.is_multiple_of(3)
            || a.count.checked_mul(12)? != v.byte_length
            || !v.byte_offset.is_multiple_of(4)
        {
            return None;
        }
        let data = bin.get(v.byte_offset..)?.get(..v.byte_length)?;
        data.as_chunks::<12>()
            .0
            .iter()
            .map(|p| {
                let point = std::array::from_fn(|j| {
                    f32::from_le_bytes(p[j * 4..j * 4 + 4].try_into().unwrap())
                });
                (0..3)
                    .all(|j| {
                        point[j].is_finite()
                            && point[j] >= a.min[j]
                            && point[j] <= a.max[j]
                            && point[j].abs() <= 32.
                    })
                    .then_some(point)
            })
            .collect()
    };
    let mut surfaces = Vec::new();
    let mut lo = [f32::INFINITY; 3];
    let mut hi = [f32::NEG_INFINITY; 3];
    for node in &doc.nodes {
        let p = &doc.meshes.get(node.mesh)?.primitives[0];
        let mat = doc.materials.get(p.material)?;
        if node.name.is_empty() || mat.name.is_empty() || p.mode != 4 {
            return None;
        }
        let positions = read(p.attributes.position)?;
        let normals = read(p.attributes.normal)?;
        if positions.len() != normals.len()
            || normals
                .iter()
                .any(|[x, y, z]| (x * x + y * y + z * z - 1.).abs() > 0.001)
        {
            return None;
        }
        for point in &positions {
            for j in 0..3 {
                lo[j] = lo[j].min(point[j]);
                hi[j] = hi[j].max(point[j]);
            }
        }
        let m = &mat.pbr_metallic_roughness;
        let [r, g, b, alpha] = m.base_color_factor;
        if alpha != 1.
            || ![r, g, b, m.metallic_factor, m.roughness_factor]
                .iter()
                .all(|v| (0.0..=1.0).contains(v))
        {
            return None;
        }
        surfaces.push(Surface {
            positions,
            normals,
            color: [r, g, b],
            metal: m.metallic_factor,
            rough: m.roughness_factor,
        });
    }
    Some(Model {
        surfaces,
        size: std::array::from_fn(|j| hi[j] - lo[j]),
        center: std::array::from_fn(|j| (hi[j] + lo[j]) * 0.5),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn key() -> ModelRef {
        ModelRef {
            id: "key".into(),
            version: 1,
        }
    }
    #[test]
    fn reject_missing_invalid_and_unregistered_models() {
        assert!(Model::load(&key(), &[]).err().unwrap().contains("key"));
        assert!(Model::load(&key(), b"broken").is_err());
        assert!(Model::load(&key(), &vec![0; MAX_MODEL + 1]).is_err());
        assert!(
            record(&ModelRef {
                version: 2,
                ..key()
            })
            .is_err()
        );
        assert!(parse(b"glTF\x02\0\0\0\x14\0\0\0\xfc\xff\xff\xffJSON").is_none());
    }
}
