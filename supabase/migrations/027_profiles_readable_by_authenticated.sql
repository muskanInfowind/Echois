-- Allow any authenticated user to read any profile.
-- Required for shared journal features — co-authors need to see each other's
-- display_name and avatar_url (e.g. author attribution on entries).
CREATE POLICY "Authenticated users can view any profile"
  ON profiles FOR SELECT
  USING (auth.role() = 'authenticated');
