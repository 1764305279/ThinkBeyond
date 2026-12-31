//! Reusable planar collision queries. Distances in the file are decimetres.
use super::{CHECKPOINT, RADIUS, SPAWN, point};
use weft_spec::{Collider, Components, SpatialEntity};

pub(super) fn world(source: &[SpatialEntity]) -> Result<Vec<SpatialEntity>, String> {
    if source.len() > 32 {
        return Err("互动场景最多 32 个对象。".into());
    }
    let mut out = source.to_vec();
    for e in &mut out {
        let Some(parts) = &e.components else { continue };
        if parts.version != 1
            || parts.reach.is_some_and(|v| !(5..=40).contains(&v))
            || parts.scale.is_some_and(|v| !(25..=250).contains(&v))
            || parts.yaw.unsigned_abs() > 360
        {
            return Err(format!(
                "对象 {} 的组件版本、朝向、缩放或交互范围无效。",
                e.id
            ));
        }
        let mut parent = parts.parent.as_ref();
        let mut seen = vec![&e.id];
        while let Some(id) = parent {
            if seen.contains(&id) {
                return Err(format!("对象 {} 的父级 {} 形成循环。", e.id, id));
            }
            seen.push(id);
            let node = source
                .iter()
                .find(|p| &p.id == id)
                .ok_or_else(|| format!("对象 {} 找不到父级 {}。", e.id, id))?;
            let add = |a: i32, b: i32| {
                a.checked_add(b)
                    .ok_or_else(|| format!("对象 {} 的坐标溢出。", e.id))
            };
            e.x = add(e.x, node.x)?;
            e.z = add(e.z, node.z)?;
            parent = node.components.as_ref().and_then(|p| p.parent.as_ref());
        }
        if let Some(c) = &parts.collider {
            let size_ok = match c {
                Collider::Circle { radius, .. } => (1..=15).contains(radius),
                Collider::Box { half_x, half_z, .. } => {
                    (1..=18).contains(half_x) && (1..=18).contains(half_z)
                }
            };
            if !size_ok || (parts.sensor && c.solid()) {
                return Err(format!(
                    "对象 {} 碰撞尺寸无效，触发区域不能同时阻挡角色。",
                    e.id
                ));
            }
            for origin in [SPAWN, CHECKPOINT] {
                if c.solid() && intersects(e, origin, origin, RADIUS) {
                    return Err(format!("对象 {} 的碰撞体压住出生点或检查点。", e.id));
                }
            }
        } else if parts.sensor {
            return Err(format!("对象 {} 的进入触发缺少碰撞体。", e.id));
        }
    }
    Ok(out)
}

pub(super) fn reach(e: &SpatialEntity) -> f32 {
    e.components
        .as_ref()
        .and_then(|p| p.reach)
        .map_or(super::REACH, |d| d as f32 / 10.)
}

pub(super) fn pose(p: &Components) -> (f32, f32) {
    (
        (p.yaw as f32).to_radians(),
        p.scale.unwrap_or(100) as f32 / 100.,
    )
}

pub(super) fn blocks(e: &SpatialEntity, from: [f32; 2], to: [f32; 2]) -> bool {
    if !intersects(e, from, to, RADIUS) {
        return false;
    }
    // A rule can reveal or close an obstacle around the player. While already
    // overlapping, allow steps away from its centre so the player can escape.
    let [x, z] = point(e);
    let inward = (from[0] - x) * (to[0] - from[0]) + (from[1] - z) * (to[1] - from[1]) < 0.;
    inward || !intersects(e, from, from, RADIUS)
}

/// Segment vs expanded primitive. Both stationary and moving queries include the boundary.
pub(super) fn intersects(e: &SpatialEntity, a: [f32; 2], b: [f32; 2], pad: f32) -> bool {
    let Some(parts) = &e.components else {
        return false;
    };
    let Some(c) = &parts.collider else {
        return false;
    };
    let (yaw, scale) = pose(parts);
    let (sin, cos) = yaw.sin_cos();
    let [x, z] = point(e);
    let local = |[px, pz]: [f32; 2]| {
        [
            (px - x) * cos - (pz - z) * sin,
            (px - x) * sin + (pz - z) * cos,
        ]
    };
    let start = local(a);
    let end = local(b);
    let dx = end[0] - start[0];
    let dz = end[1] - start[1];
    let size = |d: u8| d as f32 * scale / 10. + pad;
    match c {
        Collider::Circle { radius, .. } => {
            let t =
                (-(start[0] * dx + start[1] * dz) / (dx * dx + dz * dz).max(1e-12)).clamp(0., 1.);
            (start[0] + dx * t).hypot(start[1] + dz * t) <= size(*radius)
        }
        Collider::Box { half_x, half_z, .. } => {
            let (mut lo, mut hi) = (0f32, 1f32);
            for (origin, delta, half) in
                [(start[0], dx, size(*half_x)), (start[1], dz, size(*half_z))]
            {
                if delta.abs() < 1e-6 {
                    if origin.abs() > half {
                        return false;
                    }
                } else {
                    let l = (-half - origin) / delta;
                    let r = (half - origin) / delta;
                    lo = lo.max(l.min(r));
                    hi = hi.min(l.max(r));
                }
            }
            lo <= hi
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn swept_rotated_and_stationary_contacts() {
        let mut e:SpatialEntity=serde_json::from_value(json!({"id":"test","kind":"key","model":{"id":"key","version":1},"x":0,"z":0,"visible":true,"enabled":true,"components":{"version":1,"yaw":90,"collider":{"shape":"box","halfX":10,"halfZ":2,"solid":true}}})).unwrap();
        assert!(intersects(&e, [-2., 0.9], [2., 0.9], 0.));
        assert!(!intersects(&e, [0.5, 0.], [0.5, 0.], 0.));
        assert!(intersects(&e, [0.5, 0.], [0.5, 0.], 0.31));
        e.components.as_mut().unwrap().collider = Some(Collider::Circle {
            radius: 5,
            solid: false,
            opaque: true,
        });
        assert!(intersects(&e, [-1., 0.5], [1., 0.5], 0.));
        assert!(!intersects(&e, [-1., 0.6], [1., 0.6], 0.));
    }
}
