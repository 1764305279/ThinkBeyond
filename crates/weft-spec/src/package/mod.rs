//! Read-only ThinkBeyond package v1 protocol, independent of the legacy GameSpec.
mod archive;
mod json;
mod media;
mod rules;
#[cfg(test)]
mod tests;
mod types;

pub use archive::verify;
pub use rules::Expression;
pub use types::*;

use semver::Version;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{collections::BTreeSet, fmt, ops::Deref};

pub const MEDIA_TYPE: &str = "application/vnd.thinkbeyond.package+zip";
pub const EXTENSION: &str = "tbpkg";
pub const MAX_MANIFEST: usize = 64 * 1024;
pub const MAX_FILES: usize = 256;
pub const MAX_ASSET: usize = 8 * 1024 * 1024;
pub const MAX_CONTENT: usize = 32 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub struct Error {
    pub code: &'static str,
    pub field: Option<String>,
}

impl Error {
    pub const fn new(code: &'static str) -> Self {
        Self { code, field: None }
    }

    fn at(code: &'static str, field: &str) -> Self {
        Self {
            code,
            field: Some(field.to_owned()),
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.code)?;
        if let Some(field) = &self.field {
            write!(f, " field={field}")?;
        }
        Ok(())
    }
}

impl std::error::Error for Error {}
pub type Result<T> = std::result::Result<T, Error>;

pub fn sha256(bytes: &[u8]) -> String {
    use fmt::Write;
    let mut hex = String::with_capacity(64);
    for b in Sha256::digest(bytes) {
        write!(hex, "{b:02x}").unwrap();
    }
    hex
}

/// Validated metadata and its exact JCS identity. No mutable access or unchecked
/// Deserialize implementation: changes must go back through parse.
#[derive(Debug)]
pub struct Manifest {
    fields: Fields,
    canonical: Vec<u8>,
    hash: String,
}

impl Deref for Manifest {
    type Target = Fields;
    fn deref(&self) -> &Fields {
        &self.fields
    }
}

impl Manifest {
    pub fn parse(bytes: &[u8]) -> Result<Self> {
        if bytes.len() > MAX_MANIFEST {
            return Err(Error::new("MANIFEST_TOO_LARGE"));
        }
        let value = json::decode(bytes)?;
        let object = value.as_object().ok_or(Error::new("INVALID_MANIFEST"))?;
        if let Some(version) = object.get("formatVersion")
            && version.as_u64() != Some(1)
        {
            return Err(Error::new("FORMAT_UNSUPPORTED"));
        }
        if object
            .get("requires")
            .and_then(|r| r.get("abi"))
            .is_some_and(|abi| abi.as_u64() != Some(1))
        {
            return Err(Error::new("ABI_UNSUPPORTED"));
        }
        check_objects(&value)?;
        let fields: Fields = serde_json::from_value(value.clone()).map_err(|e| {
            let detail = e.to_string();
            Error::new(if detail.starts_with("unknown field") {
                "UNKNOWN_KEY"
            } else if detail.starts_with("missing field") {
                "MISSING_KEY"
            } else {
                "INVALID_MANIFEST"
            })
        })?;
        fields.validate()?;
        let mut canonical = Vec::with_capacity(bytes.len());
        json::canonical(&value, &mut canonical)?;
        let hash = sha256(&canonical);
        Ok(Self {
            fields,
            canonical,
            hash,
        })
    }

    pub fn manifest_hash(&self) -> &str {
        &self.hash
    }
    pub fn canonical_json(&self) -> &[u8] {
        &self.canonical
    }

    /// Check candidate values without replacing the published parameters or
    /// changing the manifest's identity. Includes all cross-field constraints.
    pub fn validate_values(
        &self,
        values: &std::collections::BTreeMap<String, Value>,
    ) -> Result<()> {
        self.params.validate_schema(values)?;
        self.validate_logic(values)
    }
}

// Serde also accepts positional arrays for named structs. The JSON wire format
// requires objects, including nested records and each element of record lists.
fn check_objects(value: &Value) -> Result<()> {
    for path in [
        "/requires",
        "/meta",
        "/meta/author",
        "/params",
        "/params/schema",
        "/logic",
        "/logic/scene",
        "/policy",
        "/origin",
    ] {
        if value
            .pointer(path)
            .is_some_and(|v| !v.is_object() && !(path == "/origin" && v.is_null()))
        {
            return Err(Error::new("INVALID_MANIFEST"));
        }
    }
    for path in ["/logic/rules", "/files", "/origin/credits"] {
        if let Some(list) = value.pointer(path).and_then(Value::as_array)
            && list.iter().any(|v| !v.is_object())
        {
            return Err(Error::new("INVALID_MANIFEST"));
        }
    }
    if let Some(editor) = value.pointer("/params/editor").and_then(Value::as_object)
        && editor.values().any(|v| !v.is_object())
    {
        return Err(Error::new("INVALID_MANIFEST"));
    }
    Ok(())
}

fn id(s: &str) -> bool {
    !s.is_empty()
        && s.bytes()
            .all(|b| b.is_ascii_graphic() && !b"/\\:<>@".contains(&b))
}

fn unique(items: &[String]) -> bool {
    items.iter().collect::<BTreeSet<_>>().len() == items.len()
}

fn range(s: &str) -> bool {
    let Some((min, max)) = s.strip_prefix(">=").and_then(|v| v.split_once(" <")) else {
        return false;
    };
    let (Ok(min), Ok(max)) = (Version::parse(min), Version::parse(max)) else {
        return false;
    };
    min.pre.is_empty()
        && min.build.is_empty()
        && max.pre.is_empty()
        && max.build.is_empty()
        && max.minor == 0
        && max.patch == 0
        && min < max
}

fn public_text(text: &str) -> bool {
    !text.contains(['<', '>'])
}

impl Fields {
    fn validate(&self) -> Result<()> {
        if self.format != "ThinkBeyond.Package" || self.format_version != 1 {
            return Err(Error::new("FORMAT_UNSUPPORTED"));
        }
        if !self.game_id.strip_prefix("g_").is_some_and(|s| {
            (1..=62).contains(&s.len())
                && s.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
        }) {
            return Err(Error::new("INVALID_GAME_ID"));
        }
        let r = &self.requires;
        if Version::parse(&self.package_version).is_err() || !range(&r.api) || !range(&r.engine) {
            return Err(Error::new("INVALID_VERSION"));
        }
        if !id(&r.simulation)
            || !r.features.iter().chain(&r.optional).all(|s| id(s))
            || !unique(&r.features)
            || !unique(&r.optional)
            || r.optional.iter().any(|s| r.features.contains(s))
        {
            return Err(Error::new("INVALID_REQUIREMENTS"));
        }
        let m = &self.meta;
        if !(1..=24).contains(&m.title.chars().count())
            || !(1..=160).contains(&m.intro.chars().count())
            || m.tags.len() > 8
            || !id(&m.author.id)
            || m.author.name.is_empty()
            || m.author.name.contains('@')
            || !id(&m.locale)
            || ![&m.title, &m.intro, &m.author.name, &m.guide]
                .into_iter()
                .chain(&m.tags)
                .chain(&m.aliases)
                .chain(&m.examples)
                .all(|s| public_text(s))
        {
            return Err(Error::new("INVALID_META"));
        }
        if let Some(o) = &self.origin {
            let mut seen = BTreeSet::new();
            if !(1..=32).contains(&o.credits.len())
                || o.credits[0].release_id != o.root_release_id
                || o.credits.last().unwrap().release_id != o.parent_release_id
                || o.credits.iter().any(|c| {
                    !id(&c.release_id)
                        || !id(&c.author_id)
                        || !public_text(&c.name)
                        || c.name.is_empty()
                        || c.name.contains('@')
                        || !seen.insert(&c.release_id)
                })
            {
                return Err(Error::new("INVALID_ORIGIN"));
            }
        }
        self.params.validate_schema(&self.params.values)?;
        if !unique(&self.policy.editable)
            || self
                .policy
                .editable
                .iter()
                .any(|k| !self.params.values.contains_key(k))
        {
            return Err(Error::new("INVALID_POLICY"));
        }
        self.validate_files()?;
        self.validate_logic(&self.params.values)
    }

    fn validate_files(&self) -> Result<()> {
        if self.files.len() > MAX_FILES {
            return Err(Error::new("FILE_LIMIT"));
        }
        let mut ids = BTreeSet::new();
        let mut paths = BTreeSet::new();
        let mut total = 0;
        for f in &self.files {
            if !id(&f.id) || !id(&f.rights) || !id(&f.purpose) {
                return Err(Error::new("INVALID_FILE"));
            }
            if !ids.insert(&f.id) || !paths.insert(&f.path) {
                return Err(Error::new("DUPLICATE_FILE"));
            }
            if !asset_path(&f.path)
                && !(f.path == "logic/game.wasm" && matches!(self.logic, Logic::Guest { .. }))
            {
                return Err(Error::new("INVALID_PATH"));
            }
            if f.sha256.len() != 64
                || !f
                    .sha256
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
            {
                return Err(Error::new("BAD_DIGEST"));
            }
            if f.bytes > MAX_ASSET as u64 || (f.path.ends_with(".glb") && f.bytes > 1024 * 1024) {
                return Err(Error::new("ASSET_TOO_LARGE"));
            }
            total += f.bytes;
            if total > MAX_CONTENT as u64 {
                return Err(Error::new("CONTENT_TOO_LARGE"));
            }
            media::check_declaration(f)?;
        }
        let cover = self
            .files
            .iter()
            .find(|f| f.id == self.meta.cover)
            .ok_or(Error::new("MISSING_ASSET"))?;
        if cover.purpose != "cover" || !cover.mime.starts_with("image/") {
            return Err(Error::new("INVALID_COVER"));
        }
        Ok(())
    }
}

impl Params {
    fn validate_schema(&self, values: &std::collections::BTreeMap<String, Value>) -> Result<()> {
        let schema = &self.schema;
        let props = &schema.properties;
        if schema.kind != "object"
            || schema.additional_properties
            || props.len() > 32
            || schema.required.len() != props.len()
            || !unique(&schema.required)
            || schema
                .required
                .iter()
                .any(|k| !id(k) || !props.contains_key(k))
        {
            return Err(Error::new("INVALID_SCHEMA"));
        }
        if values.len() != props.len() {
            return Err(Error::new("INVALID_VALUES"));
        }
        for (name, prop) in props {
            let value = values.get(name).ok_or(Error::at("INVALID_VALUES", name))?;
            let valid = match prop {
                Property::Integer { minimum, maximum } => {
                    if minimum > maximum {
                        return Err(Error::at("INVALID_SCHEMA", name));
                    }
                    value
                        .as_i64()
                        .is_some_and(|v| (i64::from(*minimum)..=i64::from(*maximum)).contains(&v))
                }
                Property::Boolean {} => value.is_boolean(),
                Property::String { choices, constant } => match (choices, constant) {
                    (Some(options), None) if !options.is_empty() && unique(options) => {
                        options.iter().any(|opt| value.as_str() == Some(opt))
                    }
                    (None, Some(s)) => value.as_str() == Some(s),
                    _ => return Err(Error::at("INVALID_SCHEMA", name)),
                },
            };
            if !valid {
                return Err(Error::at("PARAM_OUT_OF_RANGE", name));
            }
        }
        for (name, display) in &self.editor {
            if !props.contains_key(name)
                || display.step == Some(0)
                || (display.step.is_some() && !matches!(props[name], Property::Integer { .. }))
                || !public_text(&display.label)
                || display.unit.as_deref().is_some_and(|s| !public_text(s))
            {
                return Err(Error::new("INVALID_EDITOR"));
            }
        }
        Ok(())
    }
}

fn segment(name: &str) -> bool {
    !name.is_empty()
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'_' | b'-'))
        && !matches!(name, "con" | "prn" | "aux" | "nul")
        && !((name.starts_with("com") || name.starts_with("lpt"))
            && name.len() == 4
            && matches!(name.as_bytes()[3], b'1'..=b'9'))
}

fn asset_path(path: &str) -> bool {
    if path.len() > 120 || !path.starts_with("assets/") {
        return false;
    }
    let mut parts = path.rsplit('/');
    let Some((name, ext)) = parts.next().and_then(|s| s.split_once('.')) else {
        return false;
    };
    parts.all(segment)
        && segment(name)
        && !ext.is_empty()
        && ext
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
}
