# PDF audit

Source: *System Design Interview: An Insider's Guide*, second edition, by Alex Xu. 269 PDF pages. The PDF is not in this repository.

## What the PDF holds

| Item | Count | How it was read |
| --- | --- | --- |
| Pages with a text layer | 264 | Text extraction |
| Pages without a text layer | 5 (1, 31, 48, 84, 245) | Looked at as images: the cover and four pages with only figures |
| Numbered figures | 205 | Every image was looked at. Labels and arrows were read from it |
| Tables stored as images | 16 | Values were typed from the image |
| Code samples stored as images | 4 | Typed from the image |

Nothing in the PDF was unreadable.

## How the content is used

The book is under copyright and the site is public. So the course does not copy the book's text or images:

- Every topic, calculation, table and figure is covered, in original wording.
- Every diagram is drawn again as SVG or HTML from data in `apps/portfolio/src/data/book/chapters/*/diagrams.ts`. Some book figures share one diagram.
- Every page credits the book and the author.
- Sections are labelled "From the book" or "Added by this course". Corrections appear as "Course note, not in the book".

The page-by-page list is in [content-mapping.md](content-mapping.md).

## Slips in the book that the course points out

| Lesson | Slip |
| --- | --- |
| `estimation/estimate-qps-storage` | tweet_id is given as 64 bytes. A 64-bit id is 8 bytes |
| `rate-limiter/sliding-windows` | "5 * 0.7%" should be 70%. Figure 4-11 says a limit of 5, the text 7 |
| `key-value-store/vector-clocks` | The definition of a sibling also fits an ancestor |
| `url-shortener` | 365 TB counts the ten years twice. The result is 36.5 TB |
| `notification-system` | The email API is shown with the path `/v/sms/send` |
| `chat-system` | "Multiple accounts" should be multiple devices |
| `search-autocomplete` | The text uses the prefix "tr", figure 13-7 uses "be" |
| `google-drive` | The text says "namespace", the figure says `workspace` |
