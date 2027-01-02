//! Fixed-width, single-disk STORE profile. Reuse the encoder for header
//! comparisons so offsets, flags, modes and all reserved fields are checked.
use super::{
    Error, FileEntry, Logic, MAX_ASSET, MAX_CONTENT, MAX_FILES, MAX_MANIFEST, Manifest, Result,
    asset_path, media::Budget, sha256,
};
use std::io::{self, Read, Seek, SeekFrom, Write};

const MANIFEST: &str = "manifest.json";
const LOCAL: usize = 30;
const CENTRAL: usize = 46;
const END: usize = 22;
const MAX_PATH: usize = 120;
const MAX_ARCHIVE: usize =
    MAX_CONTENT + MAX_MANIFEST + (MAX_FILES + 1) * (LOCAL + CENTRAL + 2 * MAX_PATH) + END;
const INVALID: Error = Error::new("INVALID_ZIP");

impl From<io::Error> for Error {
    fn from(_: io::Error) -> Self {
        Self::new("IO_ERROR")
    }
}

struct Entry {
    name: String,
    offset: u32,
    size: u32,
    crc: u32,
}

fn get16(input: &[u8], at: usize) -> u16 {
    u16::from_le_bytes(input[at..at + 2].try_into().unwrap())
}

fn get32(input: &[u8], at: usize) -> u32 {
    u32::from_le_bytes(input[at..at + 4].try_into().unwrap())
}

impl Entry {
    fn local(&self) -> [u8; LOCAL] {
        let mut b = [0; LOCAL];
        b[..4].copy_from_slice(b"PK\x03\x04");
        b[4] = 20; // ZIP 2.0, no flags or extra fields, STORE
        b[12] = 33; // DOS date 1980-01-01, midnight
        b[14..18].copy_from_slice(&self.crc.to_le_bytes());
        b[18..22].copy_from_slice(&self.size.to_le_bytes());
        b[22..26].copy_from_slice(&self.size.to_le_bytes());
        b[26..28].copy_from_slice(&(self.name.len() as u16).to_le_bytes());
        b
    }

    fn central(&self) -> [u8; CENTRAL] {
        let mut b = [0; CENTRAL];
        b[..4].copy_from_slice(b"PK\x01\x02");
        b[4..6].copy_from_slice(&[20, 3]); // Unix creator
        b[6..32].copy_from_slice(&self.local()[4..]);
        b[38..42].copy_from_slice(&(0o100644u32 << 16).to_le_bytes());
        b[42..46].copy_from_slice(&self.offset.to_le_bytes());
        b
    }

    fn body_offset(&self) -> u32 {
        self.offset + LOCAL as u32 + self.name.len() as u32
    }

    fn read(&self, source: &mut (impl Read + Seek)) -> Result<Vec<u8>> {
        source.seek(SeekFrom::Start(self.offset.into()))?;
        let mut header = [0; LOCAL];
        let mut name = [0; MAX_PATH];
        let name = &mut name[..self.name.len()];
        source.read_exact(&mut header).map_err(|_| INVALID)?;
        source.read_exact(name).map_err(|_| INVALID)?;
        if header != self.local() || name != self.name.as_bytes() {
            return Err(INVALID);
        }
        // The directory and manifest have bounded this length before allocation.
        let mut bytes = vec![0; self.size as usize];
        source.read_exact(&mut bytes).map_err(|_| INVALID)?;
        if crc32fast::hash(&bytes) != self.crc {
            return Err(Error::new("BAD_DIGEST"));
        }
        Ok(bytes)
    }
}

fn trailer(count: usize, size: u32, offset: u32) -> [u8; END] {
    let mut b = [0; END];
    b[..4].copy_from_slice(b"PK\x05\x06");
    b[8..10].copy_from_slice(&(count as u16).to_le_bytes());
    b[10..12].copy_from_slice(&(count as u16).to_le_bytes());
    b[12..16].copy_from_slice(&size.to_le_bytes());
    b[16..20].copy_from_slice(&offset.to_le_bytes());
    b
}

fn directory(source: &mut (impl Read + Seek)) -> Result<Vec<Entry>> {
    let length = source.seek(SeekFrom::End(0))?;
    if !(END as u64..=MAX_ARCHIVE as u64).contains(&length) {
        return Err(INVALID);
    }
    source.seek(SeekFrom::End(-(END as i64)))?;
    let mut end = [0; END];
    source.read_exact(&mut end).map_err(|_| INVALID)?;
    let count = get16(&end, 10) as usize;
    let size = get32(&end, 12);
    let start = get32(&end, 16);
    if end != trailer(count, size, start)
        || !(1..=MAX_FILES + 1).contains(&count)
        || u64::from(start) + u64::from(size) + END as u64 != length
    {
        return Err(INVALID);
    }
    source.seek(SeekFrom::Start(start.into()))?;
    let mut entries = Vec::<Entry>::with_capacity(count);
    let mut offset = 0;
    let mut total = 0;
    for _ in 0..count {
        let mut h = [0; CENTRAL];
        source.read_exact(&mut h).map_err(|_| INVALID)?;
        let n = get16(&h, 28) as usize;
        if !(1..=MAX_PATH).contains(&n) {
            return Err(INVALID);
        }
        let mut buf = [0; MAX_PATH];
        source.read_exact(&mut buf[..n]).map_err(|_| INVALID)?;
        let name = std::str::from_utf8(&buf[..n]).map_err(|_| INVALID)?;
        if name != MANIFEST && !asset_path(name) {
            return Err(Error::new("INVALID_PATH"));
        }
        if entries
            .last()
            .is_some_and(|prev| prev.name.as_str() >= name)
        {
            return Err(INVALID);
        }
        let entry = Entry {
            name: name.to_owned(),
            offset,
            size: get32(&h, 24),
            crc: get32(&h, 16),
        };
        if h != entry.central() {
            return Err(INVALID);
        }
        if name == MANIFEST {
            if entry.size as usize > MAX_MANIFEST {
                return Err(Error::new("MANIFEST_TOO_LARGE"));
            }
        } else {
            if entry.size as usize > MAX_ASSET {
                return Err(Error::new("ASSET_TOO_LARGE"));
            }
            total += entry.size as usize;
            if total > MAX_CONTENT {
                return Err(Error::new("CONTENT_TOO_LARGE"));
            }
        }
        // Offsets are derived from contiguous local records, never taken on trust.
        offset = entry.body_offset() + entry.size;
        if offset > start {
            return Err(INVALID);
        }
        entries.push(entry);
    }
    if offset != start || source.stream_position()? != length - END as u64 {
        return Err(INVALID);
    }
    Ok(entries)
}

/// Verify a data-v1 archive without extracting any paths or allocating the ZIP.
pub fn verify(mut source: impl Read + Seek) -> Result<Manifest> {
    let mut entries = directory(&mut source)?;
    // All permitted asset paths sort before manifest.json.
    let manifest_entry = entries
        .pop()
        .filter(|e| e.name == MANIFEST)
        .ok_or(Error::new("MISSING_MANIFEST"))?;
    let manifest = Manifest::parse(&manifest_entry.read(&mut source)?)?;
    let files = manifest.sorted_files()?;
    if entries.len() > files.len() {
        return Err(Error::new("EXTRA_ASSET"));
    }
    if entries.len() < files.len() {
        return Err(Error::new("MISSING_ASSET"));
    }
    let mut budget = Budget::default();
    for (entry, file) in entries.iter().zip(files) {
        if entry.name != file.path {
            return Err(Error::new("MISSING_ASSET"));
        }
        if u64::from(entry.size) != file.bytes {
            return Err(Error::new("SIZE_MISMATCH"));
        }
        validate(file, &entry.read(&mut source)?, &mut budget)?;
    }
    Ok(manifest)
}

fn validate(file: &FileEntry, data: &[u8], budget: &mut Budget) -> Result<()> {
    if sha256(data) != file.sha256 {
        return Err(Error::new("BAD_DIGEST"));
    }
    budget.decode(file, data)
}

fn read_asset(file: &FileEntry, mut src: impl Read + Seek, budget: &mut Budget) -> Result<Vec<u8>> {
    if src.seek(SeekFrom::End(0))? != file.bytes {
        return Err(Error::new("SIZE_MISMATCH"));
    }
    src.rewind()?;
    let mut data = vec![0; file.bytes as usize];
    src.read_exact(&mut data)
        .map_err(|_| Error::new("SIZE_MISMATCH"))?;
    if src.read(&mut [0])? != 0 {
        return Err(Error::new("SIZE_MISMATCH"));
    }
    validate(file, &data, budget)?;
    Ok(data)
}

impl Manifest {
    fn sorted_files(&self) -> Result<Vec<&FileEntry>> {
        if matches!(self.logic, Logic::Guest { .. }) {
            return Err(Error::new("MODULE_RESTRICTED"));
        }
        let mut files: Vec<_> = self.files.iter().collect();
        files.sort_unstable_by_key(|f| &f.path);
        Ok(files)
    }

    /// The network representation supplies only digest-addressed read-only objects.
    pub fn verify_objects<R: Read + Seek>(
        &self,
        mut open: impl FnMut(&str) -> Result<R>,
    ) -> Result<()> {
        let mut budget = Budget::default();
        for file in self.sorted_files()? {
            read_asset(file, open(&file.sha256)?, &mut budget)?;
        }
        Ok(())
    }

    /// Build the canonical ZIP from an explicit source for each declared file.
    /// Discard the output on error. No path is resolved against the host here.
    pub fn pack<R: Read + Seek>(
        &self,
        mut out: impl Write,
        mut open: impl FnMut(&FileEntry) -> Result<R>,
    ) -> Result<()> {
        let mut budget = Budget::default();
        let mut directory = Vec::new();
        let mut offset = 0;
        let mut emit = |path: &str, data: &[u8]| -> Result<()> {
            let entry = Entry {
                name: path.to_owned(),
                offset,
                size: data.len() as u32,
                crc: crc32fast::hash(data),
            };
            out.write_all(&entry.local())?;
            out.write_all(path.as_bytes())?;
            out.write_all(data)?;
            directory.extend_from_slice(&entry.central());
            directory.extend_from_slice(path.as_bytes());
            offset = entry.body_offset() + entry.size;
            Ok(())
        };
        for file in self.sorted_files()? {
            let data = read_asset(file, open(file)?, &mut budget)?;
            emit(&file.path, &data)?;
        }
        emit(MANIFEST, self.canonical_json())?;
        out.write_all(&directory)?;
        out.write_all(&trailer(
            self.files.len() + 1,
            directory.len() as u32,
            offset,
        ))?;
        out.flush()?;
        Ok(())
    }
}
