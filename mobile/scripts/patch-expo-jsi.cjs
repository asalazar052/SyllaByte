// Temporary workaround for https://github.com/expo/expo/pull/54073.
// Xcode 26.2+ rejects a task-isolated pointer captured by JavaScriptActor.
// Use the package's existing UncheckedSendable wrapper, just as JavaScriptRuntime does.
// Remove this script/postinstall hook once an Expo release includes the fix.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const original = `    // The isolated closure below runs synchronously on this thread.
    nonisolated(unsafe) let slot = buffer.baseAddress!`;
const replacement = `    // The isolated closure below runs synchronously on this thread.
    let slot = buffer.baseAddress!
    let slotPointer = UncheckedSendable(slot)`;
const originalCall = '        try encode(JavaScriptValue.Slot(slot), runtime)';
const replacementCall = '        try encode(JavaScriptValue.Slot(slotPointer.value), runtime)';

function patchSource(source) {
	if (source.includes(replacement) && source.includes(replacementCall)) return source;
	assert.equal(
		source.split(original).length,
		2,
		'Unexpected ExpoModulesJSI pointer code; review the upstream patch.',
	);
	assert.equal(
		source.split(originalCall).length,
		2,
		'Unexpected ExpoModulesJSI encode code; review the upstream patch.',
	);
	return source.replace(original, replacement).replace(originalCall, replacementCall);
}

if (require.main === module) {
	const packagePath = require.resolve('expo-modules-jsi/package.json');
	const { version } = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
	if (version !== '58.0.23') {
		console.log(
			`ExpoModulesJSI ${version}: skipping the 58.0.23 Xcode workaround; remove this hook once upstream fixes #52754.`,
		);
	} else {
		const target = path.join(
			path.dirname(packagePath),
			'apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift',
		);
		const source = fs.readFileSync(target, 'utf8');
		const patched = patchSource(source);
		if (source !== patched) fs.writeFileSync(target, patched);
		console.log('ExpoModulesJSI 58.0.23: Xcode pointer-isolation workaround applied.');
	}
}
module.exports = { patchSource };
