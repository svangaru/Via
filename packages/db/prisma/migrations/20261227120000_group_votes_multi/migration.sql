-- Group votes: people may vote for several countries (approval voting); the
-- country with the most votes wins. One row per person per choice, so the
-- unique key moves from (trip, user, topic) to (trip, user, topic, choice).
-- Existing rows already satisfy the new key; no data changes.
CREATE UNIQUE INDEX "group_votes_tripId_userId_topic_choice_key" ON "group_votes"("tripId", "userId", "topic", "choice");
DROP INDEX "group_votes_tripId_userId_topic_key";

-- Comments: only the author deletes their own comment (the owner no longer can).
DROP POLICY "author or owner deletes" ON "day_comments";
CREATE POLICY "author deletes" ON "day_comments"
  FOR DELETE TO authenticated
  USING ("userId" = (SELECT auth.uid()));
