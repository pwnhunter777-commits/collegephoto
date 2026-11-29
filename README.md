# College Department-wise Photo Gallery & Camera Upload System

A responsive, mobile-first College Photo Gallery and Camera Upload System built with **React, Vite, Tailwind CSS, Lucide React, Express, and a built-in SQLite database**.

---

## 1. Application Flow (4 Pages)

1. **Page 1 — Home Page**:
   - Displays the **ADD IMAGE** button above the 5 clickable department cards:
     - `BPT 1st Year`
     - `BPT 2nd Year`
     - `BPT 3rd Year`
     - `BPT 4th Year`
     - `Staffs`
   - Each card shows the department name, live photo count, and latest photo preview.
2. **Page 2 — Department Gallery** *(View Only)*:
   - Opens when clicking any department card.
   - Displays photos for that department sorted newest first, with full-screen lightbox (Previous/Next navigation, metadata, and Download).
   - Contains strictly no upload controls.
3. **Page 3 — Uploader Details**:
   - Opens when clicking **ADD IMAGE** on Page 1.
   - Collects **Student / Staff Name** and **Department Name**, remembering them in `localStorage` for subsequent visits.
4. **Page 4 — Camera & Photo Upload**:
   - Provides up to **4 independent photo slots** using rear-camera capture (`capture="environment"`) with device gallery fallback.
   - Requires a photo title for each captured photo and provides **Retake**, **Edit Title**, and **Remove** controls per photo.
   - Validates all inputs, prevents duplicate submissions, shows upload progress, and routes immediately to the department gallery upon completion.

- **Admin Management Modal**: Accessible from the **Admin** link in the footer. Verified on the backend before allowing filtering and permanent deletion of photos from both the SQLite database and stored files.

---

## 2. Database & File Storage

The Express server (`server.ts`) manages persistence automatically using Node's built-in SQLite database (`./storage/gallery.db`) and department-organized image folders (`./storage/uploads/<department>/`):

- **`photos` table**: `image_id`, `image_name`, `uploader_name`, `department`, `image_url`, `upload_date`, `upload_time`, `file_name`, `created_at_iso`
- **`submissions` table**: Tracks `submission_id` values to prevent duplicate uploads
- **`admin_auth` table**: Stores hashed admin credentials (`scrypt`) if `ADMIN_PASSWORD` is not configured in environment variables

---

## 3. Running Locally & Hosting

Copy `.env.example` to `.env` and optionally set an admin password:

```env
ADMIN_PASSWORD="YOUR_ADMIN_PASSWORD"
```

> If `ADMIN_PASSWORD` is left empty, opening **Admin** in the footer lets you set a first-time admin password securely.

Install dependencies and start the server:

```bash
npm install
npm run dev
```

For production:

```bash
npm run build
npm start
```

Open `http://localhost:3000`.

> **Note on Vercel Serverless Hosting:** Photos are compressed and uploaded one by one to stay under Vercel's 4.5 MB request payload limit. Because Vercel's built-in `/tmp` filesystem is temporary across serverless instances and cold starts, run `npm start` on a persistent Node host (or attach persistent object/database storage) for permanent multi-device photo retention.

---

## 4. Mobile & Desktop Testing Guide

### Mobile (Android Chrome & iOS Safari)
1. Open the deployed HTTPS URL on your phone (camera capture requires HTTPS on non-localhost origins).
2. Tap **ADD IMAGE** → verify **Student / Staff Name** and **Department Name** validate and remember values via `localStorage` on your next visit.
3. Tap **OK** → tap **Capture Photo 1**:
   - Verify the rear camera opens directly (`capture="environment"`).
   - Capture a photo, enter a title (e.g. `Sports Day`), and test **Retake**, **Edit Title**, and **Remove**.
   - Add up to 4 photos; confirm the counter stops at `4/4 Photos` and **Add Another Photo** hides.
4. Tap **SUBMIT PHOTOS** → verify progress bar completes, duplicate clicks are blocked, and Page 2 opens showing the uploaded photo immediately.
5. Open a photo in Page 2 to test Lightbox Next/Previous navigation and **Download**.

### Desktop
1. Open on a `1440px` desktop browser and test the 5-column department card grid on Page 1.
2. On Page 4, click **Capture Photo** or **Choose image from device gallery** to pick local images.
3. Click **Admin** in the footer, sign in, filter by department, and delete a test photo; verify it is removed from both the gallery UI and the SQLite database.
