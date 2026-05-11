-- Allow users to delete their own comments
CREATE POLICY "Authors can delete their own comments"
  ON comments FOR DELETE
  USING (author_id = auth.uid());
