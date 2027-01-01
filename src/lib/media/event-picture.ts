/** Event pictures uploaded by members are stored on the event as the address of our own media route. */
export const eventPicturePath = (id: string) => `/api/media/${id}`;
export const eventPictureId = (url: string | null | undefined) => /^\/api\/media\/([a-z0-9]{10,40})$/.exec(url ?? "")?.[1] ?? null;
