/** Puts text on the clipboard. The native module loads on first use, so screens that never copy do not pull it in. */
export async function copyText(text: string): Promise<void> {
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(text);
}
