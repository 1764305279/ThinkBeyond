use weft_engine::terrain::HeightMap;
use weft_spec::TerrainSpec;

fn config(seed: u32) -> TerrainSpec {
    TerrainSpec {
        seed,
        ..TerrainSpec::default()
    }
}

#[test]
fn v1_elevations_match_the_embedded_wasm_fixture() {
    let spec = TerrainSpec {
        width: 5,
        height: 3,
        scale: 4,
        ..config(42)
    };
    let map = HeightMap::generate(spec).unwrap();
    assert_eq!(
        map.heights(),
        &[
            206, 186, 123, 118, 122, 180, 181, 136, 117, 126, 149, 146, 159, 141, 126
        ]
    );
    let region = HeightMap::generate_region(spec, 2..5, 1..3).unwrap();
    assert_eq!(
        serde_json::json!(region),
        serde_json::json!({"width": 3, "height": 2, "heights": [136, 117, 126, 159, 141, 126]})
    );
}

#[test]
fn the_same_seed_can_be_replayed_or_cropped_without_advancing_other_worlds() {
    let spec = config(0);
    let map = HeightMap::generate(spec).unwrap();
    assert_ne!(map, HeightMap::generate(config(u32::MAX)).unwrap());
    assert_eq!(map, HeightMap::generate(spec).unwrap());
    assert_eq!(map.elevation(80, 0), None);
    assert_eq!(map.elevation(0, 45), None);
    assert_eq!(map.elevation(usize::MAX, usize::MAX), None);
    let small = HeightMap::generate(TerrainSpec {
        width: 13,
        height: 7,
        ..spec
    })
    .unwrap();
    for y in 0..7 {
        for x in 0..13 {
            assert_eq!(small.elevation(x, y), map.elevation(x, y));
        }
    }
}

#[test]
fn relief_is_spatially_coherent_and_controllable() {
    let spec = config(123456);
    let coarse = HeightMap::generate(TerrainSpec {
        roughness: 0,
        ..spec
    })
    .unwrap();
    let normal = HeightMap::generate(spec).unwrap();
    let rough = HeightMap::generate(TerrainSpec {
        roughness: 100,
        ..spec
    })
    .unwrap();
    let fine = HeightMap::generate(TerrainSpec { scale: 4, ..spec }).unwrap();
    let variation = |map: &HeightMap| {
        let mut total = 0_u32;
        for row in map.heights().as_chunks::<80>().0 {
            for pair in row.windows(2) {
                total += u32::from(pair[0].abs_diff(pair[1]));
            }
        }
        total
    };
    assert!(variation(&coarse) > 0);
    assert!(variation(&coarse) < variation(&normal));
    assert!(variation(&normal) < variation(&rough));
    assert!(variation(&normal) < variation(&fine));
}

#[test]
fn reject_invalid_requests_before_allocating_the_grid() {
    let spec = config(7);
    for bad in [
        TerrainSpec { version: 2, ..spec },
        TerrainSpec { width: 0, ..spec },
        TerrainSpec { height: 0, ..spec },
        TerrainSpec { width: 257, ..spec },
        TerrainSpec {
            height: u16::MAX,
            ..spec
        },
        TerrainSpec { scale: 1, ..spec },
        TerrainSpec { scale: 129, ..spec },
        TerrainSpec {
            roughness: 101,
            ..spec
        },
    ] {
        assert!(HeightMap::generate(bad).is_err());
        assert!(HeightMap::generate_region(bad, 0..1, 0..1).is_err());
    }
    for (side, scale) in [(1, 128), (256, 2)] {
        let map = HeightMap::generate(TerrainSpec {
            width: side,
            height: side,
            scale,
            ..spec
        })
        .unwrap();
        assert_eq!(map.heights().len(), usize::from(side).pow(2));
    }
}

#[test]
fn adjoining_regions_stitch_to_the_same_world_in_either_order() {
    let spec = TerrainSpec {
        width: 37,
        height: 23,
        scale: 7,
        ..config(42)
    };
    let whole = HeightMap::generate(spec).unwrap();
    // Share column 13 and row 11, including the four-way intersection.
    let regions = [
        (0..14, 0..12),
        (13..37, 0..12),
        (0..14, 11..23),
        (13..37, 11..23),
    ];
    for order in [[0, 1, 2, 3], [3, 2, 1, 0]] {
        let mut stitched = vec![None; whole.heights().len()];
        for index in order {
            let (cols, rows) = regions[index].clone();
            let tile = HeightMap::generate_region(spec, cols.clone(), rows.clone()).unwrap();
            for (local_y, y) in rows.enumerate() {
                for (local_x, x) in cols.clone().enumerate() {
                    let value = tile.elevation(local_x, local_y).unwrap();
                    let offset = usize::from(y) * usize::from(spec.width) + usize::from(x);
                    if let Some(previous) = stitched[offset].replace(value) {
                        assert_eq!(value, previous, "seam at ({x}, {y})");
                    }
                }
            }
        }
        for (offset, &expected) in whole.heights().iter().enumerate() {
            assert_eq!(stitched[offset], Some(expected), "world offset {offset}");
        }
    }
}

#[test]
fn regions_reach_the_last_cell_and_use_local_bounds() {
    let spec = TerrainSpec {
        width: 256,
        height: 256,
        scale: 2,
        roughness: 100,
        ..config(u32::MAX)
    };
    let whole = HeightMap::generate(spec).unwrap();
    let column = HeightMap::generate_region(spec, 255..256, 0..256).unwrap();
    let row = HeightMap::generate_region(spec, 0..256, 255..256).unwrap();
    let corner = HeightMap::generate_region(spec, 255..256, 255..256).unwrap();
    for i in 0..256 {
        assert_eq!(column.elevation(0, i), whole.elevation(255, i));
        assert_eq!(row.elevation(i, 0), whole.elevation(i, 255));
    }
    assert_eq!(corner.elevation(0, 0), whole.elevation(255, 255));
    assert_eq!(corner.elevation(1, 0), None);
    assert_eq!(corner.elevation(0, 1), None);
    assert_eq!(corner.elevation(usize::MAX, usize::MAX), None);
    assert_eq!(
        column,
        HeightMap::generate_region(spec, 255..256, 0..256).unwrap()
    );
}

#[test]
fn regions_reject_empty_reversed_and_out_of_world_ranges() {
    let spec = config(7);
    for (start, end) in [(0, 0), (4, 4), (8, 1), (u16::MAX, 0), (1, u16::MAX)] {
        assert!(HeightMap::generate_region(spec, start..end, 0..1).is_err());
        assert!(HeightMap::generate_region(spec, 0..1, start..end).is_err());
    }
    assert!(HeightMap::generate_region(spec, 79..81, 0..1).is_err());
    assert!(HeightMap::generate_region(spec, 0..1, 44..46).is_err());
}
