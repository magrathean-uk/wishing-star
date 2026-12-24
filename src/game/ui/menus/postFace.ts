/**
 * The picture beside a note in "Your post": the face of whoever wrote it. A menu picture loads on demand; the
 * mailbox is a picture of the world, which may not be loaded indoors and then showed as a plain square.
 */
export const postFace = (note: { day: number; from: string }): string => `face_${note.day ? 'dad' : note.from}`;
