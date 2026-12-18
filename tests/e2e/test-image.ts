import sharp from "sharp";

/** A small valid PNG for upload tests. */
export const testPng = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: "#8ea8c4" } }).png().toBuffer();
