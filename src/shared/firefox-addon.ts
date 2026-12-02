/**
 * The Firefox add-on: the signed companion each release publishes beside the installers.
 *
 * Firefox installs only add-ons Mozilla signed. Releases attach the self-hosted ("unlisted")
 * signed package under one fixed name, and Setup opens exactly the one for this app's version, so
 * app and add-on start out on the same build. Updates require manual installation.
 */
export const FIREFOX_ADDON_ASSET = 'Chat-On-Steroids-Firefox.xpi';
const RELEASES = 'https://github.com/MousaXD/chat-on-steroids/releases/download';

export function firefoxAddonUrl(version: string): string {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Not a release version');
  return `${RELEASES}/v${version}/${FIREFOX_ADDON_ASSET}`;
}
