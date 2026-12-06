/**
 * Soft-wrapped PDF/paste lines often split mid-bullet. Rejoin continuations
 * so CV/letter builders do not treat wrap fragments as separate bullets.
 */

const BULLET_PREFIX = /^[-•*·–—]\s+/;
const DATE_HINT =
	/\b(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|feb|apr|may|aug|sep|oct|dec|\d{4})\b/i;

/** True when `line` looks like a continuation of `prev`, not a new item. */
export function shouldJoinBulletContinuation(prev: string, line: string): boolean {
	const p = prev.trim();
	const l = line.trim();
	if (!p || !l) return false;
	if (BULLET_PREFIX.test(l)) return false;
	// New role / company style headers
	if (/\s+[|@·•]\s+/.test(l) || /\s+[—–]\s+/.test(l)) return false;
	if (DATE_HINT.test(l) && l.length < 60) return false;
	// Short location-only lines (not bullet prose)
	if (
		l.length < 80 &&
		/\b(SP|RJ|MG|Brasil|Brazil|Remote|Remoto|Campinas|São Paulo|Sao Paulo)\b/i.test(l) &&
		!/[.!?]$/.test(l) &&
		l.split(/\s+/).length <= 6
	) {
		return false;
	}

	const startsLower = /^[\p{Ll}]/u.test(l);
	const connector =
		/^(and|or|of|to|for|with|in|on|at|the|a|an|as|from|into|via|e|de|da|do|das|dos|em|com|para|que|o|a|os|as|um|uma)\b/iu.test(
			l
		);
	if (startsLower || connector) return true;

	const prevBody = p.replace(BULLET_PREFIX, '').trim();
	const prevIncomplete = !/[.!?…:]$/.test(prevBody);
	// Capitalized wrap fragment of an unfinished bullet (e.g. "Lambda and Step Functions…")
	// Do not join a new accomplishment that opens with a strong action verb.
	if (
		/^(Led|Built|Developed|Created|Managed|Designed|Implemented|Architected|Improved|Reduced|Increased|Shipped|Owned|Ran|Wrote|Authored|Drove|Launched|Desenvolv|Arquitet|Implement|Criou|Liderei|Atuei)\b/i.test(
			l
		)
	) {
		return false;
	}
	if (
		prevIncomplete &&
		l.length < 140 &&
		!/^[A-ZÁÉÍÓÚÀÂÊÔÃÕ][\p{L}'-]+(?:\s+[A-ZÁÉÍÓÚÀÂÊÔÃÕ][\p{L}'-]+){1,4}$/u.test(l)
	) {
		return true;
	}
	return false;
}

/** Merge soft-wrapped lines; preserves leading bullet markers on the first line. */
export function rejoinSoftWrappedLines(lines: string[]): string[] {
	const out: string[] = [];
	for (const raw of lines) {
		const line = raw.trim();
		if (!line) continue;
		const prev = out[out.length - 1];
		if (prev && shouldJoinBulletContinuation(prev, line)) {
			out[out.length - 1] = `${prev.replace(/\s+$/, '')} ${line.replace(/^\s+/, '')}`;
		} else {
			out.push(line);
		}
	}
	return out;
}

/** Append text as a new bullet or join onto the last one when soft-wrapped. */
export function pushOrJoinBullet(bullets: string[], text: string): void {
	const hadBullet = BULLET_PREFIX.test(text.trim());
	const cleaned = text.replace(BULLET_PREFIX, '').trim();
	if (!cleaned) return;
	const prev = bullets[bullets.length - 1];
	// Explicit bullet markers always start a new item — only bare wrap lines join.
	if (!hadBullet && prev && shouldJoinBulletContinuation(prev, cleaned)) {
		bullets[bullets.length - 1] = `${prev.replace(/\s+$/, '')} ${cleaned}`;
		return;
	}
	bullets.push(cleaned);
}

/** Clean already-structured bullets without merging independent evidence entries. */
export function sanitizeBullets(bullets: string[]): string[] {
	const entries = bullets.map((bullet) => bullet.replace(/\s+/g, ' ').trim());
	return entries.filter((b) => {
		const t = b.replace(BULLET_PREFIX, '').trim();
		if (t.length < 8) return false;
		// Pure labeled metadata that slipped into bullets
		if (/^(Company|Role|Location|Empresa|Vaga|Cargo)\s*:/i.test(t) && t.length < 80) return false;
		// Single token / bare tech tag without context (likely wrap noise)
		if (/^[\w+#./-]{1,24}$/.test(t) && !/\s/.test(t)) return false;
		return true;
	});
}
