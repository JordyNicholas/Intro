use keyring::Entry;
use tauri::Manager;

const DEFAULT_SERVICE: &str = "intro.ai";
const DEFAULT_ACCOUNT: &str = "api-key";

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
	tauri::Builder::default()
		.plugin(tauri_plugin_shell::init())
		.invoke_handler(tauri::generate_handler![
			keychain_get,
			keychain_set,
			keychain_delete
		])
		.setup(|app| {
			// Mark the webview runtime as desktop for capability detection.
			if let Some(window) = app.get_webview_window("main") {
				let _ = window.eval(
					"window.__INTRO_DESKTOP__ = true; window.__TAURI__ = window.__TAURI__ || {};"
				);
				// Packaged bootstrap already polls :4317; nudge once after a short delay.
				let window_clone = window.clone();
				std::thread::spawn(move || {
					std::thread::sleep(std::time::Duration::from_millis(800));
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
