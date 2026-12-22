use keyring::Entry;
use std::fs;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_shell::ShellExt;

mod keychain_slot;
mod runtime_command;
mod runtime_download;

const STUDIO_HOST: &str = "127.0.0.1";
const STUDIO_PORT: u16 = 4317;
const PACKAGED_STUDIO_RESOURCE_DIR: &str = "resources/studio";
const BUN_SIDECAR: &str = "binaries/intro-bun";
const BUN_VERSION: &str = "1.2.23";
static STUDIO_START_LOCK: Mutex<()> = Mutex::new(());

fn require_native_keychain(entry: Entry) -> Result<Entry, String> {
	// keyring falls back to an in-memory mock when no platform backend
	// is configured. It must never acknowledge an OS-persistent write.
	if entry.get_credential().is::<keyring::mock::MockCredential>() {
		return Err("OS keychain unavailable in this build.".into());
	}
	Ok(entry)
}

fn intro_keychain_entry(service: &str, account: &str) -> Result<Entry, String> {
	keychain_slot::with_intro_slot(service, account, |service, account| {
		let entry = Entry::new(service, account).map_err(|e| e.to_string())?;
		require_native_keychain(entry)
	})
}

#[tauri::command]
fn keychain_get(service: String, account: String) -> Result<Option<String>, String> {
	let entry = intro_keychain_entry(&service, &account)?;
	match entry.get_password() {
		Ok(secret) => Ok(Some(secret)),
		Err(keyring::Error::NoEntry) => Ok(None),
		Err(e) => Err(e.to_string())
	}
}

#[tauri::command]
fn keychain_set(service: String, account: String, secret: String) -> Result<(), String> {
	let entry = intro_keychain_entry(&service, &account)?;
	entry.set_password(&secret).map_err(|e| e.to_string())
}

#[tauri::command]
fn keychain_delete(service: String, account: String) -> Result<(), String> {
	let entry = intro_keychain_entry(&service, &account)?;
	match entry.delete_credential() {
		Ok(()) => Ok(()),
		Err(keyring::Error::NoEntry) => Ok(()),
		Err(e) => Err(e.to_string())
	}
}

#[cfg(test)]
mod keychain_commands_tests {
	use super::{keychain_delete, keychain_get, keychain_set, keychain_slot, require_native_keychain, Entry};

	#[test]
	fn commands_reject_non_intro_slots_without_opening_a_credential_entry() {
		for (service, account) in [
			("another-app", keychain_slot::DEFAULT_ACCOUNT),
			(keychain_slot::DEFAULT_SERVICE, "another-account"),
		] {
			let expected = keychain_slot::SLOT_ERROR;
			assert_eq!(
				keychain_get(service.into(), account.into()).unwrap_err(),
				expected
			);
			assert_eq!(
				keychain_set(service.into(), account.into(), "fixture-not-a-secret".into()).unwrap_err(),
				expected
			);
			assert_eq!(
				keychain_delete(service.into(), account.into()).unwrap_err(),
				expected
			);
		}
	}

	// Construct only a credential descriptor; this test never reads or writes a store.
	#[cfg(any(target_os = "linux", target_os = "windows", target_os = "macos"))]
	#[test]
	fn supported_desktop_targets_use_the_platform_credential_backend() {
		let entry = super::intro_keychain_entry(
			keychain_slot::DEFAULT_SERVICE,
			keychain_slot::DEFAULT_ACCOUNT,
		).expect("native credential descriptor");
		#[cfg(target_os = "linux")]
		assert!(entry.get_credential().is::<keyring::secret_service::SsCredential>());
		#[cfg(target_os = "windows")]
		assert!(entry.get_credential().is::<keyring::windows::WinCredential>());
		#[cfg(target_os = "macos")]
		assert!(entry.get_credential().is::<keyring::macos::MacCredential>());
	}

	#[test]
	fn mock_credential_cannot_acknowledge_native_persistence() {
		let mock = Entry::new_with_credential(Box::new(keyring::mock::MockCredential::default()));
		assert_eq!(
			require_native_keychain(mock).unwrap_err(),
			"OS keychain unavailable in this build."
		);
	}
}

fn studio_reachable() -> bool {
	TcpStream::connect((STUDIO_HOST, STUDIO_PORT)).is_ok()
}

fn looks_like_repo(dir: &Path) -> bool {
	dir.join("package.json").is_file() && dir.join("src-tauri").is_dir()
}

fn find_repo_root() -> Option<PathBuf> {
	if let Ok(explicit) = std::env::var("INTRO_REPO_ROOT") {
		let path = PathBuf::from(explicit);
		if looks_like_repo(&path) {
			return Some(path);
		}
	}

	let mut candidates: Vec<PathBuf> = Vec::new();
	if let Ok(cwd) = std::env::current_dir() {
		candidates.push(cwd);
	}
	if let Ok(exe) = std::env::current_exe() {
		if let Some(parent) = exe.parent() {
			candidates.push(parent.to_path_buf());
			candidates.push(parent.join(".."));
			candidates.push(parent.join("../.."));
		}
	}

	for start in candidates {
		let mut dir = start;
		for _ in 0..8 {
			if looks_like_repo(&dir) {
				return dir.canonicalize().ok().or(Some(dir));
			}
			if !dir.pop() {
				break;
			}
		}
	}
	None
}

fn packaged_studio_dir(app: &AppHandle) -> Option<PathBuf> {
	// Tauri preserves the configured relative path when bundle.resources is a list.
	let dir = app.path().resource_dir().ok()?.join(PACKAGED_STUDIO_RESOURCE_DIR);
	if dir.join("index.js").is_file() {
		Some(dir)
	} else {
		None
	}
}

fn bun_platform_asset() -> Result<(&'static str, &'static str), String> {
	let arch = std::env::consts::ARCH;
	let os = std::env::consts::OS;
	match (os, arch) {
		("linux", "x86_64") => Ok(("linux-x64", "bun")),
		("linux", "aarch64") => Ok(("linux-aarch64", "bun")),
		("macos", "x86_64") => Ok(("darwin-x64", "bun")),
		("macos", "aarch64") => Ok(("darwin-aarch64", "bun")),
		("windows", "x86_64") => Ok(("windows-x64", "bun.exe")),
		_ => Err(format!("Unsupported platform for lazy Bun download: {os}/{arch}"))
	}
}

fn cached_bun_path(app: &AppHandle) -> Result<PathBuf, String> {
	let (_, bin_name) = bun_platform_asset()?;
	let dir = app
		.path()
		.app_data_dir()
		.map_err(|e| format!("app_data_dir: {e}"))?
		.join("runtime")
		.join("bun");
	Ok(dir.join(bin_name))
}

fn download_bun_to_cache(app: &AppHandle) -> Result<PathBuf, String> {
	let dest = cached_bun_path(app)?;
	if dest.is_file() {
		return Ok(dest);
	}

	let (platform, bin_name) = bun_platform_asset()?;
	let parent = dest
		.parent()
		.ok_or_else(|| "Invalid cache path".to_string())?;
	fs::create_dir_all(parent).map_err(|e| format!("mkdir cache: {e}"))?;

	let url = format!(
		"https://github.com/oven-sh/bun/releases/download/bun-v{BUN_VERSION}/bun-{platform}.zip"
	);
	let zip_path = parent.join("bun-download.zip");
	let extract_dir = parent.join("extract");

	let _ = app.emit(
		"studio-progress",
		format!("Downloading Bun {BUN_VERSION} runtime…")
	);

	runtime_download::download_runtime_archive(&url, &zip_path)?;

	let _ = app.emit("studio-progress", "Extracting Bun runtime…");

	let _ = fs::remove_dir_all(&extract_dir);
	fs::create_dir_all(&extract_dir).map_err(|e| format!("mkdir extract: {e}"))?;

	let unzip_status = runtime_command::runtime_command("unzip")
		.args(["-o", "-q"])
		.arg(&zip_path)
		.arg("-d")
		.arg(&extract_dir)
		.status();

	let unzip_ok = match unzip_status {
		Ok(status) if status.success() => true,
		_ => {
			// Windows / some Linux images: try `tar -xf` on zip (bsdtar).
			runtime_command::runtime_command("tar")
				.args(["-xf"])
				.arg(&zip_path)
				.arg("-C")
				.arg(&extract_dir)
				.status()
				.map(|s| s.success())
				.unwrap_or(false)
		}
	};
	if !unzip_ok {
		return Err("Failed to extract Bun zip (need unzip or tar)".into());
	}

	let candidates = [
		extract_dir.join(format!("bun-{platform}")).join(bin_name),
		extract_dir.join(bin_name)
	];
	let source = candidates
		.iter()
		.find(|p| p.is_file())
		.ok_or_else(|| "Bun binary missing from archive".to_string())?;

	fs::copy(source, &dest).map_err(|e| format!("copy bun: {e}"))?;
	#[cfg(unix)]
	{
		use std::os::unix::fs::PermissionsExt;
		let mut perms = fs::metadata(&dest)
			.map_err(|e| format!("stat bun: {e}"))?
			.permissions();
		perms.set_mode(0o755);
		fs::set_permissions(&dest, perms).map_err(|e| format!("chmod bun: {e}"))?;
	}

	let _ = fs::remove_file(&zip_path);
	let _ = fs::remove_dir_all(&extract_dir);
	let _ = app.emit("studio-progress", "Bun ready — starting studio…");
	Ok(dest)
}

// The bundled resources can be read-only. Retain an existing legacy mirror
// until it can be migrated deliberately; never copy a live SQLite file.
fn packaged_database_url(studio_dir: &Path, app_local_data: Option<&Path>) -> Option<String> {
	let legacy = studio_dir.join("data").join("intro.db");
	let local = app_local_data.map(|dir| dir.join("data").join("intro.db"));
	let selected = match local {
		Some(local) if local.is_file() => local,
		_ if legacy.is_file() => legacy,
		Some(local) => local,
		None => return None,
	};
	Url::from_file_path(selected).ok().map(|url| url.to_string())
}

fn apply_studio_env_shell(
	mut cmd: tauri_plugin_shell::process::Command,
	db_url: &str,
) -> tauri_plugin_shell::process::Command {
	cmd = cmd
		.env("HOST", STUDIO_HOST)
		.env("PORT", STUDIO_PORT.to_string())
		.env("ORIGIN", format!("http://{STUDIO_HOST}:{STUDIO_PORT}"))
		.env("INTRO_DESKTOP", "1")
		.env("INTRO_DATABASE_URL", db_url);
	cmd
}

fn spawn_std_bun(bun_bin: &Path, studio_dir: &Path, db_url: &str) -> Result<(), String> {
	runtime_command::runtime_command(bun_bin)
		.arg("index.js")
		.current_dir(studio_dir)
		.env("HOST", STUDIO_HOST)
		.env("PORT", STUDIO_PORT.to_string())
		.env("ORIGIN", format!("http://{STUDIO_HOST}:{STUDIO_PORT}"))
		.env("INTRO_DESKTOP", "1")
		.env("INTRO_DATABASE_URL", db_url)
		.spawn()
		.map(|_| ())
		.map_err(|e| format!("Failed to spawn {}: {e}", bun_bin.display()))
}

fn spawn_with_runner(
	app: &AppHandle,
	runner: &str,
	studio_dir: &Path,
	db_url: &str,
) -> Result<(), String> {
	let cmd = app.shell().command(runner).args(["index.js"]).current_dir(studio_dir);
	apply_studio_env_shell(cmd, db_url)
		.spawn()
		.map(|_| ())
		.map_err(|e| format!("Failed to spawn {runner}: {e}"))
}

fn spawn_with_sidecar(app: &AppHandle, studio_dir: &Path, db_url: &str) -> Result<(), String> {
	let cmd = app
		.shell()
		.sidecar(BUN_SIDECAR)
		.map_err(|e| format!("Sidecar {BUN_SIDECAR} unavailable: {e}"))?
		.args(["index.js"])
		.current_dir(studio_dir);
	apply_studio_env_shell(cmd, db_url)
		.spawn()
		.map(|_| ())
		.map_err(|e| format!("Failed to spawn vendored Bun sidecar: {e}"))
}

fn spawn_packaged_studio(app: &AppHandle, studio_dir: &Path) -> Result<String, String> {
	let data_dir = app.path().app_local_data_dir().ok();
	let db_url = packaged_database_url(studio_dir, data_dir.as_deref()).unwrap_or_default();
	// 1) Bundled sidecar (optional offline installers)
	if spawn_with_sidecar(app, studio_dir, &db_url).is_ok() {
		return Ok("started-packaged-sidecar".into());
	}
	// 2) App-data cache (lazy download)
	if let Ok(cached) = cached_bun_path(app) {
		if cached.is_file() && spawn_std_bun(&cached, studio_dir, &db_url).is_ok() {
			return Ok("started-packaged-cached".into());
		}
	}
	let runtime_error = match download_bun_to_cache(app) {
		Ok(cached) => match spawn_std_bun(&cached, studio_dir, &db_url) {
			Ok(()) => return Ok("started-packaged-downloaded".into()),
			Err(error) => error,
		},
		Err(error) => error,
	};
	// 3) System Bun / Node
	if spawn_with_runner(app, "bun", studio_dir, &db_url).is_ok() {
		return Ok("started-packaged-bun".into());
	}
	spawn_with_runner(app, "node", studio_dir, &db_url)
		.map(|_| "started-packaged-node".into())
		.map_err(|_| runtime_error)
}

fn spawn_repo_studio(app: &AppHandle, root: &Path) -> Result<String, String> {
	app.shell()
		.command("bun")
		.args(["run", "studio:serve"])
		.current_dir(root)
		.env("INTRO_DESKTOP", "1")
		.env("INTRO_DATABASE_URL", "file:./data/intro.db")
		.spawn()
		.map_err(|e| format!("Failed to spawn studio sidecar (is bun on PATH?): {e}"))?;
	Ok("started-repo".into())
}

fn wait_until_ready() -> bool {
	for _ in 0..50 {
		std::thread::sleep(Duration::from_millis(400));
		if studio_reachable() {
			return true;
		}
	}
	false
}

// Both the Tauri setup hook and the splash window can ask for Studio.
// One request owns download, launch and readiness; the next rechecks readiness.
fn start_studio_if_needed(
	lock: &Mutex<()>,
	reachable: impl FnOnce() -> bool,
	start: impl FnOnce() -> Result<String, String>,
) -> Result<String, String> {
	let _guard = lock.lock().map_err(|_| "Studio startup lock failed.".to_string())?;
	if reachable() {
		return Ok("ready".into());
	}
	start()
}

/// Probe :4317; if down, prefer packaged studio + Bun (sidecar → cache → PATH).
#[tauri::command]
async fn ensure_studio(app: AppHandle) -> Result<String, String> {
	tauri::async_runtime::spawn_blocking(move || {
		start_studio_if_needed(&STUDIO_START_LOCK, studio_reachable, || launch_studio(&app))
	})
	.await
	.map_err(|error| format!("Studio startup task failed: {error}"))?
}

fn launch_studio(app: &AppHandle) -> Result<String, String> {
	let status = if let Some(studio) = packaged_studio_dir(app) {
		spawn_packaged_studio(app, &studio)?
	} else if let Some(root) = find_repo_root() {
		spawn_repo_studio(app, &root)?
	} else {
		return Err(
			"Studio is not running on :4317. No packaged resources/studio and no repo checkout \
(set INTRO_REPO_ROOT). Run `bun run tauri:build` or `bun run desktop:dev`."
				.into()
		);
	};

	// Downloads can take longer than a cold spawn — wait a bit more when needed.
	if wait_until_ready() {
		return Ok(status);
	}
	for _ in 0..40 {
		std::thread::sleep(Duration::from_millis(500));
		if studio_reachable() {
			return Ok(status);
		}
	}

	Err(format!(
		"Started studio ({status}) but :4317 never became reachable."
	))
}

#[cfg(test)]
mod studio_start_tests {
	use super::{start_studio_if_needed, Mutex};
	use std::sync::{
		atomic::{AtomicBool, AtomicUsize, Ordering},
		Barrier,
	};

	#[test]
	fn concurrent_start_requests_share_one_launch() {
		let lock = Mutex::new(());
		let barrier = Barrier::new(2);
		let ready = AtomicBool::new(false);
		let starts = AtomicUsize::new(0);
		let request = || {
			barrier.wait();
			start_studio_if_needed(&lock, || ready.load(Ordering::Relaxed), || {
				starts.fetch_add(1, Ordering::Relaxed);
				ready.store(true, Ordering::Relaxed);
				Ok("started".into())
			}).unwrap()
		};
		std::thread::scope(|scope| {
			let first = scope.spawn(request);
			let second = scope.spawn(request);
			let mut results = [first.join().unwrap(), second.join().unwrap()];
			results.sort();
			assert_eq!(results, ["ready", "started"]);
		});
		assert_eq!(starts.load(Ordering::Relaxed), 1);
	}

	#[test]
	fn a_failed_launch_does_not_block_a_retry() {
		let lock = Mutex::new(());
		let failure = start_studio_if_needed(&lock, || false, || Err("test failure".into()));
		assert_eq!(failure, Err("test failure".into()));
		let retry = start_studio_if_needed(&lock, || false, || Ok("started".into()));
		assert_eq!(retry.as_deref(), Ok("started"));
	}
}

#[cfg(test)]
mod packaged_studio_tests {
	use super::{fs, packaged_database_url, PACKAGED_STUDIO_RESOURCE_DIR, Url};

	#[test]
	fn packaged_mirror_prefers_app_data_without_losing_an_existing_legacy_mirror() {
		let unique = std::time::SystemTime::now()
			.duration_since(std::time::UNIX_EPOCH)
			.unwrap()
			.as_nanos();
		let root = std::env::temp_dir().join(format!("intro-db-test-{}-{unique}", std::process::id()));
		let studio = root.join("studio");
		let data_dir = root.join("App Data # café");
		let local = data_dir.join("data").join("intro.db");
		let legacy = studio.join("data").join("intro.db");
		let selected = || {
			let url = packaged_database_url(&studio, Some(&data_dir)).unwrap();
			Url::parse(&url).unwrap().to_file_path().unwrap()
		};

		assert_eq!(selected(), local);
		assert!(packaged_database_url(&studio, None).is_none());
		fs::create_dir_all(legacy.parent().unwrap()).unwrap();
		fs::write(&legacy, b"legacy fixture").unwrap();
		assert_eq!(selected(), legacy);
		fs::create_dir_all(local.parent().unwrap()).unwrap();
		fs::write(&local, b"current fixture").unwrap();
		assert_eq!(selected(), local);
		assert_eq!(fs::read(&legacy).unwrap(), b"legacy fixture");
		fs::remove_dir_all(root).unwrap();
	}


	#[test]
	fn studio_lookup_matches_tauri_bundle_resource() {
		let config: serde_json::Value =
			serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
		let resources = config["bundle"]["resources"].as_array().unwrap();
		assert!(resources
			.iter()
			.any(|resource| resource.as_str() == Some(PACKAGED_STUDIO_RESOURCE_DIR)));
	}
}

#[cfg(test)]
mod bun_runtime_tests {
	use super::bun_platform_asset;

	#[test]
	fn bun_platform_asset_matches_host() {
		let (platform, bin) = bun_platform_asset().expect("host should be supported");
		assert!(!platform.is_empty());
		assert!(bin == "bun" || bin == "bun.exe");
		let arch = std::env::consts::ARCH;
		let os = std::env::consts::OS;
		match (os, arch) {
			("linux", "x86_64") => {
				assert_eq!(platform, "linux-x64");
				assert_eq!(bin, "bun");
			}
			("linux", "aarch64") => {
				assert_eq!(platform, "linux-aarch64");
				assert_eq!(bin, "bun");
			}
			("macos", "x86_64") => {
				assert_eq!(platform, "darwin-x64");
				assert_eq!(bin, "bun");
			}
			("macos", "aarch64") => {
				assert_eq!(platform, "darwin-aarch64");
				assert_eq!(bin, "bun");
			}
			("windows", "x86_64") => {
				assert_eq!(platform, "windows-x64");
				assert_eq!(bin, "bun.exe");
			}
			_ => panic!("unexpected host {os}/{arch}")
		}
	}

	#[test]
	fn bun_release_url_shape() {
		let (platform, _) = bun_platform_asset().unwrap();
		let url = format!(
			"https://github.com/oven-sh/bun/releases/download/bun-v{}/bun-{platform}.zip",
			super::BUN_VERSION
		);
		assert!(url.contains("bun-v1.2.23"));
		assert!(url.ends_with(".zip"));
	}
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
	tauri::Builder::default()
		.plugin(tauri_plugin_shell::init())
		.invoke_handler(tauri::generate_handler![
			keychain_get,
			keychain_set,
			keychain_delete,
			ensure_studio
		])
		.setup(|app| {
			if let Some(window) = app.get_webview_window("main") {
				let _ = window.eval(
					"window.__INTRO_DESKTOP__ = true; window.__TAURI__ = window.__TAURI__ || {};"
				);
				let app_handle = app.handle().clone();
				let window_clone = window.clone();
				tauri::async_runtime::spawn(async move {
					let _ = ensure_studio(app_handle).await;
					let _ = window_clone.eval(
						r#"
						(async () => {
						  try {
						    await fetch('http://127.0.0.1:4317/', { mode: 'no-cors', cache: 'no-store' });
						    location.replace('http://127.0.0.1:4317/');
						  } catch (_) {}
						})();
						"#
					);
				});
			}
			Ok(())
		})
		.run(tauri::generate_context!())
		.expect("error while running Intro desktop");
}
