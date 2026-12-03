import { updateCached, useCachedLoad } from "./cache";
import type { OpportunityBrowseApi } from "./opportunity-browse";

const SAVED_IDS = ["saved-ids"];

/** O10: which posts the member has saved, with a toggle that shows at once and undoes itself if saving fails. */
export function useSavedPosts(api: Pick<OpportunityBrowseApi, "savedIds" | "setSaved">) {
  const loaded = useCachedLoad(SAVED_IDS, () => api.savedIds());
  const ids = new Set(loaded.state === "ready" ? loaded.value : []);

  const flip = (id: string, on: boolean) =>
    updateCached<string[]>(SAVED_IDS, (current = []) =>
      on ? [...current.filter((x) => x !== id), id] : current.filter((x) => x !== id),
    );

  const toggle = async (id: string) => {
    const on = !ids.has(id);
    flip(id, on);
    const ok = await api.setSaved(id, on).catch(() => false);
    if (!ok) flip(id, !on);
  };

  return { isSaved: (id: string) => ids.has(id), toggle, count: ids.size };
}
