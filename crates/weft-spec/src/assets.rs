//! Versioned asset manifests shared by authored scenes and published snapshots.
//!
//! A resource is identified by its `(id, version)` pair. Registering a
//! replacement appends a new version, so an existing [`ModelRef`] continues to
//! resolve to the same bytes. Validation is read-only, which lets callers
//! reject a broken draft before replacing the last playable draft.

use std::fmt;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{ModelRef, Scene3dSpec};

/// Current wire version of [`AssetManifest`].
pub const CURRENT_ASSET_MANIFEST_VERSION: u16 = 1;
const LEGACY_ASSET_MANIFEST_VERSION: u16 = 0;

/// The dimensions recorded for an asset. `depth` is zero for a 2D resource.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AssetDimensions {
    pub width: u32,
    pub height: u32,
    pub depth: u32,
}

impl AssetDimensions {
    pub const fn new(width: u32, height: u32, depth: u32) -> Self {
        Self {
            width,
            height,
            depth,
        }
    }

    pub const fn new_2d(width: u32, height: u32) -> Self {
        Self::new(width, height, 0)
    }

    pub const fn is_valid(self) -> bool {
        self.width > 0 && self.height > 0
    }
}

/// One immutable version of a resource in a manifest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AssetRecord {
    pub id: String,
    pub version: u32,
    /// Lower-case SHA-256 digest of the exact resource bytes.
    pub content_hash: String,
    pub dimensions: AssetDimensions,
    pub license: String,
    pub source: String,
}

impl AssetRecord {
    pub fn new(
        id: impl Into<String>,
        version: u32,
        content_hash: impl Into<String>,
        dimensions: AssetDimensions,
        license: impl Into<String>,
        source: impl Into<String>,
    ) -> Self {
        Self {
            id: id.into(),
            version,
            content_hash: content_hash.into(),
            dimensions,
            license: license.into(),
            source: source.into(),
        }
    }

    /// Builds a record from the bytes packaged for this version.
    pub fn from_content(
        id: impl Into<String>,
        version: u32,
        content: &[u8],
        dimensions: AssetDimensions,
        license: impl Into<String>,
        source: impl Into<String>,
    ) -> Self {
        Self::new(
            id,
            version,
            sha256_hex(content),
            dimensions,
            license,
            source,
        )
    }

    pub fn model_ref(&self) -> ModelRef {
        ModelRef {
            id: self.id.clone(),
            version: self.version,
        }
    }
}

/// A resource reference with enough authoring context for a useful error.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AssetReference {
    pub work_id: String,
    pub scene_id: String,
    pub resource: ModelRef,
}

impl AssetReference {
    pub fn new(
        work_id: impl Into<String>,
        scene_id: impl Into<String>,
        resource: ModelRef,
    ) -> Self {
        Self {
            work_id: work_id.into(),
            scene_id: scene_id.into(),
            resource,
        }
    }
}

/// The versioned resource inventory for a project or published snapshot.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AssetManifest {
    pub version: u16,
    pub resources: Vec<AssetRecord>,
}

impl Default for AssetManifest {
    fn default() -> Self {
        Self::new()
    }
}

impl AssetManifest {
    pub const fn new() -> Self {
        Self {
            version: CURRENT_ASSET_MANIFEST_VERSION,
            resources: Vec::new(),
        }
    }

    pub fn with_resources(resources: Vec<AssetRecord>) -> Result<Self, AssetManifestError> {
        let manifest = Self {
            version: CURRENT_ASSET_MANIFEST_VERSION,
            resources,
        };
        manifest.validate()?;
        Ok(manifest)
    }

    /// Validates the schema and every record without changing the manifest.
    pub fn validate(&self) -> Result<(), AssetManifestError> {
        if self.version != CURRENT_ASSET_MANIFEST_VERSION {
            return Err(AssetManifestError::UnsupportedManifestVersion {
                found: self.version,
                expected: CURRENT_ASSET_MANIFEST_VERSION,
            });
        }

        for record in &self.resources {
            validate_record(record)?;
        }
        for (index, record) in self.resources.iter().enumerate() {
            if self.resources[..index]
                .iter()
                .any(|previous| previous.id == record.id && previous.version == record.version)
            {
                return Err(AssetManifestError::DuplicateResourceVersion {
                    resource_id: record.id.clone(),
                    version: record.version,
                });
            }
        }
        Ok(())
    }

    /// Migrates the legacy wire version and validates the result.
    pub fn migrate(mut self) -> Result<Self, AssetManifestError> {
        match self.version {
            LEGACY_ASSET_MANIFEST_VERSION => {
                self.version = CURRENT_ASSET_MANIFEST_VERSION;
                self.validate()?;
                Ok(self)
            }
            CURRENT_ASSET_MANIFEST_VERSION => {
                self.validate()?;
                Ok(self)
            }
            found => Err(AssetManifestError::UnsupportedManifestVersion {
                found,
                expected: CURRENT_ASSET_MANIFEST_VERSION,
            }),
        }
    }

    /// Adds an initial resource or a strictly newer version of an existing ID.
    pub fn register(&mut self, record: AssetRecord) -> Result<ModelRef, AssetManifestError> {
        self.validate()?;
        validate_record(&record)?;
        if self
            .resources
            .iter()
            .any(|existing| existing.id == record.id && existing.version == record.version)
        {
            return Err(AssetManifestError::DuplicateResourceVersion {
                resource_id: record.id,
                version: record.version,
            });
        }
        if let Some(latest) = self.latest(&record.id)
            && record.version <= latest.version
        {
            return Err(AssetManifestError::VersionMustIncrease {
                resource_id: record.id,
                latest_version: latest.version,
                attempted_version: record.version,
            });
        }
        self.resources.push(record.clone());
        debug_assert!(self.validate().is_ok());
        Ok(record.model_ref())
    }

    /// Creates and registers the next immutable version for an existing asset.
    pub fn register_new_version(
        &mut self,
        resource_id: impl Into<String>,
        content: &[u8],
        dimensions: AssetDimensions,
        license: impl Into<String>,
        source: impl Into<String>,
    ) -> Result<ModelRef, AssetManifestError> {
        let resource_id = resource_id.into();
        let next_version = self.latest(&resource_id).map_or(Ok(1), |latest| {
            latest
                .version
                .checked_add(1)
                .ok_or_else(|| AssetManifestError::VersionOverflow {
                    resource_id: resource_id.clone(),
                })
        })?;
        self.register(AssetRecord::from_content(
            resource_id,
            next_version,
            content,
            dimensions,
            license,
            source,
        ))
    }

    pub fn resource(&self, resource: &ModelRef) -> Option<&AssetRecord> {
        self.resources
            .iter()
            .find(|record| record.id == resource.id && record.version == resource.version)
    }

    pub fn latest(&self, resource_id: &str) -> Option<&AssetRecord> {
        self.resources
            .iter()
            .filter(|record| record.id == resource_id)
            .max_by_key(|record| record.version)
    }

    /// Validates one published or draft reference and returns its exact record.
    pub fn validate_reference(
        &self,
        reference: &AssetReference,
    ) -> Result<&AssetRecord, AssetManifestError> {
        self.validate()?;
        self.resource(&reference.resource)
            .ok_or_else(|| AssetManifestError::MissingResource {
                resource_id: reference.resource.id.clone(),
                version: reference.resource.version,
                work_id: reference.work_id.clone(),
                scene_id: reference.scene_id.clone(),
            })
    }

    pub fn validate_references(
        &self,
        references: &[AssetReference],
    ) -> Result<(), AssetManifestError> {
        self.validate()?;
        for reference in references {
            self.validate_reference(reference)?;
        }
        Ok(())
    }

    /// Validates all model references in a scene without mutating the scene.
    pub fn validate_scene(
        &self,
        work_id: &str,
        scene_id: &str,
        scene: &Scene3dSpec,
    ) -> Result<(), AssetManifestError> {
        self.validate()?;
        for resource in scene.resources() {
            self.validate_reference(&AssetReference::new(work_id, scene_id, resource.clone()))?;
        }
        Ok(())
    }

    /// Compares packaged bytes with the exact version recorded by a reference.
    pub fn validate_content(
        &self,
        resource: &ModelRef,
        content: &[u8],
    ) -> Result<(), AssetManifestError> {
        let record =
            self.resource(resource)
                .ok_or_else(|| AssetManifestError::MissingResource {
                    resource_id: resource.id.clone(),
                    version: resource.version,
                    work_id: "<unknown>".to_owned(),
                    scene_id: "<unknown>".to_owned(),
                })?;
        let actual = sha256_hex(content);
        if actual != record.content_hash {
            return Err(AssetManifestError::DigestMismatch {
                resource_id: record.id.clone(),
                version: record.version,
                expected: record.content_hash.clone(),
                actual,
            });
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AssetManifestError {
    UnsupportedManifestVersion {
        found: u16,
        expected: u16,
    },
    EmptyResourceId,
    InvalidResourceVersion {
        resource_id: String,
    },
    InvalidContentHash {
        resource_id: String,
        version: u32,
        hash: String,
    },
    InvalidDimensions {
        resource_id: String,
        version: u32,
    },
    MissingLicense {
        resource_id: String,
        version: u32,
    },
    MissingSource {
        resource_id: String,
        version: u32,
    },
    DuplicateResourceVersion {
        resource_id: String,
        version: u32,
    },
    VersionMustIncrease {
        resource_id: String,
        latest_version: u32,
        attempted_version: u32,
    },
    VersionOverflow {
        resource_id: String,
    },
    MissingResource {
        resource_id: String,
        version: u32,
        work_id: String,
        scene_id: String,
    },
    DigestMismatch {
        resource_id: String,
        version: u32,
        expected: String,
        actual: String,
    },
}

impl fmt::Display for AssetManifestError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnsupportedManifestVersion { found, expected } => write!(
                formatter,
                "unsupported asset manifest version {found}, expected {expected}"
            ),
            Self::EmptyResourceId => formatter.write_str("asset resource ID must not be empty"),
            Self::InvalidResourceVersion { resource_id } => {
                write!(formatter, "asset resource {resource_id} has version 0")
            }
            Self::InvalidContentHash {
                resource_id,
                version,
                hash,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} has an invalid SHA-256 digest {hash}"
            ),
            Self::InvalidDimensions {
                resource_id,
                version,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} has invalid dimensions"
            ),
            Self::MissingLicense {
                resource_id,
                version,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} has no license"
            ),
            Self::MissingSource {
                resource_id,
                version,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} has no source"
            ),
            Self::DuplicateResourceVersion {
                resource_id,
                version,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} is duplicated"
            ),
            Self::VersionMustIncrease {
                resource_id,
                latest_version,
                attempted_version,
            } => write!(
                formatter,
                "asset resource {resource_id} version {attempted_version} must be newer than {latest_version}"
            ),
            Self::VersionOverflow { resource_id } => {
                write!(
                    formatter,
                    "asset resource {resource_id} has no available version number"
                )
            }
            Self::MissingResource {
                resource_id,
                version,
                work_id,
                scene_id,
            } => write!(
                formatter,
                "missing asset resource {resource_id} version {version} in work {work_id}, scene {scene_id}"
            ),
            Self::DigestMismatch {
                resource_id,
                version,
                expected,
                actual,
            } => write!(
                formatter,
                "asset resource {resource_id} version {version} digest mismatch: expected {expected}, got {actual}"
            ),
        }
    }
}

impl std::error::Error for AssetManifestError {}

fn validate_record(record: &AssetRecord) -> Result<(), AssetManifestError> {
    if record.id.trim().is_empty() {
        return Err(AssetManifestError::EmptyResourceId);
    }
    if record.version == 0 {
        return Err(AssetManifestError::InvalidResourceVersion {
            resource_id: record.id.clone(),
        });
    }
    if record.content_hash.len() != 64
        || !record
            .content_hash
            .chars()
            .all(|character| character.is_ascii_hexdigit())
        || record
            .content_hash
            .chars()
            .any(|character| character.is_ascii_uppercase())
    {
        return Err(AssetManifestError::InvalidContentHash {
            resource_id: record.id.clone(),
            version: record.version,
            hash: record.content_hash.clone(),
        });
    }
    if !record.dimensions.is_valid() {
        return Err(AssetManifestError::InvalidDimensions {
            resource_id: record.id.clone(),
            version: record.version,
        });
    }
    if record.license.trim().is_empty() {
        return Err(AssetManifestError::MissingLicense {
            resource_id: record.id.clone(),
            version: record.version,
        });
    }
    if record.source.trim().is_empty() {
        return Err(AssetManifestError::MissingSource {
            resource_id: record.id.clone(),
            version: record.version,
        });
    }
    Ok(())
}

fn sha256_hex(content: &[u8]) -> String {
    let digest = Sha256::digest(content);
    let mut output = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write as _;
        write!(&mut output, "{byte:02x}").expect("writing to a String cannot fail");
    }
    output
}

#[cfg(test)]
mod tests {
    use super::*;

    const DIMS: AssetDimensions = AssetDimensions::new(2, 3, 4);

    fn record(id: &str, version: u32, content: &[u8]) -> AssetRecord {
        AssetRecord::from_content(id, version, content, DIMS, "CC0", "test://fixture")
    }

    #[test]
    fn validates_a_normal_manifest_and_exact_reference() {
        let mut manifest = AssetManifest::new();
        let model = manifest
            .register(record("forest.tree", 1, b"tree-v1"))
            .unwrap();
        manifest.validate().unwrap();
        let reference = AssetReference::new("work-alpha", "forest", model.clone());
        assert_eq!(
            manifest.validate_reference(&reference).unwrap().model_ref(),
            model
        );
        manifest.validate_content(&model, b"tree-v1").unwrap();
    }

    #[test]
    fn reports_missing_reference_with_work_and_scene_without_mutating_scene() {
        let manifest = AssetManifest::new();
        let missing = ModelRef {
            id: "missing.door".to_owned(),
            version: 4,
        };
        let scene = Scene3dSpec {
            fx3d: None,
            version: 1,
            mode: crate::SpatialMode::Scene3d,
            theme: crate::Theme::Wood,
            time: 30,
            stage: missing.clone(),
            actor: missing.clone(),
            marker: missing.clone(),
            wall: None,
            secondary: None,
            behaviors: None,
            entities: Vec::new(),
            rules: Vec::new(),
        };
        let before = scene.clone();
        let error = manifest
            .validate_scene("work-beta", "scene-entrance", &scene)
            .unwrap_err();
        assert_eq!(scene, before);
        assert!(matches!(error, AssetManifestError::MissingResource {
            ref resource_id, version: 4, ref work_id, ref scene_id,
        } if resource_id == "missing.door" && work_id == "work-beta" && scene_id == "scene-entrance"));
        assert!(error.to_string().contains("missing.door"));
        assert!(error.to_string().contains("work-beta"));
        assert!(error.to_string().contains("scene-entrance"));
    }

    #[test]
    fn keeps_old_reference_fixed_when_a_new_version_is_registered() {
        let mut manifest = AssetManifest::new();
        let old = manifest
            .register(record("forest.tree", 1, b"tree-v1"))
            .unwrap();
        let new = manifest
            .register_new_version("forest.tree", b"tree-v2", DIMS, "CC0", "test://fixture")
            .unwrap();
        assert_eq!(old.version, 1);
        assert_eq!(new.version, 2);
        assert_eq!(
            manifest.resource(&old).unwrap().content_hash,
            sha256_hex(b"tree-v1")
        );
        assert_eq!(
            manifest.resource(&new).unwrap().content_hash,
            sha256_hex(b"tree-v2")
        );
        assert_eq!(manifest.latest("forest.tree").unwrap().version, 2);
        assert!(matches!(
            manifest.register(record("forest.tree", 1, b"replacement")),
            Err(AssetManifestError::DuplicateResourceVersion { .. })
        ));
    }

    #[test]
    fn detects_damaged_content_digest() {
        let mut manifest = AssetManifest::new();
        let model = manifest.register(record("lamp", 1, b"good-bytes")).unwrap();
        let error = manifest
            .validate_content(&model, b"damaged-bytes")
            .unwrap_err();
        assert!(matches!(error, AssetManifestError::DigestMismatch { .. }));
        assert!(error.to_string().contains("digest mismatch"));
    }

    #[test]
    fn migrates_legacy_manifest_version_and_rejects_unknown_versions() {
        let mut legacy = AssetManifest {
            version: LEGACY_ASSET_MANIFEST_VERSION,
            resources: vec![record("legacy", 1, b"legacy-bytes")],
        };
        assert!(matches!(
            legacy.validate(),
            Err(AssetManifestError::UnsupportedManifestVersion { found: 0, .. })
        ));
        legacy = legacy.migrate().unwrap();
        assert_eq!(legacy.version, CURRENT_ASSET_MANIFEST_VERSION);
        legacy.version = CURRENT_ASSET_MANIFEST_VERSION + 1;
        assert!(matches!(
            legacy.migrate(),
            Err(AssetManifestError::UnsupportedManifestVersion { found: 2, .. })
        ));
    }
}
