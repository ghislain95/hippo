# Spec Delta

## MODIFIED Requirements

### Requirement: Links are normalised for deduplication
Every link capture SHALL compute a normalised URL from the trimmed URL as a string: scheme and host in lower case (user info and port kept), fragment removed, empty query pairs and every pair whose name is `fbclid`, `gclid`, `igsh`, `si` or `ref` or starts with `utm_` removed (names compared in lower case), one trailing `/` of the path removed (the root included), remaining pairs sorted by name with values of a same name kept in order, no `?` left on an empty query, percent-encoding untouched. The address of an Instagram reel or post, as item-extraction recognises it, SHALL lose its whole query. The item's `url` SHALL stay as sent (RG-05, RG-104).

#### Scenario: Tracking parameters do not make a new item
- **GIVEN** an item for `https://example.com/article?id=3`
- **WHEN** the user captures `https://example.com/article?utm_source=x&id=3&fbclid=abc&UTM_Medium=y`
- **THEN** the answer is `200` with the existing item, whose `url` is still `https://example.com/article?id=3`

#### Scenario: Fragment, trailing slash and host case
- **GIVEN** an item for `https://example.com/docs/page`
- **WHEN** the user captures `HTTPS://Example.COM/docs/page/#section-2`
- **THEN** the answer is `200` with the existing item

#### Scenario: Root, empty query and repeated parameters
- **GIVEN** items for `https://example.com` and `https://example.com/list?tag=b&tag=a&x=1`
- **WHEN** the user captures `https://example.com/?` and `https://example.com/list/?x=1&&tag=b&ref=home&tag=a`
- **THEN** both answers are `200` with the existing items

#### Scenario: Parameter order does not matter
- **GIVEN** an item for `https://example.com/search?b=2&a=1`
- **WHEN** the user captures `https://example.com/search?a=1&b=2`
- **THEN** the answer is `200` with the existing item

#### Scenario: Other differences make another item
- **WHEN** the user captures `https://example.com/a`, then `http://example.com/a`, `https://www.example.com/a`, `https://example.com:443/a`, `https://example.com/A` and `https://example.com/a?id=4`
- **THEN** every answer is `201` with a new item

#### Scenario: Duplicates are per user
- **GIVEN** user A has an item for `https://example.com/a`
- **WHEN** user B captures `https://example.com/a`
- **THEN** user B gets `201` with a new item of their own

#### Scenario: The same reel shared twice is one item
- **GIVEN** an item captured as `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?wxyz=y2&n=3`
- **THEN** the answer is `200` with the existing item, whose `url` is still `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`

#### Scenario: Other Instagram addresses keep their query
- **GIVEN** an item for `https://www.instagram.com/share/reel/BBBBBBBBB2?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/share/reel/BBBBBBBBB2?abcd=x2`
- **THEN** the answer is `201` with a new item

#### Scenario: A reel saved under its former normalised URL
- **GIVEN** an item stored before this rule, whose normalised URL is `https://www.instagram.com/reel/AAAAAAAAAA1?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **THEN** the answer is `201` with a new item, and the former item is unchanged
