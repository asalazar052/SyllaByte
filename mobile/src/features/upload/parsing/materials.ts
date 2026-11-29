import type { CourseDraft, ExtractionSource } from '@/lib/review-draft';

import { cleanLine, isAcademicSection, type SourceLine } from './document-lines';

// A heading must end or have a colon. Ordinary prose beginning with "materials and ..." isn't one.
const HEADING =
	/^(?:(?:required|recommended|optional|additional)\s+)?(?:course\s+)?(?:textbooks?(?:\s*[/&]\s*(?:required\s+)?materials?)?|texts?|materials?|readings?|resources?)(?:\s*:\s*(.*)|\s*$)/i;
const METADATA = /^(?:ISBN|edition|author|publisher)\s*:/i;
const BULLET = /^(?:[-•*]\s*|\d+[.)]\s+)/;
const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function describeMaterial(raw: string) {
	const resource = /^([^:]+):\s*(https?:\/\/\S.*)$/i.exec(raw);
	if (resource) return { title: resource[1].trim(), details: resource[2].trim() };
	// A common bibliography shape is "First Last, Title, Publisher / edition".
	// When this shape isn't present, retain the original wording for review.
	const citation =
		/^([\p{Lu}][\p{L}.'’\-]+(?:\s+[\p{Lu}][\p{L}.'’\-]+){1,5}),\s*([^,]+),\s*(.+)$/u.exec(raw);
	if (citation)
		return {
			title: citation[2].trim(),
			details: `${citation[1].trim()} · ${citation[3].trim()}`,
		};
	return { title: raw.slice(0, 180), details: raw.length > 180 ? raw.slice(180).trim() : '' };
}

export function parseMaterials(lines: SourceLine[]): CourseDraft['materials'] {
	const materials: CourseDraft['materials'] = [];
	let active = false;
	let recommended = false;
	let count = 0;
	let pending:
		{ text: string; source: ExtractionSource; details: string[]; include: boolean } | undefined;
	function flush() {
		if (!pending) return;
		const description = describeMaterial(pending.text);
		if (
			!materials.some((item) => key(item.title) === key(description.title)) &&
			materials.length < 100
		) {
			materials.push({
				id: `material-${pending.source.page}-${materials.length}`,
				title: description.title.slice(0, 180),
				details: [description.details, ...pending.details]
					.filter(Boolean)
					.join(' · ')
					.slice(0, 1000),
				include: pending.include,
				needsReview: true,
				confirmed: false,
				source: { page: pending.source.page, text: pending.source.text.slice(0, 1000) },
			});
		}
		pending = undefined;
	}
	for (const line of lines) {
		const heading = HEADING.exec(line.text);
		if (heading) {
			flush();
			active = true;
			count = 0;
			recommended = /^(?:recommended|optional)\b/i.test(line.text);
		} else if (
			active &&
			(isAcademicSection(line.text) ||
				/^(?:instructor|professor|office|meeting|class\s+time)\b/i.test(line.text) ||
				count >= 12)
		) {
			flush();
			active = false;
		}
		if (!active) continue;
		const content = cleanLine(heading ? (heading[1] ?? '') : line.text).replace(BULLET, '');
		if (!content) continue;
		count++;
		if (
			/^(?:none|n\/a|not\s+required)\.?$|\bno\s+(?:required\s+)?(?:textbook|text|materials)|\b(?:textbook|text)\s+(?:is\s+)?(?:not\s+required|none)\b/i.test(
				content,
			)
		) {
			flush();
			active = false;
			continue;
		}
		const isMetadata = METADATA.test(content);
		if (isMetadata) {
			if (pending) {
				pending.details.push(content);
				pending.source.text += ` ${line.text}`;
			}
			continue;
		}
		const unclosed =
			pending &&
			(pending.text.match(/\(/g)?.length ?? 0) > (pending.text.match(/\)/g)?.length ?? 0);
		const continuation =
			pending &&
			!BULLET.test(line.text) &&
			pending.source.page === line.page &&
			!/https?:|^[^:]+:/i.test(content) &&
			(unclosed ||
				/^(?:and|or|by|with|edition|ISBN)\b|\b(?:\d+(?:st|nd|rd|th)\s+edition|publisher|published)\b/i.test(
					content,
				));
		if (continuation && pending) {
			pending.text += ` ${content}`;
			pending.source.text += ` ${line.text}`;
			continue;
		}
		flush();
		pending = {
			text: content,
			details: [],
			source: { page: line.page, text: line.text },
			include: !recommended && !/\boptional\b/i.test(content),
		};
	}
	flush();
	return materials;
}
