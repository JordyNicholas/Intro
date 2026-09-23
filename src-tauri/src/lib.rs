use keyring::Entry;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Manager;
use tauri_plugin_shell::ShellExt;

const DEFAULT_SERVICE: &str = "intro.ai";
const DEFAULT_ACCOUNT: &str = "api-key";
const STUDIO_HOST: &str = "127.0.0.1";
const STUDIO_PORT: u16 = 4317;

#[tauri::command]
fn keychain_get(service: String, account: String) -> Result<Option<String>, String> {
	let entry = Entry::new(&service, &account).map_err(|e| e.to_string())?;
	match entry.get_password() {
		Ok(secret) => Ok(Some(secret)),
		Err(keyring::Error::NoEntry) => Ok(None),
		Err(e) => Err(e.to_string())
	}
}

#[tauri::command]
fn keychain_set(service: String, account: String, secret: String) -> Result<(), String> {
	let entry = Entry::new(&service, &account).map_err(|e| e.to_string())?;
	entry.set_password(&secret).map_err(|e| e.to_string())
}

#[tauri::command]
fn keychain_delete(service: String, account: String) -> Result<(), String> {
	let entry = Entry::new(&service, &account).map_err(|e| e.to_string())?;
	match entry.delete_credential() {
		Ok(()) => Ok(()),
		Err(keyring::Error::NoEntry) => Ok(()),
		Err(e) => Err(e.to_string())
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

/// Probe :4317; if down, spawn `bun run studio:serve` from the repo root when found.
#[tauri::command]
async fn ensure_studio(app: tauri::AppHandle) -> Result<String, String> {
	if studio_reachable() {
		return Ok("ready".into());
	}

	let root = find_repo_root().ok_or_else(|| {
		"Studio is not running on :4317 and INTRO_REPO_ROOT / repo checkout was not found. \
Start `bun run desktop:dev` or set INTRO_REPO_ROOT to the Intro checkout."
			.to_string()
	})?;

	let shell = app.shell();
	let _child = shell
		.command("bun")
		.args(["run", "studio:serve"])
		.current_dir(&root)
		.env("INTRO_DESKTOP", "1")
		.env("INTRO_DATABASE_URL", "file:./data/intro.db")
		.spawn()
		.map_err(|e| format!("Failed to spawn studio sidecar (is bun on PATH?): {e}"))?;

	for _ in 0..50 {
		std::thread::sleep(Duration::from_millis(400));
		if studio_reachable() {
			return Ok("started".into());
		}
	}

	Err("Spawned studio:serve but :4317 never became reachable.".into())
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
			let _ = (DEFAULT_SERVICE, DEFAULT_ACCOUNT);
			Ok(())
		})
		.run(tauri::generate_context!())
		.expect("error while running Intro desktop");
}
