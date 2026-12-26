# item-capture

## MODIFIED Requirements

### Requirement: The provisional title of a link is its host name
Until extraction has run, the `title` of a link item SHALL be the host name of its URL, in lower case and without port (RG-26), unless the link is the address of a post of Reddit. The title of such a post SHALL be the short title its address holds, with spaces for underscores and a capital first letter, else « Publication dans r/<community> », or « Publication de u/<name> » for a post of a profile, or « Publication Reddit » when the address says neither (RG-154).

#### Scenario: Title of a freshly captured link
- **WHEN** the user captures `https://Blog.Example.com:8443/posts/1?x=1`
- **THEN** the item's `title` is `blog.example.com`

#### Scenario: Title of a post of Reddit
- **WHEN** the user captures `https://www.reddit.com/r/example/comments/abc123/tuning_sqlite_on_a_small_nas/?utm_source=share`
- **THEN** the item's `title` is `Tuning sqlite on a small nas`

#### Scenario: Title of a post of Reddit without a short title
- **WHEN** the user captures `https://www.reddit.com/r/example/s/AbCdEf1234`, `https://www.reddit.com/r/example/comments/abc123/`, `https://www.reddit.com/u/example/s/AbCdEf1234` and `https://redd.it/abc123`
- **THEN** the `title` of the first two items is `Publication dans r/example`, the one of the third `Publication de u/example`, and the one of the fourth `Publication Reddit`

#### Scenario: Another page of Reddit
- **WHEN** the user captures `https://www.reddit.com/r/example/`
- **THEN** the item's `title` is `www.reddit.com`
