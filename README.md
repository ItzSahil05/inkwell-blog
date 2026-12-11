# ✦ Inkwell — AI-Built Blog with Free Supabase Database

> **My first web project** — built completely with AI and powered by a **$0/month** cloud PostgreSQL database on **Supabase**.

Inkwell is a lightweight, responsive blogging platform with no build tools, no frameworks, and no paid servers. It runs purely on static HTML, CSS, and JavaScript while connecting directly to a real cloud database and authentication system.

🌐 **GitHub Pages URL:** `https://itzsahil05.github.io/inkwell-blog/` *(enable in Repo Settings → Pages → `main` / `/ (root)`)*

---

## ✨ Features

- **Article Feed & Discovery** — Clean editorial card layout with instant keyword search and `#tag` filtering.
- **Markdown Reader & Live Preview** — Supports headings, bold/italic text, inline code, fenced code blocks, blockquotes, lists, and safe links.
- **Live Reader Comments & Likes** — Visitors can leave comments and like articles stored directly in PostgreSQL.
- **Built-in Admin Editor (`#/admin`)** — Protected by Supabase Auth (email & password) to create, edit, preview, publish, save as draft, or delete posts and moderate comments.
- **Light & Dark Mode** — One-click theme switcher saved in browser `localStorage`.
- **Automatic Local Demo Mode** — Clearing the Supabase credentials in `config.js` switches the site to browser `localStorage` so anyone can test it offline.

---

## 🛠️ Tech Stack ($0/month)

| Layer | Technology | Cost |
| :--- | :--- | :--- |
| **Frontend** | Vanilla HTML5, CSS3, ES6+ JavaScript | Free |
| **Database** | Supabase (PostgreSQL) | Free Tier |
| **Authentication** | Supabase Auth (Email + Password) | Free Tier |
| **Security** | PostgreSQL Row Level Security (RLS) | Built-in |
| **Hosting** | GitHub Pages (or Cloudflare Pages / Vercel) | Free |

---

## 🔒 Database & Security Design

The database schema (`supabase_schema.sql`) uses three tables with **Row Level Security (RLS)** enabled on every table:

- **`posts`** — Public readers can view published posts (`published = true`); only the authenticated admin can create, update, or delete posts.
- **`comments`** — Public readers can read and submit comments on published posts (with length validation); only the authenticated admin can delete comments.
- **`post_likes` + `increment_post_likes()`** — Readers can like published posts through an RLS-protected `SECURITY INVOKER` RPC function and an internal trigger in a non-exposed `private` schema that updates the post's like count safely.

---

## 📁 Project Structure

```text
.
├── index.html           # App shell (Feed, Article Reader, Comments, Admin Editor)
├── styles.css           # Responsive editorial styling & Light/Dark themes
├── config.js            # Site metadata and Supabase public URL / publishable key
├── app.js               # Supabase client integration, Markdown parser, router & UI
├── supabase_schema.sql  # Complete PostgreSQL schema, triggers, and RLS policies
├── .nojekyll            # Disables Jekyll processing on GitHub Pages
└── README.md            # Project documentation
```

---

## 🚀 Run Locally or Fork Your Own

### 1. Preview Locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser.

### 2. Connect Your Own Free Supabase Project

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the contents of `supabase_schema.sql`, and click **Run**.
3. Go to **Authentication → Providers → Email** and turn **OFF** *"Allow new users to sign up"* so visitors cannot register admin accounts.
4. Go to **Authentication → Users → Add user** and create your own admin email & password (with **Auto Confirm User** checked).
5. Copy your **Project URL** and **Publishable / Anon Key** from **Project Settings → API** into `config.js`.

### 3. Host Online for Free

Push the files to a public GitHub repository and enable **Settings → Pages → Deploy from a branch (`main` / root)** — or drag-and-drop the folder into Cloudflare Pages or Vercel.

---

*Built as a first step into full-stack web development with AI + Supabase.*
