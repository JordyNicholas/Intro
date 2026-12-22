use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, fs, io::Read, path::Path};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Asset {
	pub bun: String,
	pub exe: String,
	pub archive_sha256: String,
	pub archive_bytes: u64,
	pub binary_sha256: String,
	pub binary_bytes: u64,
}

#[derive(Deserialize)]
struct Manifest {
	version: String,
	targets: BTreeMap<String, Asset>,
}

pub(super) fn platform_asset() -> Result<(String, Asset), String> {
	let os = std::env::consts::OS;
	let arch = std::env::consts::ARCH;
	let triple = match (os, arch) {
		("linux", "x86_64") => "x86_64-unknown-linux-gnu",
		("linux", "aarch64") => "aarch64-unknown-linux-gnu",
		("macos", "x86_64") => "x86_64-apple-darwin",
		("macos", "aarch64") => "aarch64-apple-darwin",
		("windows", "x86_64") => "x86_64-pc-windows-msvc",
		_ => return Err(format!("Unsupported platform for lazy Bun download: {os}/{arch}")),
	};
	let mut manifest: Manifest = serde_json::from_str(include_str!("../bun-runtime.json"))
		.map_err(|_| "Invalid pinned Bun runtime manifest.".to_string())?;
	let asset = manifest.targets.remove(triple).ok_or_else(|| "Missing pinned Bun runtime asset.".to_string())?;
	Ok((manifest.version, asset))
}

pub(super) fn verify_file(path: &Path, bytes: u64, sha256: &str) -> Result<(), String> {
	let failure = || "Bun runtime integrity verification failed. Select Retry to download a clean runtime.".to_string();
	let metadata = fs::symlink_metadata(path).map_err(|_| failure())?;
	if !metadata.is_file() || metadata.len() != bytes || sha256.len() != 64 {
		return Err(failure());
	}
	let mut file = fs::File::open(path).map_err(|_| failure())?;
	let mut hash = Sha256::new();
	let mut buf = [0u8; 64 * 1024];
	let mut total = 0u64;
	loop {
		let read = file.read(&mut buf).map_err(|_| failure())?;
		if read == 0 { break; }
		total += read as u64;
		if total > bytes { return Err(failure()); }
		hash.update(&buf[..read]);
	}
	if total != bytes || format!("{:x}", hash.finalize()) != sha256 {
		return Err(failure());
	}
	Ok(())
}

pub(super) fn verified_cache(path: &Path, asset: &Asset) -> Result<bool, String> {
	match fs::symlink_metadata(path) {
		Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
		Err(_) => return Err("Could not inspect Bun runtime cache.".into()),
		Ok(_) => {}
	}
	if let Err(error) = verify_file(path, asset.binary_bytes, &asset.binary_sha256) {
		// Remove only this application-owned cache entry, never its target.
		fs::remove_file(path).map_err(|_| "Bun cache is invalid and could not be removed. Clear the runtime cache before retrying.".to_string())?;
		return Err(error);
	}
	Ok(true)
}

#[cfg(test)]
mod tests {
	use super::*;
	const FIXTURE_HASH: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

	#[test]
	fn valid_bytes_pass_and_same_size_or_truncated_corruption_fails() {
		let work = tempfile::tempdir().unwrap();
		let file = work.path().join("runtime");
		fs::write(&file, b"abc").unwrap();
		assert!(verify_file(&file, 3, FIXTURE_HASH).is_ok());
		fs::write(&file, b"abd").unwrap();
		assert!(verify_file(&file, 3, FIXTURE_HASH).is_err());
		fs::write(&file, b"ab").unwrap();
		assert!(verify_file(&file, 3, FIXTURE_HASH).is_err());
	}

	#[test]
	fn corrupt_cache_is_removed_and_this_attempt_fails() {
		let work = tempfile::tempdir().unwrap();
		let file = work.path().join("runtime");
		let (_, mut asset) = platform_asset().unwrap();
		asset.binary_bytes = 3;
		asset.binary_sha256 = FIXTURE_HASH.to_string();
		assert_eq!(verified_cache(&file, &asset), Ok(false));
		fs::write(&file, b"abc").unwrap();
		assert_eq!(verified_cache(&file, &asset), Ok(true));
		fs::write(&file, b"abd").unwrap();
		assert!(verified_cache(&file, &asset).is_err());
		assert!(!file.exists());
		assert_eq!(verified_cache(&file, &asset), Ok(false));
	}

	#[cfg(unix)]
	#[test]
	fn symlink_cache_is_rejected_without_removing_target() {
		let work = tempfile::tempdir().unwrap();
		let target = work.path().join("target");
		let cache = work.path().join("cache");
		fs::write(&target, b"abc").unwrap();
		std::os::unix::fs::symlink(&target, &cache).unwrap();
		let (_, mut asset) = platform_asset().unwrap();
		asset.binary_bytes = 3;
		asset.binary_sha256 = FIXTURE_HASH.to_string();
		assert!(verified_cache(&cache, &asset).is_err());
		assert_eq!(fs::read(&target).unwrap(), b"abc");
		assert!(fs::symlink_metadata(cache).is_err());
	}

	#[test]
	fn manifest_all_targets_are_pinned() {
		let manifest: Manifest = serde_json::from_str(include_str!("../bun-runtime.json")).unwrap();
		assert_eq!(manifest.version, "1.2.23");
		assert_eq!(manifest.targets.len(), 5);
		for asset in manifest.targets.values() {
			assert!(asset.archive_bytes > 0 && asset.binary_bytes > 0);
			assert_eq!(asset.archive_sha256.len(), 64);
			assert_eq!(asset.binary_sha256.len(), 64);
		}
		assert!(platform_asset().is_ok());
	}
}
