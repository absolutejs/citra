import { BASE64_BLOCK_SIZE } from './constants';

export const decodeBase64 = (input: string, toUint8Array = false) => {
	const b64 =
		input.replace(/-/g, '+').replace(/_/g, '/') +
		'=='.slice(
			0,
			(BASE64_BLOCK_SIZE - (input.length % BASE64_BLOCK_SIZE)) %
				BASE64_BLOCK_SIZE
		);

	const raw = atob(b64);

	if (!toUint8Array) {
		return raw;
	}

	const bytes = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i++) {
		bytes[i] = raw.charCodeAt(i);
	}

	return bytes;
};

// JWT JSON is UTF-8. Keep the binary base64 helper unchanged for other callers.
export const decodeJsonText = (segment: string) => {
	const bytes = decodeBase64(segment, true);
	if (typeof bytes === 'string') throw new Error('Expected decoded bytes');

	return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
};
