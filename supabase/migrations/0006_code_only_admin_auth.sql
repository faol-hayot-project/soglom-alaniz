-- =============================================================================
-- Migration 0006: Server-Side Code-Only Admin Auth (Works Without Email Auth)
--
-- Purpose:
--   Allows administrators to sign into /admin strictly with a secret access
--   code/password even when Supabase Email/Password provider is DISABLED
--   (only Anonymous Sign-Ins enabled).
--
-- Security Invariants:
--   1. Passcode hashes (bcrypt via pgcrypto) live ONLY in non-exposed
--      `private.admin_access_codes` (RLS enabled, zero anon/authenticated grants).
--   2. Passcode verification runs strictly server-side inside PostgreSQL
--      `SECURITY DEFINER` RPC `public.admin_login_with_code(p_code)`.
--   3. Brute-force protection enforces BOTH per-session (5 / 15m) and global
--      (25 / 15m) rate limits via `private.check_rate_limit`.
--   4. Verified sessions expire automatically after 12 hours and are
--      immediately revoked on logout or passcode rotation.
--   5. Regular anonymous respondents NEVER gain admin rights (RLS stays intact).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- 1. Private tables for bcrypt-hashed admin access codes & active sessions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.admin_access_codes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code_label text NOT NULL DEFAULT 'Bosh Administrator',
  role text NOT NULL DEFAULT 'super_admin'
    CHECK (role IN ('super_admin', 'research_admin', 'analyst')),
  code_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS private.admin_code_sessions (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  access_code_id bigint NOT NULL REFERENCES private.admin_access_codes(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('super_admin', 'research_admin', 'analyst')),
  display_label text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '12 hours'),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS admin_code_sessions_code_idx
  ON private.admin_code_sessions (access_code_id);

CREATE INDEX IF NOT EXISTS admin_code_sessions_active_exp_idx
  ON private.admin_code_sessions (expires_at)
  WHERE revoked_at IS NULL;

-- Lock down private tables completely (zero anon/authenticated privileges)
ALTER TABLE private.admin_access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.admin_code_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.admin_access_codes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private.admin_code_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.admin_access_codes TO service_role;
GRANT ALL ON TABLE private.admin_code_sessions TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA private TO service_role;

-- -----------------------------------------------------------------------------
-- 2. Update server-verified admin helpers to honor active code sessions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND (
      -- Mode A: Traditional non-anonymous admin account (if Email Auth is enabled)
      (
        COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
        AND EXISTS (
          SELECT 1
          FROM public.admin_users au
          WHERE au.auth_user_id = (SELECT auth.uid())
            AND au.is_active = true
        )
      )
      OR
      -- Mode B: Server-verified passcode session (works with Email Auth disabled)
      EXISTS (
        SELECT 1
        FROM private.admin_code_sessions acs
        JOIN private.admin_access_codes aac ON aac.id = acs.access_code_id
        JOIN public.admin_users au ON au.auth_user_id = acs.auth_user_id
        WHERE acs.auth_user_id = (SELECT auth.uid())
          AND acs.revoked_at IS NULL
          AND acs.expires_at > now()
          AND aac.is_active = true
          AND au.is_active = true
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND (
      (
        COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
        AND EXISTS (
          SELECT 1
          FROM public.admin_users au
          WHERE au.auth_user_id = (SELECT auth.uid())
            AND au.is_active = true
            AND au.role = 'super_admin'
        )
      )
      OR
      EXISTS (
        SELECT 1
        FROM private.admin_code_sessions acs
        JOIN private.admin_access_codes aac ON aac.id = acs.access_code_id
        JOIN public.admin_users au ON au.auth_user_id = acs.auth_user_id
        WHERE acs.auth_user_id = (SELECT auth.uid())
          AND acs.revoked_at IS NULL
          AND acs.expires_at > now()
          AND acs.role = 'super_admin'
          AND aac.is_active = true
          AND au.is_active = true
          AND au.role = 'super_admin'
      )
    );
$$;

REVOKE ALL ON FUNCTION private.is_active_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Update public.get_admin_status() for both code-only and email admin modes
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false);
  v_admin public.admin_users%ROWTYPE;
  v_code_sess private.admin_code_sessions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'is_admin', false,
      'role', NULL,
      'display_label', NULL,
      'mfa_enforced', false,
      'auth_mode', NULL,
      'expires_at', NULL
    );
  END IF;

  -- Check active server-verified passcode session first
  SELECT acs.* INTO v_code_sess
  FROM private.admin_code_sessions acs
  JOIN private.admin_access_codes aac ON aac.id = acs.access_code_id
  WHERE acs.auth_user_id = v_uid
    AND acs.revoked_at IS NULL
    AND acs.expires_at > now()
    AND aac.is_active = true
  LIMIT 1;

  IF FOUND THEN
    SELECT * INTO v_admin
    FROM public.admin_users
    WHERE auth_user_id = v_uid
      AND is_active = true
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'is_admin', true,
        'admin_id', v_admin.id,
        'role', v_admin.role,
        'display_label', v_admin.display_label,
        'mfa_enforced', false,
        'auth_mode', 'code',
        'expires_at', v_code_sess.expires_at
      );
    END IF;
  END IF;

  -- Fallback: traditional non-anonymous email admin
  IF NOT v_is_anon THEN
    SELECT * INTO v_admin
    FROM public.admin_users
    WHERE auth_user_id = v_uid
      AND is_active = true
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'is_admin', true,
        'admin_id', v_admin.id,
        'role', v_admin.role,
        'display_label', v_admin.display_label,
        'mfa_enforced', v_admin.mfa_enforced,
        'auth_mode', 'email',
        'expires_at', NULL
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_admin', false,
    'role', NULL,
    'display_label', NULL,
    'mfa_enforced', false,
    'auth_mode', NULL,
    'expires_at', NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_status() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. SQL-Editor / service_role-only helper to set or replace admin passcode
--    Usage in Supabase SQL Editor:
--      SELECT private.set_admin_access_code('SIZNING_MAXFIY_KODINGIZ');
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.set_admin_access_code(
  p_plain_code text,
  p_label text DEFAULT 'Bosh Administrator',
  p_role text DEFAULT 'super_admin'
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean text := trim(COALESCE(p_plain_code, ''));
  v_new_id bigint;
BEGIN
  IF length(v_clean) < 6 THEN
    RAISE EXCEPTION 'Admin kirish kodi kamida 6 ta belgidan iborat bo''lishi kerak';
  END IF;

  IF p_role NOT IN ('super_admin', 'research_admin', 'analyst') THEN
    RAISE EXCEPTION 'Noto''g''ri rol: %', p_role;
  END IF;

  -- Revoke sessions tied to previous active codes for this role/label
  UPDATE private.admin_code_sessions
  SET revoked_at = now()
  WHERE revoked_at IS NULL
    AND access_code_id IN (
      SELECT id FROM private.admin_access_codes
      WHERE is_active = true AND role = p_role
    );

  UPDATE private.admin_access_codes
  SET is_active = false, updated_at = now()
  WHERE is_active = true AND role = p_role;

  INSERT INTO private.admin_access_codes (code_label, role, code_hash, is_active)
  VALUES (
    COALESCE(NULLIF(trim(p_label), ''), 'Bosh Administrator'),
    p_role,
    extensions.crypt(v_clean, extensions.gen_salt('bf', 10)),
    true
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION private.set_admin_access_code(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.set_admin_access_code(text, text, text) TO service_role;

-- -----------------------------------------------------------------------------
-- 5. Public RPC: admin_login_with_code(p_code text)
--    Verifies bcrypt passcode strictly on server, rate-limits brute force,
--    and grants a 12-hour revocable server-side admin session.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_login_with_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean text := trim(COALESCE(p_code, ''));
  v_has_any_code boolean;
  v_matched private.admin_access_codes%ROWTYPE;
  v_admin_id bigint;
  v_expires timestamptz := now() + interval '12 hours';
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Sessiya topilmadi. Sahifani yangilab qayta urinib ko''ring.'
    );
  END IF;

  IF v_clean = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Iltimos, admin kirish kodini (parolini) kiriting.'
    );
  END IF;

  -- Enforce both per-session (5 / 15m) and global (25 / 15m) brute-force limits
  IF NOT private.check_rate_limit(v_uid::text, 'admin_code_login', 5, 900)
     OR NOT private.check_rate_limit('global', 'admin_code_login_global', 25, 900) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'rate_limited', true,
      'error', 'Juda ko''p urinish bo''ldi. Xavfsizlik uchun 15 daqiqadan keyin qayta urinib ko''ring.'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM private.admin_access_codes WHERE is_active = true
  ) INTO v_has_any_code;

  IF NOT v_has_any_code THEN
    RETURN jsonb_build_object(
      'ok', false,
      'not_configured', true,
      'error', 'Admin kirish kodi bazada hali o''rnatilmagan. Supabase SQL Editor da private.set_admin_access_code(...) ni ishga tushiring.'
    );
  END IF;

  SELECT * INTO v_matched
  FROM private.admin_access_codes
  WHERE is_active = true
    AND code_hash = extensions.crypt(v_clean, code_hash)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Admin kirish kodi (parol) noto''g''ri.'
    );
  END IF;

  -- Grant/refresh server-side admin registry row for FK & audit consistency
  INSERT INTO public.admin_users (auth_user_id, role, display_label, is_active, mfa_enforced)
  VALUES (v_uid, v_matched.role, v_matched.code_label, true, false)
  ON CONFLICT (auth_user_id) DO UPDATE
  SET role = EXCLUDED.role,
      display_label = EXCLUDED.display_label,
      is_active = true,
      mfa_enforced = false,
      updated_at = now()
  RETURNING id INTO v_admin_id;

  -- Create/refresh time-bounded server-side code session (12 hours)
  INSERT INTO private.admin_code_sessions (
    auth_user_id, access_code_id, role, display_label, granted_at, expires_at, revoked_at
  ) VALUES (
    v_uid, v_matched.id, v_matched.role, v_matched.code_label, now(), v_expires, NULL
  )
  ON CONFLICT (auth_user_id) DO UPDATE
  SET access_code_id = EXCLUDED.access_code_id,
      role = EXCLUDED.role,
      display_label = EXCLUDED.display_label,
      granted_at = now(),
      expires_at = v_expires,
      revoked_at = NULL;

  INSERT INTO public.admin_audit_log (
    admin_user_id, auth_user_id, action, entity_type, entity_id, diff_after
  ) VALUES (
    v_admin_id,
    v_uid,
    'admin_code_login',
    'admin_session',
    v_admin_id::text,
    jsonb_build_object('role', v_matched.role, 'display_label', v_matched.code_label, 'expires_at', v_expires)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'is_admin', true,
    'admin_id', v_admin_id,
    'role', v_matched.role,
    'display_label', v_matched.code_label,
    'auth_mode', 'code',
    'expires_at', v_expires
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_login_with_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_login_with_code(text) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Public RPC: admin_logout_session() — revokes server-side code session
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_logout_session()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_revoked_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE private.admin_code_sessions
  SET revoked_at = now()
  WHERE auth_user_id = v_uid
    AND revoked_at IS NULL;

  GET DIAGNOSTICS v_revoked_count = ROW_COUNT;

  IF v_revoked_count > 0 THEN
    UPDATE public.admin_users
    SET is_active = false, updated_at = now()
    WHERE auth_user_id = v_uid;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_logout_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_logout_session() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Public RPC: admin_rotate_access_code(p_current_code, p_new_code)
--    Lets an authenticated super_admin change the admin passcode inside UI
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_rotate_access_code(
  p_current_code text,
  p_new_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_curr text := trim(COALESCE(p_current_code, ''));
  v_next text := trim(COALESCE(p_new_code, ''));
  v_matched private.admin_access_codes%ROWTYPE;
  v_admin_id bigint;
BEGIN
  IF NOT private.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: faqat bosh administrator kirish kodini o''zgartira oladi' USING ERRCODE = '42501';
  END IF;

  IF length(v_next) < 6 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Yangi kirish kodi kamida 6 ta belgidan iborat bo''lishi kerak.'
    );
  END IF;

  SELECT * INTO v_matched
  FROM private.admin_access_codes
  WHERE is_active = true
    AND code_hash = extensions.crypt(v_curr, code_hash)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Joriy kirish kodi noto''g''ri.'
    );
  END IF;

  UPDATE private.admin_access_codes
  SET code_hash = extensions.crypt(v_next, extensions.gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = v_matched.id;

  -- Revoke all OTHER active code sessions so other devices must re-authenticate
  UPDATE private.admin_code_sessions
  SET revoked_at = now()
  WHERE access_code_id = v_matched.id
    AND auth_user_id <> v_uid
    AND revoked_at IS NULL;

  UPDATE public.admin_users
  SET is_active = false, updated_at = now()
  WHERE auth_user_id IN (
    SELECT acs.auth_user_id
    FROM private.admin_code_sessions acs
    WHERE acs.access_code_id = v_matched.id
      AND acs.auth_user_id <> v_uid
  );

  SELECT id INTO v_admin_id
  FROM public.admin_users
  WHERE auth_user_id = v_uid AND is_active = true
  LIMIT 1;

  INSERT INTO public.admin_audit_log (
    admin_user_id, auth_user_id, action, entity_type, entity_id, diff_after
  ) VALUES (
    v_admin_id,
    v_uid,
    'admin_code_rotated',
    'admin_access_code',
    v_matched.id::text,
    jsonb_build_object('role', v_matched.role, 'other_sessions_revoked', true)
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_rotate_access_code(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_rotate_access_code(text, text) TO authenticated, service_role;
