/** Write the preferences document behind a tap.
 *
 * A tap has to show at once. The popover and the pill render from one copy
 * of the preferences that is refetched after every save, so a render that
 * waits for that round trip still shows the old value, and the tap looks
 * like it did nothing until the next repaint — every button then took two.
 * The popover now draws the value it just picked and writes it here.
 *
 * Two taps in a row can cross on the wire: the second write meets a new
 * revision and is refused as a conflict, so it reads again and writes the
 * same whole document once more. It is whole, so it carries the first tap's
 * change too. */

interface ReadLike {
  status: string;
  revision: string;
}

interface WriteLike {
  status: string;
}

export interface PreferencesChannel<R extends ReadLike, W extends WriteLike> {
  read(input: Record<string, never>): Promise<R>;
  write(input: { revision: string; values: never }): Promise<W>;
}

export async function savePreferences<R extends ReadLike, W extends WriteLike>(
  channel: PreferencesChannel<R, W>,
  next: unknown,
): Promise<boolean> {
  // The document crosses the wire as JSON: nothing undefined may be in it.
  const values: unknown = JSON.parse(JSON.stringify(next));
  for (let attempt = 0; attempt < 3; attempt++) {
    const read = await channel.read({});
    if (read.status !== "ready") return false;
    const write = await channel.write({ revision: read.revision, values: values as never });
    if (write.status === "saved") return true;
    if (write.status !== "conflict") return false;
  }
  return false;
}
