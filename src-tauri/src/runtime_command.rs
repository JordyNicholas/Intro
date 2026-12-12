use std::ffi::OsStr;
use std::process::Command;

/// Build a command for a packaged Studio helper. Intro's Windows GUI should
/// not open a separate console while downloading, extracting, or starting Bun.
pub(super) fn runtime_command(program: impl AsRef<OsStr>) -> Command {
	let command = Command::new(program);
	#[cfg(windows)]
	let command = {
		use std::os::windows::process::CommandExt;

		const CREATE_NO_WINDOW: u32 = 0x08000000;
		let mut command = command;
		command.creation_flags(CREATE_NO_WINDOW);
		command
	};
	command
}
