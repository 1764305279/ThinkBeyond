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
    let map = HeightMap::generate(TerrainSpec {
        width: 5,
        height: 3,
        scale: 4,
        ..config(42)
    })
    .unwrap();
    assert_eq!(
        map.heights(),
        &[
            206, 186, 123, 118, 122, 180, 181, 136, 117, 126, 149, 146, 159, 141, 126
        ]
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
