-- "Mark changes done": a CHANGES_REQUESTED stage goes back to review
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'RESOLVE_CHANGES';
