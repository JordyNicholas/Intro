use super::runtime_command::runtime_command;
use std::fs;
use std::path::Path;
use std::process::Command;

fn download_command(url: &str, destination: &Path) -> Command {
	let mut command = runtime_command("curl");
	// A dead connection should give the startup screen back to the user. Allow
	// slow downloads that are still making progress, but cap the whole transfer.
	command
		// Ignore local curl defaults so a machine's config cannot add retries.
		.arg("-q")
		.args([
			"-fsSL",
			"--connect-timeout",
			"12",
			"--max-time",
			"180",
			"--speed-limit",
			"1024",
			"--speed-time",
			"15",
			"-o",
		])
		.arg(destination)
		.arg(url);
	command
}

pub(super) fn download_runtime_archive(url: &str, destination: &Path) -> Result<(), String> {
	let status = download_command(url, destination)
		.status()
		.map_err(|e| format!("Could not run curl to download Bun: {e}"))?;
	if status.success() {
		return Ok(());
	}
	let _ = fs::remove_file(destination);
	if status.code() == Some(28) {
		Err("The Bun runtime download timed out. Check your connection and select Retry.".into())
	} else {
		Err(format!("The Bun runtime download failed ({status}). Check your connection and select Retry."))
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn download_bounds_the_connection_stalls_and_overall_transfer() {
		let cmd = download_command("https://example.com/bun.zip", Path::new("runtime bundle.zip"));
		assert_eq!(cmd.get_program(), "curl");
		assert_eq!(
			cmd.get_args().collect::<Vec<_>>(),
			[
				"-q",
				"-fsSL",
				"--connect-timeout",
				"12",
				"--max-time",
				"180",
				"--speed-limit",
				"1024",
				"--speed-time",
				"15",
				"-o",
				"runtime bundle.zip",
				"https://example.com/bun.zip",
			]
		);
	}
}
