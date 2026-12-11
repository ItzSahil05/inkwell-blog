# Inkwell — Free Static Blog with Free Cloud Database

A complete, zero-cost blog website built with plain HTML, CSS, and JavaScript, backed by **Supabase** (free PostgreSQL + Auth).

No build tools, no Node.js required, and **$0/month** to host.

## Files in This Folder

- `index.html` — Blog home feed, single article view, comments, and admin editor
- `styles.css` — Responsive light/dark theme styling
- `config.js` — Site title, author name, and Supabase credentials
- `app.js` — Blog reader, Markdown renderer, comments/likes, and admin CMS
- `supabase_schema.sql` — PostgreSQL tables, RLS security policies, and starter post

---

## 1. Preview Locally Right Now (Local Demo Mode)

Before connecting a cloud database, the site automatically runs in **Local Demo Mode** (saving posts and comments in your browser's `localStorage`).

Run a local static server from inside the `project` folder:

```bash
cd /home/linux/download2/project
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

---

## 2. Connect Your Free Supabase Database (5 Minutes)

1. **Create a free Supabase account & project** at [supabase.com](https://supabase.com) (free tier includes 500 MB PostgreSQL database and 50,000 monthly active auth users — no credit card needed).
2. **Create the tables & security policies:**
   - Open your Supabase project → **SQL Editor** → **New Query**
   - Copy the entire contents of `supabase_schema.sql` and click **Run**
3. **Create your Admin login (and lock signups):**
   - Go to **Authentication → Providers → Email** and turn **OFF** *"Allow new users to sign up"* (so visitors cannot create admin accounts)
   - Go to **Authentication → Users → Add user → Create new user** and enter your own email & password (check **Auto Confirm User**)
4. **Paste your keys into `config.js`:**
   - Go to **Project Settings → API** (or **Data API** / **API Keys**)
   - Copy **Project URL** and **anon public** key into `config.js`:

```js
window.BLOG_CONFIG = {
  SITE_TITLE: "Inkwell",
  SITE_TAGLINE: "Thoughts, notes, and stories powered by a free cloud database.",
  AUTHOR_NAME: "Your Name",
  SUPABASE_URL: "https://your-project-id.supabase.co",
  SUPABASE_ANON_KEY: "your-anon-public-key"
};
```

5. Reload the site — the badge in the header will switch from **Local Demo** to **Live Supabase**.

---

## 3. Deploy Online for Free ($0/forever)

Because this is a pure static site (`index.html`, `styles.css`, `config.js`, `app.js`), you can host it free on any static host:

### Option A: Cloudflare Pages (drag-and-drop or Git)
1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages**
2. Upload the `project` folder (make sure `supabase_schema.sql` and `README.md` are optional or excluded if desired, though neither holds secrets)
3. Deploy — you get a free `*.pages.dev` HTTPS URL immediately.

### Option B: GitHub Pages
1. Push the contents of `project/` to a GitHub repository.
2. Go to **Repository → Settings → Pages → Source: Deploy from a branch (`main` / root)**.
3. Your site goes live at `https://<username>.github.io/<repo>/`.

### Option C: Vercel
1. Go to [vercel.com](https://vercel.com) → **Add New Project** → import your Git repo (no build command needed; output directory is `.`).
