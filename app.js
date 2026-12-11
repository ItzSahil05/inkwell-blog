(() => {
  "use strict";

  const cfg = Object.assign(
    {
      SITE_TITLE: "Inkwell",
      SITE_TAGLINE: "Thoughts, notes, and stories powered by a free cloud database.",
      AUTHOR_NAME: "Site Author",
      SUPABASE_URL: "",
      SUPABASE_ANON_KEY: ""
    },
    window.BLOG_CONFIG || {}
  );

  const DEMO_POSTS_KEY = "inkwell_demo_posts_v1";
  const DEMO_COMMENTS_KEY = "inkwell_demo_comments_v1";
  const DEMO_ADMIN_KEY = "inkwell_demo_admin_v1";
  const LIKED_POSTS_KEY = "inkwell_liked_posts_v1";
  const THEME_KEY = "inkwell_theme_v1";

  const state = {
    isSupabase: Boolean(cfg.SUPABASE_URL.trim() && cfg.SUPABASE_ANON_KEY.trim()),
    supabase: null,
    user: null,
    demoAdmin: sessionStorage.getItem(DEMO_ADMIN_KEY) === "1",
    posts: [],
    commentCounts: {},
    activeTag: "all",
    searchQuery: "",
    currentPost: null,
    currentComments: [],
    editingPostId: null,
    slugTouched: false
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const el = {
    siteTitle: $("site-title"),
    heroTitle: $("hero-title"),
    heroAuthor: $("hero-author"),
    mastheadDate: $("masthead-date"),
    siteTagline: $("site-tagline"),
    footerCopy: $("footer-copy"),
    modeBadge: $("mode-badge"),
    themeToggle: $("theme-toggle"),
    themeIcon: $("theme-icon"),
    adminNavBtn: $("admin-nav-btn"),
    readingProgress: $("reading-progress"),
    toast: $("toast"),

    feedView: $("feed-view"),
    postView: $("post-view"),
    adminView: $("admin-view"),

    searchInput: $("search-input"),
    tagFilters: $("tag-filters"),
    postsStatus: $("posts-status"),
    featuredPost: $("featured-post"),
    postsSectionHead: $("posts-section-head"),
    postsGrid: $("posts-grid"),
    emptyState: $("empty-state"),

    backToFeedBtn: $("back-to-feed-btn"),
    editCurrentPostBtn: $("edit-current-post-btn"),
    articleCoverWrap: $("article-cover-wrap"),
    articleCover: $("article-cover"),
    articleTags: $("article-tags"),
    articleTitle: $("article-title"),
    articleAuthorBadge: $("article-author-badge"),
    articleDate: $("article-date"),
    articleReadtime: $("article-readtime"),
    articleBody: $("article-body"),
    likeBtn: $("like-btn"),
    likeCount: $("like-count"),
    shareBtn: $("share-btn"),

    commentsCount: $("comments-count"),
    commentForm: $("comment-form"),
    commentAuthor: $("comment-author"),
    commentBody: $("comment-body"),
    commentSubmitBtn: $("comment-submit-btn"),
    commentsList: $("comments-list"),

    adminBackBtn: $("admin-back-btn"),
    adminSignoutBtn: $("admin-signout-btn"),
    adminLoginPanel: $("admin-login-panel"),
    authModeHelp: $("auth-mode-help"),
    supabaseLoginForm: $("supabase-login-form"),
    loginEmail: $("login-email"),
    loginPassword: $("login-password"),
    demoLoginBox: $("demo-login-box"),
    demoEnterBtn: $("demo-enter-btn"),
    demoResetBtn: $("demo-reset-btn"),

    adminDashboard: $("admin-dashboard"),
    adminUserLabel: $("admin-user-label"),
    newPostBtn: $("new-post-btn"),
    adminPostsList: $("admin-posts-list"),
    editorHeading: $("editor-heading"),
    tabWrite: $("tab-write"),
    tabPreview: $("tab-preview"),
    postEditorForm: $("post-editor-form"),
    postId: $("post-id"),
    postTitle: $("post-title"),
    postSlug: $("post-slug"),
    postTags: $("post-tags"),
    postExcerpt: $("post-excerpt"),
    postCover: $("post-cover"),
    postContent: $("post-content"),
    writePane: $("write-pane"),
    previewPane: $("preview-pane"),
    editorWordCount: $("editor-word-count"),
    postPublished: $("post-published"),
    deletePostBtn: $("delete-post-btn"),
    savePostBtn: $("save-post-btn")
  };

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHttpUrl(raw) {
    if (!raw) return "";
    try {
      const parsed = new URL(raw.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  }

  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `post-${Date.now()}`;
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    } catch {
      return "";
    }
  }

  function estimateReadTime(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.ceil(words / 200))} min read`;
  }

  function isAdminAuthenticated() {
    return state.isSupabase ? Boolean(state.user) : state.demoAdmin;
  }

  let toastTimer = null;
  function showToast(message, isError = false) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.toggle("error", isError);
    el.toast.hidden = false;
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 3400);
  }

  function getLikedSet() {
    try {
      return new Set(JSON.parse(localStorage.getItem(LIKED_POSTS_KEY) || "[]"));
    } catch {
      return new Set();
    }
  }

  function saveLikedSet(set) {
    localStorage.setItem(LIKED_POSTS_KEY, JSON.stringify([...set]));
  }

  // Safe Markdown-lite renderer (escapes all HTML before formatting)
  function renderMarkdown(rawText) {
    const text = String(rawText || "").replace(/\r\n/g, "\n");
    const codeBlocks = [];
    const withPlaceholders = text.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre>`);
      return `\n@@CODEBLOCK_${idx}@@\n`;
    });

    const formatInline = (line) => {
      let out = escapeHtml(line);
      out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
      out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
        const cleanUrl = safeHttpUrl(url);
        return cleanUrl
          ? `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`
          : label;
      });
      return out;
    };

    const lines = withPlaceholders.split("\n");
    const html = [];
    let listType = null;
    let paragraph = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        html.push(`<p>${formatInline(paragraph.join(" "))}</p>`);
        paragraph = [];
      }
    };

    const closeList = () => {
      if (listType) {
        html.push(listType === "ul" ? "</ul>" : "</ol>");
        listType = null;
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();

      const codeMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
      if (codeMatch) {
        flushParagraph();
        closeList();
        html.push(codeBlocks[Number(codeMatch[1])]);
        continue;
      }

      if (!trimmed) {
        flushParagraph();
        closeList();
        continue;
      }

      if (/^###\s+/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push(`<h3>${formatInline(trimmed.replace(/^###\s+/, ""))}</h3>`);
      } else if (/^##\s+/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push(`<h2>${formatInline(trimmed.replace(/^##\s+/, ""))}</h2>`);
      } else if (/^#\s+/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push(`<h1>${formatInline(trimmed.replace(/^#\s+/, ""))}</h1>`);
      } else if (/^>\s+/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push(`<blockquote>${formatInline(trimmed.replace(/^>\s+/, ""))}</blockquote>`);
      } else if (/^[-*]\s+/.test(trimmed)) {
        flushParagraph();
        if (listType !== "ul") {
          closeList();
          html.push("<ul>");
          listType = "ul";
        }
        html.push(`<li>${formatInline(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
      } else if (/^\d+\.\s+/.test(trimmed)) {
        flushParagraph();
        if (listType !== "ol") {
          closeList();
          html.push("<ol>");
          listType = "ol";
        }
        html.push(`<li>${formatInline(trimmed.replace(/^\d+\.\s+/, ""))}</li>`);
      } else {
        closeList();
        paragraph.push(trimmed);
      }
    }

    flushParagraph();
    closeList();
    return html.join("\n");
  }

  // ---------------------------------------------------------------------------
  // Demo Seed & Storage Layer
  // ---------------------------------------------------------------------------
  function seedDemoIfNeeded() {
    if (localStorage.getItem(DEMO_POSTS_KEY)) return;
    const now = Date.now();
    const post1Id = "demo-post-1";
    const post2Id = "demo-post-2";

    const starterPosts = [
      {
        id: post1Id,
        title: "Welcome to Your Free Cloud Blog",
        slug: "welcome-to-your-free-cloud-blog",
        excerpt: "A complete, zero-cost blog with live comments, likes, search, and a built-in Markdown admin editor.",
        content: [
          "## How This Site Works",
          "",
          "Right now you are viewing **Local Demo Mode**, which saves articles and comments directly in your browser's `localStorage` so you can test everything immediately.",
          "",
          "### Features Included",
          "- Full **Markdown** article editor with live preview",
          "- Reader **comments** and **like counter**",
          "- Tag filtering, instant search, and Dark/Light theme",
          "- Ready-to-deploy static files for **GitHub Pages**, **Cloudflare Pages**, or **Vercel**",
          "",
          "> When you're ready to go live for $0/month, paste your free Supabase URL and anon key into `config.js`.",
          "",
          "```sql",
          "-- Everything runs on free Postgres + Row Level Security",
          "SELECT title, published, likes FROM posts;",
          "```"
        ].join("\n"),
        tags: ["welcome", "guide", "free-stack"],
        cover_url: "",
        published: true,
        likes: 12,
        created_at: new Date(now - 86400000 * 2).toISOString(),
        updated_at: new Date(now - 86400000 * 2).toISOString()
      },
      {
        id: post2Id,
        title: "Deploying Static Sites with a Free Postgres Database",
        slug: "deploying-static-sites-with-free-postgres",
        excerpt: "Why static frontends paired with Supabase Free Tier give you speed, security, and zero monthly bills.",
        content: [
          "## Zero Backend Maintenance",
          "",
          "Traditional blogs need a server, database hosting, and security patches. By pairing plain HTML/CSS/JS with **Supabase**, your browser talks directly to PostgreSQL over HTTPS.",
          "",
          "1. Static files host for free on Cloudflare Pages, Vercel, or GitHub Pages.",
          "2. PostgreSQL Row Level Security protects your posts so only you can edit or delete.",
          "3. Readers can still post comments and like articles safely.",
          "",
          "Try clicking **Admin** in the top navigation to edit this post or write your own!"
        ].join("\n"),
        tags: ["architecture", "supabase"],
        cover_url: "",
        published: true,
        likes: 7,
        created_at: new Date(now - 86400000).toISOString(),
        updated_at: new Date(now - 86400000).toISOString()
      }
    ];

    const starterComments = [
      {
        id: "demo-comment-1",
        post_id: post1Id,
        author_name: "Alex",
        body: "Clean layout and super fast! Love that dark mode and Markdown preview work out of the box.",
        created_at: new Date(now - 3600000 * 5).toISOString()
      }
    ];

    localStorage.setItem(DEMO_POSTS_KEY, JSON.stringify(starterPosts));
    localStorage.setItem(DEMO_COMMENTS_KEY, JSON.stringify(starterComments));
  }

  function loadDemoPosts() {
    seedDemoIfNeeded();
    return JSON.parse(localStorage.getItem(DEMO_POSTS_KEY) || "[]");
  }

  function saveDemoPosts(posts) {
    localStorage.setItem(DEMO_POSTS_KEY, JSON.stringify(posts));
  }

  function loadDemoComments() {
    seedDemoIfNeeded();
    return JSON.parse(localStorage.getItem(DEMO_COMMENTS_KEY) || "[]");
  }

  function saveDemoComments(comments) {
    localStorage.setItem(DEMO_COMMENTS_KEY, JSON.stringify(comments));
  }

  // ---------------------------------------------------------------------------
  // Supabase SDK Loader & Data API
  // ---------------------------------------------------------------------------
  function loadSupabaseSdk() {
    if (window.supabase?.createClient) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Failed to load Supabase JS SDK."));
      document.head.appendChild(script);
    });
  }

  async function initBackend() {
    if (!state.isSupabase) {
      seedDemoIfNeeded();
      return;
    }
    await loadSupabaseSdk();
    state.supabase = window.supabase.createClient(cfg.SUPABASE_URL.trim(), cfg.SUPABASE_ANON_KEY.trim());
    const { data } = await state.supabase.auth.getSession();
    state.user = data?.session?.user || null;
    state.supabase.auth.onAuthStateChange((_event, session) => {
      state.user = session?.user || null;
      updateHeaderAuthState();
      if (location.hash === "#/admin") {
        renderAdminView();
      }
    });
  }

  const db = {
    async fetchPosts() {
      if (!state.isSupabase) {
        const posts = loadDemoPosts().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const comments = loadDemoComments();
        const counts = {};
        for (const c of comments) {
          counts[c.post_id] = (counts[c.post_id] || 0) + 1;
        }
        state.commentCounts = counts;
        return isAdminAuthenticated() ? posts : posts.filter((p) => p.published);
      }

      let query = state.supabase
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false });
      if (!isAdminAuthenticated()) {
        query = query.eq("published", true);
      }
      const { data, error } = await query;
      if (error) throw error;

      const { data: commentRows } = await state.supabase.from("comments").select("post_id");
      const counts = {};
      for (const row of commentRows || []) {
        counts[row.post_id] = (counts[row.post_id] || 0) + 1;
      }
      state.commentCounts = counts;
      return data || [];
    },

    async fetchComments(postId) {
      if (!state.isSupabase) {
        return loadDemoComments()
          .filter((c) => c.post_id === postId)
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      }
      const { data, error } = await state.supabase
        .from("comments")
        .select("*")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },

    async addComment(postId, authorName, body) {
      if (!state.isSupabase) {
        const comments = loadDemoComments();
        const item = {
          id: `demo-c-${Date.now()}`,
          post_id: postId,
          author_name: authorName,
          body,
          created_at: new Date().toISOString()
        };
        comments.push(item);
        saveDemoComments(comments);
        return item;
      }
      const { data, error } = await state.supabase
        .from("comments")
        .insert({ post_id: postId, author_name: authorName, body })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteComment(commentId) {
      if (!state.isSupabase) {
        saveDemoComments(loadDemoComments().filter((c) => c.id !== commentId));
        return;
      }
      const { error } = await state.supabase.from("comments").delete().eq("id", commentId);
      if (error) throw error;
    },

    async likePost(postId) {
      if (!state.isSupabase) {
        const posts = loadDemoPosts();
        const target = posts.find((p) => p.id === postId);
        if (!target) return 0;
        target.likes = (target.likes || 0) + 1;
        saveDemoPosts(posts);
        return target.likes;
      }
      const { data, error } = await state.supabase.rpc("increment_post_likes", {
        target_post_id: postId
      });
      if (error) throw error;
      return data;
    },

    async savePost(payload, existingId) {
      if (!state.isSupabase) {
        const posts = loadDemoPosts();
        const now = new Date().toISOString();
        if (existingId) {
          const idx = posts.findIndex((p) => p.id === existingId);
          if (idx === -1) throw new Error("Post not found.");
          if (posts.some((p) => p.slug === payload.slug && p.id !== existingId)) {
            throw new Error("That URL slug is already used by another post.");
          }
          posts[idx] = { ...posts[idx], ...payload, updated_at: now };
          saveDemoPosts(posts);
          return posts[idx];
        }
        if (posts.some((p) => p.slug === payload.slug)) {
          throw new Error("That URL slug already exists. Choose a different slug.");
        }
        const created = {
          id: `demo-p-${Date.now()}`,
          ...payload,
          likes: 0,
          created_at: now,
          updated_at: now
        };
        posts.unshift(created);
        saveDemoPosts(posts);
        return created;
      }

      if (existingId) {
        const { data, error } = await state.supabase
          .from("posts")
          .update(payload)
          .eq("id", existingId)
          .select()
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await state.supabase
        .from("posts")
        .insert({ ...payload, author_id: state.user?.id || null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deletePost(postId) {
      if (!state.isSupabase) {
        saveDemoPosts(loadDemoPosts().filter((p) => p.id !== postId));
        saveDemoComments(loadDemoComments().filter((c) => c.post_id !== postId));
        return;
      }
      const { error } = await state.supabase.from("posts").delete().eq("id", postId);
      if (error) throw error;
    }
  };

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function applyBrandingAndTheme() {
    document.title = `${cfg.SITE_TITLE} — Editorial Blog`;
    el.siteTitle.textContent = cfg.SITE_TITLE;
    el.heroTitle.textContent = cfg.SITE_TITLE;
    el.heroAuthor.textContent = `By ${cfg.AUTHOR_NAME}`;
    el.mastheadDate.textContent = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric"
    });
    el.siteTagline.textContent = cfg.SITE_TAGLINE;
    el.footerCopy.textContent = `${cfg.SITE_TITLE} · Independent Journal`;

    el.modeBadge.textContent = state.isSupabase ? "Live Supabase" : "Local Demo";
    el.modeBadge.classList.toggle("live", state.isSupabase);

    const savedTheme = localStorage.getItem(THEME_KEY) || "light";
    setTheme(savedTheme);
  }

  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    el.themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    localStorage.setItem(THEME_KEY, theme);
  }

  function updateHeaderAuthState() {
    const authed = isAdminAuthenticated();
    el.adminNavBtn.textContent = authed ? "Write / Manage" : "Admin";
    el.adminSignoutBtn.hidden = !authed;
  }

  function showView(name) {
    el.feedView.hidden = name !== "feed";
    el.postView.hidden = name !== "post";
    el.adminView.hidden = name !== "admin";
    el.readingProgress.hidden = name !== "post";
    if (name !== "post") {
      el.readingProgress.style.width = "0%";
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function updateReadingProgress() {
    if (el.postView.hidden) return;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
    el.readingProgress.style.width = `${pct}%`;
  }

  function createAuthorBadge(authorName) {
    const badge = document.createElement("span");
    badge.className = "author-badge";

    const avatar = document.createElement("span");
    avatar.className = "author-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = (String(authorName || "A").trim()[0] || "A").toUpperCase();

    const name = document.createElement("span");
    name.textContent = authorName;

    badge.append(avatar, name);
    return badge;
  }

  function appendTagChips(container, tags, limit = 6) {
    container.innerHTML = "";
    for (const tag of (tags || []).slice(0, limit)) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = `#${tag}`;
      container.appendChild(chip);
    }
  }

  function bindCardNavigation(node, slug) {
    node.tabIndex = 0;
    node.setAttribute("role", "link");
    const openPost = () => {
      location.hash = `#/post/${encodeURIComponent(slug)}`;
    };
    node.addEventListener("click", openPost);
    node.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openPost();
      }
    });
  }

  function renderTagFilters(posts) {
    const publishedPosts = posts.filter((p) => p.published);
    const tagSet = new Set();
    for (const p of publishedPosts) {
      for (const t of p.tags || []) {
        if (t) tagSet.add(t);
      }
    }

    el.tagFilters.innerHTML = "";
    const tags = ["all", ...[...tagSet].sort()];
    for (const tag of tags) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tag-pill${state.activeTag === tag ? " active" : ""}`;
      btn.textContent = tag === "all" ? "All" : `#${tag}`;
      btn.addEventListener("click", () => {
        state.activeTag = tag;
        renderFeed();
      });
      el.tagFilters.appendChild(btn);
    }
  }

  function renderFeaturedCard(post) {
    const card = document.createElement("article");
    card.className = "featured-card";
    bindCardNavigation(card, post.slug);

    const media = document.createElement("div");
    media.className = "featured-media";

    const coverUrl = safeHttpUrl(post.cover_url);
    if (coverUrl) {
      const img = document.createElement("img");
      img.src = coverUrl;
      img.alt = post.title;
      media.appendChild(img);
    }

    const label = document.createElement("span");
    label.className = "featured-label";
    label.textContent = "Featured Story";
    media.appendChild(label);

    const content = document.createElement("div");
    content.className = "featured-content";

    const top = document.createElement("div");
    if (post.tags && post.tags.length) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "card-tags";
      appendTagChips(tagsRow, post.tags, 4);
      top.appendChild(tagsRow);
    }

    const title = document.createElement("h2");
    title.className = "featured-title";
    title.textContent = post.title;

    const excerpt = document.createElement("p");
    excerpt.className = "featured-excerpt";
    excerpt.textContent = post.excerpt || `${post.content.slice(0, 180)}...`;
    top.append(title, excerpt);

    const footer = document.createElement("div");
    footer.className = "featured-footer";

    const author = createAuthorBadge(cfg.AUTHOR_NAME);

    const stats = document.createElement("div");
    stats.className = "featured-stats";
    const commentCount = state.commentCounts[post.id] || 0;
    stats.textContent = `${formatDate(post.created_at)} · ${estimateReadTime(post.content)} · ♥ ${post.likes || 0} · 💬 ${commentCount}`;

    const cta = document.createElement("span");
    cta.className = "read-cta";
    cta.textContent = "Read story →";

    footer.append(author, stats, cta);
    content.append(top, footer);
    card.append(media, content);
    return card;
  }

  function renderPostCard(post) {
    const card = document.createElement("article");
    card.className = "post-card";
    bindCardNavigation(card, post.slug);

    const coverUrl = safeHttpUrl(post.cover_url);
    if (coverUrl) {
      const img = document.createElement("img");
      img.className = "card-cover";
      img.src = coverUrl;
      img.alt = post.title;
      img.loading = "lazy";
      card.appendChild(img);
    } else {
      const banner = document.createElement("div");
      banner.className = "card-editorial-banner";
      if (post.tags && post.tags.length) {
        const chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = `#${post.tags[0]}`;
        banner.appendChild(chip);
      }
      card.appendChild(banner);
    }

    const body = document.createElement("div");
    body.className = "card-body";

    if (post.tags && post.tags.length) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "card-tags";
      appendTagChips(tagsRow, post.tags, 3);
      body.appendChild(tagsRow);
    }

    const title = document.createElement("h2");
    title.className = "card-title";
    title.textContent = post.title;
    body.appendChild(title);

    const excerpt = document.createElement("p");
    excerpt.className = "card-excerpt";
    excerpt.textContent = post.excerpt || `${post.content.slice(0, 130)}...`;
    body.appendChild(excerpt);

    const meta = document.createElement("div");
    meta.className = "card-meta";

    const author = createAuthorBadge(cfg.AUTHOR_NAME);

    const right = document.createElement("span");
    right.className = "card-meta-right";
    const commentCount = state.commentCounts[post.id] || 0;
    right.textContent = `${estimateReadTime(post.content)} · ♥ ${post.likes || 0} · 💬 ${commentCount}`;

    meta.append(author, right);
    body.appendChild(meta);
    card.appendChild(body);
    return card;
  }

  function renderFeed() {
    const published = state.posts.filter((p) => p.published);
    renderTagFilters(state.posts);

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = published.filter((p) => {
      const matchesTag = state.activeTag === "all" || (p.tags || []).includes(state.activeTag);
      if (!matchesTag) return false;
      if (!q) return true;
      const haystack = [p.title, p.excerpt, p.content, ...(p.tags || [])].join(" ").toLowerCase();
      return haystack.includes(q);
    });

    el.featuredPost.innerHTML = "";
    el.postsGrid.innerHTML = "";
    el.emptyState.hidden = filtered.length > 0;

    const showFeatured = state.activeTag === "all" && !q && filtered.length > 0;
    el.featuredPost.hidden = !showFeatured;

    const gridPosts = showFeatured ? filtered.slice(1) : filtered;
    el.postsSectionHead.hidden = !(showFeatured && gridPosts.length > 0);

    if (showFeatured) {
      el.featuredPost.appendChild(renderFeaturedCard(filtered[0]));
    }

    for (const post of gridPosts) {
      el.postsGrid.appendChild(renderPostCard(post));
    }
  }

  async function renderPostDetail(slug) {
    const post = state.posts.find((p) => p.slug === slug);
    if (!post) {
      showToast("Article not found.", true);
      location.hash = "#/";
      return;
    }

    state.currentPost = post;
    showView("post");

    const coverUrl = safeHttpUrl(post.cover_url);
    el.articleCoverWrap.hidden = !coverUrl;
    if (coverUrl) {
      el.articleCover.src = coverUrl;
      el.articleCover.alt = post.title;
    }

    appendTagChips(el.articleTags, post.tags, 10);

    el.articleTitle.textContent = post.title;
    el.articleAuthorBadge.innerHTML = "";
    el.articleAuthorBadge.appendChild(createAuthorBadge(cfg.AUTHOR_NAME));
    el.articleDate.textContent = formatDate(post.created_at);
    el.articleReadtime.textContent = estimateReadTime(post.content);
    el.articleBody.innerHTML = renderMarkdown(post.content);

    const liked = getLikedSet().has(post.id);
    el.likeBtn.classList.toggle("liked", liked);
    el.likeCount.textContent = String(post.likes || 0);
    el.editCurrentPostBtn.hidden = !isAdminAuthenticated();
    updateReadingProgress();

    await refreshComments(post.id);
  }

  async function refreshComments(postId) {
    el.commentsList.innerHTML = `<p class="muted">Loading comments...</p>`;
    try {
      const comments = await db.fetchComments(postId);
      state.currentComments = comments;
      state.commentCounts[postId] = comments.length;
      el.commentsCount.textContent = String(comments.length);
      el.commentsList.innerHTML = "";

      if (!comments.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No comments yet. Be the first to share a thought!";
        el.commentsList.appendChild(empty);
        return;
      }

      const isAdmin = isAdminAuthenticated();
      for (const c of comments) {
        const card = document.createElement("div");
        card.className = "comment-card";

        const head = document.createElement("div");
        head.className = "comment-head";

        const left = document.createElement("div");
        const author = document.createElement("span");
        author.className = "comment-author";
        author.textContent = c.author_name;
        const date = document.createElement("span");
        date.className = "muted";
        date.textContent = ` · ${formatDate(c.created_at)}`;
        left.append(author, date);
        head.appendChild(left);

        if (isAdmin) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-ghost";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", async () => {
            try {
              await db.deleteComment(c.id);
              showToast("Comment deleted.");
              await refreshComments(postId);
            } catch (err) {
              showToast(err.message || "Could not delete comment.", true);
            }
          });
          head.appendChild(delBtn);
        }

        const body = document.createElement("p");
        body.className = "comment-body";
        body.textContent = c.body;

        card.append(head, body);
        el.commentsList.appendChild(card);
      }
    } catch (err) {
      el.commentsList.innerHTML = "";
      showToast(err.message || "Failed to load comments.", true);
    }
  }

  function renderAdminView() {
    showView("admin");
    updateHeaderAuthState();

    const authed = isAdminAuthenticated();
    el.adminLoginPanel.hidden = authed;
    el.adminDashboard.hidden = !authed;

    if (!authed) {
      el.supabaseLoginForm.hidden = !state.isSupabase;
      el.demoLoginBox.hidden = state.isSupabase;
      el.authModeHelp.textContent = state.isSupabase
        ? "Sign in with the admin account you created in Supabase Authentication."
        : "Try out the full post editor locally before connecting your free Supabase database.";
      return;
    }

    el.adminUserLabel.textContent = state.isSupabase
      ? `Signed in as ${state.user.email} (Live Supabase)`
      : "Signed in to Local Demo Editor";

    renderAdminPostsList();
  }

  function renderAdminPostsList() {
    el.adminPostsList.innerHTML = "";
    if (!state.posts.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "No posts yet. Create your first one!";
      el.adminPostsList.appendChild(p);
      return;
    }

    for (const post of state.posts) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `admin-post-item${state.editingPostId === post.id ? " active" : ""}`;
      item.addEventListener("click", () => populateEditor(post));

      const title = document.createElement("div");
      title.className = "admin-post-title";
      title.textContent = post.title;

      const sub = document.createElement("div");
      sub.className = "admin-post-sub";

      const badge = document.createElement("span");
      badge.className = post.published ? "badge-pub" : "badge-draft";
      badge.textContent = post.published ? "Published" : "Draft";

      const date = document.createElement("span");
      date.textContent = formatDate(post.created_at);

      sub.append(badge, date);
      item.append(title, sub);
      el.adminPostsList.appendChild(item);
    }
  }

  function updateWordCount() {
    const words = el.postContent.value.trim().split(/\s+/).filter(Boolean).length;
    el.editorWordCount.textContent = `${words} ${words === 1 ? "word" : "words"}`;
  }

  function insertMarkdownSnippet(kind) {
    const textarea = el.postContent;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end) || "text";
    const snippets = {
      h2: `\n## ${selected}\n`,
      bold: `**${selected}**`,
      italic: `*${selected}*`,
      quote: `\n> ${selected}\n`,
      list: `\n- ${selected}\n`,
      code: `\n\`\`\`\n${selected}\n\`\`\`\n`,
      link: `[${selected}](https://example.com)`
    };
    const replacement = snippets[kind] || selected;
    textarea.setRangeText(replacement, start, end, "end");
    textarea.focus();
    updateWordCount();
  }

  function resetEditor() {
    state.editingPostId = null;
    state.slugTouched = false;
    el.editorHeading.textContent = "Create New Post";
    el.postId.value = "";
    el.postTitle.value = "";
    el.postSlug.value = "";
    el.postTags.value = "";
    el.postExcerpt.value = "";
    el.postCover.value = "";
    el.postContent.value = "";
    el.postPublished.checked = true;
    el.deletePostBtn.hidden = true;
    updateWordCount();
    switchEditorTab("write");
    renderAdminPostsList();
  }

  function populateEditor(post) {
    state.editingPostId = post.id;
    state.slugTouched = true;
    el.editorHeading.textContent = "Edit Post";
    el.postId.value = post.id;
    el.postTitle.value = post.title;
    el.postSlug.value = post.slug;
    el.postTags.value = (post.tags || []).join(", ");
    el.postExcerpt.value = post.excerpt || "";
    el.postCover.value = post.cover_url || "";
    el.postContent.value = post.content;
    el.postPublished.checked = Boolean(post.published);
    el.deletePostBtn.hidden = false;
    updateWordCount();
    switchEditorTab("write");
    renderAdminPostsList();
  }

  function switchEditorTab(tab) {
    const isPreview = tab === "preview";
    el.tabWrite.classList.toggle("active", !isPreview);
    el.tabPreview.classList.toggle("active", isPreview);
    el.tabWrite.setAttribute("aria-selected", String(!isPreview));
    el.tabPreview.setAttribute("aria-selected", String(isPreview));
    el.writePane.hidden = isPreview;
    el.previewPane.hidden = !isPreview;
    if (isPreview) {
      el.previewPane.innerHTML = el.postContent.value.trim()
        ? renderMarkdown(el.postContent.value)
        : `<p class="muted">Nothing to preview yet.</p>`;
    }
  }

  // ---------------------------------------------------------------------------
  // Routing & Data Refresh
  // ---------------------------------------------------------------------------
  async function loadAllPosts() {
    el.postsStatus.hidden = false;
    try {
      state.posts = await db.fetchPosts();
      el.postsStatus.hidden = true;
    } catch (err) {
      el.postsStatus.hidden = true;
      showToast(err.message || "Could not load articles from database.", true);
    }
  }

  async function handleRoute() {
    const hash = location.hash || "#/";
    if (hash.startsWith("#/post/")) {
      const slug = decodeURIComponent(hash.slice("#/post/".length));
      await renderPostDetail(slug);
    } else if (hash === "#/admin") {
      await loadAllPosts();
      renderAdminView();
    } else {
      showView("feed");
      renderFeed();
    }
  }

  // ---------------------------------------------------------------------------
  // Event Wiring
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      setTheme(current === "dark" ? "light" : "dark");
    });

    el.adminNavBtn.addEventListener("click", () => {
      location.hash = "#/admin";
    });

    el.backToFeedBtn.addEventListener("click", () => {
      location.hash = "#/";
    });

    el.adminBackBtn.addEventListener("click", () => {
      location.hash = "#/";
    });

    el.editCurrentPostBtn.addEventListener("click", () => {
      if (!state.currentPost) return;
      const target = state.currentPost;
      location.hash = "#/admin";
      setTimeout(() => populateEditor(target), 60);
    });

    el.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderFeed();
    });

    el.shareBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        showToast("Article link copied!");
      } catch {
        showToast("Copy link from your browser address bar.");
      }
    });

    el.postContent.addEventListener("input", updateWordCount);

    document.querySelectorAll(".md-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        insertMarkdownSnippet(btn.dataset.md);
      });
    });

    window.addEventListener("scroll", updateReadingProgress, { passive: true });

    el.likeBtn.addEventListener("click", async () => {
      if (!state.currentPost) return;
      const likedSet = getLikedSet();
      if (likedSet.has(state.currentPost.id)) {
        showToast("You already liked this article.");
        return;
      }
      el.likeBtn.disabled = true;
      try {
        const newLikes = await db.likePost(state.currentPost.id);
        state.currentPost.likes = newLikes;
        likedSet.add(state.currentPost.id);
        saveLikedSet(likedSet);
        el.likeBtn.classList.add("liked");
        el.likeCount.textContent = String(newLikes);
      } catch (err) {
        showToast(err.message || "Could not record like.", true);
      } finally {
        el.likeBtn.disabled = false;
      }
    });

    el.commentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.currentPost) return;
      const author = el.commentAuthor.value.trim();
      const body = el.commentBody.value.trim();
      if (!author || !body) return;

      el.commentSubmitBtn.disabled = true;
      try {
        await db.addComment(state.currentPost.id, author, body);
        el.commentBody.value = "";
        showToast("Comment posted!");
        await refreshComments(state.currentPost.id);
      } catch (err) {
        showToast(err.message || "Failed to post comment.", true);
      } finally {
        el.commentSubmitBtn.disabled = false;
      }
    });

    el.supabaseLoginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const { error } = await state.supabase.auth.signInWithPassword({
          email: el.loginEmail.value.trim(),
          password: el.loginPassword.value
        });
        if (error) throw error;
        el.loginPassword.value = "";
        showToast("Signed in!");
        await loadAllPosts();
        renderAdminView();
      } catch (err) {
        showToast(err.message || "Sign in failed.", true);
      }
    });

    el.demoEnterBtn.addEventListener("click", async () => {
      state.demoAdmin = true;
      sessionStorage.setItem(DEMO_ADMIN_KEY, "1");
      await loadAllPosts();
      renderAdminView();
      showToast("Entered Demo Admin Mode.");
    });

    el.demoResetBtn.addEventListener("click", async () => {
      localStorage.removeItem(DEMO_POSTS_KEY);
      localStorage.removeItem(DEMO_COMMENTS_KEY);
      localStorage.removeItem(LIKED_POSTS_KEY);
      seedDemoIfNeeded();
      await loadAllPosts();
      renderFeed();
      showToast("Demo data restored.");
    });

    el.adminSignoutBtn.addEventListener("click", async () => {
      if (state.isSupabase && state.supabase) {
        await state.supabase.auth.signOut();
      } else {
        state.demoAdmin = false;
        sessionStorage.removeItem(DEMO_ADMIN_KEY);
      }
      resetEditor();
      await loadAllPosts();
      renderAdminView();
      showToast("Signed out.");
    });

    el.newPostBtn.addEventListener("click", resetEditor);
    el.tabWrite.addEventListener("click", () => switchEditorTab("write"));
    el.tabPreview.addEventListener("click", () => switchEditorTab("preview"));

    el.postTitle.addEventListener("input", () => {
      if (!state.slugTouched) {
        el.postSlug.value = slugify(el.postTitle.value);
      }
    });
    el.postSlug.addEventListener("input", () => {
      state.slugTouched = Boolean(el.postSlug.value.trim());
    });

    el.postEditorForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = el.postTitle.value.trim();
      const slug = slugify(el.postSlug.value.trim() || title);
      const content = el.postContent.value.trim();
      const excerpt = el.postExcerpt.value.trim();
      const coverRaw = el.postCover.value.trim();
      const coverUrl = coverRaw ? safeHttpUrl(coverRaw) : "";
      if (coverRaw && !coverUrl) {
        showToast("Cover URL must start with http:// or https://", true);
        return;
      }

      const tags = el.postTags.value
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      el.savePostBtn.disabled = true;
      try {
        const saved = await db.savePost(
          {
            title,
            slug,
            excerpt,
            content,
            tags,
            cover_url: coverUrl,
            published: el.postPublished.checked
          },
          state.editingPostId
        );
        await loadAllPosts();
        populateEditor(saved);
        showToast("Post saved!");
      } catch (err) {
        showToast(err.message || "Failed to save post.", true);
      } finally {
        el.savePostBtn.disabled = false;
      }
    });

    el.deletePostBtn.addEventListener("click", async () => {
      if (!state.editingPostId) return;
      if (!confirm("Delete this post and all of its comments?")) return;
      try {
        await db.deletePost(state.editingPostId);
        resetEditor();
        await loadAllPosts();
        renderAdminView();
        showToast("Post deleted.");
      } catch (err) {
        showToast(err.message || "Failed to delete post.", true);
      }
    });

    window.addEventListener("hashchange", handleRoute);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  async function init() {
    applyBrandingAndTheme();
    bindEvents();
    try {
      await initBackend();
    } catch (err) {
      showToast(err.message || "Could not initialize database.", true);
    }
    updateHeaderAuthState();
    await loadAllPosts();
    await handleRoute();
  }

  init();
})();
