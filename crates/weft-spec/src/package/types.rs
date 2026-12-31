//! Wire types. Only Manifest::parse creates a validated, hash-bound manifest.
use serde::{Deserialize, Deserializer};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Fields {
    pub format: String,
    pub format_version: u32,
    pub game_id: String,
    pub package_version: String,
    pub requires: Requires,
    pub meta: Meta,
    pub params: Params,
    pub logic: Logic,
    pub files: Vec<FileEntry>,
    pub policy: Policy,
    // The key is required even when its value is null.
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub origin: Option<Origin>,
    pub save_version: u32,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Requires {
    pub api: String,
    pub abi: u32,
    pub engine: String,
    pub simulation: String,
    pub features: Vec<String>,
    pub optional: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Meta {
    pub locale: String,
    pub title: String,
    pub author: Author,
    pub intro: String,
    pub cover: String,
    pub tags: Vec<String>,
    pub aliases: Vec<String>,
    pub examples: Vec<String>,
    pub guide: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Author {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Params {
    pub version: u32,
    pub schema: Schema,
    pub values: BTreeMap<String, Value>,
    pub constraints: Vec<Value>,
    pub editor: BTreeMap<String, Editor>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Schema {
    #[serde(rename = "type")]
    pub kind: String,
    pub additional_properties: bool,
    pub required: Vec<String>,
    pub properties: BTreeMap<String, Property>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
pub enum Property {
    Integer {
        minimum: i32,
        maximum: i32,
    },
    Boolean {},
    String {
        #[serde(rename = "enum", default, deserialize_with = "present")]
        choices: Option<Vec<String>>,
        #[serde(rename = "const", default, deserialize_with = "present")]
        constant: Option<String>,
    },
}

// Optional fields may be absent. Explicit null is never a substitute.
fn present<'de, T: Deserialize<'de>, D: Deserializer<'de>>(d: D) -> Result<Option<T>, D::Error> {
    T::deserialize(d).map(Some)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Editor {
    pub label: String,
    #[serde(default, deserialize_with = "present")]
    pub unit: Option<String>,
    #[serde(default, deserialize_with = "present")]
    pub step: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", deny_unknown_fields)]
pub enum Logic {
    #[serde(rename = "rules.v1")]
    Rules {
        input: Vec<String>,
        scene: Scene,
        initial: BTreeMap<String, Value>,
        rules: Vec<Rule>,
    },
    #[serde(rename = "guest.wasm.v1", rename_all = "camelCase")]
    Guest {
        module: String,
        input: Vec<String>,
        memory_pages: u32,
        fuel_per_tick: u32,
    },
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scene {
    pub space: [u32; 2],
    pub field: String,
    pub theme: Value,
    pub sprite: Value,
    pub speed: Value,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rule {
    pub on: String,
    #[serde(rename = "if", default, deserialize_with = "present")]
    pub condition: Option<Value>,
    #[serde(rename = "do")]
    pub actions: Vec<Value>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FileEntry {
    pub id: String,
    pub path: String,
    pub mime: String,
    pub bytes: u64,
    pub sha256: String,
    pub purpose: String,
    pub rights: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Policy {
    pub play: Play,
    pub remix: Remix,
    pub editable: Vec<String>,
    pub export: Export,
}

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Play {
    Public,
    Unlisted,
    Invite,
}
#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Remix {
    None,
    Params,
}
#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Export {
    None,
    Offline,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Origin {
    pub parent_release_id: String,
    pub root_release_id: String,
    pub credits: Vec<Credit>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Credit {
    pub release_id: String,
    pub author_id: String,
    pub name: String,
}
