/** The storage port is the library's; the app's callers import its types from here. */
export type { StorageProvider, UploadTarget } from "@mi/storage";

/** The file types the app itself uploads. */
export type UploadExtension = "svg" | "png" | "jpg" | "mp3" | "m4a";
