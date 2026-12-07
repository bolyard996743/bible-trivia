# Daily devotion list

`devotions.json` is the list the home card rotates. One entry is shown to every player on a given America/Chicago date.

Each entry has:

- `id`: stable, unique, lowercase (`sample-jos-1-8`)
- `reference`: API.Bible passage id, same shape as `passageId` (`JOS.1.8` or `PRO.3.5-PRO.3.6`)
- `image`: file name in `public/devotion/` (`coast.webp`)

Do not put verse wording in this file. The server loads NKJV text through the scripture cache. Do not add a thought field.

The file shipped here is an approved list of at least 365 references (`status` is `approved`). The home card shuffles that list once per cycle. The seed is the cycle number, taken from the Chicago day index since 2020-01-01, so the same date shows the same verse to every player and a reference waits until the rest of the pool has been used. `npm run validate-content` checks unique ids, unique passage ids, chapter verse ranges, and that each image file exists.
