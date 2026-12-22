// Only Intro's current AI credential may be accessed through the webview bridge.
pub(super) const DEFAULT_SERVICE: &str = "intro.ai";
pub(super) const DEFAULT_ACCOUNT: &str = "api-key";
pub(super) const SLOT_ERROR: &str = "Unsupported Intro credential slot.";

pub(super) fn with_intro_slot<T>(
	service: &str,
	account: &str,
	operation: impl FnOnce(&str, &str) -> Result<T, String>,
) -> Result<T, String> {
	if service != DEFAULT_SERVICE || account != DEFAULT_ACCOUNT {
		return Err(SLOT_ERROR.into());
	}
	operation(DEFAULT_SERVICE, DEFAULT_ACCOUNT)
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn only_the_exact_intro_slot_reaches_the_operation() {
		let mut calls = 0;
		for (service, account) in [
			("", DEFAULT_ACCOUNT),
			(DEFAULT_SERVICE, ""),
			("another-app", DEFAULT_ACCOUNT),
			(DEFAULT_SERVICE, "another-account"),
			("Intro.ai", DEFAULT_ACCOUNT),
			(DEFAULT_SERVICE, "api-key "),
		] {
			let result = with_intro_slot(service, account, |_, _| {
				calls += 1;
				Ok(())
			});
			assert_eq!(result.as_ref().err().map(String::as_str), Some(SLOT_ERROR));
		}
		assert_eq!(calls, 0);
		let result = with_intro_slot(DEFAULT_SERVICE, DEFAULT_ACCOUNT, |service, account| {
			calls += 1;
			assert_eq!(service, DEFAULT_SERVICE);
			assert_eq!(account, DEFAULT_ACCOUNT);
			Ok("fixture")
		});
		assert_eq!(result.as_deref(), Ok("fixture"));
		assert_eq!(calls, 1);
	}

	#[test]
	fn failure_from_the_owned_slot_is_not_reported_as_success() {
		let result = with_intro_slot::<()>(DEFAULT_SERVICE, DEFAULT_ACCOUNT, |_, _| {
			Err("fixture backend unavailable".into())
		});
		assert_eq!(result.as_ref().err().map(String::as_str), Some("fixture backend unavailable"));
	}
}
