/**
 * Re-compute a proof hash in the browser (Q110, D-69):
 *   proof_hash = 0x + sha256( invoice_sha256 ‖ slip_sha256 [‖ exchange_sha256] )
 * where each part is the lower-case hex SHA-256 of a file and ‖ joins the
 * hex strings as text. Same formula as App\Models\Proof::combinedHash.
 */

function toHex(buffer: ArrayBuffer): string {
    return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
    // Copy into a fresh ArrayBuffer-backed view (WebCrypto's BufferSource type).
    const bytes = new Uint8Array(data instanceof Uint8Array ? data : new Uint8Array(data));
    return toHex(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
}

export async function combinedProofHash(parts: string[]): Promise<string> {
    return `0x${await sha256Hex(new TextEncoder().encode(parts.map((p) => p.toLowerCase()).join('')))}`;
}
