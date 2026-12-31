//! Offline preview of the static, baked Three.js models produced by the editor.
mod glb;
pub mod perspective;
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
    /// Copy one validated triangle stream for a GPU upload. Each vertex packs
    /// XYZ, a unit normal and linear RGB in that order, without padding.
    pub fn vertex_buffer(&self, name: &str) -> Option<Vec<f32>> {
        let index = self.names.iter().position(|node| node == name)?;
        let vertices = &self.objects[index];
        let mut data = Vec::with_capacity(vertices.len() * 9);
        for vertex in vertices {
            data.extend(vertex.position);
            data.extend(vertex.normal);
            data.extend(vertex.color);
        }
        Some(data)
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
