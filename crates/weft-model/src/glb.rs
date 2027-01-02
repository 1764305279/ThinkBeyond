//! Deliberately accept only the editor's self-contained GLB profile. In
//! particular, no URI, extensions, transforms, indices or sparse accessors.
use crate::{MAX_BYTES, Model, Vec3, Vertex};
use serde::{Deserialize, de::IgnoredAny};

#[cfg(test)]
#[path = "motion_tests.rs"]
mod motion_tests;

const MAX_NODES: usize = 40;
const MAX_VERTICES: usize = 128_000 * 3;
const IDENTITY: [f32; 16] = [
    1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.,
];

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Document {
    asset: Asset,
    scene: usize,
    scenes: [Scene; 1],
    nodes: Vec<Node>,
    meshes: Vec<Mesh>,
    materials: Vec<Material>,
    accessors: Vec<Accessor>,
    buffer_views: Vec<View>,
    buffers: [Buffer; 1],
}

#[derive(Deserialize)]
struct Asset {
    version: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Scene {
    #[serde(rename = "name")]
    _name: Option<IgnoredAny>,
    nodes: Vec<usize>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Node {
    mesh: usize,
    name: String,
    matrix: Option<[f32; 16]>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Mesh {
    #[serde(rename = "name")]
    _name: Option<IgnoredAny>,
    primitives: [Primitive; 1],
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Primitive {
    attributes: Attributes,
    material: usize,
    mode: Option<u32>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "SCREAMING_SNAKE_CASE")]
struct Attributes {
    position: usize,
    normal: usize,
    #[serde(rename = "COLOR_0")]
    color: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Material {
    #[serde(rename = "name")]
    _name: Option<IgnoredAny>,
    pbr_metallic_roughness: Pbr,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Pbr {
    base_color_factor: Option<[f32; 4]>,
    roughness_factor: Option<f32>,
    metallic_factor: f32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Accessor {
    buffer_view: usize,
    #[serde(default)]
    byte_offset: usize,
    component_type: u32,
    count: usize,
    r#type: String,
    min: Option<Vec3>,
    max: Option<Vec3>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct View {
    buffer: usize,
    #[serde(default)]
    byte_offset: usize,
    byte_length: usize,
    byte_stride: Option<usize>,
    target: Option<u32>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Buffer {
    byte_length: usize,
}

fn chunk<'a>(bytes: &mut &'a [u8], tag: &[u8; 4]) -> Result<&'a [u8], &'static str> {
    let (header, rest) = bytes.split_at_checked(8).ok_or("GLB 数据块缺失")?;
    let length = u32::from_le_bytes(header[..4].try_into().unwrap()) as usize;
    if header[4..] != *tag || !length.is_multiple_of(4) || length > rest.len() {
        return Err("GLB 数据块类型或长度错误");
    }
    *bytes = &rest[length..];
    Ok(&rest[..length])
}

fn vector(bytes: &[u8]) -> Vec3 {
    std::array::from_fn(|i| f32::from_le_bytes(bytes[i * 4..i * 4 + 4].try_into().unwrap()))
}

impl Document {
    fn stream<'a>(
        &self,
        index: usize,
        bin: &'a [u8],
        count: usize,
    ) -> Result<&'a [u8], &'static str> {
        let attr = self.accessors.get(index).ok_or("顶点属性缺失")?;
        let view = self
            .buffer_views
            .get(attr.buffer_view)
            .ok_or("顶点数据块缺失")?;
        if attr.component_type != 5126
            || attr.r#type != "VEC3"
            || attr.count != count
            || view.buffer != 0
            || view.target.unwrap_or(34962) != 34962
            || view.byte_stride.unwrap_or(12) != 12
            || view.byte_offset % 4 != 0
            || attr.byte_offset % 4 != 0
        {
            return Err("顶点属性格式错误");
        }
        let data = bin
            .get(view.byte_offset..)
            .and_then(|bytes| bytes.get(..view.byte_length))
            .and_then(|bytes| bytes.get(attr.byte_offset..))
            .and_then(|bytes| bytes.get(..count * 12))
            .ok_or("顶点数据长度错误")?;
        Ok(data)
    }

    fn read_object(
        &self,
        node: &Node,
        bin: &[u8],
        remaining: usize,
    ) -> Result<Vec<Vertex>, &'static str> {
        let mesh = self.meshes.get(node.mesh).ok_or("网格缺失")?;
        let primitive = &mesh.primitives[0];
        if node.matrix.unwrap_or(IDENTITY) != IDENTITY || primitive.mode.unwrap_or(4) != 4 {
            return Err("只支持已烘焙的三角网格");
        }
        let material = self.materials.get(primitive.material).ok_or("材质缺失")?;
        let pbr = &material.pbr_metallic_roughness;
        if pbr.base_color_factor.unwrap_or([1.; 4]) != [1.; 4]
            || pbr.roughness_factor.unwrap_or(1.) != 1.
            || pbr.metallic_factor != 0.
        {
            return Err("需要白色无金属顶点色材质");
        }
        let attrs = &primitive.attributes;
        let positions = self.accessors.get(attrs.position).ok_or("坐标缺失")?;
        let count = positions.count;
        if count == 0 || count > remaining || count % 3 != 0 {
            return Err("三角形数量无效或超出 128000 个");
        }
        let pos = self.stream(attrs.position, bin, count)?;
        let normals = self.stream(attrs.normal, bin, count)?;
        let colors = self.stream(attrs.color, bin, count)?;
        let mut min = [f32::INFINITY; 3];
        let mut max = [f32::NEG_INFINITY; 3];
        let mut vertices = Vec::with_capacity(count);
        for offset in (0..pos.len()).step_by(12) {
            let position = vector(&pos[offset..]);
            let normal = vector(&normals[offset..]);
            let color = vector(&colors[offset..]);
            if !position.iter().all(|v| (-10000.0..=10000.0).contains(v))
                || !color.iter().all(|v| (0.0..=1.0).contains(v))
                || !(0.997..=1.003).contains(&normal.iter().map(|v| v * v).sum::<f32>())
            {
                return Err("坐标、颜色或法线异常");
            }
            for i in 0..3 {
                min[i] = min[i].min(position[i]);
                max[i] = max[i].max(position[i]);
            }
            vertices.push(Vertex {
                position,
                normal,
                color,
            });
        }
        if positions.min != Some(min) || positions.max != Some(max) || min == max {
            return Err("模型尺寸与声明不符");
        }
        Ok(vertices)
    }
}

impl Model {
    pub fn from_glb(file: &[u8]) -> Result<Self, String> {
        if file.len() > MAX_BYTES
            || file.len() < 12
            || &file[..8] != b"glTF\x02\0\0\0"
            || file[8..12] != (file.len() as u32).to_le_bytes()
        {
            return Err("需要不超过 16 MiB 的 GLB 2.0 模型".into());
        }
        let mut bytes = &file[12..];
        let json = chunk(&mut bytes, b"JSON")?;
        let bin = chunk(&mut bytes, b"BIN\0")?;
        if !bytes.is_empty() || json.len() > 256 * 1024 {
            return Err("GLB 描述过长或含额外数据块".into());
        }
        let doc: Document =
            serde_json::from_slice(json).map_err(|_| "模型描述损坏或含未支持的资源")?;
        let ids = &doc.scenes[0].nodes;
        if doc.asset.version != "2.0"
            || doc.scene != 0
            || doc.buffers[0].byte_length != bin.len()
            || ids.is_empty()
            || ids.len() > MAX_NODES
            || ids.len() != doc.nodes.len()
        {
            return Err("模型版本、节点数量或内嵌资源长度错误".into());
        }
        let mut model = Self {
            names: Vec::new(),
            objects: Vec::new(),
            min: [f32::INFINITY; 3],
            max: [f32::NEG_INFINITY; 3],
        };
        let mut remaining = MAX_VERTICES;
        for &id in ids {
            let node = doc.nodes.get(id).ok_or("节点引用缺失")?;
            if node.name.is_empty()
                || node.name.len() > 64
                || model.names.contains(&node.name)
                || !node
                    .name
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
                || model.names.is_empty()
                    && !matches!(node.name.as_str(), "character" | "ground" | "prop")
            {
                return Err("模型节点编号无效或重复".into());
            }
            let vertices = doc
                .read_object(node, bin, remaining)
                .map_err(|e| format!("{} · {e}", node.name))?;
            remaining -= vertices.len();
            for vertex in &vertices {
                for i in 0..3 {
                    model.min[i] = model.min[i].min(vertex.position[i]);
                    model.max[i] = model.max[i].max(vertex.position[i]);
                }
            }
            model.names.push(node.name.clone());
            model.objects.push(vertices);
        }
        Ok(model)
    }
}
