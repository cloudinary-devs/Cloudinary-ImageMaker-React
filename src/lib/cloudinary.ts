import { Cloudinary, type CloudinaryImage } from "@cloudinary/url-gen";
import { source } from "@cloudinary/url-gen/actions/overlay";
import { format, quality } from "@cloudinary/url-gen/actions/delivery";
import { fill, limitFit } from "@cloudinary/url-gen/actions/resize";
import { text as textSource } from "@cloudinary/url-gen/qualifiers/source";
import { TextStyle } from "@cloudinary/url-gen/qualifiers/textStyle";
import { Position } from "@cloudinary/url-gen/qualifiers/position";
import { autoGravity, compass } from "@cloudinary/url-gen/qualifiers/gravity";
import { size as textFitSize } from "@cloudinary/url-gen/qualifiers/textFit";
import { auto as autoFormat, jpg, png, webp } from "@cloudinary/url-gen/qualifiers/format";
import { auto as autoQuality } from "@cloudinary/url-gen/qualifiers/quality";
import { sanitizeLayout, type ResolvedText, type TextLayout } from "./layout";

const env = import.meta.env;

export const CLOUD_NAME = env.VITE_CLOUDINARY_CLOUD_NAME || "invite-maker";
export const UPLOAD_PRESET = env.VITE_CLOUDINARY_UPLOAD_PRESET || "upload-images";
export const UPLOAD_FOLDER = env.VITE_CLOUDINARY_UPLOAD_FOLDER || "flyers";

/** Single shared instance; previously each component re-created its own on every render. */
export const cld = new Cloudinary({
  cloud: { cloudName: CLOUD_NAME },
  url: { secure: true, analytics: false },
});

export type DownloadFormat = "jpg" | "png" | "webp";

export interface OutputSettings {
  /** File format for downloads. Share links always use f_auto. */
  format: DownloadFormat;
  /**
   * Longest-edge cap (c_limit on both width and height) applied AFTER the
   * overlay; null keeps the original size. Bounding both matters: most
   * invitations are portrait, so a width-only cap often does nothing.
   */
  maxEdge: number | null;
}

export const DEFAULT_OUTPUT: OutputSettings = { format: "jpg", maxEdge: 1600 };

export const OUTPUT_SIZES: { label: string; value: number | null }[] = [
  { label: "1080 px — messaging & social", value: 1080 },
  { label: "1600 px — email", value: 1600 },
  { label: "Original size — print", value: null },
];

const FORMATS = { jpg, png, webp } as const;

/** Sidebar thumbnail: cropped around the subject, modern format, compressed. */
export function thumbnail(publicId: string): CloudinaryImage {
  return cld
    .image(publicId)
    .resize(fill().width(240).height(320).gravity(autoGravity()))
    .delivery(format(autoFormat()))
    .delivery(quality(autoQuality()));
}

/**
 * Editor background. Same pixel dimensions as the original (so naturalWidth /
 * naturalHeight define the layout coordinate space) but served as AVIF/WebP.
 */
export function editorImage(publicId: string): CloudinaryImage {
  return cld.image(publicId).delivery(format(autoFormat())).delivery(quality(autoQuality()));
}

/**
 * Build the personalised invite.
 *
 * Transformation order matters: the text layer is placed in original-image
 * coordinates first, and only then is the composite resized. Resizing first
 * would invalidate every offset.
 */
export function inviteImage(
  publicId: string,
  rawLayout: TextLayout,
  resolved: ResolvedText,
  output: { format: DownloadFormat | "auto"; maxEdge: number | null },
): CloudinaryImage {
  const layout = sanitizeLayout(rawLayout); // this is the boundary to the URL: never trust input
  const img = cld.image(publicId);
  const text = resolved.lines.join("\n");

  if (text.trim()) {
    const style = new TextStyle(layout.fontFamily, resolved.fontSizePx)
      .fontWeight(layout.fontWeight)
      .textAlignment(layout.align);
    if (layout.fontStyle === "italic") style.fontStyle("italic");

    img.overlay(
      source(
        textSource(text, style)
          .textColor(layout.color)
          // Safety net: if server metrics are wider than the browser's, wrap
          // inside the box instead of running off the card.
          .textFit(textFitSize(Math.round(resolved.boxWidth))),
      ).position(
        new Position()
          .gravity(compass(resolved.gravity))
          .offsetX(resolved.offsetX)
          .offsetY(resolved.offsetY),
      ),
    );
  }

  if (output.maxEdge) img.resize(limitFit().width(output.maxEdge).height(output.maxEdge));
  img
    .delivery(format(output.format === "auto" ? autoFormat() : FORMATS[output.format]()))
    .delivery(quality(autoQuality()));
  return img;
}

/**
 * Serialise to a URL. url-gen leaves "#" unescaped inside text layers, which
 * the browser treats as a fragment — "Suite #4" would silently cut the URL and
 * drop the overlay. Cloudinary URLs never carry fragments, so escape them all.
 */
export function toSafeUrl(img: CloudinaryImage): string {
  return img.toURL().replace(/#/g, "%23");
}
