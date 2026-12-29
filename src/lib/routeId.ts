const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id out of a page's address, in small letters as the app holds every id: a link retyped in capitals opens the same thing. */
export const routeId = <T extends string | undefined>(id: T): T => (id && UUID.test(id) ? id.toLowerCase() as T : id);
