use tauri::Url;

pub(super) const DENIED: &str = "The owned Studio credential bridge is unavailable.";

pub(super) fn authorize(
	url: &Url,
	label: &str,
	owns_listener: impl FnOnce() -> bool,
) -> Result<(), String> {
	if label != "main"
		|| url.scheme() != "http"
		|| url.host_str() != Some(super::STUDIO_HOST)
		|| url.port() != Some(super::STUDIO_PORT)
		|| !url.username().is_empty()
		|| url.password().is_some()
		|| !owns_listener()
	{
		return Err(DENIED.into());
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn only_main_exact_studio_origin_with_live_ownership_may_access_vault() {
		let studio = Url::parse("http://127.0.0.1:4317/work/123").unwrap();
		assert!(authorize(&studio, "main", || true).is_ok());
		assert_eq!(authorize(&studio, "main", || false).unwrap_err(), DENIED);
		assert!(authorize(&studio, "other", || panic!("wrong label")).is_err());
		for candidate in [
			"https://127.0.0.1:4317/",
			"http://127.0.0.1:4318/",
			"http://localhost:4317/",
			"http://127.0.0.1.example:4317/",
			"http://127.0.0.1/",
			"http://fixture@127.0.0.1:4317/",
			"tauri://localhost/",
			"https://example.com/",
		] {
			assert!(authorize(&Url::parse(candidate).unwrap(), "main", || panic!("wrong origin")).is_err());
		}
	}

	#[test]
	fn remote_capability_has_no_shell_startup_or_generic_native_permissions() {
		let remote: serde_json::Value =
			serde_json::from_str(include_str!("../capabilities/studio-keychain.json")).unwrap();
		assert_eq!(remote["local"], false);
		assert_eq!(remote["webviews"], serde_json::json!(["main"]));
		assert_eq!(remote["remote"]["urls"], serde_json::json!(["http://127.0.0.1:4317/*"]));
		assert_eq!(remote["permissions"], serde_json::json!(["allow-studio-keychain"]));
		let local: serde_json::Value =
			serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
		assert!(local.get("remote").is_none());
		assert!(local["permissions"].as_array().unwrap().contains(&serde_json::json!("allow-ensure-studio")));
		assert!(!local["permissions"].as_array().unwrap().contains(&serde_json::json!("allow-studio-keychain")));
	}
}
