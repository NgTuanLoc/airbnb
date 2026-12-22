import type { Host, User } from "@/lib/types";

/** A host's own profile: the API gives a host one with their first listing; the fake catalog asks for it. */
export interface HostProfileRepository {
  /** Creates the user's host profile the first time; later calls keep the original. */
  upsertFromUser(user: User): Promise<void>;
  findById(id: string): Promise<Host | null>;
}

export const DEFAULT_HOST_AVATAR = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80";

// In memory, by user id.
const store = new Map<string, Host>();

export const mockHostProfileRepository: HostProfileRepository = {
  upsertFromUser(user) {
    if (store.has(user.id)) return Promise.resolve();
    store.set(user.id, {
      id: user.id,
      name: user.name,
      avatar: DEFAULT_HOST_AVATAR,
      isSuperhost: false,
      responseRate: 100,
      joinedYear: new Date().getFullYear(),
    });
    return Promise.resolve();
  },

  findById(id) {
    return Promise.resolve(store.get(id) ?? null);
  },
};
