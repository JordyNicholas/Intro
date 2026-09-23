use keyring::Entry;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;

const DEFAULT_SERVICE: &str = "intro.ai";
const DEFAULT_ACCOUNT: &str = "api-key";
const STUDIO_HOST: &str = "127.0.0.1";
const STUDIO_PORT: u16 = 4317;
const BUN_SIDECAR: &str = "binaries/intro-bun";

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

fn packaged_studio_dir(app: &AppHandle) -> Option<PathBuf> {
	let dir = app.path().resource_dir().ok()?.join("studio");
	if dir.join("index.js").is_file() {
		Some(dir)
	} else {
		None
	}
}

fn apply_studio_env<'a>(
	mut cmd: tauri_plugin_shell::process::Command
) -> tauri_plugin_shell::process::Command {
	cmd = cmd
		.env("HOST", STUDIO_HOST)
		.env("PORT", STUDIO_PORT.to_string())
		.env("ORIGIN", format!("http://{STUDIO_HOST}:{STUDIO_PORT}"))
		.env("INTRO_DESKTOP", "1")
		.env("INTRO_DATABASE_URL", "file:./data/intro.db");
	cmd
}

fn spawn_with_runner(app: &AppHandle, runner: &str, studio_dir: &Path) -> Result<(), String> {
	let cmd = app.shell().command(runner).args(["index.js"]).current_dir(studio_dir);
	apply_studio_env(cmd)
		.spawn()
		.map(|_| ())
		.map_err(|e| format!("Failed to spawn {runner}: {e}"))
}

fn spawn_with_sidecar(app: &AppHandle, studio_dir: &Path) -> Result<(), String> {
	let cmd = app
		.shell()
		.sidecar(BUN_SIDECAR)
		.map_err(|e| format!("Sidecar {BUN_SIDECAR} unavailable: {e}"))?
		.args(["index.js"])
		.current_dir(studio_dir);
	apply_studio_env(cmd)
		.spawn()
		.map(|_| ())
		.map_err(|e| format!("Failed to spawn vendored Bun sidecar: {e}"))
}

fn spawn_packaged_studio(app: &AppHandle, studio_dir: &Path) -> Result<String, String> {
	// 1) Vendored Bun sidecar (no PATH dependency)
	if spawn_with_sidecar(app, studio_dir).is_ok() {
		return Ok("started-packaged-sidecar".into());
	}
	// 2) System Bun / Node fallbacks
	if spawn_with_runner(app, "bun", studio_dir).is_ok() {
		return Ok("started-packaged-bun".into());
	}
	spawn_with_runner(app, "node", studio_dir)
		.map(|_| "started-packaged-node".into())
		.map_err(|e| {
			format!(
				"Packaged studio at {} could not start (sidecar, bun, and node all failed). {e}",
				studio_dir.display()
			)
		})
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

/// Probe :4317; if down, prefer packaged studio + vendored Bun, else repo `studio:serve`.
#[tauri::command]
async fn ensure_studio(app: AppHandle) -> Result<String, String> {
	if studio_reachable() {
		return Ok("ready".into());
	}

	let status = if let Some(studio) = packaged_studio_dir(&app) {
		spawn_packaged_studio(&app, &studio)?
	} else if let Some(root) = find_repo_root() {
		spawn_repo_studio(&app, &root)?
	} else {
		return Err(
			"Studio is not running on :4317. No packaged resources/studio and no repo checkout \
(set INTRO_REPO_ROOT). Run `bun run tauri:build` (vendors Bun) or `bun run desktop:dev`."
				.into()
		);
	};

	if wait_until_ready() {
		return Ok(status);
	}

	Err(format!(
		"Started studio ({status}) but :4317 never became reachable."
	))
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
