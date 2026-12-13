import { sanitizeRoster } from './state';
import type { RosterState } from './types';

/** URL-safe Base64 without padding, so the shared URL ends in the roster payload. */
export function encodeRoster(roster: RosterState): string {
  const bytes = new TextEncoder().encode(JSON.stringify(roster));
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeRoster(payload: string): RosterState | null {
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return sanitizeRoster(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export function getSharedRosterFromLocation(): RosterState | null {
  if (typeof window === 'undefined') return null;
  return decodeRoster(window.location.hash.slice(1));
}

export function getRosterShareUrl(roster: RosterState): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.href.split('#')[0]}#${encodeRoster(roster)}`;
}
