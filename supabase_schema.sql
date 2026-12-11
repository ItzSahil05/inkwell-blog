-- =============================================================================
-- Free Blog + Comments Schema for Supabase (PostgreSQL)
-- =============================================================================

-- 1. Posts table
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  slug text NOT NULL UNIQUE CHECK (char_length(trim(slug)) BETWEEN 1 AND 220),
  excerpt text NOT NULL DEFAULT '',
  content text NOT NULL CHECK (char_length(trim(content)) >= 1),
  tags text[] NOT NULL DEFAULT '{}',
  cover_url text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  likes integer NOT NULL DEFAULT 0 CHECK (likes >= 0),
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS posts_published_created_idx
  ON public.posts (published, created_at DESC);

CREATE INDEX IF NOT EXISTS posts_author_id_idx
  ON public.posts (author_id);

-- 2. Comments table
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_name text NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 1 AND 80),
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS comments_post_created_idx
  ON public.comments (post_id, created_at ASC);

-- 3. Post likes table + non-exposed trigger helper
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.post_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_likes_post_id_idx
  ON public.post_likes (post_id);

-- 4. Trigger helpers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_set_updated_at ON public.posts;
CREATE TRIGGER posts_set_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION private.handle_new_post_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.posts
  SET likes = likes + 1
  WHERE id = NEW.post_id AND published = true;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_post_like() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS post_likes_increment_trigger ON public.post_likes;
CREATE TRIGGER post_likes_increment_trigger
  AFTER INSERT ON public.post_likes
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_post_like();

-- 5. Safe public like counter RPC (SECURITY INVOKER, RLS-enforced)
CREATE OR REPLACE FUNCTION public.increment_post_likes(target_post_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  new_likes integer;
BEGIN
  INSERT INTO public.post_likes (post_id)
  VALUES (target_post_id);

  SELECT p.likes INTO new_likes
  FROM public.posts p
  WHERE p.id = target_post_id;

  RETURN COALESCE(new_likes, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_post_likes(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_post_likes(uuid) TO anon, authenticated;

-- 6. Explicit table grants for Data API
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated;
GRANT SELECT, INSERT ON public.comments TO anon, authenticated;
GRANT DELETE ON public.comments TO authenticated;
GRANT SELECT, INSERT ON public.post_likes TO anon, authenticated;
GRANT DELETE ON public.post_likes TO authenticated;

-- 7. Row Level Security (RLS)
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published posts" ON public.posts;
CREATE POLICY "Public can read published posts"
  ON public.posts
  FOR SELECT
  USING (published = true OR (select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Admin can insert posts" ON public.posts;
CREATE POLICY "Admin can insert posts"
  ON public.posts
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Admin can update posts" ON public.posts;
CREATE POLICY "Admin can update posts"
  ON public.posts
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL)
  WITH CHECK ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Admin can delete posts" ON public.posts;
CREATE POLICY "Admin can delete posts"
  ON public.posts
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public can read comments on published posts" ON public.comments;
CREATE POLICY "Public can read comments on published posts"
  ON public.comments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id AND p.published = true
    )
    OR (select auth.uid()) IS NOT NULL
  );

DROP POLICY IF EXISTS "Public can post comments on published posts" ON public.comments;
CREATE POLICY "Public can post comments on published posts"
  ON public.comments
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(author_name)) BETWEEN 1 AND 80
    AND char_length(trim(body)) BETWEEN 1 AND 2000
    AND EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id AND p.published = true
    )
  );

DROP POLICY IF EXISTS "Admin can delete comments" ON public.comments;
CREATE POLICY "Admin can delete comments"
  ON public.comments
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Public can read likes on published posts" ON public.post_likes;
CREATE POLICY "Public can read likes on published posts"
  ON public.post_likes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_likes.post_id AND p.published = true
    )
    OR (select auth.uid()) IS NOT NULL
  );

DROP POLICY IF EXISTS "Public can like published posts" ON public.post_likes;
CREATE POLICY "Public can like published posts"
  ON public.post_likes
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_likes.post_id AND p.published = true
    )
  );

DROP POLICY IF EXISTS "Admin can delete likes" ON public.post_likes;
CREATE POLICY "Admin can delete likes"
  ON public.post_likes
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

-- 8. Starter post so your blog isn't empty on first visit
INSERT INTO public.posts (title, slug, excerpt, content, tags, published)
VALUES (
  'Welcome to Your Free Cloud Blog',
  'welcome-to-your-free-cloud-blog',
  'Your static site is now connected to a live PostgreSQL database on Supabase for $0/month.',
  E'## It Works!\n\nThis article is being served directly from **Supabase PostgreSQL**.\n\n### What you can do now:\n- Click **Admin** in the top bar and sign in with your Supabase Auth email & password.\n- Create, edit, draft, or delete articles using Markdown.\n- Let readers leave live comments and likes below any published post.\n\n> Built with zero paid hosting, zero server maintenance, and clean static files.',
  ARRAY['welcome', 'supabase', 'guide'],
  true
)
ON CONFLICT (slug) DO NOTHING;
