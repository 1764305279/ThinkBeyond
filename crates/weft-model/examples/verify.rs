use std::{env, fs, path::Path};
use weft_model::{MAX_BYTES, Model, render::Frame};

fn main() -> Result<(), String> {
    let mut files = env::args_os().skip(1).peekable();
    if files.peek().is_none() {
        return Err("请提供一个或多个 GLB 文件路径".into());
    }
    for file in files {
        let path = Path::new(&file);
        let name = path.display();
        if fs::metadata(path)
            .map_err(|e| format!("{name}: {e}"))?
            .len()
            > MAX_BYTES as u64
        {
            return Err(format!("{name}: 超出 16 MiB"));
        }
        let bytes = fs::read(path).map_err(|e| format!("{name}: {e}"))?;
        let model = Model::from_glb(&bytes).map_err(|e| format!("{name}: {e}"))?;
        let mut frame = Frame::default();
        for yaw in [0., std::f32::consts::PI] {
            frame.render(&model, [320, 240], [yaw, 0.38, 1.], 0)?;
            if !(0..240).any(|y| (0..320).any(|x| frame.pick(x, y) != 0)) {
                return Err(format!("{name}: 预览未绘制任何网格"));
            }
        }
        let [x, y, z] = model.dimensions();
        println!(
            "{name} · {} 个节点 · {} 个三角形 · {x:.3} × {y:.3} × {z:.3} m",
            model.node_names().len(),
            model.triangle_count()
        );
    }
    Ok(())
}
