-- Allow invitations without an email address (share-by-link flow)
ALTER TABLE invitations ALTER COLUMN email DROP NOT NULL;
