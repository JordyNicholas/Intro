use keyring::Entry;
use std::fs;
use std::net::SocketAddr;
use std::process::{Child, Command, Stdio};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewWindow};
use tauri_plugin_shell::ShellExt;

mod keychain_slot;
mod runtime_command;
mod runtime_download;
mod runtime_integrity;
mod studio_owner;
mod studio_keychain;

const STUDIO_HOST: &str = "127.0.0.1";
const STUDIO_PORT: u16 = 4317;
const PACKAGED_STUDIO_RESOURCE_DIR: &str = "resources/studio";
const BUN_SIDECAR: &str = "binaries/intro-bun";
struct StudioProcess {
    child: Child,
    secret: String,
}

impl Drop for StudioProcess {
    fn drop(&mut self) {
        // Normal shutdown closes the pipe. If the child does not exit,
        // terminate only the process this shell actually started.
        self.child.stdin.take();
        for _ in 0..10 {
            if matches!(self.child.try_wait(), Ok(Some(_))) { return; }
            std::thread::sleep(Duration::from_millis(50));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

static STUDIO: Mutex<Option<StudioProcess>> = Mutex::new(None);

fn studio_address() -> SocketAddr {
    ([127, 0, 0, 1], STUDIO_PORT).into()
}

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

fn read_keychain(service: String, account: String) -> Result<Option<String>, String> {
	let entry = intro_keychain_entry(&service, &account)?;
	match entry.get_password() {
		Ok(secret) => Ok(Some(secret)),
		Err(keyring::Error::NoEntry) => Ok(None),
		Err(e) => Err(e.to_string())
	}
}

fn write_keychain(service: String, account: String, secret: String) -> Result<(), String> {
	let entry = intro_keychain_entry(&service, &account)?;
	entry.set_password(&secret).map_err(|e| e.to_string())
}

fn remove_keychain(service: String, account: String) -> Result<(), String> {
	let entry = intro_keychain_entry(&service, &account)?;
	match entry.delete_credential() {
		Ok(()) => Ok(()),
		Err(keyring::Error::NoEntry) => Ok(()),
		Err(e) => Err(e.to_string())
	}
}


// The remote capability is necessary for the packaged HTTP WebView, but is not
// sufficient authorization: the native shell must still own the live listener.
// A dev server or a foreign process occupying the same origin gets no vault.
fn authorize_keychain(webview: &WebviewWindow) -> Result<(), String> {
	let url = webview.url().map_err(|_| studio_keychain::DENIED.to_string())?;
	studio_keychain::authorize(&url, webview.label(), || {
		let Ok(mut state) = STUDIO.try_lock() else { return false };
		let Some(owner) = state.as_mut() else { return false };
		matches!(owner.child.try_wait(), Ok(None))
			&& studio_owner::proves_ownership(studio_address(), &owner.secret)
	})
}

#[tauri::command]
fn keychain_get(webview: WebviewWindow, service: String, account: String) -> Result<Option<String>, String> {
	authorize_keychain(&webview)?;
	read_keychain(service, account)
}

#[tauri::command]
fn keychain_set(webview: WebviewWindow, service: String, account: String, secret: String) -> Result<(), String> {
	authorize_keychain(&webview)?;
	write_keychain(service, account, secret)
}

#[tauri::command]
fn keychain_delete(webview: WebviewWindow, service: String, account: String) -> Result<(), String> {
	authorize_keychain(&webview)?;
	remove_keychain(service, account)
}

#[cfg(test)]
mod keychain_commands_tests {
	use super::{remove_keychain, read_keychain, write_keychain, keychain_slot, require_native_keychain, Entry};

	#[test]
	fn commands_reject_non_intro_slots_without_opening_a_credential_entry() {
		for (service, account) in [
			("another-app", keychain_slot::DEFAULT_ACCOUNT),
			(keychain_slot::DEFAULT_SERVICE, "another-account"),
		] {
			let expected = keychain_slot::SLOT_ERROR;
			assert_eq!(
				read_keychain(service.into(), account.into()).unwrap_err(),
				expected
			);
			assert_eq!(
				write_keychain(service.into(), account.into(), "fixture-not-a-secret".into()).unwrap_err(),
				expected
			);
			assert_eq!(
				remove_keychain(service.into(), account.into()).unwrap_err(),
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

fn packaged_studio_dir(app: &AppHandle) -> Option<PathBuf> {
	// Tauri preserves the configured relative path when bundle.resources is a list.
	let dir = app.path().resource_dir().ok()?.join(PACKAGED_STUDIO_RESOURCE_DIR);
	if dir.join("index.js").is_file() {
		Some(dir)
	} else {
		None
	}
}

fn cached_bun_path(app: &AppHandle) -> Result<PathBuf, String> {
	let (_, asset) = runtime_integrity::platform_asset()?;
	let dir = app
		.path()
		.app_data_dir()
		.map_err(|e| format!("app_data_dir: {e}"))?
		.join("runtime")
		.join("bun");
	Ok(dir.join(asset.exe))
}

enum RuntimeFailure {
	Unavailable(String),
	Fatal(String),
}

impl From<String> for RuntimeFailure {
	fn from(error: String) -> Self { Self::Fatal(error) }
}

fn download_bun_to_cache(app: &AppHandle) -> Result<PathBuf, RuntimeFailure> {
	let dest = cached_bun_path(app)?;
	let (version, asset) = runtime_integrity::platform_asset()?;
	if runtime_integrity::verified_cache(&dest, &asset)? {
		return Ok(dest);
	}

	let parent = dest.parent().ok_or_else(|| "Invalid cache path".to_string())?;
	fs::create_dir_all(parent).map_err(|e| format!("mkdir cache: {e}"))?;
	let work = tempfile::tempdir_in(parent).map_err(|e| format!("Create runtime staging directory: {e}"))?;
	let zip_path = work.path().join("bun-download.zip");
	let extract_dir = work.path().join("extract");
	let url = format!("https://github.com/oven-sh/bun/releases/download/bun-v{version}/bun-{}.zip", asset.bun);
	let _ = app.emit("studio-progress", format!("Downloading Bun {version} runtime…"));

	runtime_download::download_runtime_archive(&url, &zip_path).map_err(RuntimeFailure::Unavailable)?;
	runtime_integrity::verify_file(&zip_path, asset.archive_bytes, &asset.archive_sha256)?;
	let _ = app.emit("studio-progress", "Extracting Bun runtime…");
	fs::create_dir(&extract_dir).map_err(|e| format!("mkdir extract: {e}"))?;

	let unzip_status = runtime_command::runtime_command("unzip")
		.args(["-o", "-q"])
		.arg(&zip_path)
		.arg("-d")
		.arg(&extract_dir)
		.status();

	let unzip_ok = match unzip_status {
		Ok(status) if status.success() => true,
		_ => {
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
		return Err(RuntimeFailure::Unavailable("Failed to extract Bun zip (need unzip or tar)".into()));
	}

	let candidates = [
		extract_dir.join(format!("bun-{}", asset.bun)).join(&asset.exe),
		extract_dir.join(&asset.exe)
	];
	let source = candidates.iter().find(|p| p.is_file())
		.ok_or_else(|| "Bun binary missing from verified archive".to_string())?;
	runtime_integrity::verify_file(source, asset.binary_bytes, &asset.binary_sha256)?;
	#[cfg(unix)]
	{
		use std::os::unix::fs::PermissionsExt;
		fs::set_permissions(source, fs::Permissions::from_mode(0o755))
			.map_err(|e| format!("chmod bun: {e}"))?;
	}
	fs::rename(source, &dest).map_err(|e| format!("Install verified Bun runtime: {e}"))?;
	runtime_integrity::verify_file(&dest, asset.binary_bytes, &asset.binary_sha256)?;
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

fn spawn_owned(
    mut cmd: Command,
    studio_dir: &Path,
    db_url: &str,
    secret: &str,
) -> Result<Child, String> {
    cmd.arg("index.js")
        .current_dir(studio_dir)
        .env("HOST", STUDIO_HOST)
        .env("PORT", STUDIO_PORT.to_string())
        .env("ORIGIN", format!("http://{STUDIO_HOST}:{STUDIO_PORT}"))
        .env("INTRO_DESKTOP", "1")
        .env("BODY_SIZE_LIMIT", "33554432")
        .env("INTRO_DATABASE_URL", db_url)
        .env("INTRO_STUDIO_SESSION", secret)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to launch Studio runtime: {e}"))
}

fn spawn_packaged_studio(app: &AppHandle, studio_dir: &Path, secret: &str) -> Result<Child, String> {
    let data_dir = app.path().app_local_data_dir().ok();
    let db_url = packaged_database_url(studio_dir, data_dir.as_deref()).unwrap_or_default();
    if let Ok(cmd) = app.shell().sidecar(BUN_SIDECAR) {
        if let Ok(child) = spawn_owned(cmd.into(), studio_dir, &db_url, secret) {
            return Ok(child);
        }
    }
    // A failed integrity check is fatal, not grounds to run a different binary.
    let runtime_error = match download_bun_to_cache(app) {
        Ok(cached) => match spawn_owned(runtime_command::runtime_command(&cached), studio_dir, &db_url, secret) {
            Ok(child) => return Ok(child),
            Err(error) => error,
        },
        Err(RuntimeFailure::Unavailable(error)) => error,
        Err(RuntimeFailure::Fatal(error)) => return Err(error),
    };
    if let Ok(child) = spawn_owned(runtime_command::runtime_command("bun"), studio_dir, &db_url, secret) {
        return Ok(child);
    }
    spawn_owned(runtime_command::runtime_command("node"), studio_dir, &db_url, secret)
        .map_err(|_| runtime_error)
}

/// The packaged splash is the only startup caller. Never attach to an
/// arbitrary service occupying the stable WebView/storage origin.
#[tauri::command]
async fn ensure_studio(app: AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let address = studio_address();
        studio_owner::start_if_needed(
            &STUDIO,
            |owner| studio_owner::proves_ownership(address, &owner.secret),
            || {
                if studio_owner::occupied(address) {
                    return Err("Port 4317 is already in use by another service. Close that service, then Retry.".into());
                }
                let studio = packaged_studio_dir(&app).ok_or(
                    "Packaged Studio resources are missing. Reinstall Intro; for source development use bun run tauri:dev."
                )?;
                let secret = studio_owner::token()?;
                let child = spawn_packaged_studio(&app, &studio, &secret)?;
                let mut owner = StudioProcess { child, secret };
                // Verify ownership, not merely whether any process accepted TCP.
                let deadline = std::time::Instant::now() + Duration::from_secs(40);
                while std::time::Instant::now() < deadline {
                    if matches!(owner.child.try_wait(), Ok(Some(_))) {
                        break;
                    }
                    if studio_owner::proves_ownership(address, &owner.secret) {
                        return Ok(owner);
                    }
                    std::thread::sleep(Duration::from_millis(400));
                }
                Err("Studio could not verify its local service. Retry after checking that port 4317 is free.".into())
            },
        )
    })
    .await
    .map_err(|error| format!("Studio startup task failed: {error}"))?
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
        .build(tauri::generate_context!())
        .expect("error while building Intro desktop")
        .run(|_, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Ok(mut state) = STUDIO.try_lock() {
                    state.take();
                }
            }
        });
}
