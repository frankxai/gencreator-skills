# Getting view counts without a scraper

## By hand

1. Open the account's reels tab in the app or browser. The count on each cover is what you need.
2. Write down 30 posts in a row for each account, good and bad.
3. Open a post to see its date. Write the full date, not "3 weeks ago".
4. Put today's date in `read_at`.
5. Counts such as `12.4K` are fine. Write them as shown.

Screenshots work as well: the user takes them, you read the numbers into the table and the user
checks a few. Mark a number you cannot read as empty.

## Official ways

- Your own account: export the numbers from the platform's own statistics page.
- Instagram's official interface has a way for a professional account to look up another
  professional account by name. Which numbers it returns today was not checked here, because Meta's
  pages could not be opened. Read Meta's current developer documentation before planning on it.
- YouTube and TikTok have their own rules and official interfaces. Read those before you collect.

## A scraper, only after a clear yes

Meta's terms of service say you may not access or collect data from its products by automated means
without prior permission. Meta also has separate Automated Data Collection Terms that ask for
written permission. The wording was read in a web search on 2026-12-26, not on Meta's own page,
which could not be opened. Read the current text yourself:

- <https://www.facebook.com/legal/terms>
- <https://www.facebook.com/legal/automated_data_collection_terms>

Courts have not settled how far such terms reach for public pages read without a login. That is a
question for a lawyer, not for this skill.

If the user still wants a scraper, ask like this and wait:

> This run would use [tool] to collect about [number] posts from [number] accounts. Its page lists
> [price] today, so about [sum]. Meta forbids this without permission, and it could act against
> accounts linked to it. Shall I start this one run?

Never log in with the user's own account for a scraper. Collect posts and counts only, not the
names or comments of people. Delete the export when the sheet is done.
