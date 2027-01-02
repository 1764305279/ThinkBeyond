//! Decode once, before serde can collapse duplicate object members or coerce numbers.
use super::{Error, Result};
use icu_normalizer::ComposingNormalizer;
use serde::de::{self, DeserializeSeed, MapAccess, SeqAccess, Visitor};
use serde_json::{Map, Value};
use std::{cell::Cell, fmt};

#[derive(Clone, Copy)]
struct Node<'a> {
    depth: u8,
    error: &'a Cell<Option<&'static str>>,
}

impl Node<'_> {
    fn reject<E: de::Error>(self, code: &'static str) -> E {
        self.error.set(Some(code));
        E::custom(code)
    }

    fn child<E: de::Error>(self) -> std::result::Result<Self, E> {
        if self.depth >= 16 {
            return Err(self.reject("DEPTH_LIMIT"));
        }
        Ok(Self {
            depth: self.depth + 1,
            ..self
        })
    }

    fn text<E: de::Error>(self, s: &str) -> std::result::Result<(), E> {
        if !ComposingNormalizer::new_nfc().is_normalized(s) {
            return Err(self.reject("NOT_NFC"));
        }
        // Also cover indirect references (for example, a sprite supplied by
        // a string enum) before they reach scene or rule interpretation.
        if s.contains("://") || s.trim_start().starts_with("//") {
            return Err(self.reject("EXTERNAL_URL"));
        }
        Ok(())
    }
}

impl<'de> DeserializeSeed<'de> for Node<'_> {
    type Value = Value;

    fn deserialize<D: de::Deserializer<'de>>(self, d: D) -> std::result::Result<Value, D::Error> {
        d.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for Node<'_> {
    type Value = Value;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("a JSON value")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> std::result::Result<Value, A::Error> {
        let child = self.child()?;
        let mut result = Map::new();
        while let Some(key) = map.next_key::<String>()? {
            self.text(&key)?;
            if result.contains_key(&key) {
                return Err(self.reject("DUPLICATE_KEY"));
            }
            result.insert(key, map.next_value_seed(child)?);
        }
        Ok(Value::Object(result))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> std::result::Result<Value, A::Error> {
        let child = self.child()?;
        let mut result = Vec::new();
        while let Some(v) = seq.next_element_seed(child)? {
            result.push(v);
        }
        Ok(Value::Array(result))
    }

    fn visit_unit<E>(self) -> std::result::Result<Value, E> {
        Ok(Value::Null)
    }
    fn visit_bool<E>(self, v: bool) -> std::result::Result<Value, E> {
        Ok(v.into())
    }
    fn visit_str<E: de::Error>(self, s: &str) -> std::result::Result<Value, E> {
        self.text(s)?;
        Ok(s.into())
    }
    fn visit_i64<E>(self, v: i64) -> std::result::Result<Value, E> {
        Ok(v.into())
    }
    fn visit_u64<E>(self, v: u64) -> std::result::Result<Value, E> {
        Ok(v.into())
    }
    fn visit_f64<E: de::Error>(self, v: f64) -> std::result::Result<Value, E> {
        // serde_json represents the integer token -0 as negative floating zero.
        if v == 0.0 && v.is_sign_negative() {
            return Ok(0.into());
        }
        Err(self.reject("NON_INTEGER"))
    }
}

pub(super) fn decode(bytes: &[u8]) -> Result<Value> {
    if bytes.starts_with(b"\xef\xbb\xbf") {
        return Err(Error::new("BOM"));
    }
    let text = std::str::from_utf8(bytes).map_err(|_| Error::new("INVALID_UTF8"))?;
    // Reject fractional and exponent tokens even if they underflow to -0 or overflow f64.
    let mut quoted = false;
    let mut escape = false;
    for (i, &b) in bytes.iter().enumerate() {
        if escape {
            escape = false;
        } else if b == b'"' {
            quoted = !quoted;
        } else if quoted {
            escape = b == b'\\';
        } else if matches!(b, b'.' | b'e' | b'E') && i > 0 && bytes[i - 1].is_ascii_digit() {
            return Err(Error::new("NON_INTEGER"));
        }
    }
    let error = Cell::new(None);
    let mut decoder = serde_json::Deserializer::from_str(text);
    let value = Node {
        depth: 0,
        error: &error,
    }
    .deserialize(&mut decoder)
    .map_err(|_| Error::new(error.get().unwrap_or("INVALID_JSON")))?;
    decoder.end().map_err(|_| Error::new("INVALID_JSON"))?;
    Ok(value)
}

/// RFC 8785 uses UTF-16 code units for object order. The integer-only subset
/// needs no exponent notation. Reject lossy conversions instead of hashing a
/// different integer from the one used by the rules.
pub(super) fn canonical(value: &Value, out: &mut Vec<u8>) -> Result<()> {
    match value {
        Value::Array(values) => {
            out.push(b'[');
            for (i, v) in values.iter().enumerate() {
                if i != 0 {
                    out.push(b',');
                }
                canonical(v, out)?;
            }
            out.push(b']');
        }
        Value::Object(values) => {
            let mut entries: Vec<_> = values.iter().collect();
            entries.sort_unstable_by(|a, b| a.0.encode_utf16().cmp(b.0.encode_utf16()));
            out.push(b'{');
            for (i, (key, v)) in entries.into_iter().enumerate() {
                if i != 0 {
                    out.push(b',');
                }
                serde_json::to_writer(&mut *out, key).expect("writing a string to Vec");
                out.push(b':');
                canonical(v, out)?;
            }
            out.push(b'}');
        }
        Value::Number(n) => {
            let digits = n.to_string();
            if n.as_f64().unwrap().to_string() != digits {
                return Err(Error::new("INTEGER_RANGE"));
            }
            out.extend_from_slice(digits.as_bytes());
        }
        _ => serde_json::to_writer(out, value).expect("writing a scalar to Vec"),
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jcs_sorts_as_utf16_and_escapes_controls() {
        let v = decode(br#"{"\ue000":"\u000f","\ud800\udc00":[-0,"\n/"]}"#).unwrap();
        let mut buf = vec![];
        canonical(&v, &mut buf).unwrap();
        assert_eq!(
            String::from_utf8(buf).unwrap(),
            "{\"𐀀\":[0,\"\\n/\"],\"\u{e000}\":\"\\u000f\"}"
        );
    }

    #[test]
    fn rejects_before_conversion() {
        for (bytes, code) in [
            (br#"{"obj":{"a":1,"\u0061":2}}"#.as_slice(), "DUPLICATE_KEY"),
            (br#"{"x":-0.0}"#, "NON_INTEGER"),
            (b"1e9999", "NON_INTEGER"),
            (b"\xef\xbb\xbf{}", "BOM"),
            (b"\xff", "INVALID_UTF8"),
            (br#""a\u030a""#, "NOT_NFC"),
            (b"{}{}", "INVALID_JSON"),
        ] {
            assert_eq!(decode(bytes).unwrap_err().code, code);
        }
        for n in [16, 17] {
            let input = format!("{}0{}", "[".repeat(n), "]".repeat(n));
            assert_eq!(
                decode(input.as_bytes()).err().map(|e| e.code),
                (n == 17).then_some("DEPTH_LIMIT")
            );
        }
    }
}
