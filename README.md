# InviteMaker: personalised invitations with Cloudinary and React

InviteMaker is a React 19 + Vite app that turns one invitation design into a personalised image for every row of a CSV (names, dates, locations), using Cloudinary text overlays (`l_text` with `co_rgb`, `c_fit`, `fl_layer_apply` and compass gravity), `c_limit` resizing, `f_auto`/`q_auto` delivery, `c_fill` + `g_auto` thumbnails, and the Cloudinary Upload Widget with an unsigned `upload_preset`.

## Cloudinary features used

- `l_text` — renders the invitation text as an image layer; the font family, size, weight (`bold`), style (`italic`) and alignment (`left`/`center`/`right`) are encoded in the layer, e.g. `l_text:Georgia_48_bold_center:…`
- `co_rgb` — sets the text layer's colour from the colour picker, e.g. `co_rgb:1f2937`
- `c_fit` (on the text layer) — wraps long personalised text inside a fixed-width box instead of letting it run off the card
- `fl_layer_apply` — closes the text layer and applies its placement to the base image
- `g_north_west` / `g_north` / `g_north_east` with `x` / `y` — places the text block; the gravity follows the text alignment, so `x` is measured from the left edge, the centre, or the right edge respectively
- `c_limit` — caps the finished invite's longest edge (1080 px or 1600 px) after the text is placed, without ever upscaling
- `f_auto` — automatically serves WebP or AVIF based on the visitor's browser (used for share links and the editor preview)
- `f_jpg` / `f_png` / `f_webp` — fixed formats for downloaded files, so the file's extension always matches its contents
- `q_auto` — picks the lowest compression level that has no visible quality loss
- `c_fill` + `g_auto` — crops sidebar thumbnails to a fixed 3:4 size around the image's most important region
- `upload_preset` — an unsigned upload preset that lets the browser upload flyers without exposing an API secret
- Upload Widget (`createUploadWidget`) — Cloudinary's hosted upload UI for adding your own flyer designs
- `@cloudinary/url-gen` — builds every transformation URL in TypeScript instead of by string concatenation
- `@cloudinary/react` `AdvancedImage` with `lazyload()` and `placeholder()` — lazy-loads thumbnails and shows a low-quality blurred placeholder while they load

## Use cases

- You need to send many invitations, tickets, certificates or name badges that share one design but carry a different name, date or venue on each.
- You want personalised images generated on demand from a URL, so you can paste the link into an email or chat tool without storing thousands of files.
- You're learning how to position and style Cloudinary text overlays precisely, including wrapping, alignment and escaping user-supplied text.

## How it works

1. Pick a template (or upload your own flyer) in the left sidebar.
2. Type the invitation text in the right sidebar, using placeholders such as `{{name}}`, `{{date}}` and `{{location}}`. Then choose a font, colour, alignment, size and text-box width, and drag the text on the preview (or use the arrow keys) to position it.
3. Upload a CSV. A header row such as `name,date,location` maps columns to placeholders: a `First Name` column becomes `{{first_name}}`. A CSV with a single unlabelled column is treated as a list of names. ISO dates such as `2026-06-06` are written out as `Saturday, June 6, 2026`.
4. Click any row to preview it. Rows with a missing value (for example an empty date) are flagged and skipped rather than rendered with a gap.
5. Choose a download format and size, then click **Generate**. One recipient downloads a single image. Several recipients download `invites.zip`, which contains every image plus `links.csv` with a shareable `f_auto` URL for each person.

Long names are kept inside the design: text first wraps inside the text box, then shrinks (down to 40% of the chosen size) until it fits the "max lines" limit. The preview and the Cloudinary URL are computed from the same layout code, so what you see is what's generated. Use **Open the Cloudinary render of this preview** to check the server-side result.

## Requirements

- Node.js 22.12 or later. Node.js 26 LTS is recommended (see `.nvmrc`).
- A free Cloudinary account: [register here](https://cloudinary.com/users/register_free).

Tech stack: React 19, Vite 8, TypeScript 6, Tailwind CSS 4, ESLint 10, `@cloudinary/url-gen` 1.22, `@cloudinary/react` 1.14.

## Setup

1. Clone the repository:

   ```bash
   git clone git@github.com:cloudinary-devs/Cloudinary-ImageMaker-React.git
   cd Cloudinary-ImageMaker-React
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Find your cloud name. In the Cloudinary Console, open **Dashboard**; the cloud name appears at the top under **Product Environment**.

4. Create an unsigned upload preset:
   1. In the Console, go to **Settings** → **Upload** → **Upload presets** and click **Add upload preset**.
   2. Enter a preset name, for example `upload-images`.
   3. Set **Signing mode** to **Unsigned**.
   4. Set **Folder** to `flyers` (or any folder name you like).
   5. Under asset naming, turn on both **Use filename** and **Unique filename**.
   6. Click **Save**.

5. Upload the starter templates. In **Media Library**, create a folder named `templates` and upload images with the public IDs `templates/1` through `templates/6`. Upload `flyers/f7` through `flyers/f12` the same way, or edit the `TEMPLATES` and `SEED_FLYERS` lists in `src/LeftSideBar.tsx` to match your own images. Matching sample images are in the `public/` folder.

6. Configure the app. Copy the example environment file and fill in your values:

   ```bash
   cp .env.example .env.local
   ```

   ```bash
   VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name
   VITE_CLOUDINARY_UPLOAD_PRESET=upload-images
   VITE_CLOUDINARY_UPLOAD_FOLDER=flyers
   ```

   These values are public and ship to the browser. Never put your API secret in this file. If you skip this step, the app uses the read-only `invite-maker` demo cloud.

7. Start the development server and open the URL it prints (usually `http://localhost:5173`):

   ```bash
   npm run dev
   ```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs ESLint |
| `npm run typecheck` | Runs the TypeScript compiler without building |

## Project structure

| Path | Purpose |
| --- | --- |
| `src/lib/layout.ts` | Resolution-independent text layout: wrapping, auto-shrink, alignment → gravity/offset mapping |
| `src/lib/cloudinary.ts` | Cloudinary configuration and every transformation URL the app builds |
| `src/lib/personalization.ts` | CSV parsing, `{{placeholder}}` rendering, value normalisation and row validation |
| `src/lib/generate.ts` | Batch generation, download, ZIP and `links.csv` |
| `src/state/inviteMachine.ts` | The editor's state machine (template loading, editing, generating, done, error) |

## Further reading

- Blog post: [Smart Invites Made Easy: Automate With Cloudinary and React](https://cloudinary.com/blog/smart-invites-made-easy-automate-react)
- Cloudinary docs: [Text layers](https://cloudinary.com/documentation/layers#text_layer_options)
