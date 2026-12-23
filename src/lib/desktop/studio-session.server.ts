// The native launcher holds the write end of stdin for the lifetime of its
// owned service. Closing it (even after a native crash) stops this server.
const candidate = process.env.INTRO_STUDIO_SESSION;
delete process.env.INTRO_STUDIO_SESSION;
const session = candidate && /^[a-f0-9]{64}$/.test(candidate) ? candidate : undefined;

if (session && !process.stdin.isTTY) {
	process.stdin.once('end', () => process.exit(0));
	process.stdin.once('error', () => process.exit(0));
	process.stdin.resume();
}

export function studioSessionSecret(): string | undefined {
	return session;
}
