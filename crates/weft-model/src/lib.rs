//! Offline preview of the static, baked Three.js models produced by the editor.
mod glb;
pub mod render;
#[cfg(test)]
mod tests;
#[cfg(target_arch = "wasm32")]
mod wasm;

pub const MAX_BYTES: usize = 16 * 1024 * 1024;
type Vec3 = [f32; 3];

#[derive(Clone, Copy)]
struct Vertex {
    position: Vec3,
    normal: Vec3,
    color: Vec3,
}

pub struct Model {
    names: Vec<String>,
    objects: Vec<Vec<Vertex>>,
    min: Vec3,
    max: Vec3,
}

impl Model {
    /// Validated, non-indexed triangle lists. Each vertex is position, normal
    /// and linear RGB in that order, ready to stream to a GPU vertex buffer.
    pub fn triangles(&self, node: usize) -> Option<impl Iterator<Item = [f32; 9]> + '_> {
        self.objects.get(node).map(|vertices| {
            vertices.iter().map(|v| {
                let [x, y, z] = v.position;
                let [a, b, c] = v.normal;
                let [r, g, b2] = v.color;
                [x, y, z, a, b, c, r, g, b2]
            })
        })
    }

    /// Pack a named object's validated triangle stream for GPU upload.
    pub fn vertex_buffer(&self, name: &str) -> Option<Vec<f32>> {
        let node = self.names.iter().position(|id| id == name)?;
        Some(self.triangles(node)?.flatten().collect())
    }

    pub fn node_names(&self) -> &[String] {
        &self.names
    }

    pub fn triangle_count(&self) -> usize {
        self.objects.iter().map(|object| object.len() / 3).sum()
    }

    pub fn dimensions(&self) -> [f32; 3] {
        std::array::from_fn(|i| self.max[i] - self.min[i])
    }
}

impl Model {
    /// Baked, validated vertices grouped by stable instance name.
    pub fn vertices(&self) -> impl Iterator<Item = (&str, impl Iterator<Item = [Vec3; 3]>)> {
        self.names.iter().zip(&self.objects).map(|(id, vertices)| {
            (
                id.as_str(),
                vertices.iter().map(|v| [v.position, v.normal, v.color]),
            )
        })
    }
}
