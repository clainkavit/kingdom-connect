/** O26: reading the two scholarship lists that need JavaScript, once a real browser has drawn them. */

/** The text after "Mwisho wa maombi:" on a Ministry of Education card; "-" for a list of names. */
export function moeDeadline(cardText: string): string | undefined {
  const match = cardText.match(/Mwisho wa maombi\s*:\s*(.+?)(?:Angalia PDF|Pakua|$)/);
  return match?.[1]?.trim() || undefined;
}

export function daadId(href: string): string | null {
  try {
    const detail = new URL(href).searchParams.get("detail");
    return detail && /^\d+$/.test(detail) ? detail : null;
  } catch {
    return null;
  }
}
