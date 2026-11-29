export type MaterialKind = 'book' | 'online';
type Material = { title: string; details: string | null };

export function materialUrl(material: Material): string | null {
	const text = `${material.details ?? ''} ${material.title}`;
	const matches = text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? [];
	for (let candidate of matches) {
		candidate = candidate.replace(/[.,;:!?]+$/, '');
		for (const [open, close] of [
			['(', ')'],
			['[', ']'],
			['{', '}'],
		]) {
			while (
				candidate.endsWith(close) &&
				candidate.split(close).length > candidate.split(open).length
			)
				candidate = candidate.slice(0, -1);
		}
		try {
			const url = new URL(/^www\./i.test(candidate) ? `https://${candidate}` : candidate);
			if (
				['http:', 'https:'].includes(url.protocol) &&
				url.hostname &&
				!url.username &&
				!url.password
			)
				return url.href;
		} catch {
			/* A malformed URL remains readable as source text. */
		}
	}
	return null;
}

// A book can be print or digital. These groups describe the resource, not its physical format.
export function materialKind(material: Material): MaterialKind {
	const text = `${material.title} ${material.details ?? ''}`;
	if (
		/\b(?:online\s+(?:resource|platform|textbook|text|courseware)|e-?books?|website|web\s+(?:site|resource)|portal|simulator|learning\s+(?:platform|management)|zybooks|webassign|my(?:math|mastering|spanish)lab|overleaf|jflap|blackboard|moodle|canvas\s+(?:course|portal))\b/i.test(
			text,
		)
	)
		return 'online';
	if (/\b(?:ISBN|textbooks?|edition)\b/i.test(text)) return 'book';
	return materialUrl(material) ? 'online' : 'book';
}
